import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const webgl=!!process.env.CASTLE_WEBGL;
const browser=await chromium.launch({headless:true,args:['--mute-audio',...(webgl?
  ['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl'])],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  for(const [width,height] of webgl?[[1024,720]]:[[1366,768],[375,667],[320,568]]){
    const touch=width<500,errors=[];
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(webgl?30000:12000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    const click=sel=>touch?page.tap(sel):page.click(sel);
    const snap=async k=>{if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/report-'+k+'-'+width+'.png'});};
    const saved=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
    const wave=n=>page.waitForFunction(n=>document.querySelector('#film-wave').textContent==='Wave '+n,n);
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.fonts.ready);
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="1"]');
    await click('#menu [data-level=hard]');
    await click('#new');await click('[data-plan=strike]');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>window.castleStrike.game);
    const tick=await page.evaluate(()=>{
      const {state:s,game:g}=castleStrike;
      for(let i=0;i<30&&s.status==='playing';i++)g.update(60);
      if(s.status==='playing')throw Error('Expected the castle to fall');
      return s.muster.tick;
    });
    await page.waitForSelector('#result[open] #mastery-award');
    await snap('end');
    const record=await saved();
    assert.ok(await page.isVisible('#watch-replay'));
    await click('#show-report');
    await click('#battle-insights nav button:nth-child(2)');
    await page.selectOption('#review-metric','efficiency');
    await page.waitForSelector('.unit-ratings li');
    assert.match(await page.textContent('.report-badges'),/Unit MVP/);
    await snap('value');
    await page.selectOption('#review-seat','3');
    assert.ok(await page.locator('.unit-ratings li').count());
    await click('#battle-insights nav button:nth-child(3)');
    await click('#battle-insights [data-wave="2"]');
    await snap('waves');
    await click('#watch-wave');await wave(2);
    await click('#film-play');
    await page.selectOption('#film-speed','8');
    await page.selectOption('#film-camera','bridge');
    await click('#film-next');await wave(3);
    if(webgl)assert.ok(await page.evaluate(()=>!!castleStrike.battlefield.renderer));
    assert.ok(await page.locator('#playback footer').evaluate(el=>
      el.scrollWidth<=el.clientWidth&&el.querySelector('input').getBoundingClientRect().width>innerWidth/2));
    await snap('film');
    await click('#film-back');await wave(2);
    await page.locator('#film-slider').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input'));});
    await page.waitForFunction(()=>/End of replay|interrupted/.test(document.querySelector('#film-overlay').textContent));
    assert.equal(await page.textContent('#film-overlay'),'End of replay');
    await click('#film-exit');
    await page.waitForSelector('#scores[open] #watch-wave');
    await click('#scores .close');
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.tick),tick);
    assert.deepEqual(await saved(),record);
    await click('#result[open] #back');
    await page.reload();await click('#last-replay');
    await page.waitForSelector('#playback:not([hidden])');
    await click('#film-next');await wave(1);
    await click('#film-exit');
    await page.waitForSelector('#menu #last-replay');
    // A drill must leave the suspended ladder duel and the last real replay intact.
    await click('#local-ladder');await click('#climb-play');
    await click('[data-plan=strike]');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state?.muster.campaign===0);
    await click('#library-open');
    await page.fill('#library-name','Old Guard');await click('#library-save');
    await page.waitForFunction(()=>document.querySelector('#library-message').textContent.includes('Saved'));
    await click('#formation-library .close');await click('#home');
    const before=await saved();
    await click('#library-menu');await click('#library-practice');
    await page.waitForFunction(()=>castleStrike.state?.muster.practice==='Old Guard');
    assert.deepEqual(await saved(),before);
    await page.reload();await click('#continue');
    await page.waitForFunction(()=>castleStrike.state?.muster.campaign===0);
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].keep),1);
    assert.equal((await saved())['frontier-last-replay-v1'],record['frontier-last-replay-v1']);
    assert.deepEqual(errors,[]);
    console.log(width+'px · completed a real battle, reviewed both sides, played and reopened the replay with no progress changes.');
    await page.close();
  }
}finally{await browser.close();}
