// Run from the project root against source. CASTLE_SCREENSHOTS=1 saves the
// Keep panels to test-results, and PLAYWRIGHT_MODULE can name a local install.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ARMIES, FACTION } from '../skirmish/armies.js';
import { TRADITIONS } from '../skirmish/traditions.js';

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:'playwright');
const dir=await mkdtemp(path.join(tmpdir(),'castle-kingdoms-'));
process.env.ARENA_FILE=path.join(dir,'profiles.json');
process.env.PORT='0';
const {server}=await import('../../../scripts/serve.mjs');
if(!server.listening)await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/games/castlestrike/skirmish/';
let browser;

async function check(width,height,touch){
  const page=await browser.newPage({
    viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',
  });
  const errors=[],portraits=new Set();
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
  const click=selector=>touch?page.tap(selector):page.click(selector);
  const ready=()=>page.waitForFunction(()=>window.castleStrike?.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
  const choice=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].tradition);
  const buttons=page.locator('#traditions button[data-tradition]');
  const fits=async selectors=>{
    const clipped=await page.locator(selectors).evaluateAll(items=>items.filter(el=>{
      const r=el.getBoundingClientRect();
      return r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1;
    }).map(el=>el.id||el.outerHTML.slice(0,80)));
    assert.deepEqual(clipped,[],'Clipped controls at '+width+'px: '+clipped.join(', '));
  };
  await page.goto(url);
  await page.waitForFunction(()=>window.castleStrike);
  await page.evaluate(()=>document.fonts.ready);
  await click('#menu .help');
  await click('#kingdom-guide summary');
  for(const f of FACTION){
    await click('[data-kingdom="'+f+'"]');
    const text=await page.textContent('#guide-factions section');
    const [battle,economy]=TRADITIONS[f];
    assert.ok(text.includes(battle.name),battle.name);
    assert.ok(!text.includes(economy.name),economy.name);
    await fits('#guide-factions,#guide-factions button');
  }
  if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/kingdoms-'+width+'-guide.png'});
  await click('#guide .close');
  // Reuse the same renderer and Keep dialog across all six factions.
  for(const [i,faction] of FACTION.entries()){
    const [battle,economy]=TRADITIONS[faction];
    const shot=async label=>{
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({
        path:'test-results/kingdoms-'+width+'-'+faction+'-'+label+'.png',
      });
    };
    const open=async level=>{
      await page.keyboard.press('k');
      await page.waitForSelector('#keep-panel[open]');
      assert.equal(await page.getAttribute('#keep-panel','data-house'),faction);
      assert.equal(await page.textContent('#keep-house'),ARMIES[faction].name);
      const crest=page.locator('#keep-panel .crest canvas');
      assert.equal(await crest.getAttribute('data-level'),String(level));
      assert.equal(await crest.getAttribute('data-faction'),faction);
      const art=await crest.evaluate(canvas=>canvas.toDataURL());
      assert.ok(!portraits.has(art),'Repeated Keep art for '+faction+' tier '+level);
      portraits.add(art);
      assert.ok(await page.isVisible('#gold-works'));
      for(const id of ['#town-name','#town-yield'])assert.ok(await page.locator(id).evaluate(el=>el.hidden));
      const [bridge,total]=await page.locator('#gold-works').evaluate(el=>
        ['#bridge-yield','#total-yield'].map(id=>el.querySelector(id).textContent));
      assert.equal(total,bridge==='+5'?'+55':'+50');
      await click('#tradition-page');
      assert.equal(await page.getAttribute('#tradition-page','aria-pressed'),'true');
      assert.ok(await page.isVisible('#traditions'));
      assert.ok(await page.isHidden('#crew')&&await page.isHidden('#expansion'));
      assert.equal(await buttons.count(),0);
      assert.equal(await page.locator('#traditions article').count(),1);
      const text=await page.textContent('#traditions');
      assert.ok(text.includes(battle.name),battle.name);
      assert.ok(!text.includes(economy.name),economy.name);
      assert.match(text,level===1?/Activates automatically at Keep II/:/Active on every new march/);
      assert.equal(await choice(),level===1?undefined:battle.id);
      await fits('#keep-panel,#keep-pages,#keep-pages button,#keep-panel .building-content,#traditions,#traditions button');
    };
    const upgrade=async tier=>{
      await click('#keep-page');
      assert.ok(await page.isHidden('#traditions')&&await page.isVisible('#expansion'));
      await click('#upgrade-keep');
      await page.waitForSelector('#keep-panel',{state:'hidden'});
      await page.evaluate(()=>{
        const {game,state}=castleStrike,l=state.muster.leaders[0];
        if(!l.keepAt)throw Error('Keep upgrade was not scheduled.');
        for(let i=0;i<3;i++)game.update(15);
      });
      await page.waitForFunction(tier=>castleStrike.state.muster.leaders[0].keep===tier,tier);
    };
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu .standards [data-faction="'+faction+'"]');
    await click('#new');
    if(i)await click('#confirm #accept');
    await click('#opening-orders [data-plan=manual]');
    await click('#begin');await click('#pregame-start');
    await ready();
    await page.evaluate(()=>{
      const {state}=castleStrike,l=state.muster.leaders[0];
      state.gold=l.gold=2500;
      if(!l.goldV2)throw Error('Expected the current economy.');
    });
    await open(1);
    await shot('preview');
    await upgrade(2);
    await open(2);
    await shot('active');
    await upgrade(3);
    await open(3);
    await click('#keep-panel .close');
    await click('#home');
    assert.deepEqual(errors,[]);
  }
  await page.close();
  console.log('Passed '+width+'×'+height+' Keep tiers and battle traditions for '+FACTION.length+' factions.');
}

try{
  browser=await chromium.launch({
    headless:true,
    ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
    args:['--disable-webgl','--mute-audio'],
  });
  await check(1366,768,false);
  await check(375,667,true);
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
}
