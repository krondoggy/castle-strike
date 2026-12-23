// Exercise the exact files shipped to Pages, including its project path.
import assert from 'node:assert/strict';
import path from 'node:path';
import {readdir} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../../../dist/site/',import.meta.url));
const base='https://example.test/Clickstrike/';
const game='games/castlestrike/skirmish/';
const files=(await readdir(root,{recursive:true})).map(file=>file.replaceAll('\\','/'));
for(const file of files){
  assert.ok(!/\/tests\/|\/game\.js$|\/duel\.js$|\/app\.js$|\/music\/|\.mp3$/.test(file),file);
}
assert.deepEqual(files.filter(f=>f.startsWith('games/clickstrike/')),['games/clickstrike/index.html']);
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE):'playwright');
const browser=await chromium.launch({
  headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const serve=async route=>{
    const url=route.request().url();
    if(url.startsWith(base)){
      const name=decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length));
      const file=name===''||name.endsWith('/')?name+'index.html':name;
      if(files.includes(file))return route.fulfill({path:path.join(root,file)});
    }
    errors.push(url);
    return route.abort();
  };
  await page.route('**/*',serve);
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
  phone.on('pageerror',e=>errors.push(e.message));
  await phone.route('**/*',serve);
  await checkTouchAudio(phone);
  await checkMenuPull(phone);
  await phone.close();

  for(const alias of ['','games/clickstrike/','games/castlestrike/',game+'duel.html']){
    await page.goto(base+alias+'?mode=frontier#play',{waitUntil:'commit'});
    await page.waitForURL(base+game+'?mode=frontier#play');
    await page.waitForFunction(()=>!!window.castleStrike);
    assert.equal(await page.locator('#modes').count(),0);
    assert.equal(await page.getAttribute('body','data-mode'),'frontier');
    if(!await page.isVisible('#new')){
      // Online leads on a first visit. The menu remembers the AI tab.
      assert.equal(await page.getAttribute('#mode-online','aria-selected'),'true');
      assert.ok(await page.isVisible('#invite'));
      assert.ok(await page.isHidden('#online'));
      assert.ok(await page.isHidden('#hall'));
      await page.click('#mode-ai');
    }
    assert.ok(await page.isVisible('#new'));
  }
  for(const suffix of ['','?mode=skirmish']){
    await page.goto(base+game+suffix);
    await page.waitForFunction(()=>!!window.castleStrike);
    assert.equal(await page.locator('#modes').count(),0);
    assert.equal(await page.textContent('#new'),'New 3v3 battle');
  }
  await page.click('#menu .preferences');
  assert.equal(await page.inputValue('#graphics'),'auto');
  await page.selectOption('#graphics','performance');
  await page.click('#effects-panel .gold');
  for(const size of [1,3,2]){
    await page.click('#menu [data-size="'+size+'"]');
    assert.equal(await page.isVisible('#ally1'),size>=2);
    assert.equal(await page.isVisible('#ally2'),size===3);
    assert.match(await page.textContent('#new'),new RegExp(size+'v'+size));
  }
  // Keep the same rival through resume and the six rematches. Auto can
  // legitimately load a new Keep and two building sites into the shadow map.
  await page.selectOption('#foe1','horde');
  await page.click('#new');
  await page.click('#briefing[open] #begin');await page.click('#pregame-start');
  await page.waitForFunction(()=>castleStrike.battlefield?.renderedState);
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.teamSize),2);
  assert.equal(await page.evaluate(()=>castleStrike.battlefield.camps.filter(c=>c.visible).length),4);
  assert.equal(await page.locator('.side small span').count(),4);
  assert.equal(await page.evaluate(()=>castleStrike.battlefield.quality),'low');
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].peasants.length),0);
  await page.click('#keep');
  await page.click('[data-hire=gold]');
  assert.equal(await page.textContent('#gold-count'),'1');
  await page.click('#build-house');
  assert.equal(await page.textContent('#used-places'),'1 / 20');
  assert.ok(await page.evaluate(()=>getComputedStyle(document.querySelector('.work-yard'),'::before').backgroundImage.includes('keep-workers-')));
  await page.click('#keep-panel .close');
  await page.click('#home');
  await page.reload();
  await page.click('#menu .preferences');
  assert.equal(await page.inputValue('#graphics'),'performance');
  await page.selectOption('#graphics','high');
  await page.click('#effects-panel .gold');
  await page.click('#continue');
  await page.waitForFunction(()=>castleStrike.battlefield?.renderedState);
  assert.ok(await page.isHidden('#briefing'));
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.teamSize),2);
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].peasants.length),1);
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].houses),2);
  assert.equal(await page.evaluate(()=>castleStrike.battlefield.quality),'high');
  await page.click('#home');
  await page.click('#menu .preferences');
  await page.selectOption('#graphics','auto');
  await page.click('#effects-panel .gold');
  await page.click('#continue');
  assert.equal(await page.evaluate(()=>castleStrike.battlefield.budget.mode),'auto');
  // Reuse the same page and renderer. Compare identical opening views after
  // the assets have warmed up, and check that old match snapshots can die.
  const client=await page.context().newCDPSession(page);
  const snapshots=[];
  await page.evaluate(()=>{window.oldMatches=[];});
  for(let i=0;i<6;i++){
    await page.evaluate(()=>{
      oldMatches.push(new WeakRef(castleStrike.state));
      document.getElementById('home').click();
      document.querySelector('#menu [data-size="1"]').click();
      for(const id of ['new','accept'])document.getElementById(id).click();
    });
    await page.click('#briefing[open] #begin');await page.click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state!==oldMatches.at(-1).deref()&&
      castleStrike.battlefield.lastState===castleStrike.state);
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.teamSize),1);
    assert.equal(await page.evaluate(()=>castleStrike.battlefield.camps.filter(c=>c.visible).length),2);
    assert.equal(await page.locator('.side small span').count(),2);
    await client.send('HeapProfiler.collectGarbage');
    const sample=await page.evaluate(()=>{
      const f=castleStrike.battlefield;
      const campModels=[];
      for(const camp of f.camps)camp.traverseVisible(mesh=>{
        if(mesh.isMesh&&mesh.castShadow)campModels.push(mesh.geometry.id);
      });
      return {rival:castleStrike.state.enemyFaction,campModels,
        canvases:document.querySelectorAll('canvas').length,flags:f.flags.length,
        listeners:f.listeners.length,...f.renderer.info.memory};
    });
    assert.equal(sample.rival,'horde');
    assert.ok(sample.campModels.length>0,'identical rematches must reuse the visible camp models');
    const {usedSize}=await client.send('Runtime.getHeapUsage');
    snapshots.push({...sample,heapMiB:Math.round(usedSize/1048576*10)/10});
    if(i===0)continue;
    const {heapMiB,...baseline}=snapshots[0];
    assert.deepEqual(sample,baseline,'opening scene resources should plateau');
  }
  await client.send('HeapProfiler.collectGarbage');
  const retained=await page.evaluate(()=>oldMatches.filter(ref=>ref.deref()).length);
  console.log('Rematches',snapshots[0],snapshots.at(-1),'retained states',retained);
  assert.equal(retained,0,'old matches must be reclaimable');
  assert.deepEqual(errors,[]);
  console.log('Pages redirects, Frontier-only menu, assets, hire, houses and resume passed.');
}finally{
  await browser.close();
}

