// A hero levels up, the player picks abilities, the hero casts them unaided.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import { WAVE } from '../skirmish/lineup.js';
import { XP_THRESHOLDS } from '../skirmish/lane-training.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  for(const [width,height,touch] of [[1366,800,false],[1024,768,false],[390,844,true],[320,667,true],[740,360,true]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(15000);
    const shot=async name=>{
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/levelup-'+name+'-'+width+'.png'});
    };
    const leader=()=>page.evaluate(()=>{
      const {spellRanks,build}=castleStrike.state.muster.leaders[0];
      return {ranks:spellRanks||[0,0,0,0],ultimate:build?.[2]||0};
    });
    const level=n=>page.evaluate(xp=>{castleStrike.state.muster.leaders[0].heroXp=xp;},XP_THRESHOLDS[n-1]);
    const fits=()=>page.locator('.tray-pick').evaluate(p=>{
      const r=p.getBoundingClientRect(),f=document.getElementById('field').getBoundingClientRect();
      return r.left>=0&&r.right<=innerWidth&&r.bottom<=f.bottom&&
        [...p.querySelectorAll('.tray-row button')].every(b=>b.scrollWidth<=b.clientWidth+1);
    });
    await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.click('#menu [data-faction=alliance]');
    if(await page.isHidden('#new'))await page.click('#custom summary');
    await page.click('#menu [data-size="1"]');
    await page.selectOption('#foe1','horde');
    await page.click('#new');await page.click('#begin');await page.click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState);
    await page.evaluate(wave=>{
      const {game:g,state:s}=castleStrike;
      for(let n=0;n<5&&s.wave<5;n++)g.update(Math.min(wave,5*wave-s.muster.tick)/10);
      if(!g.command({type:'hero',id:'cassian'}).ok)throw Error('Missing hero');
      castleStrike.battlefield.view(false,false,false,0);
    },WAVE);
    // Level 1 already owes a choice, and a new level opens the tray again.
    await page.waitForSelector('.tray-pick:visible');
    assert.equal(await page.locator('[data-pick]').count(),4);
    await page.click('.tray-later');
    await page.waitForSelector('.tray-call:visible');
    await level(2);
    await page.waitForSelector('.tray-pick:visible');
    assert.match(await page.textContent('.tray-pick header'),/Level 2.*Choose 2 abilities/);
    await shot('choose');
    assert.ok(await fits(),'Tray must fit the battlefield');
    if(touch){
      await page.tap('[data-pick="0"]');
      assert.deepEqual((await leader()).ranks,[0,0,0,0],'The first tap only explains');
      assert.match(await page.textContent('.tray-detail'),/Iron wedge.*Tap again to learn/i);
      await page.tap('[data-pick="0"]');
    }else{
      await page.hover('[data-pick="0"]');
      assert.match(await page.textContent('.tray-detail'),/Iron wedge/i);
      await page.waitForTimeout(950);
      await page.keyboard.press('q');
    }
    assert.deepEqual((await leader()).ranks,[1,0,0,0]);
    // A second rank needs level 3, so the tile refuses and says why.
    if(touch)await page.tap('[data-pick="0"]',{force:true});else await page.keyboard.press('q');
    assert.deepEqual((await leader()).ranks,[1,0,0,0]);
    assert.match(await page.textContent('.tray-detail'),/level 3/);
    await level(5);
    await page.waitForFunction(()=>document.querySelectorAll('[data-pick]').length===6);
    assert.ok(await fits(),'Ultimates must fit the battlefield');
    await shot('ultimate');
    const pick=async i=>{if(touch)await page.tap('[data-pick="'+i+'"]');await page.click('[data-pick="'+i+'"]');};
    await pick(5);
    assert.equal((await leader()).ultimate,2);
    assert.equal(await page.locator('[data-pick]').count(),4,'Only one ultimate may be chosen');
    for(const i of [1,2,3])await pick(i);
    assert.deepEqual((await leader()).ranks,[1,1,1,1]);
    await page.waitForSelector('.tray-pick',{state:'hidden'});
    assert.equal(await page.locator('.tray-auto [data-spell]').count(),5);
    // No order is sent from here on. The hero casts by itself.
    const orders=await page.evaluate(()=>castleStrike.state.muster.log?.length);
    await page.waitForFunction(()=>{
      const {game:g,state:s}=castleStrike;
      if(!s.muster.interlude)g.update(1);
      const hero=s.units.find(u=>u.heroStage&&u.commander===0&&u.hp>0);
      return hero?.laneSpells&&['q','w','e'].some(k=>hero.laneSpells[k]>s.muster.tick);
    },null,{polling:60,timeout:40000});
    await page.waitForFunction(()=>[...document.querySelectorAll('.tray-auto [data-spell]')]
      .some(n=>parseInt(n.style.getPropertyValue('--wait'))>0));
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.log?.length),orders);
    await shot('auto');
    assert.deepEqual(errors,[]);
    console.log(width+'px · level-up tray, picks and automatic casts passed');
    await page.close();
  }
}finally{await browser.close();}
