import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { STORE_KEY, HEADERS, EXTRA_HEADERS } from '../js/config.js';

const at = (page, id) => page.locator('#' + id);
const card = (page, id) => page.locator(`[data-test="queue-card"][data-request="${id}"]`);
const lane = (page, service) => page.locator(`[data-test="lane"][data-service="${service}"]`);
const firstSample = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).requests[0].id, STORE_KEY);
const requestData = (page, id) => page.evaluate(({key,id}) =>
  JSON.parse(localStorage.getItem(key)).requests.find(r => r.id === id), {key:STORE_KEY,id});
const preview = page => at(page, 'sheet');

async function sendEvent(page, {title, org, services = ['print'], quantity, attachment} = {}) {
  await at(page, 'fill-sample').click();
  await at(page, 'btn-next').click();
  if (title) await at(page, 'f-title').fill(title);
  if (org) {
    await at(page, 'f-facilityId').selectOption({label:'Outside organization'});
    await at(page, 'f-org').fill(org);
  }
  await at(page, 'btn-next').click();
  for (const service of services) await at(page, 'svc-' + service).check();
  if (quantity) {
    await at(page, 'f-sizes-A4').check();
    const printQuantity = page.getByLabel('How many A4?');
    await printQuantity.fill(quantity);
    expect(await printQuantity.evaluate(control => control.validity.stepMismatch)).toBe(false);
  }
  if (attachment) {
    await at(page, 'f-files').setInputFiles(attachment);
    await expect(page.locator('[data-test=file-item]')).toContainText(attachment.name);
  }
  await at(page, 'btn-next').click();
  await at(page, 'btn-send').click();
  return at(page, 'confirmation-number').innerText();
}

async function ask(page, service, text) {
  await at(page, 'thread-text').fill(text);
  await at(page, 'thread-about').selectOption({label:service});
  await at(page, 'reply-needs-answer').check();
  await at(page, 'btn-reply').click();
}

async function publishSnapshot(page, form) {
  await page.evaluate(({key, form}) => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.revision++;
    saved.requests[0].event.title = 'Sample changed title';
    if (form === 'mail') saved.mail = [1];
    if (form === 'activities') saved.activities = [1];
    if (form === 'notices') saved.notices = [1];
    if (form === 'date number') saved.requests[0].submittedAt = 123;
    if (form === 'date string') saved.requests[0].submittedAt = 'invalid date';
    if (form === 'hours') saved.activities[0].info.week[0] = 123;
    if (form === 'outbox to' || form === 'outbox cc') {
      saved.requests[0].outbox = [{
        at: saved.requests[0].submittedAt, trigger:'received', to:[], cc:[],
        [form.slice('outbox '.length)]:'sample@example.com',
      }];
    }
    localStorage.setItem(key, JSON.stringify(saved));
  }, {key:STORE_KEY, form});
}

test('two windows see your request, question and answer while preserving the draft and roles', async ({page:staff, context}) => {
  await staff.goto('./#/');
  const requester = await context.newPage();
  await requester.goto('./#/');
  await at(staff, 'staff-toggle').click();
  await at(staff, 'team-all').click();
  await at(requester, 'start-request').click();
  const id = await sendEvent(requester);
  await expect(card(staff, id)).toBeVisible();
  expect(await at(staff, 'queue-list').locator('[data-test=queue-card]').nth(2).getAttribute('data-request')).toBe(id);
  await card(staff, id).click();
  await at(requester, 'sent-status').click();
  await at(requester, 'status-message').fill('Sample note');
  await at(requester, 'status-send').click();
  await expect(at(staff, 'thread')).toContainText('Sample note');

  const message = at(requester, 'status-message');
  await message.fill('half');
  const before = await message.evaluate(el => {
    el.setSelectionRange(1, 3);
    return scrollY;
  });
  await ask(staff, 'Flyers or posters', 'Which sizes?');
  await expect(at(requester, 'needs-you')).toContainText('Which sizes?');
  await expect(message).toHaveValue('half');
  expect(await message.evaluate(el => [el.selectionStart, el.selectionEnd, scrollY])).toEqual([1, 3, before]);
  await at(requester, 'status-send').click();
  const status = lane(staff, 'print').locator('[data-test=lane-status]');
  await expect(status).toHaveValue('inprogress');
  await status.selectOption('done');
  await expect.poll(async () => (await requestData(staff, id)).jobs[0].status).toBe('done');

  await Promise.all([staff.reload(), requester.reload()]);
  await expect(at(requester, 'nav-queue')).toHaveCount(0);
  await expect(at(staff, 'nav-queue')).toBeVisible();
  for (const page of [staff, requester]) {
    await expect(at(page, 'app')).toContainText('Sample note');
    await expect(at(page, 'app')).toContainText('half');
    await expect(at(page, 'app')).toContainText('Done');
  }
});

test('missing a storage event cannot erase a newer change to your request', async ({page:staff, context}) => {
  await staff.addInitScript(() => {
    window.addEventListener('storage', event => event.stopImmediatePropagation(), true);
    document.addEventListener('visibilitychange', event => event.stopImmediatePropagation(), true);
  });
  await staff.goto('./#/staff');
  const id = await firstSample(staff);
  await staff.goto('./#/staff/' + id);
  const requester = await context.newPage();
  await requester.goto('./#/status/' + id);
  await at(requester, 'status-message').fill('Sample newer reply');
  await at(requester, 'status-send').click();
  await expect.poll(async () => (await requestData(requester, id)).thread.at(-1)?.text).toBe('Sample newer reply');
  await at(staff, 'req-priority').selectOption('low');
  await expect(at(staff, 'stale-note')).toHaveText('Another window changed this request. Please do your last step again.');
  await expect(at(staff, 'thread')).toContainText('Sample newer reply');
  await expect(at(staff, 'req-priority')).toHaveValue('critical');
  expect((await requestData(staff, id)).thread.at(-1)?.text).toBe('Sample newer reply');

  await at(requester, 'status-message').fill('Sample newest reply');
  await at(requester, 'status-send').click();
  await expect.poll(async () => (await requestData(requester, id)).thread.at(-1)?.text).toBe('Sample newest reply');
  await at(staff, 'thread-text').fill('Sample staff draft');
  await at(staff, 'btn-reply').click();
  await expect(at(staff, 'thread')).toContainText('Sample newest reply');
  await expect(at(staff, 'thread-text')).toHaveValue('Sample staff draft');
  expect((await requestData(staff, id)).thread.at(-1)?.text).toBe('Sample newest reply');
});

for (const [mutant, forms] of [
  ['n4', ['mail','activities','notices']],
  ['n5', ['date number','date string']],
  ['n9', ['hours']],
  ['M5', ['outbox to','outbox cc']],
]) {
  test(`${mutant} rejects a whole snapshot and keeps the last good calendar`, async ({page:viewer, context}) => {
    const errors = [];
    viewer.on('pageerror', error => errors.push(error.message));
    await viewer.addInitScript(() => window.addEventListener('storage', event => {
      if (event.key === 'mktdemo.v1') window.storageEvents = (window.storageEvents || 0) + 1;
    }));
    await viewer.goto('./#/calendar?view=list');
    const id = await firstSample(viewer);
    const original = viewer.locator(`[data-test=cal-event][data-request="${id}"]`).first();
    await expect(original).toContainText('Fall Fest 5K');
    const writer = await context.newPage();
    await writer.goto('./#/');
    for (const [index, form] of forms.entries()) {
      // Reset the writer's raw copy to the valid data before each independent variant.
      if (index === 0) await writer.evaluate(key => { window.goodSnapshot = localStorage.getItem(key); }, STORE_KEY);
      await writer.evaluate(key => { localStorage.setItem(key, window.goodSnapshot); }, STORE_KEY);
      await publishSnapshot(writer, form);
      await expect.poll(() => viewer.evaluate(() => window.storageEvents || 0)).toBe(index * 2 + 1);
      await expect(original).toContainText('Fall Fest 5K');
      expect(errors).toEqual([]);
    }
    if (mutant === 'n5') {
      await viewer.goto('./#/staff/reports');
      await expect(viewer.getByRole('heading', {name:'Reports'})).toBeVisible();
      expect(errors).toEqual([]);
    }
  });
}

test('n7 consumes an external save once and retains later memory-only work across navigation', async ({page:editor, context}) => {
  await editor.goto('./#/staff');
  const id = await firstSample(editor);
  await editor.goto('./#/staff/' + id);
  const writer = await context.newPage();
  await writer.goto('./#/');
  await publishSnapshot(writer);
  await expect(editor.getByRole('heading', {name:'Sample changed title'})).toBeVisible();
  await editor.evaluate(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(item, value) {
      if (this === localStorage && item === key) throw new DOMException('Sample storage failure', 'QuotaExceededError');
      return setItem.call(this, item, value);
    };
  }, STORE_KEY);
  await at(editor, 'req-priority').selectOption('low');
  await expect(at(editor, 'store-note')).toBeVisible();
  expect((await requestData(editor, id)).priority).toBe('critical');
  await at(editor, 'nav-queue').click();
  await card(editor, id).click();
  await expect(at(editor, 'req-priority')).toHaveValue('low');
});

test('n10 strips invisible print organization names before classifying a request', async ({page}) => {
  for (const [index, org] of ['\u200B','\u2028\u2029'].entries()) {
    await page.goto('./#/other');
    await at(page, 'o-kind-print').check();
    await at(page, 'o-org').fill(org);
    await at(page, 'o-name').fill('Sample Planner');
    await at(page, 'o-email').fill('sample@example.com');
    await at(page, 'o-title').fill('Sample print request ' + index);
    await at(page, 'o-text').fill('Sample print details.');
    await at(page, 'o-send').click();
    const id = await at(page, 'confirmation-number').innerText();
    expect((await requestData(page, id)).event.facilityId).toBe('');
  }
  await at(page, 'staff-toggle').click();
  await at(page, 'queue-facility').selectOption({label:'Outside customers'});
  await expect(at(page, 'queue-list').locator('[data-test=queue-card]')).toHaveCount(0);
});

