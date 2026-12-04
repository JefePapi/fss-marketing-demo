import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { STORE_KEY } from '../js/config.js';

async function openPrinting(page, form) {
  if (form === 'outside') {
    await page.goto('./#/other');
    await page.locator('#o-kind-print').check();
    await page.locator('#o-name').fill('Sample Planner');
    await page.locator('#o-email').fill('sample@example.com');
    await page.locator('#o-title').fill('Sample print job');
    await page.locator('#o-text').fill('Sample printing');
  } else {
    if (form === 'caller') {
      await page.goto('./#/staff');
      await page.locator('#acting-as').selectOption('taylor');
      await page.locator('#new-for-caller').click();
    } else {
      await page.goto('./#/request');
    }
    await page.locator('#fill-sample').click();
    await page.locator('#btn-next').click();
    await page.locator('#btn-next').click();
    await page.locator('#svc-print').check();
  }
  await page.locator('#f-sizes-A4').check();
}

const readQuantity = (page, id) => page.evaluate(({key, id}) =>
  JSON.parse(localStorage.getItem(key)).requests.find(row => row.id === id)?.jobs[0].details.qty.A4,
  {key:STORE_KEY, id});

for (const locale of ['en-US', 'de-DE']) {
  test.describe(locale, () => {
    test.use({locale});
    for (const form of ['event', 'caller', 'outside']) {
      test(form + ' printing stores thousands groupings as whole quantities', async ({page}) => {
        const outside = form === 'outside';
        const onward = page.locator(outside ? '#o-send' : '#btn-next');
        const ids = [];
        const examples = [['1,000', 1000], ['5,000', 5000], ['2,500', 2500], ['2.500', 2500]];
        for (const [typed, expected] of examples) {
          await openPrinting(page, form);
          const quantity = page.getByLabel('How many A4?');
          if (typed === '1,000') {
            await quantity.fill('1,000,000');
            await onward.press('Enter');
            await expect(page.getByText('Check the number you entered.')).toBeVisible();
            await quantity.fill('5,001');
            await onward.press('Enter');
            await expect(page.getByText('Enter a quantity from 1 to 5,000.')).toBeVisible();
          }
          await quantity.fill(typed);
          if (!outside) {
            expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('mktdemo.draft')).qty.A4)).toBe(expected);
            await page.reload();
            await expect(quantity).toHaveValue(String(expected));
          }
          await onward.press('Enter');
          if (!outside) {
            await expect(page.locator('#app')).toContainText('How many: A4: ' + expected);
            await page.locator('#btn-send').press('Enter');
          }
          const id = await page.locator('#confirmation-number').innerText();
          expect(await readQuantity(page, id)).toBe(expected);
          ids.push(id);
        }

        await page.goto('./#/try');
        const download = page.waitForEvent('download');
        await page.locator('#trial-save').click();
        const buffer = await readFile(await (await download).path());
        await page.locator('#reset-demo').click();
        await page.getByRole('button', {name:'Yes, reset the demo'}).click();
        await expect(page.locator('#toast')).toHaveText('Demo data is back to the samples.');
        await page.locator('input[accept=".json,application/json"]').setInputFiles({
          name:'copy.json', mimeType:'application/json', buffer,
        });
        await page.getByRole('button', {name:'Yes, load saved work'}).click();
        await expect(page.locator('#toast')).toHaveText('Saved test work loaded.');
        for (const [index, id] of ids.entries()) expect(await readQuantity(page, id)).toBe(examples[index][1]);
      });

      test(form + ' printing stores and restores typed comma and period decimals', async ({page}) => {
        const ids = [];
        const outside = form === 'outside';
        const onward = page.locator(outside ? '#o-send' : '#btn-next');
        for (const separator of ['Comma', 'Period']) {
          await openPrinting(page, form);
          const quantity = page.getByLabel('How many A4?');
          await quantity.press('2');
          await quantity.press(separator);
          await quantity.press('5');
          if (separator === 'Comma') {
            await quantity.press('Period');
            await quantity.press('5');
            await onward.press('Enter');
            await expect(page.getByText('Check the number you entered.')).toBeVisible();
            await expect(quantity).toBeFocused();
            await quantity.press('Backspace');
            await quantity.press('Backspace');
          }
          if (!outside) {
            expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('mktdemo.draft')).qty.A4)).toBe(2.5);
            await page.reload();
            await expect(quantity).toHaveValue('2.5');
          }
          await onward.press('Enter');
          if (!outside) {
            await expect(page.locator('#app')).toContainText('How many: A4: 2.5');
            await page.locator('#btn-send').press('Enter');
          }
          const id = await page.locator('#confirmation-number').innerText();
          expect(await readQuantity(page, id)).toBe(2.5);
          ids.push(id);
        }

        await page.goto('./#/try');
        const download = page.waitForEvent('download');
        await page.locator('#trial-save').click();
        const buffer = await readFile(await (await download).path());
        await page.locator('#reset-demo').click();
        await page.getByRole('button', {name:'Yes, reset the demo'}).click();
        await expect(page.locator('#toast')).toHaveText('Demo data is back to the samples.');
        for (const id of ids) expect(await readQuantity(page, id)).toBeUndefined();
        await page.locator('input[accept=".json,application/json"]').setInputFiles({
          name:'copy.json', mimeType:'application/json', buffer,
        });
        await page.getByRole('button', {name:'Yes, load saved work'}).click();
        await expect(page.locator('#toast')).toHaveText('Saved test work loaded.');
        for (const id of ids) expect(await readQuantity(page, id)).toBe(2.5);
      });
    }
  });
}
