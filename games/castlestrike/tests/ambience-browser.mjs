// Listens to the built game: the sky clock, its sounds, and every control on
// the menu and in battle. Run npm run test:ambience.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-webgl'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
// Serve the file. Chromium can lose recent saves when a file: page reloads.
const html=await readFile(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url));
const server=createServer((_,response)=>response.setHeader('Content-Type','text/html').end(html));
await new Promise(ready=>server.listen(0,'127.0.0.1',ready));
const url='http://127.0.0.1:'+server.address().port+'/';
try{
  for(const phone of [false,true]){
    const context=await browser.newContext(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{if(!localStorage.getItem('frontier-menu-mode'))localStorage.setItem('frontier-menu-mode','ai');});
    await page.goto(url);
    // The very first press wakes the device and is still heard.
    const first=page.locator('#menu .preferences').first();
    await (phone?first.tap():first.click());
    await page.waitForFunction(()=>castleStrike.audio.context?.state==='running'&&castleStrike.audio.presses>0);
    await page.evaluate(()=>castleStrike.audio.preloadEffects());
    assert.equal(await page.inputValue('#nature-volume'),'60');
    await page.keyboard.press('Escape');
    // Press every enabled control that is showing. Each must be heard once.
    const sweep=root=>page.evaluate(async root=>{
      const silent=[],twice=[],heard=[],audio=castleStrike.audio;
      const showing=el=>el.checkVisibility?.({visibilityProperty:true})&&!el.disabled;
      const list=[...document.querySelectorAll(root+' :is(button,[role=button],summary)')].filter(showing);
      for(const el of list){
        if(!el.isConnected||!showing(el)||el.matches('.sound,#new,#home,#begin,#continue,#online,#ranked-ai,#invite,[type=submit]'))continue;
        const before=audio.presses||0,name=el.id||el.getAttribute('aria-label')||el.className||el.textContent.trim().slice(0,30);
        el.click();
        await new Promise(r=>setTimeout(r,12));
        const n=(audio.presses||0)-before;
        heard.push(name);
        if(!n)silent.push(name);
        if(n>1)twice.push(name+' x'+n);
        for(const d of document.querySelectorAll('dialog[open]'))d.close();
      }
      return {heard:heard.length,silent,twice};
    },root);
    const menu=await sweep('#menu');
    console.log(phone?'phone':'desktop','menu',JSON.stringify(menu));
    assert.ok(menu.heard>5);
    assert.deepEqual(menu.silent,[]);assert.deepEqual(menu.twice,[]);
    await page.evaluate(async()=>{
      document.getElementById('new').click();
      const started=new Promise(resolve=>document.getElementById('briefing').addEventListener('close',resolve,{once:true}));
      document.getElementById('begin').click();
      await started;
      document.getElementById('pregame-start').click();
      castleStrike.game.command({type:'recruit',id:'footman',slot:0});
      castleStrike.game.update(35.2);
    });
    // The clock runs by itself, at one battle day every six minutes.
    const reading=()=>page.evaluate(()=>({time:castleStrike.state.time,clock:document.querySelector('#day-clock .sky-time').textContent,
      hand:document.querySelector('#day-clock .sky-hand').getAttribute('transform')}));
    const a=await reading();
    await page.waitForTimeout(2500);
    const b=await reading();
    assert.ok(b.time>a.time+1&&b.hand!==a.hand,'The clock moves');
    // A reload returns to the same hour, with the sound ready again.
    await page.evaluate(()=>{castleStrike.game.togglePause();dispatchEvent(new Event('pagehide'));});
    const saved=await reading();
    await page.reload();
    await page.locator('#continue').click();
    await page.waitForFunction(()=>!document.getElementById('arena').inert&&document.querySelector('#day-clock .sky-time').textContent);
    const back=await reading();
    assert.ok(back.time>=saved.time&&back.time<saved.time+4,'Reload keeps the hour: '+saved.time+' to '+back.time);
    await page.waitForFunction(()=>castleStrike.audio.context?.state==='running');
    await page.evaluate(async()=>{await castleStrike.audio.preloadEffects();if(castleStrike.state.paused)castleStrike.game.togglePause();});
    // Light, clock and sound agree through the day.
    const hear=time=>page.evaluate(async time=>{
      const {audio,state}=castleStrike;
      audio.weather(null);
      window.meter??=(()=>{const m=audio.context.createAnalyser();m.fftSize=32768;audio.ambienceGain.connect(m);return m;})();
      const until=performance.now()+3600;
      while(performance.now()<until){state.time=time;await new Promise(r=>setTimeout(r,40));}
      const x=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(x);
      return {phase:document.getElementById('day-clock').dataset.phase,clock:document.querySelector('.sky-time').textContent,
        rain:castleStrike.battlefield.weather.rain,night:castleStrike.battlefield.weather.night,
        beds:[...audio.ambience.beds.keys()],rms:Math.hypot(...x.subarray(0,16000))/Math.sqrt(16000),pressure:audio.combatEvents.size};
    },time);
    for(const [time,phase,clock,bed] of [[69,'Day','3:35 PM','rain'],[200,'Night','12:20 AM','crickets'],[561,'Night','12:20 AM','rain'],[380,'Day','12:20 PM',null]]){
      const h=await hear(time);
      console.log(phone?'phone':'desktop',JSON.stringify(h));
      assert.equal(h.phase,phase);assert.ok(h.clock.includes(clock.slice(0,-4)),h.clock);
      // A clear day has no background loop, only birdsong with silence between.
      if(bed){assert.ok(h.beds.includes(bed));assert.ok(h.rms>.0002&&h.rms<.2);}
      else assert.deepEqual(h.beds,[]);
      assert.equal(h.rain>.9,bed==='rain');
      if(bed==='rain')assert.ok(!h.beds.includes('crickets'));
    }
    const battle=await sweep('#arena');
    console.log(phone?'phone':'desktop','battle',JSON.stringify(battle));
    assert.ok(battle.heard>60);assert.deepEqual(battle.silent,[]);
    await page.evaluate(()=>{if(castleStrike.state.paused)castleStrike.game.togglePause();});
    if(!phone&&process.env.AMBIENCE_SAMPLE){
      const bytes=await page.evaluate(async()=>{
        const {audio,state}=castleStrike,out=audio.context.createMediaStreamDestination();
        audio.configure({musicVolume:0});audio.weather(null);
        state.units.length=0;
        audio.limiter.connect(out);
        const chunks=[],rec=new MediaRecorder(out.stream,{audioBitsPerSecond:160000});
        rec.ondataavailable=e=>chunks.push(e.data);
        const play=async(from,seconds)=>{
          const start=performance.now();
          while(performance.now()-start<seconds*1000){state.time=from+(performance.now()-start)/1000;await new Promise(r=>setTimeout(r,60));}
        };
        rec.start();
        await play(550,14);await play(238,46);
        await new Promise(r=>{rec.onstop=r;rec.stop();});
        return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
      });
      await writeFile(process.env.AMBIENCE_SAMPLE,Buffer.from(bytes));
    }
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('Sky clock, weather sounds and every control passed.');
}finally{await browser.close();server.close();}
