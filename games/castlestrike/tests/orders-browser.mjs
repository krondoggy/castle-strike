// Check actual order changes against the next march in both renderers.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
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
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/orders-'+name+'-'+width+'.png'});
    };
    await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await click('#menu [data-faction=alliance]');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="1"]');
    await page.selectOption('#foe1','horde');
    await click('#new');await click('[data-plan=manual]');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike,l=s.muster.leaders[0];
      l.gold=s.gold=4500;l.lumber=1200;
      for(const [id,slot] of [['footman',47],['footman',57],['archer',45]]){
        const r=g.command({type:'recruit',id,slot});
        if(!r.ok)throw Error(r.message);
      }
    });
    if(await page.isHidden('#board'))await click('#march');
    await page.waitForFunction(()=>!castleStrike.battlefield.cameraTarget);
    await click('#board [data-cell="47"]');
    await click('#tactic-order');
    const fits=()=>page.locator('#battle-plan').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&
      [...el.querySelectorAll('[data-tactic]')].every(b=>b.scrollWidth<=b.clientWidth+1));
    assert.ok(await fits(),'Orders dialog has horizontal overflow');
    assert.equal(await page.locator('#battle-plan [data-tactic]').count(),6);
    await click('#tactic-group');
    await shot('choices');
    await click('[data-tactic=hold]');
    const tactics=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.filter(Boolean).map(p=>p.tactic||'standard'));
    assert.deepEqual(await tactics(),['standard','hold','hold']);
    assert.equal(await page.locator('#board .order-mark[data-order=hold]').count(),2);
    await shot('placed');
    await click('#tactic-order');
    assert.ok(!await page.isChecked('#tactic-group'));
    await click('[data-tactic=escort]');
    assert.deepEqual(await tactics(),['standard','escort','hold']);
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike;
      g.update(35-s.time);
    });
    await click('#tactic-order');await click('[data-tactic=standard]');
    assert.deepEqual(await tactics(),['standard','standard','hold']);
    assert.ok(await page.evaluate(()=>castleStrike.state.units.some(u=>u.commander===0&&u.slot===47&&u.tactic==='escort')));
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike;
      for(let i=0;i<5&&s.wave<5;i++)g.update(Math.min(35,175-s.time));
    });
    await page.waitForSelector('#hero-choice[open]');
    await click('[data-hero-pick=cassian]');await click('#hero-claim');
    await page.waitForSelector('#hero-choice[open]',{state:'hidden'});
    if(await page.isHidden('#board'))await click('#march');
    const slot=await page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.findIndex(p=>p?.id==='cassian'));
    await click('#board [data-cell="'+slot+'"]');
    await page.waitForSelector('#board .aura-target');
    await shot('aura');
    await click('#tactic-order');
    assert.ok(await fits());
    assert.match(await page.textContent('#plan-bonuses'),/Iron Ranks/);
    assert.ok(await page.isHidden('#tactic-group'));
    await click('#battle-plan .close');
    await click('#service-button');
    assert.match(await page.textContent('#service-content'),/Iron Ranks/);
    await shot('record');
    await click('#service .close');
    await click('#close-unit');
    await click('#march');
    // Separate the rival's public march snapshot from its private camp.
    await page.evaluate(()=>{
      const rival=castleStrike.state.muster.leaders[3];
      rival.lastMarch={wave:5,troops:[{id:'grunt',rank:1,tactic:'flank'},{id:'grunt',rank:1,tactic:'hold'}]};
      for(const p of rival.slots)if(p)p.tactic='escort';
    });
    await click('#scout');
    const seen=await page.textContent('#intel-list');
    assert.match(seen,/Flank ×1/);
    assert.match(seen,/Hold the line ×1/);
    assert.doesNotMatch(seen,/Escort/);
    await shot('scout');
    assert.deepEqual(errors,[]);
    console.log(width+'px · orders, symbols, march, aura, record and scouting passed');
  }finally{await browser.close();}
}
