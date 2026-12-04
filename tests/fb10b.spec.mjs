import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { EXTRA_HEADERS, HEADERS, OUTSIDE } from '../js/config.js';
import { makeId } from '../js/model.js';

const at = (page, id) => page.locator('#' + id);
const event = (page, id) => page.locator('[data-test=cal-event][data-request="' + id + '"]').first();
const card = (page, id) => page.locator('[data-test=queue-card][data-request="' + id + '"]');
const lane = (page, type, service) => page.locator('[data-test=lane-' + type + '][data-service=' + service + ']');
const org = 'Sample <b>Outside</b> Club';
const seed = n => makeId(n, new Date());

async function stepTwo(page) {
  await at(page, 'fill-sample').click();
  await at(page, 'btn-next').click();
  await expect(at(page, 'step-2')).toBeVisible();
}

async function sendEvent(page, title, outside = false) {
  await stepTwo(page);
  await at(page, 'f-title').fill(title);
  if (outside) {
    await at(page, 'f-facilityId').selectOption({label:'Outside organization (not an FSS activity)'});
    await expect(at(page, 'activity-info')).toHaveCount(0);
    await expect(at(page, 'f-areaId')).toHaveCount(0);
    await at(page, 'btn-next').click();
    await expect(at(page, 'f-org-err')).toHaveText('Enter your organization name.');
    await expect(at(page, 'f-org')).toBeFocused();
    await expect(at(page, 'f-title')).toHaveValue(title);
    await at(page, 'f-org').fill(org);
  }
  await at(page, 'btn-next').click();
  for (const service of ['print','social','screen','flash','sponsorship','web','calonly']) {
    await expect(at(page, 'svc-' + service)).toBeVisible();
  }
  await at(page, 'svc-print').check();
  await at(page, 'svc-flash').check();
  await at(page, 'btn-next').click();
  await at(page, 'btn-send').click();
  await expect(at(page, 'confirmation-number')).toHaveText(/^MKT-/);
  return at(page, 'confirmation-number').innerText();
}

async function csv(page) {
  await at(page, 'download-toggle').click();
  const download = page.waitForEvent('download');
  await at(page, 'export-csv').click();
  return (await readFile(await (await download).path(), 'utf8')).split('\r\n');
}

test('Shared mock updates a second window on send and cancel and leaves an active draft alone', async ({page, context, browser}) => {
  await page.goto('./#/calendar');
  await at(page, 'copy-link').click();
  const link = await at(page, 'share-link').inputValue();
  const calendar = await context.newPage();
  await calendar.goto(link);
  await expect(at(calendar, 'readonly-tag')).toBeVisible();
  await expect(at(calendar, 'shared-mock-note')).toContainText("only this browser's events");
  await expect(at(calendar, 'demo-banner')).toBeVisible();
  await expect(at(calendar, 'site-footer')).toBeVisible();
  await expect(at(calendar, 'staff-toggle')).toHaveCount(0);
  await expect(at(calendar, 'filter-section').locator('option[value=FSWC]')).toHaveText('FSWC — Community Center, Club');
  await calendar.evaluate(() => { window.calendarStayedOpen = true; });

  const draft = await context.newPage();
  await draft.goto('./#/request');
  await at(draft, 'f-name').fill('Sample half-typed name');
  await at(draft, 'f-name').evaluate(el => { window.originalNameBox = el; });
  await page.goto('./#/request');
  const id = await sendEvent(page, 'Sample synchronized event');
  await expect(event(calendar, id)).toContainText('Sample synchronized event');
  await expect(at(calendar, 'calendar-updated')).toContainText(id);
  const addedAt = await at(calendar, 'calendar-updated').locator('time').getAttribute('datetime');
  await event(calendar, id).click();
  await expect(at(calendar, 'open-request')).toHaveCount(0);
  await at(calendar, 'sheet-close').click();

  await at(page, 'sent-staff').click();
  await at(page, 'cal-status').selectOption('cancelled');
  await at(page, 'cal-reason').fill('Sample change of plans');
  await at(page, 'cal-cancel-confirm').click();
  await expect(event(calendar, id)).toContainText('Cancelled');
  await expect(at(calendar, 'calendar-updated')).toContainText(id);
  await expect(at(calendar, 'calendar-updated').locator('time')).not.toHaveAttribute('datetime', addedAt);
  expect(await calendar.evaluate(() => window.calendarStayedOpen)).toBe(true);
  await expect(at(draft, 'f-name')).toHaveValue('Sample half-typed name');
  expect(await at(draft, 'f-name').evaluate(el => el === window.originalNameBox)).toBe(true);

  const unrelated = await browser.newContext();
  try {
    const isolated = await unrelated.newPage();
    await isolated.goto(link);
    await expect(at(isolated, 'shared-mock-note')).toBeVisible();
    await expect(event(isolated, id)).toHaveCount(0);
    await expect(event(isolated, seed(106))).toBeVisible();
  } finally {
    await unrelated.close();
  }
  await page.goto('./#/calendar?view=list');
  await event(page, id).click();
  await at(page, 'open-request').click();
  await expect(at(page, 'staff-request-id')).toHaveText(id);
  await expect(at(page, 'request-jump')).toBeVisible();

  await sendEvent(draft, 'Sample second tab submission');
  await expect(event(calendar, id)).toContainText('Cancelled');
  await expect(calendar.getByText('Sample second tab submission', {exact:true})).toBeVisible();
});