test('the trial strip names the roles and switches sides on the same request', async ({page}) => {
  await page.goto('./#/');
  await expect(at(page, 'role-now')).toHaveText('You are trying: Requester');
  await at(page, 'role-switch').click();
  await expect(at(page, 'role-now')).toHaveText('Marketing — Maya Chen (Design)');
  await expect(page.getByRole('heading', {name:'Design queue'})).toBeVisible();
  await expect(at(page, 'acting-as').locator('option[value=priya]')).toHaveText('Priya Nair — Flash');
  await at(page, 'acting-as').selectOption('priya');
  await expect(at(page, 'role-now')).toHaveText('Marketing — Priya Nair (Flash)');
  await expect(page.getByRole('heading', {name:'Flash queue'})).toBeVisible();
  const otherRequest = at(page, 'queue-list').locator('[data-test=queue-card]').nth(1);
  const id = await otherRequest.getAttribute('data-request');
  expect(id).not.toBe(await firstSample(page));
  await otherRequest.click();
  await expect(at(page, 'staff-request-id')).toHaveText(id);
  await at(page, 'role-switch').click();
  await expect(at(page, 'status-id')).toHaveText(id);
  await expect(at(page, 'role-now')).toHaveText('You are trying: Requester');
  await at(page, 'role-switch').click();
  await expect(at(page, 'staff-request-id')).toHaveText(id);
  await at(page, 'demo-role').selectOption('mgrA');
  await expect(at(page, 'role-now')).toHaveText('Activity manager — Avery Lane (hours only)');
  await at(page, 'role-switch').click();
  await expect(at(page, 'start-request')).toBeVisible();
  await at(page, 'role-switch').click();
  await at(page, 'team-all').click();
  await expect(at(page, 'role-now')).toContainText('· all teams');
  await page.goto('./#/calendar?view=list&readonly=1');
  await expect(at(page, 'role-switch')).toHaveCount(0);
  await expect(at(page, 'demo-banner')).toBeVisible();
  await expect(at(page, 'site-footer')).toBeVisible();
});

test('the trial strip fits under the header in all six designs', async ({page}) => {
  for (const design of ['a','a-light','b','c','current','original']) {
    await page.goto('./?theme=' + design + '#/staff?team=all');
    await expect(page.locator('html')).toHaveAttribute('data-theme', design);
    await expect(at(page, 'role-now')).toContainText('all teams');
    const boxes = await page.evaluate(() => {
      const strip = document.getElementById('trial-bar').getBoundingClientRect();
      const button = document.getElementById('role-switch').getBoundingClientRect();
      const role = document.getElementById('role-now').getBoundingClientRect();
      const header = document.querySelector('.site-head').getBoundingClientRect();
      return {height:strip.height, gap:strip.top-header.bottom, button:button.height, role:role.height, width:strip.width};
    });
    expect(boxes.gap, design).toBeGreaterThanOrEqual(0);
    expect(boxes.button, design).toBeGreaterThanOrEqual(44);
    expect(boxes.role, design).toBeLessThan(30);
    expect(boxes.height, design).toBeLessThanOrEqual(boxes.button + boxes.role + 2);
    expect(boxes.width, design).toBeLessThanOrEqual(page.viewportSize().width);
    if (page.viewportSize().width === 390) {
      for (const id of ['role-now','role-switch','nav-mail','mail-count','try-link']) {
        const fontSize = await at(page, id).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
        expect(fontSize, design + ' ' + id).toBeGreaterThanOrEqual(14);
        if (['role-switch','nav-mail','try-link'].includes(id)) expect((await at(page, id).boundingBox()).height).toBeGreaterThanOrEqual(44);
      }
    }
  }
});

test('demo mail carries the receipt, question, answer and finished update to the right sides', async ({page}) => {
  const subject = trigger => page.locator(`[data-test=mail-item][data-trigger="${trigger}"]`).first();
  const openMail = async () => {
    await at(page, 'nav-mail').click();
    await expect(page.getByRole('heading', {name:'Demo mailbox'})).toBeVisible();
    await expect(at(page, 'app').getByText(/Nothing is sent\./)).toBeVisible();
  };
  await page.goto('./#/');
  await expect(at(page, 'nav-mail')).toBeVisible();
  await openMail();
  await expect(at(page, 'app')).toContainText('No mail yet. Send a sample request to see your receipt here.');
  await at(page, 'nav-request').click();
  const id = await sendEvent(page, {title:'Sample mailbox event', services:['print','flash']});
  await expect(at(page, 'mail-count')).toHaveText('1');
  await openMail();
  await subject('received').click();
  await expect(preview(page)).toContainText('To: jordan.hale@example.com');
  await expect(preview(page)).toContainText(id);
  await expect(preview(page)).toContainText('Teams told: Design, Flash');
  await expect(at(page, 'mail-count')).toHaveText('0');
  await preview(page).getByRole('link', {name:'Open your request'}).click();
  await expect(at(page, 'status-id')).toHaveText(id);

  await at(page, 'role-switch').click();
  await at(page, 'acting-as').selectOption('priya');
  await expect(at(page, 'mail-count')).toHaveText('1');
  await openMail();
  await at(page, 'mail-everyone').click();
  await expect(page.getByRole('heading', {name:'Email log'})).toBeVisible();
  await at(page, 'mail-mine').click();
  await subject('new-work').click();
  await expect(preview(page)).toContainText('To: priya@example.com');
  await preview(page).getByRole('link', {name:'Open the request'}).click();
  await expect(at(page, 'staff-request-id')).toHaveText(id);
  await lane(page, 'flash').getByRole('button', {name:'Take it'}).click();

  const question = 'Can we print <b>two lines</b>?';
  await ask(page, 'Flash magazine listing', question);
  await at(page, 'role-switch').click();
  await expect(at(page, 'mail-count')).toHaveText('1');
  await openMail();
  await subject('staff-reply').click();
  await expect(preview(page)).toContainText(question);
  await expect(preview(page).locator('b')).toHaveCount(0);
  await expect(preview(page)).not.toContainText(/\bticket\b/i);
  await preview(page).getByRole('link', {name:'Open your request'}).click();
  await expect(at(page, 'needs-you')).toContainText(question);
  await at(page, 'status-message').fill('Sample answer');
  await at(page, 'status-send').click();
  await expect(at(page, 'needs-you')).toHaveCount(0);
  await at(page, 'role-switch').click();
  await openMail();
  await expect(subject('requester-replied')).toContainText('The requester replied');
  await subject('requester-replied').click();
  await preview(page).getByRole('link', {name:'Open the request'}).click();

  await at(page, 'thread-text').fill('Sample reply without an email');
  await at(page, 'reply-noemail').check();
  await at(page, 'btn-reply').click();
  await lane(page, 'print').locator('[data-test=lane-status]').selectOption('done');
  await lane(page, 'flash').locator('[data-test=lane-status]').selectOption('done');
  await at(page, 'role-switch').click();
  await expect(at(page, 'mail-count')).toHaveText('1');
  await openMail();
  const rows = page.locator('[data-test=mail-item]');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Your request is finished');
  await expect(at(page, 'app')).not.toContainText(/\bticket\b/i);
  await expect(at(page, 'demo-banner')).toBeVisible();
  await expect(at(page, 'site-footer')).toBeVisible();
});

test('your outside request exports the organization in Notes and retains a staff section edit', async ({page}) => {
  const exportFile = async format => {
    await at(page, 'download-toggle').click();
    const download = page.waitForEvent('download');
    await at(page, 'export-' + format).click();
    const path = await (await download).path();
    const output = await readFile(path, 'utf8');
    if (await at(page, 'download-menu').evaluate(el => el.open)) await at(page, 'download-toggle').click();
    return output;
  };
  await page.goto('./#/request');
  const id = await sendEvent(page, {title:'Sample outside calendar event', org:'Sample Scouts'});
  await page.goto('./#/calendar?view=list');
  const original = await exportFile('csv');
  expect(original.split('\r\n')[1]).toBe([...HEADERS,...EXTRA_HEADERS].map(header => '"' + header + '"').join(','));
  expect(original.split('\r\n').find(row => row.endsWith('"' + id + '"'))).toContain('"Outside: Sample Scouts"');
  await page.goto('./#/staff/' + id);
  await at(page, 'cal-section').fill('TEST');
  await at(page, 'cal-section').blur();
  await expect.poll(async () => (await requestData(page, id)).event.section).toBe('TEST');
  await page.goto('./#/calendar?view=list');
  const edited = (await exportFile('csv')).split('\r\n').find(row => row.endsWith('"' + id + '"'));
  expect(edited).toContain('"TEST"');
  expect(edited).toContain('"Outside: Sample Scouts"');
  expect(await exportFile('xls')).toContain('>Outside: Sample Scouts</td>');
  expect(await exportFile('ics')).toContain('DESCRIPTION:Outside: Sample Scouts');
});

test('Marketing can start your caller request with the existing staff box ticked', async ({page}) => {
  await page.goto('./#/staff');
  await at(page, 'acting-as').selectOption('taylor');
  await expect(at(page, 'new-for-caller')).toBeVisible();
  expect(await at(page, 'new-for-caller').evaluate(el =>
    el.getBoundingClientRect().bottom < document.querySelector('[data-test=queue-card]').getBoundingClientRect().top)).toBe(true);
  await at(page, 'new-for-caller').click();
  await expect(at(page, 'step-1')).toBeVisible();
  await expect(at(page, 'f-bystaff')).toBeChecked();
  const id = await sendEvent(page, {title:'Sample caller event'});
  await page.goto('./#/staff/' + id);
  await at(page, 'history').locator('summary').click();
  await expect(at(page, 'history')).toContainText('Sent in by staff (Taylor Reed)');
  await at(page, 'role-switch').click();
  await at(page, 'nav-mail').click();
  await page.locator('[data-test=mail-item][data-trigger=opened-for-you]').click();
  await expect(preview(page)).toContainText('Staff opened this request for you');
  await at(page, 'sheet-close').click();
  await page.goto('./#/request?caller=1');
  await expect(at(page, 'f-bystaff')).toHaveCount(0);
});

