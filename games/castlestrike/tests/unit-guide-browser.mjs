// Offline guide, teaching tooltips and inspector. Run after npm run build:castle.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { CARDS, ROSTERS, FACTION } from '../skirmish/armies.js';
import { SPECIALS, LESSONS, skillText } from '../skirmish/specials.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-webgl','--mute-audio'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
const url=new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
try{
  for(const [width,height] of [[1366,768],[390,844],[320,568],[740,360]]){
    const touch=width<800,errors=[];
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',offline:true});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.setItem('frontier-menu-mode','ai'));
    const click=q=>touch?page.tap(q):page.click(q);
    const checkTip=async (q,text)=>{
      await click(q);
      await page.waitForSelector('#field-hint');
      assert.ok((await page.innerText('#field-hint')).includes(text),q+' · '+text);
      const rect=await page.locator('#field-hint').boundingBox();
      assert.ok(rect.x>=0&&rect.x+rect.width<=width&&rect.y>=0&&rect.y+rect.height<=height,q+' tooltip within viewport');
      await click(q);
      assert.ok(await page.isHidden('#field-hint'));
    };
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await click('#menu [data-faction=alliance]');await click('#menu .codex');
    if(!touch){
      for(const f of FACTION){
        await click('[data-tab='+f+']');
        const entries=await page.evaluate(()=>Array.from(document.querySelectorAll('#book-units button'),b=>{
          b.click();
          const panel=document.getElementById('book-entry');
          return {
            id:b.dataset.entry,name:panel.querySelector('strong').textContent,
            icons:Array.from(panel.querySelectorAll('[data-ability-icon]'),i=>i.dataset.abilityIcon),
            spells:panel.querySelectorAll('.lane-icons [data-spell-icon]').length,
            info:panel.querySelectorAll('[data-hint]').length,
            broken:/\b(undefined|NaN)\b/.test(panel.innerHTML),
          };
        }));
        assert.deepEqual(entries.map(e=>e.id),ROSTERS[f].map(d=>d.id));
        for(const {id,name,icons,spells,info,broken} of entries){
          const d=CARDS[id];
          assert.equal(name,d.name);assert.equal(broken,false,id);
          assert.deepEqual(icons,['trait',0,...(LESSONS[id]||[]).map((_,i)=>i+1)].map(key=>id+'-'+key));
          assert.equal(spells,d.hero?4:0,id);assert.ok(info>=10,id);
        }
      }
      await click('[data-tab=alliance]');
    }
    await click('[data-entry=footman]');
    assert.equal(await page.textContent('.move-name'),SPECIALS.footman.name);
    await click('#book-entry [data-move=trait]');
    assert.equal(await page.textContent('.move-text'),CARDS.footman.text);
    await click('#book-entry [data-move="2"]');
    assert.equal(await page.textContent('.move-name'),LESSONS.footman[1].name);
    assert.ok((await page.textContent('.move-text')).includes(skillText('footman',2)));
    assert.equal(await page.getAttribute('[data-pose=special]','aria-pressed'),'true');
    await checkTip('#book-entry .attribute:has([data-stat-icon=armor])','Armor');
    if(!touch){
      const speed='#book-entry .attribute:has([data-stat-icon=speed])';
      await page.hover(speed);await page.waitForSelector('#field-hint');
      assert.match(await page.innerText('#field-hint'),/between attacks/);
      await page.keyboard.press('Escape');
      assert.ok(await page.isVisible('#codex'));
      await page.locator(speed).focus();
      await page.keyboard.press('Tab');
      await page.waitForSelector('#field-hint');
      assert.match(await page.innerText('#field-hint'),/DPS/);
    }
    await click('#counter-link');
    assert.equal(await page.textContent('#book-entry strong'),CARDS[CARDS.footman.counter].name);
    await click('[data-tab=alliance]');await click('[data-entry=aurelia]');
    await checkTip('#book-entry .lane-icons button:last-child','Level 5');
    assert.ok(await page.locator('#codex').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await click('#codex .close');
    if(await page.isHidden('#new'))await click('#custom summary');
    await click('#new');await click('[data-plan=strike]');await click('#begin');await click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.battlefield?.renderedState&&!castleStrike.battlefield.cameraTarget);
    if(!touch){
      await page.hover('[data-unit=footman]');
      await page.hover('#details .move-icon:nth-child(2)');
      await page.waitForSelector('#field-hint');
      assert.match(await page.innerText('#field-hint'),/Shieldbreaker/);
      await page.mouse.move(0,0);
      await page.waitForSelector('#details',{state:'hidden'});
    }
    if(await page.isHidden('#form-up'))await click('#march');
    await page.waitForFunction(()=>!castleStrike.battlefield.cameraTarget);
    await click('#board .occupied');
    const skill='#inspection .move-icon:nth-child(2)';
    const id=await page.locator(skill+' [data-ability-icon]').getAttribute('data-ability-icon');
    await checkTip(skill,SPECIALS[id.slice(0,-2)].name);
    await checkTip('#inspection .attribute:has([data-stat-icon=range])','Range');
    assert.ok(await page.isHidden('#codex'));
    assert.ok(await page.locator('#inspect-stats').evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth));
    await click('#inspection .likeness');
    assert.ok(await page.isVisible('#codex'));
    assert.equal(await page.locator('#book-entry .move-name').textContent(),SPECIALS[id.slice(0,-2)].name);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Unit guide and inspector passed at '+width+'×'+height);
  }
}finally{await browser.close();}
