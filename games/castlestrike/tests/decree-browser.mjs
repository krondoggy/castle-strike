// The herald's announcements before a duel, on the real page. Checks the
// order of the scrolls, that they never block a press, and that they fit.
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {waveAt} from '../skirmish/campaign.js';
const at=wave=>waveAt({quickStart:true},wave);
import {OATHS} from '../skirmish/lore.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,args:['--mute-audio','--disable-webgl'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
async function run([width,height,size,battle,faction,pick]){
  const touch=width<900,errors=[];
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,offline:true});
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));
  const click=selector=>touch?page.tap(selector):page.click(selector);
  const snap=async name=>{
    if(!process.env.CASTLE_SCREENSHOTS)return;
    await page.waitForTimeout(650);
    await page.screenshot({path:'test-results/decree-'+name+'-'+width+'.png'});
  };
  const fits=async selector=>{
    // Read the resting place of the scroll, not a frame of its unrolling.
    const [box,host]=await page.evaluate(sel=>[sel,'#field'].map(q=>{
      const el=document.querySelector(q);
      for(const a of el.getAnimations())a.finish();
      const {left,right,top,bottom}=el.getBoundingClientRect();return {left,right,top,bottom};
    }),selector);
    assert.ok(box.left>=host.left-1&&box.right<=host.right+1&&box.top>=host.top-1&&box.bottom<=host.bottom+1,
      width+'px '+selector+' '+JSON.stringify([box,host]));
  };
  await page.goto(url);await page.waitForFunction(()=>window.castleStrike);
  await click('#menu [data-faction='+faction+']');
  if(await page.isHidden('#new'))await click('#custom summary');
  await click('#menu [data-size="'+size+'"]');
  await click('#new');await click('[data-plan=strike]');await click('#begin');await click('#pregame-start');
  await page.waitForFunction(()=>castleStrike.state?.muster);
  const until=tick=>page.evaluate(to=>{
    const {state:s,game:g}=castleStrike;
    while(s.muster.tick<to){
      if(s.muster.interlude)throw Error('Unexpected interruption');
      for(const t of s.structures)t.hp=t.maxHp;
      g.update(Math.min(10,to-s.muster.tick)/10);
    }
  },tick);
  const scroll=kind=>page.waitForSelector('#royal-decree[data-kind='+kind+']:visible');
  await until(at(5));await page.waitForSelector('#hero-choice[open]');
  assert.match(await page.textContent('#hero-duel-note'),/King .* duel at wave 20/);
  await click('[data-hero-pick='+pick+']');
  assert.ok((await page.textContent('.draft-oath')).includes(OATHS[pick]));
  await snap('choice');
  const frame=()=>page.locator('#hero-choice canvas').evaluate(c=>c.toDataURL());
  if(await page.isVisible('#hero-choice canvas')){
    const first=await frame();
    await page.waitForTimeout(400);
    assert.notEqual(await frame(),first,'The hero stands frozen on the plinth');
  }
  await click('#hero-claim');await scroll('oath');await fits('#royal-decree');await snap('oath');
  if(battle&&await page.evaluate(()=>document.querySelector('#field').classList.contains('editing')))await page.keyboard.press('f');
  await until(at(18)+5);await scroll('rumor');await fits('#royal-decree');await snap('rumor');
  assert.ok(await page.isHidden('#duel-call'));
  await until(at(19)+5);await scroll('decree');await fits('#royal-decree');
  assert.match(await page.textContent('#royal-decree'),/have decided\. A duel will be fought between champions/);
  assert.equal(await page.locator('#royal-decree .decree-face').count(),2*size);
  assert.ok(await page.evaluate(()=>{
    const sheet=document.querySelector('.decree-sheet').getBoundingClientRect();
    return [...document.querySelectorAll('.decree-face')].every(el=>{
      const b=el.getBoundingClientRect();return !b.width||b.left>=sheet.left&&b.right<=sheet.right;
    });
  }),'A champion hangs over the edge of the scroll');
  assert.ok(await page.isHidden('#duel-call'));
  await snap('decree');
  // The scroll lets a press through to the field and folds away after it.
  const center=await page.locator('#royal-decree').boundingBox();
  const under=await page.evaluate(([x,y])=>!document.elementFromPoint(x,y).closest('#royal-decree'),
    [center.x+center.width/2,center.y+center.height/2]);
  assert.ok(under,'The decree blocks the field');
  await page.waitForTimeout(1300);
  await page.evaluate(()=>document.querySelector('#field').dispatchEvent(new PointerEvent('pointerdown')));
  await page.waitForSelector('#royal-decree',{state:'hidden',timeout:3000});
  await page.waitForSelector('#duel-call:visible');
  if(battle){
    // Look at the bridge to see the marked ground and its countdown.
    if(await page.getAttribute('#follow','aria-pressed')==='true')await click('#follow');
    await page.evaluate(()=>castleStrike.battlefield.focus(0,0));
    await page.waitForTimeout(500);
  }
  await snap('ground');
  await until(at(20)-85);await scroll('summon');await fits('#royal-decree');await snap('summon');
  await until(at(20));
  await page.waitForSelector('#duel-field canvas:visible');
  assert.ok(await page.isHidden('#royal-decree'));
  await page.evaluate(()=>{
    const {game:g,state:s}=castleStrike,d=s.muster.interlude;
    for(let n=0;n<600&&!d.winner;n++)g.update(.1);
  });
  await page.waitForSelector('#duel-announcement[data-outcome]:not([data-outcome=""]) em');
  await snap('verdict');
  assert.deepEqual(errors,[]);
  console.log(width+'x'+height+' '+size+'v'+size+' oath, rumor, decree, call and verdict passed.');
  await page.close();
}
try{
  const sizes=[[1280,740,1,true,'alliance','aurelia'],[1440,900,3,false,'horde','razka'],
    [390,844,1,false,'grove','rowth'],[375,667,3,true,'undead','vesper'],[740,360,2,true,'storm','astrid']];
  // Two pages at a time keep the software renderer above its frame budget.
  const only=process.env.DECREE_WIDTH,list=only?sizes.filter(s=>s[0]===Number(only)):sizes;
  for(let i=0;i<list.length;i+=2)await Promise.all(list.slice(i,i+2).map(run));
}finally{await browser.close();}
