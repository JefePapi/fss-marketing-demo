import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activities, eventFacilityName, OUTSIDE } from '../js/config.js';
import { history } from '../js/actions.js';
import { exportRows, requestRows, toCSV } from '../js/export.js';
import { calendarEvents, calWindow, lastCalendarChange, newJob, reports } from '../js/model.js';
import { matchesFacility } from '../js/queue.js';
import { buildSeeds } from '../js/seed.js';
import { upgrade } from '../js/store.js';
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