async function expectTapTargets(page, selector) {
  const links = page.locator(selector);
  await expect(links.first()).toBeVisible();
  expect(await links.evaluateAll(nodes => nodes.flatMap(node => {
    const {width, height} = node.getBoundingClientRect();
    return width >= 44 && height >= 44 ? [] : [{text:node.textContent, width, height}];
  })), selector).toEqual([]);
}

test('Original Site links have 44-pixel tap targets at 390 pixels', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  const targets = selector => expectTapTargets(page, selector);
  await page.goto('./?theme=original#/status');
  await targets('#status-example');
  await targets('#try-link');
  const mailEnd = await at(page, 'mail-count').evaluate(el => el.getBoundingClientRect().right);
  const guideStart = await at(page, 'try-link').evaluate(el => el.getBoundingClientRect().left);
  expect(mailEnd).toBeLessThan(guideStart);
  await page.goto('./?theme=original#/request');
  await at(page, 'fill-sample').click();
  await at(page, 'btn-next').click();
  await at(page, 'activity-info').locator('summary').click();
  await targets('#activity-info a');
  await at(page, 'btn-next').click();
  await at(page, 'svc-print').check();
  await at(page, 'btn-next').click();
  for (const step of [1, 2, 3]) await targets('#edit-' + step);
  await at(page, 'btn-send').click();
  await targets('#sent-calendar');

  await page.goto('./?theme=original#/calendar?readonly=1&view=month');
  await targets('a.daybtn');
  const daysFit = await page.locator('a.daybtn').evaluateAll(days => days.every(day => {
    const target = day.getBoundingClientRect();
    const cell = day.parentElement.getBoundingClientRect();
    return target.left >= cell.left && target.right <= cell.right;
  }));
  expect(daysFit, 'Calendar day links fit within their cells').toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.goto('./?theme=original#/staff');
  await targets('#go-emails');
  const id = await firstSample(page);
  await page.goto('./?theme=original#/staff/' + id);
  await targets('#app a[href="#/staff"]:visible');
  await targets('#see-as-requester');
  await targets('#open-calendar');
  await page.goto('./?theme=original#/staff/emails');
  await targets('[data-test=email-entry] a[href^="#/staff/"]');
});

for (const width of [768, 1280]) {
  test(`Original Site links have 44-pixel tap targets at ${width} pixels`, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await page.goto('./?theme=original#/status');
    await expectTapTargets(page, '#status-example');
    await page.goto('./?theme=original#/request');
    await at(page, 'fill-sample').click();
    await at(page, 'btn-next').click();
    await at(page, 'btn-next').click();
    await at(page, 'svc-print').check();
    await at(page, 'btn-next').click();
    await expectTapTargets(page, '#edit-1, #edit-2, #edit-3');
    await page.goto('./?theme=original#/staff');
    await page.locator('[data-test=queue-card]').first().click();
    await expectTapTargets(page, '#app a[href="#/staff"]:visible');
    await expectTapTargets(page, '#see-as-requester');
  });
}

test('Original Site staff jumps clear the sticky banner', async ({page}) => {
  await page.goto('./?theme=original#/staff');
  await page.locator('[data-test=queue-card]').first().click();
  await expect(at(page, 'demo-banner')).toHaveCSS('position', 'sticky');
  const tools = at(page, 'request-jump');
  for (const [label, selector] of [
    ['Files', '#request-files h2'],
    ['Status and owners', '#lanes h2'],
    ['Collaborators', '#collaborators h2'],
    ['Reply', '#thread-text'],
  ]) {
    await test.step(label, async () => {
      await tools.getByRole('button', {name:label, exact:true}).click();
      const target = page.locator(selector);
      await expect.poll(() => target.evaluate(node => {
        const {top, bottom, height} = node.getBoundingClientRect();
        const bannerBottom = document.querySelector('#demo-banner').getBoundingClientRect().bottom;
        return height > 0 && top >= bannerBottom && bottom <= innerHeight;
      }), `${label} is fully visible below the banner`).toBe(true);
      if (label === 'Reply') await expect(target).toBeFocused();
    });
  }
});

test('Original Site calendar list month jumps clear the sticky banner', async ({page}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 4, 12));
  await page.goto('./?theme=original#/calendar?view=list');
  await expect(at(page, 'demo-banner')).toHaveCSS('position', 'sticky');
  await page.getByRole('navigation', {name:'Jump to a month'}).getByRole('link', {name:'May', exact:true}).click();
  await expect(page).toHaveURL(/m=2027-05/);
  const heading = at(page, 'mon-2027-05').getByRole('heading', {name:'May 2027'});
  await expect(heading).toBeVisible();
  await expect.poll(() => heading.evaluate(node => {
    const {top, bottom} = node.getBoundingClientRect();
    const bannerBottom = document.querySelector('#demo-banner').getBoundingClientRect().bottom;
    return Math.min(top - bannerBottom, innerHeight - bottom);
  }), 'May heading is fully visible below the banner').toBeGreaterThanOrEqual(0);
});

for (const width of [320, 360]) {
  test(`Original Site calendar day links fit at ${width} pixels`, async ({page}) => {
    await page.setViewportSize({width, height:844});
    await page.goto('./?theme=original#/calendar?readonly=1&view=month');
    const days = page.locator('a.daybtn');
    await expect(days.first()).toBeVisible();
    expect(await days.count()).toBeGreaterThan(7);
    const overlaps = await days.evaluateAll(nodes => {
      const boxes = nodes.map(node => node.getBoundingClientRect());
      return boxes.reduce((count, a, i) => count + boxes.slice(i + 1).filter(b =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      ).length, 0);
    });
    expect(overlaps, 'Overlapping calendar day link pairs').toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('Original Site hides the footer About link on the read-only calendar', async ({page}) => {
  await page.goto('./?theme=original#/calendar?readonly=1&view=month');
  await expect(at(page, 'readonly-tag')).toBeVisible();
  await expect(at(page, 'site-footer')).toBeVisible();
  const about = at(page, 'about-link');
  await expect(about).toHaveAttribute('hidden', '');
  await expect(about).toBeHidden();
});

test('Original Site requester screens use request wording', async ({page}) => {
  const clean = async () => {
    await expect(page.locator('body')).not.toContainText(/\btickets?\b/i, {useInnerText:true});
    for (const role of ['button', 'link']) {
      await expect(page.getByRole(role, {name:/\btickets?\b/i})).toHaveCount(0);
    }
  };

  for (const [route, hook] of [
    ['', '#start-request'], ['status', '#status-example'], ['other', '#o-send'],
    ['calendar?readonly=1', '#readonly-tag'], ['activities', '#app h1'],
    ['about', '#app h1'], ['try', '#app h1'], ['request', '#step-1'],
  ]) {
    await page.goto('./?theme=original#/' + route);
    await expect(page.locator(hook)).toBeVisible();
    await clean();
  }

  const id = await sendEvent(page);
  await clean();
  await at(page, 'sent-status').click();
  await expect(at(page, 'status-id')).toHaveText(id);
  await clean();
  await at(page, 'nav-mail').click();
  const receipt = page.locator('[data-test=mail-item][data-trigger=received]').first();
  await expect(receipt).toBeVisible();
  await clean();
  await receipt.click();
  await expect(preview(page)).toBeVisible();
  await clean();
});

test('print media keeps the summary and demo labels in six designs', async ({page}) => {
  await page.goto('./#/staff');
  const id = await firstSample(page);
  for (const design of ['a','a-light','b','c','current','original']) {
    await page.emulateMedia({media:'screen'});
    await page.goto('./?theme=' + design + '#/staff/' + id);
    await expect(page.locator('html')).toHaveAttribute('data-theme', design);
    await expect(at(page, 'history')).not.toHaveAttribute('open', '');
    await page.emulateMedia({media:'print'});
    await expect(at(page, 'staff-request-id')).toBeVisible();
    await expect(at(page, 'facts')).toBeVisible();
    await expect(at(page, 'lanes').locator('.pill').getByText('In progress', {exact:true}).first()).toBeVisible();
    await expect(at(page, 'lanes').locator('.print-fact').first()).toHaveText('Owner: Maya Chen');
    await expect(at(page, 'thread')).toContainText('Two sample sponsors asked');
    await expect(at(page, 'history').locator('li').first()).toBeVisible();

    for (const [hash, hook] of [['staff/' + id,'staff-request-id'], ['status/' + id,'status-id'], ['calendar?view=list','agenda']]) {
      await page.goto('./?theme=' + design + '#/' + hash);
      await expect(at(page, hook)).toBeVisible();
      await expect(at(page, 'demo-banner')).toBeVisible();
      await expect(at(page, 'demo-banner')).toContainText('sample data');
      await expect(at(page, 'site-footer')).toBeVisible();
      await expect(at(page, 'site-footer')).toContainText('Unofficial prototype');
      await expect(at(page, 'app').locator('button:visible,select:visible,nav:visible')).toHaveCount(0);
      await expect(at(page, 'trial-bar')).toBeHidden();
      await expect(at(page, 'theme-select')).toBeHidden();
      await expect(at(page, 'app').locator('h1')).toHaveCSS('color', 'rgb(17, 17, 17)');
      if (hash.startsWith('status')) await expect(at(page, 'app')).not.toContainText('Two sample sponsors asked');
      if (hook === 'agenda') await expect(at(page, hook).locator('.print-fact').filter({hasText:'Fall Fest 5K'})).toBeVisible();
    }
  }
});

test('background staff views refresh without writing and a returning tab checks the saved revision', async ({page:staff, context}) => {
  const returning = await context.newPage();
  for (const page of [staff, returning]) {
    await page.addInitScript(() => { document.hasFocus = () => false; });
  }
  await returning.addInitScript(() => {
    window.addEventListener('storage', event => event.stopImmediatePropagation(), true);
  });
  await staff.goto('./#/staff');
  const id = await firstSample(staff);
  await staff.goto('./#/staff/' + id);
  const target = await staff.evaluate(key => JSON.parse(localStorage.getItem(key)).requests[1].id, STORE_KEY);
  await at(staff, 'merge-into').fill(target);
  await at(staff, 'merge-go').click();
  await expect(at(staff, 'confirm-yes')).toBeVisible();

  await returning.goto('./#/staff/' + id);
  const requester = await context.newPage();
  await requester.goto('./#/status/' + id);
  const revision = () => requester.evaluate(key => JSON.parse(localStorage.getItem(key)).revision, STORE_KEY);
  const before = await revision();
  await at(requester, 'status-message').fill('Sample reply from another window');
  await at(requester, 'status-send').click();
  await expect(at(staff, 'confirm-yes')).toHaveCount(0);
  await expect(at(staff, 'thread')).toContainText('Sample reply from another window');
  await returning.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable:true, value:false});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(at(returning, 'thread')).toContainText('Sample reply from another window');
  expect(await revision()).toBe(before + 1);
  expect((await requestData(requester, id)).newReply).toBe(true);
  await returning.evaluate(() => {
    document.hasFocus = () => true;
    window.dispatchEvent(new Event('focus'));
  });
  await expect.poll(async () => (await requestData(requester, id)).newReply).toBe(false);
});

test('your reply survives navigation while the shared write lock is busy', async ({page, context}) => {
  await page.goto('./?theme=a#/staff');
  const id = await firstSample(page);
  await page.goto('./?theme=a#/status/' + id);
  const peer = await context.newPage();
  await peer.goto('./#/');
  await expect(at(peer, 'role-now')).toBeVisible();
  await peer.evaluate(key => {
    navigator.locks.request(key, () => new Promise(resolve => { window.releaseWrite = resolve; }));
  }, STORE_KEY);
  await expect.poll(() => peer.evaluate(() => typeof window.releaseWrite)).toBe('function');
  try {
    await at(page, 'status-message').fill('Sample reply while the write waits');
    await at(page, 'status-send').click();
    await page.goto('./#/staff/' + id);
  } finally { await peer.evaluate(() => window.releaseWrite()); }
  await expect(at(page, 'thread')).toContainText('Sample reply while the write waits');
});

test('M1 reload refuses a pending edit based on an older snapshot', async ({page:editor, context}) => {
  await editor.goto('./#/staff');
  const id = await firstSample(editor);
  await editor.goto('./#/staff/' + id);
  const writer = await context.newPage();
  await writer.goto('./#/');
  await writer.evaluate(key => {
    window.writerDone = navigator.locks.request(key, async () => {
      await new Promise(resolve => { window.writeNewer = resolve; });
      const saved = JSON.parse(localStorage.getItem(key));
      saved.revision++;
      saved.requests[0].priority = 'high';
      localStorage.setItem(key, JSON.stringify(saved));
    });
  }, STORE_KEY);
  await expect.poll(() => writer.evaluate(() => typeof window.writeNewer)).toBe('function');
  try {
    await at(editor, 'req-priority').selectOption('low');
    await expect.poll(() => editor.evaluate(() =>
      JSON.parse(sessionStorage.getItem('mktdemo.pending-write'))?.next.requests[0].priority)).toBe('low');
    await editor.reload({waitUntil:'commit'});
  } finally {
    await writer.evaluate(() => { window.writeNewer(); return window.writerDone; });
  }
  await expect(at(editor, 'req-priority')).toHaveValue('high');
  await expect(at(editor, 'stale-note')).toBeVisible();
  expect((await requestData(writer, id)).priority).toBe('high');
});

test('first render shows the saved request while another window holds the data lock', async ({page:holder, context}) => {
  await holder.goto('./#/');
  const id = await firstSample(holder);
  await holder.evaluate(key => {
    window.lockDone = navigator.locks.request(key, () => new Promise(resolve => { window.release = resolve; }));
  }, STORE_KEY);
  await expect.poll(() => holder.evaluate(() => typeof window.release)).toBe('function');
  const reader = await context.newPage();
  try {
    const before = await requestData(holder, id);
    await reader.goto('./#/staff/' + id, {waitUntil:'commit'});
    await expect(at(reader, 'staff-request-id')).toHaveText(id, {timeout:5000});
    await expect(at(reader, 'demo-banner')).toBeVisible();
    await expect(at(reader, 'site-footer')).toBeVisible();
    expect(await requestData(holder, id)).toEqual(before);
  } finally {
    await holder.evaluate(() => { window.release(); return window.lockDone; });
  }
});

test('a refused quiet save refreshes the request and shows the stale note', async ({page:editor, context}) => {
  await editor.addInitScript(() => {
    window.addEventListener('storage', event => event.stopImmediatePropagation(), true);
    document.addEventListener('visibilitychange', event => event.stopImmediatePropagation(), true);
    document.hasFocus = () => false;
  });
  const writer = await context.newPage();
  await writer.goto('./#/');
  const id = await firstSample(writer);
  await writer.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.revision++;
    saved.requests[0].newReply = true;
    localStorage.setItem(key, JSON.stringify(saved));
  }, STORE_KEY);
  await editor.goto('./#/staff/' + id);
  await expect(at(editor, 'staff-request-id')).toHaveText(id);
  await publishSnapshot(writer);
  await editor.evaluate(() => {
    document.hasFocus = () => true;
    window.dispatchEvent(new Event('focus'));
  });
  await expect(at(editor, 'stale-note')).toBeVisible();
  await expect(editor.getByRole('heading', {name:'Sample changed title'})).toBeVisible();
  await at(editor, 'req-priority').selectOption('low');
  await expect.poll(async () => (await requestData(writer, id)).priority).toBe('low');
  expect((await requestData(writer, id)).event.title).toBe('Sample changed title');
});

