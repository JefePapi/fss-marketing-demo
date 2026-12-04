// Uncompressed bytes needed by one look. Thumbnails are outside the JS + CSS budget.
import { readdir, stat } from 'node:fs/promises';
import { THEMES } from '../js/theme.js';

const { sheets } = globalThis.marketingDesign;

const root = new URL('../', import.meta.url);
const bytes = async file => (await stat(new URL(file, root))).size;
const sum = values => values.reduce((total, value) => total + value, 0);
async function scripts(dir) {
  const names = await readdir(new URL(dir, root));
  return Promise.all(names.filter(name => name.endsWith('.js')).map(name => bytes(dir + name)));
}
const shared = sum([...await scripts('js/'), ...await scripts('js/views/'), await bytes('css/base.css')]);
const budget = 220_000;
console.log('Shared scripts and base CSS:', shared, 'bytes. Limit:', budget);
for (const {id} of THEMES) {
  const names = sheets(id);
  const art = await bytes('js/themes/' + (id === 'original' ? 'current' : names[0]) + '.js');
  const css = sum(await Promise.all(names.map(name => bytes('css/theme-' + name + '.css'))));
  const total = shared + art + css;
  console.log(id.padEnd(8), total, 'bytes (theme CSS', css, '+ theme JS', art + ')');
  if (total > (id === 'original' ? 205_000 : budget)) process.exitCode = 1;
}

const lazy = await readdir(new URL('js/lazy/', root));
const feedback = lazy.filter(name => name.startsWith('feedback')).map(name => 'js/lazy/' + name);
feedback.push('css/feedback.css');
console.log('Lazy feedback assets (excluded from initial totals):');
let feedbackTotal = 0;
for (const file of feedback) {
  const size = await bytes(file);
  feedbackTotal += size;
  console.log(file, size, 'bytes');
}
console.log('All feedback assets on demand:', feedbackTotal, 'bytes');
