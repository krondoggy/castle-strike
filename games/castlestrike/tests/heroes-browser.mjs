import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { HEROES } from '../skirmish/heroes.js';
import { CARDS } from '../skirmish/armies.js';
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
      assert.ok(await page.isHidden('#hero-adopt'));
      const images=await page.locator('#hero-forms canvas').evaluateAll(cs=>cs.map(c=>c.toDataURL()));
      assert.equal(new Set(images).size,3);
      await click('#hero-tiers [data-stage="2"][data-node="2"]');
      await click('#hero-tiers [data-stage="3"][data-node="1"]:visible');
      await shot(id);
      assert.deepEqual(await page.locator('#hero-panel, #hero-panel :is(fieldset,button,h2,h3,p,legend):visible').evaluateAll(nodes=>
        nodes.filter(n=>n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1).map(n=>n.textContent.slice(0,30))),[]);
      await click('#hero-panel .close');
    }
    await click('#guide .close');
    await click('#menu [data-faction="storm"]');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#new');await click('#begin');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState);
    await page.evaluate(()=>{
      const {state:s,game:g}=castleStrike,l=s.muster.leaders[0];
      l.gold=s.gold=6000;l.lumber=2000;
      for(let i=0;i<2;i++)if(!g.command({type:'keep'}).ok)throw Error('Keep upgrade');
    });
    await click('#roster [data-unit="tor"]');
    await click('#board [data-cell="44"]');
    await page.evaluate(()=>{
      for(const [slot,id] of ['crag','harpoon','ram','stormseer','golem','rune','coil','rain'].entries()){
        const r=castleStrike.game.command({type:'recruit',id,slot});
        if(!r.ok)throw Error(r.message);
      }
    });
    const points=()=>page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.filter(Boolean).map(p=>p.point||null));
    const previous=await points();
    await click('#form-up');
    assert.equal(await page.textContent('#question'),'Thunder Screen');
    assert.equal(await page.locator('.march-preview .art').count(),9);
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
    await click('#hero-tiers [data-stage="2"][data-node="2"]');
    await click('#hero-tiers [data-stage="3"][data-node="1"]:visible');
    await shot('choice');
    assert.ok(await page.evaluate(()=>{
      const rect=q=>document.querySelector('#hero-panel '+q).getBoundingClientRect();
      return rect('footer').top>=rect('.hero-scroll').bottom-1&&rect('#hero-adopt').right<=rect('footer').right;
    }),'Both talent tiers must clear the confirmation bar');
    assert.ok(await page.isEnabled('#hero-adopt'));
    await click('#hero-tiers [data-stage="2"][data-node="1"]');
    assert.ok(await page.isDisabled('#hero-adopt'));
    await click('#hero-tiers [data-stage="3"][data-node="2"]:visible');
    await click('#hero-adopt');
    assert.deepEqual(await page.evaluate(()=>castleStrike.state.muster.leaders[0].heroTalents),[1,2]);
    await page.evaluate(()=>castleStrike.game.update(35));
    await click('#roster .talented');
    assert.match(await page.textContent('#hero-next'),/Ascendant/);
    assert.ok(await page.isHidden('#hero-adopt'));
    assert.ok(await page.locator('#hero-tiers button').evaluateAll(bs=>bs.every(b=>b.disabled)));
    await shot('locked');
    await click('#hero-panel .close');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Passed '+width+'x'+height+' hero forms, previews, card recruitment and permanent path');
  }
}finally{await browser.close();}
