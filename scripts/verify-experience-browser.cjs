/* Local published fixtures only. Exercise the joins between the otherwise isolated examples. */
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const base = process.env.CRYSTAL_QA_URL;
const engine = process.env.CRYSTAL_BROWSER_ENGINE || "chromium";
assert.match(base, /^http:\/\/127\.0\.0\.1:(5187|8084|18084)$/);
assert.ok(["chromium","firefox","webkit"].includes(engine));
const playwright = require(process.env.CRYSTAL_PLAYWRIGHT_MODULE);
const out = path.resolve(".codex-runtime/qa/experience", engine);
const report = { checks: [], errors: [], writes: [] };
function check(label, condition) { assert.ok(condition, label); report.checks.push(label); }
// Each full public document starts one privacy status read. Complete it before a
// subsequent hard navigation can cancel an in-flight request in WebKit.
async function visit(page, url) {
  const [privacy] = await Promise.all([
    page.waitForResponse(r=>r.url()===base+"/api/site/privacy/status"),
    url ? page.goto(url) : page.reload(),
  ]);
  assert.equal(privacy.status(),200);
  assert.equal(await privacy.finished(),null);
}
async function run() {
  const browser = await playwright[engine].launch(engine === "chromium" ? {executablePath: process.env.CRYSTAL_BROWSER_EXECUTABLE} : {});
  try {
    await fs.mkdir(out, {recursive: true});
    for (const [theme,width] of [["clean",1440],["fresh",768],["classic",320],["futuristic",1024],["summer-vibes",390]]) {
      const context = await browser.newContext({viewport:{width,height:900},reducedMotion:width<800?"reduce":"no-preference", hasTouch:true,serviceWorkers:"block"});
      await context.addCookies([{ name:"crystal_theme",value:theme,url:base }]);
      await context.route("**/*", r => {
        const q=r.request(),u=new URL(q.url());
        if (u.origin !== base) return r.abort();
        if (!["GET","HEAD"].includes(q.method())) {report.writes.push(u.pathname);return r.abort();}
        return r.continue();
      });
      const p=await context.newPage();
      p.setDefaultTimeout(14000);
      p.on("pageerror",e=>report.errors.push(e.message.slice(0,150)));
      p.on("response",r=>{ if (r.status()>=400) report.errors.push(new URL(r.url()).pathname+" "+r.status()); });
      const a=name=>p.getByRole("link",{name,exact:true});
      const button=name=>p.getByRole("button",{name,exact:true});
      const shots=async name=>{
        await p.evaluate(()=>document.fonts.ready);
        check(theme+" "+name+" fits",await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        if (width===1440||width===390) await p.screenshot({path:path.join(out,theme+"-"+name+".png")});
      };
      await visit(p,base+"/");
      await p.locator('.liquid-reveal-media .project-artwork-retry [aria-busy="false"] img').evaluate(el=>el.decode());
      await p.locator(".liquid-primary").waitFor();
      check(theme+" quiet opening",await p.locator(".prism-tour,.prism-companion,dialog[open]").count()===0);
      await shots("opening");
      await p.locator("#services-title").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
      check(theme+" each example has its own destination", new Set(await p.locator(".home-try").evaluateAll(ls=>ls.map(el=>el.href))).size===3);
      await shots("choices");
      await a("Run a print studio").click();
      await button("Approve proof 1").waitFor();
      check(theme+" system goes to print queue", new URL(p.url()).pathname==="/examples/workflow");
      await visit(p,base+"/portfolio");
      const compare=button("Compare desktop and phone").first();
      if (width === 320) {
        await p.setViewportSize({width,height:620});
        await compare.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      }
      await compare.press("Enter");
      await p.locator(".project-pair .pair-phone img").first().evaluate(el=>el.decode());
      check(theme+" actual screen pair", await compare.getAttribute("aria-pressed")==="true" &&
        await p.locator(".project-pair").first().evaluate(el=>new Set(Array.from(el.querySelectorAll("img"),i=>i.src)).size===2));
      check(theme+" comparison is visible from its switch", await p.locator(".project-pair").first().evaluate(el=>{
        const box=el.getBoundingClientRect(), top=document.querySelector(".studio-header").getBoundingClientRect().bottom;
        return Math.min(box.bottom,innerHeight)-Math.max(top,box.top) >= Math.min(100,box.height*.6);
      }));
      await shots("work");
      if (width === 320) await p.setViewportSize({width,height:900});
      await compare.press("Space");
      check(theme+" comparison reverses",await compare.getAttribute("aria-pressed")==="false" && !await p.locator(".project-pair").count());
      await visit(p,base+"/services/websites");
      await p.locator(".journey-plate .pair-phone img").evaluate(img=>img.decode());
      await shots("web-design");
      await visit(p,base+"/");
      await a("Try a website design").click();
      await button("Gallery").press("Enter");
      await button("Sea").press("Space");
      await button("Add notes to enquiry").click();
      const field=p.locator("#message");
      await field.waitFor();
      const draft=await field.inputValue();
      check(theme+" real choice in brief", /gallery layout and sea palette/i.test(draft));
      await p.getByRole("link",{name:/Edit your design/}).click();
      await button("Ink").press("Enter");
      await button("Update design notes").click();
      await field.waitFor();
      const revised=await field.inputValue();
      check(theme+" deliberate edit", /gallery layout and ink palette/i.test(revised)&&!revised.includes("sea palette"));
      await field.fill("Private QA text\n"+revised);
      await field.blur();
      await p.locator(".studio-header a[href='/']").first().click();
      const back=p.locator(".studio-header").getByRole("link",{name:"Return to draft"});
      check(theme+" visible draft icon follows header contrast",await back.evaluate(el=>getComputedStyle(el).color===getComputedStyle(el.querySelector("svg")).color));
      await back.tap();
      check(theme+" visit-only return",await field.inputValue()==="Private QA text\n"+revised);
      await shots("draft");
      check(theme+" no personal text in storage or address",await p.evaluate(()=>![location.href, JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join("").includes("Private QA text")));
      await visit(p);
      check(theme+" reload clears draft",await field.inputValue()==="" && await p.locator(".studio-header").getByRole("link",{name:"Start a project"}).isVisible());
      if (width===1440 || width===390) {
        await visit(p,base+"/services");
        await p.selectOption("#packageSelection","Basic");
        await p.locator("#service-choices button").nth(1).click();
        await p.getByRole("link",{name:/Explore customer apps/}).waitFor();
        await back.click();
        check(theme+" browsing apps preserves a plan-only draft",await p.locator("#intent [aria-pressed=true]").innerText()==="Website" &&
          (await p.locator(".enquiry-aside").innerText()).includes("349.99"));
        await visit(p,base+"/contact?intent=support&topic=update");
        await p.waitForFunction(()=>document.querySelector("#supportTopic")?.value==="update");
        await p.locator(".studio-header a[href='/']").first().click();
        await a("Try a website design").click();
        await p.locator(".website-preview a[href='/contact']").waitFor();
        await back.click();
        check(theme+" browsing preserves a topic-only draft",await p.inputValue("#supportTopic")==="update");
      }
      await context.close();
    }
    // Optional dynamic imports must never replace the brief with a route-level error.
    for (const chunk of ["SampleArtwork", "WebsitePreview"]) {
      const context=await browser.newContext({viewport:{width:360,height:740},reducedMotion:"reduce",hasTouch:true,serviceWorkers:"block"});
      let blocked=0;
      await context.route("**/*",r=>{
        const q=r.request(),u=new URL(q.url());
        if(u.origin!==base || q.method()!=="GET"){report.writes.push(u.pathname);return r.abort();}
        if (u.pathname.includes("/"+chunk+"-") || u.pathname.endsWith("/"+chunk+".tsx")) {
          blocked++;return r.abort();
        }
        return r.continue();
      });
      const p=await context.newPage();
      p.setDefaultTimeout(15000);
      p.on("pageerror",e=>report.errors.push(e.message.slice(0,150)));
      await visit(p,base+"/services");
      const plan=p.locator("#packageSelection");
      await plan.selectOption("Basic");
      if(chunk==="SampleArtwork") {
        await p.getByText("Illustration unavailable").waitFor();
        await p.locator("#service-choices button").nth(2).tap();
        await p.locator('.service-example a[href="/examples/workflow"]').waitFor();
        await p.locator("#service-choices button").first().tap();
        check("Missing illustration keeps the plan usable",blocked>0 && await plan.inputValue()==="Basic");
        await p.locator(".service-example a").tap();
        await p.getByRole("button",{name:"Workshops",exact:true}).tap();
        await p.locator(".website-preview .design-actions button").tap();
        check("Failed artwork preserves notes without a paid extra",/booking request/.test(await p.inputValue("#message")) &&
          !await p.locator(".enquiry-scope label").filter({hasText:"Advanced booking form"}).locator("input").isChecked());
        await visit(p,base+"/services/apps");
        await p.locator(".journey-plate .sample-art-unavailable").waitFor();
        check("Missing artwork preserves detail links",await p.locator('.journey-plate[href*="/examples/booking"]').isVisible());
      } else {
        await p.locator(".service-example a").tap();
        await p.getByRole("button",{name:"Back to your brief"}).tap();
        check("A failed design preview returns to the saved package",blocked>0 && await plan.inputValue()==="Basic");
      }
      await context.close();
    }
    assert.deepEqual(report.writes,[]);
    assert.deepEqual(report.errors,[]);
    console.log("EXPERIENCE_PASS",engine,report.checks.length);
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out,"report.json"),JSON.stringify(report,null,2));
  }
}
run().catch(e=>{console.error(e.message.slice(0,360), e.stack.split("\n").filter(line=>line.includes(".cjs:")).slice(0,2));process.exitCode=1;});
