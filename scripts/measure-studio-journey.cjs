// Run on the same seeded local Spring package before and after a design batch.
const { chromium } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE);
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = 'http://127.0.0.1:18084';
const destination = process.argv[2];
const runs = 3;

function observePage() {
  const sample = window.sample = { lcp: null, shifts: 0, blocking: 0 };
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) sample.lcp = Math.round(entry.startTime);
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) sample.shifts += entry.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) sample.blocking += Math.max(0, entry.duration - 50);
  }).observe({ type: 'longtask', buffered: true });
}

async function run() {
  if (!destination) throw Error('Provide a new output directory');
  const published = await (await fetch(origin + '/api/projects')).json();
  if (!published[0]?.slug) throw Error('The local comparison requires a published fixture');
  const routes = ['/', '/portfolio/' + published[0].slug, '/services', '/contact', '/projects/docks'];
  await fs.mkdir(destination);
  const browser = await chromium.launch({ executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE, headless: true });
  const report = { browser: browser.version(), origin, conditions: 'Local Chromium, mobile emulation 390x844 at 1x, native CPU, unthrottled loopback. Blocking = sum of long-task excess over 50 ms in the sample window.', samples: [] };
  try {
    for (const route of routes) for (let i = 0; i < runs; i++) {
      const context = await browser.newContext({viewport:{width:390, height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block'});
      await context.addInitScript(observePage);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        for (const visit of (i === runs - 1 ? ['new','warm'] : ['new'])) {
          const response = await page.goto(origin + route,{waitUntil:'domcontentloaded'});
          if(!response.ok()) throw Error(route + ' returned ' + response.status());
          await page.locator('main h1').first().waitFor();
          await page.waitForTimeout(2000);
          const result = await page.evaluate(() => {
            const entries = performance.getEntriesByType('resource');
            const bytes = rx => entries.filter(e => rx.test(e.name)).reduce((sum,e)=>sum+e.transferSize,0);
            return {
              ...window.sample, fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
              requests:entries.length, bytes:bytes(/./), js:bytes(/\.js$/), css:bytes(/\.css$/),
              images:bytes(/\/media\/|\.(webp|png|avif|svg|jpg)$/), models:bytes(/\.(glb|gltf)$/),
              entry:document.querySelector('script[type=module]')?.getAttribute('src'),
              tour:!!document.querySelector('.prism-tour[open]'), overflow:document.documentElement.scrollWidth>innerWidth
            };
          });
          report.samples.push({route,visit,...result,errors:errors.splice(0)});
          console.log(route,visit,result.lcp,result.bytes,result.shifts.toFixed(3),result.tour);
          if(i===0) await page.screenshot({path:path.join(destination,(route.split('/').pop()||'home')+'-390.png')});
          await fs.writeFile(path.join(destination,'report.json'),JSON.stringify(report,null,2));
        }
      } finally { await context.close(); }
    }
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    for(const route of routes){
      await page.goto(origin+route);
      await page.locator('main h1').first().waitFor();
      await page.waitForTimeout(1100);
      await page.screenshot({path:path.join(destination,(route.split('/').pop()||'home')+'-1440.png')});
    }
  } finally { await browser.close(); }
  if (report.samples.some(item=>item.errors.length || item.overflow || item.shifts > .1 || item.tour || !item.lcp)) process.exitCode=1;
}
run().catch(error => {console.error(error);process.exitCode=1;});
