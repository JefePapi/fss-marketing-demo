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

test('PR #11 README and BACKLOG 24 match current measurements', () => {
  const backlog = readFileSync(new URL('BACKLOG.md', root), 'utf8');
  const readme = readFileSync(new URL('README.md', root), 'utf8');
  // Keep the original test name for comparison with the PR #11 baseline.
  const closeOut = backlog.split(/^## \d+\. 2026-12-04 \(outside-printing quantity clarity\)$/m)[1]
    ?.split(/^## /m)[0]?.split('**Local build close-out (2026-12-08).**')[1];
  expect(closeOut, 'Outside-printing quantity close-out').toBeDefined();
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
  const recorded = `The final run recorded ${unit} unit, ${relay} relay, ${passed} Playwright passes with ${skips} skips, and ${testsByProject['firefox-desktop']} Firefox passes.`;
  expect.soft(closeOut, 'Quantity close-out suite counts').toContain(recorded);
  expect.soft(readme, 'README suite counts').toContain(recorded);

  const sizes = new Map([...run(['perf/size.mjs']).matchAll(/^(\S+) +([0-9]+) bytes \(theme CSS/gm)]
    .map(([,id, bytes]) => [id, Number(bytes)]));
  const labels = [['a','Night Wall'], ['a-light','Night Wall Light'], ['b','Mission Control'],
    ['c','Ribbon Glass'], ['current','Current'], ['original','Original Site']];
  expect(sizes.size).toBe(labels.length);
  for (const [id, label] of labels) {
    expect(sizes.get(id)).toBeLessThanOrEqual(205_000);
    const bytes = sizes.get(id).toLocaleString('en-US');
    const readmeLabel = id === 'current' ? 'Current (liquid glass)' : label;
    expect.soft(closeOut, `Quantity close-out ${label} bytes`).toContain(`| ${label} | ${bytes} |`);
    expect.soft(readme, `README ${label} bytes`).toContain(`| ${readmeLabel} | ${bytes} |`);
  }
  const [peakId, peak] = [...sizes].sort((a, b) => b[1] - a[1])[0];
  expect(closeOut).toContain(`Peak initial size is ${peak.toLocaleString('en-US')} bytes in ${labels.find(([id]) => id === peakId)[1]}.`);
});