test('a competing lock-free save at the same revision shows the stale note', async ({page:editor, context}) => {
  await editor.addInitScript(() => {
    navigator.locks.request = () => Promise.reject(new DOMException('Locks denied', 'SecurityError'));
  });
  await editor.goto('./#/staff');
  const id = await firstSample(editor);
  await editor.goto('./#/staff/' + id);
  const writer = await context.newPage();
  await writer.goto('./#/');
  // Model the other writer reading before the edit and winning the write after it.
  await writer.evaluate(key => { window.beforeEdit = JSON.parse(localStorage.getItem(key)); }, STORE_KEY);
  await at(editor, 'req-priority').selectOption('low');
  await expect.poll(async () => (await requestData(editor, id)).priority).toBe('low');
  await writer.evaluate(key => {
    window.beforeEdit.revision++;
    window.beforeEdit.requests[0].priority = 'high';
    localStorage.setItem(key, JSON.stringify(window.beforeEdit));
  }, STORE_KEY);
  await expect(at(editor, 'stale-note')).toBeVisible();
  await expect(at(editor, 'req-priority')).toHaveValue('high');
});

test('the caller form keeps step 3 and the draft after reloading', async ({page}) => {
  await page.goto('./#/staff');
  await at(page, 'new-for-caller').click();
  await expect(at(page, 'f-bystaff')).toBeChecked();
  await at(page, 'fill-sample').click();
  await at(page, 'f-bystaff').uncheck();
  await at(page, 'btn-next').click();
  await at(page, 'f-title').fill('Sample caller draft');
  await at(page, 'btn-next').click();
  await at(page, 'svc-print').check();
  await page.reload();
  await expect(at(page, 'step-3')).toBeVisible();
  await expect(at(page, 'svc-print')).toBeChecked();
  await at(page, 'btn-back').click();
  await expect(at(page, 'f-title')).toHaveValue('Sample caller draft');
  await at(page, 'btn-back').click();
  await expect(at(page, 'f-bystaff')).not.toBeChecked();
});

const queueModule = '**/js/lazy/staff-queue.js';

test('M6 queue shows loading and a side switch during the delay wins', async ({page}) => {
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  await page.route(queueModule, async route => {
    await delayed;
    await route.continue();
  });
  await page.goto('./#/');
  const loaded = page.waitForResponse(queueModule);
  try {
    await at(page, 'role-switch').click();
    await expect(at(page, 'app').getByRole('status')).toHaveText('Loading page…');
    await at(page, 'role-switch').click();
    await expect(at(page, 'start-request')).toBeVisible();
  } finally {
    release();
    await loaded;
  }
  await expect(at(page, 'start-request')).toBeVisible();
  await expect(at(page, 'queue-list')).toHaveCount(0);
});

test('M6 queue sync uses the cached view without a loading flash', async ({page, context}) => {
  await page.goto('./#/staff?team=all');
  const id = await firstSample(page);
  await expect(card(page, id)).toBeVisible();
  await at(page, 'app').evaluate(app => {
    window.loadingShown = false;
    new MutationObserver(records => {
      if (records.some(record => Array.from(record.addedNodes).some(node =>
        node.textContent === 'Loading page…'))) window.loadingShown = true;
    }).observe(app, {childList:true});
  });
  const writer = await context.newPage();
  await writer.goto('./#/');
  await publishSnapshot(writer);
  await expect(card(page, id)).toContainText('Sample changed title');
  expect(await page.evaluate(() => window.loadingShown)).toBe(false);
});

test('M6 queue shows the retry message when the module returns 404', async ({page}) => {
  await page.route(queueModule, route => route.fulfill({status:404}));
  await page.goto('./#/staff');
  await expect(at(page, 'app').getByRole('button', {name:'Page could not load. Try again', exact:true})).toBeVisible();
  await expect(at(page, 'demo-banner')).toBeVisible();
  await expect(at(page, 'site-footer')).toBeVisible();
});

const guide = page => page.locator('[data-test=try-path]').first();
const trialFile = (name, buffer) => ({name, mimeType:'application/json', buffer});
const requestCards = page => at(page, 'queue-list').locator('[data-test=queue-card]');

