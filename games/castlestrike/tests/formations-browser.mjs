import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
const army={version:1,faction:'alliance',name:'Watch',troops:[
  {id:'footman',rank:1,slot:48,tactic:'hold'},{id:'archer',rank:1,slot:45},{id:'paladin',rank:2,slot:58}]};
async function checkCancellation(page,click,touch,source,card){
  await page.waitForFunction(()=>!castleStrike.battlefield.cameraTarget);
  const cursor=selector=>page.locator(selector).evaluate(el=>getComputedStyle(el).cursor);
  if(!touch)assert.match(await cursor(source),/^url\(.*\) 18 18, grab$/);
  const snapshot=()=>page.evaluate(()=>{
    const {gold,muster}=castleStrike.state;
    return {gold,lumber:muster.leaders[0].lumber,slots:muster.leaders[0].slots,orders:muster.log.length,
      history:['undo','redo'].map(id=>document.getElementById(id).disabled)};
  });
  const before=await snapshot();
  const cleared=async()=>{
    assert.equal(await page.locator('#board.placing,#board.dragging,#mini.dragging,#roster.carrying,#board .active,#mini .active,#board .marker:visible,#mini .marker:visible,#close-unit:visible').count(),0);
    assert.deepEqual(await snapshot(),before);
  };
  await click(source);
  assert.equal(await page.textContent('#close-unit'),'Cancel');
  await click('#close-unit');
  await cleared();
  const board=await page.locator('#board').boundingBox();
  const dest=[board.x+board.width*.3,board.y+board.height*.3];
  if(touch){
    const session=await page.context().newCDPSession(page);
    const box=await page.locator(source).boundingBox();
    const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    await send('touchStart',{x:box.x+box.width/2,y:box.y+box.height/2});
    await send('touchMove',{x:dest[0],y:dest[1]});
    await send('touchMove',{x:dest[0]+8,y:dest[1]});
    assert.ok(await page.isVisible('#board .marker'));
    await send('touchCancel');
    await session.detach();
    await cleared();
    return;
  }
  await click(source);
  await page.mouse.move(...dest);
  assert.ok(await page.isVisible('#board .marker'));
  assert.match(await cursor('#board'),/^url\(.*\) 16 16, crosshair$/);
  await page.mouse.click(...dest,{button:'right'});
  await cleared();
  assert.match(await cursor('#board'),/^url\(.*\) 2 2, default$/);
  await click(source);
  await page.hover('#snap');
  await page.waitForSelector('#field-hint');
  await page.keyboard.press('Escape');
  await cleared();
  if(card){
    await click(source);
    assert.equal(await page.locator('#mini').evaluate(el=>el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))),false);
    await cleared();
  }
  for(const how of ['right','Escape','outside']){
    await page.hover(source);
    await page.mouse.down();
    await page.mouse.move(...dest,{steps:5});
    assert.ok(await page.isVisible('#board .marker'));
    assert.match(await cursor(card?'#roster':'#board'),/^url\(.*\) 18 18, grabbing$/);
    if(how==='right'){
      await page.mouse.down({button:'right'});
      await page.mouse.up({button:'right'});
    }else if(how==='Escape')await page.keyboard.press('Escape');
    else await page.mouse.move(board.x-6,dest[1]);
    await page.mouse.up();
    await cleared();
  }
}
try{
  for(const [width,height] of [[1366,768],[360,650],[320,600]]){
    const touch=width<400,errors=[];
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
    const click=sel=>touch?page.tap(sel):page.click(sel);
    await page.goto(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href);
    await page.waitForFunction(()=>window.castleStrike);
    const buttonCursor=await page.locator('#library-menu').evaluate(el=>getComputedStyle(el).cursor);
    if(touch)assert.doesNotMatch(buttonCursor,/url\(/);
    else assert.match(buttonCursor,/^url\(.*\) 2 2, pointer$/);
    await page.evaluate(()=>document.fonts.ready);
    await click('#library-menu');
    await click('#library-import');
    await page.fill('#library-code',JSON.stringify(army));
    await click('#library-accept');await click('#library-practice');
    await page.waitForFunction(()=>castleStrike.state?.muster.practice==='Watch');
    if(!await page.isVisible('#library-open'))await click('#march');
    await checkCancellation(page,click,touch,'#roster [data-unit=footman]',true);
    // A saved formation cannot pick a hero for the player. Make the choice
    // before building and allow the formation to move the hero's starting spot.
    await click('#roster .hero-ready');
    await click('[data-hero-pick=paladin]');await click('#hero-claim');
    await click('#library-open');await click('#library-build');
    await page.waitForFunction(()=>castleStrike.state.muster.leaders[0].slots.some(p=>p?.id==='paladin'&&p.rank===2));
    await checkCancellation(page,click,touch,'#board [data-cell="48"]',false);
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
