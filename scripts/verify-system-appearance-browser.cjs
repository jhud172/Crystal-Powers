// Public studio page only. No external requests, live data or persistent profiles.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { chromium } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || "playwright");
const base = process.env.CRYSTAL_QA_URL || "http://127.0.0.1:18085";
const output = process.env.CRYSTAL_QA_OUTPUT || ".codex-runtime/qa/system-appearance";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, reducedMotion: "reduce", colorScheme: "dark", hasTouch: true });
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== base || route.request().method() !== "GET") return route.abort();
      if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { ready: false } });
      return route.continue();
    });
    const trigger = page.getByRole("button", { name: "Choose appearance", exact: true });
    const panel = page.locator("#appearance-panel");
    const option = name => panel.getByRole("button", { name, exact: true });
    const cookie = async () => (await page.context().cookies(base)).find(item => item.name === "crystal_theme")?.value;
    const theme = value => page.waitForFunction(id => document.body.dataset.theme === id && !document.querySelector(".appearance-transition"), value);
    const focused = locator => locator.evaluate(el => el === document.activeElement);
    const bounds = locator => locator.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return [rect.left, rect.top, rect.width, rect.height, el.scrollTop];
    });
    await page.goto(base + "/about");
    await trigger.waitFor();
    await theme("futuristic");
    assert.equal(await cookie(), undefined);
    await page.emulateMedia({ colorScheme: "light" });
    await theme("clean");
    await trigger.press("Enter");
    assert.equal(await option("System").getAttribute("aria-pressed"), "true");
    assert.equal(await panel.evaluate(el => el.getAnimations().length), 0);
    const original = await bounds(panel);
    for (const [label, id] of [["Light", "clean"], ["Dark", "futuristic"], ["Warm dark", "classic"], ["Fresh light", "fresh"], ["Warm light", "summer-vibes"]]) {
      await option(label).press("Enter");
      await theme(id);
      assert.equal(await cookie(), id);
      assert.equal(await option(label).getAttribute("aria-pressed"), "true");
      assert(await focused(option(label)));
      assert.deepEqual(await bounds(panel), original);
    }
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await trigger.waitFor();
    await theme("summer-vibes");
    await trigger.tap();
    await option("System").tap();
    await theme("futuristic");
    assert.equal(await cookie(), undefined);
    await page.emulateMedia({ colorScheme: "light" });
    await theme("clean");
    await page.keyboard.press("Escape");
    assert(await focused(trigger));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await trigger.click();
    const detail = panel.locator(".studio-quality-trigger");
    await detail.click();
    await panel.getByRole("radio", { name: "Lighter" }).check();
    await page.keyboard.press("Escape");
    assert(await focused(detail));
    assert.deepEqual(await bounds(panel), original);
    await option("Dark").press("Enter");
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await theme("clean");
    assert.equal(await cookie(), undefined);
    assert(await focused(option("Dark")));
    await option("Dark").press("Enter");
    await theme("futuristic");
    assert.equal(await cookie(), "futuristic");
    await page.screenshot({ path: path.join(output, "desktop-dark.png") });
    await page.keyboard.press("Escape");
    assert(await focused(trigger));
    await page.evaluate(() => window.scrollTo({ top: 220, behavior: "instant" }));
    const progress = () => {
      const el = document.scrollingElement;
      const value = Number(document.querySelector(".studio-header").style.getPropertyValue("--studio-reading-progress"));
      return value > 0 && Math.abs(value - el.scrollTop / (el.scrollHeight - el.clientHeight)) < .001;
    };
    await page.waitForFunction(progress);
    await page.evaluate(() => { document.querySelector("main").style.paddingBottom = "2100px"; });
    await page.waitForFunction(progress);
    await page.reload();
    await trigger.waitFor();
    await page.setViewportSize({ width: 320, height: 580 });
    const menu = page.locator(".studio-menu-button");
    for (const [button, selector] of [[trigger, ".studio-appearance-panel"], [menu, ".studio-mobile-menu"]]) {
      const position = await bounds(button);
      await button.tap();
      await page.waitForFunction(s => document.querySelector(s)?.getAnimations().some(a => a.transitionProperty === "mask-size"), selector);
      await button.tap();
      await button.tap();
      await page.locator(selector).evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)));
      assert.deepEqual(await bounds(button), position);
      assert.equal(await button.getAttribute("aria-expanded"), "true");
      assert(await page.locator(selector).evaluate(el => {
        const r = el.getBoundingClientRect();
        return !el.inert && r.left >= 0 && r.right <= innerWidth && r.bottom < innerHeight && el.scrollWidth <= el.clientWidth;
      }));
      await page.screenshot({ path: path.join(output, selector.slice(1) + ".png") });
      await page.keyboard.press("Escape");
      assert(await focused(button));
      assert.equal(await button.getAttribute("aria-expanded"), "false");
    }
    await menu.press("Enter");
    await page.keyboard.press("Tab");
    assert(await page.evaluate(() => !!document.activeElement.closest("#studio-mobile-menu")));
    await page.locator('#studio-mobile-menu a[href="/about"]').press("Enter");
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    assert(await focused(menu));
    await menu.press("Enter");
    await page.setViewportSize({ width: 1366, height: 820 });
    await page.locator(".studio-mobile-menu").waitFor({ state: "detached" });
    await page.addInitScript(() => {
      const denied = () => { throw new DOMException("Cookies disabled", "SecurityError"); };
      Object.defineProperty(document, "cookie", { get: denied, set: denied, configurable: true });
    });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    await page.reload();
    await trigger.click();
    await option("Dark").click();
    await theme("futuristic");
    await option("System").click();
    await theme("clean");
    assert(await page.locator("#main-content").isVisible());
    assert.deepEqual(errors, []);
    console.log("SYSTEM_APPEARANCE_PASS: device, pinning, reset, five themes, cancellation, progress, touch, keyboard and reversible menus");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
