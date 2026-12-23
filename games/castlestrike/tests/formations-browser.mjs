import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
const army={version:1,faction:'alliance',name:'Watch',troops:[
  {id:'footman',rank:1,slot:48,tactic:'hold'},{id:'archer',rank:1,slot:45},{id:'paladin',rank:2,slot:58}]};
try{
  for(const [width,height] of [[1366,768],[360,650],[320,600]]){
    const touch=width<400,errors=[];
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
    const click=sel=>touch?page.tap(sel):page.click(sel);
    await page.goto(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.fonts.ready);
    await click('#library-menu');
    await click('#library-import');
    await page.fill('#library-code',JSON.stringify(army));
    await click('#library-accept');await click('#library-practice');
    await page.waitForFunction(()=>castleStrike.state?.muster.practice==='Watch');
    if(!await page.isVisible('#library-open'))await click('#march');
    // A saved formation cannot pick a hero for the player. Make the choice
    // before building and allow the formation to move the hero's starting spot.
    await click('#roster .hero-ready');
    await click('[data-hero-pick=paladin]');await click('#hero-claim');
    await click('#library-open');await click('#library-build');
    await page.waitForFunction(()=>castleStrike.state.muster.leaders[0].slots.some(p=>p?.id==='paladin'&&p.rank===2));
    await click('#library-open');await page.fill('#library-name','Copied');
    await click('#library-save');await click('#library-export');
    const data=JSON.parse(await page.inputValue('#library-code'));
    assert.equal(data.name,'Copied');
    assert.equal(data.troops.find(p=>p.id==='footman').tactic,'hold');
    assert.deepEqual(data.troops.map(t=>t.id).sort(),army.troops.map(t=>t.id).sort());
    await click('#formation-library .close');await click('#home');await page.reload();
    await click('#continue');await page.waitForFunction(()=>castleStrike.state?.muster.practice==='Watch');
    await page.evaluate(()=>{
      const {game:g,state:s}=castleStrike;
      g.update(36);
      s.structures.find(b=>b.kind==='castle'&&b.team==='enemy').hp=0;
    });
    await page.waitForSelector('#result[open]');
    assert.match(await page.textContent('#reason'),/No rewards/);
    for(const id of ['mastery-award','watch-replay','rematch'])assert.ok(await page.isHidden('#'+id));
    assert.deepEqual(errors,[]);
    console.log(width+'px · formation import, auto-build, save, export and practice without rewards passed.');
    await page.close();
  }
}finally{await browser.close();}
