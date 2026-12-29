/* Public Docks journey. Only request assets from the local build. Never visit providers. */
const assert = require('node:assert/strict');
const { chromium, expect } = require(process.env.CRYSTAL_PLAYWRIGHT_TEST_MODULE || 'playwright/test');

const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:5198';
assert.match(base, /^http:\/\/127\.0\.0\.1:(5187|5198|5199|8084|18084)$/);
const releasePath = '/api/docks/releases/windows-x64';
const termsPath = '/projects/docks/terms';
const checksum = 'a'.repeat(64);
const store = 'https://apps.microsoft.com/detail/9N25MFFM8780';

async function check(browser, width, theme, reducedMotion) {
  const context = await browser.newContext({ viewport: { width, height: 860 }, hasTouch: width < 900, reducedMotion, serviceWorkers: 'block' });
  try {
    await context.addCookies([{ name: 'crystal_theme', value: theme, url: base }]);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let release = { version: '1.1.0.0', sha256: 'incomplete' };
    let terms = 'Sample published Docks terms.';
    let email = false;
    await context.route('**/*', route => {
      const { origin, pathname } = new URL(route.request().url());
      if (origin !== base) return route.abort();
      if (!pathname.startsWith('/api/')) return route.continue();
      const json = (value, status = 200) => route.fulfill({ json: value, status });
      if (pathname === releasePath) return json(release);
      if (pathname === '/api/site/docks-terms') return json({ body: terms }, terms === null ? 404 : 200);
      if (pathname === '/api/site/privacy/status') return json({ ready: terms !== null });
      if (pathname === '/api/docks/auth/email') return json({ enabled: email });
      if (pathname === '/api/docks/auth/google') return json({ enabled: false });
      if (pathname.endsWith('/auth/session')) return json({ authenticated: false });
      return json({}, 404);
    });
    const link = name => page.getByRole('link', { name, exact: true });
    const button = name => page.getByRole('button', { name });
    const robots = page.locator('meta[name=robots]');
    async function checkWidth(surface) {
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.equal(overflow, 0, surface + ' overflowed by ' + overflow + 'px at ' + width + 'px');
    }

    await page.goto(base + '/projects/docks');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('your PC');
    await expect(page.locator('.docks-preview')).toHaveAttribute('data-preview-theme', theme);
    const storeLink = link('Get it from Microsoft Store').first();
    await expect(storeLink).toHaveAttribute('href', store);
    await expect(storeLink).toBeInViewport();
    await expect(link('View the app screenshot')).toHaveAttribute('href', '/renders/docks/overview.png');
    await checkWidth('Docks product');
    const account = page.locator('.docks-copy').getByRole('link', { name: 'Sign in' });
    await expect(account).toHaveAttribute('href', '/account/dashboard/docks');
    const door = account.locator('.docks-icon-door');
    const doorLight = account.locator('.docks-icon-door-light');
    await expect(doorLight).toHaveCSS('opacity', '0');
    if (width >= 900) {
      const bounds = await account.boundingBox();
      await account.hover();
      await expect(doorLight).toHaveCSS('opacity', '1');
      assert.deepEqual(await account.boundingBox(), bounds);
      await page.mouse.move(0, 0);
      await expect(doorLight).toHaveCSS('opacity', '0');
    }
    await link('Compare Free and Premium').press('Tab');
    await expect(account).toBeFocused();
    await expect(doorLight).toHaveCSS('opacity', reducedMotion === 'reduce' ? '0' : '1');
    if (reducedMotion === 'reduce') await expect(door).toHaveCSS('transition-duration', '0s');
    await page.keyboard.press('Tab');
    await expect(doorLight).toHaveCSS('opacity', '0');
    const tab = name => page.getByRole('tab', { name, exact: true });
    const rail = page.locator('.docks-monitor .section-slider-track');
    if (width < 900) {
      const cdp = await context.newCDPSession(page);
      await rail.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const box = await rail.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const touch = (type, dx, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: dx == null ? [] : [{ x: x + dx, y: y + dy }] });
      await touch('touchStart', 0);
      await touch('touchMove', -34);
      await touch('touchCancel');
      await expect(tab('Overview')).toHaveAttribute('aria-selected', 'true');
      await expect.poll(async () => (await rail.boundingBox()).x).toBe(box.x);
      await touch('touchStart', 0);
      await touch('touchMove', -85);
      if (reducedMotion === 'reduce') {
        await expect(rail).toHaveCSS('transition-duration', '0s');
        assert.equal((await rail.boundingBox()).x, box.x);
      } else {
        await expect.poll(async () => (await rail.boundingBox()).x).toBeLessThan(box.x - 60);
      }
      await touch('touchEnd');
      await expect(tab('Findings')).toHaveAttribute('aria-selected', 'true');
      await touch('touchStart', 0);
      await touch('touchMove', 85);
      await touch('touchEnd');
      await expect(tab('Overview')).toHaveAttribute('aria-selected', 'true');
      const top = await page.evaluate(() => window.scrollY);
      await touch('touchStart', 0);
      await touch('touchMove', 0, -95);
      await touch('touchEnd');
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top);
      await expect(tab('Overview')).toHaveAttribute('aria-selected', 'true');
      await cdp.detach();
    }
    await tab('Overview').press('ArrowRight');
    await expect(tab('Findings')).toHaveAttribute('aria-selected', 'true');
    const duration = () => rail.evaluate(node => parseFloat(getComputedStyle(node).transitionDuration));
    const adjacent = await duration();
    await tab('Findings').press('End');
    await expect(page.getByRole('heading', { name: 'Installed software' })).toBeVisible();
    if (reducedMotion === 'reduce') assert.equal(await duration(), 0);
    else assert.ok(await duration() > adjacent && adjacent > 0);
    await tab('Software').press('Home');
    await expect(tab('Overview')).toBeFocused();
    // Presses may arrive together before React Router paints the new tab.
    await tab('First check').focus();
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++) document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    });
    await expect(page).toHaveURL(/#get-docks$/);
    await page.keyboard.press('Home');
    await expect(tab('First check')).toHaveAttribute('aria-selected', 'true');
    await link('Compare Free and Premium').click();
    await expect(page).toHaveURL(/#docks-plans$/);
    await expect(link('View Premium plans')).toHaveAttribute('href', '/account/dashboard/billing');
    await checkWidth('Plans');
    await link('Get Docks for free').click();
    await expect(page).toHaveURL(/#get-docks$/);
    await expect(page.getByText(/couldn’t check for a direct installer/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Download MSIX/ })).toHaveCount(0);
    const download = page.getByRole('tabpanel', { name: 'Download and sign in' });
    await expect(download.getByRole('link', { name: /Microsoft Store/ })).toHaveAttribute('href', store);
    release = { version: '1.1.0.0', sha256: checksum };
    await button('Retry direct-download check').click();
    await expect(link('Download MSIX 1.1.0.0')).toHaveAttribute('href', releasePath + '/1.1.0.0/download');
    await page.getByText('Verify the installer').click();
    await expect(page.getByText(checksum)).toBeVisible();
    await checkWidth('Installer and checksum');

    await link('Read the Crystal Docks terms').click();
    await expect(page.getByRole('region', { name: 'Terms' })).toHaveText(terms);
    await expect(robots).toHaveAttribute('content', 'index, follow');
    await link('Get support').click();
    await expect(page.locator('h1')).toHaveText('Crystal Docks support');
    await page.getByText('Managing a subscription', { exact: true }).press('Enter');
    await expect(page.getByRole('link', { name: /Open Billing/ })).toHaveAttribute('href', '/account/dashboard/billing');
    await link('Send a support request').click();
    await page.locator('#firstName').fill('Demo');
    await page.locator('#email').fill('demo@example.invalid');
    await page.locator('#message').fill('The app will not open after the update.');
    await expect(page.locator('#websiteAddress')).toHaveCount(0);
    await checkWidth('Support form');
    await button(/Review request/).click();
    await expect(page.getByRole('heading', { name: 'Review your support request' })).toBeVisible();
    await expect(button(/Send request/)).toBeVisible();
    await checkWidth('Support review');
    assert.doesNotMatch(page.url(), /demo|example|update/i);

    await page.goto(base + '/account/dashboard/billing');
    await expect(page.getByText(/Sign-in is currently unavailable/)).toBeVisible();
    email = true;
    await button('Check sign-in availability again').click();
    await expect(button('Send sign-in code')).toBeEnabled();
    await checkWidth('Sign-in');

    terms = null;
    release = {};
    await page.goto(base + '/docks#get-docks');
    await expect(page.getByText(/No direct installer is listed/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Download MSIX/ })).toHaveCount(0);
    await expect(page.locator('article a[href="' + termsPath + '"]')).toHaveCount(0);
    await expect(page.locator('article a[href="/privacy"]')).toHaveCount(0);
    await page.goto(base + termsPath);
    await expect(page.locator('h1')).toBeVisible();
    await expect(robots).toHaveAttribute('content', 'noindex, nofollow');
    await expect(page.getByRole('region', { name: 'Terms' })).toHaveCount(0);
    terms = '   ';
    await page.reload();
    await expect(page.getByText(/terms couldn’t be loaded/)).toBeVisible();
    await expect(robots).toHaveAttribute('content', 'noindex, nofollow');
    assert.deepEqual(errors, []);
    console.log(width + 'px ' + theme + ' (' + reducedMotion + '): product, motion, installer, terms, support, account and alias verified');
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  try {
    await check(browser, 320, 'clean', 'reduce');
    await check(browser, 390, 'futuristic', 'no-preference');
    await check(browser, 820, 'fresh', 'reduce');
    await check(browser, 1024, 'summer-vibes', 'no-preference');
    await check(browser, 1440, 'classic', 'no-preference');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
