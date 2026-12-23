import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {LEGENDS} from '../src/legends.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  for(const [width,height] of [[1366,768],[375,667]]){
    const touch=width<500;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    const click=sel=>touch?page.tap(sel):page.click(sel);
    const snap=async k=>{if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/campaign-'+k+'-'+width+'.png'});};
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.fonts.ready);
    await snap('start');
    await click('#menu [data-faction=undead]');
    await click('#local-ladder');
    assert.equal(await page.locator('#climb-tiers button:disabled').count(),5);
    await snap('ladder');
    await click('#climb-play');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state?.muster.campaign===0);
    assert.equal(await page.evaluate(()=>castleStrike.state.faction),'undead');
    await click('#home');
    await page.reload();
    await click('#continue');
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.campaign),0);
    // Force only the end condition to exercise result, promotion and replay.
    await page.evaluate(()=>{castleStrike.state.structures.find(t=>t.kind==='castle'&&t.team==='enemy').hp=0;});
    await page.waitForSelector('#result[open]');
    assert.match(await page.textContent('#reason'),/Knight unlocked/);
    await click('#rematch');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state?.muster.campaign===1);
    await page.evaluate(()=>{castleStrike.state.structures.find(t=>t.kind==='castle'&&t.team==='player').hp=0;});
    await click('#result[open] #back');
    await click('#local-ladder');
    assert.equal(await page.locator('#climb-tiers button:disabled').count(),4);
    await click('#climb .close');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="3"]');await click('#new');await click('#begin');await click('#pregame-start');
    await click('#score-toggle');
    await page.selectOption('#war-council [data-ally="1"]','siege');
    await page.selectOption('#war-council [data-ally="2"]','guard');
    assert.deepEqual(await page.evaluate(()=>castleStrike.state.muster.leaders.slice(1,3).map(l=>l.request.id)),['siege','guard']);
    await snap('council');await click('#scores .close');
    await page.evaluate(()=>{
      const {state:s,game:g}=castleStrike,l=s.muster.leaders[0];
      l.gold=s.gold=6000;l.lumber=2000;
      for(let j=0;j<2;j++)if(!g.command({type:'keep'}).ok)throw Error('Keep III unavailable');
    });
    await click('#roster [data-unit=titan]');await click('#board [data-cell="48"]');
    await click('#roster [data-unit=titan]');
    await page.waitForSelector('#inspection:not([hidden])');
    assert.ok(await page.isHidden('#rank'));
    assert.ok(await page.locator('#inspect-stats').evaluate(el=>
      el.querySelector('.attributes').getBoundingClientRect().right<=el.getBoundingClientRect().right));
    await snap('engine');
    await click('#inspection');
    for(const d of Object.values(LEGENDS)){
      await click('#book-tabs [data-tab='+d.faction+']');
      await click('#book-units [data-entry='+d.id+']');
      assert.ok((await page.textContent('#book-entry')).includes(d.name));
      await click('#book-entry [data-move="0"]');
    }
    await snap('guide');await click('#codex .close');
    await click('#home');await page.reload();await click('#continue');
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].slots[48].id),'titan');
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[1].request.id),'siege');
    // Exercise the late bridge HUD without waiting twenty real minutes.
    await page.evaluate(()=>{
      const {state:s}=castleStrike;
      s.time=1200;s.wave=34;s.muster.tick=12000;s.control=1;
    });
    await page.waitForFunction(()=>document.querySelector('#owner').textContent.includes('Allied guns'));
    await page.evaluate(()=>{castleStrike.state.control=-1;});
    await page.waitForFunction(()=>document.querySelector('#owner').textContent.includes('Enemy guns'));
    assert.deepEqual(errors,[]);
    await page.close();console.log(width+'x'+height+' ladder, promotion, loss, resume, council, recruitment and six previews passed');
  }
}finally{await browser.close();}
