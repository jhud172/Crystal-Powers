/* Synthetic enquiries only. This suite never submits a form or calls an external service. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const playwright = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.CRYSTAL_BROWSER_ENGINE || 'chromium';
const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:18084';
assert.match(engine, /^(chromium|firefox|webkit)$/);
assert.match(base, /^http:\/\/127\.0\.0\.1:\d{4,5}$/);
const output = path.resolve('.codex-runtime/qa/website-planner', engine);
const report = { base, engine, checks: [], errors: [], fixtures: 'Synthetic data, all API calls intercepted' };
const check = (message, condition) => {
  assert.ok(condition, message);
  report.checks.push(message);
};

(async () => {
  await fs.mkdir(output, { recursive: true });
  const binary = process.env.CRYSTAL_BROWSER_EXECUTABLE;
  const browser = await playwright[engine].launch({ headless: true, ...(engine === 'chromium' && binary ? { executablePath: binary } : {}) });
  const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true, viewport: { width: 1366, height: 920 } });
  const page = await context.newPage();
  if (process.env.CRYSTAL_AXE_MODULE) await page.addInitScript({ path: require.resolve(process.env.CRYSTAL_AXE_MODULE) });
  page.setDefaultTimeout(10000);
  page.on('pageerror', err => report.errors.push(err.message));
  await context.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() !== 'GET' || url.origin !== base) {
      report.errors.push('Unexpected ' + req.method() + ' or non-local request');
      return route.abort();
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: url.pathname.endsWith('/projects') ? [] : { ready: false } });
    return route.continue();
  });
  const services = base + '/services?intent=website';
  const button = name => page.getByRole('button', { name, exact: true });
  const combo = name => page.getByRole('combobox', { name, exact: true });
  const link = name => page.getByRole('link', { name, exact: true });
  const builder = page.locator('#packageSelection');
  const table = page.locator('.website-price-sheet');
  const suggestion = page.locator('.plan-advice');
  const upload = page.locator('.plan-file-actions input');
  const restore = button('Use saved plan');
  const save = link('Save or resume plan ↗');
  const other = page.getByRole('checkbox', { name: 'Other Custom', exact: true });
  const next = button('Continue →');
  const attach = (value, name = 'plan.txt') => upload.setInputFiles({ name, buffer: Buffer.from(value), mimeType: 'text/plain' });
  async function snapshot(name) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
  }
  async function download() {
    const saved = page.waitForEvent('download');
    await button('Download current plan').click();
    const download = await saved;
    assert.equal(download.suggestedFilename(), 'crystal-powers-website-plan.txt');
    return fs.readFile(await download.path(), 'utf8');
  }
  async function fits(label, width) {
    await page.setViewportSize({ width, height: width < 700 ? 812 : 940 });
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      Array.from(document.querySelectorAll('.website-planner :is(select,button,input,a)')).every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth + 1 && rect.height >= 44;
      }));
    check(label + ' fits at ' + width + 'px with 44px controls', fits);
  }
  async function accessible(label) {
    if (!process.env.CRYSTAL_AXE_MODULE) return;
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run('.website-planner', { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] });
      return result.violations.map(item => [item.id, item.nodes.map(node => node.target)]);
    });
    check(label + ' scoped automated WCAG scan ' + JSON.stringify(violations), !violations.length);
  }

  try {
    await page.goto(services);
    await builder.waitFor();
    check('Website plan starts empty', (await builder.inputValue()) === '');
    await link('Compare plans ↗').press('Enter');
    await table.waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'website-planner-title');
    check('Keyboard opens comparison without a quiz', !(await suggestion.innerText()).trim() && await button('Use plan A').isVisible());
    await page.keyboard.press('Escape');
    check('Escape returns to the unmodified brief', (await builder.inputValue()) === '');
    await link('Compare plans ↗').tap();
    await combo('Plan B').selectOption('Custom Quote');
    check('Quote-only work has no invented price', (await table.innerText()).includes('To discuss') && !(await table.innerText()).includes('£0.00'));
    await combo('Plan B').selectOption('Starter');
    for (const [pages, total] of [[3,'349.99'],[4,'409.98'],[5,'499.99'],[6,'559.98'],[7,'749.99'],[8,'809.98'],[10,'999.99'],[11,'1,059.98'],[12,'1,499.99']]) {
      await combo('Total pages').selectOption(String(pages));
      check(pages + ' pages uses the lowest listed build with up to one extra page', (await suggestion.innerText()).includes('£' + total));
    }
    await combo('Total pages').selectOption('3');
    await combo('Main task').selectOption('Experienced');
    check('Integration work requires suitable scope', (await suggestion.innerText()).includes('£999.99'));
    await combo('Main task').selectOption('Custom Quote');
    check('Bespoke task asks for a tailored quote', (await suggestion.innerText()).includes('tailored quote') && !(await suggestion.innerText()).includes('£'));
    await button('Show tailored quote').click();
    check('A bespoke main task can replace a manually chosen fixed pair', (await combo('Plan A').inputValue()) === 'Custom Quote' && await button('Use plan A').isVisible());
    await combo('Main task').selectOption('');
    await combo('Total pages').selectOption('4');
    check('Four pages explains the £90.01 difference', (await suggestion.innerText()).includes('£90.01'));
    for (const width of [320, 390, 680, 768, 1024, 1440]) await fits('Price comparison', width);
    for (const theme of ['Dark', 'Light', 'Warm dark', 'Fresh light', 'Warm light']) {
      await button('Choose appearance').click();
      await button(theme).click();
      await page.locator('.appearance-transition[open]').waitFor({ state:'hidden' });
      await page.getByRole('button', { name: theme, exact: true, pressed: true }).waitFor();
      await button('Close appearance').click();
      await page.locator('#appearance-panel').waitFor({ state: 'hidden' });
      await fits('Comparison ' + theme, 375);
      await accessible('Comparison ' + theme);
      await fits('Comparison ' + theme, 1366);
    }
    await snapshot('comparison');
    await fits('Comparison on touch screen', 390);
    await snapshot('comparison-mobile');
    await button('Use plan A').tap();
    await page.locator('.enquiry-additions input:checked').waitFor();
    check('Explicit choice adds exactly one page', await page.locator('.enquiry-additions input:checked').count() === 1 &&
      await page.getByRole('checkbox', { name: 'Additional page £59.99', exact: true }).isChecked());
    await next.click();
    check('Aftercare has no paid default', (await page.locator('#maintenanceSelection').inputValue()) === '');
    await combo('Aftercare').selectOption('Basic Maintenance');
    await next.click();
    const review = page.locator('.enquiry-review');
    check('Year one includes build, optional page and 12 monthly payments', (await review.innerText()).includes('£529.86'));
    await save.click();
    const text = await download();
    check('Readable file shows package and separate prices', ['Starter site foundation', '£349.99','£59.99','£409.98','£9.99','£529.86'].every(part => text.includes(part)));
    await button('← Back to your brief').click();
    await link('Add your details ↗').click();
    await page.locator('#message').click();
    await page.locator('#message').pressSequentially('Private synthetic text only');
    check('Project message accepted', await page.locator('#message').inputValue() === 'Private synthetic text only');
    const attachmentSummary = page.locator('.enquiry-attachments summary').filter({ hasText: 'Reference files' });
    await attachmentSummary.click();
    await page.locator('#referenceFiles').setInputFiles({ name: 'private-synthetic.png', mimeType:'image/png', buffer: await fs.readFile('frontend/public/branding/favicon.png') });
    await button('Continue to contact details').click();
    await page.locator('#firstName').fill('Synthetic');
    await page.locator('#email').fill('synthetic@example.invalid');
    await link('Explore services ↗').click();
    await builder.selectOption('Standard');
    await next.click();
    await other.check();
    await page.locator('#otherAdditions').fill('Private synthetic custom addition');
    await save.click();
    const custom = await download();
    check('No private details, file names, notes or descriptions in portable plan', !/private|synthetic|example\.invalid|\.png|https?:/i.test(custom) && custom.includes('Other') && custom.includes('work still to quote'));
    const wrong = [
      ['unknown version', text.replace('(v1)', '(v2)')],
      ['extra key', text + '__proto__=x'],
      ['invalid package', text.replace('Starter site foundation', '<script>')],
      ['changed line price', text.replace('£349.99', '£0.01')],
      ['non-canonical price', text.replace('£349.99', '£0349.99')],
      ['changed annual price', text.replace('£529.86', '£1.23')],
      ['duplicate item', text.replace('Extra |', 'Extra | Additional page | £59.99\nExtra |')],
      ['oversized file', 'a'.repeat(8193)], ['binary', Buffer.from([0,255])], ['wrong suffix', text, 'plan.html']
    ];
    for (const [name, invalid, filename] of wrong) {
      await attach(invalid, filename);
      await page.locator('.website-planner [role=alert]').waitFor();
      check('Rejects ' + name + ' without an apply button', !(await restore.count()));
    }
    await attach(text);
    await restore.waitFor();
    check('Preview shows current and incoming choices', (await table.innerText()).includes('Balanced premium build') && (await table.innerText()).includes('Starter site foundation'));
    await attach('unrecognised');
    await page.locator('.website-planner [role=alert]').waitFor();
    check('An invalid replacement clears the previous preview', !await restore.count());
    await attach(text);
    await button('Keep current brief').click();
    check('Cancelling keeps the existing custom description', (await page.locator('#otherAdditions').inputValue()).includes('Private synthetic'));
    await save.click();
    const stale = text.replace('£349.99', '£340.00').replace('£409.98', '£399.99').replace('£529.86', '£519.87');
    await attach(stale.replaceAll('\n', '\r\n'));
    await restore.waitFor();
    check('Old prices flagged and recomputed', (await page.locator('.website-planner').innerText()).includes('Prices have changed') &&
      !(await table.innerText()).includes('£340.00') && (await table.innerText()).includes('£529.86'));
    await fits('Import preview', 320);
    await accessible('Import preview');
    await snapshot('resume-mobile');
    await fits('Import preview', 1366);
    await restore.press('Enter');
    check('Only current prices reach the reviewed plan', (await review.innerText()).includes('£529.86') && !(await review.innerText()).includes('£519.87'));
    await link('Add your details ↗').click();
    check('Original message and files stay in the visit', (await page.locator('#message').inputValue()).includes('Private synthetic') &&
      (await attachmentSummary.innerText()).includes('1 selected'));
    await button('Continue to contact details').click();
    check('Original contact fields stay in the visit', await page.locator('#firstName').inputValue() === 'Synthetic' && await page.locator('#email').inputValue() === 'synthetic@example.invalid');
    await page.goto(services + '&planner=resume');
    await attach(custom);
    await restore.click();
    check('Portable Other flag asks for a fresh description on a new visit', await page.locator('#otherAdditions').inputValue() === '');
    await next.click();
    await page.waitForFunction(() => document.activeElement?.id === 'otherAdditions');
    await page.goto(base + '/examples/booking?intent=website');
    await page.getByRole('checkbox', { name: 'Alternative times' }).uncheck();
    await page.getByRole('checkbox', { name: 'Customer status updates' }).uncheck();
    await button('Build something like this').click();
    const demo = await page.locator('#message').inputValue();
    check('Booking demo carries selected features only', demo.includes('time selection, staff approval') && !demo.includes('alternative times'));
    await link('Explore services ↗').click();
    await builder.selectOption('Custom Quote');
    await next.click();
    await other.waitFor();
    await next.click();
    await combo('Aftercare').selectOption('Premium Maintenance');
    await next.click();
    const pending = await review.innerText();
    check('Unpriced build shows only the known aftercare for 12 months', pending.includes('£359.88') && pending.includes('Excludes work still to quote') && !pending.includes('£0.00'));
    await save.click();
    const pendingFile = await download();
    check('Reusable plan never exports the editable booking message', !/staff approval|booking example/i.test(pendingFile));
    await attach(text);
    await restore.click();
    await link('Add your details ↗').click();
    check('Resuming a different plan retains the booking details and current estimate', (await page.locator('#message').inputValue()) === demo &&
      (await page.locator('.website-estimate').innerText()).includes('£529.86'));
    await page.locator('#message').fill(demo + ' I also need a brochure.');
    check('Retained demo message stays editable', (await page.locator('#message').inputValue()).includes('brochure'));
    check('No unexpected browser errors, writes or remote requests', report.errors.length === 0);
  } catch (error) {
    report.errors.push(String(error));
    await page.screenshot({ path: path.join(output, 'failed.png') }).catch(() => {});
    throw error;
  } finally {
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
    console.log(engine, report.checks.length, 'checks passed', report.errors);
    await browser.close();
  }
})();
