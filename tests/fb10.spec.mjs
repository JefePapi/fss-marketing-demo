import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { LEAD_DAYS } from '../js/config.js';
import { addDays, ymd } from '../js/model.js';

const seedNumber = n => 'MKT-' + String(new Date().getFullYear()).slice(-2) + '-' + String(n).padStart(4, '0');
const dateIn = n => addDays(ymd(new Date()), n);
const card = (page, title) => page.locator('[data-test=queue-card]').filter({ hasText: title });
const laneStatus = (page, service) => page.locator('[data-test=lane-status][data-service=' + service + ']');
const laneOwner = (page, service) => page.locator('[data-test=lane-owner][data-service=' + service + ']');
const question = 'Can you send two sentences for the listing and one photo we may print?';

const openRequest = async (page, title = 'Fall Fest 5K', theme = 'a') => {
  await page.goto('./?theme=' + theme + '#/staff?show=all');
  await card(page, title).click();
  await expect(page.locator('#overall-status')).toBeVisible();
};

test('Changing a lane status keeps scroll and focus after lazy load', async ({ page }) => {
  await openRequest(page);
  const control = page.locator('[data-test=lane-status][data-service=flash]');
  await control.evaluate(el => {
    el.scrollIntoView({ block: 'center' });
    el.focus({ preventScroll: true });
    window.sawLoading = false;
    new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.textContent === 'Loading page…') window.sawLoading = true;
        }
      }
    }).observe(document.querySelector('#app'), { childList: true });
  });
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(0);
  await control.selectOption('inprogress');
  await expect(control).toBeFocused();
  expect(await page.evaluate(before => Math.abs(scrollY - before), before)).toBeLessThan(5);
  expect(await page.evaluate(() => window.sawLoading)).toBe(false);
});

test('Requester sees one reply box and can answer Marketing from the question', async ({ page }) => {
  await page.goto('./#/status/' + seedNumber(106));
  const needs = page.locator('#needs-you');
  await expect(needs).toContainText(question);
  await expect(needs.locator('#status-message')).toBeInViewport();
  await expect(page.locator('#status-message')).toHaveCount(1);
  await needs.locator('#status-message').fill('Two sentences attached');
  await expect(needs.locator('#status-send')).toHaveText('Send answer');
  await needs.locator('#status-send').click();
  await expect(needs).toHaveCount(0);
  await expect(page.locator('#status-message')).toHaveCount(1);
  await expect(page.locator('#toast')).toHaveText('Sent. Marketing has your answer.');
  await expect(page.locator('[data-test=team-line]').filter({ hasText: 'Flash' })).toContainText('In progress');
  await expect(page.locator('#app')).toContainText('Two sentences attached');
  await expect(page.locator('#app')).not.toContainText('Two sample sponsors');
  await page.goto('./#/status/' + seedNumber(107));
  await expect(needs).toHaveCount(0);
  await page.locator('#status-reply-jump').click();
  await expect(page.locator('#status-message')).toBeFocused();
  await expect(page.locator('#app')).not.toContainText(/\bticket\b/i);
});

test('Staff requests an answer in one tap and previews the email', async ({ page }) => {
  await openRequest(page);
  await laneStatus(page, 'flash').selectOption('inprogress');
  const message = 'Which day works for your <b>sample</b> listing?';
  await page.locator('#thread-about').selectOption({ label: 'Flash magazine listing' });
  await page.locator('#thread-text').fill(message);
  await page.locator('#reply-needs-answer').check();
  await page.locator('#btn-reply').click();
  await expect(laneStatus(page, 'flash')).toHaveValue('waiting');
  await page.locator('#email-log [data-trigger=staff-reply]').locator('[data-test=email-open]').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Demo: nothing is sent');
  await expect(sheet).toContainText(message);
  await expect(sheet.locator('b')).toHaveCount(0);
  await expect(sheet).not.toContainText(/\bticket\b/i);
  await sheet.getByRole('link', {name:'Open your request'}).click();
  await expect(page.locator('#needs-you')).toContainText(message);
  await expect(page.locator('#status-id')).toHaveText(seedNumber(106));
});

test('Needs an answer warns before the reply reopens a closed part', async ({ page }) => {
  await page.goto('./#/staff/' + seedNumber(108));
  const status = laneStatus(page, 'flash');
  const needsAnswer = page.locator('#reply-needs-answer');
  await expect(status).toHaveValue('done');
  await page.locator('#thread-about').selectOption({ label: 'Flash magazine listing' });
  await needsAnswer.check();
  await expect(needsAnswer).toHaveAccessibleName(/Sending the reply reopens this part/);
  await expect(status).toHaveValue('done');
  await page.locator('#thread-text').fill('Can you confirm the listing?');
  await page.locator('#btn-reply').click();
  await expect(status).toHaveValue('waiting');
  await expect(needsAnswer).toHaveAccessibleName('This needs an answer');
});

