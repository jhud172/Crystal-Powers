/* Portable browser journey. Standalone mode intercepts every API call with local fixtures. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { choosePrivateAppearance } = require('./lib/private-appearance.cjs');

const panel = page => page.locator('details.project-quotes');
const button = (page, name) => panel(page).getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const wait = (page, text) => panel(page).getByText(text, { exact: true }).first().waitFor();
async function confirm(page, label, expected) {
  const dialogue = page.waitForEvent('dialog');
  const clickAction = click(page, label);
  const prompt = await dialogue;
  const message = prompt.message();
  if (!expected.test(message)) {
    await prompt.dismiss();
    throw new Error('Unexpected confirmation for ' + label);
  }
  await prompt.accept();
  await clickAction;
}
async function openPanel(page) {
  const summary = panel(page).locator(':scope > summary');
  await summary.focus();
  await summary.press('Enter');
  await panel(page).locator('.quote-panel').waitFor();
}
async function runQuoteJourney(teamPage, clientPage, inspect = async () => {}) {
  const staff = panel(teamPage);
  const client = panel(clientPage);
  await openPanel(teamPage);
  await click(teamPage, 'Create quote');
  await staff.getByRole('textbox', { name: 'Included work', exact: true }).fill('Build a booking form for the sample studio.');
  await staff.getByLabel('Exclusions').fill('Domain registration and copywriting.');
  await staff.getByLabel('Milestones').fill('Prototype, client review and launch.');
  await staff.getByLabel(/Valid through/).fill(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  await staff.getByLabel('Item 1', { exact: true }).fill('Booking form');
  await staff.getByLabel('Amount (£)').fill('450.50');
  await click(teamPage, 'Add item');
  await staff.getByLabel('Item 2', { exact: true }).fill('Website care');
  await staff.getByLabel('Frequency').nth(1).selectOption('MONTHLY');
  await staff.getByLabel('Amount (£)').nth(1).fill('25');
  await wait(teamPage, '£450.50');
  await wait(teamPage, '£25.00');
  await inspect(teamPage, 'team-draft');
  await click(teamPage, 'Save private draft');
  await wait(teamPage, 'Private draft saved. Review it before sharing.');
  await openPanel(clientPage);
  await wait(clientPage, 'When James shares a quote, you’ll find the scope, costs and milestones here.');
  assert.equal(await client.locator('.quote-offer').count(), 0, 'Private draft never rendered to the client');
  await confirm(teamPage, 'Share reviewed quote', /^Share version 1 /);
  await wait(teamPage, 'Shared with the linked client. No email was sent.');
  await clientPage.getByRole('button', { name: 'Refresh updates', exact: true }).click();
  const review = clientPage.getByRole('button', { name: /Review quote version 1/ });
  await review.waitFor();
  assert.equal(await clientPage.getByText('The team has not added a next step yet.').count(), 0);
  const clientUrl = clientPage.url();
  const checkQuote = clientPage.waitForResponse(response => response.url().endsWith('/quotes') && response.request().method() === 'GET');
  await review.press('Enter');
  await checkQuote;
  assert.equal(clientPage.url(), clientUrl);
  assert.ok(await client.locator(':scope > summary').evaluate(node => node === document.activeElement));
  await click(clientPage, 'Reload quotes');
  await button(clientPage, 'Accept version 1').waitFor();
  await inspect(clientPage, 'client-quote');
  await click(clientPage, 'Request quote changes');
  await client.getByLabel('What should change in version 1?').fill('Include a phone review.');
  await inspect(clientPage, 'client-feedback');
  await click(clientPage, 'Submit change request');
  await wait(clientPage, 'Your change request is with James.');
  await clientPage.getByRole('button', { name: /Quote changes requested/ }).waitFor();
  await click(teamPage, 'Reload quotes');
  await wait(teamPage, 'Include a phone review.');
  await click(teamPage, 'Prepare new version');
  await staff.getByLabel('Milestones').fill('Prototype, phone review and launch.');
  await click(teamPage, 'Save private draft');
  await wait(teamPage, 'Private draft saved. Review it before sharing.');
  await confirm(teamPage, 'Share reviewed quote', /^Share version 2 /);
  await wait(teamPage, 'Shared with the linked client. No email was sent.');
  await click(clientPage, 'Reload quotes');
  await wait(clientPage, 'Prototype, phone review and launch.');
  const difference = client.locator('.quote-difference');
  await difference.getByText('Totals unchanged', { exact: true }).waitFor();
  await difference.locator('summary').press('Enter');
  assert.match(await difference.innerText(), /Prototype, client review and launch\./);
  assert.match(await difference.innerText(), /Prototype, phone review and launch\./);
  await inspect(clientPage, 'client-difference');
  assert.equal(await button(clientPage, 'Accept version 1').count(), 0, 'Earlier version cannot be accepted');
  await confirm(clientPage, 'Accept version 2', /^Accept version 2 for £450\.50 once and £25\.00 per month/);
  await wait(clientPage, 'Quote accepted. No payment was taken.');
  assert.equal(await clientPage.getByRole('button', { name: /Review quote version 2/ }).count(), 0);
  await clientPage.getByRole('button', { name: /View agreed quote/ }).waitFor();
  await click(teamPage, 'Reload quotes');
  await confirm(teamPage, 'Prepare invoice draft', /^Create one invoice draft for £450\.50 once from version 2/);
  await wait(teamPage, 'Draft prepared in billing. No payment was requested.');
  assert.equal(await button(teamPage, 'Prepare invoice draft').count(), 0, 'No duplicate draft control');
  await inspect(teamPage, 'team-accepted');
  return { revision: 2, oneOffPence: 45050, monthlyPence: 2500, draftPence: 45050 };
}
module.exports = { runQuoteJourney };

async function standalone() {
  const browserName = process.env.CRYSTAL_QUOTE_BROWSER || 'chromium';
  assert.ok(['chromium', 'firefox', 'webkit'].includes(browserName));
  const playwright = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
  const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:8084';
  assert.match(base, /^http:\/\/127\.0\.0\.1:(5187|8084|18084)$/);
  const output = path.resolve('.codex-runtime/qa/project-quotes', browserName);
  await fs.mkdir(output, { recursive: true });
  const browser = await playwright[browserName].launch({ headless: true, executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  const team = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const client = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const errors = [], actions = [], checks = [];
  const id = n => '60000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const requestId = id(1), staff = id(2), workspaceId = id(3), clientId = id(4), actorScope = 'OWNER:' + staff;
  const root = '/api/team/support/requests/' + requestId, project = '/api/client/projects/' + requestId;
  const now = new Date().toISOString();
  const permissions = ['READ_CHANNELS', 'READ_SUPPORT', 'MANAGE_BILLING'];
  const summary = { id: requestId, clientName: 'Synthetic client', clientEmail: 'sample@example.invalid', intent: 'website',
    subject: 'Sample studio quote', state: 'REVIEWING', progress: 0, nextStep: 'Check scope', assignedMemberId: null,
    notificationState: 'SENT', version: 1, createdAt: now, updatedAt: now, projectScope: '' };
  const quotes = [], drafts = [];
  const recipient = { id: clientId, name: summary.clientName, email: summary.clientEmail };
  const pageData = () => ({ requestId, today: now.slice(0, 10), actorScope, recipient, quotes });
  const clientData = () => ({ requestId, today: now.slice(0, 10), clientId, workspaceId, quotes: quotes.filter(quote => quote.publishedAt) });
  for (const page of [team, client]) {
    page.setDefaultTimeout(12000);
    // Avoid unrelated shared worktree HMR reloads in development. The packaged run has no Vite socket.
    if (base.endsWith(':5187')) await page.routeWebSocket('ws://127.0.0.1:5187/**', () => {});
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url()), endpoint = url.pathname;
      if (url.origin !== base) return route.abort();
      if (!endpoint.startsWith('/api/')) return route.continue();
      const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (endpoint === '/api/admin/auth/csrf') return reply({ token: 'synthetic-quote', headerName: 'X-CSRF-TOKEN' });
      if (endpoint === '/api/team/auth/session') return reply({ authenticated: true, member: { displayName: 'Synthetic owner', role: 'ADMIN' }, permissions });
      if (endpoint === '/api/team/workspace') return reply({ displayName: 'Synthetic owner', memberId: null, ownerId: staff, permissions, channels: [],
        settings: { branding: { name: 'Sample project', tagline: '', version: 0 }, preferences: { compact: false, unreadBadges: false, mentionAlerts: false, version: 0 },
          displayName: 'Synthetic owner', editableName: false, channelPreferences: [] } });
      if (endpoint === '/api/team/billing/events') return reply({ events: [], nextCursor: null, serverTime: 1, totals: { pending: 0, due: 0, waiting: 0, review: 0 } });
      if (endpoint === '/api/team/unread') return reply([]);
      if (endpoint === '/api/team/mentions') return reply({ mentions: [], nextCursor: null });
      if (endpoint === '/api/team/support/requests/page') return reply({ items: [summary], nextCursor: null });
      if (endpoint === '/api/team/support/assignees') return reply([]);
      if (endpoint === root + '/overview') return reply({ request: summary, actorScope, permissions, brief: { message: 'Synthetic brief' }, attachments: [], emailAvailable: false, contactPreference: 'PORTAL_ONLY' });
      if (endpoint === root + '/updates') return reply({ items: [], nextCursor: null });
      if (endpoint === root + '/billing/page') return reply({ items: drafts, nextCursor: null, total: drafts.length, unissued: drafts.length });
      if (endpoint === root + '/billing/settings') return reply({ paymentsEnabled: false, managementEnabled: false, liveMode: false });
      if (endpoint === '/api/client/auth/session') return reply({ authenticated: true, client: { id: clientId, workspaceId, displayName: summary.clientName } });
      if (endpoint === '/api/client/projects/page') return reply({ clientId, workspaceId, projects: [summary], nextCursor: null, total: 1 });
      if (endpoint === '/api/client/auth/preferences') return reply({ clientId, workspaceId, contactPreference: 'PORTAL_ONLY', version: 0 });
      if (endpoint === '/api/client/billing/page') return reply({ accountId: clientId, workspaceId, paymentsEnabled: false, managementEnabled: false, liveMode: false, bills: [], nextCursor: null, total: 0 });
      if (endpoint === project + '/overview') {
        const { quotes: [quote], today } = clientData();
        return reply({ clientId, workspaceId, project: { ...summary, nextStep: '' }, files: [], today,
          sharedQuote: quote ? { revision: quote.revision, state: quote.state, expiresOn: quote.terms.expiresOn } : null, deliveryIndex: [] });
      }
      if (endpoint === project + '/conversation') return reply({ items: [], nextCursor: null });
      if (endpoint.startsWith(root + '/quotes') || endpoint.startsWith(project + '/quotes')) {
        if (req.method() === 'GET') return reply(page === team ? pageData() : clientData());
        const input = req.postDataJSON(), latest = quotes[0], action = endpoint.split('/').at(-1);
        actions.push(action);
        if (action === 'quotes') {
          assert.equal(input.actorScope, actorScope);
          assert.equal(input.expectedRevision, latest?.revision ?? 0);
          assert.equal(input.expectedState, latest?.state ?? 'NONE');
          const { lines, scope, exclusions, milestones, expiresOn } = input;
          assert.deepEqual(lines.map(item => item.amountPence), [45050, 2500]);
          quotes.unshift({ id: id(10 + quotes.length), revision: quotes.length + 1, state: 'DRAFT',
            terms: { lines, scope, exclusions, milestones, expiresOn, oneOffPence: 45050, monthlyPence: 2500 } });
          return reply(pageData());
        }
        assert.equal(input.revision, latest.revision);
        assert.equal(input.clientId, clientId);
        if (action === 'decision') {
          assert.equal(input.workspaceId, workspaceId);
          Object.assign(latest, { state: input.decision, feedback: input.feedback, decidedAt: now });
          return reply(clientData());
        }
        assert.equal(input.confirmed, true);
        assert.equal(input.actorScope, actorScope);
        if (action === 'publish') Object.assign(latest, { state: 'PUBLISHED', publishedAt: now });
        if (action === 'invoice') {
          assert.equal(latest.state, 'ACCEPTED');
          latest.billingDraftId = id(50);
          drafts.push({ id: id(50), purpose: 'FULL', title: 'Quote version 2 · One-off work', amountPence: 45050, currency: 'GBP',
            terms: 'Monthly items are separate.', state: 'DRAFT', createdAt: now, issued: false, subscriptionState: 'NOT_STARTED' });
        }
        return reply(pageData());
      }
      errors.push(req.method() + ' ' + endpoint);
      return reply({ message: 'Unexpected fixture' }, 400);
    });
  }

  async function inspect(page, name) {
    const box = panel(page);
    if (process.env.CRYSTAL_AXE_MODULE) {
      if (!await page.evaluate(() => !!window.axe)) await page.evaluate(require(process.env.CRYSTAL_AXE_MODULE).source);
      const violations = await box.evaluate(async node => (await window.axe.run(node)).violations.map(issue => ({
        rule: issue.id, nodes: issue.nodes.map(item => item.target),
      })));
      assert.deepEqual(violations, [], 'Quote accessibility scan at ' + name + ' ' + JSON.stringify(violations));
    }
    const overflow = await box.evaluate(node => node.scrollWidth - node.clientWidth);
    assert.ok(overflow <= 1, 'Quote content fits at ' + name + ', overflow=' + overflow);
    await box.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
    checks.push(name);
  }
  try {
    await team.goto(base + '/team');
    await team.getByRole('button', { name: 'Client requests', exact: true }).click();
    await team.getByRole('button', { name: /Synthetic client.*Sample studio quote/ }).click();
    await client.goto(base + '/client');
    await client.getByRole('button', { name: /Sample studio quote/ }).click();
    await Promise.all([panel(team).waitFor(), panel(client).waitFor()]);
    const result = await runQuoteJourney(team, client, inspect);
    await team.locator('.support-billing').getByText(/Quote version 2 · One-off work/).first().waitFor();
    assert.deepEqual(actions, ['quotes', 'publish', 'decision', 'quotes', 'publish', 'decision', 'invoice']);
    assert.equal(drafts.length, 1);
    const themes = ['Dark', 'Light', 'Warm dark', 'Fresh light', 'Warm light'];
    await client.bringToFront();
    await panel(client).locator('.quote-history summary').tap();
    await panel(client).locator('.quote-history').getByText('Include a phone review.', { exact: true }).waitFor();
    for (const theme of themes) {
      await choosePrivateAppearance(client, theme);
      await inspect(client, theme.replace(' ', '-'));
    }
    // Separate read-only case. A revision can skip an unpublished draft, re-order
    // lines and change prices in opposite directions. Never aggregate the cadences.
    const previous = quotes[1];
    const amended = { ...previous, id: id(88), revision: 3, state: 'PUBLISHED', feedback: '', decidedAt: null,
      terms: { ...previous.terms, scope: 'Booking form and gallery.', exclusions: 'Hosting only.',
        expiresOn: now.slice(0, 10), oneOffPence: 49050, monthlyPence: 2000, lines: [
          { label: 'Website care', cadence: 'MONTHLY', amountPence: 2000 },
          previous.terms.lines[0], { label: 'Gallery', cadence: 'ONCE', amountPence: 4000 },
        ] } };
    quotes.splice(0, quotes.length, amended, previous);
    await client.setViewportSize({ width: 320, height: 800 });
    await click(client, 'Reload quotes');
    await client.getByRole('button', { name: /Review quote version 3.*Valid through today/ }).waitFor();
    const changes = panel(client).locator('.quote-difference');
    await changes.getByText(/One-off £40.00 more · Monthly £5.00 less/).waitFor();
    await changes.locator('summary').tap();
    await changes.locator('dl').waitFor();
    const revision = await changes.innerText();
    for (const label of ['Changes since version 1', 'Gallery', '£490.50', '£20.00', 'Hosting only.', 'Booking form and gallery.', 'Valid through (UK time)']) {
      assert.ok(revision.includes(label), 'Missing changed term ' + label);
    }
    assert.ok(!revision.includes('Booking form · £450.50'), 'Unchanged, reordered item should not appear as a change');
    await inspect(client, 'comparison-320');
    await client.setViewportSize({ width: 1440, height: 960 });
    await inspect(client, 'comparison-1440');
    await click(client, 'Request quote changes');
    const draft = panel(client).getByLabel('What should change in version 3?');
    await draft.fill('Keep this text while checking updates.');
    amended.state = 'WITHDRAWN';
    await client.getByRole('button', { name: 'Refresh updates', exact: true }).click();
    await panel(client).getByText(/The quote changed\. Copy any feedback/).waitFor();
    assert.equal(await draft.inputValue(), 'Keep this text while checking updates.');
    assert.ok(await button(client, 'Submit change request').isDisabled());
    assert.equal(await client.getByRole('button', { name: /Review quote version 3/ }).count(), 0);
    assert.equal(actions.length, 7, 'Reviewing revised terms and checking for updates are read-only');
    checks.push('withdrawn version blocked and feedback retained');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ browserName, base, checks, actions, result, errors }));
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify({ browserName, base, checks, actions, result, errors,
      axe: Boolean(process.env.CRYSTAL_AXE_MODULE), source: 'Local synthetic quote, billing, project and account fixtures only' }, null, 2));
  } catch (error) {
    console.error(errors);
    await team.screenshot({ path: path.join(output, 'failure-team.png') });
    await client.screenshot({ path: path.join(output, 'failure-client.png') });
    throw error;
  } finally { await browser.close(); }
}
if (require.main === module) standalone().catch(error => { console.error(error); process.exitCode = 1; });