test('Outside request uses the same front door, routes to two teams, and appears in reports and calendar export', async ({page}) => {
  await page.goto('./#/');
  await expect(at(page, 'outside-note')).toHaveText('Not part of FSS? Use the same form and choose Outside organization.');
  await at(page, 'start-request').click();
  const id = await sendEvent(page, 'Sample outside event', true);
  await expect(page.locator('[data-test=sent-team]')).toHaveCount(2);
  await expect(page.locator('[data-test=sent-team]').filter({hasText:'Design'})).toBeVisible();
  await expect(page.locator('[data-test=sent-team]').filter({hasText:'Flash'})).toBeVisible();
  await at(page, 'sent-status').click();
  await expect(at(page, 'app')).toContainText(org);
  await expect(at(page, 'app').locator('b')).toHaveCount(0);
  await expect(at(page, 'app')).not.toContainText(/\bticket\b/i);

  for (const team of ['design','flash']) {
    await page.goto('./#/staff?team=' + team + '&show=open');
    await expect(card(page, id)).toContainText(org);
    await expect(card(page, id)).toContainText('Outside customer');
  }
  await at(page, 'queue-facility').selectOption({label:'Outside customers'});
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(1);
  await at(page, 'go-reports').click();
  await expect(at(page, 'report-facility').getByRole('row', {name:'Outside customers 1'})).toBeVisible();
  await page.goto('./#/calendar?view=list&section=Outside');
  await expect(event(page, id)).toContainText('Not confirmed');
  await expect(event(page, id)).toContainText('Outside');
  const rows = await csv(page);
  expect(rows[1]).toBe([...HEADERS,...EXTRA_HEADERS].map(header => '"' + header + '"').join(','));
  expect(rows.find(row => row.endsWith('"' + id + '"'))).toContain('"Sample outside event","Fitness Center track","Outside"');
  await event(page, id).click();
  await expect(at(page, 'event-detail')).toContainText(org);
  await expect(at(page, 'event-hours')).toHaveCount(0);
  await page.goto('./#/activities');
  await expect(at(page, 'app')).not.toContainText(/Outside organization|Outside customer|Sample <b>/);
  await at(page, 'demo-role').selectOption('mgrA');
  await expect(page.getByRole('heading', {name:'My activities'})).toBeVisible();
  await expect(at(page, 'app')).not.toContainText(/Outside organization|Outside customer|Sample <b>/);
});

test('Non-event printing shares the print questions and creates just one Design lane', async ({page}) => {
  await page.goto('./#/other');
  await at(page, 'o-kind-print').check();
  await page.locator('label:has(#f-sizes-A4)').click();
  await at(page, 'o-qty-a4').fill('12');
  await at(page, 'o-inHand').fill('2027-01-08');
  await at(page, 'o-org').fill('Sample Print Group');
  await at(page, 'o-name').fill('Sample Planner');
  await at(page, 'o-email').fill('sample@example.com');
  await at(page, 'o-title').fill('Sample print job');
  await at(page, 'o-text').fill('Twelve sample cards.');
  await at(page, 'o-send').click();
  await expect(page.locator('[data-test=sent-team]')).toHaveCount(1);
  await expect(page.locator('[data-test=sent-team]')).toContainText('Design');
  await expect(at(page, 'sent-calendar')).toHaveCount(0);
  const id = await at(page, 'confirmation-number').innerText();
  await at(page, 'sent-staff').click();
  await expect(page.locator('[data-test=lane]')).toHaveCount(1);
  await expect(page.locator('[data-test=lane]')).toContainText('A4: 12');
  await expect(page.locator('[data-test=lane]')).toContainText('Needed in hand');
  await expect(at(page, 'facts')).toContainText('Sample Print Group');
  await page.goto('./#/calendar?view=list');
  await expect(event(page, id)).toHaveCount(0);
});

test('An FSS requester can submit with the original four steps and fields', async ({page}) => {
  await page.goto('./#/request');
  await stepTwo(page);
  await expect(at(page, 'f-facilityId')).toHaveValue('fitness');
  await expect(at(page, 'activity-info')).toBeVisible();
  await expect(at(page, 'f-org')).toHaveCount(0);
  expect(await at(page, 'step-2').locator('.field:visible > label').evaluateAll(labels => labels.map(label => label.htmlFor)))
    .toEqual(['f-facilityId','f-areaId','f-title','f-description','f-date','f-start','f-end','f-where','f-cost','f-est']);
  await at(page, 'btn-next').click();
  await expect(at(page, 'step-3')).toBeVisible();
  await at(page, 'svc-calonly').check();
  await at(page, 'btn-next').click();
  await expect(at(page, 'step-4')).toBeVisible();
  await at(page, 'btn-send').click();
  await expect(at(page, 'confirmation-number')).toBeVisible();
});

