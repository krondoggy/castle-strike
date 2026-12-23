import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { HEROES } from '../skirmish/heroes.js';
import { CARDS } from '../skirmish/armies.js';
import { PICK_TICKS, WAVE } from '../skirmish/lineup.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  for(const [width,height,touch] of [[1366,768,false],[375,667,true]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(9500);
    const click=selector=>touch?page.tap(selector):page.click(selector);
    const shot=async name=>{
      if(process.env.CASTLE_SCREENSHOTS)await page.screenshot({path:'test-results/hero-'+name+'-'+width+'.png'});
    };
    await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
    await page.goto(url);
    await page.waitForFunction(()=>!!window.castleStrike);
    await page.evaluate(()=>document.fonts.ready);
    await click('#menu .help');
    await click('#kingdom-guide summary');
    for(const [id,hero] of Object.entries(HEROES)){
      await click('[data-kingdom="'+CARDS[id].faction+'"]');
      await click('#guide [data-hero-info="'+id+'"]');
      await page.waitForSelector('#hero-panel[open]');
      assert.equal(await page.textContent('#hero-name'),CARDS[id].name);
      assert.ok((await page.textContent('#hero-power')).includes(hero.name));
      await click('#hero-spellbook summary');
      assert.equal(await page.locator('#hero-spellbook .spell-strip span').count(),3);
      assert.equal(await page.locator('#hero-spellbook .spell-row').count(),5);
      assert.ok((await page.textContent('#hero-spellbook .spell-row:nth-child(4)')).includes(hero.name));
      assert.ok(await page.locator('#hero-spellbook').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      if(id==='skadi')await shot('book');
      await click('#hero-spellbook summary');
      assert.ok(await page.isHidden('#hero-adopt'));
      const images=await page.locator('#hero-forms canvas').evaluateAll(cs=>cs.map(c=>c.toDataURL()));
      assert.equal(new Set(images).size,3);
      assert.equal(await page.locator('#hero-tiers [data-tier]').count(),5);
      assert.equal(await page.locator('#hero-tiers [data-choice]').count(),3);
      await click('#hero-tiers [data-tier="2"]');
      assert.equal(await page.locator('#hero-tiers [data-choice]').count(),2);
      await click('#hero-tiers [data-choice="2"]');
      const alternate=await page.textContent('#hero-tiers [data-choice="2"] b');
      assert.notEqual(alternate,hero.name);
      assert.equal(await page.textContent('#hero-power h3'),alternate);
      assert.equal(await page.textContent('#hero-spellbook .spell-row:nth-child(4) strong'),alternate);
      for(const root of ['#hero-power','#hero-tiers [data-choice="2"]','#hero-spellbook .spell-row:nth-child(4)']){
        assert.equal(await page.getAttribute(root+' [data-spell-icon]','data-spell-icon'),id+'-alt');
      }
      await page.locator('#hero-panel .spell-rune img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
      await shot(id);
      assert.deepEqual(await page.locator('#hero-panel, #hero-panel :is(fieldset,button,h2,h3,p,legend):visible').evaluateAll(nodes=>
        nodes.filter(n=>n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1).map(n=>n.textContent.slice(0,30))),[]);
      await click('#hero-panel .close');
    }
    await click('#guide .close');
    await click('#menu [data-faction="storm"]');
    const storage=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
    await click('#heroes-menu');
    await click('#hero-bench [data-preview="fenrik"]');
    assert.equal(await page.textContent('#hero-name'),'Fenrik');
    const beforePractice=await storage();
    await click('#hero-tiers [data-choice="1"]');
    await click('#hero-tiers [data-tier="2"]');
    await click('#hero-tiers [data-choice="2"]');
    const ultimate=await page.textContent('#hero-power h3');
    assert.match(await page.textContent('#hero-next'),/Practice build · 2\/5/);
    await shot('bench');
    await click('#hero-practice');
    await page.waitForSelector('#duel-practice[open] #duel-field canvas:visible');
    assert.equal(await page.textContent('#duel-west b'),'Fenrik');
    await page.waitForSelector('[data-duel-action=q]:enabled');
    assert.equal(await page.textContent('[data-duel-action=r] b'),ultimate);
    assert.equal(await page.getAttribute('[data-duel-action=r] [data-spell-icon]','data-spell-icon'),'fenrik-alt');
    await shot('training');
    if(touch)await click('#duel-leave');else await page.keyboard.press('Escape');
    await page.waitForSelector('#duel-practice',{state:'detached'});
    assert.equal(await page.textContent('#hero-name'),'Fenrik');
    assert.equal(await page.textContent('#hero-power h3'),ultimate);
    assert.deepEqual(await storage(),beforePractice);
    await click('#hero-panel .close');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#menu [data-size="1"]');
    await click('#new');await click('#briefing [data-plan="strike"]');await click('#begin');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState);
    await click('#roster [data-unit="tor"]');
    assert.ok(await page.isHidden('#hero-choice'));
    // Use actual Vanguard purchases at Keep I. Only accelerate the simulation.
    const reachDraft=()=>page.evaluate(wave=>{
      const {game:g,state:s}=castleStrike;
      for(let n=0;n<5&&!s.muster.interlude;n++)g.update(Math.min(wave/10,(5*wave-s.muster.tick)/10));
      return s.muster.ledger.rows[0].spent;
    },WAVE);
    const spent=await reachDraft();
    await page.waitForSelector('#hero-choice[open]');
    assert.equal(await page.textContent('#hero-choice-title'),'Pick your hero');
    assert.match(await page.textContent('#hero-duel-note'),/duel at wave 20/);
    assert.ok(await page.isHidden('#hero-later'));
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('#hero-choice'));
    assert.deepEqual(await page.locator('[data-hero-pick]').evaluateAll(bs=>bs.map(b=>b.dataset.heroPick)),['tor','astrid','orrin','skadi','fenrik']);
    await click('[data-hero-pick="astrid"]');
    assert.match(await page.textContent('#hero-claim'),/Astrid/);
    assert.ok((await page.textContent('#hero-detail')).includes(HEROES.astrid.name));
    assert.ok(await page.locator('#hero-choice').evaluate(el=>
      el.scrollWidth<=el.clientWidth&&el.querySelector('#hero-claim').getBoundingClientRect().bottom<=innerHeight));
    await shot('draft');
    const seconds=()=>page.locator('#hero-countdown').evaluate(el=>parseInt(el.textContent));
    const initial=await seconds();
    assert.ok(initial>0&&initial<=Math.ceil(PICK_TICKS/10));
    await page.evaluate(()=>castleStrike.game.update(1.5));
    await page.waitForFunction(n=>parseInt(document.getElementById('hero-countdown').textContent)<n,initial);
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.tick),5*WAVE);
    await click('#hero-claim');
    await page.waitForSelector('#hero-choice',{state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>{
      const m=castleStrike.state.muster,l=m.leaders[0];
      return [l.heroChoice,l.keep,m.ledger.rows[0].spent,l.slots.filter(p=>p?.id==='astrid').length];
    }),['astrid',1,spent,1]);
    if(await page.isHidden('#form-up'))await click('#march');
    const points=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.filter(Boolean).map(p=>p.point||null));
    const previous=await points();
    await click('#form-up');
    assert.equal(await page.textContent('#question'),'Thunder Screen');
    assert.equal(await page.locator('.march-preview .art').count(),3);
    assert.equal(await page.locator('.march-preview [title="Astrid"] .art').count(),1);
    await shot('formation');
    await click('#confirm [value=no]');
    assert.deepEqual(await points(),previous);
    await click('#form-up');await click('#accept');
    await page.waitForFunction(()=>!!castleStrike.state.muster.leaders[0].previousLayout);
    const formed=await points();
    assert.notDeepEqual(formed,previous);
    await click('#undo');
    assert.deepEqual(await points(),previous);
    await click('#redo');
    assert.deepEqual(await points(),formed);
    await click('#form-up');await click('#accept');
    await page.waitForFunction(()=>!castleStrike.state.muster.leaders[0].previousLayout);
    assert.deepEqual(await points(),previous);
    await click('#roster .talented');
    assert.equal(await page.textContent('#hero-name'),'Astrid');
    assert.equal(await page.locator('#hero-tiers [data-state="Locked"]').count(),5);
    await click('#hero-tiers [data-tier="2"]');
    await click('#hero-tiers [data-choice="2"]');
    assert.ok(await page.isHidden('#hero-adopt'));
    await click('#hero-tiers [data-tier="0"]');
    // The next wave should unlock a choice while the hero panel stays open.
    await page.evaluate(wave=>{
      const {game:g,state:s}=castleStrike;
      for(let i=0;i<3&&s.wave<7;i++)g.update(Math.min(wave/10,(7*wave-s.muster.tick)/10));
    },WAVE);
    await page.waitForSelector('#hero-tiers [data-tier="0"][data-state="Available"]');
    assert.ok(await page.isDisabled('#hero-adopt'));
    await click('#hero-tiers [data-choice="2"]');
    await shot('choice');
    assert.ok(await page.evaluate(()=>{
      const rect=q=>document.querySelector('#hero-panel '+q).getBoundingClientRect();
      return rect('footer').top>=rect('.hero-scroll').bottom-1&&rect('#hero-adopt').right<=rect('footer').right;
    }),'Talent choices must clear the confirmation bar');
    assert.ok(await page.isEnabled('#hero-adopt'));
    await click('#hero-tiers [data-choice="2"]');
    assert.ok(await page.isDisabled('#hero-adopt'));
    await click('#hero-tiers [data-choice="1"]');
    await click('#hero-adopt');
    assert.deepEqual(await page.evaluate(()=>castleStrike.state.muster.leaders[0].build),[1,0,0,0,0]);
    await page.evaluate(wave=>castleStrike.game.update(wave/10),WAVE);
    await click('#roster .talented');
    await click('#hero-tiers [data-tier="0"]');
    assert.match(await page.textContent('#hero-next'),/Learned/);
    assert.ok(await page.isHidden('#hero-adopt'));
    assert.ok(await page.locator('#hero-tiers [data-choice]').evaluateAll(bs=>bs.every(b=>b.disabled)));
    await shot('locked');
    await click('#hero-panel .close');
    // The timed draft must take precedence over an open report. Previewing
    // a different hero without confirming must still give the default.
    await click('#home');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#new');await click('#accept');await click('#begin');
    await click('#score-toggle');
    await page.waitForSelector('#scores[open]');
    await reachDraft();
    await click('[data-hero-pick="orrin"]');
    await page.evaluate(ticks=>castleStrike.game.update(ticks/10),PICK_TICKS);
    await page.waitForSelector('#hero-choice',{state:'hidden'});
    assert.equal(await page.evaluate(()=>castleStrike.state.muster.leaders[0].heroChoice),'tor');
    await click('#scores .close');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Passed '+width+'x'+height+' hero forms, practice builds, wave-five draft, formation and progressive talents');
  }
}finally{await browser.close();}
