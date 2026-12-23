// Town, formation, battlefield and map buttons, with their hotkeys.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:'playwright');
const browser=await chromium.launch({
  headless:true,
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const views=[['go-town','b'],['go-formation','f'],['go-battle','v'],['map-view','m']];
async function check(width,height,touch){
  const errors=[];
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
  await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(()=>window.castleStrike);
  await page.evaluate(()=>document.getElementById('new').click());
  await page.waitForSelector('#briefing[open]');
  await page.click('#begin');await page.click('#pregame-start');
  await page.waitForFunction(()=>window.castleStrike?.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
  const at=id=>page.waitForFunction(id=>{
    const {editing,baseOnly,overview}=castleStrike.battlefield;
    const place=baseOnly?'go-town':editing?'go-formation':overview?'map-view':'go-battle';
    const lit=[...document.querySelectorAll('#views [aria-pressed=true]')];
    return place===id&&lit.length===1&&lit[0].id===id;
  },id,{timeout:10000});
  const overlaps=()=>page.evaluate(()=>{
    const bar=document.getElementById('views').getBoundingClientRect();
    return ['#crossing','#follow','#formation-trim .formation-head','#formation-tools','#lane','#hero-training','.tools'].filter(selector=>{
      const el=document.querySelector(selector);
      if(!el?.getClientRects().length)return false;
      return [el,...el.children].some(node=>{
        const r=node.getBoundingClientRect();
        // The heading is an empty strip across the yard with three signs on it.
        return !(node===el&&el.matches('.formation-head'))&&r.width&&
          r.left<bar.right&&r.right>bar.left&&r.top<bar.bottom&&r.bottom>bar.top;
      });
    });
  });
  for(const playing of [false,true]){
    if(playing){
      await page.evaluate(()=>castleStrike.game.update(40-castleStrike.state.time));
      await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
    }
    // Every view is one press away from every other. One size covers all the
    // routes; the rest visit each view once to check the layout.
    const routes=views.flatMap(([from],i)=>views.map(([to,key],j)=>[from,to,key,(j-i+4)%4]))
      .filter(([, , ,step])=>width===1440&&playing?step:step===1);
    for(const [from,to,key] of routes){
      await page.evaluate(id=>{const b=document.getElementById(id);if(b.getAttribute('aria-pressed')!=='true')b.click();},from);
      await at(from);
      if(touch)await page.tap('#'+to);else await page.keyboard.press(key);
      await at(to);
      assert.deepEqual(await overlaps(),[],width+'x'+height+' '+to);
    }
  }
  // The countdown to a duel shares the top of the yard.
  await page.evaluate(()=>{
    document.getElementById('go-formation').click();
    window.duelCall=document.getElementById('duel-call');
    duelCall.hidden=false;
    if(!duelCall.querySelector('.challenge'))duelCall.innerHTML='<div class="challenge"><small>Hero duel</small><b>00:34</b></div>';
  });
  await at('go-formation');
  assert.ok(await page.evaluate(()=>{
    duelCall.hidden=false;
    const a=duelCall.getBoundingClientRect(),b=document.getElementById('views').getBoundingClientRect();
    return a.width&&(a.left>=b.right||a.top>=b.bottom);
  }),'duel countdown clears the bar at '+width);
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#views button')].every(b=>b.scrollWidth<=b.clientWidth)),'labels fit at '+width);
  if(!touch){
    await page.click('#go-battle');await at('go-battle');
    await page.keyboard.press('f');await at('go-formation');
    await page.keyboard.press('f');await at('go-battle');
    await page.keyboard.press('m');await at('map-view');
    await page.keyboard.press('m');await at('go-battle');
    // Keys stay with an open window rather than moving the view behind it.
    await page.keyboard.press('k');
    await page.waitForSelector('dialog[open]');
    await page.keyboard.press('f');
    await page.keyboard.press('Escape');
    await at('go-battle');
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width+'x'+height+' · view buttons and hotkeys passed');
}
try{
  for(const size of [[1920,1080,false],[1440,900,false],[1024,768,false],[390,844,true],[360,640,true],[844,390,true]])await check(...size);
}finally{await browser.close();}