test('trial guide opens from Home and About, keeps ticks and starts the chosen role in every design', async ({page}) => {
  for (const design of ['a','a-light','b','c','current','original']) {
    await page.goto('./?theme=' + design + '#/');
    const link = at(page, 'try-link');
    await expect(link).toHaveText(design === 'a' ? 'New here? Try the step-by-step guide' : 'Guide');
    expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await link.click();
    await expect(page.getByRole('heading', {level:1})).toHaveText('Try the whole process');
    await expect(at(page, 'try-link')).toHaveText('Guide');
    await expect(at(page, 'demo-banner')).toBeVisible();
    await expect(at(page, 'site-footer')).toBeVisible();
    await expect(page.locator('[data-test=try-role]')).toHaveCount(8);
    await expect(page.locator('[data-test=try-path]')).toHaveCount(8);
    expect(await page.locator('.try-step .btn,.try-tick').evaluateAll(elements =>
      elements.every(el => el.getBoundingClientRect().height >= 44))).toBe(true);
    await page.emulateMedia({media:'print'});
    await expect(at(page, 'trial-bar')).toBeHidden();
    await expect(at(page, 'demo-banner')).toBeVisible();
    await expect(at(page, 'site-footer')).toBeVisible();
    await expect(guide(page).locator('li').last()).toContainText('Print the request');
    await expect(page.getByRole('button', {name:'Print this guide'})).toBeHidden();
    await expect(page.getByRole('heading', {name:'Pick a side'})).toBeHidden();
    await page.emulateMedia({media:'screen'});
    const tick = guide(page).getByRole('checkbox').first();
    await expect(at(page, 'trial-save')).toBeVisible();
    await expect(at(page, 'trial-load')).toBeVisible();
    await tick.check();
    await page.reload();
    await expect(tick).toBeChecked();
    await page.locator('[data-test=try-role]').getByText('Marketing — Flash', {exact:true}).click();
    await expect(page.getByRole('heading', {name:'Flash queue'})).toBeVisible();
    await expect(at(page, 'role-now')).toHaveText('Marketing — Priya Nair (Flash)');
    await at(page, 'try-link').click();
    await page.locator('[data-test=try-role]').getByText('Marketing lead (all teams)', {exact:true}).click();
    await expect(at(page, 'team-all')).toHaveAttribute('aria-current', 'true');
    await at(page, 'about-link').click();
    await page.getByRole('link', {name:'Try the whole process'}).click();
    await expect(guide(page)).toBeVisible();
  }
});

test('trial guide retries a failed lazy load without losing the demo shell', async ({page}) => {
  await page.route('**/js/lazy/try.js', route => route.abort());
  await page.goto('./#/');
  await at(page, 'try-link').click();
  await expect(page.getByRole('button', {name:'Page could not load. Try again'})).toBeVisible();
  await expect(at(page, 'demo-banner')).toBeVisible();
  await expect(at(page, 'site-footer')).toBeVisible();
});

async function walkThrough(design, {page:requester, context}, testInfo) {
  const desktop = testInfo.project.name === 'desktop';
  const staff = desktop ? await context.newPage() : requester;
  const step = async (target, index, locator) => {
    await at(target, 'try-link').click();
    await guide(target).locator('li').nth(index - 1).getByRole('link').click();
    if (locator) await expect(locator).toBeVisible();
  };
  const openMail = async (page, trigger, name) => {
    await page.locator(`[data-test=mail-item][data-trigger="${trigger}"]`).first().click();
    await expect(preview(page)).toContainText(name);
    await preview(page).getByRole('link', {name:'Open your request'}).click();
  };
  await requester.goto('./?theme=' + design + '#/');
  await step(requester, 1, at(requester, 'start-request'));
  await at(requester, 'start-request').click();
  await at(requester, 'fill-sample').click();
  await at(requester, 'btn-next').click();
  await step(requester, 2, at(requester, 'f-date'));
  const day = await requester.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  });
  const title = 'Sample guide event';
  await at(requester, 'f-title').fill(title);
  await at(requester, 'f-date').fill(day);
  await at(requester, 'btn-next').click();
  await step(requester, 3, at(requester, 'svc-print'));
  for (const service of ['print','flash','sponsorship']) await at(requester, 'svc-' + service).check();
  await at(requester, 'f-files').setInputFiles({name:'sample.png', mimeType:'image/png', buffer:Buffer.from('sample')});
  await at(requester, 'btn-next').click();
  await at(requester, 'btn-send').click();
  await expect(at(requester, 'confirmation-number')).toHaveCount(1);
  const id = await at(requester, 'confirmation-number').innerText();
  await step(requester, 4, requester.getByRole('heading', {name:'Demo mailbox'}));
  await openMail(requester, 'received', 'Teams told: Design, Flash, Sponsorship');
  await expect(requester.locator('body')).not.toContainText(/\bticket\b/i);
  await expect(requester.getByRole('link', {name:/\bticket\b/i})).toHaveCount(0);

  if (desktop) await staff.goto('./?theme=' + design + '#/');
  await step(staff, 5, card(staff, id));
  await expect(card(staff, id)).toContainText('Late request');
  await step(staff, 6, at(staff, 'staff-request-id'));
  await lane(staff, 'print').getByRole('button', {name:'Take it'}).click();
  await at(staff, 'req-priority').selectOption('high');
  await step(staff, 7, at(staff, 'thread-text'));
  await ask(staff, 'Flyers or posters', 'Which sizes do you want, and how many?');
  await step(staff, 8, at(staff, 'collab-add'));
  await at(staff, 'collab-add').selectOption('taylor');
  await step(requester, 9, requester.getByRole('heading', {name:'Demo mailbox'}));
  await openMail(requester, 'staff-reply', 'Which sizes do you want, and how many?');
  await at(requester, 'status-message').fill('Sample answer: 25 A4.');
  await at(requester, 'status-send').click();
  await expect(at(requester, 'needs-you')).toHaveCount(0);

  await step(staff, 10, card(staff, id));
  await card(staff, id).click();
  await expect(lane(staff, 'print').locator('[data-test=lane-status]')).toHaveValue('inprogress');
  await at(staff, 'thread-files').setInputFiles({name:'proof.txt', mimeType:'text/plain', buffer:Buffer.from('Sample proof')});
  await at(staff, 'thread-text').fill('Proof attached');
  await at(staff, 'btn-reply').click();
  await expect(at(staff, 'thread')).toContainText('Proof attached');
  await step(staff, 11, card(staff, id));
  await card(staff, id).click();
  await lane(staff, 'flash').getByRole('button', {name:'Take it'}).click();
  await lane(staff, 'flash').locator('[data-test=lane-status]').selectOption('done');
  await step(staff, 12, card(staff, id));
  await card(staff, id).click();
  await lane(staff, 'sponsorship').getByRole('button', {name:'Take it'}).click();
  await lane(staff, 'sponsorship').locator('[data-test=lane-status]').selectOption('declined');
  await lane(staff, 'sponsorship').locator('[data-test=lane-reason]').fill('The sample slots are full.');
  await lane(staff, 'sponsorship').locator('[data-test=lane-reason]').blur();
  await step(staff, 13, at(staff, 'cal-status'));
  await lane(staff, 'print').locator('[data-test=lane-status]').selectOption('done');
  await at(staff, 'cal-status').selectOption('good');
  await step(staff, 14, card(staff, id));
  await expect(at(staff, 'show-done')).toHaveAttribute('aria-current', 'true');
  await at(staff, 'show-open').click();
  await at(staff, 'queue-search').fill(title);
  await at(staff, 'queue-more').click();
  await expect(card(staff, id)).toBeVisible();
  await step(requester, 15, requester.getByRole('heading', {name:'Demo mailbox'}));
  await openMail(requester, 'complete', 'Your request is finished');
  await expect(at(requester, 'app')).toContainText('Complete');
  await expect(requester.locator('body')).not.toContainText(/\bticket\b/i);
  await expect(requester.getByRole('link', {name:/\bticket\b/i})).toHaveCount(0);
  await expect(at(requester, 'app')).toContainText('The sample slots are full.');
  await expect(at(requester, 'app')).toContainText('proof.txt');
  await step(requester, 16, at(requester, 'download-toggle'));
  await at(requester, 'download-toggle').click();
  const exportDone = requester.waitForEvent('download');
  await at(requester, 'export-csv').click();
  const csv = await readFile(await (await exportDone).path(), 'utf8');
  expect(csv.split('\r\n').find(row => row.endsWith('"' + id + '"'))).toContain(title);
  await step(requester, 17, at(requester, 'print-request'));
  await requester.evaluate(() => { window.print = () => { window.printed = true; }; });
  await at(requester, 'print-request').click();
  expect(await requester.evaluate(() => window.printed)).toBe(true);
}
for (const [design, suffix] of [['a', ''], ['original', ' in Original Site']]) {
  test('trial guide walk-through one goes from one request for three teams to Complete' + suffix, async ({page:requester, context}, testInfo) => walkThrough(design, {page:requester, context}, testInfo));
}

test('trial files round-trip two requests and reject malformed input without a write', async ({page}) => {
  const title = '<b>Sample saved text</b>';
  await page.goto('./?theme=original#/request');
  const first = await sendEvent(page, {title, org:'Sample Scouts'});
  await expect(at(page, 'storage-limit-note')).toContainText('Other people and other devices cannot see it.');
  await at(page, 'sent-another').click();
  const second = await sendEvent(page, {title:'Second sample saved event'});
  await at(page, 'try-link').click();
  await expect(at(page, 'trial-count')).toHaveText('2');
  const save = page.waitForEvent('download');
  await at(page, 'trial-save').click();
  const download = await save;
  expect(download.suggestedFilename()).toMatch(/\.json$/);
  const bytes = await readFile(await download.path());
  const data = JSON.parse(bytes);
  expect(Object.keys(data).sort()).toEqual(['activities','counter','format','requests','savedAt','version']);
  await at(page, 'reset-demo').click();
  await expect(preview(page)).toContainText('2 requests you added');
  const beforeReset = page.waitForEvent('download');
  await at(page, 'reset-save-first').click();
  expect((await beforeReset).suggestedFilename()).toMatch(/\.json$/);
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'trial-count')).toHaveText('0');
  await page.goto('./#/staff?show=all');
  await expect(requestCards(page)).toHaveCount(36);

  await at(page, 'about-link').click();
  const picker = page.locator('input[accept=".json,application/json"]');
  const old = await page.evaluate(key => localStorage.getItem(key), STORE_KEY);
  const broken = structuredClone(data);
  broken.requests[0].jobs[0].details = [];
  for (const invalid of [trialFile('x.csv', bytes), trialFile('x.json', Buffer.from(JSON.stringify(broken)))]) {
    await picker.setInputFiles(invalid);
    await expect(at(page, 'app')).toContainText('That file is not a saved copy from this demo. Nothing was changed.');
    expect(await page.evaluate(key => localStorage.getItem(key), STORE_KEY)).toBe(old);
  }
  await picker.setInputFiles(trialFile('saved.json', bytes));
  await expect(preview(page)).toContainText('2 requests you added');
  await expect(preview(page)).toContainText('Load the copy saved');
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'trial-count')).toHaveText('2');

  await page.goto('./#/staff?show=all');
  await expect(requestCards(page)).toHaveCount(38);
  await expect(card(page, first)).toContainText(title);
  await expect(card(page, first).locator('b')).toHaveCount(0);
  await expect(card(page, second)).toBeVisible();
  await page.goto('./#/calendar?view=list');
  await at(page, 'download-toggle').click();
  const exported = page.waitForEvent('download');
  await at(page, 'export-csv').click();
  const csv = await readFile(await (await exported).path(), 'utf8');
  expect(csv).toContain(first);
  expect(csv).toContain(second);
  await page.goto('./#/status');
  await at(page, 'forgot-email').fill('jordan.hale@example.com');
  await at(page, 'forgot-go').click();
  for (const id of [first, second]) await expect(page.locator(`[data-test=my-request][href="#/status/${id}"]`)).toBeVisible();
  await page.goto('./#/request');
  const third = await sendEvent(page);
  expect(data.requests.map(r => r.id)).not.toContain(third);
});

