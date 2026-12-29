/* Owner and inbox interactions with synthetic API responses only. Real SQL and access checks live in SalesWorkflowTests. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { choosePrivateAppearance } = require('./lib/private-appearance.cjs');
const inspect = process.env.CRYSTAL_PRIVATE_DESIGN_AUDIT === '1'
  ? require('./lib/private-design-audit.cjs').createPrivateDesignAudit('sales') : async () => {};
const playwright = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:18084';
assert.match(base, /^http:\/\/127\.0\.0\.1:(8084|18084|5187)$/);
const engine = process.env.CRYSTAL_SALES_ENGINE || 'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const output = path.resolve('.codex-runtime/qa/sales', engine);
const report = { base, engine, synthetic: true, checks: [], errors: [] };
function check(name, condition) { assert.ok(condition, name); report.checks.push(name); }

// For the connected synthetic package test only. The caller owns the sign-in and selected enquiry.
async function runSalesJourney(teamPage) {
  assert.match(new URL(teamPage.url()).origin, /^http:\/\/127\.0\.0\.1:(8084|18084)$/);
  const button = name => teamPage.getByRole('button', { name, exact: typeof name === 'string' });
  const toggle = button(/^Sales review/);
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  const outcome = teamPage.getByLabel('Sales outcome');
  await outcome.waitFor();
  assert.equal(await outcome.inputValue(), '', 'The synthetic request must be unreviewed');
  async function save() {
    const saved = teamPage.waitForResponse(response => response.request().method() === 'PUT'
      && new URL(response.url()).pathname.startsWith('/api/team/sales/requests/'));
    await button('Save sales review').click();
    const response = await saved;
    assert.equal(response.status(), 200);
    await teamPage.getByText('Sales review saved. No message was sent.').waitFor();
    return response.json();
  }
  await outcome.selectOption('QUALIFIED');
  await teamPage.getByLabel('Follow-up date (optional)').fill('2020-12-13');
  assert.deepEqual(await save(), { version: 1, outcome: 'QUALIFIED', followUpOn: '2020-12-13', lossReason: null });
  const agenda = button(/^Sales follow-ups/);
  if (await agenda.getAttribute('aria-expanded') !== 'true') await agenda.click();
  await button('By due date').click();
  const overdue = button(/Overdue.*13 Dec 2020.*Open enquiry/);
  await overdue.waitFor();
  await button('Due now').click();
  await overdue.waitFor();
  await button('No date set').click();
  await teamPage.getByText('No open or qualified enquiries are missing a date.').waitFor();
  await button('By due date').click();
  await overdue.waitFor();
  await outcome.selectOption('WON');
  assert.deepEqual(await save(), { version: 2, outcome: 'WON', followUpOn: null, lossReason: null });
  await overdue.waitFor({ state: 'hidden' });
  await teamPage.getByText('No follow-ups scheduled.').waitFor();
  await agenda.click();
  await toggle.click();
}

async function runSalesReport(ownerPage) {
  assert.match(new URL(ownerPage.url()).origin, /^http:\/\/127\.0\.0\.1:(8084|18084)$/);
  const toggle = ownerPage.getByRole('button', { name: /^Enquiries and payments/ });
  const report = ownerPage.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/sales/report');
  if (await toggle.getAttribute('aria-expanded') === 'true') await ownerPage.getByRole('button', { name: 'Refresh report' }).click();
  else await toggle.click();
  const response = await report;
  assert.equal(response.status(), 200);
  const rows = await response.json();
  const sum = key => rows.reduce((total, item) => total + item[key], 0);
  assert.equal(sum('won'), 1);
  assert.equal(sum('quoted'), 1);
  assert.ok(sum('quotedPence') + sum('monthlyPence') > 0);
  for (const key of ['invoicedPence','paid','paidPence','refundedPence','needsReconciliation']) assert.equal(sum(key), 0, key);
  await ownerPage.getByText(/reviewed enquir(y|ies) led to a retained payment/).waitFor();
  const range = ownerPage.getByRole('combobox', { name: 'Enquiries received', exact: true });
  const comparison = ownerPage.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/sales/comparison');
  await range.selectOption('30');
  const compared = await comparison;
  assert.equal(compared.status(), 200);
  const { recent, earlier } = await compared.json();
  assert.deepEqual(recent.rows, [], 'Fresh requests arriving today are outside completed-day comparisons');
  assert.deepEqual(earlier.rows, []);
  await ownerPage.getByText(/no reviewed sales enquiries for that group/).waitFor();
  await range.selectOption('');
  await ownerPage.getByText(/reviewed enquir(y|ies) led to a retained payment/).waitFor();
  return rows;
}
module.exports = { runSalesJourney, runSalesReport };

if (require.main === module) (async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await playwright[engine].launch({ headless: true, executablePath: engine === 'chromium' ? process.env.CRYSTAL_BROWSER_EXECUTABLE : undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce', hasTouch: true, serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => report.errors.push(error.message));
  const staff = '30000000-0000-4000-8000-000000000001', id = '30000000-0000-4000-8000-000000000002';
  const permissions = ['READ_CHANNELS', 'READ_SUPPORT', 'REPLY_SUPPORT', 'UPDATE_TRACKING'];
  const owner = { authenticated: true, email: 'owner@example.invalid', mfaRequired: false, enrolmentRequired: false, setupAvailable: false };
  const summary = { id, clientName: 'Synthetic client', clientEmail: 'client@example.invalid', intent: 'website', subject: 'Studio booking project', state: 'NEW', progress: 0, nextStep: '', assignedMemberId: staff, notificationState: 'SENT', version: 0, createdAt: '2026-10-16T10:00:00Z', updatedAt: '2026-10-16T10:00:00Z' };
  const request = '/api/team/support/requests/' + id;
  const api = '/api/team/sales/requests/' + id;
  let review = { version: 1, outcome: 'OPEN', followUpOn: '2026-10-17', lossReason: null };
  const segments = [
    { service: 'website', source: 'services', enquiries: 3, unreviewed: 1, qualified: 1, won: 1, lost: 1, quoted: 2, quotedPence: 90000, monthlyPence: 1500, invoicedPence: 50000, paid: 1, paidPence: 20000, refundedPence: 5000, needsReconciliation: 0 },
    { service: 'app', source: 'contact', enquiries: 1, unreviewed: 0, qualified: 1, won: 0, lost: 0, quoted: 0, quotedPence: 0, monthlyPence: 0, invoicedPence: 0, paid: 0, paidPence: 0, refundedPence: 0, needsReconciliation: 1 },
  ];
  let reads = 0, reports = 0, conflict = true, deny = false, writes = 0, failReport = false;
  let denyComparison = false;
  const comparisons = [];
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    const p = url.pathname;
    if (!p.startsWith('/api/')) return route.continue();
    const method = route.request().method();
    const reply = (body, status = 200) => route.fulfill({ status, json: body });
    if (method === 'PUT' && p === api) {
      writes++;
      assert.equal(route.request().headers()['x-csrf-token'], 'synthetic');
      const payload = route.request().postDataJSON();
      assert.deepEqual(Object.keys(payload).sort(), ['expectedVersion','followUpOn','lossReason','outcome']);
      if (deny) return reply({ message: 'Review permission revoked.' }, 403);
      if (conflict) {
        conflict = false;
        review = { ...review, version: 2 };
        return reply({ message: 'Someone else saved a review. Reload it before editing.' }, 409);
      }
      assert.equal(payload.expectedVersion, review.version);
      review = { outcome: payload.outcome, version: review.version + 1, followUpOn: payload.followUpOn, lossReason: payload.lossReason };
      return reply(review);
    }
    if (method === 'GET') {
      if (p === '/api/admin/auth/session') return reply(owner);
      if (p === '/api/admin/auth/csrf') return reply({ token: 'synthetic', headerName: 'X-CSRF-TOKEN' });
      if (p === '/api/admin/projects') return reply([]);
      if (p === '/api/admin/sales/report') {
        reports++;
        return failReport ? reply({ message: 'Report temporarily unavailable.' }, 503) : reply(segments);
      }
      if (p === '/api/admin/sales/comparison') {
        const days = Number(url.searchParams.get('days'));
        comparisons.push(days);
        assert.ok([7, 30, 90].includes(days));
        if (denyComparison) return reply({ message: 'Sign in to see these figures.' }, 403);
        const back = days => new Date(Date.UTC(2026, 9, 19 - days)).toISOString().slice(0, 10);
        const prior = { ...segments[0], enquiries: 2, qualified: 0, paidPence: 25000, refundedPence: 0 };
        return reply({
          recent: { from: back(days), through: back(1), rows: segments },
          earlier: { from: back(2 * days), through: back(days + 1), rows: [prior] },
        });
      }
      if (p === '/api/team/auth/session') return reply({ authenticated: true, member: { displayName: 'Synthetic support', role: 'SUPPORT' }, permissions });
      if (p === '/api/team/workspace') return reply({ displayName: 'Synthetic support', memberId: staff, ownerId: null, permissions, channels: [], settings: { branding: { name: 'Fixture', tagline: '', version: 0 }, preferences: { compact: false, unreadBadges: false, mentionAlerts: false, version: 0 }, displayName: 'Synthetic support', editableName: true, channelPreferences: [] } });
      if (p === '/api/team/unread') return reply([]);
      if (p === '/api/team/mentions') return reply({ mentions: [], nextCursor: null });
      if (p === '/api/team/support/requests/page') return reply({ items: [summary], nextCursor: null });
      if (p === '/api/team/support/assignees') return reply([]);
      if (p === request + '/overview') return reply({ request: summary, brief: { message: 'Synthetic enquiry' }, attachments: [], emailAvailable: false, contactPreference: 'PORTAL_ONLY', actorScope: 'TEAM:' + staff, permissions });
      if (p === request + '/updates' || p === request + '/billing/page') return reply({ items: [], nextCursor: null, total: 0, unissued: 0 });
      if (p === request + '/billing/settings') return reply({ paymentsEnabled: false, managementEnabled: false, liveMode: false });
      if (p === '/api/team/sales/due') {
        reads++;
        const today = '2026-10-19';
        const list = url.searchParams.get('list');
        const show = list === 'UNDATED' ? !review.followUpOn && ['OPEN','QUALIFIED'].includes(review.outcome)
          : list === 'DUE' ? review.followUpOn && review.followUpOn <= today
          : url.searchParams.get('unreviewed') !== 'true' && review.followUpOn;
        return reply({ today, more: false, tasks: show ?
          [{ requestId: id, service: 'website', outcome: review.outcome, followUpOn: review.followUpOn, receivedOn: '2026-10-16' }] : [] });
      }
      if (p === api) return reply(review);
    }
    report.errors.push('Unexpected ' + method + ' ' + p);
    return reply({ message: 'Unknown synthetic endpoint' }, 400);
  });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  async function assess(panel, label) {
    await panel.scrollIntoViewIfNeeded();
    await panel.screenshot({ path: path.join(output, label + '-desktop.png') });
    await inspect(page, label);
    for (const [index, theme] of ['Dark','Light','Warm dark','Fresh light','Warm light'].entries()) {
      const active = await page.locator('body').getAttribute('data-theme');
      if (active !== ['futuristic','clean','classic','fresh','summer-vibes'][index]) await choosePrivateAppearance(page, theme);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 940 });
        const layout = await panel.evaluate(el => ({
          page: document.documentElement.scrollWidth <= innerWidth + 1,
          fits: el.scrollWidth <= el.clientWidth + 1,
          clipped: [...el.querySelectorAll('button')].filter(node => node.scrollWidth > node.clientWidth + 2 || node.offsetHeight < 44).map(node => node.innerText),
        }));
        check(label + ' ' + theme + ' ' + width + 'px touch sizes and reflow ' + JSON.stringify(layout), layout.page && layout.fits && layout.clipped.length === 0);
        if (width === 390 && index === 1) await panel.screenshot({ path: path.join(output, label + '-mobile.png') });
      }
    }
  }
  try {
    await page.goto(base + '/team');
    await button('Client requests').click();
    await button(/Synthetic client.*Studio booking project/).waitFor();
    const agenda = button(/^Sales follow-ups/);
    await agenda.waitFor();
    check('Agenda stays idle until opened', reads === 0);
    await agenda.focus(); await page.keyboard.press('Enter');
    await button(/Overdue.*Open enquiry/).waitFor();
    await button('Due now').press('Space');
    await button(/Overdue.*Open enquiry/).waitFor();
    check('Due now is keyboard accessible', await button('Due now').getAttribute('aria-pressed') === 'true');
    await assess(page.locator('.sales-panel').filter({ has: agenda }), 'Follow-up list');
    await button('No date set').tap();
    await page.getByText('No open or qualified enquiries are missing a date.').waitFor();
    check('Switching lists does not write a review', writes === 0);
    await button('Awaiting review').click();
    await page.getByText('No enquiries are waiting for review.').waitFor();
    await button('By due date').click();
    await button(/Overdue.*Open enquiry/).tap();
    const reviewPanel = page.locator('.sales-panel').filter({ hasText: 'Sales review' }).last();
    await page.locator('.support-request-detail').getByRole('heading', { name: summary.subject }).waitFor();
    await page.waitForSelector('button.sales-toggle:focus');
    check('Agenda moves focus to the selected review', await button(/^Sales review/).evaluate(el => el === document.activeElement));
    await button(/^Sales review/).press('Enter');
    const outcome = page.getByLabel('Sales outcome');
    const followUp = page.getByLabel('Follow-up date (optional)');
    await outcome.selectOption('QUALIFIED');
    await followUp.fill('2026-10-19');
    await button('Save sales review').click();
    await button('Discard edits and reload review').waitFor();
    check('Stale writes keep edits visible until explicit reload', await outcome.inputValue() === 'QUALIFIED' && await button('Save sales review').isDisabled());
    await button('Discard edits and reload review').click();
    await page.waitForFunction(() => document.querySelector('.sales-panel select')?.value === 'OPEN');
    await outcome.selectOption('QUALIFIED');
    await followUp.fill('2026-10-19');
    await button('Save sales review').click();
    await button(/Today.*Open enquiry/).waitFor();
    check('Corrected version refreshes due list without sending', writes === 2 && review.version === 3);
    await assess(reviewPanel, 'Sales review');
    await page.setViewportSize({ width: 390, height: 850 });
    await button('Clear date').tap();
    await button('Save sales review').tap();
    await page.getByText('No follow-ups scheduled.').waitFor();
    await button('No date set').tap();
    await button(/Qualified.*Received.*Open enquiry/).waitFor();
    check('Clearing a date moves an active enquiry to undated', review.outcome === 'QUALIFIED' && !review.followUpOn && writes === 3);
    await followUp.fill('2026-10-21');
    await button('Save sales review').tap();
    await page.getByText('No open or qualified enquiries are missing a date.').waitFor();
    await button('Due now').tap();
    await page.getByText('No follow-ups are overdue or due today.').waitFor();
    await button('By due date').tap();
    await button(/Due.*21 Oct 2026.*Open enquiry/).waitFor();
    check('Scheduled includes future reminders that are not due today', review.followUpOn === '2026-10-21' && writes === 4);
    await outcome.selectOption('LOST');
    await button('Save sales review').tap();
    check('Missing loss reason blocks save', writes === 4);
    await page.getByLabel('Reason for losing the enquiry').selectOption('BUDGET');
    await button('Save sales review').tap();
    await page.getByText('No follow-ups scheduled.').waitFor();
    check('Closing a sale clears the dated task', review.followUpOn === null && review.lossReason === 'BUDGET');
    deny = true;
    await outcome.selectOption('WON');
    await button('Save sales review').tap();
    await reviewPanel.waitFor({ state: 'hidden' });
    check('Revoked review access clears the editor', !(await outcome.count()));
    check('Revoked review access closes the agenda', await agenda.getAttribute('aria-expanded') === 'false');
    await page.setViewportSize({ width: 1440, height: 950 });
    await page.goto(base + '/admin');
    const reportPanel = page.locator('.sales-panel').filter({ hasText: 'Enquiries and payments' });
    await reportPanel.waitFor();
    check('Owner figures are fetched on demand', reports === 0);
    await button(/^Enquiries and payments/).press('Space');
    await reportPanel.getByText(/1 of 4 reviewed enquiries/).waitFor();
    check('Flags incomplete receipts', await reportPanel.getByText(/needs a billing check/).isVisible());
    await reportPanel.getByRole('combobox', { name: 'Service', exact: true }).selectOption('website');
    await reportPanel.getByText(/1 of 3 reviewed enquiries/).waitFor();
    check('Paid and refunded values remain separate', (await reportPanel.innerText()).includes('£150.00') && (await reportPanel.innerText()).includes('£50.00'));
    await assess(reportPanel, 'Owner report');
    await reportPanel.getByRole('combobox', { name: 'Source', exact: true }).selectOption('contact');
    await reportPanel.getByText(/No reviewed sales enquiries/).waitFor();
    await reportPanel.getByRole('combobox', { name: 'Source', exact: true }).selectOption('services');
    failReport = true;
    await button('Refresh report').click();
    await reportPanel.getByText('Report temporarily unavailable.').waitFor();
    check('Failed refresh removes stale financial figures', !(await reportPanel.locator('dd').count()));
    failReport = false;
    await button('Refresh report').click();
    await reportPanel.getByText(/1 of 3 reviewed enquiries/).waitFor();
    check('Failed refresh is recoverable without resetting filters', reports === 3);
    const period = reportPanel.getByRole('combobox', { name: 'Enquiries received', exact: true });
    const table = reportPanel.getByRole('table', { name: 'Results by enquiry date' });
    check('No background comparison on all-time view', comparisons.length === 0);
    await period.selectOption('7');
    await table.locator('time[datetime="2026-10-12"]').waitFor();
    const rowText = name => table.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) }).locator('td').allTextContents();
    check('Recent and earlier conversions have distinct denominators', (await rowText('Paid conversion')).join('|') === '33.3%|50%');
    check('Each group uses its own refunds', (await rowText('After refunds')).join('|') === '£150.00|£250.00');
    check('Retained average includes unpaid reviewed enquiries', (await rowText('Per reviewed enquiry')).join('|') === '£50.00|£125.00');
    await assess(reportPanel, 'Period comparison');
    await reportPanel.getByText('Outcomes, quotes and payments', { exact: true }).press('Enter');
    const breakdown = reportPanel.getByRole('table', { name: 'Outcomes, quotes and payments by enquiry date' });
    await breakdown.getByRole('rowheader', { name: 'Refunded', exact: true }).waitFor();
    check('Expanded figures separate quotes from paid invoices and refunds', (await breakdown.innerText()).includes('£900.00') && (await breakdown.innerText()).includes('£50.00'));
    await page.setViewportSize({ width: 320, height: 844 });
    check('Expanded comparison fits narrow screens', await breakdown.evaluate(node => node.scrollWidth <= node.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1));
    await reportPanel.getByText('Outcomes, quotes and payments', { exact: true }).tap();
    await period.selectOption('30');
    await table.locator('time[datetime="2026-09-19"]').waitFor();
    await period.selectOption('90');
    await table.locator('time[datetime="2026-07-21"]').waitFor();
    check('Window selectors use the intended server period', comparisons.join(',') === '7,30,90');
    await reportPanel.getByRole('combobox', { name: 'Service', exact: true }).selectOption('app');
    await reportPanel.getByRole('combobox', { name: 'Source', exact: true }).selectOption('contact');
    await reportPanel.getByText(/Recent group.*needs a billing check/).waitFor();
    check('No reviews is distinct from zero conversion', (await rowText('Paid conversion')).join('|') === '0%|—');
    check('Both filters apply locally across both groups', comparisons.length === 3);
    denyComparison = true;
    await button('Refresh report').click();
    await reportPanel.getByRole('alert').waitFor();
    check('Revoked access clears comparison figures', !(await table.count()) && !(await reportPanel.locator('dd').count()));
    await period.selectOption('');
    await reportPanel.getByText(/0 of 1 reviewed enquiry/).waitFor();
    check('Returning to all time refreshes figures and keeps filters', reports === 4);
    assert.deepEqual(report.errors, []);
    console.log(engine + ' sales browser checks passed: ' + report.checks.length);
  } catch (error) {
    report.errors.push(error.message);
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
