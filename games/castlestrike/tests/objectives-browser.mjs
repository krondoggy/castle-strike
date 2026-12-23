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
      // Allow the camera and HUD to finish a paint after a clock jump.
      await page.waitForTimeout(280);
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/obj-'+name+'-'+width+'.png'});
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
    // Advance to a horn with no previous armies on the field. Use the
    // actual unit placement, deployment, movement and capture mechanics.
    await page.evaluate(()=>{
      const {state:s,game:g}=castleStrike,m=s.muster,l=m.leaders[0];
      l.gold=s.gold=3000;l.lumber=2000;
      for(const slot of [8,17,29,46,79,85]){
        const r=g.command({type:'recruit',id:'footman',slot});
        if(!r.ok)throw Error(r.message);
      }
      // Only advance when the test requests a step so slow software
      // rendering cannot skip a capture or a short-lived result banner.
      window.advance=g.update;
      g.update=()=>{};
      window.horn=(wave,clock)=>{
        const n=(wave-2)*350-50-1;
        m.tick=n;s.time=n/10;s.wave=s.stats.waves=wave-3;
        s.units=[];s.projectiles=[];s.pendingAttacks=[];s.effects=[];
        m.leaders[3].slots.fill(null);m.leaders[3].aiAt=n+1500;
        window.advance(35.1);
        s.units=s.units.filter(u=>u.age<1);
        if(clock)window.advance(clock);
      };
      window.horn(10,0);
      castleStrike.battlefield.view(true,true,false,0);
    });
    const banner=page.locator('#objective-banner');
    await banner.waitFor({state:'visible'});
    assert.equal(await page.getAttribute('#board','data-flank'),'north');
    assert.equal(await page.locator('#board [data-flanker]').count(),3);
    await shot('orders');
    assert.match(await banner.innerText(),/Shrine/i);
    await page.evaluate(()=>castleStrike.battlefield.view(false,true,false,0));
    await shot('warning');
    await click('#objective-banner');
    await shot('tip');
    await page.mouse.move(width-5,height-5);
    if(!gl)await page.tap('#objective-banner');
    await page.evaluate(()=>window.advance(38));
    await page.waitForSelector('#objective-banner[data-phase=active]');
    await shot('shrine');
    assert.ok(await page.evaluate(()=>castleStrike.state.muster.objective.progress>0));
    await page.evaluate(()=>window.advance(7));
    await page.waitForSelector('#objective-banner[data-phase=won]');
    await shot('win');
    assert.equal(await page.getAttribute('#board','data-flank'),null);
    for(const [wave,kind] of [[15,'mine'],[25,'outpost'],[35,'titan']]){
      await page.evaluate(w=>window.horn(w,36),wave);
      await page.waitForFunction(k=>castleStrike.battlefield.renderedState?.muster?.objective?.kind===k,kind);
      await shot(kind);
      assert.equal(await page.getAttribute('#lane','data-flank'),wave===15||wave===35?'south':'north');
      assert.ok(await banner.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
    }
    assert.deepEqual(errors,[]);
    console.log(width+'px '+(gl?'WebGL':'Canvas')+' objective preview, placement, actual shrine capture, rewards and four landmarks passed');
  }finally{await browser.close();}
}
