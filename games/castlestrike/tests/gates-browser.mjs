// Exercise both renderers with actual field orders in the offline build.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
for(const [width,height,gl] of [[1366,800,true],[390,844,false]]){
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
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/walls-'+name+'-'+width+'.png'});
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
    await page.evaluate(()=>{
      const {game:g,state:s,battlefield:f}=castleStrike,l=s.muster.leaders[0];
      s.gold=l.gold=5000;l.lumber=3000;l.keep=2;
      for(const slot of [18,28,48,58,78,88,20,40,70]){
        const r=g.command({type:'recruit',id:slot%10?'footman':'ballista',slot});
        if(!r.ok)throw Error(r.message);
      }
      g.update(35.2-s.time);
      // Isolate the gates and tower fire, without an opposing army.
      s.units=s.units.filter(u=>u.team==='player');
      g.update(15);
      s.paused=true;
      f.view(false,true,false,-39);
    });
    await page.waitForFunction(()=>castleStrike.battlefield.renderedState.structures.some(b=>b.id==='player-gate-outer'&&b.open===1));
    assert.equal(await page.locator('.side i.gate').count(),4);
    assert.equal(await page.evaluate(()=>!!castleStrike.battlefield.renderer),gl);
    await shot('allied');
    await page.evaluate(()=>{
      const {game:g,state:s,battlefield:f}=castleStrike;
      s.paused=false;g.update(18);s.paused=true;f.view(false,true,false,0);
    });
    await page.waitForFunction(()=>castleStrike.battlefield.renderedState.structures.some(b=>b.id==='player-gate-outer'&&b.open===0));
    await shot('crossing');
    for(const breach of [false,true]){
      await page.evaluate(breach=>{
        const {game:g,state:s}=castleStrike;
        const gate=s.structures.find(b=>b.id==='enemy-gate-outer');
        s.paused=false;
        for(let n=0;n<450&&gate.hp>(breach?0:gate.maxHp*.7);n++){
          s.units=s.units.filter(u=>u.team==='player');
          g.update(.1);
        }
        s.paused=true;
        if(breach?gate.hp>0:gate.hp===gate.maxHp||!gate.hp)throw Error('Unexpected gate HP '+gate.hp);
      },breach);
      await page.waitForSelector('#enemy i.gate.hit');
      await page.waitForFunction(word=>document.querySelector('#enemy').getAttribute('aria-label').includes(word),breach?'breached':'under attack');
      if(!breach){
        await click('#enemy');
        if(gl){
          await page.hover('#enemy');
          await page.waitForSelector('#field-hint:visible');
          assert.match(await page.textContent('#field-hint'),/gate under attack/);
        }
      }else if(gl)assert.match(await page.textContent('#field-hint'),/gate breached/);
      await shot(breach?'breach':'siege');
      assert.ok(await page.evaluate(()=>Math.abs(castleStrike.battlefield.center.x-39)<.1));
    }
    assert.deepEqual(errors,[]);
    console.log(width+'px '+(gl?'WebGL':'Canvas')+' allied passage, crossing, siege, warning and breach passed');
  }finally{await browser.close();}
}
