// Plays the opening with fingers on upright and sideways phones. The heights
// are what a mobile browser leaves after its own bars.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:'playwright');
const browser=await chromium.launch({
  headless:true,
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const html=await readFile(new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url));
const server=http.createServer((_,res)=>res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html));
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url='http://127.0.0.1:'+server.address().port+'/';
// Buttons a thumb has to hit during a battle, and whether anything covers them.
const awkward=()=>{
  const bad=[];
  for(const b of document.querySelectorAll('#arena button')){
    if(b.closest('#board,#mini,#sites,#camps,#roster,#inspection,#hero-tray,#hero-post'))continue;
    const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(r.width<2||r.height<2)continue;
    const name=b.id||b.getAttribute('aria-label')||b.textContent;
    if(Math.min(r.width,r.height)<34)bad.push(name+' is '+Math.round(r.width)+'x'+Math.round(r.height));
    if(r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)bad.push(name+' is off screen');
    else if(!b.contains(document.elementFromPoint(x,y)))bad.push(name+' is covered');
  }
  return bad;
};
const phones=[['small',360,600,215],['upright',390,664,290],['tall',430,820,370],['sideways',844,340,270],['small sideways',667,331,180]];
try{
  for(const [name,width,height,yard] of phones.filter(([n])=>!process.env.ONLY||n===process.env.ONLY)){
    const errors=[],page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(20000);
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    const drag=async(x,y,tox,toy)=>{
      await touch('touchStart',x,y);
      for(let i=1;i<=8;i++)await touch('touchMove',x+(tox-x)*i/8,y+(toy-y)*i/8);
    };
    const army=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.flatMap((p,j)=>p?[{id:p.id,j,x:p.point?.x,z:p.point?.z}]:[]));
    await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.getElementById('new').click());
    await page.tap('#begin');
    await page.tap('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state.muster.tick>0);
    await page.evaluate(()=>{const s=castleStrike.state;s.gold=s.muster.leaders[0].gold=3000;});
    await page.tap('#go-formation');
    await page.waitForTimeout(2600);
    const board=await page.locator('#board').boundingBox();
    assert.ok(board.width>=yard,name+' yard is only '+Math.round(board.width)+'px wide');
    assert.deepEqual(await page.evaluate(awkward),[],name+' formation');
    const at=(x,y)=>[board.x+board.width*x,board.y+board.height*y];

    // Tap a card, tap the ground.
    const start=(await army()).length;
    const card=page.locator('#roster [data-unit]').first();
    await card.tap();
    await page.touchscreen.tap(...at(.5,.5));
    assert.equal((await army()).length,start+1);
    // A second tap almost on top finds room beside the first troop.
    await card.tap();
    await page.touchscreen.tap(...at(.53,.52));
    assert.equal((await army()).length,start+2,name+' refused a close tap');

    // Pull a card onto the yard. The troop rides above the fingertip.
    const c=await card.boundingBox(),[x,y]=at(.25,.6);
    await drag(c.x+c.width/2,c.y+20,x,y);
    const ghost=await page.locator('#board .marker').boundingBox();
    assert.ok(ghost&&ghost.y+ghost.height/2<y-25,name+' troop is under the finger');
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/phone-'+name+'.png'});
    await touch('touchEnd');
    assert.equal((await army()).length,start+3,name+' card drag');

    // Drag a placed troop up. It also lands above the finger.
    const before=await army();
    await drag(...at(.5,.5),...at(.5,.9));
    await touch('touchEnd');
    const moved=(await army()).find(u=>!before.some(b=>b.j===u.j&&b.x===u.x&&b.z===u.z));
    assert.ok(moved,name+' drag');
    // A chosen troop shows its orders where the shop buttons were.
    await page.evaluate(()=>document.getElementById('close-unit').click());
    const spot=await page.locator('#board .square.occupied').first().boundingBox();
    await page.touchscreen.tap(spot.x+spot.width/2,spot.y+spot.height/2);
    await page.waitForSelector('#actions:not([hidden])');
    assert.ok((await page.locator('#rank').boundingBox()).height>=40);
    assert.deepEqual((await page.evaluate(awkward)).filter(b=>!/^(crystals|keep|forge) is covered$/.test(b)),[],name+' orders');

    for(const view of ['town','battle','map']){
      await page.tap(view==='map'?'#map-view':'#go-'+view);
      await page.waitForTimeout(700);
      assert.deepEqual(await page.evaluate(awkward),[],name+' '+view);
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS phone '+name+' · yard '+Math.round(board.width)+'x'+Math.round(board.height));
  }
}finally{
  await browser.close();
  server.close();
}
