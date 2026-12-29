/* Local synthetic journeys. Import runDeliveryJourney for the packaged two-session lab. */
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const panel = page => page.locator(".project-delivery");
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const form = page => panel(page).locator(".delivery-form");
const click = async (page, name) => button(panel(page), name).click();
async function save(page) {
  await form(page).locator('button[type="submit"]').click();
  await panel(page).getByText("Saved in the shared delivery record.", { exact: true }).waitFor();
}
async function open(page) {
  const summary = panel(page).locator(":scope > summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await panel(page).getByRole("heading", { name: "Deliverables", exact: true }).waitFor();
}
async function refresh(page) {
  const response = page.waitForResponse(r => r.url().endsWith("/delivery") && r.request().method() === "GET");
  await click(page, "Refresh delivery");
  assert.equal((await response).status(), 200);
  await panel(page).locator('[aria-busy="false"]').waitFor();
}
async function runDeliveryJourney(team, client, inspect = async () => {}) {
  await open(team);
  await click(team, "Share a deliverable");
  await form(team).getByLabel("Deliverable name").fill("Booking form");
  await form(team).getByRole("textbox", { name: /What should the client/ }).fill("Confirm the date selector and contact fields.");
  await form(team).getByLabel("HTTPS preview link", { exact: false }).fill("https://preview.example.invalid/booking");
  await save(team);
  await button(client, "Refresh updates").click();
  const review = client.getByRole("button", { name: /Booking form.*Review version 1/ });
  await review.waitFor();
  await inspect(client, "review");
  const clientUrl = client.url();
  await review.tap();
  await panel(client).locator('[data-review="review-1"]:focus').waitFor();
  assert.equal(client.url(), clientUrl);
  await panel(client).locator(":scope > summary").click();
  await open(client);
  assert.equal(await panel(client).getByRole("link").getAttribute("href"), "https://preview.example.invalid/booking");
  await click(client, "Leave feedback");
  await form(client).locator("textarea").fill("Show an example date.");
  await save(client);
  await click(client, "Request a change");
  await form(client).locator("textarea").fill("Add a calendar view.");
  await save(client);
  await refresh(team);
  await panel(team).getByText("Show an example date.").waitFor();
  await click(team, "Propose a change");
  await form(team).locator("textarea").fill("Add a month view with availability.");
  await form(team).getByLabel("Price change (£)").fill("125.50");
  await form(team).locator('button[type="submit"]').click();
  assert.ok(await form(team).getByLabel("Change in calendar days").evaluate(node => !node.validity.valid));
  await form(team).getByLabel("Change in calendar days").fill("3");
  await save(team);
  await refresh(client);
  await panel(client).getByText("£125.50 extra · 3 calendar days later", { exact: true }).waitFor();
  await client.getByRole("button", { name: /Review change.*Booking form/ }).press("Enter");
  await panel(client).locator('[data-review="change-4"]:focus').waitFor();
  await click(client, "Accept change");
  await inspect(client, "change");
  await save(client);
  await panel(client).getByText(/Approval covers only the work shown in version 1/).waitFor();
  assert.equal(await panel(client).getByText("Ready for client review").count(), 0);
  await refresh(team);
  await panel(team).getByText(/Change accepted/).waitFor();
  await click(team, "Share next version");
  await form(team).locator("textarea").fill("Example date and calendar view added.");
  await save(team);
  // Client still has the previous version open. The obsolete decision must fail closed.
  await click(client, "Approve version");
  const staleDecision = client.waitForResponse(response => response.url().endsWith("/delivery") && response.request().method() === "POST");
  await form(client).locator('button[type="submit"]').click();
  assert.equal((await staleDecision).status(), 409, "Stale approval must return a conflict");
  await form(client).getByRole("alert").filter({ hasText: /record changed/ }).waitFor();
  await click(client, "Discard and refresh");
  await panel(client).getByText("Version 2", { exact: true }).waitFor();
  await panel(client).getByText(/Earlier versions/).click();
  await panel(client).getByText("Show an example date.").waitFor();
  assert.equal(await button(panel(client), "Approve version").count(), 1);
  await click(client, "Approve version");
  await form(client).getByText("Booking form · Version 2", { exact: true }).waitFor();
  await save(client);
  await refresh(team);
  await panel(team).getByText(/Approved ·/).waitFor();
  await click(team, "Add handover item");
  await form(team).getByLabel("Handover item").fill("Booking administration guide");
  await save(team);
  await click(team, "Mark as delivered");
  await save(team);
  await refresh(client);
  await client.getByRole("button", { name: /Review handover.*Booking administration/ }).press("Enter");
  await panel(client).locator('[data-review="step-8"]:focus').waitFor();
  await click(client, "Confirm receipt");
  await save(client);
  await client.getByRole("button", { name: /Explore aftercare/ }).waitFor();
  await click(client, "Request aftercare");
  await form(client).locator("textarea").fill("Can we discuss support for launch week?");
  await save(client);
  await refresh(team);
  await panel(team).getByText("1 of 1 received by the client").waitFor();
  await click(team, "Reply about aftercare");
  await form(team).locator("textarea").fill("Which dates do you need?");
  await save(team);
  await refresh(client);
  await panel(client).getByText("Which dates do you need?").waitFor();
  await client.getByRole("button", { name: /Read aftercare reply/ }).press("Enter");
  await panel(client).locator('[data-review="aftercare"]:focus').waitFor();
  await inspect(client, "client");
  await inspect(team, "team");
}
module.exports = { runDeliveryJourney };

async function synthetic() {
  const base = process.env.CRYSTAL_QA_URL || "http://127.0.0.1:18084";
  assert.match(base, /^http:\/\/127\.0\.0\.1:(5187|18084)$/);
  const moduleName = process.env.CRYSTAL_PLAYWRIGHT_MODULE || "playwright";
  const engine = process.env.CRYSTAL_BROWSER_ENGINE || "chromium";
  assert.ok(["chromium", "firefox", "webkit"].includes(engine));
  const output = path.resolve(".codex-runtime/qa/project-delivery", engine);
  await fs.mkdir(output, { recursive: true });
  const browser = await require(moduleName)[engine].launch({ headless: true, executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  const errors = [], writes = [], entries = [], checks = [];
  const staff = "23000000-0000-4000-8000-000000000001";
  const clientId = "23000000-0000-4000-8000-000000000002";
  const workspaceId = "23000000-0000-4000-8000-000000000003";
  const id = "23000000-0000-4000-8000-000000000004";
  const permissions = ["READ_SUPPORT", "READ_CHANNELS", "MANAGE_BILLING", "UPDATE_TRACKING", "REPLY_SUPPORT"];
  const stamp = "2026-10-19T10:00:00Z";
  const project = { id, subject: "Synthetic booking site", state: "IN_PROGRESS", progress: 50, nextStep: "Review the booking form", updatedAt: stamp };
  const request = { ...project, clientName: "Synthetic studio client", clientEmail: "client@example.invalid", intent: "website", assignedMemberId: null, notificationState: "FAILED", version: 0, createdAt: stamp };
  let reads = 0, deny = false, outage = false;
  async function surface(team) {
    const page = await browser.newPage({ viewport: { width: team ? 1440 : 390, height: 960 }, reducedMotion: "reduce", hasTouch: !team });
    const actorScope = team ? "TEAM:" + staff : "CLIENT:" + clientId;
    page.setDefaultTimeout(8000);
    if (base.endsWith(":5187")) await page.routeWebSocket("ws://127.0.0.1:5187/**", () => {});
    page.on("pageerror", err => errors.push(err.message));
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url()), endpoint = url.pathname;
      const reply = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
      if (url.origin !== base) return route.abort();
      if (!endpoint.startsWith("/api/")) return route.continue();
      if (endpoint === "/api/admin/auth/csrf") return reply({ token: "synthetic", headerName: "X-CSRF-TOKEN" });
      if (endpoint === "/api/team/auth/session") return reply({ authenticated: true, member: { displayName: "Synthetic team", role: "ADMIN" }, permissions });
      if (endpoint === "/api/team/workspace") return reply({ displayName: "Synthetic team", memberId: staff, ownerId: null, permissions, channels: [], settings: { branding: { name: "Synthetic studio", tagline: "", version: 0 }, preferences: { compact: false, unreadBadges: false, mentionAlerts: false, version: 0 }, displayName: "Synthetic team", editableName: true, channelPreferences: [] } });
      if (endpoint === "/api/team/unread" || endpoint.endsWith("/assignees")) return reply([]);
      if (endpoint.endsWith("/support/requests/page")) return reply({ items: [request], nextCursor: null });
      if (endpoint === "/api/client/auth/session") return reply({ authenticated: true, client: { id: clientId, workspaceId, displayName: "Synthetic client" } });
      if (endpoint === "/api/client/projects/page") return reply({ clientId, workspaceId, projects: [project], nextCursor: null, total: 1 });
      if (endpoint === "/api/client/auth/preferences") return reply({ clientId, workspaceId, contactPreference: "PORTAL_ONLY", version: 0 });
      if (endpoint.endsWith("/billing/settings")) return reply({ paymentsEnabled: false, managementEnabled: false, liveMode: false });
      if (endpoint === "/api/team/billing/events") return reply({ events: [], nextCursor: null, serverTime: 1, totals: { pending: 0, due: 0, waiting: 0, review: 0 } });
      if (endpoint.endsWith("/billing/page")) return reply(team ? { items: [], nextCursor: null, total: 0, unissued: 0 } : { accountId: clientId, workspaceId, paymentsEnabled: false, managementEnabled: false, liveMode: false, bills: [], nextCursor: null, total: 0 });
      if (endpoint.endsWith("/overview")) return reply(team ? { request, actorScope, permissions, brief: { message: "Synthetic project" }, attachments: [], emailAvailable: false, contactPreference: "PORTAL_ONLY" } : {
        clientId, workspaceId, project, files: [], deliveryIndex: entries.filter(e => e.change.action !== "FEEDBACK")
          .map(({ revision, change: { action, target, title } }) => ({ revision, action, target, title })) });
      if (/\/(updates|conversation|history)$/.test(endpoint)) return reply({ items: [], nextCursor: null });
      if (endpoint === (team ? "/api/team/support/requests/" : "/api/client/projects/") + id + "/delivery") {
        if (deny) return reply({ message: "Permission revoked." }, 403);
        if (req.method() === "GET") reads++;
        else {
          const body = req.postDataJSON();
          writes.push(body);
          if (outage) return reply({ message: "Synthetic outage." }, 503);
          if (body.actorScope !== actorScope || body.clientId !== clientId || req.headers()["x-csrf-token"] !== "synthetic") return reply({}, 403);
          if (body.expectedRevision !== String(entries.length)) return reply({}, 409);
          const { action, target, title, previewUrl, price, days } = body;
          entries.push({ revision: entries.length + 1, createdAt: stamp, change: {
            action, target: target ? Number(target) : null, title, previewUrl, body: body.body,
            pricePence: price == null ? null : Math.round(Number(price) * 100), calendarDays: days == null ? null : Number(days),
          } });
        }
        return reply({ clientId, actorScope, active: true, entries });
      }
      errors.push("Unexpected " + req.method() + " " + endpoint);
      return reply({}, 404);
    });
    await page.goto(base + (team ? "/team" : "/client"));
    if (team) await button(page, "Client requests").click();
    await page.getByRole("button", { name: team ? /Synthetic studio client/ : /Synthetic booking site/ }).click();
    await panel(page).waitFor();
    return page;
  }
  async function inspect(page, name) {
    const original = page.viewportSize();
    const theme = await page.locator("body").getAttribute("data-theme");
    const applyTheme = value => page.locator(".studio-shell").evaluate((node, value) => {
      document.body.dataset.theme = value;
      node.dataset.appearance = ["clean", "fresh", "summer-vibes"].includes(value) ? "light" : "dark";
    }, value);
    if (process.env.CRYSTAL_AXE_MODULE && !await page.evaluate(() => !!window.axe))
      await page.evaluate(await fs.readFile(process.env.CRYSTAL_AXE_MODULE, "utf8"));
    for (const [index, appearance] of ["futuristic", "classic", "clean", "fresh", "summer-vibes"].entries()) {
      const width = [320, 390, 768, 1440, 1920][index];
      await page.setViewportSize({ width, height: 960 });
      await applyTheme(appearance);
      await panel(page).evaluate(async node => {
        await Promise.allSettled(node.getAnimations({ subtree: true })
          .filter(animation => animation.effect.getComputedTiming().endTime < 1200)
          .map(animation => animation.finished));
      });
      const scope = name === "review" ? page.locator(".project-progress") : panel(page);
      assert.ok(await scope.evaluate(node => node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= innerWidth + 1), name + " overflow at " + width);
      checks.push(name + " " + appearance + " " + width);
      if (process.env.CRYSTAL_AXE_MODULE) {
        const issues = await scope.evaluate(async node => (await window.axe.run(node)).violations
          .map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target.join(" ") + " " + node.failureSummary) })));
        assert.deepEqual(issues, []);
        checks.push(name + " " + appearance + " accessibility scan");
      }
    }
    await page.setViewportSize(original);
    await applyTheme(theme);
    await (name === "review" ? page.locator(".project-progress") : panel(page)).screenshot({ path: path.join(output, name + ".png"), animations: "disabled" });
  }
  try {
    const team = await surface(true), client = await surface(false);
    assert.equal(reads, 0);
    await runDeliveryJourney(team, client, inspect);
    assert.equal(entries.length, 12);
    await button(panel(client), "Request aftercare").tap();
    await form(client).locator("textarea").fill("Alternative dates?");
    outage = true;
    await form(client).locator('button[type="submit"]').tap();
    await form(client).getByText("Synthetic outage.").waitFor();
    assert.equal(await form(client).locator("textarea").inputValue(), "Alternative dates?");
    outage = false;
    await save(client);
    assert.equal(writes.at(-1).submissionKey, writes.at(-2).submissionKey);
    deny = true;
    await click(team, "Refresh delivery");
    await panel(team).getByText("Permission revoked.").waitFor();
    assert.equal(await panel(team).getByText("Booking form").count(), 0);
    await click(client, "Refresh delivery");
    await panel(client).getByText("Permission revoked.").waitFor();
    assert.equal(await panel(client).getByText("Booking form").count(), 0);
    assert.equal(await client.locator(".client-reviews").count(), 0, "Remove the decision index when access is lost");
    assert.deepEqual(errors, []);
    console.log("PASS delivery journey, stale decisions, role loss, retries, touch, keyboard and responsive themes", engine);
  } finally {
    await fs.writeFile(path.join(output, "report.json"), JSON.stringify({ base, engine, errors, checks, actions: entries.map(e => e.change.action), scope: "Local browser with synthetic API responses. No real messages or charges." }, null, 2));
    await browser.close();
  }
}
if (require.main === module) synthetic().catch(error => { console.error(error); process.exitCode = 1; });