const trialPicker = page => page.locator('input[accept=".json,application/json"]');
const trialStatus = page => at(page, 'app').getByRole('status', {includeHidden:false});
const badCopyMessage = 'That file is not a saved copy from this demo. Nothing was changed.';

async function downloadTrial(page) {
  const started = page.waitForEvent('download', {timeout:5000});
  await at(page, 'trial-save').click();
  return readFile(await (await started).path());
}

async function resetTrial(page) {
  await at(page, 'reset-demo').click();
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Demo data is back to the samples.');
}

async function loadTrial(page, bytes) {
  await trialPicker(page).setInputFiles(trialFile('saved.json', bytes));
  await expect(preview(page)).toContainText('Load the copy saved');
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Saved test work loaded.');
}

test('area edits survive save, reset and load', async ({page}) => {
  const area = 'Sample training room';
  await page.goto('./#/try');
  await page.getByRole('link', {name:'Activity manager (hours)'}).click();
  await page.goto('./#/activities/fitness');
  await at(page, 'area-add').click();
  await at(page, 'area-name').fill(area);
  await at(page, 'area-save').click();
  await expect(page.getByRole('heading', {name:area})).toBeVisible();

  await page.goto('./#/try');
  const bytes = await downloadTrial(page);
  const fitness = JSON.parse(bytes).activities.find(activity => activity.id === 'fitness');
  expect(fitness.history.at(-1)).toMatchObject({areaId:'sample-training-room', changes:['Area added: ' + area]});
  await resetTrial(page);
  await page.goto('./#/activities/fitness');
  await expect(page.getByRole('heading', {name:area})).toHaveCount(0);
  await page.goto('./#/try');
  await loadTrial(page, bytes);
  await page.goto('./#/activities/fitness');
  await expect(page.getByRole('heading', {name:area})).toBeVisible();
  await at(page, 'activity-history').locator('summary').click();
  await expect(at(page, 'activity-history')).toContainText('Area added: ' + area);
});

test('a submitted quantity of 2.5 survives save, reset and load', async ({page}) => {
  await page.goto('./#/request');
  const id = await sendEvent(page, {quantity:'2.5'});
  expect((await requestData(page, id)).jobs[0].details.qty.A4).toBe(2.5);
  await page.goto('./#/try');
  const bytes = await downloadTrial(page);
  await resetTrial(page);
  expect(await requestData(page, id)).toBeUndefined();
  await loadTrial(page, bytes);
  expect((await requestData(page, id)).jobs[0].details.qty.A4).toBe(2.5);
});

test('outside printing shows an invalid quantity and accepts the corrected decimal', async ({page}) => {
  await page.goto('./#/other');
  await at(page, 'o-kind-print').check();
  await at(page, 'o-name').fill('Sample Planner');
  await at(page, 'o-email').fill('sample@example.com');
  await at(page, 'o-title').fill('Sample print job');
  await at(page, 'o-text').fill('Sample A4 printing.');
  await at(page, 'f-sizes-A4').check();
  const quantity = page.getByLabel('How many A4?');
  await quantity.fill('5001');
  await at(page, 'o-send').click();
  await expect(at(page, 'o-qty-a4-err')).toHaveText('Enter a number from 1 to 5000.');
  await expect(at(page, 'o-qty-a4-err')).toBeVisible();
  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');

  await quantity.fill('2.5');
  await expect(at(page, 'o-qty-a4-err')).toBeHidden();
  await at(page, 'o-send').click();
  const id = await at(page, 'confirmation-number').innerText();
  expect((await requestData(page, id)).jobs[0].details.qty.A4).toBe(2.5);
});

test('the Tester area edit copy loads after Reset', async ({page}) => {
  await page.goto('./#/try');
  await resetTrial(page);
  await loadTrial(page, await readFile(new URL('./fixtures/confirm-area-edit.json', import.meta.url)));
  await page.goto('./#/activities/fitness');
  await expect(page.getByRole('heading', {name:'Confirm Test Area'})).toBeVisible();
});

test('the Tester fractional quantity copy loads after Reset', async ({page}) => {
  const id = 'MKT-26-0142';
  await page.goto('./#/try');
  await resetTrial(page);
  expect(await requestData(page, id)).toBeUndefined();
  await loadTrial(page, await readFile(new URL('./fixtures/confirm-qty-2.5.json', import.meta.url)));
  expect((await requestData(page, id)).jobs[0].details.qty.A4).toBe(2.5);
});

test('saving stops before downloading an unreadable copy', async ({page}) => {
  await page.goto('./#/try');
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key));
    data.requests[0].obsoleteField = 'Older version field';
    localStorage.setItem(key, JSON.stringify(data));
  }, STORE_KEY);
  await page.reload();
  const downloads = [];
  page.on('download', download => downloads.push(download));
  await at(page, 'trial-save').click();
  await expect(at(page, 'toast')).toHaveText('This test work could not be saved in a file the demo can load.');
  expect(downloads).toEqual([]);
});

async function olderPrintRequest(page, quantity) {
  await page.goto('./#/request');
  const id = await sendEvent(page, {quantity:'2.5'});
  await page.evaluate(({key, id, quantity}) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.requests.find(row => row.id === id).jobs[0].details = {
      sizes:['A4', 'A3'], qty:{A4:quantity, A3:25}, inHand:'',
    };
    localStorage.setItem(key, JSON.stringify(data));
  }, {key:STORE_KEY, id, quantity});
  await page.goto('./#/try');
  await page.reload();
  return id;
}

test('both Save buttons turn a legacy zero into a blank in a loadable copy', async ({page}) => {
  const id = await olderPrintRequest(page, 0);
  const stored = await storedWork(page);
  const bytes = await downloadTrial(page);
  await at(page, 'reset-demo').click();
  const download = page.waitForEvent('download', {timeout:5000});
  await at(page, 'reset-save-first').click();
  const beforeReset = await readFile(await (await download).path());
  for (const copy of [bytes, beforeReset]) {
    const {details} = JSON.parse(copy).requests.find(row => row.id === id).jobs[0];
    expect(details).toEqual({sizes:['A4', 'A3'], qty:{A3:25}, inHand:''});
  }
  expect(await storedWork(page)).toBe(stored);
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Demo data is back to the samples.');
  await loadTrial(page, beforeReset);
  expect((await requestData(page, id)).jobs[0].details.qty).toEqual({A3:25});
});

test('both Save buttons explain legacy out-of-range quantities and offer a copy with blanks', async ({page}) => {
  const id = await olderPrintRequest(page, 5001);
  const stored = await storedWork(page);
  const downloads = [];
  page.on('download', download => downloads.push(download));

  await at(page, 'trial-save').click();
  await expect(preview(page)).toContainText('Print quantities must be from 1 to 5,000.');
  await at(page, 'sheet-close').click();
  await at(page, 'reset-demo').click();
  await at(page, 'reset-save-first').click();
  await expect(preview(page)).toContainText('Print quantities must be from 1 to 5,000.');
  expect(downloads).toEqual([]);

  const download = page.waitForEvent('download', {timeout:5000});
  await page.getByRole('button', {name:'Save with blanks'}).click();
  const bytes = await readFile(await (await download).path());
  const {details} = JSON.parse(bytes).requests.find(row => row.id === id).jobs[0];
  expect(details).toEqual({sizes:['A4', 'A3'], qty:{A3:25}, inHand:''});
  expect(await storedWork(page)).toBe(stored);
  await loadTrial(page, bytes);
  expect((await requestData(page, id)).jobs[0].details.qty).toEqual({A3:25});
});

test('load keeps local request and reply files and labels missing files after Reset', async ({page}) => {
  const attachment = (name, content) => ({name, mimeType:'text/plain', buffer:Buffer.from(content)});
  await page.goto('./#/request');
  const id = await sendEvent(page, {attachment:attachment('sample.txt', 'Sample attached file')});
  await page.goto('./#/staff/' + id);
  await at(page, 'thread-text').fill('Sample reply');
  await at(page, 'thread-files').setInputFiles(attachment('proof.txt', 'Sample reply file'));
  await expect(page.locator('[data-test=file-item]')).toContainText('proof.txt');
  await at(page, 'btn-reply').click();
  await expect(at(page, 'thread')).toContainText('proof.txt');
  const confirmDownload = async (name, content) => {
    const row = page.locator('[data-test=attachment]').filter({hasText:name});
    const started = page.waitForEvent('download', {timeout:5000});
    await row.getByRole('button', {name:'Download'}).click({timeout:5000});
    expect(await readFile(await (await started).path(), 'utf8')).toBe(content);
  };
  await confirmDownload('sample.txt', 'Sample attached file');
  await confirmDownload('proof.txt', 'Sample reply file');

  await page.goto('./#/try');
  await expect(at(page, 'app')).toContainText('Saved copies keep only the names of attached files.');
  const bytes = await downloadTrial(page);
  await trialPicker(page).setInputFiles(trialFile('saved.json', bytes));
  await expect(preview(page)).toContainText('Load the copy saved');
  await expect(preview(page)).not.toContainText('Some attached files are missing');
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Saved test work loaded.');
  await page.goto('./#/staff/' + id);
  await confirmDownload('sample.txt', 'Sample attached file');
  await confirmDownload('proof.txt', 'Sample reply file');

  await page.goto('./#/try');
  await resetTrial(page);
  await trialPicker(page).setInputFiles(trialFile('saved.json', bytes));
  await expect(preview(page)).toContainText('Some attached files are missing. Saved copies keep only their names.');
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Saved test work loaded.');
  for (const side of ['staff', 'status']) {
    await page.goto('./#/' + side + '/' + id);
    for (const name of ['sample.txt', 'proof.txt']) {
      const row = page.locator('[data-test=attachment]').filter({hasText:name});
      await expect(row).toContainText('File not kept in saved copies');
      await expect(row.getByRole('button', {name:'Download'})).toHaveCount(0);
    }
  }
});

