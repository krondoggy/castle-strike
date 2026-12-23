// Run after npm run build:castle.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { upgrade, WAVE } from '../skirmish/lineup.js';
import { XP_THRESHOLDS } from '../skirmish/lane-training.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  for(const [width,height] of [[1366,768],[375,667],[390,844],[740,360],[320,568]]){
    const touch=width<800,errors=[];
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.setDefaultTimeout(9500);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    const click=selector=>touch?page.tap(selector):page.click(selector);
    const fund=gold=>page.evaluate(n=>{castleStrike.state.gold=castleStrike.state.muster.leaders[0].gold=n;},gold);
    const shot=async name=>{
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/rank-'+width+'-'+name+'.png'});
    };
    await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await click('#menu [data-faction=alliance]');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="1"]');
    await click('#new');await click('[data-plan=strike]');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
    const slot=Number(await page.locator('#board .occupied').first().getAttribute('data-cell'));
    const cell='[data-cell="'+slot+'"]',mini='[data-mini="'+slot+'"]';
    const troop=()=>page.evaluate(j=>castleStrike.state.muster.leaders[0].slots[j],slot);
    const rankOne=await troop(),price=upgrade(rankOne);
    const checkBadges=async label=>{
      for(const marker of [cell,mini]){
        assert.equal(await page.textContent(marker+' .rank-badge'),label);
        assert.equal(await page.locator(marker+' .rank-badge').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
      }
    };
    await checkBadges('I');
    await fund(0);
    await page.waitForSelector(cell+'[data-rank-ready]',{state:'detached'});
    assert.match(await page.getAttribute(cell,'data-hint'),new RegExp('Promote for '+price+' gold'));
    await click(cell);
    assert.ok(await page.isDisabled('#rank'));
    assert.ok(await page.isDisabled('#rank-quick'));
    assert.match(await page.getAttribute('#rank-quick','data-hint'),/more gold/);
    await page.keyboard.press('u');
    assert.deepEqual(await troop(),rankOne);
    await fund(1000);
    await page.waitForSelector(cell+'[data-rank-ready]');
    assert.ok(await page.isEnabled('#rank'));
    assert.equal(await page.textContent('#rank-quick .rank-price'),String(price));
    const board=await page.locator('#board').boundingBox(),quick=await page.locator('#rank-quick').boundingBox();
    assert.ok(quick.x>=board.x+board.width||quick.y+quick.height<=board.y,'Keep the yard unobstructed');
    assert.ok(quick.y>=0&&quick.x+quick.width<=width);
    await shot('quick');
    if(!touch){
      await page.hover('#rank-quick');
      await page.waitForSelector('#field-hint');
      assert.match(await page.textContent('#field-hint'),/32%/);
    }
    await click('#rank-quick');
    await checkBadges('II');
    assert.equal((await troop()).rank,2);
    assert.equal(await page.evaluate(()=>castleStrike.state.gold),1000-price);
    const veteranPrice=upgrade(await troop());
    assert.equal(await page.textContent('#rank-quick .rank-price'),String(veteranPrice));
    await click('#rank-quick');
    await page.waitForSelector('#paths[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#paths[open]',{state:'hidden'});
    assert.equal((await troop()).rank,2);
    assert.equal(await page.evaluate(()=>castleStrike.state.gold),1000-price);
    if(touch)await click('#rank');else await page.keyboard.press('u');
    await click('#paths [data-branch="2"]');
    await checkBadges('III');
    assert.equal((await troop()).branch,2);
    assert.equal(await page.evaluate(()=>castleStrike.state.gold),1000-price-veteranPrice);
    assert.ok(await page.isDisabled('#rank'));
    assert.ok(await page.isHidden('#rank-quick'));
    assert.equal(await page.getAttribute(cell,'data-rank-ready'),null);
    await page.keyboard.press('Escape');
    await shot('board');
    if(!touch){
      const other='#board .occupied[data-rank-ready]';
      await click(other);
      await page.click(other,{button:'right'});
      assert.ok(await page.isHidden('#rank-quick'));
      const initial=await page.locator(cell).boundingBox();
      await page.mouse.move(initial.x+initial.width/2,initial.y+initial.height/2);
      await page.mouse.down();
      await page.mouse.move(board.x+board.width*.3,board.y+board.height*.3,{steps:6});
      await page.mouse.up();
      assert.ok((await page.locator('#board .rank-badge[data-rank="3"]').boundingBox()).x<board.x+board.width*.5);
    }
    if(!touch||width===390){
      await page.evaluate(wave=>{
        const {state,game}=castleStrike;
        while(state.wave<5){
          if(state.status!=='playing'||state.paused||state.muster.interlude)throw Error('Interrupted before the draft');
          for(const t of state.structures)t.hp=t.maxHp;
          game.update(Math.min(10,wave-state.muster.tick%wave)/10);
        }
      },WAVE);
      await click('[data-hero-pick=aurelia]');await click('#hero-claim');
      await fund(1000);
      await page.evaluate(xp=>{castleStrike.state.muster.leaders[0].heroXp=xp;},XP_THRESHOLDS[3]);
      await page.waitForFunction(()=>document.querySelector('#board .hero-level')?.textContent==='4');
      const hero='#board .occupied:has(.hero-level)';
      await click(hero);
      const level=await page.locator(hero+' .hero-level').boundingBox();
      const badge=await page.locator(hero+' .rank-badge').boundingBox();
      assert.ok(level.y+level.height+4<=badge.y,'Keep the XP bar clear of the rank badge');
      await click('#rank-quick');
      assert.equal(await page.textContent(hero+' .rank-badge'),'II');
      assert.equal(await page.textContent(hero+' .hero-level'),'4');
      await shot('hero');
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Formation ranks passed at '+width+'×'+height);
  }
}finally{await browser.close();}