async function useStaffTools(page) {
  await at(page, 'req-priority').selectOption('high');
  await lane(page, 'owner', 'print').selectOption('taylor');
  await lane(page, 'status', 'print').selectOption('inprogress');
  await at(page, 'thread-text').fill('Sample attachment');
  await at(page, 'thread-files').setInputFiles({name:'sample.txt', mimeType:'text/plain', buffer:Buffer.from('Sample file')});
  await at(page, 'btn-note').click();
  await expect(at(page, 'thread')).toContainText('sample.txt');
  await at(page, 'collab-add').selectOption('lena');
  await expect(at(page, 'collaborators')).toContainText('Lena Fischer');
  await at(page, 'history').locator('summary').click();
  await expect(at(page, 'history')).toContainText('Priority changed to High');
  await expect(at(page, 'history')).toContainText('Added collaborator: Lena Fischer');
}

test('Staff tools still work on an outside request, in Done, and when merging', async ({page}) => {
  await page.goto('./#/staff?show=all');
  await page.goto('./#/request');
  await at(page, 'f-bystaff').check();
  const id = await sendEvent(page, 'Sample outside work', true);
  await at(page, 'sent-staff').click();
  await expect(at(page, 'app')).toContainText('Outside customer');
  await expect(at(page, 'facts')).toContainText(org);
  await expect(at(page, 'facts')).toContainText('Maya Chen');
  await expect(at(page, 'activity-card')).toHaveCount(0);
  await useStaffTools(page);
  await lane(page, 'status', 'print').selectOption('done');
  await lane(page, 'status', 'flash').selectOption('done');
  await page.goto('./#/staff?team=all&show=done');
  await at(page, 'queue-facility').selectOption(OUTSIDE);
  await expect(card(page, id)).toBeVisible();
  await card(page, id).click();
  for (const hook of ['req-priority','request-files','thread-files','collaborators','merge-into','history']) {
    await expect(at(page, hook)).toBeVisible();
  }
  await expect(lane(page, 'status', 'print')).toHaveValue('done');
  await expect(lane(page, 'owner', 'print')).toHaveValue('taylor');
  await at(page, 'merge-into').fill(seed(106));
  await at(page, 'merge-go').click();
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'staff-request-id')).toHaveText(seed(106));
  await expect(at(page, 'thread')).toContainText('sample.txt');
});

test('Staff can still edit, attach and collaborate on an existing finished request', async ({page}) => {
  await page.goto('./#/staff?team=all&show=done');
  await page.locator('[data-test=queue-card]').filter({hasText:'Holiday Market Trip'}).click();
  await expect(lane(page, 'status', 'print')).toHaveValue('done');
  await useStaffTools(page);
  await expect(at(page, 'merge-go')).toBeVisible();
});

async function targetsFit(controls) {
  await expect(controls.first()).toBeVisible();
  const rects = await controls.evaluateAll(nodes => nodes.map(node => {
    const {x,y,width,height} = node.getBoundingClientRect();
    return {x,y,width,height};
  }));
  expect(rects.length).toBeGreaterThan(0);
  for (const [index, a] of rects.entries()) {
    expect(a.width).toBeGreaterThanOrEqual(44);
    expect(a.height).toBeGreaterThanOrEqual(44);
    for (const b of rects.slice(index + 1)) {
      expect(a.x + a.width <= b.x + 0.1 || b.x + b.width <= a.x + 0.1 ||
        a.y + a.height <= b.y + 0.1 || b.y + b.height <= a.y + 0.1).toBe(true);
    }
  }
}

for (const theme of ['a','a-light','b','c','current']) {
  test('Outside and staff controls fit in design ' + theme, async ({page}) => {
    await page.goto('./?theme=' + theme + '#/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(at(page, 'outside-note')).toBeVisible();
    expect((await at(page, 'outside-note').boundingBox()).y).toBeGreaterThanOrEqual(
      (await at(page, 'start-request').boundingBox()).y);
    await at(page, 'start-request').click();
    await stepTwo(page);
    await at(page, 'f-facilityId').selectOption(OUTSIDE);
    await targetsFit(page.locator('#f-facilityId, #f-org'));
    await page.goto('./#/other');
    await at(page, 'o-kind-print').check();
    await page.locator('label:has(#f-sizes-A4)').click();
    await targetsFit(page.locator('label:has(#o-kind-print), #o-org, #o-qty-a4, #o-inHand'));
    await page.goto('./#/calendar?view=list&readonly=1');
    await expect(at(page, 'shared-mock-note')).toBeVisible();
    await targetsFit(at(page, 'filter-section'));
    await page.goto('./#/staff?show=done');
    await targetsFit(page.locator('.queue-fields :is(input, select)'));
    await page.locator('[data-test=queue-card]').filter({hasText:'Holiday Market Trip'}).click();
    await targetsFit(at(page, 'request-jump').getByRole('button'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}
