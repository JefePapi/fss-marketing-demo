import test from 'node:test';
import assert from 'node:assert/strict';
import { mailFor, mailUnread, received, ownerEmail } from '../js/actions.js';
import { STORE_KEY } from '../js/config.js';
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
