// Regression for direct entry and deliberate text-only help. All chat requests are intercepted.
const { chromium } = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.CRYSTAL_QA_URL || 'http://127.0.0.1:18084';
assert.match(base, /^http:\/\/127\.0\.0\.1:(5187|8084|18084)$/);
const formerUI = '.prism-tour,.prism-dock,.prism-companion,.prism-guide,.prism-launcher,.prism-flight';
let checks = 0;
function check(value, message) { assert.ok(value, message); checks++; }

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CRYSTAL_BROWSER_EXECUTABLE});
  try {
    for (const profile of ['fresh','returning','legacy','denied']) {
      const width = profile === 'fresh' || profile === 'denied' ? 390 : 1440;
      const context = await browser.newContext({viewport:{width,height:844},reducedMotion:width===390?'reduce':'no-preference'});
      try {
        if (profile === 'legacy') await context.addInitScript(()=>localStorage.setItem('crystal_prism_visit_v1','{"status":"started"}'));
        if (profile === 'denied') await context.addInitScript(()=>{
          Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage disabled','SecurityError')}});
        });
        const page = await context.newPage();
        const resources = [], errors = [], questions = [];
        page.setDefaultTimeout(8500);
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => resources.push(request.url()));
        await page.route('**/api/assistant/chat', async route => {
          const data=route.request().postDataJSON();
          questions.push(data);
          if(questions.length===2) return route.fulfill({status:503,json:{message:'Fixture unavailable'}});
          return route.fulfill({json:{answer:'Local reply',sources:[{href:'/services',label:'Services'},{href:'https://example.invalid',label:'External fixture'}]}});
        });
        await page.goto(base + '/');
        if (profile === 'returning') await page.reload();
        await page.locator('.liquid-primary').waitFor();
        check(!await page.locator(formerUI).count(),profile+' has no welcome DOM');
        check(await page.evaluate(()=>!document.querySelector('dialog[open],main[inert]') && !document.activeElement.closest('dialog')),profile+' has no initial focus capture');
        check(await page.locator('.liquid-primary').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight),profile+' has visible action');
        await page.keyboard.press('Tab');
        check(await page.locator('.studio-skip').evaluate(el=>el===document.activeElement),profile+' keeps normal first tab');
        await page.mouse.wheel(0,300);
        await page.waitForFunction(()=>scrollY>50);
        await page.locator('.liquid-primary').click();
        await page.waitForURL('**/contact');
        await page.goBack();
        await page.locator('.liquid-primary').waitFor();
        check(!await page.locator(formerUI).count(),profile+' stays direct on Back');
        await page.goto(base+'/services?intent=app');
        await page.locator('main h1').first().waitFor();
        check(!await page.locator(formerUI).count() && !await page.locator('#support-chat').count(),'no site-wide assistant');
        await page.goto(base+'/support');
        const open = page.getByRole('button',{name:'Ask the AI assistant'});
        await open.waitFor();
        check(!resources.some(url=>/prism-companion|prism-wave|StudioCanvas|SupportChat[-.]/i.test(url)), 'no tour or early chat downloads');
        check(!questions.length,'no automatic assistant call');
        await open.click();
        const input = page.getByLabel('Your question',{exact:true});
        await input.waitFor();
        await page.waitForFunction(()=>document.activeElement.id==='support-question');
        check(!questions.length,'opening does not send');
        await input.fill('What services do you offer?');
        await page.getByRole('button',{name:'Send question'}).click();
        await page.getByText('Local reply',{exact:true}).waitFor();
        check(questions.length===1 && questions[0].page==='/support','only an explicit send calls the endpoint');
        check(!await page.getByText('External fixture').count(),'sources restricted to public routes');
        await input.fill('One more question');
        await page.getByRole('button',{name:'Send question'}).click();
        await page.getByText(/I couldn’t answer/).waitFor();
        check(await input.inputValue()==='One more question','failed request keeps draft');
        await page.getByRole('button',{name:'Clear conversation'}).click();
        await page.keyboard.press('Escape');
        check(await open.evaluate(el=>el===document.activeElement) && !await input.count(),'dismiss returns focus and clears');
        check(!errors.length,errors.join('\n'));
      } finally { await context.close(); }
    }
    console.log('DIRECT_ENTRY_AND_SUPPORT_PASS', checks);
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
