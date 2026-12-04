import { test, expect } from '@playwright/test';

const openRequest = async (page, title = 'Fall Fest 5K', theme = 'a') => {
  await page.goto('./?theme=' + theme + '#/staff?show=all');
  await page.locator('[data-test=queue-card]').filter({ hasText: title }).click();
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
