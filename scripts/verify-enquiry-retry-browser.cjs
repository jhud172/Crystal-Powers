/* Synthetic enquiry transports only: no real enquiry, file storage, provider or email mutation. */
const { chromium } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs/promises'), path = require('node:path'), assert = require('node:assert/strict');
const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:8084', output = path.resolve('.codex-runtime/qa/enquiry-retry-pc');
assert.match(base, /^http:\/\/127\.0\.0\.1:(8084|18084|18086)$/);
const report = { base, checks: [], errors: [], scope: 'Installed Edge, synthetic intake responses and real internal navigation/File objects. No provider calls.' };
const check = (name, value) => { assert.ok(value, name); report.checks.push(name); };
(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('dialog', async dialog => { report.errors.push('Unexpected navigation prompt'); await dialog.dismiss(); });
  const writes = [];
  let responseGate;
  let rejectedField;
  let acceptFixture = false;
  await page.route('**/api/**', async route => {
    const endpoint = new URL(route.request().url()).pathname;
    const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (endpoint === '/api/site/privacy/status') return reply({ ready: false });
    if (endpoint === '/api/projects' && route.request().method() === 'GET') return reply([]);
    if (['/api/contact', '/api/services'].includes(endpoint) && route.request().method() === 'POST') {
      writes.push({ endpoint, key: route.request().headers()['idempotency-key'], body: route.request().postData() });
      if (responseGate) await responseGate;
      if (rejectedField) return reply({ success: false, message: 'Synthetic field rejection.', fieldErrors: { [rejectedField]: 'Replace this value.' } }, 400);
      if (acceptFixture) return reply({ success: true, message: 'Synthetic intake accepted.' });
      return reply({ success: false, message: 'Synthetic uncertain enquiry outcome.', requestId: '25000000-0000-4000-8000-000000000001', fieldErrors: {} }, 503);
    }
    report.errors.push('Unexpected fixture endpoint: ' + route.request().method() + ' ' + endpoint);
    return reply({ message: 'Unexpected synthetic endpoint.' }, 400);
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const next = button('Continue to contact details');
  async function editProject() {
    if (await button('Edit your project').isVisible()) await button('Edit your project').click();
    else if (await button('Back to your project').isVisible()) await button('Back to your project').click();
    await page.locator('#message').waitFor();
  }
  async function fill(message = 'Synthetic retry enquiry: unchanged intent retained in this visit.') {
    await editProject();
    await page.locator('#message').fill(message);
    await next.click();
    await page.locator('#firstName').fill('Synthetic retry browser');
    await page.locator('#email').fill('synthetic-enquiry-retry@example.invalid');
    await page.locator('#preferredContactPoint').selectOption('Email');
  }
  async function submit() {
    const before = writes.length;
    if (await next.isVisible()) await next.click();
    if (await button('Review enquiry →').isVisible()) await button('Review enquiry →').click();
    await page.getByRole('button', { name: 'Send enquiry ↗', exact: true }).click();
    await page.getByText('Synthetic uncertain enquiry outcome.', { exact: true }).waitFor();
    check('Exactly one transport attempt per reviewed submit ' + writes.length, writes.length === before + 1);
    return writes.at(-1);
  }
  async function viaServices() {
    await page.getByRole('link', { name: 'Explore services ↗', exact: true }).click();
    await page.getByRole('link', { name: 'Discuss your idea ↗', exact: true }).click();
    await page.locator('#message').waitFor();
  }
  async function file(bytes) {
    await editProject();
    const summary = page.locator('.enquiry-attachments summary').filter({ hasText: 'Reference files' });
    if (!await page.locator('#referenceFiles').isVisible()) await summary.click();
    await page.locator('#referenceFiles').evaluate((input, values) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(values)], 'same-reference.png', { type: 'image/png', lastModified: 1700000000000 }));
      input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    }, Array.from(bytes));
    await page.getByRole('button', { name: 'Remove same-reference.png', exact: true }).waitFor();
  }
  try {
    await page.goto(base + '/contact?intent=app'); await fill();
    const first = await submit();
    check('Initial contact request uses the contact contract', first.endpoint === '/api/contact' && /^[a-f0-9-]{36}$/.test(first.key));
    check('Uncertain response preserves the saved reference', (await page.locator('.enquiry-request-reference').innerText()).includes('25000000-0000-4000-8000-000000000001'));
    await viaServices();
    check('New route carries services context', new URL(page.url()).searchParams.get('from') === 'services');
    await next.click();
    check('Personal fields remain visit-only across form remount', await page.locator('#firstName').inputValue() === 'Synthetic retry browser');
    const retry = await submit();
    check('Unchanged remounted enquiry retains its key', retry.key === first.key);
    check('Unchanged cross-source retry retains its original endpoint', retry.endpoint === first.endpoint);
    await editProject();
    await page.locator('#message').fill('Synthetic edited enquiry is a deliberate new submission intent.');
    const edited = await submit();
    check('Changed body gets a fresh submission key', edited.key !== retry.key);
    check('Changed intent uses the current route contract', edited.endpoint === '/api/services');
    const image = await fs.readFile(path.resolve('frontend/public/branding/favicon.png'));
    await file(image); const attached = await submit();
    check('Adding a file creates a new intent', attached.key !== edited.key);
    await viaServices();
    check('Actual File object survives internal navigation', (await page.locator('.enquiry-attachments summary').filter({ hasText: 'Reference files' }).innerText()).includes('1 selected'));
    const retained = await submit();
    check('Unchanged retained File preserves its submission key', retained.key === attached.key);
    await editProject();
    if(!await page.getByRole('button', { name: 'Remove same-reference.png', exact: true }).isVisible())await page.locator('.enquiry-attachments summary').filter({ hasText: 'Reference files' }).click();
    await page.getByRole('button', { name: 'Remove same-reference.png', exact: true }).click();
    const changed = Buffer.from(image); changed[changed.length - 1] ^= 1;
    await file(changed); const replaced = await submit();
    check('Replacing bytes with identical filename/type/size/date creates a new key', replaced.key !== retained.key);
    await page.getByRole('button', { name: 'Clear this enquiry', exact: true }).click();
    await page.getByRole('button', { name: 'Clear everything', exact: true }).click();
    check('Explicit clear removes personal fields and files', await page.locator('#firstName').count() === 0 && await page.locator('#message').inputValue() === '' && (await page.locator('.enquiry-attachments summary').filter({ hasText: 'Reference files' }).innerText()).includes('0 selected'));
    await page.locator('#intent').getByRole('button', { name: 'App', exact: true }).click(); await fill();
    const fresh = await submit();
    check('Explicit clear retires the previous retry identity', fresh.key !== first.key && fresh.key !== replaced.key);
    check('No enquiry data or retry keys are persisted in browser storage', await page.evaluate(keys => {
      const stored = JSON.stringify({ ...localStorage, ...sessionStorage });
      return !stored.includes('synthetic-enquiry-retry@example.invalid') && !stored.includes('Synthetic retry browser') && keys.every(key => !stored.includes(key));
    }, writes.map(write => write.key)));
    await page.goto(base + '/services?intent=website');
    await page.locator('#packageSelection').waitFor();
    const estimate = page.locator('.estimate-aside .estimate-totals');
    check('First price is visible without paid selections', (await button('Website From £349.99').innerText()).includes('£349.99') && await page.locator('#packageSelection').inputValue() === '');
    for (const [value, price] of [['Basic', '£349.99'], ['Starter', '£499.99'], ['Standard', '£749.99'], ['Experienced', '£999.99'], ['Multi Grade', '£1,499.99'], ['Custom Quote', 'To discuss']]) {
      await page.locator('#packageSelection').selectOption(value);
      check('Website estimate for ' + value, await estimate.locator('dd').first().innerText() === price);
    }
    await button('Continue →').click();
    check('No paid extras are selected automatically', await page.locator('.enquiry-additions input:checked').count() === 0);
    await page.getByRole('checkbox', { name: 'Additional page £59.99', exact: true }).check();
    check('Custom scope plus a priced extra is a partial total', (await estimate.innerText()).includes('Known one-off costs') && (await estimate.innerText()).includes('£59.99') && (await estimate.innerText()).includes('Plus work still to quote'));
    await page.setViewportSize({ width: 390, height: 844 });
    check('Mobile retains a single visible estimate', await page.locator('.estimate-totals:visible').count() === 1 && (await page.locator('.compact-estimate').innerText()).includes('£59.99'));
    await page.goto(base + '/services');
    await page.getByRole('link', { name: 'Ask James about a website ↗', exact: true }).click();
    await page.locator('#message').fill('Synthetic website with no package yet.');
    await page.locator('.enquiry-attachments summary').filter({ hasText: 'Anything else?' }).click();
    await page.locator('#extraInformation').fill('Optional deadline retained.');
    await next.click();
    check('A direct website brief needs only first name and email after the message', await page.locator('#preferredContactPoint').inputValue() === 'Email' && !await page.locator('#phoneNumber').count() && await page.locator('input:required').count() === 2);
    await page.locator('#firstName').fill('Synthetic');
    await page.locator('#email').fill('short-path@example.invalid');
    await page.locator('#preferredContactPoint').selectOption('WhatsApp');
    await button('Review enquiry →').click();
    await page.locator('#phoneNumber-error').waitFor();
    await page.locator('#phoneNumber').fill('07999999999');
    await page.locator('#preferredContactPoint').selectOption('Email');
    await button('Review enquiry →').click();
    const review = page.locator('.enquiry-review');
    check('Review keeps voluntary information and omits a dormant phone number', (await review.innerText()).includes('Optional deadline retained.') && !(await review.innerText()).includes('07999999999'));
    let release;
    const attempts = writes.length;
    responseGate = new Promise(resolve => { release = resolve; });
    try {
      const posted = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/services'));
      await button('Send enquiry ↗').click();
      await posted;
      check('Delayed submission disables edits and repeat sends', await button('Sending…').isDisabled() && await button('Clear this enquiry').isDisabled() && await button('App').isDisabled());
      await page.locator('.enquiry-form').evaluate(form => form.requestSubmit());
    } finally { release(); responseGate = undefined; }
    await page.getByText('Synthetic uncertain enquiry outcome.', { exact: true }).waitFor();
    check('A repeated submit during the pending request sends one payload', writes.length === attempts + 1);
    const direct = writes.at(-1).body;
    check('An undecided enquiry carries the discussion defaults, no dormant phone number or chosen extras', direct.includes('Discuss scope') && direct.includes('Discuss aftercare') && !direct.includes('07999999999') && !direct.includes('Additional page'));
    await page.goto(base + '/support');
    await page.locator('#support-pathways').waitFor();
    check('Crystal Docks support has a separate destination', await page.locator('.support-options a[href="/docks/support"]').isVisible());
    await page.locator('#support-pathways a').first().click();
    check('Support carries the selected topic to the editable request', await page.locator('#supportTopic').inputValue() === 'fault');
    await page.locator('#message').fill('Synthetic issue when selecting a date.');
    await page.locator('#websiteAddress').fill('https://example@example.invalid/');
    await next.click();
    check('Support rejects login details in a website address', (await page.locator('#websiteAddress-error').innerText()).includes('without any login details'));
    await page.locator('#websiteAddress').fill('https://example.invalid/synthetic');
    await page.locator('#supportTopic').selectOption('update');
    check('Topic changes keep message and website details', (await page.locator('#message').inputValue()).startsWith('Synthetic issue') && await page.locator('#websiteAddress').inputValue() === 'https://example.invalid/synthetic');
    await next.click();
    await page.locator('#firstName').fill('Synthetic');
    await page.locator('#email').fill('support@example.invalid');
    await button('Review enquiry →').click();
    check('Review exposes the updated support topic', (await review.innerText()).includes('Content or design update'));
    const support = await submit();
    check('Support sends only the current topic and no website plan', support.endpoint === '/api/contact' && support.body.includes('Support topic: Content or design update') && !support.body.includes('Discuss scope'));
    await page.locator('.studio-header').getByRole('link', { name: 'Crystal Powers home', exact: true }).click();
    await page.locator('main h1').waitFor();
    await page.locator('.studio-header').getByRole('link', { name: 'Return to draft', exact: true }).click();
    await page.locator('#supportTopic').waitFor();
    check('A plain Contact return keeps the chosen topic in memory', await page.locator('#supportTopic').inputValue() === 'update' && !new URL(page.url()).searchParams.has('topic'));
    const supportRetry = await submit();
    check('Support retry after Home keeps the original topic and key', supportRetry.key === support.key && supportRetry.body.includes('Support topic: Content or design update'));
    await page.locator('#supportTopic').selectOption('');
    await page.locator('#message').waitFor();
    const generalSupport = await submit();
    check('Explicit topic removal creates a new intent and removes the prefix', generalSupport.key !== supportRetry.key && !generalSupport.body.includes('Support topic:'));
    await page.locator('#supportTopic').selectOption('fault');
    await page.locator('#message').waitFor();
    await button('Clear this enquiry').click();
    await button('Clear everything').click();
    await page.waitForURL(url => !url.searchParams.has('topic'));
    check('Clear removes the selected topic and message', await page.locator('#supportTopic').inputValue() === '' && await page.locator('#message').inputValue() === '');
    await page.locator('#supportTopic').selectOption('fault');
    await page.locator('#websiteAddress').fill('https://example.invalid/fixture');
    await fill('Synthetic support intake success.');
    await button('Review enquiry →').click();
    acceptFixture = true;
    await button('Send enquiry ↗').click();
    await button('Start another enquiry ↗').click();
    acceptFixture = false;
    await page.waitForURL(url => !url.searchParams.has('topic'));
    check('A successful support request clears the topic and form together', await page.locator('#supportTopic').inputValue() === '' && await page.locator('#websiteAddress').inputValue() === '' && await page.locator('#message').inputValue() === '');
    for (const docks of [false, true]) {
      const journey = docks ? 'Docks' : 'Website';
      await page.goto(base + (docks ? '/docks/support' : '/contact?intent=website'));
      await page.locator('#message').fill('Synthetic ' + journey + ' attachment rejection.');
      await page.locator('.enquiry-attachments summary').filter({ hasText: docks ? 'Attachments' : 'Reference files' }).click();
      await page.locator('#referenceFiles').setInputFiles({ name: 'reject.png', mimeType: 'image/png', buffer: image });
      if (!docks) await next.click();
      await page.locator('#firstName').fill('Synthetic');
      await page.locator('#email').fill('fixture-reject@example.invalid');
      const reviewButton = button(docks ? 'Review request →' : 'Review enquiry →');
      const sendButton = button(docks ? 'Send request' : 'Send enquiry ↗');
      rejectedField = 'referenceFiles';
      await reviewButton.click();
      await sendButton.click();
      await page.locator('#referenceFiles:focus').waitFor();
      check(journey + ' attachment rejection returns to the visible input and error', await page.locator('#referenceFiles-error').isVisible() && !await review.isVisible());
      check(journey + ' rejected file and message remain editable', await button('Remove reject.png').isVisible() && (await page.locator('#message').inputValue()).includes('attachment rejection'));
      await button('Remove reject.png').click();
      check(journey + ' removal retires the rejection', !await page.locator('#referenceFiles-error').count() && await page.locator('#referenceFiles').getAttribute('aria-invalid') === 'false');
      if (!docks) await next.click();
      check(journey + ' restored contact details survive rejection', await page.locator('#email').inputValue() === 'fixture-reject@example.invalid');
      rejectedField = 'email';
      await reviewButton.click();
      await sendButton.click();
      await page.locator('#email:focus').waitFor();
      check(journey + ' reply rejection exposes the correct step', await page.locator('#email-error').isVisible() && await page.locator('#message').isVisible() === docks);
      await page.locator('#email').fill('fixture-corrected@example.invalid');
      await reviewButton.click();
      check(journey + ' corrected review keeps the message and drops the removed file', (await review.innerText()).includes('attachment rejection') && (await review.innerText()).includes('fixture-corrected@example.invalid') && !(await review.innerText()).includes('reject.png'));
    }
    check('No unexpected API or uncaught browser errors', report.errors.length === 0);
  } catch (error) { report.failure = error.stack; throw error; }
  finally { await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2)); await browser.close(); }
  console.log('ENQUIRY_RETRY_BROWSER_PASS: ' + report.checks.length + ' checks');
})().catch(error => { console.error(error); process.exitCode = 1; });