test('The reopen warning follows the reply checkbox and selected part', async ({ page }) => {
  await page.goto('./#/staff/' + seedNumber(110));
  const about = page.locator('#thread-about');
  const needsAnswer = page.locator('#reply-needs-answer');
  await about.selectOption({ label: 'Flash magazine listing' });
  await expect(needsAnswer).toBeEnabled();
  await expect(needsAnswer).toHaveAccessibleName('This needs an answer');
  await needsAnswer.check();
  await expect(needsAnswer).toHaveAccessibleName(/Sending the reply reopens this part/);
  await needsAnswer.uncheck();
  await expect(needsAnswer).toHaveAccessibleName('This needs an answer');
  await needsAnswer.check();
  await about.selectOption({ label: 'Social media graphic' });
  await expect(needsAnswer).toBeChecked();
  await expect(needsAnswer).toHaveAccessibleName('This needs an answer');
  await about.selectOption({ label: 'Flash magazine listing' });
  await expect(needsAnswer).toHaveAccessibleName(/Sending the reply reopens this part/);
});

test('Bare staff landing follows the person while explicit team and view stay selected', async ({ page }) => {
  await page.goto('./#/');
  await page.locator('#staff-toggle').click();
  await expect(page.locator('h1')).toHaveText('Design queue');
  await expect(page.locator('#team-design')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#show-open')).toHaveAttribute('aria-current', 'true');
  expect((await page.locator('[data-test=queue-card]').allTextContents()).every(text => text.includes('Design:'))).toBe(true);
  await page.locator('#acting-as').selectOption('priya');
  await expect(page.locator('h1')).toHaveText('Flash queue');
  await page.locator('#team-all').click();
  await expect(page.locator('h1')).toHaveText('Queue');
  await expect(page.locator('#team-all')).toContainText('All teams');
  await page.goto('./#/staff?show=all');
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(36);
  await page.locator('#acting-as').selectOption('taylor');
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(36);
  await page.locator('#demo-role').selectOption('mgrA');
  await page.goto('./#/staff');
  await expect(page.locator('#role-blocked')).toBeVisible();
});

test('Owners can find their lane and take unassigned work in their team', async ({ page }) => {
  await page.goto('./#/staff?team=all&show=open');
  await expect(card(page, 'Fall Fest 5K')).toContainText('Priya Nair');
  await expect(card(page, 'Fall Fest 5K')).toContainText('Unassigned');
  await page.locator('#acting-as').selectOption('priya');
  await page.locator('#show-mine').click();
  await card(page, 'Fall Fest 5K').click();
  const first = page.locator('[data-test=lane]').first();
  await expect(first).toHaveAttribute('data-service', 'flash');
  await expect(first).toHaveAttribute('data-mine', '1');
  await expect(first).toContainText('Yours');
  await laneStatus(page, 'flash').selectOption('done');
  await expect(laneStatus(page, 'print')).toHaveValue('inprogress');
  await expect(page.locator('#overall-status')).toContainText('In progress');
  await page.locator('#history summary').click();
  await expect(page.locator('#history li')).toHaveCount(2);
  await openRequest(page, 'Spring Carnival Demo');
  await page.locator('#acting-as').selectOption('maya');
  await page.locator('[data-test=lane-take]').click();
  await expect(laneOwner(page, 'print')).toHaveValue('maya');
  await page.locator('#history summary').click();
  await expect(page.locator('#history')).toContainText('taken by Maya Chen');
  await page.locator('#see-as-requester').click();
  await expect(page.locator('#app')).toContainText('Handled by Maya Chen');
});

test('Collaborators gain Mine visibility and simulated staff mail, and survive merge', async ({ page }) => {
  await openRequest(page);
  await page.locator('#collab-add').selectOption('lena');
  await expect(page.locator('[data-test=collab]')).toContainText('Lena Fischer');
  await page.locator('#see-as-requester').click();
  await page.locator('#status-message').fill('Sample answer');
  await page.locator('#status-send').click();
  await page.goto('./#/staff');
  await page.locator('#acting-as').selectOption('lena');
  await page.locator('#show-mine').click();
  await card(page, 'Fall Fest 5K').click();
  await expect(page.locator('#email-log [data-trigger=requester-replied]')).toContainText('lena@example.com');
  await page.getByRole('button', {name:'Remove Lena Fischer'}).click();
  await page.locator('#history summary').click();
  await expect(page.locator('#history')).toContainText('Removed collaborator: Lena Fischer');
  await expect(page.locator('#history')).toContainText('Added collaborator: Lena Fischer');
  await page.goto('./#/staff?team=web&show=mine');
  await expect(card(page, 'Fall Fest 5K')).toHaveCount(0);
  await openRequest(page);
  await page.locator('#collab-add').selectOption('taylor');
  await page.locator('#merge-into').fill(seedNumber(107));
  await page.locator('#merge-go').click();
  await page.locator('#confirm-yes').click();
  await expect(page.locator('#merged-note')).toBeVisible();
  await expect(page.locator('[data-test=collab]')).toContainText('Taylor Reed');
});

test('Done includes seven seeds and finished matching search results', async ({ page }) => {
  await page.goto('./#/staff?team=all&show=open');
  await page.locator('#show-done').click();
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(7);
  await expect(card(page, 'Holiday Market Trip')).toBeVisible();
  await expect(card(page, 'Karaoke Night')).toBeVisible();
  expect((await page.locator('.qstatus > .pill:first-child').allTextContents()).every(text => /Complete|Declined/.test(text))).toBe(true);
  await page.locator('#show-open').click();
  await page.locator('#queue-search').fill('Holiday Market');
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(0);
  await page.locator('#queue-more').click();
  await expect(page.locator('#show-done')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#queue-search')).toHaveValue('Holiday Market');
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(1);
  await page.locator('#show-open').click();
  await expect(page.locator('#show-open')).toHaveAttribute('aria-current', 'true');
  await page.locator('#queue-status').selectOption('done');
  await expect(page.locator('#show-done')).toHaveAttribute('aria-current', 'true');
  await expect(card(page, 'Holiday Market Trip')).toBeVisible();
  await page.locator('#queue-search').fill('');
  await page.goto('./#/staff?team=flash&show=open');
  await expect(page.locator('#team-flash')).toHaveAttribute('aria-current', 'true');
  await page.locator('#queue-status').selectOption('declined');
  await expect(page.locator('#show-done')).toHaveAttribute('aria-current', 'true');
  await expect(card(page, 'Family Bowling Day').locator('.qstatus')).toContainText('Declined');
  await page.goto('./#/status');
  await page.locator('#forgot-email').fill('riley.brooks@example.com');
  await page.locator('#forgot-go').click();
  await expect(page.locator('[data-test=my-request]').filter({hasText:/Holiday Market Trip.*Complete/})).toBeVisible();
});

test('Done lists the newest finished requests first', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 4, 12));
  await page.goto('./#/staff?team=all&show=done');
  const cards = page.locator('[data-test=queue-card]');
  await expect(cards).toHaveCount(7);
  const ids = await cards.evaluateAll(rows => rows.map(row => row.dataset.request.slice(-4)));
  expect(ids).toEqual(['0124', '0116', '0111', '0108', '0128', '0129', '0119']);
});

