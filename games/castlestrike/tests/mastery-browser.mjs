import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  for(const [width,height] of [[1366,768],[375,667],[320,568]]){
    const touch=width<500;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    const click=sel=>touch?page.tap(sel):page.click(sel);
    const snap=async label=>{if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/mastery-'+label+'-'+width+'.png'});};
    const open=()=>click('#commander-button');
    const tab=id=>click('#mastery [data-page='+id+']');
    const choice=(slot,id)=>'#mastery [data-wear='+slot+'][data-choice='+id+']';
    const fit=async()=>assert.ok(await page.locator('#mastery').evaluate(el=>{
      const body=el.querySelector('.m-pages'),footer=el.querySelector('footer');
      return [el,body].every(box=>box.scrollWidth<=box.clientWidth+1)&&
        body.getBoundingClientRect().bottom<=footer.getBoundingClientRect().top;
    }));
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.fonts.ready);
    await snap('button');
    await open();
    assert.equal(await page.locator('#mastery .m-houses article').count(),6);
    await fit();
    await snap('profile');
    await tab('portraits');
    assert.equal(await page.locator('#mastery [data-wear=portrait]:enabled').count(),6);
    await click(choice('portrait','grunt'));
    await fit();
    await tab('colors');
    assert.ok(await page.isDisabled(choice('castle','pine')));
    await fit();
    await snap('locked');
    await click('#mastery .close');
    // Stage only unlocked progress. All equipping and storage go through the UI.
    await page.evaluate(()=>{
      const key='frontier-commander-v1';
      const data=JSON.parse(localStorage.getItem(key));
      data.xp=1500;
      data.houses.oath.xp=1000;
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    await open();
    await tab('portraits');
    assert.equal(await page.getAttribute(choice('portrait','grunt'),'aria-pressed'),'true');
    await click(choice('portrait','archon'));
    await snap('portraits');
    await tab('titles');
    await click(choice('title','oath'));
    await fit();
    await tab('colors');
    for(const [slot,id] of [['banner','sun'],['castle','iris'],['armor','pine']])await click(choice(slot,id));
    await page.locator('#mastery .m-pages').evaluate(e=>e.scrollTop=0);
    await fit();
    await snap('colors');
    await click('#mastery .close');
    await page.reload();
    await open();
    assert.equal(await page.innerText('#commander-heading'),'Dawnkeeper');
    await tab('colors');
    assert.equal(await page.getAttribute(choice('castle','iris'),'aria-pressed'),'true');
    await click('#mastery .close');
    await click('#local-ladder');await click('#climb-play');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state?.muster.campaign===0);
    await page.evaluate(()=>{castleStrike.state.structures.find(t=>t.kind==='castle'&&t.team==='enemy').hp=0;});
    await page.waitForSelector('#result[open] #mastery-award button');
    await snap('award');
    await click('#mastery-award button');
    await page.waitForSelector('#mastery[open]');
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('frontier-commander-v1')).xp>=1650));
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width+'x'+height+' mastery, unlocks, equip, persistence and local awards passed');
  }
}finally{await browser.close();}
