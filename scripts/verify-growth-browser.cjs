/* Public browsing only. No writes, external origins or real customer data. */
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const base = process.env.CRYSTAL_QA_URL;
assert.match(base, /^http:\/\/127\.0\.0\.1:(8084|18084)$/);
const engine = process.env.CRYSTAL_BROWSER_ENGINE || "chromium";
assert.ok(["chromium", "webkit", "firefox"].includes(engine));
const tools = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE);
const routes = [
  ["/services/websites", "website", "Websites for service businesses"],
  ["/services/apps", "app", "Customer apps and portals"],
  ["/services/systems", "system", "Bespoke business systems"],
  ["/examples/booking", null, "Interactive booking example"],
  ["/examples/workflow", null, "Interactive workflow example"]
];
const checks = [], errors = [];
const dir = path.resolve(".codex-runtime/qa/growth", engine);
fs.mkdirSync(dir, {recursive:true});
function check(label, result) { assert.ok(result, label); checks.push(label); }

async function main() {
  const browser = await tools[engine].launch(engine === "chromium" ? {executablePath:process.env.CRYSTAL_BROWSER_EXECUTABLE} : {});
  try {
    const sitemap = await (await fetch(base + "/sitemap.xml")).text();
    for (const [url,, title] of routes) {
      check(url + " in sitemap", sitemap.includes(base + url + "</loc>"));
      for (const suffix of ["", "/", "?view=studio"]) {
        const response = await fetch(base + url + suffix, {redirect:"manual"});
        const raw = await response.text();
        check(url + suffix + " server metadata", response.ok && raw.includes("<title>" + title + " | Crystal Powers</title>") &&
          raw.includes('rel="canonical" href="' + base + url + '"') && raw.includes('name="robots" content="index, follow"'));
      }
    }
    for (const [theme, width] of [["clean",1440],["classic",320],["summer-vibes",390],["fresh",768],["futuristic",1024]]) {
      const mobile = width <= 768;
      const context = await browser.newContext({viewport:{width,height:900},hasTouch:mobile,reducedMotion:"reduce",serviceWorkers:"block"});
      await context.addCookies([{name:"crystal_theme",value:theme,url:base}]);
      const assets = new Set();
      await context.route("**/*", route => {
        const req = route.request();
        if (!req.url().startsWith(base + "/") || req.method() !== "GET") {
          errors.push("Unexpected " + req.method() + " or external request");
          return route.abort();
        }
        assets.add(new URL(req.url()).pathname);
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8500);
      page.on("pageerror",e => errors.push(e.name));
      const button = name => page.getByRole("button",{name, exact:true});
      const act = async name => {
        const target = button(name);
        if (mobile) await target.tap();
        else { await target.focus(); await page.keyboard.press("Enter"); }
      };
      const fit = async label => check(theme + " " + label, await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 1 && !document.querySelector(".charlie-welcome, .studio-tour")));
      await page.goto(base + "/");
      await page.locator(".studio-service-row").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      check(theme + " current appearance", await page.evaluate(() => document.body.dataset.theme) === theme);
      check(theme + " demo stays out of homepage", !Array.from(assets).some(p => /BookingExample|SystemExample|ServiceDetail|DaylightPrint|serviceJourneys|WebsitePlanner|WebsitePreview|PotteryPrint|HarbourPrint/.test(p)));
      await page.getByRole("link", {name:"Try a booking example"}).click();
      await button("Request this time").waitFor();
      await fit("example fits");
      check(theme + " demo chunk lazy", Array.from(assets).some(p => /BookingExample/.test(p)));
      await page.screenshot({path:path.join(dir, theme + "-booking.png")});
      await act("Studio");
      await page.getByRole("heading",{name:"No requests yet"}).waitFor();
      await act("Customer"); await act("Friday at 4pm"); await act("Request this time");
      await act("View as studio"); await act("Offer Tuesday at 10am"); await act("View as customer");
      await act("Decline and choose again");
      check(theme + " decline keeps initial choice", (await button("Friday at 4pm").getAttribute("aria-pressed")) === "true");
      await act("Request this time"); await act("View as studio"); await act("Offer Tuesday at 10am");
      await act("View as customer"); await act("Accept new time");
      check(theme + " customer sees alternative", (await page.locator(".booking-actions").innerText()).includes("Tuesday at 10am"));
      await act("View as studio");
      check(theme + " studio sees same time", (await page.locator(".booking-actions").innerText()).includes("Tuesday at 10am"));
      await act("Reset example");
      check(theme + " fresh booking", await button("Request this time").isVisible());
      await act("Request this time"); await act("View as studio"); await act("Confirm booking"); await act("View as customer");
      check(theme + " direct confirmation", await page.getByRole("heading",{name:"Your session is confirmed"}).isVisible());
      await page.getByLabel("Staff approval").uncheck();
      await act("Build something like this");
      const msg = page.locator("#message");
      const copied = await msg.inputValue();
      check(theme + " selected features only", copied.includes("alternative times") && !copied.includes("staff approval") && !copied.includes("Alex"));
      await msg.fill("My existing note.\n" + copied);
      await page.goBack();
      await page.getByLabel("Staff approval").uncheck();
      await act("Build something like this");
      check(theme + " Back is idempotent", (await msg.inputValue()) === "My existing note.\n" + copied);
      await page.goBack();
      await page.getByLabel("Alternative times").uncheck();
      await act("Build something like this");
      const revised = await msg.inputValue();
      check(theme + " changed feature selection updates only the generated line", revised.startsWith("My existing note.") &&
        revised.split("booking example").length === 2 && !revised.includes("alternative times"));
      await msg.fill("x".repeat(2500));
      await page.goBack();
      check(theme + " full draft protected", await button("Build something like this").isDisabled());
      await page.getByRole("link", {name:"Review existing draft"}).click();
      check(theme + " draft is intact", (await msg.inputValue()).length === 2500);
      for (const [url, intent, title] of routes.slice(0,3)) {
        await page.goto(base + url);
        await page.getByRole("heading",{level:1,name:title}).waitFor();
        await page.locator(".journey-opening a.journey-plate").waitFor();
        await fit(url);
        check(theme + " " + url + " correct enquiry", (await page.getByRole("link",{name:"Ask James for a quote"}).getAttribute("href")) === "/contact?intent=" + intent);
        await page.locator(".journey-opening a.journey-plate").click();
        if (intent === "website") {
          await page.locator(".screen-notes summary").click();
          await page.locator(".screen-notes li").first().waitFor();
          check(theme + " desktop notes", (await page.locator(".screen-notes li").count()) === 3);
          await act("Mobile");
          await page.locator(".screen-notes summary").click();
          await page.locator('.screen-notes-layout[data-phone=true] li').first().waitFor();
          await fit("mobile notes");
        } else {
          if (intent === "system") {
            await button("Approve proof 1").waitFor();
            check(theme + " starts from production queue", new URL(page.url()).pathname === "/examples/workflow");
          } else {
            await page.locator(".booking-actions").waitFor();
            check(theme + " starts from customer view", await button("Request this time").isVisible());
          }
          await act("Build something like this");
          await msg.waitFor();
          check(theme + " keeps " + intent, new URL(page.url()).searchParams.get("intent") === intent);
        }
      }
      await page.goto(base + "/examples/booking?view=studio&intent=system");
      await button("Confirm booking").waitFor();
      check(theme + " original studio booking link still works", await button("Confirm booking").isVisible());
      await act("Build something like this");
      await msg.waitFor();
      check(theme + " original booking intent kept", new URL(page.url()).searchParams.get("intent") === "system");
      if (width === 1440) {
        await page.goto(base + "/contact?intent=support");
        await page.locator("#websiteAddress").fill("https://studio.example.invalid");
        await msg.fill("Only for the support team.");
        await page.locator(".studio-header a[href='/services']").first().click();
        await page.getByRole("link", {name:/Compare plans/}).first().click();
        await page.locator(".website-price-sheet").waitFor();
        await page.locator(".studio-header a[href='/contact']").first().click();
        await page.locator("#websiteAddress").waitFor();
        check("Browsing the planner keeps support draft purpose and body", await msg.inputValue() === "Only for the support team.");
        await page.locator(".studio-header a[href='/services']").first().click();
        await page.getByRole("link",{name:/Ask James about a website/}).click();
        await act("Keep current draft");
        check("Changing purpose requires a decision", await page.locator("#websiteAddress").inputValue() === "https://studio.example.invalid");
        await page.locator(".studio-header a[href='/']").first().click();
        await page.getByRole("link", {name:"Try a booking example"}).click();
        check("Demo protects existing support requests", await button("Build something like this").isDisabled());
      }
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log(engine, checks.length, "public growth checks passed");
  } finally {
    fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify({checks,errors},null,2));
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
