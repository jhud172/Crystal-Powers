// Exercise real controls on the local public pages. No outbound requests or writes.
const assert = require("node:assert/strict");
const { chromium, firefox, webkit } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || "playwright");
const base = process.env.CRYSTAL_QA_URL || "http://127.0.0.1:18084";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const engine = process.env.CRYSTAL_BROWSER_ENGINE || "chromium";
const errors = [];
let checks = 0;

async function measure(button) {
  return button.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el.firstChild);
    return [el.getBoundingClientRect(), range.getBoundingClientRect()]
      .map(({ x, y, width, height }) => [x, y, width, height]);
  });
}

async function check(browser, theme) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 }, reducedMotion: "no-preference" });
  page.setDefaultTimeout(6500);
  page.on("pageerror", error => errors.push(error.message));
  await page.context().addCookies([{ name: "crystal_theme", value: theme, url: base }]);
  await page.route("**/*", route => {
    const request = route.request();
    if (request.url().startsWith(base + "/") && request.method() === "GET") return route.continue();
    return route.abort();
  });
  try {
    await page.goto(base);
    const button = page.locator(".liquid-primary");
    await button.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.querySelector("main").getAnimations().length);
    assert.equal(await page.locator("body").getAttribute("data-theme"), theme);
    const before = await measure(button);
    const [x, y, width, height] = before[0];
    const point = fraction => page.mouse.move(x + width * fraction, y + height / 2);
    const fine = await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches);
    await point(.18);
    if (fine) {
      await page.waitForSelector(".liquid-primary[data-edge-lit]");
      await page.waitForFunction(() => getComputedStyle(document.querySelector(".liquid-primary"), "::after").opacity === "1");
      await point(.8);
      await point(.24);
      await point(.82);
      await page.waitForFunction(() => {
        const btn = document.querySelector(".liquid-primary");
        return parseFloat(btn.style.getPropertyValue("--edge-x")) > btn.offsetWidth * .79;
      });
      assert.deepEqual(await measure(button), before, "Pointer travel moved the button or text");
      await page.mouse.down();
      assert.deepEqual(await measure(button), before, "Press moved the button or text");
      await page.mouse.move(3, 4);
      await page.mouse.up();
      await page.waitForFunction(() => getComputedStyle(document.querySelector(".liquid-primary"), "::after").opacity === "0");
      assert.equal(await page.locator("[data-edge-lit]").count(), 0);
      checks += 5;
    }
    await point(.38);
    await page.mouse.wheel(0, 225);
    await page.waitForFunction(() => scrollY > 100 && !document.querySelector(".liquid-primary[data-edge-lit]"));
    assert.equal(await page.locator(".liquid-light-art").evaluate(el => getComputedStyle(el).position), "fixed");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator('[data-motion="reduced"]').first().waitFor();
    await button.hover();
    assert.equal(await page.locator("[data-edge-lit]").count(), 0);
    await page.goto(base + "/contact");
    const toggle = page.locator(".enquiry-attachments > summary").first();
    await toggle.focus();
    await page.keyboard.press("Enter");
    assert.ok(await toggle.evaluate(el => el.parentElement.open && el.matches(":focus-visible")));
    await page.keyboard.press("Space");
    assert.ok(await toggle.evaluate(el => !el.parentElement.open));
    assert.equal(await page.locator("details[open].enquiry-attachments").count(), 0);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(base + "/services");
    const ask = page.getByRole("link", { name: /Ask James about a website/ });
    assert.ok(await ask.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth;
    }), "Service enquiry link needs a full touch target");
    checks += 7;
    console.log(theme, fine ? "pointer, scroll, reduced motion, keyboard" : "scroll, reduced motion, keyboard");
  } finally { await page.close(); }
}

(async () => {
  const browser = await ({ chromium, firefox, webkit })[engine].launch({
    executablePath: engine === "chromium" ? process.env.CRYSTAL_BROWSER_EXECUTABLE : undefined
  });
  try {
    for (const theme of ["clean", "classic", "fresh", "summer-vibes", "futuristic"]) await check(browser, theme);
    assert.deepEqual(errors, []);
    console.log("PREFERENCES_PASS", engine, checks);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
