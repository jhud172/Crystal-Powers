// Checks the public example and editable draft on a loopback preview. No form submissions.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const playwright = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE);
const engine = process.env.CRYSTAL_BROWSER_ENGINE || "chromium";
const base = process.env.CRYSTAL_QA_URL;
assert.ok(["chromium", "firefox", "webkit"].includes(engine));
assert.match(base, /^http:\/\/127\.0\.0\.1:(5187|8084|18084)$/);
const dev = base.endsWith(":5187");
const checks = [], errors = [];
const output = path.resolve(".codex-runtime/qa/system-example", engine);
fs.mkdirSync(output, { recursive: true });

async function main() {
  const browser = await playwright[engine].launch(engine === "chromium" ? { executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE } : {});
  try {
    for (const [theme, width] of [["clean",1440], ["futuristic",390], ["classic",320], ["fresh",768], ["summer-vibes",1024]]) {
      const touch = width < 900;
      const context = await browser.newContext({
        viewport: { width, height: touch ? 844 : 900 }, serviceWorkers: "block",
        reducedMotion: theme === "clean" ? "no-preference" : "reduce", hasTouch: touch
      });
      await context.addCookies([{ name:"crystal_theme", value:theme, url:base }]);
      await context.route("**/*", route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== base || request.method() !== "GET") {
          errors.push("Unexpected external request or " + request.method());
          return route.abort();
        }
        if (dev && url.pathname === "/api/site/privacy/status") return route.fulfill({ json:{ ready:true } });
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8500);
      page.on("pageerror", error => errors.push(error.name));
      page.on("response", response => { if (response.status() >= 400) errors.push(new URL(response.url()).pathname); });
      const check = (label, value) => { assert.ok(value, theme + " " + label); checks.push(theme + " " + label); };
      const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
      const act = async name => {
        const target = button(name);
        if (touch) await target.tap();
        else { await target.focus(); await page.keyboard.press("Enter"); }
      };
      const fits = async () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
        Array.from(document.querySelectorAll(".print-example button")).every(btn =>
          btn.scrollWidth <= btn.clientWidth + 2 && btn.getBoundingClientRect().height >= 43));
      const proof = page.locator(".print-proof svg");
      const message = page.locator("#message");
      const handoff = "Build something like this";
      async function edit(value) {
        // Wait for route focus before typing and the controlled value before leaving.
        await message.focus();
        await message.fill(value);
        await page.waitForFunction(text => document.querySelector("#message")?.defaultValue === text, value);
        assert.equal(await message.inputValue(), value);
      }
      async function openBrief() {
        await act(handoff);
        await page.locator("#main-content:focus #message").waitFor();
      }
      await page.goto(base + "/examples/workflow");
      await page.locator(".print-queue").waitFor();
      await page.evaluate(() => document.fonts.ready);
      check("appearance", await page.locator("body").getAttribute("data-theme") === theme);
      check("public title and canonical", (await page.title()).includes("Interactive workflow example") &&
        new URL(await page.locator("link[rel=canonical]").getAttribute("href"), base).pathname === "/examples/workflow");
      check("initial layout and targets", await fits());
      check("approval required before press", await button("Send to press").count() === 0 && await button("Undo").isDisabled());
      await page.screenshot({ path: path.join(output,theme + "-queue.png") });
      await act("Approve proof 1");
      check("focus follows decision", await page.locator(".print-job h2:focus").count() === 1);
      await act("Undo");
      await act("Ask for indigo");
      check("pending change prevents approval or handover", await button(/Approve proof|Send to press/).count() === 0);
      await act("View revised proof");
      check("indigo proof", (await proof.getAttribute("aria-label")).includes("proof 2 in indigo"));
      check("revised layout and targets", await fits());
      await page.screenshot({ path:path.join(output,theme + "-revision.png") });
      await act("Compare with proof 1");
      check("cannot approve the old proof", await button(/Approve proof/).count() === 0 &&
        (await proof.getAttribute("aria-label")).includes("proof 1"));
      await act("Return to proof 2");
      await act("Approve proof 2");
      await act(/^Orchard/);
      check("Orchard kept its own proof", (await proof.getAttribute("aria-label")).includes("Orchard proof 1"));
      await act(/^Harbour/);
      check("selected job keeps approval", await button("Send to press").isVisible() &&
        (await proof.getAttribute("aria-label")).includes("Harbour proof 2"));
      await act("Send to press");
      check("progress counts handover once", (await page.locator(".print-tools [role=status]").textContent()) === "1 of 3 at press");
      await act("Next job · Orchard");
      await act("Send to press");
      await act("Next job · Summit");
      await act("View revised proof");
      await act("Approve proof 2");
      await act("Send to press");
      check("finished queue points to features", await page.getByRole("link",{name:"Choose features"}).isVisible() &&
        await page.locator(".print-queue button").filter({hasText:"At press"}).count() === 3);
      await act("Undo");
      check("undo affects one job", await page.locator(".print-queue button").filter({hasText:"At press"}).count() === 2);
      await act("Reset example");
      check("reset restores queue", (await page.locator(".print-tools [role=status]").textContent()) === "0 of 3 at press" &&
        (await proof.getAttribute("aria-label")).includes("Harbour proof 1"));
      for (const choice of await page.getByRole("checkbox").all()) await choice.uncheck();
      check("empty choices blocked", await button(handoff).isDisabled());
      await page.getByLabel("Proof approval").check();
      await openBrief();
      const copied = await message.inputValue();
      check("system intent, selected features only", new URL(page.url()).search === "?intent=system" &&
        copied === "I’d like a system with proof approval.");
      await edit("Existing note.\n" + copied);
      await page.goBack();
      await openBrief();
      check("retry leaves an existing draft intact", (await message.inputValue()) === "Existing note.\n" + copied);
      await page.goBack();
      await page.getByLabel("Revision history").check();
      await openBrief();
      check("replace only the generated line", (await message.inputValue()) === "Existing note.\nI’d like a system with proof approval, revision history.");
      await edit(copied + " Leave this edited line alone.");
      await page.goBack();
      await openBrief();
      check("preserve the edited line", (await message.inputValue()).startsWith(copied + " Leave this edited line alone.\n\n"));
      await edit("x".repeat(2500));
      await page.goBack();
      check("do not truncate a draft", await button(handoff).isDisabled());
      await page.getByRole("link", { name:"Review existing draft" }).click();
      check("unchanged long draft", (await message.inputValue()).length === 2500);
      await act(/Existing-client support/);
      await edit("Private support note.");
      await page.goBack();
      check("support stays separate", await button(handoff).isDisabled());
      await page.getByRole("link", { name:"Review existing draft" }).click();
      check("support draft intact", (await message.inputValue()) === "Private support note.");
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log(engine, checks.length, "print workflow checks passed");
  } finally {
    fs.writeFileSync(path.join(output,"report.json"), JSON.stringify({ checks, errors },null,2));
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