for (const tab of ['mine', 'unassigned']) {
  test(`Finished search matches are reachable from ${tab}`, async ({ page }) => {
    await page.goto('./#/staff?team=all&show=' + tab);
    await expect(page.locator('#show-' + tab)).toHaveAttribute('aria-current', 'true');
    const search = page.locator('#queue-search');
    await search.fill('Holiday Market Trip');
    await expect(card(page, 'Holiday Market Trip')).toHaveCount(0);
    await page.locator('#queue-more').click();
    await expect(page.locator('#show-done')).toHaveAttribute('aria-current', 'true');
    await expect(search).toHaveValue('Holiday Market Trip');
    await expect(card(page, 'Holiday Market Trip')).toBeVisible();
  });
}

for (const term of ['', 'Bowling']) {
  test(`Done filter keeps requests with open parts visible${term ? ' in search' : ''}`, async ({ page }) => {
    await page.goto('./#/staff?team=all&show=open');
    const search = page.locator('#queue-search');
    await search.fill(term);
    const request = card(page, 'Family Bowling Day').filter({ hasText: 'Sponsorship: Complete' });
    await expect(request).toContainText('Design: In progress');
    await page.locator('#queue-status').selectOption('done');
    await expect(request).toBeVisible();
    await expect(search).toHaveValue(term);
  });
}

