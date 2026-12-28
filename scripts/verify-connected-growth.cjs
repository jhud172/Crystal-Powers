/* Only the disposable loopback package with a fresh database, outbound delivery off and synthetic credentials.
   The launcher supplies the one-use owner setup token in memory. Never log account or invitation material. */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE);
const { runDeliveryJourney } = require("./verify-project-delivery-browser.cjs");
const { runQuoteJourney } = require("./verify-project-quotes-browser.cjs");
const { runSalesJourney, runSalesReport } = require("./verify-sales-browser.cjs");

const base = "http://127.0.0.1:18084";
const work = process.env.GROWTH_WORK;
const candidate = process.argv[2];
assert.match(candidate, /^growth[a-z0-9_-]+$/i);
const info = JSON.parse(fs.readFileSync(path.join(work, "studio-running.json"), "utf8"));
assert.equal(info.port, 18084);
assert.equal(info.jar, candidate + ".jar");
assert.ok(process.env.GROWTH_FIXTURE_TOKEN?.length >= 32);
const output = path.join(work, candidate + "-journey");
fs.mkdirSync(output, { recursive: true });
const email = "booking-customer@example.invalid";
const owner = "studio-owner@example.invalid";
const password = () => crypto.randomBytes(24).toString("hex") + "Za!8";
const errors = [];
const stages = [];
function mark(stage) { console.log("PASS", stage); stages.push(stage); }
function totp(secret) {
  let bits = '';
  for (const letter of secret.replace(/=/g, '').toUpperCase()) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter).toString(2).padStart(5, '0');
  const bytes = Buffer.from(bits.match(/.{8}/g).map(value => parseInt(value, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = crypto.createHmac('sha1', bytes).update(counter).digest();
  return String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}

async function api(page, url, data) {
  const req = page.context().request;
  const csrf = data && await (await req.get(base + "/api/admin/auth/csrf")).json();
  const response = data ? await req.post(base + url, { data, headers: { [csrf.headerName]: csrf.token }, maxRedirects: 0 })
    : await req.get(base + url, { maxRedirects: 0 });
  assert.ok(response.ok(), url.replace(/[a-f0-9-]{36}/g, "id") + " returned " + response.status());
  return response.json();
}

async function submit(page) {
  const button = name => page.getByRole("button", { name });
  const link = name => page.getByRole("link", { name });
  await page.goto(base + "/examples/booking?intent=website");
  for (const name of ["Friday at 4pm", "Request this time", "View as studio", "Confirm booking", "View as customer"]) await button(name).click();
  await page.getByRole("heading", { name: "Your session is confirmed" }).waitFor();
  await page.getByLabel("Alternative times").uncheck();
  await button("Build something like this").click();
  const msg = page.locator("#message");
  const chosen = await msg.inputValue();
  assert.ok(chosen.includes("staff approval") && !chosen.includes("alternative times"));
  await link(/Explore services/).click();
  await page.locator("#packageSelection").selectOption("Basic");
  await button(/^Continue/).click();
  await button(/^Continue/).click();
  await page.locator("#maintenanceSelection").selectOption("Basic Maintenance");
  await button(/^Continue/).click();
  await link(/Save or resume plan/).click();
  const pending = page.waitForEvent("download");
  await button("Download current plan").click();
  const plan = fs.readFileSync(await (await pending).path());
  assert.doesNotMatch(plan.toString(), /approval|example.invalid|booking example/);
  await page.locator(".plan-file-actions input").setInputFiles({name:"plan.txt", mimeType:"text/plain", buffer:plan});
  await button("Use saved plan").click();
  await link(/Add your details/).click();
  assert.equal(await msg.inputValue(), chosen);
  await msg.fill(chosen + " Please include a mobile review.");
  await button(/Continue to contact details/).click();
  await page.fill("#firstName", "Sample");
  await page.fill("#email", email);
  await page.selectOption("#preferredContactPoint", "Email");
  await button("Review enquiry").click();
  const send = async () => {
    const response = page.waitForResponse(r => r.url() === base + "/api/services" && r.request().method() === "POST");
    await button("Send enquiry").click();
    const result = await (await response).json();
    assert.ok(result.requestId && !result.success, "Local persistence without mail delivery");
    await page.getByText("Your request is saved.", { exact: true }).waitFor();
    return result.requestId;
  };
  assert.equal(await send(), await send(), "Idempotent retry");
  mark("Booking choices, plan export and import, editable enquiry and identical retry");
}

async function inspect(page, stage) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), stage + " overflow");
  if (!/^[a-z0-9-]+$/i.test(stage)) return;
  await page.screenshot({path:path.join(output, stage + ".png")});
}

