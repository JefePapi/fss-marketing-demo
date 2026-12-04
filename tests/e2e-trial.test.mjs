import test from 'node:test';
import assert from 'node:assert/strict';
import { mailFor, mailUnread, received, ownerEmail } from '../js/actions.js';
import { createHash } from 'node:crypto';
import { buildActivities, buildSeeds, FIRST_SEED, holidayMap } from '../js/seed.js';
import { calWindow, makeId } from '../js/model.js';
import { exportRows, toCSV, toXLS, toICS } from '../js/export.js';
import { HEADERS, EXTRA_HEADERS, OUTSIDE, STORE_KEY, VERSION } from '../js/config.js';
import { addedRequests, MAX_TRIAL_BYTES, readTrial, trialCopy } from '../js/lazy/trial-data.js';
import { practiceRequests } from '../js/lazy/practice.js';
import * as store from '../js/store.js';

test('a stale write refreshes from the later revision and is refused', async t => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:storage});
  t.after(() => old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage);
  store.init(new Date(2026, 11, 4));
  const later = JSON.parse(storage.getItem(STORE_KEY));
  later.revision++;
  later.requests[0].event.title = 'Newer sample title';
  storage.setItem(STORE_KEY, JSON.stringify(later));
  store.requests()[0].priority = 'low';
  assert.equal(await store.save(), false);
  assert.equal(store.requests()[0].event.title, 'Newer sample title');
  assert.equal(store.requests()[0].priority, later.requests[0].priority);
  assert.deepEqual(JSON.parse(storage.getItem(STORE_KEY)), later);
});

test('mail matches each recipient and unread state belongs to the side or person', () => {
  const request = {
    id:'your request', event:{title:'Sample event'}, requester:{email:'sample@example.com'},
    jobs:[{team:'design',owner:'maya'}],
  };
  received(request);
  ownerEmail(request, request.jobs[0]);
  const entries = person => mailFor([request], person).map(({entry}) => entry);
  assert.deepEqual(entries(null).map(m => m.trigger), ['received']);
  assert.deepEqual(entries('maya').map(m => m.trigger), ['new-work','assigned']);
  assert.deepEqual(entries('taylor').map(m => m.trigger), ['new-work']);
  assert.deepEqual(entries('priya'), []);
  assert.equal(entries('maya').filter(m => mailUnread(m, 'maya')).length, 2);
  entries('maya')[0].readBy = ['maya'];
  assert.equal(entries('maya').filter(m => mailUnread(m, 'maya')).length, 1);
  assert.equal(entries('taylor').filter(m => mailUnread(m, 'taylor')).length, 1);
  entries(null)[0].readBy = ['requester'];
  assert.equal(mailUnread(entries(null)[0], null), false);
});

