/* Local-only regression for shared button feedback and appearance preferences. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium, expect } = require(process.env.CRYSTAL_PLAYWRIGHT_TEST_MODULE || 'playwright/test');

const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:5198';
const output = process.env.CRYSTAL_QA_OUTPUT || '.codex-runtime/qa/ui-preferences';
assert.match(base, /^http:\/\/127\.0\.0\.1:(5198|5199|8084|18084)$/);

async function localOnly(context) {
  await context.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== base) return route.abort();
    if (pathname.startsWith('/api/')) {
      assert.equal(route.request().method(), 'GET');
      return route.fulfill({ json: {} });
    }
    return route.continue();
  });
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  try {
    const desktop = await browser.newContext({ viewport: { width: 1440, height: 950 }, colorScheme: 'dark', serviceWorkers: 'block' });
    await localOnly(desktop);
    const page = await desktop.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/projects/docks');
    const preview = page.locator('.docks-preview');
    await expect(preview.getByText('App preview', { exact: true })).toBeVisible();
    await expect(preview.locator('figcaption')).toContainText('Sample results from a saved check.');
    await expect(preview.locator('.docks-monitor-title img')).toHaveAttribute('src', '/branding/crystal-docks-mark.png');
    await expect.poll(() => preview.locator('.docks-monitor-title img').evaluate(img => img.naturalWidth)).toBe(44);
    const body = page.locator('body');
    const toggle = page.getByRole('button', { name: 'Choose appearance' });
    const menu = page.getByRole('region', { name: 'Appearance settings' });
    const system = menu.getByRole('button', { name: 'System' });
    await expect(body).toHaveAttribute('data-theme', 'futuristic');
    await toggle.click();
    await expect(system).toHaveAttribute('aria-pressed', 'true');
    const triggerBox = await toggle.boundingBox();
    await expect.poll(() => menu.evaluate(node => {
      const bounds = document.querySelector('[aria-label="Choose appearance"]').getBoundingClientRect();
      return Math.abs(bounds.x + bounds.width / 2 - node.getBoundingClientRect().left
        - parseFloat(getComputedStyle(node).getPropertyValue('--panel-origin')));
    })).toBeLessThan(2);
    assert.ok(triggerBox.width >= 38);
    await page.screenshot({ path: path.join(output, 'appearance-desktop.png') });
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(body).toHaveAttribute('data-theme', 'clean');
    await expect(system).toHaveAttribute('aria-pressed', 'true');
    const light = menu.getByRole('button', { name: 'Light', exact: true });
    await light.click();
    await expect(light).toHaveAttribute('aria-pressed', 'true');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(body).toHaveAttribute('data-theme', 'clean');
    await system.click();
    await expect(body).toHaveAttribute('data-theme', 'futuristic');
    await expect(system).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#appearance-panel')).toHaveCount(0);

    const store = page.getByRole('link', { name: 'Get it from Microsoft Store', exact: true }).first();
    const original = await store.boundingBox();
    await page.mouse.move(original.x + 10, original.y + 5);
    await expect(store).toHaveAttribute('data-edge-lit', '');
    const left = await store.evaluate(node => parseFloat(node.style.getPropertyValue('--edge-x')));
    await page.mouse.move(original.x + original.width - 10, original.y + 5);
    await expect.poll(() => store.evaluate(node => parseFloat(node.style.getPropertyValue('--edge-x')))).toBeGreaterThan(left + 30);
    const box = await store.boundingBox();
    for (const property of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(box[property] - original[property]) < .2, property);
    await page.screenshot({ path: path.join(output, 'docks-edge-light.png') });
    await page.mouse.wheel(0, 602);
    await expect(store).not.toHaveAttribute('data-edge-lit', '');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await store.hover();
    await expect(store).not.toHaveAttribute('data-edge-lit', '');
    await expect(store).toHaveAttribute('aria-description', 'Opens Microsoft Store');
    await page.getByRole('tab', { name: 'First check', exact: true }).focus();
    await page.keyboard.press('End');
    const download = page.getByRole('tab', { name: 'Download and sign in' });
    await expect(download).toBeFocused();
    await expect(download).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('link', { name: 'Sign in with Crystal Powers' })).toHaveAttribute('href', '/account/dashboard/docks');
    assert.deepEqual(errors, []);
    await desktop.close();

    const mobile = await browser.newContext({
      viewport: { width: 320, height: 700 }, colorScheme: 'light', reducedMotion: 'reduce', isMobile: true, hasTouch: true,
      serviceWorkers: 'block'
    });
    await localOnly(mobile);
    const touch = await mobile.newPage();
    await touch.goto(base + '/projects/docks');
    const mobileToggle = touch.getByRole('button', { name: 'Choose appearance' });
    await mobileToggle.tap();
    await expect(touch.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
    const mobilePanel = await touch.getByRole('region', { name: 'Appearance settings' }).boundingBox();
    assert.ok(mobilePanel.x >= 0 && mobilePanel.x + mobilePanel.width <= 321);
    assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth), 320);
    await touch.screenshot({ path: path.join(output, 'appearance-mobile.png') });
    await mobileToggle.tap();
    await expect(touch.getByRole('region', { name: 'Appearance settings' })).toHaveCount(0);
    await mobile.close();
    console.log('Local preferences passed at desktop and 320px touch widths, including system appearance, stable pointer glow, scrolling, keyboard and reduced motion.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
