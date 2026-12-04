import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activities, eventFacilityName, OUTSIDE, setActivities } from '../js/config.js';
import { history, merge } from '../js/actions.js';
import { exportRows, requestRows, toCSV } from '../js/export.js';
import { calendarEvents, calWindow, lastCalendarChange, newJob, reports } from '../js/model.js';
import { matchesFacility } from '../js/queue.js';
import { buildSeeds } from '../js/seed.js';
import { flagExternalSave, init, requests, sync, upgrade } from '../js/store.js';
import { draftFromEvent, eventFromDraft, jobDetails, validateEvent } from '../js/views/request.js';

const now = new Date(2026, 11, 4, 12);
const window = calWindow(now);
const first = () => buildSeeds(now)[0];
const outsideEvent = () => {
  const request = first();
  const draft = {...draftFromEvent(request.event), facilityId:OUTSIDE, org:'  =Sample <b>Club</b>  ', date:'2026-12-10', multi:false};
  request.event = eventFromDraft(draft);
  request.calendar = {status:'notconfirmed'};
  request.jobs = ['print', 'flash'].map((service, i) => newJob(service, i + 1,
    jobDetails(service, {...draft, sizes:['A4'], qty:{A4:'10'}, inHand:'2026-12-09'})));
  return {request, draft};
};

test('Outside events require an organization, carry no FSS area, and use the standard lanes', () => {
  const {request, draft} = outsideEvent();
  assert.equal(validateEvent({...draft, org:'   '}, window.start, false).org, 'Enter your organization name.');
  assert.deepEqual(validateEvent(draft, window.start, false), {});
  assert.equal(request.event.org, '=Sample <b>Club</b>');
  assert.equal(eventFacilityName(request.event), request.event.org);
  assert.equal(request.event.areaId, '');
  assert.equal(activities().some(activity => activity.id === OUTSIDE), false);
  assert.deepEqual(request.jobs.map(j => j.team), ['design', 'flash']);
  assert.deepEqual(request.jobs[0].details.qty, {A4:10});
});

test('Organization validation strips controls and enforces the 80-character input cap in logic', () => {
  const {draft} = outsideEvent();
  const validate = org => validateEvent({...draft, org}, window.start, false).org;
  const build = org => eventFromDraft({...draft, org}).org;
  const limit = 'A'.repeat(80);
  assert.equal(validate('\0\t\u0085'), 'Enter your organization name.');
  assert.equal(validate(limit + '\u0007'), undefined);
  assert.equal(validate(limit + 'B'), 'Use at most 80 characters.');
  assert.equal(build(limit + 'B'), limit);
  assert.equal(build(' Club\u0007\u007f\u0085 Name '), 'Club Name');
  assert.equal(build('A'.repeat(79) + '😀'), 'A'.repeat(79));
});

test('Outside print requests put the organization in the queue export Facility column', () => {
  const request = {
    ...first(), kind:'other',
    event:{title:'Sample print job', facilityId:OUTSIDE, org:'Sample Print Group', date:''},
    jobs:[newJob('print', 1)],
  };
  const [header, row] = requestRows([request]);
  const facility = header.cells.indexOf('Facility');
  assert.equal(row.cells[facility], 'Sample Print Group');
});

test('Invisible organization names are required', () => {
  const {draft} = outsideEvent();
  assert.equal(validateEvent({...draft, org:'\u200B'}, window.start, false).org, 'Enter your organization name.');
});

test('Organization names strip embedded line and paragraph separators', () => {
  const {draft} = outsideEvent();
  assert.equal(eventFromDraft({...draft, org:'Sample\u2028 Print\u2029 Group'}).org, 'Sample Print Group');
});

