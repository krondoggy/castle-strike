import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,args:['--mute-audio','--disable-webgl'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,
    reducedMotion:'reduce',offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
  await page.goto(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href);
  const dial=page.locator('#day-clock[role=timer]');
  await page.evaluate(async()=>{
    document.getElementById('new').click();
    const started=new Promise(resolve=>document.getElementById('briefing').addEventListener('close',resolve,{once:true}));
    document.getElementById('begin').click();
    await started;
      document.getElementById('pregame-start').click();
    // Unlock pause after the first march, then stage only the battlefield time.
    castleStrike.game.update(35.2);
    castleStrike.game.togglePause();
  });
  await dial.waitFor({state:'visible'});
  assert.ok(await dial.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1;
  }),'The clock fits the narrow HUD');
  const check=async(phase,time)=>{
    await page.waitForFunction(([phase,time])=>{
      const dial=document.getElementById('day-clock');
      return dial.dataset.phase===phase&&dial.textContent.includes(time);
    },[phase,time],{timeout:3000});
  };
  for(const [seconds,phase,time] of [[0,'Day','11:00 AM'],[105,'Dusk','6:00 PM'],
    [195,'Night','12:00 AM'],[300,'Dawn','7:00 AM'],[360,'Day','11:00 AM']]){
    await page.evaluate(t=>{castleStrike.state.time=t;castleStrike.game.update(15);},seconds);
    assert.equal(await page.evaluate(()=>castleStrike.state.time),seconds,'Paused time stays fixed');
    await check(phase,time);
  }
  await page.evaluate(()=>{
    const {game}=castleStrike;
    game.togglePause();game.update(15);game.togglePause();
  });
  await check('Day','12:00 PM');
  assert.deepEqual(errors,[]);
  console.log('320px day and night clock, pause, rollover and resume passed with reduced motion.');
}finally{await browser.close();}