async function checkTouchAudio(page){
  // Keep Chrome's real mixer and recording decoders. Model a rejected first
  // gesture and WebKit's interrupted state, which Chrome doesn't expose.
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'audioSession',{value:{type:'auto'}});
    window.gate={state:'suspended',allow:false,attempts:[],contexts:0};
    window.AudioContext=class extends AudioContext {
      constructor(...args){super(...args);gate.contexts++;}
      get state(){return gate.state||super.state;}
      async resume(){
        const event=window.event?.type;
        gate.attempts.push(event);
        if(!gate.allow||!['touchend','pointerup','click'].includes(event))throw new DOMException('Tap required','NotAllowedError');
        await super.resume();
        gate.state=null;
      }
    };
  });
  await page.goto(base+game);
  await page.waitForFunction(()=>!!window.castleStrike);
  assert.equal(await page.evaluate(()=>gate.contexts),0);
  await page.tap('#menu .preferences');
  assert.equal(await page.evaluate(()=>castleStrike.audio.context.state),'suspended');
  assert.ok(await page.evaluate(()=>gate.attempts.includes('touchend')),'touch release must request audio');
  assert.ok(await page.evaluate(()=>!gate.attempts.includes('pointerdown')),'touch contact is too early');
  await page.evaluate(async()=>{
    const audio=castleStrike.audio;
    await audio.effectsReady;
    window.meter=audio.context.createAnalyser();
    audio.limiter.connect(meter);
    gate.allow=true;
  });
  const hearPreview=async()=>{
    await page.tap('#listen');
    await page.waitForFunction(()=>{
      const samples=new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      const audio=castleStrike.audio;
      return audio.context.state==='running'&&audio.voices.size>0&&samples.some(x=>Math.abs(x)>.005);
    },null,{timeout:4000});
  };
  await hearPreview();
  assert.ok(await page.evaluate(()=>castleStrike.audio.score.voices.size>0));
  await page.locator('#music-volume').fill('0');
  assert.equal(await page.textContent('#music-percent'),'Off');
  assert.equal(await page.evaluate(()=>castleStrike.audio.score.voices.size),0);
  assert.ok(await page.evaluate(()=>castleStrike.audio.enabled));
  await page.locator('#music-volume').fill('35');
  assert.equal(await page.evaluate(()=>navigator.audioSession.type),'playback');
  await page.evaluate(async()=>{
    const audio=castleStrike.audio;
    audio.stopPreview();
    gate.state='interrupted';
    await audio.context.suspend();
    audio.setActivity({hidden:true});
  });
  assert.equal(await page.evaluate(()=>navigator.audioSession.type),'auto');
  await page.evaluate(()=>castleStrike.audio.setActivity({hidden:false}));
  // This button has no audio handler. Recovery must work outside Preview too.
  await page.tap('#effects-panel .gold');
  await page.waitForFunction(()=>castleStrike.audio.context.state==='running',null,{timeout:4000});
  await page.tap('#menu .preferences');
  await hearPreview();
  assert.ok(await page.evaluate(()=>castleStrike.audio.score.voices.size>0));
  await page.tap('#effects-panel .gold');
  await page.tap('#menu .sound');
  await page.waitForFunction(()=>castleStrike.audio.context.state==='suspended');
  await page.tap('#menu .preferences');
  assert.ok(await page.isDisabled('#listen'));
  assert.equal(await page.evaluate(()=>navigator.audioSession.type),'auto');
  await page.tap('#effects-panel .gold');
  await page.tap('#menu .sound');
  await page.waitForFunction(()=>castleStrike.audio.context.state==='running');
  assert.equal(await page.evaluate(()=>gate.contexts),1);
  console.log('Touch sound, live score, independent music volume, interrupted playback and mute passed.');
}

// Phones let the menu be pulled past its edges. The waiting battle must not
// show through, but it has to come back for replays and once the menu closes.
async function checkMenuPull(page){
  const state=await page.evaluate(()=>{
    const menu=document.getElementById('menu'),arena=document.getElementById('arena');
    const seen=()=>[arena,...arena.querySelectorAll('*')].filter(e=>getComputedStyle(e).visibility==='visible').length;
    const result={menu:seen(),pull:getComputedStyle(menu).overscrollBehaviorY,page:getComputedStyle(document.documentElement).overscrollBehaviorY};
    document.body.classList.add('replaying');
    result.replay=seen();
    document.body.classList.remove('replaying');
    menu.hidden=true;
    result.battle=seen();
    menu.hidden=false;
    return result;
  });
  assert.equal(state.menu,0,'The battle shows behind the menu.');
  assert.deepEqual([state.pull,state.page],['none','none']);
  assert.ok(state.replay>0&&state.battle>0);
}
