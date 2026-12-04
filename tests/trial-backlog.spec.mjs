import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const env = {...process.env, NO_COLOR:'1'};
delete env.FORCE_COLOR;
delete env.PLAYWRIGHT_JSON_OUTPUT_FILE;
delete env.PLAYWRIGHT_JSON_OUTPUT_DIR;
delete env.PLAYWRIGHT_JSON_OUTPUT_NAME;
const run = args => execFileSync(process.execPath, args, {cwd:root, env, encoding:'utf8', maxBuffer:4 * 1024 * 1024});

test('BACKLOG 23 records current measurements', () => {
  const backlog = readFileSync(new URL('BACKLOG.md', root), 'utf8');
  const closeOut = backlog.split('**Round 2 refuter follow-up close-out (2026-12-04).**').at(-1);
  const inventory = JSON.parse(run(['node_modules/@playwright/test/cli.js', 'test', '--list', '--reporter=json']));
  const testsByProject = {};
  function count(suite) {
    for (const spec of suite.specs || []) {
      for (const {projectName} of spec.tests) testsByProject[projectName] = (testsByProject[projectName] || 0) + 1;
    }
    for (const child of suite.suites || []) count(child);
  }
  count({suites:inventory.suites});
  // The five existing phone-only skips run their conditions inside the test bodies.
  const skips = 5;
  const passed = Object.values(testsByProject).reduce((sum, total) => sum + total, 0) - skips;
  const passCount = args => Number(run(['--test', '--test-reporter=tap', ...args]).match(/^# pass (\d+)$/m)[1]);
  const unit = passCount(['tests/*.test.mjs']);
  const relay = passCount(['--import', './relay/register.mjs', 'relay/worker.test.mjs']);
  expect(closeOut).toContain(
    `The final run recorded ${unit} unit, ${relay} relay, ${passed} Playwright passes with ${skips} skips, and ${testsByProject['firefox-desktop']} Firefox passes.`);

  const sizes = new Map([...run(['perf/size.mjs']).matchAll(/^(\S+) +([0-9]+) bytes \(theme CSS/gm)]
    .map(([,id, bytes]) => [id, Number(bytes)]));
  const labels = [['a','Night Wall'], ['a-light','Night Wall Light'], ['b','Mission Control'],
    ['c','Ribbon Glass'], ['current','Current']];
  expect(sizes.size).toBe(labels.length);
  for (const [id, label] of labels) {
    expect(sizes.get(id)).toBeLessThanOrEqual(205_000);
    expect(closeOut).toContain(`| ${label} | ${sizes.get(id).toLocaleString('en-US')} |`);
  }
  const [peakId, peak] = [...sizes].sort((a, b) => b[1] - a[1])[0];
  expect(closeOut).toContain(`Peak initial size is ${peak.toLocaleString('en-US')} bytes in ${labels.find(([id]) => id === peakId)[1]}.`);
});