test('Declined filter keeps requests with open parts visible', async ({ page }) => {
  await page.goto('./#/staff?team=all&show=open');
  const search = page.locator('#queue-search');
  await search.fill('Family Bowling Day');
  const request = card(page, 'Family Bowling Day').filter({ hasText: 'Flash: Declined' });
  await expect(request).toBeVisible();
  await page.locator('#queue-status').selectOption('declined');
  await expect(request).toBeVisible();
  await expect(search).toHaveValue('Family Bowling Day');
  await expect(page.locator('#show-all')).toHaveAttribute('aria-current', 'true');
});

test('Facility combines with team and Done, including in the CSV', async ({ page }) => {
  await page.goto('./#/staff?show=all');
  const facility = page.locator('#queue-facility');
  await facility.selectOption('bowling');
  const allBowling = await page.locator('[data-test=queue-card]').count();
  expect(allBowling).toBeGreaterThan(0);
  expect((await page.locator('.qmain .sub').allTextContents()).every(text => text === 'Bowling Center')).toBe(true);
  await page.locator('#team-design').click();
  await expect(page.locator('#team-design')).toHaveAttribute('aria-current', 'true');
  expect(await page.locator('[data-test=queue-card]').count()).toBeLessThanOrEqual(allBowling);
  await expect(page.locator('#queue-facility')).toHaveValue('bowling');
  await page.locator('#team-flash').click();
  await expect(page.locator('#team-flash')).toHaveAttribute('aria-current', 'true');
  expect(await page.locator('[data-test=queue-card]').count()).toBeLessThan(allBowling);
  await page.locator('#team-all').click();
  await expect(page.locator('#team-all')).toHaveAttribute('aria-current', 'true');
  await facility.selectOption('');
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(36);
  await facility.selectOption('itt');
  await page.locator('#show-done').click();
  await expect(page.locator('[data-test=queue-card]')).toHaveCount(1);
  const pending = page.waitForEvent('download');
  await page.locator('#export-requests').click();
  const csv = await readFile(await (await pending).path(), 'utf8');
  expect(csv).toContain('Holiday Market Trip');
  expect(csv.trim().split(/\r?\n/)).toHaveLength(2);
  await page.goto('./#/activities/new');
  await page.locator('#a-name').fill('Sample extra activity');
  await page.locator('#activity-save').click();
  await page.goto('./#/staff');
  await expect(facility.locator('option').filter({hasText:'Sample extra activity'})).toHaveCount(1);
  await page.goto('./#/request');
  await page.locator('#fill-sample').click();
  await page.locator('#btn-next').click();
  await expect(page.locator('#f-facilityId option').filter({hasText:'Sample extra activity'})).toHaveCount(1);
});

test('Lead-time hint changes with the date, and staff date edits update the calendar export', async ({ page }) => {
  await page.goto('./#/request');
  await page.locator('#f-name').fill('Sample Planner');
  await page.locator('#f-email').fill('sample@example.com');
  await page.locator('#btn-next').click();
  await expect(page.locator('#lead-note')).toContainText('Send events at least ' + LEAD_DAYS + ' days ahead.');
  await page.locator('#btn-back').click();
  await page.locator('#fill-sample').click();
  await page.locator('#btn-next').click();
  await page.locator('#f-date').fill(dateIn(-1));
  await page.locator('#btn-next').click();
  await expect(page.locator('#f-date-err')).toContainText('already passed');
  await page.locator('#f-date').fill(dateIn(LEAD_DAYS));
  await expect(page.locator('[data-test=lead-note]')).toHaveAttribute('data-late', '0');
  await page.locator('#f-date').fill(dateIn(LEAD_DAYS - 1));
  await expect(page.locator('[data-test=lead-note]')).toHaveAttribute('data-late', '1');
  await expect(page.locator('#lead-note')).not.toContainText('Send events at least');
  await expect(page.locator('[data-test=lead-note]')).toContainText('You can still send it');
  await page.locator('#f-title').fill('Sample date correction');
  await page.locator('#btn-next').click();
  await page.locator('#svc-flash').check();
  await page.locator('#f-files').setInputFiles({
    name:'sample.txt', mimeType:'text/plain', buffer:Buffer.from('Sample file'),
  });
  await expect(page.locator('[data-test=file-item]')).toContainText('sample.txt');
  await page.locator('#btn-next').click();
  await page.locator('#btn-send').click();
  const id = await page.locator('#confirmation-number').textContent();
  await page.locator('#email-preview').locator('[data-test=email-open]').click();
  await expect(page.getByRole('dialog')).toContainText('We received your request');
  await page.getByRole('button', {name:'Close', exact:true}).click();
  await page.locator('#sent-staff').click();
  await expect(page.locator('#lead-fact')).toHaveText('Sent 59 days before the event. Sample rule: 60.');
  await expect(page.locator('#app')).toContainText('Late request');
  await page.locator('#facts-edit').click();
  await page.locator('#f-date').fill(dateIn(90));
  await page.locator('#facts-save').click();
  await expect(page.locator('#lead-fact')).toContainText('Sent 90 days before');
  await expect(page.locator('#app .pill').filter({hasText:'Late request'})).toHaveCount(0);
  await page.locator('#history summary').click();
  await expect(page.locator('#history')).toContainText('Lead time rechecked: On time');
  await page.goto('./#/calendar?view=list');
  await page.locator('#download-toggle').click();
  const pending = page.waitForEvent('download');
  await page.locator('#export-csv').click();
  const csv = await readFile(await (await pending).path(), 'utf8');
  expect(csv.split(/\r?\n/).find(line => line.includes(id))).toContain('On Time');
});

