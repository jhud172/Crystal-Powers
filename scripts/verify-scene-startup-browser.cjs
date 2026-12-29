/* Labelled shader-driver fault fixtures; real local scenes, routes and native controls. */
const { chromium } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:8084';
assert.match(base, /^http:\/\/127\.0\.0\.1:(8084|5175|5187|18084)$/);
const report = { base, checks: [], errors: [], scope: 'Local Chromium, synthetic read-only API responses and labelled shader-driver fixtures. Viewports are emulated.' };
const check = (name, value) => { assert.ok(value, name); report.checks.push(name); };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE, headless: true });
  try {
    const shaderModes = ['delayed', 'cancel', 'failure', 'linkfailure', 'unavailable', 'quality'];
    for (const width of [390, 768, 1440]) for (const mode of width === 390 ? ['still'] : shaderModes) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 1000, reducedMotion: 'no-preference' });
      await context.addInitScript(mode => {
        window.__startupFixture = { mode, hold: mode === 'delayed' || mode === 'cancel', polls: 0, deletedPrograms: 0, disposedQueries: 0 };
        const proto = WebGL2RenderingContext.prototype;
        const deleteProgram = proto.deleteProgram;
        proto.deleteProgram = function (program) { window.__startupFixture.deletedPrograms++; return deleteProgram.call(this, program); };
        const getExtension = proto.getExtension;
        proto.getExtension = function (name) {
          if (name === 'KHR_parallel_shader_compile' && window.__startupFixture.mode === 'unavailable') return null;
          return getExtension.call(this, name);
        };
        const getParameter = proto.getProgramParameter;
        proto.getProgramParameter = function (...args) {
          if (!this.isProgram(args[0])) window.__startupFixture.disposedQueries++;
          if (args[1] === this.LINK_STATUS && window.__startupFixture.mode === 'linkfailure' && window.__startupFixture.polls > 0) return false;
          if (args[1] === 0x91B1) {
            window.__startupFixture.polls++;
            if (window.__startupFixture.mode === 'failure') throw new Error('Labelled shader completion query failure');
            if (window.__startupFixture.hold) return false;
          }
          return getParameter.apply(this, args);
        };
      }, mode);
      const page = await context.newPage();
      const errors = [], writes = [], models = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => {
        const request = route.request();
        if (!request.url().startsWith(base + '/')) return route.abort();
        const { pathname } = new URL(request.url());
        if (request.method() !== 'GET') {
          writes.push(request.method());
          return route.abort();
        }
        if (pathname.startsWith('/models/')) models.push(pathname);
        if (pathname.startsWith('/api/')) return route.fulfill({ json: pathname === '/api/projects' ? [] : { ready: false } });
        return route.continue();
      });
      try {
        await page.goto(base, { waitUntil: 'domcontentloaded' });
        const stage = page.locator('.crystal-opening');
        const canvas = stage.locator('.opening-canvas canvas');
        // The decorative star field uses a separate 2D canvas.
        const liveCanvases = page.locator('canvas:not(.prism-stars)');
        const label = `${width} ${mode}`;
        const poster = stage.locator('.opening-poster');
        const stillVisible = () => poster.evaluate(node => Number(getComputedStyle(node).opacity) === 1);
        const trigger = stage.getByRole('button', { name: 'Open projector', exact: true });
        await trigger.scrollIntoViewIfNeeded();
        await poster.locator('img').evaluate(image => image.decode());
        check(`${label}: closed artwork loads without starting 3D`, await stillVisible() && await liveCanvases.count() === 0 && models.length === 0 && await stage.getAttribute('data-phase') === 'closed');
        if (mode === 'still') await trigger.tap();
        else await trigger.click();
        if (mode === 'still') {
          await stage.locator('.prism-projection[aria-hidden="false"]').waitFor();
          await poster.locator('img').evaluate(image => image.decode());
          check(`${label}: tapping reveals the rendered open artwork`, await stillVisible() && await poster.locator('img').evaluate(image => image.currentSrc.includes('prism-gate-open') && image.naturalWidth > 0));
          await stage.getByRole('button', { name: 'Apps', exact: true }).tap();
          check(`${label}: the service controls work without a renderer`, await stage.getByRole('button', { name: 'Apps', exact: true }).getAttribute('aria-pressed') === 'true');
          check(`${label}: live controls are omitted`, await stage.getByRole('button', { name: /Pulse light|Retry 3D|Reset view/ }).count() === 0);
          await stage.getByRole('button', { name: 'Close projector', exact: true }).tap();
          await trigger.waitFor();
          check(`${label}: closing restores the still artwork`, await stage.getAttribute('data-phase') === 'closed' && await stillVisible());
          await page.getByRole('button', { name: 'Choose appearance' }).tap();
          await page.getByRole('region', { name: 'Appearance settings' }).waitFor();
          check(`${label}: phones omit the 3D detail selector`, await page.locator('.studio-quality-trigger').count() === 0);
          check(`${label}: no model download, live canvas or shader polling`, models.length === 0 && await liveCanvases.count() === 0 && await page.evaluate(() => window.__startupFixture.polls === 0));
        } else if (mode === 'delayed' || mode === 'cancel') {
          await page.waitForFunction(() => window.__startupFixture.polls >= 2);
          check(`${label}: live readiness waits for shaders`, await stage.getAttribute('data-ready') === 'false');
          check(`${label}: still artwork remains visible`, await stillVisible());
          check(`${label}: unready pulse control stays disabled`, await page.getByRole('button', { name: 'Pulse light', exact: true }).isDisabled());
          if (mode === 'delayed') {
            await page.evaluate(() => { window.__startupFixture.hold = false; });
            await canvas.waitFor();
            await page.locator('.crystal-opening[data-ready="true"]').waitFor();
            check(`${label}: completed shaders expose one actual canvas`, await liveCanvases.count() === 1);
            check(`${label}: pulse becomes usable after the first live draw`, await page.getByRole('button', { name: 'Pulse light', exact: true }).isEnabled());
          } else {
            await page.locator('footer a[href="/about"]').first().click();
            await page.waitForURL(base + '/about');
            await page.waitForTimeout(150);
            const polls = await page.evaluate(() => window.__startupFixture.polls);
            await page.waitForTimeout(250);
            check(`${label}: unmount stops shader polling`, polls === await page.evaluate(() => window.__startupFixture.polls));
            check(`${label}: navigation releases the canvas`, await liveCanvases.count() === 0);
          }
        } else if (mode === 'quality') {
          await page.locator('.crystal-opening[data-ready="true"]').waitFor();
          const original = await canvas.elementHandle();
          const retiredBefore = await page.evaluate(() => {
            window.__startupFixture.hold = true;
            return window.__startupFixture.deletedPrograms;
          });
          await page.getByRole('button', { name: 'Choose appearance' }).click();
          await page.getByRole('button', { name: '3D detail Automatic' }).click();
          const detailed = page.getByRole('radio', { name: 'Detailed', exact: true });
          await detailed.check();
          check(`${label}: the native Detailed radio is selected`, await detailed.isChecked());
          await page.keyboard.press('Escape');
          await page.keyboard.press('Escape');
          await stage.locator('.opening-canvas canvas[data-preparing="true"]').waitFor({ state: 'attached' });
          check(`${label}: quality preparation retains the existing canvas`, await canvas.evaluate((node, previous) => node === previous, original));
          check(`${label}: detail change restores visible still artwork`, await stillVisible());
          check(`${label}: cleared drawing buffer stays hidden`, await canvas.evaluate(node => getComputedStyle(node).visibility === 'hidden'));
          check(`${label}: preparation does not reset parent readiness`, await stage.getAttribute('data-ready') === 'true');
          await page.evaluate(() => { window.__startupFixture.hold = false; });
          await stage.locator('.opening-canvas canvas[data-preparing="false"]').waitFor();
          check(`${label}: first replacement draw restores live visibility`, await canvas.evaluate(node => node.dataset.renderTier === 'high' && getComputedStyle(node).visibility === 'visible'));
          check(`${label}: replacement draw hides the fallback`, await poster.evaluate(node => Number(getComputedStyle(node).opacity) === 0));
          check(`${label}: quality change retires old native programs`, await page.evaluate(() => window.__startupFixture.deletedPrograms) > retiredBefore);
          check(`${label}: no status query touches a disposed native program`, await page.evaluate(() => window.__startupFixture.disposedQueries === 0));
          await original.dispose();
        } else if (mode === 'failure' || mode === 'linkfailure') {
          await page.getByRole('button', { name: 'Retry 3D', exact: true }).waitFor();
          check(`${label}: failed shader query returns to readable fallback`, await stage.getAttribute('data-ready') === 'false' && await liveCanvases.count() === 0 && await stillVisible());
          await page.evaluate(() => { window.__startupFixture.mode = 'normal'; window.__startupFixture.hold = false; });
          await page.getByRole('button', { name: 'Retry 3D', exact: true }).click();
          await page.locator('.crystal-opening[data-ready="true"]').waitFor();
          check(`${label}: native retry recovers a live scene`, await canvas.isVisible() && await liveCanvases.count() === 1);
        } else {
          await page.locator('.crystal-opening[data-ready="true"]').waitFor();
          check(`${label}: unsupported parallel compilation still renders`, await canvas.isVisible() && await liveCanvases.count() === 1);
          check(`${label}: unsupported capability performs no completion polling`, await page.evaluate(() => window.__startupFixture.polls) === 0);
        }
        check(`${label}: no uncaught browser errors`, errors.length === 0);
        check(`${label}: no API mutation`, writes.length === 0);
      } catch (error) {
        report.failure = { width, mode, message: error.message };
        throw error;
      } finally { report.errors.push(...errors); await context.close(); }
    }
    report.passed = true;
    console.log(`SCENE_STARTUP_BROWSER_PASS: ${report.checks.length} checks`);
  } finally {
    await browser.close();
    const output = path.resolve('.codex-runtime/qa/startup-pc');
    await fs.mkdir(output, { recursive: true });
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
