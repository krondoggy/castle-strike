// Exercise both renderers with actual field orders in the offline build.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
for(const [width,height,gl] of [[1366,800,true],[390,844,false],[320,667,false]]){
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
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/fort-'+name+'-'+width+'.png'});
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
    const wallet=()=>page.evaluate(()=>castleStrike.state.gold);
    const fits=()=>page.evaluate(()=>['#keep-panel','#war-room','#engine-line','#works-tabs'].every(id=>{
      const box=document.querySelector(id);
      return box.scrollWidth<=box.clientWidth+1;
    }));
    await page.evaluate(()=>{
      const {state:s}=castleStrike,l=s.muster.leaders[0];
      l.gold=s.gold=8000;l.lumber=4000;
    });
    await click('#keep');
    await click('#siege-page');
    assert.ok(await page.isDisabled('[data-build=archers]'));
    await click('#keep-page');
    await click('#upgrade-keep');
    await click('#keep');
    await click('#siege-page');
    await click('[data-build=reinforced]');
    assert.ok(await page.isDisabled('[data-build=reinforced]'));
    assert.ok(await page.isDisabled('[data-build=battery]'));
    await click('#keep-page');
    await click('#upgrade-keep');
    await click('#keep');
    await click('#siege-page');
    await shot('defenses');
    assert.ok(await fits(),'Defenses must fit');
    for(const id of ['archers','battery','specialized'])await click('[data-build='+id+']');
    assert.equal(await page.locator('#works-list .built').count(),4);
    await click('[data-chapter=machines]');
    for(const id of ['ram','crew','tower','trebuchet']){
      await click('#engine-line [data-kit='+id+']');
      await click('#fit-kit');
    }
    await shot('workshop');
    assert.ok(await fits(),'Workshop must fit');
    assert.equal(await page.locator('#engine-select option').count(),5);
    const slot=await page.locator('#engine-select option').filter({hasText:'Battering ram'}).getAttribute('value');
    await page.selectOption('#engine-select',slot);
    await click('#engine-line [data-kit=standard]');
    const cost=await wallet();
    await click('#fit-kit');
    assert.ok(await wallet()>=cost);
    assert.equal(await page.evaluate(j=>castleStrike.state.muster.leaders[0].slots[j].siegeKit,slot),undefined);
    await click('#keep-panel .close');
    if(await page.isHidden('#board'))await click('#march');
    await click('#board [data-cell="'+slot+'"]');
    await click('#refit-engine');
    assert.equal(await page.inputValue('#engine-select'),slot);
    await click('#engine-line [data-kit=ram]');
    await click('#fit-kit');
    await click('#keep-panel .close');
    await shot('selected');
    assert.equal(await page.textContent('#line-title'),'Battering ram');
    assert.equal(await page.textContent('#formation-caption'),'Battering ram');
    await page.evaluate(()=>{
      const {game:g,state:s,battlefield:f}=castleStrike;
      g.update(36-s.time);s.paused=true;f.view(false,true,false,-67);
      if(s.units.filter(u=>u.team==='player'&&u.siegeKit).length!==4)throw Error('Missing recruits');
    });
    await shot('castle');
    assert.deepEqual(errors,[]);
    console.log(width+'px '+(gl?'WebGL':'Canvas')+' Keep tiers, team defenses, workshop, free refits and deployment passed');
  }finally{await browser.close();}
}
