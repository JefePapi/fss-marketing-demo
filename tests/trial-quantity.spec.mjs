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
    test('outside quantity check hides empty and invalid entries and stays above Send', async ({page}) => {
      await openPrinting(page, 'outside');
      const quantity = page.locator('#o-qty-a4');
      const check = page.locator('#o-qty-check');
      const send = page.locator('#o-send');
      await expect(check).toHaveAttribute('role', 'status');
      await expect(check).toBeHidden();

      await quantity.fill('2,500');
      await expect(check).toHaveText('How many copies: A4: 2500');
      if (page.viewportSize().width === 390) {
        const line = await check.boundingBox();
        const button = await send.boundingBox();
        expect(line.y + line.height).toBeLessThanOrEqual(button.y);
      }

      await page.locator('#f-sizes-A4').uncheck();
      await expect(check).toBeHidden();
      await page.locator('#f-sizes-A4').check();
      await expect(check).toHaveText('How many copies: A4: 2500');
      await quantity.clear();
      await expect(check).toBeHidden();

      await quantity.fill('2.500');
      await expect(check).toBeVisible();
      const saved = await page.evaluate(key => localStorage.getItem(key), STORE_KEY);
      await quantity.fill('0,500');
      await expect(check).toBeHidden();
      await send.click();
      await expect(page.locator('#o-qty-a4-err')).toHaveText('Check the number you entered.');
      await expect(page).toHaveURL(/#\/other$/);
      expect(await page.evaluate(key => localStorage.getItem(key), STORE_KEY)).toBe(saved);
    });

    for (const form of ['event', 'caller', 'outside']) {
      test(form + ' printing stores thousands groupings as whole quantities', async ({page}) => {
        const outside = form === 'outside';
        const onward = page.locator(outside ? '#o-send' : '#btn-next');
        const ids = [];
        const examples = [['1,000', 1000], ['5,000', 5000], ['2,500', 2500], ['2.500', 2500], ...(outside ? [['2 500', 2500]] : [])];
        for (const [typed, expected] of examples) {
          await openPrinting(page, form);
          const quantity = page.getByLabel('How many A4?');
          if (typed === '1,000') {
            await quantity.fill('1,000,000');
            await onward.press('Enter');
            await expect(page.getByText('Check the number you entered.')).toBeVisible();
            await quantity.fill('5,001');
            await onward.press('Enter');
            await expect(page.getByText('Enter a number from 1 to 5000.')).toBeVisible();
          }
          await quantity.fill(typed);
          const copies = 'How many copies: A4: ' + expected;
          if (outside) {
            await expect(page.locator('#o-qty-check')).toHaveText(copies);
          } else {
            expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('mktdemo.draft')).qty.A4)).toBe(expected);
            await page.reload();
            await expect(quantity).toHaveValue(String(expected));
          }
          await onward.press('Enter');
          if (!outside) {
            await expect(page.locator('#app')).toContainText(copies);
            await page.locator('#btn-send').press('Enter');
          }
          const id = await page.locator('#confirmation-number').innerText();
          await expect(page.locator('[data-test="sent-team"] [data-test="sent-qty"]')).toHaveText(copies);
          await expect(page.locator('#app')).not.toContainText(/2[.,]500/);
          expect(await readQuantity(page, id)).toBe(expected);
          ids.push(id);
          if (outside && expected === 2500) {
            await page.locator('#sent-status').click();
            const answers = page.locator('[data-test="part-answers"]');
            await expect(answers.locator('dt')).toContainText(['How many copies']);
            await expect(answers.locator('dd')).toContainText(['A4: 2500']);
          }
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
          const copies = 'How many copies: A4: 2.5 (between 2 and 3)';
          if (outside) {
            await expect(page.locator('#o-qty-check')).toHaveText(copies);
          } else {
            expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('mktdemo.draft')).qty.A4)).toBe(2.5);
            await page.reload();
            await expect(quantity).toHaveValue('2.5');
          }
          await onward.press('Enter');
          if (!outside) {
            await expect(page.locator('#app')).toContainText(copies);
            await page.locator('#btn-send').press('Enter');
          }
          const id = await page.locator('#confirmation-number').innerText();
          await expect(page.locator('[data-test="sent-qty"]')).toHaveText(copies);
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
