import { test, expect } from '@playwright/test';

const ids = ['a', 'a-light', 'b', 'c', 'current', 'original'];
const key = 'mktdemo.theme';
const saved = page => page.evaluate(key => localStorage.getItem(key), key);
const option = (page, id) => page.locator(`[data-test=theme-option][data-theme="${id}"]`);
const selected = (page, id) => expect(page.locator('html')).toHaveAttribute('data-theme', id);

test.describe('Theme resolution', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('A fresh visitor sees Night Wall', async ({ page }) => {
    await page.goto('./');
    await selected(page, 'a');
    await expect(option(page, 'a')).toHaveAttribute('aria-pressed', 'true');
  });

  test('A URL choice persists on a later visit without a parameter', async ({ page }) => {
    await page.goto('./?theme=b#/request');
    await selected(page, 'b');
    expect(await saved(page)).toBe('b');
    await page.goto('./#/activities');
    await selected(page, 'b');
    await expect(page.locator('#theme-select')).toHaveValue('b');
  });

  test('Both Original Site aliases override the saved design and persist the canonical ID', async ({page}) => {
    for (const alias of ['classic', 'original-site']) {
      await page.goto('./?theme=c');
      await page.goto('./?theme=' + alias + '#/request');
      await selected(page, 'original');
      await expect(page.locator('#theme-select')).toHaveValue('original');
      expect(await saved(page)).toBe('original');
      await page.goto('./?theme=unknown#/request');
      await selected(page, 'original');
    }
  });

  test('An invalid parameter falls through to the default or saved design', async ({ page }) => {
    await page.goto('./?theme=unknown');
    await selected(page, 'a');
    await page.goto('./?theme=c');
    await selected(page, 'c');
    await page.goto('./?theme=constructor');
    await selected(page, 'c');
    expect(await saved(page)).toBe('c');
  });
});