async function main() {
  const browser = await chromium.launch({ executablePath:process.env.CRYSTAL_BROWSER_EXECUTABLE });
  try {
    async function open(mobile = false, context) {
      const page = await (context || await browser.newContext({
        viewport: mobile ? {width:390,height:844} : {width:1440,height:980},
        reducedMotion:"reduce", hasTouch:mobile, serviceWorkers:"block"
      })).newPage();
      page.setDefaultTimeout(12000);
      page.on("pageerror", error => errors.push(error.name));
      await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
      return page;
    }
    const visitor = await open(true), team = await open(), client = await open(true);
    const auth = "/api/admin/auth/";
    const status = await api(team, auth + "session");
    assert.ok(status.setupAvailable && !status.authenticated, "Expected a fresh isolated test database");
    await submit(visitor);
    await api(team, auth + "setup", { email:owner, password:password(), token:process.env.GROWTH_FIXTURE_TOKEN });
    const enrolment = await api(team, auth + "enrolment");
    await api(team, auth + "verify", { code:totp(enrolment.secret) });
    await team.goto(base + "/team");
    await team.getByRole("button", {name:"Client requests",exact:true}).click();
    const request = team.locator(".support-request-list button").filter({hasText:"Sample"});
    await request.first().waitFor();
    assert.equal(await request.count(), 1);
    await request.first().click();
    await team.locator(".support-brief").getByText(/mobile review/).waitFor();
    assert.match(await team.locator(".support-brief").innerText(), /staff approval/);
    const requests = "/api/team/support/requests/";
    const match = (await api(team, requests + "page")).items.filter(row => row.clientEmail === email);
    assert.equal(match.length, 1);
    const id = match[0].id;
    const access = await api(team, requests + id + "/client-access", {expectedLinked:false});
    assert.ok(access.invitationToken && access.email === email);
    const pass = password();
    await api(client, "/api/client/auth/activate", {token:access.invitationToken, password:pass});
    await api(client, "/api/client/auth/login", {email,password:pass});
    await client.goto(base + "/client");
    await client.locator(".support-request-list button").first().click();
    await client.locator(".support-request-detail").waitFor();
    mark("Verified owner, single original brief, isolated client activation and project");
    try {
      await runQuoteJourney(team, client, inspect);
    } catch (failure) {
      console.log("Visible quote controls", await team.locator("details.project-quotes").evaluateAll(nodes => nodes.map(node => ({
        open:node.open, fields:[...node.querySelectorAll("textarea")].map(el => [el.disabled,el.value.length]),
        buttons:[...node.querySelectorAll("button")].map(el=>el.innerText).slice(0,8)
      }))));
      throw failure;
    }
    const bills = await api(team, requests + id + "/billing/page");
    assert.equal(bills.total, 1);
    assert.equal(bills.unissued, 1);
    assert.equal(bills.items[0].amountPence, 45050);
    mark("Quote reviewed, revised, accepted and one unissued invoice");
    assert.equal(await team.locator(".support-request-detail .sales-toggle").count(), 1, "Only one review after repeated updates");
    assert.equal(await client.locator("details.project-quotes").count(), 1);
    await runSalesJourney(team);
    const dashboard = await open(false, team.context());
    await dashboard.goto(base + "/admin");
    const rows = await runSalesReport(dashboard);
    const row = rows.find(item => item.won === 1);
    assert.equal(row.quotedPence, 45050);
    assert.equal(row.monthlyPence, 2500);
    await inspect(dashboard, "sales");
    mark("Qualified, overdue and won with no payment attributed to a draft");
    await runDeliveryJourney(team, client, inspect);
    mark("Versioned delivery, feedback, change decisions, handover and aftercare");
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output,"result.json"), JSON.stringify({ candidate, stages, errors }, null, 2));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.message.slice(0, 350), error.stack.split("\n").filter(line => /at .*\.cjs:/.test(line)).slice(0, 3)); process.exitCode=1; });
