// Two independent cookie jars and the actual built game served by Node.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FRONTIER_KEY } from '../skirmish/frontier.js';
import { teams } from '../skirmish/lineup.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const dir=await mkdtemp(path.join(tmpdir(),'castle-arena-browser-'));
process.env.ARENA_FILE=path.join(dir,'profiles.json');
process.env.PORT='0';
process.env.HOST='127.0.0.1';
process.argv.push('--site');
const {server}=await import('../../../scripts/serve.mjs');
if(!server.listening)await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/games/castlestrike/skirmish/';
const errors=[];
let browser;
try{
  browser=await chromium.launch({
    headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
    args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  async function join(name,faction,mobile){
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    p.on('requestfailed',r=>console.error(name,r.url(),r.failure()));
    await p.goto(url);
    await p.click('#menu [data-faction="'+faction+'"]');
    // New players land on the vs AI tab. Commanders are created on the
    // Online tab before the lobby opens.
    assert.equal(await p.getAttribute('#mode-ai','aria-selected'),'true');
    assert.ok(await p.isVisible('#ranked-ai'));
    assert.ok(await p.isHidden('#new'));
    await p.click('#mode-online');
    await p.waitForSelector('#commander:not([hidden])');
    assert.ok(await p.isHidden('#online'));
    await p.fill('#commander-name',name);
    await p.click('#commander .gold');
    await p.waitForSelector('#lobby[open] #identity');
    assert.match(await p.innerText('#identity'),new RegExp(name));
    assert.match(await p.innerText('#commander-card'),new RegExp(name));
    assert.ok(await p.isVisible('#online'));
    assert.ok(await p.locator('#lobby').evaluate(el=>el.scrollWidth<=el.clientWidth));
    return p;
  }
  const [a,b]=await Promise.all([join('Amber','alliance',false),join('Briar','grove',true)]);
  // Matchmaking pairs both players from the panel that opens first.
  assert.equal(await a.getAttribute('[data-panel="match"]','aria-pressed'),'true');
  for(const p of [a,b])assert.ok(await p.locator('#lobby').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await a.click('#formats [data-format="1"]');
  await a.click('#match-start');
  await a.waitForSelector('#search:not([hidden])');
  assert.equal(await a.innerText('#match-start'),'Stop searching');
  assert.ok(await a.isDisabled('#formats [data-format="2"]'));
  // Closing the lobby ends the search.
  await a.click('#lobby .close');
  await a.click('#online');
  await a.waitForSelector('#match-start');
  assert.ok(await a.isHidden('#search'));
  await a.click('#formats [data-format="1"]');
  await a.click('#match-start');
  await a.waitForSelector('#search:not([hidden])');
  await b.waitForFunction(()=>/1 in 1v1/.test(document.querySelector('#match-rule').textContent));
  await b.click('#formats [data-format="1"]');
  await b.click('#match-start');
  await Promise.all([a,b].map(p=>p.waitForSelector('#briefing[open]')));
  assert.match(await a.innerText('#brief-status'),/Match found/);
  await b.click('#brief-back');
  await a.waitForSelector('#lobby[open] #search:not([hidden])');
  await a.waitForFunction(()=>/Searching again/.test(document.querySelector('#lobby-status').textContent));
  await b.waitForSelector('#lobby[open] #match-start');
  await a.click('#match-start');
  await a.waitForSelector('#search',{state:'hidden'});
  console.log('Matchmaking paired both commanders and survived a cancelled match.');
  // Friend invites reuse the commander instead of asking for a name again.
  await a.click('#lobby .close');
  await b.click('#lobby .close');
  await a.click('#invite');
  await a.waitForSelector('#party[open] #party-seats .empty');
  assert.match(await a.innerText('#party-seats'),/Amber/);
  assert.ok(await a.isDisabled('#party-start'));
  const invite=await a.inputValue('#party-link');
  assert.ok(!invite.includes('Amber'));
  // The friend opens the link in a browser that already has a commander.
  await b.goto('about:blank');
  await b.goto(invite);
  await b.waitForSelector('#party[open] #party-seats section:nth-child(2) .art');
  assert.ok(await b.isHidden('#party-start'));
  await b.selectOption('#party-faction','undead');
  await a.waitForFunction(()=>/Veilborn|Veilbound/.test(document.querySelector('#party-seats').textContent));
  for(const p of [a,b])assert.ok(await p.locator('#party').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await a.click('#party-start');
  await Promise.all([a,b].map(p=>p.waitForSelector('#briefing[open]')));
  await a.click('#begin');
  await b.click('#begin');
  // The clock waits until both friends close the instructions.
  await Promise.all([a,b].map(p=>p.waitForSelector('#pregame[open]')));
  await a.click('#pregame-start');
  await a.waitForFunction(()=>/Waiting for Briar/.test(document.querySelector('#pregame-names').textContent));
  if(process.env.SHOTS)await a.screenshot({path:process.env.SHOTS+'/pregame-waiting.png'});
  await a.click('#keep');
  await a.click('[data-hire="gold"]');
  assert.deepEqual(await a.evaluate(()=>[castleStrike.state.muster.tick,castleStrike.state.muster.leaders[0].peasants.length]),[0,0]);
  await a.click('#keep-panel .close');
  await b.click('#pregame-start');
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.castleStrike?.game?.friendly&&castleStrike.state.muster.tick>0)));
  assert.equal(await b.evaluate(()=>castleStrike.state.faction),'undead');
  await b.reload();
  await b.waitForFunction(()=>window.castleStrike?.game?.friendly&&castleStrike.state.muster.tick>0);
  await b.click('#home');
  await b.click('#accept');
  for(const p of [a,b]){
    await p.waitForSelector('#result[open]');
    assert.match(await p.textContent('#reason'),/Unranked/);
    await p.click('#back');
    await p.waitForSelector('#party[open] #party-seats section:nth-child(2) .art');
  }
  await a.waitForSelector('#party-start:enabled');
  // A third friend makes it a 2v2. Two of them play side by side against the host.
  const c=await join('Coral','oath',true);
  await c.goto('about:blank');
  await c.goto(invite);
  await c.waitForSelector('#party[open] #party-seats section:nth-child(2) .art');
  await a.waitForFunction(()=>/2v2/.test(document.querySelector('#party-mode').textContent));
  await c.selectOption('#party-faction','oath');
  await c.click('#party-seats [data-side="1"]');
  await a.waitForFunction(()=>document.querySelectorAll('#party-seats section:nth-child(2) .art').length===2);
  assert.equal(await a.locator('#party-seats .empty').count(),1);
  for(const p of [a,c])assert.ok(await p.locator('#party').evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.SHOTS){await a.screenshot({path:process.env.SHOTS+'/team-lobby.png'});await c.screenshot({path:process.env.SHOTS+'/team-lobby-phone.png'});}
  await a.waitForSelector('#party-start:enabled');
  await a.click('#party-start');
  for(const p of [a,b,c])await p.waitForSelector('#briefing[open]');
  for(const p of [a,b,c])await p.click('#begin');
  for(const p of [a,b,c])await p.click('#pregame-start');
  await Promise.all([a,b,c].map(p=>p.waitForFunction(()=>window.castleStrike?.game?.friendly&&castleStrike.state.muster.tick>0)));
  assert.equal(await c.evaluate(()=>castleStrike.state.faction),'oath');
  assert.match(await c.textContent('#camps'),/Coral.*Briar/s);
  assert.match(await a.textContent('#camps'),/Rowan/);
  await c.waitForFunction(()=>castleStrike.state.wave>1,null,{timeout:120000});
  assert.equal(await c.evaluate(()=>castleStrike.state.muster.turn),1);
  if(process.env.SHOTS)await c.screenshot({path:process.env.SHOTS+'/team-battle-phone.png'});
  // Leaving hands the army to the AI. The others play on.
  await c.click('#home');
  assert.match(await c.innerText('#confirm'),/AI takes over your army/);
  await c.click('#accept');
  await c.waitForSelector('#result[open]');
  await b.waitForFunction(()=>castleStrike.state.muster.away?.length===1);
  assert.equal(await a.evaluate(()=>castleStrike.state.status),'playing');
  await b.click('#home');
  await b.click('#accept');
  for(const p of [a,b,c]){
    await p.waitForSelector('#result[open]');
    await p.click('#back');
    await p.waitForSelector('#party[open]');
  }
  await c.click('#party .close');
  await c.close();
  await b.click('#party .close');
  await a.waitForFunction(()=>document.querySelectorAll('#party-seats .art').length===1);
  await a.click('#party .close');
  assert.deepEqual(await a.locator('#commander-card .ratings b').allTextContents(),['1000','1000','1000','1000']);
  console.log('Friends played an unranked battle and returned to their lobby.');
  await a.click('#online');
  await a.waitForSelector('#lobby[open] #identity');
  const saved=teams({frontier:true,teamSize:1,seed:369}).serialize();
  await b.evaluate(([key,save])=>localStorage.setItem(key,save),[FRONTIER_KEY,saved]);
  await b.reload();
  await b.click('#online');
  await b.waitForSelector('#identity');
  await a.click('[data-panel="rivals"]');
  await a.click('[data-format="2"]');
  await a.click('[data-challenge="Briar"]');
  await b.waitForSelector('[data-accept]');
  assert.match(await b.innerText('#invites'),/2v2.*Amber/);
  await b.click('[data-accept]');
  await a.click('#briefing #begin');
  await a.waitForFunction(()=>document.querySelector('#brief-status').textContent.includes('Waiting'));
  assert.equal(await a.evaluate(()=>!!castleStrike.state),false);
  await b.click('#briefing #begin');
  for(const p of [a,b])await p.click('#pregame-start');
  const playing=p=>p.waitForFunction(()=>window.castleStrike?.game?.online&&castleStrike.state.muster.tick>0);
  await Promise.all([playing(a),playing(b)]);
  console.log('Both commanders joined the same ranked battle.');
  // The server draws both factions, and they always differ.
  const drawn=await Promise.all([a,b].map(p=>p.evaluate(()=>castleStrike.state.faction)));
  assert.notEqual(drawn[0],drawn[1]);
  for(const [player,job] of [[a,'gold'],[b,'lumber']]){
    assert.equal(await player.evaluate(()=>castleStrike.state.muster.teamSize),2);
    assert.ok(await player.isHidden('#speed'));
    assert.ok(await player.isHidden('#pause'));
    await player.click('#keep');
    await player.click('[data-hire="'+job+'"]');
    await player.waitForFunction(j=>castleStrike.state.muster.leaders[0].peasants[0]?.job===j,job);
    await player.click('#keep-panel .close');
  }
  await a.waitForFunction(()=>castleStrike.state.muster.leaders[3].peasants[0]?.job==='lumber');
  await b.waitForFunction(()=>castleStrike.state.muster.leaders[3].peasants[0]?.job==='gold');
  const recruit=await a.evaluate(()=>document.querySelector('#roster [data-unit]').dataset.unit);
  await a.click('#roster [data-unit="'+recruit+'"]');
  await a.waitForFunction(()=>!castleStrike.battlefield.cameraTarget);
  const yard=await a.locator('#board').boundingBox();
  await a.mouse.click(yard.x+yard.width*.74,yard.y+yard.height*.44);
  await b.waitForFunction(id=>castleStrike.state.muster.leaders[3].slots.some(unit=>unit?.id===id),recruit);
  await b.reload();
  await playing(b);
  assert.equal(await b.evaluate(()=>castleStrike.state.muster.leaders[0].peasants[0].job),'lumber');
  assert.equal(await a.evaluate(key=>localStorage.getItem(key),FRONTIER_KEY),null);
  console.log('Orders reached the opposite camp and survived a reload.');
  await b.click('#home');
  await b.click('#accept');
  await Promise.all([a.waitForSelector('#result[open]'),b.waitForSelector('#result[open]')]);
  assert.equal(await a.innerText('#outcome').then(t=>t.toLowerCase()),'victory');
  assert.match(await a.textContent('#reason'),/1016 Elo/);
  assert.match(await b.textContent('#reason'),/984 Elo/);
  // Both commanders return directly to their updated 2v2 board. No lobby,
  // manual refresh, tab switch or 30-second wait for the next public poll.
  for(const [page,rating,record] of [[a,'1016','1 W · 0 L'],[b,'984','0 W · 1 L']]){
    await page.click('#back');
    assert.equal(await page.getAttribute('#hall [data-board="ranked"]','aria-selected'),'true');
    assert.equal(await page.getAttribute('#hall [data-board-size="2"]','aria-pressed'),'true');
    assert.deepEqual(await page.locator('#hall-list b').allTextContents(),['Amber','Coral','Briar']);
    assert.deepEqual(await page.locator('#hall-list strong').allTextContents(),['1016','1000','984']);
    assert.equal(await page.textContent('#hall-list .you strong'),rating);
    assert.equal(await page.textContent('#hall-list .you small'),record);
    assert.deepEqual(await page.locator('#commander-card .ratings b').allTextContents(),['1000',rating,'1000','1000']);
    assert.equal(await page.textContent('#hall-battles'),'0');
    assert.ok(await page.locator('#commander-card').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  await b.click('#mode-ai');
  await b.click('#continue');
  assert.deepEqual(await b.evaluate(()=>[castleStrike.state.muster.seed,castleStrike.state.muster.teamSize]),[369,1]);
  await b.close();
  await a.click('#online');
  await a.click('[data-panel="ladder"]');
  assert.equal(await a.getAttribute('#formats [data-format="2"]','aria-pressed'),'true');
  assert.deepEqual(await a.locator('#standings b').allTextContents(),['Amber','Coral','Briar']);
  await a.click('#formats [data-format="1"]');
  // Every commander is listed from the start, even before a 1v1 battle.
  assert.deepEqual(await a.locator('#standings b').allTextContents(),['Amber','Briar','Coral']);
  await a.click('#formats [data-format="ai"]');
  assert.match(await a.innerText('#standings'),/No wins yet/);
  await a.click('#lobby .close');
  assert.match(await a.innerText('#hall-live'),/online/);
  await a.click('#mode-ai');
  await a.click('#ranked-ai');
  await a.click('#solo-start');
  await a.click('#briefing #begin');
  await a.click('#pregame-start');
  await playing(a);
  await a.click('#home');
  await a.click('#accept');
  await a.waitForSelector('#result[open]');
  assert.match(await a.textContent('#reason'),/977 vs AI rating/);
  await a.click('#back');
  assert.equal(await a.getAttribute('#hall [data-board="ai"]','aria-selected'),'true');
  assert.deepEqual(await a.locator('#hall-list b').allTextContents(),['Briar','Coral','Amber']);
  assert.equal(await a.textContent('#hall-list .you strong'),'977');
  assert.match(await a.textContent('#hall-list .you small'),/0 W · 1 L/);
  assert.deepEqual(await a.locator('#commander-card .ratings b').allTextContents(),['1000','1016','1000','977']);
  await a.click('#mode-online');
  assert.equal(await a.textContent('#hall-list .you strong'),'1016');
  assert.deepEqual(errors,[]);
  console.log('Resignation, ratings and separate leaderboards passed.');
}finally{
  await browser?.close();
  server.close();
  await rm(dir,{recursive:true,force:true});
}