test('Home picker switches by keyboard without a reload and keeps the address shareable', async ({ page }) => {
  await page.goto('./?demo=1&theme=a#/');
  await expect(page.locator('[data-test=theme-picker] [data-test=theme-option]')).toHaveCount(6);
  await page.evaluate(() => { window.themeSwitchMarker = 'same document'; });
  const card = option(page, 'original');
  await expect(card).toHaveText('Original SiteNavy header and white panels.');
  await expect.poll(() => card.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await card.focus();
  await expect(card).toHaveCSS('outline-style', 'solid');
  await card.press('Enter');
  await selected(page, 'original');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  expect(await card.evaluate(button => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => window.themeSwitchMarker)).toBe('same document');
  expect(await saved(page)).toBe('original');
  const url = new URL(page.url());
  expect(url.searchParams.get('theme')).toBe('original');
  expect(url.searchParams.get('demo')).toBe('1');
  expect(url.hash).toBe('#/');
  await expect(page.locator('#theme-select')).toHaveValue('original');
});

test('Switching from Night Wall to Night Wall Light reuses the active base sheet', async ({page}) => {
  await page.goto('./?theme=a#/');
  const base = page.locator('link[data-design=a]');
  await base.evaluate(link => { link.dataset.reused = 'yes'; });
  await option(page, 'a-light').focus();
  await option(page, 'a-light').press('Enter');
  await selected(page, 'a-light');
  await expect(base).toHaveAttribute('data-reused', 'yes');
  await expect(page.locator('link[data-design=a-light]')).toHaveAttribute('media', 'all');
});

test('All six picker cards and their labels fit at 761 and 899 pixels', async ({page}) => {
  for (const width of [761, 899]) {
    await page.setViewportSize({width, height:900});
    for (const theme of ids) {
      await page.goto('./?theme=' + theme + '#/');
      const cards = page.locator('.design-option');
      await expect(cards).toHaveCount(6);
      expect(await cards.evaluateAll(nodes => {
        const [first, ...others] = nodes.map(node => node.getBoundingClientRect());
        return others.every(box => box.top === first.top && box.right <= innerWidth)
          && first.left >= 0
          && nodes.every(node => {
            const box = node.getBoundingClientRect();
            const range = document.createRange();
            return Array.from(node.querySelectorAll('strong,small')).every(label => {
              range.selectNodeContents(label);
              return Array.from(range.getClientRects()).every(line =>
                line.left >= box.left && line.right <= box.right && line.bottom <= box.bottom);
            });
          });
      }), theme + ' at ' + width).toBe(true);
    }
  }
});

test('Original Site keeps a visible three-pixel keyboard focus ring', async ({page}) => {
  await page.goto('./?theme=original#/request');
  const name = page.locator('#f-name');
  await name.focus();
  await expect(name).toBeFocused();
  await expect(name).toHaveCSS('outline-style', 'solid');
  await expect(name).toHaveCSS('outline-width', '3px');
  await expect(name).toHaveCSS('outline-color', 'rgb(18, 98, 196)');
});

test('Original Site keeps the desktop Feedback dock inside its sticky banner', async ({page}) => {
  await page.setViewportSize({width:1280, height:900});
  await page.goto('./?theme=original#/staff');
  await expect(page.locator('[data-test=queue-card]').first()).toBeVisible();
  const banner = page.locator('#demo-banner');
  await expect(banner).toHaveCSS('position', 'sticky');

  // The sample queue's cards crowd the right edge halfway down the page.
  await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await expect(banner).toBeInViewport({ratio:1});

  // Wait for live placement after scrollidle and read both boxes in the same frame.
  await expect.poll(() => page.locator('#feedback-open').evaluate(button => {
    const pill = button.getBoundingClientRect();
    const strip = document.querySelector('#demo-banner').getBoundingClientRect();
    return {
      scrolling: document.documentElement.classList.contains('scrolling'),
      docked: button.classList.contains('docked'),
      insideBanner: pill.width > 0 && pill.height > 0 &&
        pill.top >= strip.top && pill.bottom <= strip.bottom &&
        pill.left >= strip.left && pill.right <= strip.right,
    };
  })).toEqual({scrolling:false, docked:true, insideBanner:true});
});

test('The Pages fallback keeps a shared design and read-only route', async ({ page }) => {
  await page.goto('./404.html?theme=mission#/calendar?readonly=1');
  await selected(page, 'b');
  await expect(page.locator('#readonly-tag')).toBeVisible();
  await expect(page.locator('#theme-select')).toHaveValue('b');
  expect(new URL(page.url()).pathname).not.toMatch(/404\.html$/);
});

test('Banner changes design on the queue and on a read-only calendar', async ({ page }) => {
  for (const [route, from, to] of [
    ['#/staff?show=all', 'a-light', 'b'],
    ['#/calendar?readonly=1&view=month', 'current', 'original'],
  ]) {
    await page.goto('./?theme=' + from + route);
    const control = page.locator('#demo-banner select#theme-select[data-test=theme-select]');
    await expect(control).toBeVisible();
    await expect(control).toHaveAccessibleName(/Design/i);
    await control.selectOption(to);
    await selected(page, to);
    expect(new URL(page.url()).hash).toBe(route);
    await expect(control).toHaveValue(to);
    await expect(page.locator('#site-footer')).toBeVisible();
    if (route.includes('readonly')) {
      await expect(page.locator('html')).toHaveClass(/readonly/);
      await expect(page.locator('#staff-toggle')).toHaveCount(0);
      await expect(page.locator('#trial-bar')).toBeHidden();
    }
  }
});

test('A delayed stylesheet keeps the current design visible and preserves the request draft', async ({ page }) => {
  await page.goto('./?demo=1&theme=current#/request');
  await page.locator('#f-name').fill('Sample Planner');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const pending = page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/css/theme-b.css'));
  await page.route('**/css/theme-b.css', async route => {
    await gate;
    await route.fallback();
  });
  await page.locator('#theme-select').selectOption('b');
  await pending;
  try {
    await selected(page, 'current');
    await expect(page.locator('#f-name')).toBeVisible();
    expect(await page.evaluate(() => [...document.styleSheets].some(sheet =>
      sheet.href?.endsWith('/theme-current.css') && !sheet.disabled && matchMedia(sheet.media || 'all').matches))).toBe(true);
  } finally { release(); }
  await selected(page, 'b');
  await expect(page.locator('#f-name')).toHaveValue('Sample Planner');
  await page.locator('#theme-select').selectOption('current');
  await selected(page, 'current');
  await page.locator('#theme-select').selectOption({label:'Original Site'});
  await selected(page, 'original');
  await expect(page.locator('#f-name')).toHaveValue('Sample Planner');
  expect(new URL(page.url()).search).toBe('?demo=1&theme=original');
  expect(new URL(page.url()).hash).toBe('#/request');
});

test('A manager can change designs without losing the selected role', async ({ page }) => {
  await page.goto('./?theme=a#/staff');
  await page.locator('#demo-role').selectOption('mgrA');
  await expect(page.locator('#my-activities')).toBeVisible();
  await page.locator('#theme-select').selectOption('original');
  await selected(page, 'original');
  await expect(page.locator('#demo-role')).toHaveValue('mgrA');
  await expect(page.locator('#my-activities')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#/manager');
});

for (const theme of ids) {
  test(`${theme} loads only its artwork and styles across all main routes`, async ({ page }) => {
    const css = new Set(), modules = new Set(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.includes('/js/themes/')) modules.add(path.split('/').pop());
      if (/\/css\/theme-.*\.css$/.test(path)) css.add(path.split('/').pop());
    });

    const art = {'a-light':'a', original:'current'}[theme] ?? theme;
    await page.goto('./?theme=' + theme + '#/');
    await selected(page, theme);
    await expect(option(page, theme)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => [...modules]).toEqual([art + '.js']);
    for (const [route, target] of [
      ['/', '#start-request'],
      ['/request', '#step-1'],
      ['/staff', '[data-test=queue-card]'],
      ['/activities', '[data-test=list-area]'],
      ['/activities/bowling', '[data-test=area] .area-hours'],
    ]) {
      await page.evaluate(route => { location.hash = route; }, route);
      await expect(page.locator(target).first()).toBeVisible();
      await expect(page.locator('#theme-select')).toHaveValue(theme);
      await expect(page.locator('#demo-banner')).toBeVisible();
      await expect(page.locator('#site-footer')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const expectedCSS = theme === 'a-light' ? ['theme-a-light.css', 'theme-a.css'] : ['theme-' + theme + '.css'];
    expect([...css].sort()).toEqual(expectedCSS);
    expect([...modules]).toEqual([art + '.js']);
    const activeCSS = await page.evaluate(() => [...document.styleSheets]
      .map(sheet => sheet.href?.split('/').pop()).filter(name => name?.startsWith('theme-')).sort());
    expect(activeCSS).toEqual(expectedCSS);
    expect(errors).toEqual([]);
  });
}