for (const [label, change] of [
  ['nested activity history with string changes', data => { data.activities.find(row => row.history.length).history[0].changes = 'not-an-array'; }],
  ['zero requests', data => { data.requests = []; }],
  ['empty activities', data => { data.activities = []; }],
  ['a __proto__ key', data => {
    Object.defineProperty(data, '__proto__', {value:{polluted:true}, enumerable:true});
  }],
  ['a nested constructor key', data => {
    Object.defineProperty(data.requests[0].event, 'constructor', {value:{prototype:{polluted:true}}, enumerable:true});
  }],
]) {
  test('load refuses ' + label + ' before any write', async ({page}) => {
    await page.goto('./#/try');
    const data = JSON.parse(await downloadTrial(page));
    const old = await page.evaluate(key => localStorage.getItem(key), STORE_KEY);
    change(data);
    await trialPicker(page).setInputFiles(trialFile('crafted.json', Buffer.from(JSON.stringify(data))));
    await expect(trialStatus(page)).toHaveText(badCopyMessage, {timeout:4000});
    await expect(preview(page)).toHaveCount(0);
    expect(await page.evaluate(key => localStorage.getItem(key), STORE_KEY)).toBe(old);
    expect(await page.evaluate(() => ({}).polluted)).toBeUndefined();
  });
}

test('valid JSON at the 2 MB load boundary is accepted and one byte over is refused', async ({page}) => {
  await page.goto('./#/try');
  const bytes = await downloadTrial(page);
  const limit = 2 * 1024 * 1024;
  const padded = size => Buffer.concat([bytes, Buffer.alloc(size - bytes.length, ' ')]);
  const old = await page.evaluate(key => localStorage.getItem(key), STORE_KEY);
  await trialPicker(page).setInputFiles(trialFile('large.json', padded(limit + 1)));
  await expect(trialStatus(page)).toHaveText('This file is bigger than 2 MB. Nothing was changed.', {timeout:4000});
  await expect(preview(page)).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem(key), STORE_KEY)).toBe(old);
  for (const size of [limit - 1, limit]) {
    await trialPicker(page).setInputFiles(trialFile('fits.json', padded(size)));
    await expect(preview(page)).toContainText('Load the copy saved');
    await page.keyboard.press('Escape');
    await expect(preview(page)).toHaveCount(0);
  }
});

test('a full browser explains the failed load and keeps the previous copy', async ({page}) => {
  await page.goto('./#/try');
  const bytes = await downloadTrial(page);
  const old = await page.evaluate(key => localStorage.getItem(key), STORE_KEY);
  await trialPicker(page).setInputFiles(trialFile('saved.json', bytes));
  await expect(preview(page)).toContainText('Load the copy saved');
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) throw new DOMException('Full', 'QuotaExceededError');
      return write.call(this, name, value);
    };
  }, STORE_KEY);
  await at(page, 'confirm-yes').click();
  await expect(trialStatus(page)).toHaveText('This browser has run out of space to save the copy. Nothing was changed.');
  expect(await page.evaluate(key => localStorage.getItem(key), STORE_KEY)).toBe(old);
});

async function practiceRequests(design, {page}) {
  await page.goto('./?theme=' + design + '#/staff?show=all');
  await expect(requestCards(page)).toHaveCount(36);
  const normal = await firstSample(page);
  await at(page, 'try-link').click();
  await at(page, 'practice-add').click();
  await expect(at(page, 'practice-add')).toHaveText('Added');
  await expect(at(page, 'practice-add')).toBeDisabled();
  await page.goto('./#/staff?show=all');
  await expect(requestCards(page)).toHaveCount(41);
  await at(page, 'queue-facility').selectOption({label:'Outside customers'});
  await expect(requestCards(page)).toHaveCount(2);
  const outside = await requestCards(page).filter({hasText:'Sample Scouts open day'}).getAttribute('data-request');
  await at(page, 'queue-facility').selectOption('');
  for (const id of [normal, outside]) {
    await card(page, id).click();
    await expect(at(page, 'req-priority')).toBeVisible();
    await at(page, 'req-priority').selectOption('high');
    await expect(lane(page, 'print').locator('[data-test=lane-status]')).toBeVisible();
    await expect(lane(page, 'print').locator('[data-test=lane-owner]')).toBeVisible();
    await expect(at(page, 'thread-files')).toBeVisible();
    await expect(at(page, 'collab-add')).toBeVisible();
    await expect(at(page, 'merge-into')).toBeVisible();
    await at(page, 'history').locator('summary').click();
    await expect(at(page, 'history').locator('li').first()).toBeVisible();
    await page.goto('./#/staff?show=all');
  }

  await at(page, 'show-done').click();
  await requestCards(page).filter({hasText:'Sample reading display (practice)'}).click();
  await at(page, 'history').locator('summary').click();
  expect(await at(page, 'history').locator('li').count()).toBeGreaterThan(5);
  await expect(at(page, 'thread')).toContainText('What time does the display open?');
  await expect(at(page, 'thread')).toContainText('The display opens at 10.');
  await expect(at(page, 'collaborators')).toContainText('Maya Chen');

  await page.goto('./#/staff?show=all');
  const sourceCard = requestCards(page).filter({hasText:'Sample art show duplicate (practice)'});
  const source = await sourceCard.getAttribute('data-request');
  const target = await requestCards(page).filter({hasText:'Sample art show (practice)'}).getAttribute('data-request');
  await sourceCard.click();
  await at(page, 'merge-into').fill(target);
  await at(page, 'merge-go').click();
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'merged-note')).toContainText(source);
  await expect(at(page, 'staff-request-id')).toHaveText(target);
  await page.goto('./#/staff?show=all');
  await expect(card(page, source)).toHaveCount(0);
  await expect(card(page, target)).toBeVisible();
  await at(page, 'reset-demo-staff').click();
  await at(page, 'confirm-yes').click();
  await expect(requestCards(page)).toHaveCount(36);
  await at(page, 'try-link').click();
  await expect(at(page, 'practice-add')).toBeEnabled();
}
for (const [design, suffix] of [['a', ''], ['original', ' in Original Site']]) {
  test('practice requests add once, support staff tools and merge, and reset to 36' + suffix, async ({page}) => practiceRequests(design, {page}));
}

test('an unreadable prior trial snapshot is kept and identified on screen', async ({page}) => {
  const raw = JSON.stringify({version:0, requests:[{title:'Older sample work'}]});
  await page.addInitScript(({key, raw}) => localStorage.setItem(key, raw), {key:STORE_KEY,raw});
  await page.goto('./#/try');
  await expect(at(page, 'trial-data-note')).toContainText('The old copy is kept in this browser.');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key + '.unreadable')), STORE_KEY)).toBe(raw);
  await at(page, 'reset-demo').click();
  await expect(preview(page)).toContainText('This also deletes the old copy that was kept aside.');
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'trial-data-note')).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key + '.unreadable'), STORE_KEY)).toBeNull();
});

test('opening Staff before the design loads keeps the caller form in Marketing', async ({page}) => {
  let started;
  let release;
  const artStarted = new Promise(resolve => { started = resolve; });
  const waitForArt = new Promise(resolve => { release = resolve; });
  await page.route('**/js/themes/a.js', async route => {
    started();
    await waitForArt;
    await route.continue();
  });
  try {
    await page.goto('./?theme=a#/staff?show=all');
    await artStarted;
    await page.goto('./?theme=a#/request');
  } finally {
    release();
  }
  await expect(at(page, 'role-now')).toContainText('Marketing');
  await expect(at(page, 'f-bystaff')).toBeVisible();
});

async function openEventPrinting(page) {
  await page.goto('./#/request');
  await at(page, 'fill-sample').click();
  await at(page, 'btn-next').click();
  await at(page, 'btn-next').click();
  await at(page, 'svc-print').check();
  await at(page, 'f-sizes-A4').check();
}

const storedWork = page => page.evaluate(key => localStorage.getItem(key), STORE_KEY);
const sampleText = body => ({name:'same.txt', mimeType:'text/plain', buffer:Buffer.from(body)});

async function downloadAttachment(page, body) {
  const button = page.locator('[data-test=attachment] [data-test=attachment-download]');
  await expect(button).toHaveCount(1);
  const started = page.waitForEvent('download', {timeout:5000});
  await button.click();
  expect(await readFile(await (await started).path(), 'utf8')).toBe(body);
}

async function refuseCopy(page, buffer, stored) {
  await page.evaluate(key => {
    window.trialSnapshotWrites = 0;
    if (window.trialSnapshotObserver) return;
    window.trialSnapshotObserver = true;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) window.trialSnapshotWrites++;
      return set.call(this, name, value);
    };
  }, STORE_KEY);
  await trialPicker(page).setInputFiles(trialFile('crafted.json', buffer));
  await expect(trialStatus(page)).toHaveText(badCopyMessage, {timeout:4000});
  await expect(preview(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.trialSnapshotWrites)).toBe(0);
  expect(await storedWork(page)).toBe(stored);
}

test('untouched print quantity stays absent after Send', async ({page}) => {
  await openEventPrinting(page);
  await at(page, 'btn-next').press('Enter');
  await expect(at(page, 'app')).not.toContainText('How many copies: A4:');
  await at(page, 'btn-send').press('Enter');
  const id = await at(page, 'confirmation-number').innerText();
  await expect(page.locator('[data-test="sent-qty"]')).toHaveCount(0);
  expect((await requestData(page, id)).jobs[0].details).toMatchObject({sizes:['A4'], qty:{}});
  expect((await requestData(page, id)).jobs[0].details.qty).toEqual({});
});

