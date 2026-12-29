/* Local-only visual design planner. All API calls use synthetic responses, and sends are blocked. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const playwright = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.CRYSTAL_BROWSER_ENGINE || 'chromium';
const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:18084';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d{4,5}$/);
assert.match(engine, /^(chromium|firefox|webkit)$/);
const output = path.resolve('.codex-runtime/qa/website-preview', engine);
const report = { engine, base, checks: [], errors: [] };
const check = (name, ok) => { assert.ok(ok, name); report.checks.push(name); };

(async () => {
  await fs.mkdir(output, { recursive: true });
  const binary = process.env.CRYSTAL_BROWSER_EXECUTABLE;
  const browser = await playwright[engine].launch(engine === 'chromium' && binary ? { executablePath: binary } : {});
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true, viewport: { width: 1440, height: 960 } });
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() !== 'GET' || url.origin !== base) {
        report.errors.push('Unexpected ' + req.method() + ' or non-local request');
        return route.abort();
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: url.pathname.endsWith('/projects') ? [] : { ready: false } });
      return route.continue();
    });
    const page = await context.newPage();
    if (process.env.CRYSTAL_AXE_MODULE) await page.addInitScript({ path: require.resolve(process.env.CRYSTAL_AXE_MODULE) });
    page.on('pageerror', error => report.errors.push(error.message));
    page.setDefaultTimeout(15000);
    const region = page.locator('.website-preview');
    const art = region.getByRole('group', { name: /example for Linn Pottery/ });
    const action = name => region.getByRole('button', { name, exact: true });
    const button = name => page.getByRole('button', { name, exact: true });
    const selectPlan = region.getByRole('checkbox');
    const price = async () => region.getByRole('status').innerText();
    const start = page.locator('.website-plan-tools a[href*="planner=preview"]');
    const message = page.locator('#message');
    const services = base + '/services?intent=website';
    const builder = page.locator('#packageSelection');

    async function view(width) {
      await page.setViewportSize({ width, height: width < 650 ? 844 : 960 });
      await region.waitFor();
      const fits = await region.evaluate(el => {
        const inside = node => {
          const rect = node.getBoundingClientRect();
          return rect.left >= -1 && rect.right <= innerWidth + 1;
        };
        return document.documentElement.scrollWidth <= innerWidth + 1 &&
          [...el.querySelectorAll('button, a, label')].every(node => inside(node) && node.getBoundingClientRect().height >= 44) &&
          [...el.querySelectorAll('.study-copy, .study-brand, .design-options, .design-cost')].every(node =>
            inside(node) && node.scrollWidth <= node.clientWidth + 1);
      });
      check('All targets fit at ' + width + 'px and are at least 44px tall', fits);
    }
    async function capture(name) {
      await page.evaluate(() => document.fonts.ready);
      await page.locator('#website-preview-title').evaluate(el => el.scrollIntoView());
      await page.screenshot({ path: path.join(output, name + '.png') });
    }
    async function accessible(name) {
      if (!process.env.CRYSTAL_AXE_MODULE) return;
      const issues = await page.evaluate(async () => {
        const result = await window.axe.run('.website-preview', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
        return result.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
      });
      check('Scoped accessibility scan, ' + name + ' ' + JSON.stringify(issues), !issues.length);
    }
    async function fillMessage(value) {
      await message.focus();
      await page.waitForFunction(() => document.activeElement?.id === 'message');
      await message.fill(value);
      assert.equal(await message.inputValue(), value);
      await message.blur();
    }
    async function reopen() {
      await page.goBack();
      await region.waitFor();
    }
    await page.goto(services);
    await builder.waitFor();
    check('Planner code deferred on builder', !await page.evaluate(() =>
      performance.getEntriesByType('resource').some(entry => /\/WebsitePreview[-.]/.test(entry.name))));
    await start.press('Enter');
    await region.waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'website-preview-title');
    check('Keyboard opens an explicitly fictional sample', (await region.innerText()).includes('Fictional studio'));
    check('Example pricing leaves package opt-in empty', (await price()).includes('£349.99') && !await selectPlan.isChecked());
    await page.keyboard.press('Escape');
    await builder.waitFor();
    check('Leaving a sample chooses no plan', await builder.inputValue() === '');
    await start.click();
    await region.waitFor();
    await capture('split-desktop');
    await action('Ask about a piece').press('Enter');
    check('Enquiry action opens the next example screen', (await art.innerText()).includes('Which piece?'));
    await action('Back to studio').press('Space');
    check('Can return from the sample by keyboard', await action('Ask about a piece').evaluate(el => document.activeElement === el));
    await action('Gallery').press('Enter');
    await action('Sea').press('Space');
    await action('Workshops').tap();
    check('Layout, palette and booking request appear in the illustration',
      (await art.getAttribute('aria-label')).includes('Gallery layout, Sea palette') && (await art.innerText()).includes('Request a place'));
    check('Advanced booking price is itemised', (await price()).includes('£419.98') && (await price()).includes('£69.99'));
    await capture('gallery-desktop');
    for (const width of [320, 375, 390, 520, 768, 920, 921, 1024, 1440]) await view(width);
    for (const theme of ['Dark', 'Light', 'Warm dark', 'Fresh light', 'Warm light']) {
      await button('Choose appearance').click();
      await button(theme).click();
      await page.locator('.appearance-transition[open]').waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: theme, exact: true, pressed: true }).waitFor();
      await button('Close appearance').click();
      await page.locator('#appearance-panel').waitFor({ state: 'hidden' });
      await view(390);
      await accessible(theme);
      await view(1440);
    }
    await view(390);
    await action('Phone').tap();
    await region.getByRole('button', { name: 'Phone', exact: true, pressed: true }).waitFor();
    await action('Ink').tap();
    await region.getByRole('button', { name: 'Ink', exact: true, pressed: true }).waitFor();
    check('Phone simulation preserves the visitor’s choices', (await art.getAttribute('aria-label')).startsWith('Phone') &&
      (await art.getAttribute('aria-label')).includes('Gallery layout, Ink palette'));
    await capture('phone-mobile');
    await action('Request a place').tap();
    await view(320);
    check('Workshop action previews sample times only', (await art.innerText()).includes('Saturday'));
    await action('Back to studio').tap();
    await selectPlan.check();
    await action('Journal').tap();
    check('Changing scope clears opt-in and shows the correct price', !await selectPlan.isChecked() && (await price()).includes('£394.98'));
    await action('Read the journal').tap();
    check('Journal preview opens its own story', (await art.innerText()).includes('A warmer white'));
    await action('Add notes to enquiry').tap();
    await message.waitFor();
    check('Editable enquiry carries the layout, colour and task only',
      /gallery layout and ink palette.+journal/.test(await message.inputValue()) && !await builder.inputValue());
    check('No plan choices or notes in the address', new URL(page.url()).search === '?intent=website&from=services');
    await fillMessage('Private test brief\n' + await message.inputValue());
    await reopen();
    check('Back recovers the unedited choice but no private draft text',
      (await art.getAttribute('aria-label')).includes('Gallery layout, Ink palette') && !(await region.innerText()).includes('Private test'));
    await action('Workshops').tap();
    await selectPlan.check();
    await action('Add notes and plan').tap();
    await message.waitFor();
    const updated = await message.inputValue();
    check('Editing preview replaces only the original suggestion', updated.startsWith('Private test brief\n') &&
      /booking request/.test(updated) && !/journal/.test(updated) && updated.split('website preview').length === 2);
    check('Explicit opt-in adds package and extra', await builder.inputValue() === 'Basic' &&
      await page.locator('.enquiry-scope label').filter({ hasText: 'Advanced booking form' }).locator('input').isChecked());
    await fillMessage(updated.replace('booking request', 'manually edited'));
    await reopen();
    await action('Workshops').tap();
    check('Already selected booking form counted once', (await price()).includes('£419.98') &&
      (await price()).includes('already selected') && await selectPlan.count() === 0);
    await action('Enquiries').tap();
    await region.getByText(/still in your plan/).waitFor();
    check('Changing focus explains the booking request cost retained in the plan',
      (await price()).includes('Advanced booking form · £69.99 (still in your plan)') && (await price()).includes('£419.98'));
    await action('Gallery').tap();
    await action('Sea').tap();
    await action('Journal').tap();
    await action('Phone').tap();
    await selectPlan.check();
    await region.getByRole('link', { name: /Edit extras/ }).tap();
    const booking = page.locator('.enquiry-scope label').filter({ hasText: 'Advanced booking form' }).locator('input');
    check('Edit extras opens the actual selected option', await booking.isChecked() &&
      new URL(page.url()).searchParams.get('step') === '1');
    await booking.uncheck();
    await start.click();
    check('Editing extras restores the pending design, never a previous opt-in',
      (await art.getAttribute('aria-label')).includes('Phone example for Linn Pottery. Gallery layout, Sea palette') &&
      (await art.innerText()).includes('Read the journal') && !await selectPlan.isChecked() &&
      (await price()).includes('£394.98') && !(await price()).includes('£69.99'));
    await action('Enquiries').tap();
    check('Only explicit removal changes the plan price', (await price()).includes('£349.99') &&
      !(await price()).includes('£69.99') && !await region.getByRole('link', { name: /Edit extras/ }).count());
    await action('Add notes to enquiry').tap();
    await message.waitFor();
    check('Manual changes are protected', (await message.inputValue()).includes('manually edited'));
    await fillMessage('x'.repeat(2490));
    await reopen();
    await region.getByText(/Shorten your draft/).waitFor();
    check('Overlength notes blocked', (await region.innerText()).includes('Shorten your draft') && await action('Add notes to enquiry').count() === 0);
    await region.getByRole('link', { name: /Review existing draft/ }).click();
    check('Existing draft remains intact', await message.inputValue() === 'x'.repeat(2490));
    await page.goto(services);
    await builder.selectOption('Custom Quote');
    await start.click();
    check('Bespoke price never defaults to zero', (await price()).includes('To discuss') && !(await price()).includes('£0.00'));
    await action('Journal').tap();
    check('Known extra remains separate from unquoted work', (await price()).includes('£44.99') && (await price()).includes('Plus work still to quote'));
    await page.goto(base + '/contact?intent=app');
    await fillMessage('Do not merge into another service');
    await page.getByRole('link', { name: /Explore services/ }).first().click();
    await page.locator('#service-choices').getByRole('button', { name: /Website/ }).click();
    await start.click();
    check('Different-service draft cannot be retagged or appended', (await region.innerText()).includes('different service') &&
      await selectPlan.count() === 0 && await action('Add notes to enquiry').count() === 0);
    await region.getByRole('link', { name: /Review existing draft/ }).click();
    check('Original app is unchanged', (await message.inputValue()) === 'Do not merge into another service' &&
      await page.locator('#intent').getByRole('button', { name: 'App', exact: true, pressed: true }).isVisible());
    check('No runtime errors, writes or external requests', !report.errors.length);
    console.log('WEBSITE_PREVIEW_PASS', engine, report.checks.length);
  } finally {
    await browser.close();
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  }
})().catch(error => { console.error(error.message.slice(0, 450), error.stack?.split('\n').slice(-3)); process.exitCode = 1; });
