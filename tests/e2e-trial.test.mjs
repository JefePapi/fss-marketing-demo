import test from 'node:test';
import assert from 'node:assert/strict';
import { mailFor, mailUnread, received, ownerEmail } from '../js/actions.js';
import { createHash } from 'node:crypto';
import { buildSeeds, holidayMap } from '../js/seed.js';
import { calWindow } from '../js/model.js';
import { exportRows, toCSV, toXLS, toICS } from '../js/export.js';
import { HEADERS, EXTRA_HEADERS, OUTSIDE, STORE_KEY } from '../js/config.js';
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
