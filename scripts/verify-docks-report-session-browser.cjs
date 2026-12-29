/* Run against a local website using synthetic sign-in, report, billing and support responses. */
const assert = require('node:assert/strict');
const { chromium, expect } = require(process.env.CRYSTAL_PLAYWRIGHT_TEST_MODULE || 'playwright/test');

const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:5198';
assert.match(base, /^http:\/\/127\.0\.0\.1:(5198|5199|8084|18084)$/);

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  try {
    for (const mode of ['rejected', 'timer', 'google', 'livePricing']) {
      const context = await browser.newContext({viewport: {width:390,height:844}, reducedMotion:'reduce'});
      try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        if (mode === 'timer') await page.clock.install();
        let signedIn = 0;
        let workspaceConnected=false;
        let rejectLog = false;
        let deferReport;
        let lateReportFinished = false;
        let deviceRemovals = 0;
        let reports = 0;
        let lastBearer;
        let expiresAt;
        let billingChecks = 0;
        let paymentConfirmed = false;
        let priceMissing = false;
        const activeToken = () => (signedIn === 1 ? 'a' : 'b').repeat(43);
        const stripeCheckout = 'https://checkout.stripe.com/test-docks-checkout';
        const stripePortal = 'https://billing.stripe.com/test-docks-portal';
        await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
        await context.route(/https:\/\/(checkout|billing)\.stripe\.com\/test-docks-/, route =>
          route.fulfill({contentType:'text/html',body:'<h1>Stripe test fixture</h1>'}));
        await page.route('**/api/**', async route => {
          const path = new URL(route.request().url()).pathname;
          const json = (value, status = 200) => route.fulfill({json:value,status});
          if (path === '/api/admin/auth/csrf') return json({ token: 'fixture', headerName: 'X-CSRF-TOKEN' });
          if (path === '/api/docks/auth/email' || path === '/api/docks/auth/google') return json({enabled:true});
          if (path.endsWith('/auth/email/request')) return json({},202);
          if (path.endsWith('/auth/browser/exchange') || path.endsWith('/auth/google/exchange')) {
            if (path.endsWith('/auth/browser/exchange')) {
              const body = route.request().postDataJSON();
              if (body?.code !== '012345678' || body?.email !== 'customer@example.invalid') return json({message:'The code is invalid or expired.'},401);
            }
            signedIn++;
            const now = mode === 'timer' ? await page.evaluate(() => Date.now()) : Date.now();
            expiresAt = new Date(now + (mode === 'timer' ? 60_000 : 3_600_000)).toISOString();
            return json({accessToken:activeToken(),expiresAt,accountId:'00000000-0000-0000-0000-000000000001'});
          }
          if (path === '/api/site/privacy/status') return json({ready:true});
          if (path === '/api/team/auth/session' || path === '/api/client/auth/session') return json({authenticated:false});
          if (path === '/api/client/auth/product-link' && mode === 'livePricing') {
            assert.equal(route.request().headers().authorization, 'Bearer ' + activeToken());
            if (route.request().method() === 'POST') {
              assert.equal(route.request().postDataJSON().email, 'client@example.invalid');
              workspaceConnected = true;
            }
            return json({connected:workspaceConnected});
          }
          if (!path.startsWith('/api/docks/')) return json({}, 404);
          lastBearer = route.request().headers().authorization;
          if (path.endsWith('/billing/plans') && mode === 'timer') {
            billingChecks++;
            return json({plans:['SINGLE_MONTHLY'],testMode:true,
              canManage:paymentConfirmed,
              subscription:paymentConfirmed ? {plan:'SINGLE_MONTHLY',state:'active',paidUntilEpoch:null} : null});
          }
          if (path.endsWith('/billing/plans') && mode === 'livePricing') {
            const pricePence = {SINGLE_MONTHLY:1299, SINGLE_ANNUAL:9999, HOUSEHOLD_MONTHLY:2499, HOUSEHOLD_ANNUAL:17999};
            const plans = Object.keys(pricePence);
            if (priceMissing) delete pricePence.HOUSEHOLD_ANNUAL;
            return json({plans,testMode:false,pricePence});
          }
          if (path.endsWith('/billing/checkout')) {
            if (mode === 'livePricing') assert.deepEqual(route.request().postDataJSON(), {plan:'HOUSEHOLD_ANNUAL'});
            return json({url:stripeCheckout,testMode:mode !== 'livePricing'});
          }
          if (path.endsWith('/billing/portal')) return json({url:stripePortal,testMode:true});
          if (path === '/api/docks/devices') return json([
            ...deviceRemovals ? [] : [{id:'one',installationId:'12345678-0000-0000-0000-000000000000',label:'Windows PC',enrolledAt:'2026-11-23T12:00:00Z'}],
            {id:'two',installationId:'9abcdef0-0000-0000-0000-000000000000',label:'Windows PC',enrolledAt:'2026-11-24T12:00:00Z'}
          ]);
          if (path === '/api/docks/devices/one' && route.request().method() === 'DELETE') {
            deviceRemovals++;
            return route.fulfill({status:204});
          }
          if (path === '/api/docks/reports') {
            reports++;
            const label = signedIn === 1 ? 'Old private device' : 'New private device';
            if (mode === 'rejected' && reports === 2) await new Promise(resolve => { deferReport = resolve; });
            try {
              return await json({enabled:true,reports:[{deviceId:'one',deviceLabel:label,
                checkedAt:'2026-11-25T15:00:00Z',cpuPercent:14,memoryPercent:null}]});
            } catch { return; }
            finally { if (label === 'Old private device' && reports >= 2) lateReportFinished = true; }
          }
          if (path.endsWith('/diagnostic-log') && rejectLog) return json({},401);
          if (path.endsWith('/diagnostic-log') || path.endsWith('/support-access'))
            return json({grant:deviceRemovals ? null : {reference:'private-support-reference',expiresAt},activity:[]});
          if (path.endsWith('/auth/google/desktop-code')) return json({code:'g'.repeat(43)});
          if (path.endsWith('/auth/sign-out')) return route.fulfill({status:204});
          return json({});
        });
        const query = {livePricing:'',google:'?google=ready',timer:'?checkout=returned',rejected:'?checkout=cancelled'}[mode];
        await page.goto(base + '/docks/reports' + query);
        if (mode === 'timer' || mode === 'rejected') {
          await expect(page.getByRole('status').filter({hasText:mode === 'timer' ? 'returned from Stripe' : 'left Stripe checkout'})).toBeVisible();
          await expect.poll(() => new URL(page.url()).searchParams.has('checkout')).toBe(false);
          assert.equal(billingChecks, 0);
        }
        const products = page.getByRole('navigation', {name:'Your dashboard'});
        const workspace = page.getByRole('navigation', {name:'Crystal Docks dashboard'});
        const openView = name => workspace.getByRole('link',{name,exact:true}).click();
        if (mode !== 'google') await expect(products).toHaveCount(0);
        const email = page.getByRole('textbox',{name:'Email address'});
        const send = page.getByRole('button',{name:'Send sign-in code',exact:true});
        const code = page.getByLabel('Nine-digit sign-in code',{exact:true});
        const signIn = page.getByRole('button',{name:'Sign in',exact:true});
        const signInEmail = async invalidFirst => {
          await email.fill('customer@example.invalid');
          await send.click();
          if (invalidFirst) {
            await code.fill('987654321');
            await signIn.click();
            await expect(page.getByRole('alert')).toHaveText('That code is invalid or has expired. Check the latest email or request a new code.');
            await expect(code).toBeVisible();
            await expect(code).toBeFocused();
            await expect(code).toHaveAttribute('aria-invalid','true');
          }
          if (invalidFirst) {
            await code.evaluate(input => {
              const clipboardData = new DataTransfer();
              clipboardData.setData('text/plain', ' 012-345-678\n');
              input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
            });
          } else {
            await code.fill('012345678');
          }
          await expect(code).toHaveValue('012-345-678');
          await signIn.click();
        };
        if (mode !== 'google') await signInEmail(mode === 'rejected');
        if (mode === 'livePricing') {
          await products.getByRole('link', { name:'CrystalHub', exact:true }).click();
          await expect(page.getByText('Under construction.', { exact:true })).toBeVisible();
          await expect(products.getByRole('link', { name:'CrystalHub', exact:true })).toHaveAttribute('aria-current', 'page');
          if (process.env.CRYSTAL_DASHBOARD_SCREENSHOT) await page.screenshot({path:process.env.CRYSTAL_DASHBOARD_SCREENSHOT});
          await products.getByRole('link', { name:'Account', exact:true }).click();
          await page.getByRole('combobox',{name:/Start page/}).selectOption('docks');
          await expect(page.getByText('Start page saved on this browser.')).toBeVisible();
          await page.getByLabel('Client email address').fill('client@example.invalid');
          await page.getByLabel('Client password', {exact:true}).fill('Synthetic-client-password');
          await page.getByRole('button', {name:'Connect workspace'}).click();
          await expect(page.getByRole('button', {name:'Open client workspace'})).toBeVisible();
          await products.getByRole('link', { name:'Crystal Docks', exact:true }).click();
          await expect(page.getByRole('heading',{name:'Your devices'})).toBeVisible();
          await openView('Billing');
          assert.equal(signedIn, 1);
          await expect(workspace).toHaveCount(0);
          const help = page.getByRole('link', { name: 'Get Crystal Docks support (opens in a new tab)' });
          await expect(help).toHaveAttribute('target', '_blank');
          await expect(help).toHaveAttribute('rel', /noopener/);
          const plan = page.getByLabel('Choose a Premium plan');
          await expect(plan.getByRole('option')).toHaveText([
            'One device, monthly · £12.99', 'One device, annual · £99.99',
            'Household, monthly · £24.99', 'Household, annual · £179.99',
          ]);
          await expect(page.getByText(/Stripe confirms the total, any applicable tax and renewal terms/)).toBeVisible();
          await plan.selectOption('HOUSEHOLD_ANNUAL');
          await expect(page.getByText('£179.99 per year',{exact:true})).toBeVisible();
          await expect(page.getByText('Twelve monthly payments would total £299.88.')).toBeVisible();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
          priceMissing = true;
          await page.getByRole('button',{name:'Check subscription status'}).click();
          await expect(page.getByRole('alert')).toHaveText(/renewal price isn’t available/);
          await expect(page.getByRole('button',{name:'Prepare checkout',exact:true})).toBeDisabled();
          priceMissing = false;
          await page.getByRole('button',{name:'Check subscription status'}).click();
          await page.getByRole('button',{name:'Prepare checkout',exact:true}).click();
          await expect(page.getByRole('link',{name:/Open Stripe checkout/})).toHaveAttribute('href',stripeCheckout);
          assert.deepEqual(errors,[]);
          console.log('livePricing: verified all four GBP prices and selected checkout payload in Chrome');
          continue;
        }
        await openView('Reports');
        await expect(page.getByRole('heading',{name:'Old private device'})).toBeVisible();
        await openView('Support');
        await expect(page.getByLabel('Diagnostic log reference')).toHaveValue('private-support-reference');
        await openView('Devices');
        await page.getByText('Connect the Windows app',{exact:true}).click();
        await page.getByRole('button',{name:'Get a Windows sign-in code'}).click();
        await expect(page.getByLabel('Windows sign-in code')).toHaveValue('g'.repeat(43));
        assert.equal(lastBearer, 'Bearer ' + 'a'.repeat(43));
        if (mode === 'rejected') {
          await openView('Reports');
          await page.getByRole('button',{name:'Refresh reports'}).click();
          await expect.poll(() => Boolean(deferReport)).toBe(true);
          await openView('Support');
          await expect(page.getByLabel('Diagnostic log reference')).toHaveValue('private-support-reference');
          rejectLog = true;
          await page.getByRole('button',{name:'Refresh diagnostic log activity'}).click();
          await expect(email).toBeEnabled();
          rejectLog = false;
        } else if (mode === 'timer') {
          await openView('Billing');
          const billing = page.getByRole('region',{name:'Premium test checkout'});
          await expect(billing.getByRole('option')).toHaveText(['One device, monthly']);
          const openStripe = async (name, url) => {
            const link = billing.getByRole('link',{name});
            await expect(link.locator('span[aria-hidden="true"]')).toHaveText('↗');
            await expect(link).toHaveAccessibleName(name);
            const newTab = context.waitForEvent('page');
            await link.click();
            const stripe = await newTab;
            await expect(stripe).toHaveURL(url);
            assert.equal(await stripe.evaluate(() => window.opener), null);
            await expect(billing.getByRole('link',{name})).toBeVisible();
            assert.equal(signedIn, 1);
            await stripe.close();
          };
          await billing.getByRole('button',{name:'Prepare test checkout'}).click();
          await openStripe('Open Stripe test checkout (opens in a new tab)', stripeCheckout);
          paymentConfirmed = true;
          await billing.getByRole('button',{name:'Check subscription status'}).click();
          await expect(billing.getByText(/active/)).toBeVisible();
          await expect(billing.getByRole('button',{name:'Prepare test checkout'})).toHaveCount(0);
          await billing.getByRole('button',{name:'Manage test subscription'}).click();
          await openStripe('Open Stripe test portal (opens in a new tab)', stripePortal);
          await page.clock.fastForward(61_000);
        } else {
          await expect.poll(() => new URL(page.url()).searchParams.has('google')).toBe(false);
          await expect(page.getByRole('heading',{name:'Your devices'})).toBeVisible();
          const remove = page.getByRole('button',{name:'Remove Windows PC · 12345678'});
          const otherDevice = page.getByRole('button',{name:'Remove Windows PC · 9ABCDEF0'});
          await expect(otherDevice).toBeVisible();
          await remove.click();
          const confirmation = page.getByRole('dialog',{name:'Remove Windows PC?'});
          await expect(confirmation).toContainText(/deletes its uploaded summary and log\. Saved checks stay/);
          await confirmation.getByRole('button',{name:'Cancel'}).click();
          await expect(remove).toBeFocused();
          assert.equal(deviceRemovals, 0);
          await remove.click();
          await confirmation.getByRole('button',{name:'Remove device'}).click();
          await expect(page.getByRole('status').filter({hasText:'Device removed'})).toBeVisible();
          assert.equal(deviceRemovals, 1);
          await expect(remove).toHaveCount(0);
          await expect(otherDevice).toBeVisible();
          await expect(page.getByRole('heading',{name:'Your devices'})).toBeFocused();
          await openView('Reports');
          await expect(page.getByText(/No summaries shared yet/)).toBeVisible();
          await expect(page.getByRole('heading',{name:'Old private device'})).toHaveCount(0);
          await openView('Support');
          await expect(page.getByText(/No diagnostic log is currently shared/)).toBeVisible();
          await expect(page.getByLabel('Diagnostic log reference')).toHaveCount(0);
          await page.getByRole('button',{name:'Sign out'}).click();
        }
        await expect(email).toBeVisible();
        if (mode !== 'google') {
          await expect(page.getByRole('alert')).toHaveText(/Your Crystal Powers session ended/);
          await expect(page.getByRole('heading',{name:'Sign in to Crystal Powers',exact:true})).toBeFocused();
        }
        await expect(page.getByRole('heading',{name:'Old private device'})).toHaveCount(0);
        await expect(page.getByLabel('Diagnostic log reference')).toHaveCount(0);
        await expect(page.getByLabel('Windows sign-in code')).toHaveCount(0);
        await signInEmail(false);
        if (mode === 'timer') await products.getByRole('link', { name: 'Crystal Docks', exact: true }).click();
        await openView('Reports');
        await expect(page.getByRole('heading',{name:'New private device'})).toBeVisible();
        if (deferReport) {
          deferReport();
          await expect.poll(() => lateReportFinished).toBe(true);
        }
        await expect(page.getByRole('heading',{name:'Old private device'})).toHaveCount(0);
        assert.equal(lastBearer, 'Bearer ' + 'b'.repeat(43));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),true);
        assert.deepEqual(errors,[]);
        console.log(mode + ': verified sign-in, session clearing and fresh account in Chrome');
      } finally { await context.close(); }
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
