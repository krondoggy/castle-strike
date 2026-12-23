// Run after npm run build:castle, using the same browser as teams-browser.mjs.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { FRONTIER_KEY, tripTicks } from '../skirmish/frontier.js';
import { KEY } from '../skirmish/lineup.js';
import { LESSONS } from '../skirmish/specials.js';

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:'playwright');
const browser=await chromium.launch({
  headless:true,
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const errors=[];
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
async function check(width,height,touch){
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,offline:true,reducedMotion:touch?'reduce':'no-preference'});
  // These checks drive solo battles, which live on the menu's vs AI tab.
  await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Network request '+r.url());});
  const click=selector=>touch?page.tap(selector):page.click(selector);
  const ready=()=>page.waitForFunction(()=>window.castleStrike?.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
  const crew=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].peasants.map(p=>p.job));
  const advance=to=>page.evaluate(t=>castleStrike.game.update(Math.max(0,t-castleStrike.state.time)),to);
  const minerDue=async()=>{
    const hired=await page.evaluate(()=>castleStrike.state.muster.log.findLast(c=>c.type==='hire').tick);
    return (hired+tripTicks('gold',0))/10;
  };
  const fund=async(gold,lumber)=>page.evaluate(([gold,lumber])=>{
    const {state}=castleStrike,leader=state.muster.leaders[0];
    state.gold=leader.gold=gold;
    if(lumber!==undefined)leader.lumber=lumber;
  },[gold,lumber]);
  async function live(panel){
    const tick=await page.evaluate(()=>castleStrike.state.muster.tick);
    await page.waitForFunction(t=>castleStrike.state.muster.tick>t+2,tick,{timeout:6000});
    assert.ok(await page.isVisible(panel));
    assert.equal(await page.evaluate(()=>castleStrike.state.paused),false);
  }
  const shot=async name=>{
    if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/frontier-'+width+'-'+name+'.png'});
  };
  await page.goto(url);
  await page.waitForFunction(()=>window.castleStrike);
  assert.equal(await page.locator('#modes').count(),0);
  assert.equal(await page.getAttribute('body','data-mode'),'frontier');
  await page.evaluate(key=>localStorage.setItem(key,'untouched'),KEY);
  // A quick Begin followed by Back during cold startup must not queue a
  // second game. Run both in the same task to avoid depending on GPU speed.
  assert.deepEqual(await page.evaluate(()=>{
    const click=id=>document.getElementById(id).click();
    click('new');click('begin');
    const pending=document.getElementById('briefing').open&&document.getElementById('begin').disabled;
    click('brief-back');
    return [pending,!!castleStrike.game,document.getElementById('briefing').open];
  }),[true,false,false]);
  await click('#new');
  assert.ok(await page.isVisible('#briefing[open]'));
  assert.match(await page.innerText('#brief-timing'),/30s.*35|30s.*105/);
  assert.ok(await page.locator('#briefing').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('briefing');
  // Give the 10 Hz simulation several ticks. Reading the briefing must not
  // cost any of the opening countdown or overwrite the player's save.
  await page.waitForFunction(start=>performance.now()-start>=300,await page.evaluate(()=>performance.now()));
  assert.equal(await page.evaluate(()=>castleStrike.state?.muster.tick??0),0);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),FRONTIER_KEY),null);
  assert.equal(await page.evaluate(()=>!!castleStrike.game),false);
  await click('#brief-back');
  assert.ok(await page.isVisible('#menu'));
  assert.ok(await page.isHidden('#continue'));
  await click('#new');
  await click('#begin');
  assert.match(await page.innerText('#pregame'),/miner[\s\S]*formation[\s\S]*castle/i);
  await click('#pregame-start');
  await ready();
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.teamSize),3);
  assert.equal(await page.textContent('#clock-label'),'First wave');
  assert.equal(await page.textContent('#wave-number'),'1');
  assert.match(await page.textContent('#clock'),/^00:[0-3]\d$/);
  assert.equal(await page.textContent('#march'),'Set formation');
  assert.ok(await page.isDisabled('#pause'));
  assert.equal(await page.evaluate(()=>castleStrike.state.wave),0);
  await shot('base');
  assert.equal(await page.evaluate(()=>castleStrike.battlefield.bases.length),6);
  assert.ok(await page.evaluate(()=>castleStrike.battlefield.baseOnly));
  assert.equal(await page.locator('#sites button:visible').count(),6);
  // Both the sign and the landmark should be selectable when signs are
  // moved outside the town on a tall screen.
  assert.deepEqual(await page.evaluate(()=>{
    const f=castleStrike.battlefield,field=document.getElementById('field').getBoundingClientRect();
    return [...document.querySelectorAll('#sites button')].flatMap(b=>{
      const key=b.dataset.work||'mine'+b.dataset.site,{x,z}=f.sites[key];
      const model=f.project(x,z+(key==='mine1'?4:key==='village'?3:0),key==='hall'?5:2);
      const rect=b.getBoundingClientRect();
      const hit=(px,py)=>document.elementFromPoint(px,py)?.closest('button')===b;
      if(key==='hall'){
        for(const [dx,dz,height] of [[0,-1.45,14],[-4.1,-2.38,6.6],[4.1,2.94,5.4],[0,6.4,.4]]){
          const p=f.project(x+dx,z+dz,height);
          if(!hit(field.x+p.x,field.y+p.y))return ['Keep roof, towers or steps'];
        }
      }
      return hit(field.x+model.x,field.y+model.y)&&hit(rect.x+rect.width/2,rect.y+rect.height/2)?[]:[key];
    });
  }),[]);
  assert.equal(await page.textContent('#population'),'Pop. 0/10');
  assert.deepEqual(await crew(),[]);
  await click('#sites [data-assign=gold]');
  await live('#keep-panel');
  assert.equal(await page.getAttribute('#keep-panel .crest canvas','data-level'),'1');
  assert.match(await page.textContent('#keep-wave'),/First wave in 00:/);
  assert.equal(await page.textContent('#used-places'),'0 / 10');
  assert.equal(await page.textContent('#house-count'),'1 house');
  await click('#residents');
  assert.match(await page.innerText('#field-hint'),/10 free/);
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#field-hint'));
  assert.ok(await page.isVisible('#keep-panel'));
  await click('#keep-page');
  assert.ok(await page.isVisible('#expansion'));
  await click('#crew-page');
  assert.ok(await page.isVisible('#crew'));
  assert.equal(await page.textContent('#gold-total'),'300');
  assert.equal(await page.textContent('#lumber-total'),'100');
  for(const job of ['gold','lumber']){
    assert.equal(await page.textContent('#'+job+'-rate'),'+0/min');
    assert.equal(await page.textContent('#'+job+'-gain'),'(+0)');
    assert.equal(await page.textContent('#'+job+'-count'),'0');
    assert.ok(await page.isEnabled('[data-hire='+job+']'));
  }
  assert.equal(await page.locator('#crew [data-shift]:enabled').count(),0);
  assert.ok(await page.isHidden('#refund-worker'));
  assert.ok(await page.locator('#forecast').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  const fits=async()=>assert.ok(await page.locator('dialog[open] .building-content').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await fits();
  await click('[data-hire=lumber]');
  assert.equal(await page.textContent('#keep-gold'),'225');
  assert.equal(await page.textContent('#used-places'),'1 / 10');
  assert.equal(await page.textContent('#lumber-rate'),'+33/min');
  await click('#refund-worker');
  assert.equal(await page.textContent('#keep-gold'),'300');
  assert.deepEqual(await crew(),[]);
  await click('[data-hire=gold]');
  const due=await minerDue();
  await live('#keep-panel');
  assert.equal(await page.textContent('#gold-rate'),'+60/min');
  assert.match(await page.textContent('[data-resource=gold] .due'),/^Next \+20 gold in \d+s$/);
  assert.equal(await page.textContent('#gold-total'),due<35?'245':'225');
  assert.equal(await page.textContent('#lumber-total'),'100');
  assert.ok(await page.evaluate(()=>castleStrike.state.muster.leaders[0].peasants.at(-1).distance>0));
  await click('[data-resource=gold] [data-shift=lumber]');
  assert.equal(await page.textContent('#gold-count'),'0');
  assert.equal(await page.textContent('#lumber-count'),'1');
  await click('[data-resource=lumber] [data-shift=gold]');
  assert.equal(await page.textContent('#gold-count'),'1');
  await shot('keep');
  await click('#keep-panel .close');
  await click('#sites [data-assign=lumber]');
  assert.deepEqual(await crew(),['lumber']);
  assert.equal(await page.textContent('#sites [data-assign=lumber] .staff strong'),'1');
  assert.equal(await page.textContent('#sites [data-assign=gold] .staff strong'),'0');
  await click('#harvest [data-assign=gold]');
  assert.deepEqual(await crew(),['gold']);
  await click('[data-unit=footman]');
  await ready();
  assert.ok(await page.isVisible('#wave-number'));
  assert.ok(await page.isVisible('#clock'));
  const board=await page.locator('#board').boundingBox();
  const x=board.x+board.width*.75,y=board.y+board.height*.47;
  if(touch)await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
  assert.equal(await page.textContent('#lumber'),'100');
  assert.equal(await page.locator('#roster .purchase .wood').count(),0);
  assert.equal(await page.textContent('#population'),'Pop. 2/10');
  assert.equal(await page.evaluate(()=>castleStrike.state.gold-castleStrike.state.stats.goldEarned),130);
  await click('#undo');
  assert.equal(await page.textContent('#lumber'),'100');
  await click('#redo');
  await click('#march');
  await ready();
  assert.equal(await page.evaluate(()=>castleStrike.state.wave),0);
  await advance(due);
  await page.waitForFunction(()=>document.getElementById('gold').textContent==='150');
  assert.equal(await page.textContent('#lumber'),'100');
  await shot('deposit');
  await click('#keep');
  await advance(34.2);
  await page.waitForFunction(()=>castleStrike.state.wave===1,null,{timeout:6500});
  await live('#keep-panel');
  assert.match(await page.textContent('#keep-wave'),/Wave 2 in/);
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].sent),1);
  assert.ok(await page.isHidden('#refund-worker'));
  await click('#keep-panel .close');
  assert.ok(await page.isHidden('#score-toggle.urgent'));
  assert.equal(await page.textContent('#clock-label'),'Next in');
  assert.equal(await page.textContent('#wave-number'),'1');
  assert.ok(await page.isDisabled('#undo'));
  await click('#pause');
  assert.ok(await page.evaluate(()=>castleStrike.state.paused));
  await click('#pause');
  await click('#home');
  const before=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).muster,FRONTIER_KEY);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),'untouched');
  await page.reload();
  await click('#continue');
  await ready();
  assert.deepEqual(await crew(),['gold']);
  assert.ok(await page.evaluate(()=>castleStrike.state.muster.leaders[0].lumber)>=before.leaders[0].lumber);
  await click('#home');
  // The keep stays open when a player skips the entire first formation.
  await click('#new');
  await click('#accept');
  await click('#begin');await click('#pregame-start');
  await ready();
  // Wait past a full trip. Without a purchase neither resource increases.
  await advance(26);
  await page.waitForSelector('#score-toggle.urgent');
  assert.deepEqual(await crew(),[]);
  assert.equal(await page.evaluate(()=>castleStrike.state.stats.goldEarned),0);
  assert.equal(await page.textContent('#lumber'),'100');
  assert.equal(await page.textContent('#gold'),'300');
  await click('#harvest [data-assign=gold]');
  await live('#keep-panel');
  assert.equal(await page.textContent('#used-places'),'0 / 10');
  await click('[data-hire=gold]');
  const firstLoad=await minerDue();
  assert.equal(await page.textContent('#keep-gold'),'225');
  assert.equal(await page.textContent('#gold-total'),'225');
  await advance(34.2);
  await page.waitForFunction(()=>castleStrike.state.wave===1,null,{timeout:6500});
  await live('#keep-panel');
  assert.equal(await page.textContent('#keep-wood'),'100');
  assert.ok(await page.evaluate(()=>castleStrike.state.muster.leaders[0].sent===0&&castleStrike.state.muster.leaders[3].sent>0));
  await click('#keep-panel .close');
  await advance(firstLoad-5);
  await page.waitForFunction(()=>{
    const label=document.getElementById('preview-label');
    return label.textContent.includes('Returning')&&getComputedStyle(label).visibility==='visible';
  });
  assert.equal(await page.textContent('#lumber'),'100');
  assert.equal(await page.textContent('#gold'),'225');
  await shot('working');
  // Seed the wallet one load short of each purchase to exercise live updates.
  await fund(300);
  await click('[data-work=hall]');
  await click('#keep-page');
  assert.ok(await page.isVisible('#expansion'));
  assert.ok(await page.isHidden('#crew'));
  assert.ok(await page.isDisabled('#upgrade-keep'));
  await advance(firstLoad);
  await page.waitForFunction(()=>!document.getElementById('upgrade-keep').disabled,null,{timeout:6500});
  assert.equal(await page.textContent('#keep-gold'),'320');
  await click('#upgrade-keep');
  assert.equal(await page.textContent('#lumber'),'50');
  await fund(160);
  await click('#forge');
  await live('#smithy');
  await fits();
  assert.ok(await page.isDisabled('[data-tech=power]'));
  await advance(Math.max(69.5,firstLoad+tripTicks('gold',0)/10));
  await page.waitForFunction(()=>castleStrike.state.wave===2,null,{timeout:6500});
  await live('#smithy');
  assert.match(await page.textContent('#forge-wave'),/Wave 4 in/);
  assert.equal(await page.textContent('#wave-number'),'2');
  assert.ok(await page.isEnabled('[data-tech=power]'));
  await shot('armory');
  assert.ok(await page.isVisible('#forge-focus .role-badge'));
  await click('[data-tech=power]');
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].forge.power),1);
  await click('#smithy .close');
  // Give this empty army enough funds to exercise Academy and its nested preview.
  await fund(1250,800);
  await click('#keep');
  await click('#keep-page');
  await click('#upgrade-keep');
  await click('[data-work=academy]');
  await live('#smithy');
  assert.equal(await page.textContent('#forge-title'),'Academy');
  await fits();
  await shot('academy');
  await click('#try-skill');
  await live('#codex');
  await click('#codex .close');
  await live('#smithy');
  await click('#return-keep');
  await live('#keep-panel');
  assert.equal(await page.getAttribute('#keep-panel .crest canvas','data-level'),'3');
  await click('#crew-page');
  const buy=async job=>click('[data-industry='+job+']');
  await buy('gold');
  await buy('lumber');
  assert.match(await page.textContent('[data-resource=gold] .load'),/23 gold/);
  assert.match(await page.textContent('[data-resource=lumber] .load'),/15 lumber/);
  await buy('gold');
  await buy('gold');
  assert.equal(await page.locator('[data-resource=gold] .ranks .lit').count(),3);
  assert.ok(await page.isDisabled('[data-industry=gold]'));
  await shot('industry');
  await click('#keep-page');
  await click('[data-open=armory]');
  assert.equal(await page.textContent('#forge-title'),'Armory');
  await click('#smithy .close');
  await shot('estate');
  await click('#home');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),'untouched');
  // Both locked buildings stay in their own view through Keep upgrades.
  await click('#new');
  await click('#accept');
  await click('#begin');await click('#pregame-start');
  await ready();
  for(const [building,tier] of [['Armory','II'],['Academy','III']]){
    const key=building.toLowerCase();
    await click('#sites [data-work='+key+']');
    await live('#smithy');
    assert.ok(await page.isHidden('#keep-panel'));
    assert.equal(await page.textContent('#forge-title'),building);
    assert.equal(await page.textContent('#forge-requirement'),building+' opens at Keep '+tier);
    assert.ok(await page.isDisabled('#forge-upgrade-keep'));
    assert.ok(await page.isDisabled(key==='armory'?'[data-tech=power]':'#train-skill'));
    await fits();
    await shot('locked-'+key);
    if(key==='armory')await click('#smithy .close');
  }
  await fund(3000,2000);
  await page.waitForSelector('#forge-upgrade-keep:enabled');
  await click('#forge-upgrade-keep');
  assert.equal(await page.textContent('#forge-title'),'Academy');
  assert.ok(await page.isVisible('#forge-lock'));
  assert.match(await page.textContent('#forge-upgrade-keep'),/Keep III/);
  await click('#forge-upgrade-keep');
  assert.ok(await page.isHidden('#forge-lock'));
  assert.ok(await page.isVisible('#skill-shop'));
  await click('#smithy .close');
  // Fill the house, try to recruit, then build and hire above the old cap.
  // The cottage itself and its caption both open the same housing controls.
  const cottage=await page.locator('#sites [data-work=village]').boundingBox();
  const center=cottage.x+cottage.width/2,roof=cottage.y-(touch?17:45);
  if(touch)await page.touchscreen.tap(center,roof);
  else await page.mouse.click(center,roof);
  await live('#keep-panel');
  await page.evaluate(()=>{
    for(let i=0;i<10;i++)document.querySelector('[data-hire=gold]').click();
  });
  assert.equal(await page.textContent('#used-places'),'10 / 10');
  assert.ok(await page.isDisabled('[data-hire=lumber]'));
  assert.match(await page.textContent('#crew-note'),/Build a house/);
  await shot('full');
  await click('#keep-panel .close');
  await click('[data-unit=footman]');
  assert.ok(await page.isVisible('#housing'));
  await click('#build-house');
  assert.equal(await page.textContent('#house-count'),'2 houses');
  await click('[data-hire=lumber]');
  assert.equal(await page.textContent('#population'),'Pop. 11/20');
  await click('#keep-panel .close');
  await click('#sites [data-work=village]');
  assert.ok(await page.isVisible('#housing'));
  const buildFour=()=>page.evaluate(()=>{
    for(let i=0;i<4;i++)document.getElementById('build-house').click();
  });
  await buildFour();
  assert.equal(await page.textContent('#used-places'),'11 / 60');
  assert.ok(await page.isEnabled('#build-house'));
  await buildFour();
  assert.equal(await page.textContent('#house-count'),'10 houses');
  assert.equal(await page.textContent('#used-places'),'11 / 100');
  assert.ok(await page.isDisabled('#build-house'));
  await fits();
  await click('#keep-panel .close');
  await shot('village');
  // Preview all three lessons, train, then verify both buildings after a reload.
  await fund(2400,1200);
  await page.evaluate(()=>{
    const result=castleStrike.game.command({type:'recruit',id:'footman',slot:18});
    if(!result.ok)throw Error(result.message);
  });
  await click('#sites [data-work=academy]');
  await fits();
  assert.equal(await page.locator('#skill-grid .role-badge').count(),10);
  assert.ok(await page.isVisible('#skill-picture .role-badge'));
  await shot('academy');
  for(const [i,move] of LESSONS.footman.entries()){
    await click('[data-lesson="'+(i+1)+'"]');
    assert.equal(await page.textContent('.move-name'),move.name);
    assert.ok((await page.textContent('.move-text')).includes(move.text));
    assert.equal(await page.getAttribute('[data-pose=special]','aria-pressed'),'true');
    assert.ok(await page.locator('#codex .close').evaluate(el=>el.getBoundingClientRect().top>=0));
    if(i===2)await shot('preview');
    await click('.back-to-academy button');
    await click('#train-skill');
    assert.equal(await page.locator('#skill-next .learned').count(),i+1);
  }
  assert.ok(await page.isDisabled('#train-skill'));
  await click('#army-tab');
  await click('#forge-next');
  await click('[data-tech=health]');
  await click('#smithy .close');
  await page.reload();
  await click('#continue');
  await ready();
  assert.deepEqual(await page.evaluate(()=>{
    const leader=castleStrike.state.muster.leaders[0];
    return [leader.skills.footman,leader.forge.health];
  }),[3,1]);
  assert.equal(await page.locator('#roster .role-badge').count(),11);
  const infantryBadge=page.locator('[data-unit=footman] .role-badge');
  assert.equal(await infantryBadge.getAttribute('data-role'),'frontline');
  assert.ok(await infantryBadge.isVisible());
  if(touch){
    const card=page.locator('[data-unit=footman]');
    await card.scrollIntoViewIfNeeded();
    const {x,y,width,height}=await card.boundingBox();
    const session=await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
    await page.waitForSelector('#field-hint');
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await session.detach();
    assert.match(await page.innerText('#field-hint'),/Infantry/);
  }else{
    await page.hover('[data-unit=footman]');
    assert.ok(await page.isVisible('#details'));
    assert.match(await page.innerText('#details'),/Infantry/i);
    assert.match(await page.innerText('#details .counter'),/Siren \(Magic\)/);
    await page.hover('#line-help');
    await page.waitForSelector('#field-hint');
  }
  await click('#line-help');
  assert.match(await page.innerText('#field-hint'),/Sunwall/);
  await click('#line-help');
  assert.ok(await page.isHidden('#field-hint'));
  // Reallocate the whole workforce, then place the last troop by hand.
  await advance(36);
  await fund(10000,3000);
  await click('#keep');
  await click('#crew-page');
  await click('#dismiss-worker');
  await page.selectOption('#dismiss-count','11');
  assert.match(await page.innerText('#consequence'),/stops all deliveries/);
  await click('#accept');
  await page.waitForFunction(()=>!castleStrike.state.muster.leaders[0].peasants.length);
  await click('#keep-panel .close');
  await page.evaluate(()=>{
    const {game,state}=castleStrike;
    for(const [slot,p] of state.muster.leaders[0].slots.entries()){
      if(!p&&slot<99){
        const result=game.command({type:'recruit',id:'footman',slot});
        if(!result.ok)throw Error(result.message);
      }
    }
  });
  await click('[data-unit=footman]');
  await ready();
  await click('#board [data-cell="99"]');
  assert.equal(await page.textContent('#population'),'Pop. 100/100');
  assert.equal(await page.locator('#board .occupied').count(),100);
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].slots[99].id),'footman');
  assert.ok(await page.locator('#formation-caption').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('full-army');
  await page.goto(url+'?mode=skirmish');
  await page.waitForFunction(()=>window.castleStrike);
  assert.equal(await page.locator('#modes').count(),0);
  assert.match(await page.textContent('#new'),/battle/);
  await click('#menu .help');
  assert.equal(await page.locator('#guide details[open]').count(),0);
  await click('#guide details:first-of-type summary');
  assert.equal(await page.locator('#guide details[open]').count(),1);
  await click('#guide .gold');
  // Try a paid opener after an existing save. Switching options only
  // previews purchases, and a mirror matchup survives a round trip.
  await click('[data-size="1"]');
  await page.selectOption('#foe1','alliance');
  assert.ok(await page.isHidden('#foe2'));
  const stored=await page.evaluate(key=>localStorage.getItem(key),FRONTIER_KEY);
  await click('#new');
  await click('#accept');
  assert.equal(await page.getAttribute('[data-plan=manual]','aria-pressed'),'true');
  await click('[data-plan=settle]');
  assert.equal(await page.textContent('#plan-cost'),'Spend 245 gold at the start.');
  await click('[data-plan=strike]');
  assert.equal(await page.textContent('#plan-cost'),'Spend 285 gold at the start.');
  assert.ok(await page.evaluate(([key,save])=>localStorage.getItem(key)===save,[FRONTIER_KEY,stored]));
  await click('#begin');await click('#pregame-start');
  await ready();
  assert.deepEqual(await crew(),['gold']);
  assert.equal(await page.locator('#board .occupied').count(),2);
  assert.equal(await page.locator('#board .covered').count(),1);
  assert.equal(await page.getAttribute('#snap','aria-pressed'),'false');
  await click('#snap');
  assert.equal(await page.getAttribute('#snap','aria-pressed'),'true');
  await advance(36);
  await page.waitForFunction(()=>castleStrike.state.wave===1);
  await page.evaluate(()=>{castleStrike.state.structures[1].hp-=50;});
  await page.waitForSelector('#player.attacked');
  assert.match(await page.getAttribute('#player','aria-label'),/Forward tower under attack/);
  await click('#player');
  await ready();
  assert.ok(await page.evaluate(()=>Math.abs(castleStrike.battlefield.center.x-castleStrike.state.structures[1].x)<.1));
  await click('#home');
  await page.reload();
  await page.waitForFunction(()=>!!window.castleStrike);
  assert.equal(await page.inputValue('#foe1'),'alliance');
  assert.equal(await page.getAttribute('#snap','aria-pressed'),'true');
  await page.close();
  console.log('Frontier '+width+'x'+height+' passed');
}
try{
  await check(1366,768,false);
  await check(390,844,true);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