test('Staff date edit uses the submitted day for the 60-day cutoff', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 4, 12));
  await page.goto('./#/staff/MKT-26-0112');
  const late = page.locator('.pill').filter({ hasText: /^Late request$/ });
  await expect(late).toBeVisible();
  await page.locator('#facts-edit').click();
  await page.locator('#f-date').fill('2027-02-01');
  await page.locator('#facts-save').click();
  await expect(page.locator('#lead-fact')).toHaveText('Sent 60 days before the event. Sample rule: 60.');
  await expect(late).toHaveCount(0);
  await page.locator('#history summary').click();
  await expect(page.locator('#history')).toContainText('Lead time rechecked: On time');
});

test('Moving an event before the submitted day keeps its Late flag', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 4, 12));
  await page.goto('./#/staff/MKT-26-0112');
  const late = page.locator('.pill').filter({ hasText: /^Late request$/ });
  await expect(late).toBeVisible();
  await page.locator('#facts-edit').click();
  await page.locator('#f-date').fill('2026-12-02');
  await page.locator('#facts-save').click();
  await expect(page.locator('#lead-fact')).toHaveText('Sent 1 day after the event. Sample rule: 60.');
  await expect(late).toBeVisible();
});

for (const theme of ['a','a-light','b','c','current']) {
  test('Queue and finished request tools fit in ' + theme, async ({ page }) => {
    await page.goto('./?theme=' + theme + '#/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('#before-you-send')).toContainText(LEAD_DAYS + ' days');
    await page.goto('./?theme=' + theme + '#/staff?show=done');
    await expect(page.locator('.queue-fields .field')).toHaveCount(4);
    await checkTargets(page.locator('.queue-tabs .tab'));
    for (const id of ['queue-status','queue-priority','queue-facility','queue-search','export-requests','go-reports']) {
      await expect(page.locator('#' + id)).toBeVisible();
    }
    await card(page, 'Holiday Market Trip').click();
    const jump = page.locator('#request-jump');
    await expect(jump).toBeInViewport({ratio:1});
    await checkTargets(jump.getByRole('button'));
    for (const [label, target] of [
      ['Status and owners','#lanes'], ['Reply','#thread-text'], ['Files','#request-files'],
      ['Collaborators','#collaborators'], ['Merge','#merge-into'], ['History','#history summary'],
    ]) {
      await jump.getByRole('button', {name:label, exact:true}).click();
      await expect(page.locator(target)).toBeFocused();
      await expect(page.locator(target)).toBeInViewport();
    }
    for (const id of ['req-priority','thread-files','related-input','history']) {
      await expect(page.locator('#' + id)).toBeVisible();
    }
    await expect(laneStatus(page, 'print')).toBeVisible();
    await expect(laneOwner(page, 'print')).toBeVisible();
    await expect(page.locator('#demo-banner')).toBeVisible();
    await expect(page.locator('#site-footer')).toBeVisible();
  });
}

async function checkTargets(locator) {
  const rects = await locator.evaluateAll(nodes => nodes.map(node => {
    const {x,y,width,height} = node.getBoundingClientRect();
    return {x,y,width,height};
  }));
  for (const [index, a] of rects.entries()) {
    expect(a.height).toBeGreaterThanOrEqual(44);
    expect(a.width).toBeGreaterThanOrEqual(44);
    for (const b of rects.slice(index + 1)) {
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x ||
        a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }
  }
}
