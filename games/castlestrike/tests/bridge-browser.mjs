import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {teams,WAVE} from '../skirmish/lineup.js';
import {recording} from '../skirmish/replay.js';
import {XP_THRESHOLDS,ULTIMATE_LEVEL,ULTIMATE_TIER} from '../skirmish/lane-training.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const webgl=!!process.env.CASTLE_WEBGL;
const browser=await chromium.launch({headless:true,args:['--mute-audio',...(webgl?
  ['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl'])],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
try{
  for(const [width,height,size] of webgl?[[1152,720,3],[390,844,3]]:[[1280,740,1],[375,667,3],[740,360,2]]){
    const errors=[],touch=width<800;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(webgl?40000:12000);
    page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
    const click=selector=>touch?page.tap(selector):page.click(selector);
    const tap=(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    const snap=async name=>{if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/bridge-'+name+'-'+width+'.png'});};
    await page.goto(url);await page.waitForFunction(()=>window.castleStrike);
    const [faction,pick,spell]=width===1152?['undead','vesper','Spectral grasp']:
      width===390?['horde','razka','Blood circle']:['alliance','aurelia','Noonday flare'];
    await click('#menu [data-faction='+faction+']');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="'+size+'"]');
    await click('#new');await click('[data-plan=strike]');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state?.muster);
    // Sustain both castles to isolate the UI regardless of formation and seed.
    const advance=async to=>page.evaluate(([to,wave])=>{
      const {state:s,game:g}=castleStrike;
      while(s.wave<to){
        if(s.status!=='playing'||s.paused||s.muster.interlude)throw Error('Unexpected interruption at '+s.wave);
        for(const t of s.structures)t.hp=t.maxHp;
        g.update(Math.min(10,wave-(s.muster.tick+50)%wave)/10);
      }
    },[to,WAVE]);
    await advance(5);await page.waitForSelector('#hero-choice[open]');
    await click('[data-hero-pick='+pick+']');await snap('pick');
    await click('#hero-duel-preview');
    assert.ok((await page.textContent('#hero-detail')).includes(spell));
    assert.equal(await page.locator('#hero-detail .spell-row').count(),5);
    const art=selector=>page.locator(selector+' [data-spell-icon]').evaluateAll(nodes=>nodes.map(n=>n.dataset.spellIcon));
    assert.deepEqual(await art('#hero-detail .spell-row'),['q','e','w','r','trait'].map(k=>pick+'-'+k));
    await snap('preview');await click('#hero-claim');
    await page.waitForSelector('#hero-choice[open]',{state:'hidden'});
    // Ensure enough XP before the first march across all seeds and sizes.
    // Learn the ultimate before the duel so its usual warmup is exercised.
    await page.evaluate(xp=>{castleStrike.state.muster.leaders[0].heroXp=xp;},XP_THRESHOLDS[ULTIMATE_LEVEL-1]);
    await click('#hero-training');
    await click('#hero-lessons [data-learn="'+ULTIMATE_TIER+'"][data-spell="1"]');
    await click('#hero-lessons header button');
    await advance(19);
    await page.waitForSelector('#duel-call:visible');
    assert.equal(await page.locator('#duel-call .duel-party .art').count(),size*2);
    await page.evaluate(wave=>{
      const {game:g,state:s}=castleStrike;
      while(s.muster.tick<20*wave-50-70){
        for(const structure of s.structures)structure.hp=structure.maxHp;
        g.update(Math.min(10,20*wave-50-70-s.muster.tick)/10);
      }
    },WAVE);
    await page.waitForSelector('#duel-call.imminent');
    await snap('warning');
    await advance(20);
    await page.waitForSelector('#duel-field canvas:visible');
    assert.ok(await page.isHidden('#duel-call'));
    assert.ok(await page.isVisible('#duel-announcement[data-phase=count]'));
    assert.ok(await page.isDisabled('[data-duel-action=q]'));
    assert.ok(await page.evaluate(()=>[1,2,3].includes(castleStrike.audio.duelPhase)));
    await snap('count');
    assert.equal(await page.locator('#duel-header .duel-hero').count(),size*2);
    const frozen=await page.evaluate(()=>castleStrike.state.time);
    assert.equal(frozen,695);
    await page.waitForFunction(()=>castleStrike.state.muster.interlude?.tick>=31);
    assert.equal(await page.evaluate(()=>castleStrike.audio.duelPhase),'fight');
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.interlude.version),size===1?4:5);
    assert.equal(await page.locator('[data-duel-action]').count(),6);
    assert.ok(await page.isVisible('#duel-trait'));
    assert.deepEqual(await art('#duel-trait'),[pick+'-trait']);
    assert.deepEqual(await art('#duel-actions'),[pick+'-q',pick+'-e',pick+'-w',pick+'-r','dash','guard']);
    assert.equal(await page.textContent('[data-duel-action=w] kbd'),'F');
    assert.ok(await page.isDisabled('[data-duel-action="r"]'));
    assert.ok(await page.locator('.duel-tools').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await snap('fight');
    const portrait=height>width;
    const recovered=()=>page.waitForFunction(()=>{
      const {recovery,stun}=castleStrike.state.muster.interlude.fighters[0];
      return !recovery&&!stun;
    });
    if(!touch){
      assert.match(await page.locator('#duel-field canvas').first().evaluate(el=>getComputedStyle(el).cursor),/^url\(.*\) 16 16, crosshair$/);
      await page.keyboard.down('d');
      await page.waitForFunction(()=>castleStrike.state.muster.interlude?.fighters[0].x>(castleStrike.state.muster.teamSize===1?-7:-15));
      await page.keyboard.up('d');
      await page.mouse.move(Math.round(width*.95),Math.round(height*.19));
      await page.keyboard.press('q');
      // Mashing the next key does nothing until the hero recovers.
      await page.keyboard.press('e');
      assert.equal(await page.evaluate(()=>castleStrike.state.muster.log.filter(c=>c.action==='e').length),0);
      await page.waitForSelector('[data-duel-action=e].recovering');
      // A press in the last moments of the wait casts without another.
      await page.waitForFunction(()=>{
        const f=castleStrike.state.muster.interlude.fighters[0];
        if(!f.recovery||f.recovery>3)return false;
        dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',key:'e',bubbles:true}));
        return castleStrike.state.muster.log.every(c=>c.action!=='e');
      });
      await page.waitForFunction(()=>castleStrike.state.muster.log.filter(c=>c.action==='e').length===1);
      await recovered();
      if(webgl){
        await click('#duel-bind');
        assert.match(await page.textContent('#duel-bind'),/QWER/);
        assert.deepEqual(await art('#duel-actions'),[pick+'-q',pick+'-w',pick+'-e',pick+'-r','dash','guard']);
        assert.equal(await page.textContent('[data-duel-action=w] kbd'),'W');
        await page.mouse.move(Math.round(width*.78),Math.round(height*.45));
        await page.keyboard.press('w');
      }else await page.keyboard.press('f');
      await page.waitForFunction(()=>castleStrike.state.muster.log.some(c=>c.action==='w'));
      await recovered();
      // A press at the end of a stun waits for the hero to come round.
      await page.evaluate(()=>Object.assign(castleStrike.state.muster.interlude.fighters[0],{stun:4,root:5}));
      await page.mouse.move(Math.round(width*.13),Math.round(height*.37));
      await page.keyboard.press('Space');
      await page.waitForFunction(()=>castleStrike.state.muster.log.some(c=>c.action==='dash'));
    }else{
      await tap(width*.5,height*.5);
      for(const action of ['q','w','e','dash']){
        await click('[data-duel-action='+action+']');
        if(action!=='dash')await recovered();
        if(action==='dash')await tap(width*(portrait?.39:.19),height*(portrait?.71:.45));
        else if(action==='q')await tap(width*.95,height*.17);
        else await tap(width*(portrait?.54:.72),height*(portrait?.38:.47));
      }
    }
    await snap('cast');
    await recovered();
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike,d=s.muster.interlude;
      if(d.fighters[0].cd.r)g.update(d.fighters[0].cd.r/10);
    });
    await page.waitForSelector('[data-duel-action=r]:enabled');
    // Parry answers to its key, the right mouse button and its own button.
    const parried=()=>page.waitForFunction(()=>castleStrike.state.muster.interlude.fighters[0].cd.guard>0);
    await page.evaluate(()=>{castleStrike.state.muster.interlude.fighters[0].cd.guard=0;});
    if(touch)await click('[data-duel-action=guard]');
    else{
      await page.keyboard.press('c');await parried();
      await page.evaluate(()=>{castleStrike.state.muster.interlude.fighters[0].cd.guard=0;});
      await page.mouse.click(Math.round(width*.6),Math.round(height*.5),{button:'right'});
    }
    await parried();
    if(touch){
      await click('[data-duel-action=r]');
      await tap(width*.58,height*.46);
    }else await page.keyboard.press('r');
    const commands=await page.evaluate(()=>castleStrike.state.muster.log.filter(c=>c.type==='duel'));
    for(const action of ['move','q','w','e','r','dash','guard'])assert.ok(commands.some(c=>c.action===action),action+JSON.stringify(commands));
    const edge=commands.find(c=>c.action==='q');
    assert.ok(size===1?edge.x>10&&Math.abs(edge.z)>6:edge.x>18&&Math.abs(edge.z)>11,JSON.stringify(edge));
    assert.equal(await page.evaluate(()=>castleStrike.state.time),frozen);
    await snap('ultimate');
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike;
      for(let n=0;n<460&&s.muster.interlude;n++)g.update(.1);
      if(!s.muster.duels?.length)throw Error('Missing verdict');
      g.update(.1);
    });
    await page.waitForSelector('#duel-overlay',{state:'hidden'});
    assert.equal(await page.evaluate(()=>castleStrike.audio.duelPhase),null);
    assert.equal(await page.evaluate(()=>document.querySelector('#arena').inert),false);
    assert.ok(await page.evaluate(()=>castleStrike.state.time>=695));
    assert.deepEqual(errors,[]);
    console.log(width+'px '+size+'v'+size+' hero draft, movement, four spells, dash, frozen battle, verdict and return passed.');
    await page.close();
  }
  if(!webgl){
    // Record two evenly matched captains so replaying from the seed needs
    // no test-only castle repairs. Seek across both ends of the arena.
    const game=teams({frontier:true,teamSize:1,humans:[0,3],faction:'alliance',opponentFaction:'alliance',seed:111});
    const march=n=>{for(let i=0;i<n;i++)game.update(WAVE/10);};
    march(5);
    for(const i of [0,3])assert.ok(game.command({type:'hero',id:'aurelia'},i).ok);
    march(15);game.update(3.1);
    assert.ok(game.command({type:'duel',action:'q',x:8,z:0}).ok);
    march(3);
    const tape=recording(game);
    assert.ok(game.state.wave>20);
    const page=await browser.newPage({viewport:{width:1024,height:720},offline:true});
    await page.addInitScript(r=>localStorage.setItem('frontier-last-replay-v1',JSON.stringify(r)),tape);
    await page.goto(url);
    await page.click('#last-replay');await page.click('#film-play');
    await page.locator('#film-slider').evaluate((el,t)=>{
      el.value=t;el.dispatchEvent(new Event('input'));
    },tape.waves[19]+33);
    await page.waitForSelector('#duel-overlay.duel-review:not([hidden])');
    assert.ok(await page.isHidden('#duel-bar'));
    // Wave 20 freezes the sky at 695 battle seconds. Replay ticks also
    // include time spent choosing a hero and fighting the duel.
    assert.equal(await page.textContent('#film-clock .sky-time'),'9:20 AM');
    await page.click('#film-next');
    await page.waitForSelector('#duel-overlay',{state:'hidden'});
    assert.equal(await page.textContent('#film-wave'),'Wave 21');
    assert.equal(await page.textContent('#film-clock .sky-time'),'11:40 AM');
    await page.click('#film-back');await page.waitForSelector('#duel-overlay.duel-review:not([hidden])');
    assert.equal(await page.textContent('#film-clock .sky-time'),'9:20 AM');
    await page.click('#film-exit');
    assert.ok(await page.isHidden('#duel-overlay'));
    assert.equal(await page.locator('#duel-field canvas').count(),0);
    console.log('Replay opened a live skill shot, advanced to wave 21, returned to the duel and closed cleanly.');
  }
}finally{await browser.close();}
