import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTheme, THEMES } from '../js/theme.js';

test('URL choice takes precedence over the saved preference', () => {
  for (const id of ['a', 'a-light', 'b', 'c', 'current', 'original'])
    assert.equal(resolveTheme('?x=keep&theme=' + id, 'current'), id);
});

test('Invalid or absent values fall through to storage, then the default', () => {
  for (const search of ['', '?theme=', '?theme=invalid', '?theme=__proto__', '?theme=constructor']) {
    assert.equal(resolveTheme(search, 'c'), 'c');
    assert.equal(resolveTheme(search, 'invalid'), 'a');
    assert.equal(resolveTheme(search, null), 'a');
  }
});

test('Shareable aliases resolve to canonical design IDs', () => {
  for (const [alias, id] of Object.entries({night:'a', 'night-light':'a-light', mission:'b', ribbon:'c', 'original-site':'original', classic:'original'}))
    assert.equal(resolveTheme('?theme=' + alias, null), id);
});

test('Original Site is the sixth design and falls back from an invalid URL', () => {
  assert.deepEqual(THEMES.map(theme => theme.id), ['a', 'a-light', 'b', 'c', 'current', 'original']);
  assert.deepEqual(THEMES.at(-1), {
    id:'original', label:'Original Site', description:'Navy header and white panels.',
    thumbnail:'./img/themes/original.webp',
  });
  assert.equal(resolveTheme('?theme=unknown', 'original'), 'original');
});