test('Storage sync rejects malformed requests and preserves the last good state', t => {
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  };
  const originalActivities = activities();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:storage});
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
    setActivities(originalActivities);
  });
  const key = 'mktdemo.v1';
  init(now);
  const good = requests();
  const snapshot = JSON.parse(storage.getItem(key));
  const refresh = requests => {
    storage.setItem(key, JSON.stringify({...snapshot, requests}));
    assert.equal(flagExternalSave({key, storageArea:storage}), true);
    assert.doesNotThrow(sync);
  };
  for (const malformed of [[5, {}], [null], [{...good[0], jobs:[null]}]]) {
    refresh(malformed);
    assert.ok(requests() === good, 'sync must keep the previous requests after an invalid snapshot');
  }
  refresh([{...good[0], event:{...good[0].event, title:'Sample update'}}]);
  assert.equal(requests()[0].event.title, 'Sample update');
});

test('Calendar and report derive outside rows and request CSV neutralizes organization formulas', () => {
  const {request} = outsideEvent();
  const print = {...request, kind:'other', id:'print-only'};
  const fss = {...first(), id:'fss'};
  const rows = [request, print, fss];
  assert.equal(matchesFacility(request, OUTSIDE), true);
  assert.equal(matchesFacility(fss, OUTSIDE), false);
  assert.equal(calendarEvents(rows, window).some(ev => ev.id === print.id), false);
  const event = calendarEvents(rows, window).find(ev => ev.id === request.id);
  assert.deepEqual([event.section, event.status, event.where], ['Outside', 'notconfirmed', request.event.where]);
  const row = exportRows(rows, window, {}, true).find(row => row.kind === 'event' && row.cells.at(-1) === request.id);
  assert.deepEqual(row.cells.slice(5, 8), [request.event.title, request.event.where, 'Outside']);
  assert.equal(row.cells.length, 19);
  assert.ok(toCSV(requestRows(rows)).includes("'=Sample <b>Club</b>"));
  assert.deepEqual(reports(rows, now).facility.find(([name]) => name === 'Outside customers'), ['Outside customers', 2]);
});

test('Merging keeps outside names in either direction and preserves the surviving event facts', () => {
  const {request:outside} = outsideEvent();
  const fss = {...first(), id:'fss'};
  const fssFacts = {...fss.event};
  merge(outside, fss, [outside, fss]);
  assert.deepEqual(fss.event, fssFacts);
  assert.deepEqual(fss.mergedOutsideOrgs, [outside.event.org]);
  assert.equal(matchesFacility(fss, OUTSIDE), true);
  assert.equal(matchesFacility(fss, fss.event.facilityId), true);
  const target = {...outsideEvent().request, id:'outside-target'};
  const outsideFacts = {...target.event};
  merge(fss, target, [fss, target]);
  assert.deepEqual(target.event, outsideFacts);
  assert.deepEqual(target.mergedOutsideOrgs || [], []);
});

test('Calendar last change uses the calendar edit and ignores later non-event or private history', () => {
  const older = { ...first(), id:'older', submittedAt:'2026-12-02T10:00:00.000Z' };
  const newer = { ...first(), id:'newer', submittedAt:'2026-12-03T10:00:00.000Z' };
  const print = { ...first(), kind:'other', id:'print', submittedAt:'2026-12-04T10:00:00.000Z' };
  assert.deepEqual(lastCalendarChange([]), null);
  history(older, 'Private note added');
  assert.deepEqual(lastCalendarChange([older, print, newer]), {at:newer.submittedAt, id:newer.id});
  history(older, 'Calendar status changed to Cancelled', 'Marketing', true);
  assert.deepEqual(lastCalendarChange([older, print, newer]), {at:older.log.at(-1).at, id:older.id});
  older.mergedInto = newer.id;
  assert.equal(lastCalendarChange([older, newer]).id, older.id);
});

test('Old saved requests load without new fields and retain their original facility and calendar export', () => {
  const saved = {version:1, counter:142, requests:buildSeeds(now)};
  const upgraded = upgrade(saved, now);
  assert.deepEqual(upgraded.requests, saved.requests);
  assert.ok(upgraded.requests.every(r => !Object.hasOwn(r.event, 'org') && !Object.hasOwn(r, 'calendarUpdatedAt')));
  assert.equal(matchesFacility(upgraded.requests[0], OUTSIDE), false);
  assert.deepEqual(exportRows(upgraded.requests, window, {}), exportRows(saved.requests, window, {}));
  assert.ok(lastCalendarChange(upgraded.requests)?.id);
});
