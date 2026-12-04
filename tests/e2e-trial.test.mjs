import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_KEY } from '../js/config.js';
import * as store from '../js/store.js';

test('a stale write refreshes from the later revision and is refused', t => {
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
  assert.equal(store.save(), false);
  assert.equal(store.requests()[0].event.title, 'Newer sample title');
  assert.equal(store.requests()[0].priority, later.requests[0].priority);
  assert.deepEqual(JSON.parse(storage.getItem(STORE_KEY)), later);
});
