// The countdown and instructions before a new battle.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:'playwright');
const browser=await chromium.launch({
  headless:true,
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
// Chrome sometimes drops localStorage across a reload of a file:// page, so
// this is served over http like the real site.
const html=await readFile(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url));
const server=http.createServer((_,res)=>res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html));
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url='http://127.0.0.1:'+server.address().port+'/';
const count=page=>page.locator('#pregame-clock').textContent().then(Number);
const tick=page=>page.evaluate(()=>castleStrike.state.muster.tick);
// The button sits in a folded section of the menu.
const resume=page=>page.evaluate(()=>document.getElementById('continue').click());
try{
  for(const [name,width,height,touch] of [['desktop',1440,900],['phone',390,844,true],['small-phone',320,568,true],['landscape',844,390,true]]){
    const errors=[];
    const page=await browser.newPage({viewport:{width,height},hasTouch:!!touch,isMobile:!!touch});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
    await page.goto(url);
    page.setDefaultTimeout(20000);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.getElementById('new').click());
    await page.waitForSelector('#briefing[open]');
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/briefing-'+name+'.png'});
    await page.click('#begin');
    await page.waitForSelector('#pregame[open]');
    const first=await count(page);
    assert.ok(first>25&&first<=30);
    await page.waitForFunction(first=>Number(document.getElementById('pregame-clock').textContent)<first,first);
    // Nothing runs and nothing can be bought behind the instructions.
    await page.keyboard.press('k');
    assert.equal(await tick(page),0);
    assert.ok(await page.isHidden('#keep-panel'));
    assert.equal(await page.textContent('#clock-label'),'Battle in');
    const fit=await page.locator('#pregame').evaluate(el=>{
      const box=el.getBoundingClientRect(),button=document.getElementById('pregame-start').getBoundingClientRect();
      return {wide:el.scrollWidth<=el.clientWidth,tall:el.scrollHeight<=el.clientHeight,inside:box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight,
        button:button.bottom<=innerHeight};
    });
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/pregame-'+name+'.png'});
    assert.deepEqual(fit,{wide:true,tall:true,inside:true,button:true},name);
    if(name==='desktop'){
      // A reload before the start brings the countdown back.
      await page.reload();
      await page.waitForFunction(()=>window.castleStrike?.game);
      await resume(page);
      await page.waitForSelector('#pregame[open]');
      assert.equal(await tick(page),0);
      await page.keyboard.press('Escape');
    }else if(name==='phone'){
      // Left alone, the battle starts by itself.
      await page.waitForSelector('#pregame',{state:'hidden',timeout:50000});
    }else await page.click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state.muster.tick>0);
    assert.equal(await page.textContent('#clock-label'),'First wave');
    // The separate pregame hold does not consume the opening wave timer.
    assert.match(await page.textContent('#pregame-march-note'),/35 seconds/);
    assert.ok(await tick(page)<100);
    assert.ok(await page.evaluate(()=>castleStrike.game.command({type:'mine'}).ok));
    if(name==='desktop'){
      // A battle already under way resumes without the instructions.
      await page.click('#home');
      await resume(page);
      const before=await tick(page);
      await page.waitForFunction(n=>castleStrike.state.muster.tick>n,before);
      assert.ok(await page.isHidden('#pregame'));
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(name+' '+width+'x'+height+' counted down and started.');
  }
}finally{await browser.close();server.close();}
