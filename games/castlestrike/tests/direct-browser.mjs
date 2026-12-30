// Plays the opening of a Direct Strike battle with real clicks.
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
try{
  for(const [name,width,height,touch] of [['desktop',1440,900],['phone',390,844,true]].filter(([n])=>!process.env.ONLY||n===process.env.ONLY)){
    const errors=[],page=await browser.newPage({viewport:{width,height},hasTouch:!!touch,isMobile:!!touch});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(20000);
    const shot=async n=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/direct-'+name+'-'+n+'.png'});};
    const me=()=>page.evaluate(()=>{const l=castleStrike.state.muster.leaders[0];
      return {mines:l.goldMines,keep:l.keep,building:l.keepAt!==undefined,hero:l.heroChoice,troops:l.slots.filter(Boolean).length};});
    await page.addInitScript(()=>{try{localStorage.setItem('frontier-menu-mode','ai');}catch{}});
    await page.goto(url);
    await page.waitForFunction(()=>window.castleStrike);
    await page.evaluate(()=>document.getElementById('new').click());
    await page.waitForSelector('#briefing[open]');
    await page.click('#opening-orders [data-plan=settle]');
    await page.click('#begin');
    await page.click('#pregame-start');
    await page.waitForFunction(()=>castleStrike.state.muster.tick>0);
    assert.deepEqual(await me(),{mines:1,keep:1,building:false,hero:undefined,troops:1});
    await page.keyboard.press('b');
    await page.waitForTimeout(700);
    await shot('town');
    assert.equal(await page.locator('#sites .unbuilt').count(),0,'the Armory opens at Keep I');
    // Nothing from the old economy is left on screen.
    for(const id of ['#harvest [data-assign=lumber]','#sites [data-assign=lumber]','#sites [data-work=village]'])
      assert.ok(await page.isHidden(id),id);
    await page.keyboard.press('k');
    await page.waitForSelector('#gold-works');
    for(const id of ['#housing','#keep-panel .wood-stock','#siege-page'])assert.ok(await page.locator(id).first().isHidden(),id);
    assert.equal(await page.textContent('#total-yield'),'+55');
    assert.ok(await page.isDisabled('#build-mine'));
    await shot('mines');
    await page.evaluate(()=>{const s=castleStrike.state,l=s.muster.leaders[0];s.gold=l.gold=3000;l.mineAt=1;});
    await page.click('#build-mine');
    assert.equal((await me()).mines,2);
    await page.click('#keep-page');
    await page.click('#upgrade-keep');
    assert.ok((await me()).building);
    await page.keyboard.press('f');
    await page.waitForTimeout(500);
    await page.locator('#roster .hero-ready').click();
    await page.waitForSelector('#hero-choice[open]');
    await shot('hero');
    await page.click('#hero-claim');
    assert.ok((await me()).hero);
    await page.evaluate(()=>{for(let i=0;i<3;i++)castleStrike.game.update(15);});
    await page.waitForFunction(()=>castleStrike.state.muster.leaders[0].keep===2);
    // Cards name each troop's attack and armor, and it has one upgrade.
    await page.keyboard.press('f');
    await page.waitForTimeout(600);
    assert.match(await page.textContent('#roster [data-unit] .kinds'),/ · /);
    if(!touch){await page.hover('#roster [data-unit]:nth-child(2)');await page.waitForSelector('#details .hover-kinds');}
    await shot('cards');
    const starter=await page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.find(p=>p&&!p.hero).id);
    await page.keyboard.press('Escape');
    await page.keyboard.press('g');
    await page.waitForSelector('#smithy[open]');
    await shot('armory');
    await page.click('#skill-tab');
    await page.click('#skill-grid [data-student="'+starter+'"]');
    assert.equal(await page.locator('#skill-next .unit-upgrade').count(),1);
    await shot('upgrade');
    await page.click('#train-skill');
    assert.equal(await page.evaluate(id=>castleStrike.state.muster.leaders[0].skills[id],starter),1);
    assert.match(await page.textContent('#train-skill'),/learned/);
    await page.click('#smithy .close');
    await page.evaluate(()=>document.querySelector('.codex').click());
    await page.waitForSelector('#codex[open]');
    await page.waitForTimeout(500);
    await shot('guide');
    await page.click('#codex .close');
    // Two more heroes, each from the same card.
    const team=()=>page.evaluate(()=>{const l=castleStrike.state.muster.leaders[0];
      return [l,...(l.heroes||[])].map(h=>({id:h.heroChoice,ranks:h.spellRanks||null}));});
    const hire=async()=>{
      await page.keyboard.press('f');
      await page.waitForTimeout(500);
      await page.locator('#roster .champion').click();
      await page.waitForSelector('#hero-choice[open]');
    };
    await hire();
    assert.equal(await page.locator('#hero-options .hired').count(),1);
    await page.click('#hero-claim');
    assert.equal((await team()).length,2);
    await hire();
    assert.ok(await page.isDisabled('#hero-claim'));
    assert.match(await page.textContent('#hero-terms'),/third hero needs Keep III/);
    await shot('locked');
    await page.click('#hero-later');
    await page.evaluate(()=>{castleStrike.state.muster.leaders[0].keep=3;});
    await hire();
    await page.click('#hero-claim');
    assert.equal((await team()).length,3);
    await hire();
    await page.locator('#hero-options .hired').first().click();
    assert.equal(await page.textContent('#hero-claim'),'Talents');
    await shot('heroes');
    await page.click('#hero-claim');
    await page.waitForSelector('#hero-panel[open]');
    await page.keyboard.press('Escape');
    await page.keyboard.press('v');
    await page.waitForTimeout(700);
    // Switching portraits teaches the hero that was picked.
    assert.equal(await page.locator('#hero-mates button').count(),2);
    await shot('mates');
    const last=(await team())[2].id;
    await page.click('#hero-mates [data-mate="'+last+'"]');
    if(await page.isHidden('#hero-tray .tray-pick'))await page.click('#hero-tray .tray-call');
    for(let i=0;i<2&&!(await team())[2].ranks;i++)await page.locator('#hero-tray [data-pick]').first().click();
    assert.deepEqual((await team()).map(h=>h.ranks),[null,null,[1,0,0,0]]);
    await page.waitForTimeout(400);
    await shot('battle');
    await page.keyboard.press('f');
    await page.waitForTimeout(700);
    await shot('board');
    // Crystals pay for mercenaries, hired from one card and placed like troops.
    await page.evaluate(()=>{const s=castleStrike.state,l=s.muster.leaders[0];while(s.muster.tick<1210)castleStrike.game.update(5);s.gold=l.gold=2000;l.crystals=500;});
    await page.click('#crystals');
    await page.waitForSelector('#camp[open]');
    assert.equal(await page.locator('#camp [data-hire-merc]').count(),12);
    await page.click('[data-hire-merc=hatchet]');
    await shot('camp');
    await page.click('#camp-hire');
    const spots=page.locator('#board .square:not(.occupied)');
    for(let i=60;i<90&&!await page.evaluate(()=>castleStrike.state.muster.leaders[0].slots.some(p=>p?.id==='hatchet'));i++)
      await spots.nth(i).click({force:true,timeout:2000}).catch(()=>{});
    assert.ok(await page.evaluate(()=>{const l=castleStrike.state.muster.leaders[0];return l.slots.some(p=>p?.id==='hatchet')&&l.crystals<350;}));
    assert.equal(await page.textContent('[data-camps] .copies'),'1');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>castleStrike.state.structures.length),4);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS direct strike '+name);
  }
}finally{
  await browser.close();
  server.close();
}