test('outside organization changes only Notes and DESCRIPTION and is safe in spreadsheet formats', () => {
  const now = new Date(2026, 11, 4, 12);
  const win = calWindow(now);
  const request = buildSeeds(now)[0];
  request.event.section = 'CUSTOM';
  request.calendar = {status:'cancelled',cancelReason:'Sample cancellation',notes:'Sample notes'};
  const before = exportRows([request],win,{},true).find(row => row.kind === 'event').cells;
  request.event.facilityId = OUTSIDE;
  request.event.org = 'Sample Scouts';
  const rows = exportRows([request],win,{},true);
  assert.deepEqual(rows[1].cells, [...HEADERS, ...EXTRA_HEADERS]);
  const after = rows.find(row => row.kind === 'event').cells;
  assert.equal(after[15], 'Outside: Sample Scouts — Sample cancellation — Sample notes');
  assert.deepEqual(after.map((cell, index) => index === 15 ? before[index] : cell), before);
  assert.match(toCSV(rows), /"Outside: Sample Scouts — Sample cancellation — Sample notes"/);
  assert.match(toXLS(rows), />Outside: Sample Scouts — Sample cancellation — Sample notes<\/td>/);
  assert.match(toICS([request],win,now), /^DESCRIPTION:Outside: Sample Scouts/m);
  request.event.org = '=SUM(1)';
  const formula = exportRows([request],win,{},true);
  assert.match(toCSV(formula), /"Outside: '=SUM\(1\)/);
  assert.match(toXLS(formula), />Outside: '=SUM\(1\)/);
});
test('M4 escapes CRLF in the organization inside the ICS description', () => {
  const now = new Date(2026, 11, 4, 12);
  const request = buildSeeds(now)[0];
  request.event.facilityId = OUTSIDE;
  request.event.org = 'Sample Scouts\r\nATTENDEE:mailto:sample@example.com';
  const lines = toICS([request], calWindow(now), now).replace(/\r\n[ \t]/g, '').split('\r\n');
  const description = lines.find(line => line.startsWith('DESCRIPTION:'));
  assert.ok(description.startsWith(String.raw`DESCRIPTION:Outside: Sample Scouts\nATTENDEE:mailto:sample@example.com · `));
  assert.equal(lines.some(line => line.startsWith('ATTENDEE:')), false);
});

test('all three calendar files are byte-identical with only the 36 merged-main samples', () => {
  process.env.TZ = 'Europe/Berlin';
  const now = new Date(2026, 11, 4, 12);
  const requests = buildSeeds(now), win = calWindow(now);
  const rows = exportRows(requests, win, holidayMap(win));
  const sha256 = value => createHash('sha256').update(value).digest('hex');
  assert.equal(requests.length, 36);
  assert.equal(sha256(toCSV(rows)), 'fa8cb2e4bd49fbae97f6b0f8e36c2517696589f6955b1b4024f1b51c3f30bfa5');
  assert.equal(sha256(toXLS(rows)), 'ebe5fe874113040513a6012970a9cf13b17f8f63ac3849571cb402b82a84a3df');
  assert.equal(sha256(toICS(requests,win,now)), '48b717da827af352a197f77abbc96e3200d78e67fd6f4a425632d1b737117409');
});

test('the trial file exports attachment names, round-trips valid data and rejects wrong formats', () => {
  const now = new Date(2026, 11, 4);
  const rows = buildSeeds(now);
  const fileId = 'c0ffee00-0000-4000-8000-000000000001';
  rows[0].files.push({id:fileId, name:'sample.png', size:3, type:'image/png'});
  rows[0].thread[0].files = rows[0].files;
  const copy = trialCopy(rows, buildActivities(now), FIRST_SEED + rows.length, now);
  const serialized = JSON.stringify(copy);
  const read = ({name = 'trial.json', bytes = Buffer.byteLength(serialized), source = serialized} = {}) => readTrial(name, bytes, source);
  assert.deepEqual(read(), JSON.parse(serialized));
  assert.deepEqual(read().requests[0].files, [{id:fileId, name:'sample.png', size:3, type:'image/png'}]);
  assert.equal(read().requests[0].thread[0].files[0].name, 'sample.png');
  assert.equal(read({name:'trial.csv'}), null);
  assert.equal(read({source:'title,number'}), null);
  assert.equal(read({bytes:MAX_TRIAL_BYTES + 1}), null);
  const invalid = [
    data => { data.version++; },
    data => { data.format = 'other'; },
    data => { data.counter--; },
    data => { data.requests.at(-1).id = makeId(data.counter, now); },
    data => { data.requests[0].id = data.requests[1].id; },
    data => { data.requests[0].requester.email = []; },
    data => { data.requests[0].event.date = '2026-02-31'; },
    data => { data.requests[0].jobs[0].details = []; },
    data => { data.requests[0].jobs[0].service = 'unknown'; },
    data => { data.requests[0].thread[0].files[0].id = 'forged-id'; },
    data => { data.requests[0].outbox = [{to:[null]}]; },
    data => { data.requests[0].mergedInto = data.requests[1].id; data.requests[1].mergedInto = data.requests[0].id; },
    data => { data.activities[0].areas[0].info.week[0] = 123; },
  ];
  for (const change of invalid) {
    const data = JSON.parse(serialized);
    change(data);
    assert.equal(read({source:JSON.stringify(data)}), null, change.toString());
  }
});

test('practice fixtures are separate from the 36 fresh samples and survive a trial round trip', () => {
  const now = new Date(2026, 11, 4);
  const seeds = buildSeeds(now);
  const extra = practiceRequests(now);
  for (const [index, request] of extra.entries()) request.id = makeId(FIRST_SEED + seeds.length + index, now);
  const serialized = JSON.stringify(trialCopy([...seeds, ...extra], buildActivities(now), FIRST_SEED + 41, now));
  assert.equal(buildSeeds(now).length, 36);
  assert.equal(extra.length, 5);
  assert.equal(extra.filter(r => r.event.facilityId === OUTSIDE).length, 2);
  assert.equal(extra.filter(r => r.log.length > 5).length, 1);
  assert.equal(addedRequests(readTrial('trial.json', Buffer.byteLength(serialized), serialized).requests).length, 5);
});

test('loading preserves the counter, refuses a failed write and keeps an unreadable copy aside', async t => {
  const values = new Map();
  let block = false;
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { if (block) throw Error('Storage full'); values.set(key, value); },
    removeItem: key => values.delete(key),
  };
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:storage});
  t.after(() => delete globalThis.localStorage);
  const now = new Date(2026, 11, 4);
  const old = JSON.stringify({version:0, requests:[{title:'Older work'}]});
  storage.setItem(STORE_KEY, old);
  store.init(now);
  assert.equal(JSON.parse(storage.getItem(STORE_KEY + '.unreadable')), old);
  assert.equal(store.hasUnreadableCopy(), true);
  const requests = buildSeeds(now);
  requests[0].event.title = 'Restored work';
  const data = {version:VERSION, requests, activities:buildActivities(now), counter:300};
  const before = storage.getItem(STORE_KEY);
  block = true;
  assert.equal(await store.replaceTrial(data), 'blocked');
  assert.equal(storage.getItem(STORE_KEY), before);
  assert.notEqual(store.requests()[0].event.title, 'Restored work');
  block = false;
  assert.equal(await store.replaceTrial(data), null);
  assert.equal(store.requests()[0].event.title, 'Restored work');
  assert.equal(store.peekId(now), makeId(300, now));
});
