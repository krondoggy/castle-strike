// Exercise team reward controls after the first live duel in the offline build.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import { WAVE } from '../skirmish/lineup.js';
import { XP_THRESHOLDS,ULTIMATE_LEVEL } from '../skirmish/lane-training.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
for(const [width,height,gl] of [[1366,800,true],[390,844,false],[320,667,false],[740,360,false]]){
  const browser=await chromium.launch({headless:true,
    ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
    args:['--mute-audio',...(gl?['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl'])]});
  try{
    const page=await browser.newPage({viewport:{width,height},hasTouch:!gl,isMobile:!gl,reducedMotion:'reduce',offline:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(20000);
    const click=selector=>gl?page.click(selector):page.tap(selector);
    const shot=async name=>{
      await page.waitForFunction(()=>!castleStrike.battlefield.cameraTarget);
      // A paused battlefield still paints at 10 Hz after a camera jump.
      await page.waitForTimeout(150);
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/spoils-'+name+'-'+width+'.png'});
    };
    await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await click('#menu [data-faction=alliance]');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="1"]');
    await page.selectOption('#foe1','horde');
    await click('#new');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
    await page.evaluate(([wave,xp])=>{
      const {game:g,state:s}=castleStrike;
      for(let n=0;n<5&&s.wave<5;n++)g.update(Math.min(wave,5*wave-s.muster.tick)/10);
      if(!g.command({type:'hero',id:'cassian'}).ok)throw Error('Missing hero');
      s.muster.leaders[0].heroXp=xp;
      if(!g.command({type:'learn',tier:2,choice:2}).ok)throw Error('Missing alternate ultimate');
      while(s.wave<20){
        if(s.status!=='playing'||s.muster.interlude)throw Error('Unexpected interruption');
        for(const b of s.structures)b.hp=b.maxHp;
        g.update(wave/10);
      }
    },[WAVE,XP_THRESHOLDS[ULTIMATE_LEVEL-1]]);
    await page.waitForSelector('#duel-field canvas:visible');
    assert.match(await page.textContent('[data-duel-action=r]'),/Iron Citadel/);
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike,d=s.muster.interlude;
      d.fighters.find(f=>f.team==='enemy').hp=0;
      g.update(Math.max(1,d.start+1-d.tick)/10);
    });
    await page.waitForSelector('#duel-announcement[data-outcome=player]');
    await shot('victory');
    await page.waitForSelector('#duel-prize:not(.claimed):visible');
    await shot('offer');
    assert.equal(await page.locator('[data-reward]').count(),5);
    assert.ok(await page.locator('#duel-prize').evaluate(p=>p.scrollWidth<=p.clientWidth+1&&p.scrollHeight<=p.clientHeight+1&&
      p.lastElementChild.getBoundingClientRect().top>=p.children[1].getBoundingClientRect().bottom&&
      [...p.querySelectorAll('button,p')].every(b=>{
        const r=b.getBoundingClientRect();
        return p.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-2));
      })));
    const gold=await page.evaluate(()=>castleStrike.state.gold);
    await click('[data-reward=treasury]');
    await page.waitForSelector('#duel-prize.claimed:visible');
    await shot('granted');
    assert.ok(await page.evaluate(gold=>castleStrike.state.gold>=gold+50,gold));
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.duels.at(-1).reward),'treasury');
    assert.deepEqual(errors,[]);
    console.log(width+'px · duel victory, reward options and treasury passed');
  }finally{await browser.close();}
}
