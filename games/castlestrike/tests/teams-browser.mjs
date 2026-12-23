// Run after npm run build:castle. Exercise the real offline bundles with no network.
import assert from 'node:assert/strict';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { YARD_WIDTH,YARD_DEPTH } from '../skirmish/board.js';
import { KEY } from '../skirmish/lineup.js';
import { SAVE_KEY as DUEL } from '../skirmish/muster.js';

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:'playwright');
const browser=await chromium.launch({
  headless:true,
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
// The former 3v3 ruleset is exercised only in a private regression fixture.
const fixture=new URL('../../../dist/legacy-teams-'+process.pid+'.html',import.meta.url);
const pageSource=await readFile(new URL('../../../dist/Castle-Strike.html',import.meta.url),'utf8');
await writeFile(fixture,pageSource.replace('<body data-mode="frontier">','<body data-mode="skirmish">'));
const url=fixture.href;
const errors=[];
async function launch(width,height,touch=false){
  const page=await browser.newPage({viewport:{width,height},offline:true,hasTouch:touch,isMobile:touch});
  // These checks drive solo battles, which live on the menu's vs AI tab.
  await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request '+r.url());});
  await page.goto(url);
  await page.waitForFunction(()=>!!window.castleStrike);
  return page;
}
// The six painted seals must each land on a distinct atlas tile. Check hit
// targets too, including the narrow portrait screen where the menu stacks.
async function checkStandards(page){
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#menu footer, #menu #credits-button, #menu a[href*="duel" i]').count(),0);
  assert.doesNotMatch(await page.locator('#menu').innerText(),/credits|manual march|1v1/i);
  const seals=await page.locator('[data-faction]').evaluateAll(buttons=>buttons.map(b=>{
    const crest=b.querySelector('.crest'),style=getComputedStyle(crest);
    const {left,top,width,height}=crest.getBoundingClientRect();
    return {tile:style.backgroundPosition,art:style.backgroundImage!=='none',
      hit:b.contains(document.elementFromPoint(left+width/2,top+height/2)),
      square:width>34&&Math.abs(width-height)<1};
  }));
  assert.equal(new Set(seals.map(s=>s.tile)).size,6);
  assert.ok(seals.every(s=>s.hit&&s.art&&s.square),JSON.stringify(seals));
  const vows=new Set();
  for(const id of ['undead','grove','storm','oath','horde','alliance']){
    const button=page.locator('[data-faction='+id+']');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await button.locator('span').textContent(),await page.locator('#house').textContent());
    vows.add(await page.locator('#vow blockquote').textContent());
  }
  assert.equal(vows.size,6);
}
async function checkField(page){
  await page.waitForFunction(()=>castleStrike.battlefield?.renderer?.info.render.frame>1&&!castleStrike.battlefield.cameraTarget);
  const covered=await page.evaluate(()=>{
    const boxes=[...document.querySelectorAll('#board button,#march,#keep,#forge,#mines button')];
    return boxes.filter(b=>{
      const r=b.getBoundingClientRect();
      return !r.width||!r.height||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(b=>b.outerHTML.slice(0,90));
  });
  assert.deepEqual(covered,[]);
}
const cell=n=>'[data-cell="'+n+'"]';
async function screenshot(page,name){
  if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/'+name+'.png'});
}
async function checkMap(page){
  await page.waitForFunction(()=>castleStrike.battlefield.overview&&!castleStrike.battlefield.cameraTarget);
  assert.equal(await page.locator('#camps .camp:visible').count(),3);
  assert.ok(await page.evaluate(()=>{
    const field=castleStrike.battlefield;
    const previews=field.renderedState.units.filter(u=>u.rosterId==='plan');
    return new Set(previews.map(u=>u.commander)).size===3 && previews.every(u=>u.team==='player'&&u.x<-90&&u.heading===Math.PI/2)
      && field.structures.size===10 && castleStrike.state.structures.every(b=>{
        const p=field.project(b.x,b.z);
        return p.x>0&&p.x<field.viewWidth&&p.y>0&&p.y<field.viewHeight;
      });
  }));
}
try {
  const page=await launch(1440,900);
  const click=s=>page.locator(s).click();
  await page.evaluate(key=>localStorage.setItem(key,'duel-save'),DUEL);
  assert.equal(await page.locator('[data-faction]').count(),6);
  await checkStandards(page);
  await screenshot(page,'teams-factions');
  await click('#menu .preferences');
  assert.ok(await page.isChecked('#blood'));
  await page.locator('#loudness').fill('48');
  await click('#listen');
  await page.waitForFunction(()=>castleStrike.audio.combatEvents.size>0);
  await click('#effects-panel .gold');
  await page.waitForFunction(()=>castleStrike.audio.combatEvents.size===0);
  await click('#menu .codex');
  for(const f of ['alliance','horde','grove','storm','oath','undead']){
    await click('[data-tab="'+f+'"]');
    assert.equal(await page.locator('#book-units button').count(),10);
    assert.ok(await page.locator('.display-case').evaluate(el=>getComputedStyle(el,'::before').backgroundImage.includes('url(')));
    for(const button of await page.locator('#book-units button').all()){
      await button.click();
      assert.equal(await page.locator('#book-entry strong').textContent(),await button.innerText());
      assert.match(await page.locator('#book-entry').innerText(),/Weak to/);
    }
  }
  await click('[data-entry=deathknight]');
  const imageSignature=()=>page.locator('#figure').evaluate(c=>{
    const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let hash=0;
    for(let i=3;i<bytes.length;i+=16)hash=(Math.imul(31,hash)+bytes[i])>>>0;
    return hash;
  });
  const waitForPose=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  await page.emulateMedia({reducedMotion:'reduce'});
  await click('[data-pose=idle]');await waitForPose();
  const still=await imageSignature();
  assert.ok(still);
  await page.locator('#figure').press('ArrowRight');await waitForPose();
  const turned=await imageSignature();
  assert.notEqual(turned,still);
  await waitForPose();
  assert.equal(await imageSignature(),turned);
  await page.emulateMedia({reducedMotion:'no-preference'});
  for(const mode of ['march','attack','special']){
    await click('[data-pose='+mode+']');
    await waitForPose();
    const initial=await imageSignature();
    await page.waitForFunction(before=>{
      const c=document.querySelector('#figure');
      const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let hash=0;
      for(let i=3;i<bytes.length;i+=16)hash=(Math.imul(31,hash)+bytes[i])>>>0;
      return hash!==before;
    },initial);
  }
  await page.waitForFunction(()=>castleStrike.audio.effectBuffers.has('special-deathknight'));
  await screenshot(page,'teams-book');
  await click('#counter-link');
  assert.equal(await page.locator('#book-entry strong').textContent(),'Tempest');
  await click('#codex .close');
  await click('#menu .help');
  await click('#guide #credits-button');
  assert.ok(await page.isVisible('#credits[open] #notices'));
  await click('#credits .close');
  assert.ok(await page.isVisible('#guide[open]'));
  await click('#guide .gold');
  await click('#new');
  await checkField(page);
  assert.deepEqual(await page.evaluate(()=>castleStrike.state.muster.leaders.map(l=>l.faction).sort()),['alliance','grove','horde','oath','storm','undead']);
  assert.equal(await page.locator('#roster .troop').count(),10);
  assert.equal(await page.locator('#board button').count(),100);
  assert.ok(await page.locator('#march').isDisabled());
  // A guide square can hold two distinct points. An occupied spot doesn't
  // cancel the purchase or charge the player when they click it again.
  await click('#grid-toggle');
  assert.equal(await page.locator('#grid-toggle').getAttribute('aria-pressed'),'false');
  const yard=await page.locator('#board').boundingBox();
  const at=(x,z)=>[yard.x+yard.width*(.5+x/YARD_WIDTH),yard.y+yard.height*(.5+z/YARD_DEPTH)];
  // Drag a recruit from the card rack. Fine adjustments and history work
  // with the visual guide turned off, including a full pre-battle refund.
  const cardBox=await page.locator('[data-unit=footman]').boundingBox();
  await page.mouse.move(cardBox.x+cardBox.width/2,cardBox.y+cardBox.height/2);
  await page.mouse.down();
  await page.mouse.move(...at(0,0),{steps:8});
  await page.mouse.up();
  assert.equal(await page.locator('#gold').textContent(),'205');
  await click('#tokens');
  assert.ok(await page.isVisible('#board.tokens .occupied .art'));
  await page.mouse.click(...at(0,0));
  await page.keyboard.press('ArrowRight');
  const singlePoint=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.find(Boolean).point);
  const adjusted=await singlePoint();
  assert.ok(Math.abs(adjusted.x-.1)<.04);
  await page.keyboard.press('Control+z');
  assert.ok(Math.abs((await singlePoint()).x)<.04);
  await click('#redo');
  assert.deepEqual(await singlePoint(),adjusted);
  await click('#tokens');
  await click('#undo');await click('#undo');
  assert.equal(await page.locator('#gold').textContent(),'300');
  assert.equal(await page.locator('#board .occupied').count(),0);
  const first=at(9.25,-4.45),second=at(10.05,-2.63);
  await click('[data-unit=footman]');
  await page.mouse.click(...first);
  await click('[data-unit=footman]');
  await page.mouse.click(...first);
  assert.equal(await page.locator('#gold').textContent(),'205');
  await page.mouse.click(...second);
  const points=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.filter(Boolean).map(u=>u.point).sort((a,b)=>a.x-b.x));
  const placed=await points();
  assert.equal(placed.length,2);
  assert.ok(Math.abs(placed[0].x-9.25)<.1&&Math.abs(placed[0].z+4.45)<.1);
  assert.ok(Math.abs(placed[1].x-10.05)<.1&&Math.abs(placed[1].z+2.63)<.1);
  await click('#grid-toggle');
  assert.equal(await page.locator('#board.guided').count(),1);
  assert.deepEqual(await points(),placed);
  const third=at(-.55,1.23);
  await page.mouse.move(...first);
  await page.mouse.down();
  await page.mouse.move(...third,{steps:4});
  await page.mouse.up();
  const moved=await points();
  assert.ok(Math.abs(moved[0].x+.55)<.1&&Math.abs(moved[0].z-1.23)<.1);
  assert.deepEqual(moved[1],placed[1]);
  for(const location of [third,second]){
    await page.mouse.click(...location);
    await click('#dismiss');
  }
  assert.equal(await page.locator('#gold').textContent(),'300');
  await click('[data-site="0"]');
  assert.equal(await page.locator('#gold').textContent(),'180');
  await click('[data-mine="0"]');
  await click('[data-unit=footman]');
  await click(cell(49));
  await click('[data-unit=archer]');
  assert.ok(await page.isVisible(cell(42)+'.hint.guard'));
  await click(cell(42));
  assert.ok(await page.locator(cell(42)+'.covered').isVisible());
  await page.locator(cell(42)).dragTo(page.locator(cell(1)));
  assert.ok(await page.locator(cell(1)+'.occupied').isVisible());
  await click(cell(1));
  await click(cell(42));
  await click(cell(49));
  assert.match(await page.innerText('#inspection'),/430 \/ 430 HP/);
  assert.match(await page.innerText('#inspection'),/Shieldbreaker/);
  await click('#rank');
  assert.match(await page.innerText('#inspection'),/568 \/ 568 HP/);
  await click('#close-unit');
  assert.ok(await page.isVisible('[data-unit=archer]'));
  await click(cell(42));
  assert.match(await page.innerText('#inspection'),/70 shield/);
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#inspection'));
  await click(cell(49));
  await screenshot(page,'teams-camp');
  await click('#map-view');
  await checkMap(page);
  assert.equal(await page.locator('#sites button:visible').count(),0);
  await click('#my-camp');
  await checkField(page);
  assert.ok(await page.evaluate(async()=>{
    const audio=castleStrike.audio;
    await audio.effectsReady;
    return audio.enabled && audio.effectBuffers.size>=20 && !audio.effectErrors.length;
  }));
  // Sample the entry animation itself, including the first frame. A bottom
  // offset on a top-anchored banner used to paint over the entire bridge.
  await page.evaluate(()=>{
    const banner=document.getElementById('wave-flash');
    window.flashHeights=[];
    const observer=new MutationObserver(()=>{
      const animation=banner.getAnimations()[0];
      if(banner.hidden||!animation)return;
      const original=animation.currentTime;
      for(const t of [0,65,145,240]){
        animation.currentTime=t;
        window.flashHeights.push(banner.offsetHeight);
      }
      animation.currentTime=original;
      observer.disconnect();
    });
    observer.observe(banner,{attributes:true,attributeFilter:['hidden']});
  });
  await click('#march');
  await page.waitForFunction(()=>castleStrike.battlefield.following&&!castleStrike.battlefield.cameraTarget);
  const heights=await page.evaluate(()=>window.flashHeights);
  assert.equal(heights.length,4);
  assert.ok(heights.every(h=>h>0&&h<=60),'Wave announcement heights '+heights.join(', '));
  assert.ok(await page.isVisible('#radar'));
  await page.keyboard.press('Tab');
  await page.waitForSelector('#scores[open]');
  assert.equal(await page.locator('.score-row').count(),6);
  assert.equal(await page.locator('.score-row .unknown').count(),2);
  const scoreTick=await page.evaluate(()=>castleStrike.state.muster.tick);
  await page.waitForFunction(tick=>castleStrike.state.muster.tick>tick,scoreTick);
  await page.keyboard.press('Tab');
  await page.waitForSelector('#scores',{state:'hidden'});
  await click('#scout');
  assert.ok(await page.locator('[data-sighting]').count()>=1);
  await click('[data-chief="4"]');
  assert.equal(await page.locator('[data-sighting]').count(),0);
  assert.ok(await page.isHidden('#answer-wave'));
  await click('[data-chief="3"]');
  assert.ok(await page.isVisible('#answer-wave'));
  await page.locator('[data-sighting]').first().click();
  assert.ok(await page.isVisible('#codex'));
  await click('#codex .close');
  await click('#intel .close');
  await click('#radar');
  await page.waitForFunction(()=>!castleStrike.battlefield.following&&Math.abs(castleStrike.battlefield.center.x)<2);
  await click('#map-view');
  await checkMap(page);
  assert.deepEqual(await page.evaluate(()=>[...new Set(castleStrike.state.units.map(u=>u.commander))]),[0,3]);
  await page.evaluate(()=>castleStrike.game.update(20));
  await screenshot(page,'teams-battle');
  await click('#pause');
  await page.waitForSelector('#break');
  // Click the model on the canvas, including through the pause UI.
  const point=await page.evaluate(()=>{
    const field=castleStrike.battlefield;
    const unit=castleStrike.state.units.find(u=>u.team==='enemy'&&u.hp>0);
    const {position:v,userData}=field.units.get(unit.id);
    const pos=field.project(v.x,v.z,v.y+userData.height*.55);
    const rect=field.canvas.getBoundingClientRect();
    return {id:unit.id,type:unit.unitId,x:pos.x+rect.left,y:pos.y+rect.top};
  });
  await page.mouse.click(point.x,point.y);
  assert.equal(await page.evaluate(()=>castleStrike.battlefield.selected),point.id);
  assert.match(await page.innerText('#line-tip'),/Enemy/);
  const life=await page.innerText('#inspection .life');
  await page.evaluate(id=>{castleStrike.state.units.find(u=>u.id===id).hp-=1;},point.id);
  await page.waitForFunction(before=>document.querySelector('#inspection .life').innerText!==before,life);
  const current=await page.innerText('#inspection .life');
  await click('#inspection');
  assert.equal(await page.locator('#book-units [aria-pressed=true]').getAttribute('data-entry'),point.type);
  assert.ok((await page.innerText('#book-entry .vitals')).startsWith(current));
  const pausedTick=await page.evaluate(()=>castleStrike.state.muster.tick);
  await click('[data-pose=march]');
  await waitForPose();
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.tick),pausedTick);
  await click('#codex .close');
  await click('#resume');
  await page.evaluate(()=>castleStrike.game.update(15));
  await page.waitForFunction(()=>castleStrike.state.wave>=2);
  await page.waitForSelector('#wave:text("Vale")');
  assert.ok(await page.evaluate(()=>castleStrike.state.muster.leaders[1].sent>0&&castleStrike.state.muster.leaders[4].sent>0));
  await click('#pause');
  await page.waitForSelector('#break');
  await click('#break .preferences');
  await click('#blood');
  await click('#feedback');
  await click('#effects-panel .gold');
  assert.ok(await page.evaluate(()=>{
    const a=castleStrike.battlefield.aftermath;
    return !a.blood && [...a.particles,...a.scars.list].every(p=>!['blood','ichor'].includes(p.type));
  }));
  const tick=await page.evaluate(()=>castleStrike.state.muster.tick);
  await page.keyboard.press('f');
  await checkField(page);
  await click(cell(42));
  await click(cell(2));
  await click('#home');
  await page.reload();
  await page.waitForSelector('#continue');
  assert.equal(await page.isChecked('#blood'),false);
  assert.equal(await page.isChecked('#feedback'),false);
  assert.equal(await page.inputValue('#loudness'),'48');
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.tick),tick);
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].slots[2].id),'archer');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),DUEL),'duel-save');
  await click('#continue');
  await page.evaluate(()=>{for(const b of castleStrike.state.structures)if(b.team==='enemy')b.hp=0;});
  await page.waitForSelector('#result[open]');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),KEY),null);
  assert.equal(await page.locator('#debrief section>div').count(),6);
  await click('#show-report');
  assert.equal(await page.locator('#scores.final .score-row').count(),6);
  assert.equal(await page.locator('.history-plot polyline').count(),2);
  await click('#scores .close');
  await click('#rematch');
  await checkField(page);
  await click('#repeat');
  await click('[data-unit=footman]');
  await click(cell(49));
  await click(cell(59));
  assert.equal(await page.locator('#board .occupied').count(),2);
  await click('#repeat');
  await page.keyboard.press('Escape');
  await click(cell(49));await click('#dismiss');
  await click(cell(59));await click('#dismiss');
  assert.equal(await page.innerText('#gold'),'300');
  await click('[data-unit=footman]');await click(cell(49));await click(cell(49));
  await click('#rank');await click('#rank');
  assert.equal(await page.locator('[data-branch]').count(),2);
  await click('#paths .close');
  assert.equal(await page.innerText('#gold'),'138');
  await click('#rank');await click('[data-branch="2"]');
  assert.equal(await page.innerText('#line-title'),'Dawnblade');
  assert.ok(await page.isDisabled('#rank'));
  await click('#service-button');
  assert.match(await page.innerText('#service'),/cleave/);
  assert.match(await page.innerText('#service'),/1.65m/);
  await click('#service .close');
  await click('#dismiss');
  assert.equal(await page.innerText('#gold'),'300');
  await click('[data-unit=gryphon]');
  assert.ok(await page.isDisabled('#upgrade-keep'));
  assert.match(await page.innerText('#keep-note'),/Keep III/);
  await click('#keep-panel .close');
  await page.evaluate(()=>{const s=castleStrike.state;s.gold=s.muster.leaders[0].gold=1160;});
  await click('[data-work=hall]');
  await click('#upgrade-keep');
  await click('[data-work=armory]');
  assert.ok(await page.isDisabled('#skill-tab'));
  await click('#smithy .gold');
  await click('#keep');
  await click('#upgrade-keep');
  await click('[data-work=academy]');
  assert.equal(await page.locator('#skill-tab').getAttribute('aria-pressed'),'true');
  await click('#army-tab');
  await click('[data-tech=health]');
  assert.equal(await page.locator('#forge-gold').textContent(),'120');
  assert.equal(await page.locator('.tech.health .lit').count(),1);
  assert.ok(await page.locator('[data-tech=health]').isDisabled());
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].forge.health),1);
  await click('#smithy .gold');
  await click('[data-unit=footman]');
  await click(cell(49));
  await click('#march');
  await click('#follow');
  assert.equal(await page.locator('#follow').getAttribute('aria-pressed'),'false');
  await click('#follow');
  await page.waitForFunction(()=>castleStrike.battlefield.following && castleStrike.battlefield.center.x<-30);
  assert.equal(await page.evaluate(()=>castleStrike.state.units.find(u=>u.commander===0).maxHp),460);
  await page.evaluate(()=>{castleStrike.game.update(40);});
  await click(cell(49).replace('data-cell','data-mini'));
  await checkField(page);
  await click('#forge');
  assert.equal(await page.locator('#skill-tab').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-student]').count(),10);
  assert.equal(await page.locator('#skill-name').textContent(),'Shieldbreaker');
  await click('[data-student=archer]');
  assert.ok(await page.isDisabled('#train-skill'));
  await click('[data-student=footman]');
  await click('#train-skill');
  assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].skills.footman),1);
  assert.match(await page.innerText('#skill-current'),/29 damage/);
  assert.match(await page.innerText('#skill-next [data-lesson="1"].learned'),/Shield Hook/i);
  await click('#try-skill');
  assert.equal(await page.locator('[data-pose=special]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.textContent('#book-entry .move-name'),'Gilded Mantle');
  await click('#codex .close');
  assert.ok(await page.isVisible('#smithy'));
  await click('#smithy .gold');
  await page.close();

  const dead=await launch(1280,800);
  await dead.locator('[data-faction=undead]').click();
  await dead.locator('#ally1').selectOption('undead');
  await dead.locator('#ally2').selectOption('horde');
  await dead.locator('#new').click();
  await checkField(dead);
  assert.deepEqual(await dead.evaluate(()=>castleStrike.state.muster.leaders.slice(0,3).map(l=>l.faction)),['undead','undead','horde']);
  await dead.locator('[data-unit=necromancer]').click();
  await dead.locator(cell(42)).click();
  await dead.locator('[data-unit=skeleton]').click();
  await dead.locator(cell(49)).click();
  await dead.locator('[data-unit=graveengine]').hover();
  await dead.waitForSelector('#details');
  await screenshot(dead,'teams-veilbound');
  await dead.locator('#march').click();
  await dead.evaluate(()=>castleStrike.game.update(34));
  await dead.waitForFunction(()=>castleStrike.state.units.some(u=>u.summonedBy && u.commander===0));
  await dead.close();

  const phone=await launch(390,844,true);
  const tap=s=>phone.locator(s).tap();
  await tap('#menu .preferences');
  await tap('#blood');
  await tap('#effects-panel .gold');
  await checkStandards(phone);
  await tap('[data-faction=horde]');
  await screenshot(phone,'teams-mobile-factions');
  await tap('#menu .codex');
  await tap('[data-entry=ironmaw]');
  await tap('[data-pose=march]');
  assert.equal(await phone.locator('[data-pose=march]').getAttribute('aria-pressed'),'true');
  assert.ok(await phone.locator('#figure').isVisible());
  await screenshot(phone,'teams-mobile-book');
  await tap('#codex .close');
  await tap('#new');
  await checkField(phone);
  await tap('#go-town');
  await phone.waitForFunction(()=>!castleStrike.battlefield.cameraTarget);
  assert.equal(await phone.locator('#sites button:visible').count(),5);
  await tap('[data-work=academy]');
  assert.match(await phone.innerText('#keep-note'),/Keep III/);
  assert.ok(await phone.isDisabled('#upgrade-keep'));
  await tap('#keep-panel .close');
  await tap('[data-site="1"]');
  await tap('#go-formation');
  await checkField(phone);
  await tap('[data-unit=grunt]');
  const mobileYard=await phone.locator('#board').boundingBox();
  await phone.touchscreen.tap(mobileYard.x+mobileYard.width*.95,mobileYard.y+mobileYard.height*.95);
  const tapped=await phone.evaluate(()=>castleStrike.state.muster.leaders[0].slots[99].point);
  assert.ok(Math.abs(tapped.x-YARD_WIDTH*.45)<.15&&Math.abs(tapped.z-YARD_DEPTH*.45)<.15);
  await tap(cell(99));
  assert.match(await phone.innerText('#inspection'),/Armor/);
  assert.ok(await phone.locator('#inspect-stats').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight));
  await tap('#service-button');
  await tap('#service .close');
  await tap('#close-unit');
  await tap('#score-toggle');
  assert.ok(await phone.locator('#scores').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await tap('#scores .close');
  assert.equal(await phone.locator('#gold').textContent(),'50');
  await tap('#march');
  await phone.waitForFunction(()=>castleStrike.state.wave===1);
  assert.equal(await phone.locator('#follow').getAttribute('aria-pressed'),'true');
  await tap('#map-view');
  await checkMap(phone);
  await tap('#map-view');
  assert.equal(await phone.locator('#follow').getAttribute('aria-pressed'),'false');
  await tap('#map-view');
  await checkMap(phone);
  await screenshot(phone,'teams-mobile-map');
  await tap('[data-jump="1"]');
  await phone.waitForFunction(()=>castleStrike.battlefield.center.x>80);
  await tap('#map-view');
  await checkMap(phone);
  await tap('#march');
  await phone.setViewportSize({width:375,height:667});
  await checkField(phone);
  await screenshot(phone,'teams-mobile-camp');
  await tap(cell(99));
  await tap(cell(4));
  assert.equal(await phone.evaluate(()=>castleStrike.state.muster.leaders[0].slots[4].id),'grunt');
  await phone.close();
  assert.deepEqual(errors,[]);
  console.log('3v3 desktop and touch checks passed.');
} finally { await browser.close(); await unlink(fixture); }
