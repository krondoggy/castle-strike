// Plays the opening of a Direct Strike battle with real clicks.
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
const html=await readFile(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url));
const server=http.createServer((_,res)=>res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html));
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url='http://127.0.0.1:'+server.address().port+'/';
try{
  for(const [name,width,height,touch] of [['desktop',1440,900],['phone',390,844,true]]){
    const errors=[],page=await browser.newPage({viewport:{width,height},hasTouch:!!touch,isMobile:!!touch});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(20000);
    const shot=async n=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/direct-'+name+'-'+n+'.png'});};
    const me=()=>page.evaluate(()=>{const l=castleStrike.state.muster.leaders[0];
      return {mines:l.goldMines,keep:l.keep,building:l.keepAt!==undefined,hero:l.heroChoice,troops:l.slots.filter(Boolean).length};});
    await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.getElementById('new').click());
    await page.waitForSelector('#briefing[open]');
    await page.click('#opening-orders [data-plan=settle]');
    await page.click('#begin');
    await page.click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state.muster.tick>0);
    assert.deepEqual(await me(),{mines:1,keep:1,building:false,hero:undefined,troops:1});
    await page.keyboard.press('b');
    await page.waitForTimeout(700);
    await shot('town');
    // Nothing from the old economy is left on screen.
    for(const id of ['#harvest [data-assign=lumber]','#sites [data-assign=lumber]','#sites [data-work=village]'])
      assert.ok(await page.isHidden(id),id);
    await page.keyboard.press('k');
    await page.waitForSelector('#gold-works');
    for(const id of ['#housing','#keep-panel .wood-stock','#siege-page'])assert.ok(await page.locator(id).first().isHidden(),id);
    assert.equal(await page.textContent('#total-yield'),'+55');
    assert.ok(await page.isDisabled('#build-mine'));
    await shot('mines');
    await page.evaluate(()=>{const s=castleStrike.state,l=s.muster.leaders[0];s.gold=l.gold=3000;l.mineAt=1;});
    await page.click('#build-mine');
    assert.equal((await me()).mines,2);
    await page.click('#keep-page');
    await page.click('#upgrade-keep');
    assert.ok((await me()).building);
    await page.keyboard.press('f');
    await page.waitForTimeout(500);
    await page.locator('#roster .hero-ready').click();
    await page.waitForSelector('#hero-choice[open]');
    await shot('hero');
    await page.click('#hero-claim');
    assert.ok((await me()).hero);
    await page.evaluate(()=>{for(let i=0;i<3;i++)castleStrike.game.update(15);});
    await page.waitForFunction(()=>castleStrike.state.muster.leaders[0].keep===2);
    await page.keyboard.press('v');
    await page.waitForTimeout(700);
    await shot('battle');
    assert.equal(await page.evaluate(()=>castleStrike.state.structures.length),4);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS direct strike '+name);
  }
}finally{
  await browser.close();
  server.close();
}