test('saved print quantities outside 1 to 5000 are refused before any write', async ({page}) => {
  await page.goto('./#/try');
  const data = JSON.parse(await downloadTrial(page));
  const print = data.requests.flatMap(row => row.jobs).find(job => job.service === 'print');
  const stored = await storedWork(page);
  for (const value of ['0', '5001', '-3', '1e308', '1e309']) {
    print.details.qty = {A4:'QUANTITY'};
    const json = JSON.stringify(data).replace('"QUANTITY"', value);
    await refuseCopy(page, Buffer.from(json), stored);
  }
});

test('a saved request with an unlisted facility is refused before replacing practice work', async ({page}) => {
  await page.goto('./#/try');
  const control = await downloadTrial(page);
  const data = JSON.parse(control);
  const id = data.requests.find(row => row.event.facilityId === 'fitness').id;
  data.activities = data.activities.filter(row => row.id !== 'fitness');
  await at(page, 'practice-add').click();
  await expect(at(page, 'practice-add')).toHaveText('Added');
  const stored = await storedWork(page);
  expect(JSON.parse(stored).requests).toHaveLength(41);
  await refuseCopy(page, Buffer.from(JSON.stringify(data)), stored);
  await loadTrial(page, control);
  await page.goto('./#/staff/' + id);
  await expect(at(page, 'staff-request-id')).toHaveText(id);
});

async function blockTrialWrites(page) {
  await page.evaluate(key => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && (name === key || name === key + '.unreadable')) {
        throw new DOMException('Sample storage failure', 'QuotaExceededError');
      }
      return set.call(this, name, value);
    };
  }, STORE_KEY);
}

test('Reset write failure keeps saved work, the kept-aside copy and attachment bytes', async ({page}) => {
  await page.goto('./#/request');
  const id = await sendEvent(page, {attachment:sampleText('KEEP-ME')});
  const kept = JSON.stringify({version:0, requests:[{title:'Older sample work'}]});
  await page.evaluate(({key, kept}) => localStorage.setItem(key + '.unreadable', JSON.stringify(kept)), {key:STORE_KEY,kept});
  await page.goto('./#/about');
  await page.reload();
  await expect(at(page, 'trial-data-note')).toBeVisible();
  const stored = await storedWork(page);
  await blockTrialWrites(page);
  await at(page, 'reset-demo').click();
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Reset could not save the samples. Your work was kept.');
  expect(await storedWork(page)).toBe(stored);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key + '.unreadable')), STORE_KEY)).toBe(kept);
  await page.reload();
  await page.goto('./#/staff/' + id);
  await downloadAttachment(page, 'KEEP-ME');
});

test('Reset write failure preserves the only copy when keeping it aside was blocked', async ({page}) => {
  const old = JSON.stringify({version:0, requests:[{title:'Older sample work'}]});
  await page.addInitScript(({key, old}) => {
    localStorage.setItem(key, old);
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && (name === key || name === key + '.unreadable')) {
        throw new DOMException('Sample storage failure', 'QuotaExceededError');
      }
      return set.call(this, name, value);
    };
  }, {key:STORE_KEY,old});
  await page.goto('./#/about');
  await at(page, 'reset-demo').click();
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'toast')).toHaveText('Reset could not save the samples. Your work was kept.');
  expect(await storedWork(page)).toBe(old);
  expect(await page.evaluate(key => localStorage.getItem(key + '.unreadable'), STORE_KEY)).toBeNull();
});

async function mergeInto(page, source, target) {
  await page.goto('./#/staff/' + source);
  await at(page, 'merge-into').fill(target);
  await at(page, 'merge-go').click();
  await at(page, 'confirm-yes').click();
  await expect(at(page, 'staff-request-id')).toHaveText(target);
}

test('loading parallel merge histories keeps the intended bytes for identical file metadata', async ({page}) => {
  await page.goto('./#/request');
  const target = await sendEvent(page, {title:'Target sample'});
  await page.goto('./#/request');
  const a = await sendEvent(page, {title:'Sample A', attachment:sampleText('AAAA')});
  await page.goto('./#/request');
  const b = await sendEvent(page, {title:'Sample B', attachment:sampleText('BBBB')});
  await page.goto('./#/about');
  const original = await downloadTrial(page);
  await mergeInto(page, a, target);
  await page.goto('./#/about');
  const savedA = await downloadTrial(page);
  await loadTrial(page, original);
  await mergeInto(page, b, target);
  await downloadAttachment(page, 'BBBB');
  await page.goto('./#/about');
  await loadTrial(page, savedA);
  await page.goto('./#/staff/' + target);
  await downloadAttachment(page, 'AAAA');
});

test('a saved attachment ID cannot download bytes under an unrelated request', async ({page}) => {
  await page.goto('./#/request');
  const target = await sendEvent(page, {title:'Target sample'});
  await page.goto('./#/request');
  const source = await sendEvent(page, {title:'Source sample', attachment:sampleText('AAAA')});
  await page.goto('./#/about');
  const data = JSON.parse(await downloadTrial(page));
  const files = data.requests.find(row => row.id === source).files;
  expect(files[0].id).toBeTruthy();
  data.requests.find(row => row.id === target).files = files;
  await loadTrial(page, Buffer.from(JSON.stringify(data)));
  await page.goto('./#/staff/' + target);
  const attachment = page.locator('[data-test=attachment]');
  await expect(attachment).toContainText('File not kept in saved copies');
  await expect(attachment.getByRole('button', {name:'Download'})).toHaveCount(0);
});

test('loading an older and then newer copy keeps attachments without Reset', async ({page}) => {
  await page.goto('./#/about');
  const older = await downloadTrial(page);
  await page.goto('./#/request');
  const id = await sendEvent(page, {attachment:sampleText('KEEP-ME')});
  await page.goto('./#/about');
  const newer = await downloadTrial(page);
  await loadTrial(page, older);
  expect(await requestData(page, id)).toBeUndefined();
  await page.reload();
  await loadTrial(page, newer);
  await page.goto('./#/staff/' + id);
  await downloadAttachment(page, 'KEEP-ME');
});

test('Send rechecks a restored step-four print quantity', async ({page}) => {
  await openEventPrinting(page);
  await at(page, 'f-qty-a4').fill('2.5');
  await at(page, 'btn-next').click();
  await page.evaluate(() => {
    const draft = JSON.parse(sessionStorage.getItem('mktdemo.draft'));
    draft.qty.A4 = '5001';
    sessionStorage.setItem('mktdemo.draft', JSON.stringify(draft));
  });
  await page.reload();
  const stored = await storedWork(page);
  await at(page, 'btn-send').press('Enter');
  await expect(at(page, 'step-label')).toHaveText('Step 3 of 4');
  await expect(at(page, 'f-qty-a4-err')).toHaveText('Enter a number from 1 to 5000.');
  expect(await storedWork(page)).toBe(stored);
});

test('event Continue keeps an invalid quantity off Review', async ({page}) => {
  await openEventPrinting(page);
  await at(page, 'f-qty-a4').fill('5001');
  await at(page, 'btn-next').press('Enter');
  await expect(at(page, 'step-label')).toHaveText('Step 3 of 4');
  await expect(at(page, 'f-qty-a4-err')).toBeVisible();
  await expect(at(page, 'f-qty-a4')).toBeFocused();
});

test('Practice does not say Added when browser storage refuses the write', async ({page}) => {
  await page.goto('./#/try');
  const stored = await storedWork(page);
  await blockTrialWrites(page);
  await at(page, 'practice-add').click();
  await expect(at(page, 'toast')).toHaveText('Practice requests could not be saved in this browser.');
  await expect(at(page, 'practice-add')).toHaveText('Add practice requests');
  await expect(at(page, 'practice-add')).toBeEnabled();
  expect(await storedWork(page)).toBe(stored);
});

test('Practice and Reset work when browser storage is absent', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {value:undefined});
    Object.defineProperty(window, 'sessionStorage', {value:undefined});
  });
  await page.goto('./#/try');
  await expect(at(page, 'trial-count')).toHaveText('0');
  await at(page, 'practice-add').click();
  await expect(at(page, 'practice-add')).toHaveText('Added');
  await expect(at(page, 'trial-count')).toHaveText('5');
  await resetTrial(page);
  await expect(at(page, 'trial-count')).toHaveText('0');
  await at(page, 'practice-add').click();
  await expect(at(page, 'practice-add')).toHaveText('Added');
  await expect(at(page, 'trial-count')).toHaveText('5');
});

test('the first-visit guide link has at most two lines at 390 px', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto('./#/');
  const link = at(page, 'try-link');
  await expect(link).toContainText('New here?');
  const lines = await link.evaluate(node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return new Set([...range.getClientRects()].map(rect => rect.top)).size;
  });
  expect(lines).toBeGreaterThan(0);
  expect(lines).toBeLessThanOrEqual(2);
});

test('Load cannot overwrite a persisted revision older than the open confirmation', async ({page}) => {
  await page.goto('./#/try');
  const older = await storedWork(page);
  await at(page, 'practice-add').click();
  await expect(at(page, 'practice-add')).toHaveText('Added');
  await trialPicker(page).setInputFiles(trialFile('newer.json', await downloadTrial(page)));
  await expect(preview(page)).toContainText('Load the copy saved');
  await page.evaluate(({key, older}) => localStorage.setItem(key, older), {key:STORE_KEY,older});
  await at(page, 'confirm-yes').click();
  await expect(trialStatus(page)).toContainText('The demo changed in another tab.');
  expect(await storedWork(page)).toBe(older);
});

test('the finished-work walkthrough opens the Done requests queue', async ({page}) => {
  await page.goto('./#/try');
  const path = page.locator('[data-test=try-path]').filter({hasText:'Finding finished work and exporting'});
  await path.getByRole('link', {name:'Done requests'}).first().click();
  await expect(page).toHaveURL(/#\/staff\?team=all&show=done$/);
});
