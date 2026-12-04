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

async function sendEvent(page, {title, org, services = ['print']} = {}) {
  await at(page, 'fill-sample').click();
  await at(page, 'btn-next').click();
  if (title) await at(page, 'f-title').fill(title);
  if (org) {
    await at(page, 'f-facilityId').selectOption({label:'Outside organization'});
    await at(page, 'f-org').fill(org);
  }
  await at(page, 'btn-next').click();
  for (const service of services) await at(page, 'svc-' + service).check();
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

test('the trial strip fits under the header in all five designs', async ({page}) => {
  for (const design of ['a','a-light','b','c','current']) {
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

test('print media keeps the summary and demo labels in five designs', async ({page}) => {
  await page.goto('./#/staff');
  const id = await firstSample(page);
  for (const design of ['a','a-light','b','c','current']) {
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
      await expect(at(page, 'demo-banner')).toContainText('sample data');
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
