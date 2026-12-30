import { phoneShape } from './phone.js';
import { heroesOf, heroBearer } from './hero-roster.js';
import { RenderBudget } from './render-budget.js';
import { primeGraphics, yieldToBrowser } from './loading.js';
import { initOnline } from './lobby.js';
import { initFriends } from './friend-lobby.js';
import { initParty } from './party.js';
import { initHall, initModes, describeOnline, initLadder } from './hall.js';
import { initPregame } from './pregame.js';
import { initHints } from './hints.js';
import { bindPlacement, bindRecruitDrag, formationHistory, locateMarker } from './placement.js';
import { serviceSheet, pathChoices, scoreboard, matchHonors } from './reports.js';
import { veteran } from './veterans.js';
import { initRanks, rankBadge, rankHint, rankPrice } from './rank-ui.js';
import { ranges } from './ranges.js';
import { costOf } from './specials.js';
import { initSmithy } from './smithy.js';
import { COSTS, TECH, forgeBlock } from './forge.js';
import { initRadar } from './radar.js';
import { initObjectiveUI } from './objective-ui.js';
import { initBattlePlans, tacticMark } from './battle-plan-ui.js';
import { formationAura } from './commander-auras.js';
import { TACTICS } from './battle-plans.js';
import { SYNERGIES } from './synergies.js';
import { initDuelRewards } from './reward-ui.js';
import { readyTier, TIERS } from './evolution.js';
import { heroLevel } from './lane-training.js';
import { initHeroTraining,levelBadge } from './hero-training-ui.js';
import { PRIZE_NAMES } from './objectives.js';
import { watchDefenses, defenseLabel } from './defenses.js';
import { initScout } from './scout.js';
import { initBase } from './base.js';
import { FRONTIER_KEY, PEASANT_COST, HOUSE_SIZE, population, populationLimit, spendableGold, lumberPrice, lumberRefund, opening, beforeMarch, recruitWait, recruitTicks, forecast, loadSize } from './frontier.js';
import { marchShield } from './traditions.js';
import { kingdomGuide } from './tradition-panel.js';
import { initHeroes } from './hero-panel.js';
import { armyDeck, heroReady } from './armies.js';
import { initHeroChoice } from './hero-choice.js';
import { initCamp, campCard, crystalText, gem } from './camp-ui.js';
import { MERCS } from '../src/mercenaries.js';
import { initBridgeDuel } from './duel-ui.js';
import { LEGEND } from '../src/legends.js';
import { AI_TIERS } from './ai-tiers.js';
import { chooseTier } from './tier-ladder.js';
import { crystalRefund, hireBlock, summonWait, crystalWait, CROSSING_INCOME, MINE_INCOME, MAX_HEROES, heroCost, heroBlock, isDirect } from './direct.js';
import { gunsAt, challengeOptions, opponentText, encounter, trialMet, rivalCount } from './campaign.js';
import { createMastery } from './mastery-ui.js';
import { initFormationLibrary } from './formation-library-ui.js';
import { createPlayback } from './replay-ui.js';
import { battleInsights } from './chronicle.js';
import { createCouncil, createClimb } from './campaign-ui.js';
import { commandStyle, strategy } from './commanders.js';
import { nextHeroStage, FORMS } from './heroes.js';
import { FORMATIONS, factionPlan } from './formations.js';
import { initWorkforce, purchase } from './workforce.js';
import { KITS, canRefit } from './siege-workshop.js';
import { openingPlan } from './openings.js';
import { castleFocus, CAPACITY, RANKS, FILES, rankOf, fileOf, pointOf, gridSlot, fits, pointAt, YARD_WIDTH, YARD_DEPTH, ESTATE_X, ESTATE_WIDTH, ESTATE_DEPTH } from './board.js';
import { WarField } from './theatre.js';
import { skyClock } from './sky-clock.js';
import { initPresses } from './press.js';
import { locate } from './contacts.js';
import { SkirmishAudio } from './score.js';
import { ARMIES, SHOWN as UNIT_MAP, showRules, FACTION, pack, profile, placementHint } from './armies.js';
import { enemyField, outlook, showSides } from './matchups.js';
import { outlookLine, initBook, portrait, factionButton, card, description, updateInspection } from './cards.js';
import { inspectUnit, marchWave as nextTurnWave } from './inspection.js';
import {
  KEY, SIDES, NAMES, COLORS, MINES, TROOPS, WAVE, firstWave, teams, teamSize, resume, unlock, duelAt,
  CAMPS, keepName, nextPair, marchPair, timeToTurn, factionOf, refund, fullRefund, minePrice, earnings, bridgeState, timeToWave, timeToPay,
} from './lineup.js';

import { seatInView } from './perspective.js';

const $ = id => document.getElementById(id);
const all = selector => document.querySelectorAll(selector);
const clearHints=initHints(placementActive);
const coarsePointer=matchMedia('(pointer: coarse)');
const params=new URLSearchParams(location.search);
// The entry page owns the ruleset. Bookmarked mode parameters cannot
// switch the public game or change which match is resumed.
const frontier=document.body.dataset.mode==='frontier';
// New battles follow Direct Strike. A saved or replayed one brings its own rules.
showRules({direct:frontier,fieldV2:frontier});
const FIRST_WAVE=firstWave({});
// Short enough for a recruit card on a phone.
const KIND_LABELS={normal:'Normal',piercing:'Pierce',magic:'Magic',siege:'Siege',light:'Light',medium:'Med',heavy:'Heavy',unarmored:'None'};
const lockedText=()=>'Buying opens when the battle starts, in '+pregame.seconds+'s.';
const full=leader=>frontier&&population(leader)>=populationLimit(leader);
const SAVE_KEY=frontier?FRONTIER_KEY:KEY;
const costLabel=id=>{
  const wood=lumberPrice(id,game?.state.muster);
  return UNIT_MAP[id].cost+'g'+(wood?' '+wood+'L':'');
};
document.body.classList.toggle('frontier',frontier);
if(frontier){
  $('tip').innerHTML='<span class="starting-facts">'+
    '<span data-icon-fact="house">'+HOUSE_SIZE+' places</span>'+
    '<span data-icon-fact="coin">2 gold every 0.4s</span>'+
    '<span data-icon-fact="flag">First wave '+FIRST_WAVE+'s</span></span>';
  $('turn-guide').innerHTML='Your army marches after <b>'+FIRST_WAVE+'s</b>.';
}
const embers=document.querySelector('#menu .embers');
for(let j=0;j<34;j++){
  const ember=document.createElement('i');
  const x=(j*13.3)%29;
  ember.style.cssText='--x:'+(j%3?26+x:100-x)+'%;--delay:-'+(j*2.43%13)+'s;--speed:'+(6+j%9)+'s';
  embers.appendChild(ember);
}
const paths = {
  house:'M2 11 12 2l10 9M5 10v11h5v-7h4v7h5V10',
  coin:'M12 2a10 10 0 1 0 .01 0M12 6a6 6 0 1 0 .01 0',
  flag:'M5 22V3m0 1q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
  castle:'M3 21V4h3v3h3V4h2v6h2V4h2v3h3V4h3v17h-7v-4a2 2 0 0 0-4 0v4z M6 11v2m12-2v2',
  menu:'M4 6h16M4 12h16M4 18h16', pause:'M7 5h3v14H7z M14 5h3v14h-3z', play:'M6 4l14 8-14 8z',
  focus:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  settings:'M10 2h4l.7 3 2.1.9 2.6-1.4 2 3-2.1 2.2.4 2.4 2.3 1.7-1 3.4-3-.1-1.6 1.6-.4 3H8l-.4-3L6 17l-3 .1L2 13.8l2.3-1.7.4-2.4L2.6 7.5l2-3 2.6 1.4L9.3 5z M8.5 12a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0',
  sound:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8m3-11q6 7 0 14',
  mute:'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
  battle:'M4 20l4-4m8-8 5-5-1 5-4 3M3 15l6 6M3 3l5 1 10 12-2 2L4 8z M15 21l6-6m-4 2 4 4M6 18l5-6',
  march:'M3 4l8 8-8 8m9-16 8 8-8 8',
};
const icon = id => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>';
all('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
all('[data-icon-fact]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.iconFact)));
all('[data-camera]').forEach(el=>el.dataset.hint=el.getAttribute('aria-label'));
const fmt = n => Math.ceil(n).toLocaleString('en-US');
const clock = t => [Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
const name = f=>ARMIES[f].name;
const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
let sound = read(SAVE_KEY+'-sound') !== 'off';
const volume = Number(read(SAVE_KEY+'-volume') ?? 60);
const musicVolume=Number(read(SAVE_KEY+'-music-volume')??42);
const audio = new SkirmishAudio({sound,music:true,musicVolume:musicVolume/100,ambienceVolume:Number(read(SAVE_KEY+'-nature-volume')??60)/100,masterVolume:Number.isFinite(volume)?volume/100:.6});
initPresses(audio);
let feedback=read(SAVE_KEY+'-feedback')!=='off';
let blood = read(SAVE_KEY+'-blood') !== 'off';
let game, field, faction='alliance', difficulty='normal', selected=null, recruit=null, inspected=null;
let messageTimer, flashTimer, previous=0, lastSave=0, lastHud=0, hover=null, shownWave=0, paid=0;
let activeDialog = false, finished = false, saveFailed = false;
const menuOpen = () => !$('menu').hidden;
const updateSound = () => all('.sound').forEach(b => {
  b.innerHTML = icon(sound?'sound':'mute'); b.title = sound?'Mute sound':'Enable sound';
  b.setAttribute('aria-label',b.title);
});
all('.sound').forEach(b=>b.onclick=async()=>{
  sound = !sound; audio.configure({sound}); updateSound();
  try { localStorage.setItem(SAVE_KEY+'-sound',sound?'on':'off'); } catch {}
  if(sound){
    await audio.unlock();
    audio.play('select');
  }
});
updateSound();
const panel=$('effects-panel'), loudness=$('loudness');
const graphics=$('graphics');
const budget=new RenderBudget(read(SAVE_KEY+'-graphics'),
  coarsePointer.matches||Math.min(innerWidth,innerHeight)<600||
  navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4);
graphics.value=budget.mode;
graphics.onchange=()=>{
  budget.select(graphics.value);
  field?.applyBudget();
  try{localStorage.setItem(SAVE_KEY+'-graphics',budget.mode);}catch{}
};
loudness.value=Math.round(audio.settings.masterVolume*100);
const musicSlider=$('music-volume');
musicSlider.value=Math.round(audio.settings.musicVolume*100);
musicSlider.oninput=()=>{
  audio.configure({musicVolume:musicSlider.valueAsNumber/100});
  refreshEffects();
  try{localStorage.setItem(SAVE_KEY+'-music-volume',musicSlider.value);}catch{}
};
const natureSlider=$('nature-volume');
natureSlider.value=Math.round(audio.settings.ambienceVolume*100);
natureSlider.oninput=()=>{
  audio.configure({ambienceVolume:natureSlider.valueAsNumber/100});
  refreshEffects();
  try{localStorage.setItem(SAVE_KEY+'-nature-volume',natureSlider.value);}catch{}
};
$('blood').checked=blood;
$('feedback').checked=feedback;
$('feedback').onchange=()=>{
  feedback=$('feedback').checked;
  if(field)field.combatText.enabled=feedback;
  try{localStorage.setItem(SAVE_KEY+'-feedback',feedback?'on':'off');}catch{}
};
function refreshEffects(){
  $('percent').textContent=loudness.value+'%';
  $('music-percent').textContent=musicSlider.valueAsNumber?musicSlider.value+'%':'Off';
  $('nature-percent').textContent=natureSlider.valueAsNumber?natureSlider.value+'%':'Off';
  $('listen').disabled=!sound||loudness.valueAsNumber===0;
  $('listen').textContent=!sound?'Sound muted':'Preview sound';
}
all('.preferences').forEach(b=>b.onclick=()=>{refreshEffects();show(panel);});
loudness.oninput=()=>{
  audio.configure({masterVolume:loudness.valueAsNumber/100});
  refreshEffects();
  try{localStorage.setItem(SAVE_KEY+'-volume',loudness.value);}catch{}
};
$('blood').onchange=()=>{
  blood=$('blood').checked;
  field?.aftermath.setBlood(blood);
  try{localStorage.setItem(SAVE_KEY+'-blood',blood?'on':'off');}catch{}
};
$('listen').onclick=()=>{
  audio.stopPreview();void audio.previewBattle();
};
panel.onclose=()=>audio.stopPreview();
// Touch activation happens on release. Retry after a blocked gesture or an
// interruption even if we already created a context on an earlier tap.
function wakeAudio(event){
  if(!sound||document.hidden||audio.context?.state==='running'||event.target.closest?.('.sound'))return;
  if(event.type==='pointerdown'&&event.pointerType!=='mouse')return;
  if(event.type==='pointerup'&&event.pointerType==='mouse')return;
  if(event.type==='keydown'&&event.repeat)return;
  void audio.unlock();
}
for(const type of ['pointerdown','pointerup','touchend','click','keydown']){
  document.addEventListener(type,wakeAudio,{capture:true,passive:true});
}
function notify(message) {
  clearTimeout(messageTimer);
  $('message').textContent = message; $('message').hidden = false;
  messageTimer = setTimeout(()=>{ $('message').hidden = true; },2400);
}
function save() {
  if (!game || game.online || (game.state.muster.practice && soloSave)) return;
  try {
    if (finished) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY,game.serialize());
    saveFailed = false;
  } catch {
    if (!saveFailed) notify('Storage unavailable. Keep this tab open to continue.');
    saveFailed = true;
  }
}
function show(dialog) {
  clearHints();
  dialog.showModal();
  if(frontier&&!menuOpen()&&!finished)return;
  activeDialog = true;
  audio.setActivity(dialog===$('result')?{ended:true,paused:false}:{paused:true});
}
document.addEventListener('close',e=>{
  if(!activeDialog||e.target.tagName!=='DIALOG')return;
  // The briefing closes as a battle opens its instructions. Like any dialog
  // over a live battle, those keep it drawing.
  activeDialog = (!frontier||menuOpen()||finished)&&!!document.querySelector('dialog[open]'); previous = performance.now();
},true);
function confirmAction(title, detail, label, callback) {
  const d = $('confirm');
  $('question').textContent = title; $('consequence').textContent = detail;
  $('accept').textContent = label; d.returnValue = '';
  d.onclose = () => { if (d.returnValue === 'yes') callback(); };
  show(d);
}
all('.help').forEach(b=>b.onclick=()=>{
  prepareGuide?.(menuOpen()||!game||!!game.state.muster.goldV2);
  show($('guide'));
});
$('credits-button').onclick=()=>show($('credits'));
if (!$('notices').textContent.trim()) $('notices').innerHTML = '<a href="../../../assets/audio/sfx/credits.html" target="_blank" rel="noopener">Sound credits</a>';
let repeat=false,returnToLive=true;
const objectiveUI=frontier?initObjectiveUI(clearHints):null;
const rewardUI=frontier?initDuelRewards(order):null;
const plans=frontier?initBattlePlans({show,order,leader:()=>game.state.muster.leaders[0],selected:()=>selected}):null;
const radar=initRadar(x=>{
  if(field.editing||field.overview||field.following)setView(false,false,x);
  else field.view(false,false,false,x);
});
const refreshScout=initScout({show,match:()=>game.state,choose:id=>pickCard(id,false),edit:()=>setView(true),inspect(i,id,tier=0){
  const s=game.state;
  book(factionOf(s,i),id,s.muster.leaders[i].lastMarch.wave,'enemy',{sighting:tier});
}});
const book=initBook(show,(id,lesson)=>audio.signature(id,{lesson},true),frontier);
function selectedUnit(){
  return inspectUnit(game.state,selected===null?inspected:{commander:0,slot:selected});
}
function openGuide(){
  if(menuOpen()){book(faction);return;}
  const s=game.state,focus=selectedUnit();
  // Only the inspected fighter's data is public for an enemy commander.
  const training=focus?.live?{inspection:focus}:{...s.muster.leaders[focus?.commander??0],inspection:focus};
  book(focus?UNIT_MAP[focus.id].faction:s.faction,focus?.id||recruit,focus?.wave??nextTurnWave(s),focus?.team,training);
}
all('.codex').forEach(b=>b.onclick=openGuide);
$('inspection').onclick=openGuide;
function clearSelection(){
  clearHints();
  clearDrag();
  selected=recruit=inspected=hover=null;
  field.selected=null;
  updateHud();
}
$('close-unit').onclick=clearSelection;
const openForge=initSmithy({show,order,match:()=>game.state,selected:()=>selected,wave:nextTurnWave,
  preview(id,tier){
    const s=game.state,leader=s.muster.leaders[0],j=leader.slots.findIndex(p=>p?.id===id);
    book(s.faction,id,nextTurnWave(s),undefined,{...leader,unit:leader.slots[j],paired:pack(leader.slots,j)},tier);
  },
});
const workforce=frontier?initWorkforce({order,confirmAction,match:()=>game.state,visit:()=>setView(true,false,0,true)}):null;
const heroes=frontier?initHeroes({show,order,match:()=>game?.state,practice:(id,build)=>duel.practice(id,build),leader:()=>!menuOpen()&&!finished?game?.state.muster.leaders[0]:null}):null;
const trainer=frontier?initHeroTraining({match:()=>game.state,order,notify,audio,openTalents:id=>heroes.open(id)}):null;
const draft=frontier?initHeroChoice({show,
  talents:id=>heroes.open(id),
  match:()=>!menuOpen()&&!finished&&!game?.result?game:null,
  claim(id){
    const sworn=order('hero',{id}),m=game?.state.muster;
    // With other commanders still choosing, the match stays on the window.
    if(sworn&&!m.interlude)duel.swear(id,m.leaders[0].faction);
    return sworn;
  },
}):null;
const camp=frontier?initCamp({show,pick:id=>pickCard(id,false),
  match:()=>!menuOpen()&&!finished&&game?.state.muster.direct?game.state:null}):null;
if(camp)$('crystals').onclick=()=>openCamp();
function openCamp(){
  clearDrag();hover=null;details();
  if(pregame?.active){notify(lockedText());audio.play('deny');return;}
  camp.open();
}
const pregame=frontier?initPregame({show,portrait,onStart(){
  // The first frame of the battle starts its clock at zero.
  previous=performance.now();lastHud=0;
  audio.play('wave');notify('The battle has begun · First wave in '+firstWave(game.state.muster)+'s');
}}):null;
const base=initBase({show,order,match:()=>game.state,openForge,workforce});
$('refit-engine').onclick=()=>{const slot=selected;base.openKeep();workforce.refit(slot);};
$('menu').querySelector('.standards').innerHTML=FACTION.map(factionButton).join('');
const prepareGuide=frontier?kingdomGuide(()=>menuOpen()?faction:game?.state.faction||faction):null;
if(!frontier)$('guide-factions').innerHTML=Object.values(ARMIES).map(a=>'<p><b>'+a.name+'</b> · '+a.effect+'</p>').join('');
const allyInputs=[$('ally1'),$('ally2')];
const rivalInputs=[$('foe1'),$('foe2'),$('foe3')];
for(const select of [...allyInputs,...rivalInputs])select.innerHTML='<option value="">Auto</option>'+FACTION.map(f=>'<option value="'+f+'">'+name(f)+'</option>').join('');
const offlineNames=NAMES.slice();
let size=3, soloSave, hall, modes, climb, nextRung;
function chooseSize(n){
  size=n;
  $('sizes').hidden=!frontier;
  all('[data-size]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.size)===size));
  $('allies').hidden=size===1;
  allyInputs.forEach((input,i)=>input.parentElement.hidden=i+1>=size);
  $('rivals-setup').hidden=!frontier;
  rivalInputs.forEach((input,i)=>input.parentElement.hidden=i>=size);
  $('new').lastChild.textContent='New '+size+'v'+size+' battle';
}
all('[data-size]').forEach(b=>b.onclick=()=>{
  chooseSize(Number(b.dataset.size));
  if($('menu').dataset.opponents==='online')hall?.select('online',size);
  audio.play('select');
});
chooseSize(size);
const oaths={
  alliance:'They may have the east bank. They will have to earn the west.',
  horde:'My father crossed this bridge in chains. I brought the whole clan back.',
  undead:'You buried your kings beneath the crossing. How thoughtful.',
  grove:'Before the first stone was laid, our roots held these banks together.',
  storm:'Count the seconds between the flash and the thunder. That’s our head start.',
  oath:'I promised them a road home. I mean to keep it.',
};
function preferences() {
  $('menu').dataset.house=faction;
  const a=ARMIES[faction],hero=TROOPS[faction].find(d=>d.hero);
  $('house').textContent=a.name;
  $('standard-bearer').innerHTML=portrait(hero.id);
  $('vow').querySelector('blockquote').textContent='“'+oaths[faction]+'”';
  $('vow').querySelector('figcaption').textContent=hero.name+'  ·  '+a.name;
  $('trait').innerHTML='<b>'+a.trait+'</b> · '+a.effect;
  all('[data-faction]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.faction===faction));
  all('[data-level]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.level===difficulty));
}
preferences();
all('[data-faction]').forEach(b=>b.onclick=()=>{faction=b.dataset.faction; preferences(); audio.play('standard',{faction});});
all('[data-level]').forEach(b=>b.onclick=()=>{difficulty=b.dataset.level; preferences(); audio.play('select');});
function menu() {
  draft?.reset();
  pregame?.reset();
  clearHints();
  const ranked=game?.online&&!game.friendly&&game.result?.phase==='finished'?game.result:null;
  if(game?.online || (game?.state.muster.practice && soloSave)){
    game=soloSave;
    soloSave=null;
    finished=false;
    NAMES.splice(0,6,...offlineNames);
  }
  if (game && !finished) {
    if (game.state.status === 'playing' && !game.state.paused) game.togglePause();
    save();
    $('continue').hidden = false;
    $('continue').textContent = 'Continue · '+clock(game.state.time);
    faction = game.state.faction; difficulty = game.state.difficulty;
    chooseSize(teamSize(game.state));
    allyInputs.forEach((select,i)=>{select.value=game.state.muster.picks?.[i]||'';});
    rivalInputs.forEach((select,i)=>{select.value=game.state.muster.rivals?.[i]||'';});
    preferences();
  } else $('continue').hidden = true;
  if(ranked){
    if(!ranked.solo)chooseSize(ranked.teamSize);
    modes.choose(ranked.solo?'ai':'online');
  }
  $('menu').hidden = false; $('arena').inert = true;
  audio.weather(null);
  audio.setActivity({paused:true});
}
const me = ()=>game.state.muster.leaders[0].slots;
const glyphs={
 hp:'M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z',
 hit:'M4 20l4-4m-4-4 8 8m-5-7L17 3l4-1-1 5-10 10',
 mine:'M2 19 7 9h3l3-6 4 1 5 15z M8 19l2-6h4l2 6M2 21h20',
 rank:'M4 14l8-7 8 7M4 20l8-7 8 7',
 shield:'M12 2l9 4v6q-1 6-9 10-8-4-9-10V6zM12 6v11M8 10h8',
};
const glyph=k=>'<svg class="'+k+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
const setHTML=(node,html)=>{if(node._html!==html){node.innerHTML=html;node._html=html;}};
const changeText=(id,t)=>{if($(id).textContent!==String(t))$(id).textContent=t;};
// Reflected DOM properties can invalidate styles even when assigned the same
// value. In particular, the follow camera runs layout on every rendered frame.
const hide=(node,hidden)=>{if(node.hidden!==hidden)node.hidden=hidden;};
const disable=(node,disabled)=>{if(node.disabled!==disabled)node.disabled=disabled;};
const attr=(node,key,value)=>{if(node.getAttribute(key)!==value)node.setAttribute(key,value);};
const edits=formationHistory();
const mastery=frontier?createMastery({show,faction:()=>faction}):null;
const duel=frontier?initBridgeDuel(()=>game,audio):null;
const dayClock=frontier?skyClock($('day-clock')):null;
const cinema=frontier?createPlayback({show,duel,prepare(s){audio.weather(null);prepareField(s);return field;}}):null;
const library=frontier?initFormationLibrary({
  show,match:()=>game,faction:()=>faction,save,notify,resetEdits:()=>edits.reset(),
  practice(match){
    // Keep a regular solo save intact while testing an army, even on reload.
    if(game&&!finished&&!game.state.muster.practice){
      soloSave=game;
      enter(match);
      notify('Practice · Return to the menu to resume your saved battle.');
    }else if(game&&!finished){
      confirmAction('Start practice?','This replaces the current practice battle.','Practice',()=>enter(match));
    }else enter(match);
  },
}):null;
$('war-archive').hidden=!frontier;
$('heroes-menu').onclick=()=>heroes?.open(TROOPS[faction].find(d=>d.hero).id);
let lastBoard,defenses,shownKeep=null;
function roster(s){
  showRules(s.muster);showSides(s.muster);
  const l=s.muster.leaders[0],root=$('roster');
  const deck=frontier?[...armyDeck(l),LEGEND[s.faction]]:TROOPS[s.faction];
  root.dataset.hero=l.heroChoice||'';
  root.innerHTML=deck.map((d,i)=>card(UNIT_MAP[d.id],i,frontier,s.muster)).join('')+(s.muster.direct?campCard():'');
  for(const node of root.children){
    if(!node.dataset.unit)continue;
    const d=UNIT_MAP[node.dataset.unit];
    node.dataset.hint=d.name+' · '+d.job+'\n'+d.ability+' · '+d.text+(d.legendary?'\nOne per commander. A survivor stays in battle until defeated.':'');
    if(s.muster.heroDraft&&d.hero&&(!l.heroChoice||s.muster.direct)){
      node.dataset.hint=s.muster.direct?'Lead up to three different heroes. The second needs Keep II, the third Keep III.':'Choose one of five heroes for free when wave 5 marches.';
      node.querySelector('b').textContent='Heroes';
    }
  }
  lastBoard=null;
}
function enter(match){
  draft?.reset();
  duel?.close();
  audio.score?.stop(true);
  edits.reset();
  defenses=watchDefenses();
  lastBoard=null;
  game=match;finished=false;returnToLive=true;repeat=false;
  mastery?.begin(game);
  $('battle-insights').replaceChildren();
  $('battle-insights').hidden=true;
  const campaign=game.state.muster.campaign;
  if(!game.online)NAMES[3]=campaign===undefined?(game.state.muster.practice?'Training army':offlineNames[3]):encounter(campaign,game.state.enemyFaction).name;
  nextRung=undefined;
  $('rematch').textContent='Rematch';
  $('score-toggle').dataset.hint=!game.online&&frontier&&teamSize(game.state)>1?
    'Scoreboard & ally orders (Tab)':'Scoreboard (Tab) · Each wave sends one commander from each side.';
  $('speed').hidden=$('pause').hidden=!!game.online;
  const leave=game.friendly?'Leave friendly battle':game.solo?'Leave ranked vs AI battle':'Leave ranked battle';
  $('home').dataset.hint=game.online?leave:game.state.muster.practice&&soloSave?
    'End practice and return to your saved battle.':'Save and return to the main menu.';
  $('home').setAttribute('aria-label',game.online?leave:'Main menu');
  $('back').textContent=game.friendly&&party?'Back to lobby':'Main menu';
  $('rematch').hidden=!!game.online||!!game.state.muster.practice;
  $('repeat').setAttribute('aria-pressed','false');clearDrag();const s=game.state;
  $('menu').hidden=true;$('arena').inert=false;
  $('message').hidden=$('inspection').hidden=$('wave-flash').hidden=true;
  selected=recruit=inspected=hover=null;
  shownKeep=null;shownWave=s.wave;paid=frontier?s.muster.leaders[0].delivery?.tick:Math.floor(s.muster.tick/100);
  prepareField(s);
  $('arena').dataset.house=s.faction;
  for(const team of SIDES){
    const f=team==='player'?s.faction:s.enemyFaction;
    $(team).innerHTML='<i class="crest '+f+'"></i><span class="fort"><span class="row"><b>'+(team==='player'?'West':'East')+'<span class="castle-word"> castle</span></b><span class="hp"></span></span><span class="track"><i></i></span><small></small></span>';
  }
  roster(s);
  updateHud();
  // The populated roster changes the available height. Align the very
  // first frame and its click targets before ResizeObserver runs.
  field.resize();
  if(field.editing&&!field.baseOnly)field.view(true,true);
  field.draw(s,0);layout();save();
  audio.setActivity({paused:s.paused,hidden:document.hidden,ended:false});
  audio.warmSignatures(s.units);
  // Give the player the full countdown even on a cold WebGL start.
  previous=nextFrame=0;lastSave=performance.now();
  pregame?.begin(game);
  if(pregame?.active)updateHud();
}
function prepareField(s){
  if(!field){
    field=new WarField($('field'),{
      frontier,budget,
      onSelect(u){
        if(cinema?.active)return;
        if(!u){
          if(inspected!==null)clearSelection();
          return;
        }
        const plan=u.rosterId==='plan';
        if(plan&&u.commander===0){
          choose(u.slot);
          return;
        }
        selected=recruit=hover=null;
        inspected=plan?{commander:u.commander,slot:u.slot}:u.id;
        field.selected=u.id;
        audio.play('select');updateHud();
      },
      onGround(x,z){
        if(cinema?.active)return;
        if(inspected!==null)clearSelection();
        if(Math.abs(x-CAMPS[0].x)<YARD_WIDTH/2&&Math.abs(z-CAMPS[0].z)<YARD_DEPTH/2)setView(true);
        else if(frontier?Math.abs(x-ESTATE_X)<ESTATE_WIDTH/2&&Math.abs(z)<ESTATE_DEPTH/2:
          Math.abs(x-field.sites.hall.x)<12&&Math.abs(z)<15)setView(true,false,0,true);
      },
    });
    field.canvas.setAttribute('aria-label','Battlefield. Select a fighter to inspect stats and abilities. Drag to pan, scroll to zoom.');
    window.addEventListener('resize',()=>requestAnimationFrame(()=>{
      field.resize();
      if(field.following&&(cinema?.active||game))field.follow(cinema?.state??game.state);
      else field.view(field.editing,true,field.overview,field.overview?0:field.cameraTarget?.x??field.center.x,field.baseOnly);
    }));
    field.canvas.addEventListener('wheel',()=>{field.cameraTarget=null;},{passive:true});
    field.canvas.addEventListener('gotpointercapture',e=>{
      if(e.buttons&6)field.canvas.classList.add('panning');
    });
    field.canvas.addEventListener('lostpointercapture',()=>field.canvas.classList.remove('panning'));
  }
  field.aftermath.setBlood(blood);field.combatText.enabled=feedback;
  field.tokens=$('tokens').getAttribute('aria-pressed')==='true';
  budget.reset();
  field.selected=null;field.dust=[];field.applyBudget();
  document.body.classList.toggle('direct',!!s.muster.direct);
  const planning=beforeMarch(s);
  field.view(planning,true,!planning&&field.viewWidth>=700,0,frontier&&planning&&!s.muster.leaders[0].slots.some(Boolean));
  if(!planning&&s.status==='playing')field.follow(s);
}
function previewOrders(army,choice){
  const plan=openingPlan(army,choice,true);
  const {guard,ranged}=plan;
  // Without an opening there is nothing to preview. The instructions come later.
  $('opening-preview').hidden=!guard;
  for(const b of all('#opening-orders button'))b.setAttribute('aria-pressed',String(b.dataset.plan===choice));
  $('plan-cost').textContent=guard?'Spend '+plan.gold+' gold at the start.':
    'Start with your full treasury and give every order yourself.';
  $('brief-crew').textContent=ranged?'Save your gold':'1 gold mine';
  $('crew-orders').textContent=ranged?'Build your first gold mine once the line holds.':'It adds '+MINE_INCOME+' gold every 10 seconds for the rest of the battle.';
  $('brief-line').textContent=!guard?'Build your formation':guard.name+(ranged?' + '+ranged.name:'');
  $('brief-unit').innerHTML=portrait((guard||TROOPS[army][0]).id)+(ranged?portrait(ranged.id):'');
  $('troop-orders').textContent=!guard?'Pick a card and tap open ground. Place guards on the right and ranged troops behind them.':
    !ranged?'One frontliner holds the line. Add a ranged troop behind it when you can.':
    army==='horde'?'Both troops start on the flank for 15% faster attacks. Drag them to adjust.':
    army==='alliance'?'Sunwall shields your archer for 70 damage. Keep the guard in front.':
    'Your frontliner screens the ranged troop. Drag either to adjust your formation.';
  return plan;
}
const graphicsReady=frontier?primeGraphics():null;
let briefingId=0;
async function warmBattlefield(army,format,current){
  // Give the briefing a chance to paint. A preview never takes ownership
  // of a saved match, starts the countdown, or readies an online player.
  await graphicsReady;
  await yieldToBrowser();
  if(!current())return;
  const preview=teams({frontier:true,direct:true,faction:army,teamSize:format}).state;
  prepareField(preview);
  await yieldToBrowser();
  if(current())await field.warm(preview,current);
}
function briefing({army,format,opponent,solo,matched,begin,cancel,custom=false}){
  const d=$('briefing');
  const id=++briefingId,current=()=>d.open&&briefingId===id;
  d.dataset.house=army;
  d.querySelector('.crest').className='crest '+army;
  $('brief-format').textContent=format+'v'+format+' · '+name(army)+(opponent?' vs '+opponent:'');
  $('opening-orders').hidden=!custom;
  let plan=previewOrders(army,'manual');
  for(const button of all('#opening-orders button')){
    button.onclick=()=>{plan=previewOrders(army,button.dataset.plan);};
  }
  $('brief-timing').textContent='First wave in '+FIRST_WAVE+'s · Your army marches every '+format*WAVE/10+'s';
  $('brief-status').textContent=solo?solo+'. Leaving the battle counts as a loss.':
    matched?'Match found. Press Ready within 45 seconds.':
    opponent?'The clock starts when every commander is ready.':'';
  $('begin').disabled=$('brief-back').disabled=false;
  $('begin').textContent=opponent&&!solo?'Ready':'Begin battle';
  $('brief-back').textContent=opponent?'Cancel':'Back';
  const button=$('begin'),label=button.textContent;
  let warming=!field?.lastState,requested=false;
  const start=()=>{
    button.disabled=false;button.textContent=label;
    if(custom)begin(plan);else begin();
  };
  button.onclick=()=>{
    if(!warming)return start();
    requested=true;
    button.disabled=true;button.textContent='Preparing…';
  };
  $('brief-back').onclick=()=>{briefingId++;cancel();};
  d.oncancel=e=>{e.preventDefault();$('brief-back').click();};
  show(d);
  if(warming){
    warmBattlefield(army,format,current).catch(error=>{
      console.warn('Battlefield preview unavailable. Loading at entry.',error);
    }).then(()=>{
      if(!current())return;
      warming=false;
      if(requested)start();
    });
  }
}
function fresh(seed = crypto.getRandomValues(new Uint32Array(1))[0],allies=allyInputs.map(el=>el.value),rivals=rivalInputs.map(el=>el.value)) {
  const begin=plan=>{
    const match=teams({faction,difficulty,seed,allies,rivals,frontier,direct:frontier,teamSize:size});
    for(const cmd of plan?.orders||[]){
      const result=match.command(cmd);
      if(!result.ok){$('brief-status').textContent=result.message;return;}
    }
    $('briefing').close();
    audio.play('recruit');
    enter(match);
  };
  if(frontier)briefing({army:faction,format:size,begin,custom:true,cancel(){
    $('briefing').close();
    if(!menuOpen()&&finished)show($('result'));
  }});
  else begin();
  if(frontier&&size>1)$('brief-status').textContent='Tap the wave counter or press Tab to give your allies orders.';
}
function challenge(tier,top,house){
  const options=challengeOptions(faction,tier,top,house);
  const open=()=>{
    briefing({army:faction,format:1,custom:true,begin(plan){
      const match=teams(options);
      match.state.muster.campaign=tier;
      for(const cmd of plan.orders){
        const result=match.command(cmd);
        if(!result.ok){$('brief-status').textContent=result.message;return;}
      }
      $('briefing').close();enter(match);
    },cancel(){
      $('briefing').close();
      if(!menuOpen()&&finished)show($('result'));
    }});
    $('brief-format').textContent='Local ladder · '+name(faction)+' vs '+AI_TIERS[tier].name;
    $('brief-status').textContent=opponentText(tier,house)+' · '+AI_TIERS[tier].blurb;
  };
  if(game&&!finished)confirmAction('Start a ladder duel?','This replaces the current match. Your crowns are safe.','Start duel',open);
  else open();
}
const multiplayer={
  show,briefing,options:()=>({faction,size}),
  rankedResult:result=>hall.result(result),
  // Call back a player who switched tabs during the search.
  found(news='Match found!'){
    audio.play('wave');
    if(!document.hidden)return;
    const title=document.title;
    document.title=news+' · '+title;
    document.addEventListener('visibilitychange',()=>{document.title=title;},{once:true});
  },
  start(match,username){
    soloSave=finished?null:game;
    // The AI commanders keep their names in the seats no player took.
    const {seat,opponent,players=[{seat:3-seat,name:opponent}]}=match,size=teamSize(match.state);
    const names=offlineNames.slice();
    if(match.solo)names[3]=opponent;
    for(const p of players)names[p.seat]=p.name;
    names[seat]=username;
    names.forEach((n,i)=>{NAMES[seatInView(i,seat,size)]=n.replace(/[^a-zA-Z0-9_ ]/g,'');});
    shownAway=[];
    enter(match);
  },
  fault(message){
    notify(message);
    edits.reset();
    clearSelection();
  },
};
const arenaPage=frontier&&document.documentElement.hasAttribute('data-arena');
const arenaLobby=arenaPage?initOnline(multiplayer):null;
let party=null;
$('new').onclick=()=>{
  if (game && !finished) confirmAction('Start over?', 'Your current match will be replaced.', frontier?'New battle':'New skirmish',()=>fresh());
  else fresh();
};
$('continue').onclick=()=>{if(game.state.paused)game.togglePause();enter(game);};
function leavingText(){
  const {humans,away=[],teamSize}=game.state.muster;
  return humans.some(i=>i>0&&i<teamSize&&!away.includes(i))?'Your team fights on and the AI takes over your army.':
    humans.some(i=>i>=3)?'The other side will win this battle.':'Your castle falls and the battle ends.';
}
// Say when the AI steps in for a friend, and when they come back.
let shownAway=[];
function announceDeputies({away=[],humans}){
  for(const i of humans)if(i&&away.includes(i)!==shownAway.includes(i))
    notify(NAMES[i]+(away.includes(i)?' left · The AI leads their army':' is back'));
  shownAway=away;
}
$('home').onclick=()=>{
  if(!game.online)return menu();
  confirmAction('Resign battle?',game.friendly?leavingText():game.solo?'This counts as a ranked loss against the AI.':'Your opponent will win this ranked match.', 'Resign',()=>game.resign());
};
$('rematch').onclick=()=>{
  $('result').close(); faction=game.state.faction;difficulty=game.state.difficulty;
  if(nextRung!==undefined){challenge(nextRung,climb.top,climb.nextHouse);return;}
  chooseSize(teamSize(game.state));
  fresh(game.state.muster.seed,game.state.muster.picks,game.state.muster.rivals||[]);
};
$('back').onclick=()=>{
  const friends=game.friendly&&party;
  $('result').close();menu();
  if(friends)void party.open();
};
$('result').oncancel=e=>{e.preventDefault();$('back').click();};
$('pause').onclick=$('resume').onclick=()=>{
  if (game.togglePause().ok) {updateHud();save();}
};
$('speed').onclick=()=>{
  game.setSpeed(game.state.speed===3?1:game.state.speed+1); updateHud();
};
all('[data-camera]').forEach(b=>b.onclick=()=>{
  const mode = b.dataset.camera;
  if(mode==='center'){field.view(field.editing,true,field.overview,0,field.baseOnly);return;}
  field.cameraTarget=null;field.width=Math.max(field.minWidth,Math.min(field.maxWidth,field.width*(mode==='in'?.8:1.25)));
  field.resize();
});

function setView(edit,overview=!edit&&(game.state.status==='preparation'||field.viewWidth>=700),x=0,baseOnly=false){
  clearHints();
  if(edit&&!field.editing)returnToLive=field.following;
  clearDrag();
  selected=recruit=inspected=hover=null;field.selected=null;
  field.view(edit,false,overview,x,baseOnly);
  audio.play('select');updateHud();
}
function watch(){
  setView(false,false);
  field.follow(game.state);updateHud();
}
function toggleView(){
  if(field.editing&&returnToLive&&game.state.status==='playing')watch();
  else setView(!field.editing);
}
$('repeat').onclick=()=>{
  repeat=!repeat;
  $('repeat').setAttribute('aria-pressed',String(repeat));
  audio.play('select');updateHud();
};
$('follow').onclick=()=>{
  if(field.following){field.following=false;field.cameraTarget=null;}
  else field.follow(game.state);
  audio.play('select');updateHud();
};
all('[data-jump]').forEach(b=>b.onclick=()=>setView(false,false,Number(b.dataset.jump)*castleFocus(game.state)));
for(const side of SIDES)$(side).onclick=()=>setView(false,false,Number($(side).dataset.target));
$('go-town').onclick=()=>setView(true,false,0,true);
$('go-formation').onclick=()=>setView(true);
$('go-battle').onclick=watch;
$('my-camp').onclick=()=>setView(true);
$('map-view').onclick=()=>{
  if(field.editing||!field.overview)setView(false,true);
  else setView(game.state.status==='preparation',false);
};
function order(type,params={},reversing=false){
  const cmd={type,...params},slots=me();
  const old=type==='move'&&pointOf(cmd.slot,slots[cmd.slot]);
  const swapped=type==='move'&&cmd.slot!==cmd.to&&!!slots[cmd.to];
  const res=pregame?.active?{ok:false,message:lockedText()}:game.command(cmd);
  if(!res.ok){audio.play('deny');notify(res.message);return false;}
  if(!reversing)edits.record(cmd,old,swapped,beforeMarch(game.state));
  if(type==='start')watch();
  if(type==='recruit'||type==='sell'||type==='move'||type==='formation'||type==='hero')selected=recruit=null;
  hover=null;
  if(type!=='start')audio.play(({fortify:'upgrade',refit:'swap',hero:'upgrade',house:'upgrade',dismissPeasant:'select',keep:'upgrade',skill:'upgrade',forge:'upgrade',industry:'upgrade',mine:'mine',hire:'recruit',assign:'select',refundPeasant:'pay',upgrade:'upgrade',move:'swap',recruit:'place',sell:'pay'})[type]);
  if(type==='keep'&&frontier&&!game.state.muster.direct&&game.state.muster.leaders[0].keep===2)notify(game.state.muster.strongholds?'Keep II built · Traditions and Siege unlocked':'Keep II built · Choose a tradition at the Keep');
  else if(['mine','sell','upgrade','keep','assign','tradition','talent','learn','formation','hero','tactic'].includes(type))notify(res.message);
  else if(frontier&&type==='recruit'&&UNIT_MAP[params.id].hero)notify('Hero recruited · Tap the hero card to choose talents');
  updateHud();save();return true;
}
function pickCard(id,toggle=true){
  clearDrag();
  if(pregame?.active){notify(lockedText());audio.play('deny');return;}
  const s=game.state;
  const u=UNIT_MAP[id];
  if(s.muster.heroDraft&&u.hero){
    const chosen=s.muster.leaders[0].heroChoice;
    hover=null;details();
    if(chosen&&!s.muster.direct)heroes.open(chosen);
    else if(heroReady(s))draft.open();
    else notify('Choose a free hero when wave 5 marches.');
    return;
  }
  if(u.camp){
    const block=hireBlock(s,0,id);
    if(block){hover=null;details();notify(block);audio.play('deny');return;}
  }
  if(u.legendary&&me().some(p=>p?.id===id)){
    if(!field.editing||field.baseOnly)setView(true);
    selected=me().findIndex(p=>p?.id===id);field.selected=selected;
    hover=recruit=inspected=null;updateHud();return;
  }
  if(heroes&&u.hero&&me().some(p=>p?.id===id)){
    hover=null;details();heroes.open(id);return;
  }
  if(unlock(u)>s.muster.leaders[0].keep){
    hover=null;details();base.openKeep(u.name+' requires '+keepName(unlock(u))+'.');return;
  }
  if(!me().includes(null)){notify('Formation full. Select a troop to move, promote or dismiss.');return;}
  if(full(s.muster.leaders[0])){
    hover=recruit=null;details();workforce.openHousing();return;
  }
  if(s.gold>=UNIT_MAP[id].cost&&spendableGold(s.muster.leaders[0])<UNIT_MAP[id].cost){
    base.openKeep('You have '+PEASANT_COST+' gold set aside for your first peasant.',false);return;
  }
  if(frontier){
    const wait=recruitWait(s.muster.leaders[0],id,Math.round(timeToTurn(s)*10),s.muster);
    if(wait){notify(wait);audio.play('deny');return;}
  }else if(s.gold<UNIT_MAP[id].cost){
    notify('Need '+(UNIT_MAP[id].cost-s.gold)+' more gold for '+u.name+'.');audio.play('deny');return;
  }
  if(!field.editing||field.baseOnly)setView(true);
  if(u.hero&&me().some(p=>p&&UNIT_MAP[p.id].hero)){notify('You already have a hero.');return;}
  recruit=toggle&&recruit===id?null:id;selected=hover=inspected=field.selected=null;
  audio.play('select');updateHud();
}
function choose(j,shift=false,point){
  clearDrag();
  if(!field.editing||field.baseOnly)setView(true);
  if(recruit&&!me()[j]){
    const id=recruit;
    if(order('recruit',{id,slot:j,point})){
      if((repeat||shift)&&!UNIT_MAP[id].hero&&!(UNIT_MAP[id].camp&&hireBlock(game.state,0,id))&&!UNIT_MAP[id].legendary&&!full(game.state.muster.leaders[0])&&spendableGold(game.state.muster.leaders[0])>=UNIT_MAP[id].cost&&me().includes(null)&&
        (!frontier||game.state.muster.leaders[0].lumber>=lumberPrice(id,game.state.muster))){
        recruit=id;updateHud();
      }
    }
    return;
  }
  if(selected!==null && selected!==j){order('move',{slot:selected,to:j});return;}
  if(!me()[j]){notify('Select a troop card, then place it here.');return;}
  recruit=inspected=field.selected=hover=null;selected=selected===j?null:j;
  audio.play('select');updateHud();
}
const changeNode=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
$('march').onclick=()=>{
  if(opening(game.state))setView(true,false,0,field.editing&&!field.baseOnly);
  else if(game.state.status==='preparation')order('start');
  else toggleView();
};
const scores=$('scores');
const council=createCouncil(order);
function refreshScores(final=false){
  const s=game.state;
  council(s,final,game.online);
  changeText('score-time',!final&&opening(s)?'First wave in '+clock(Math.ceil(timeToWave(s))):
    (final?'Final':s.paused?'Paused':s.status==='preparation'?'Formation':'Live')+' · Wave '+s.wave+' · '+clock(s.time));
  setHTML($('score-content'),scoreboard(s,final));
}
function openScores(final=false){
  clearHints();
  $('score-key').open=false;
  $('score-key').hidden=$('score-content').hidden=false;
  if(!frontier)$('income-key').textContent='Gold paid every 10 seconds';
  scores.classList.toggle('final',final);
  changeText('score-title',final?'Battle report':frontier&&!game.online&&teamSize(game.state)>1?'Scoreboard & orders':'Scoreboard');
  refreshScores(final);
  $('battle-insights').hidden=!final||!frontier;
  if(final&&frontier)battleInsights($('battle-insights'),game.state,cinema);
  // A live scoreboard leaves the match clock running.
  scores.showModal();scores.scrollTop=0;
}
$('score-toggle').onclick=()=>openScores();
$('service-button').onclick=()=>{
  const focus=selectedUnit();
  if(!focus)return;
  $('service').dataset.house=UNIT_MAP[focus.id].faction;
  $('service-content').innerHTML=serviceSheet(focus);
  show($('service'));
};
const refreshRanks=initRanks();
$('rank').onclick=()=>{
  const focus=selectedUnit();
  if(!focus||selected===null||$('rank').hidden||dragging())return;
  clearHints();
  if(focus.rank===1){order('upgrade',{slot:selected});return;}
  const s=game.state,p=me()[selected],leader=s.muster.leaders[0];
  const bearer=heroBearer(leader,p.id),level=bearer?.heroXp!==undefined?heroLevel(bearer):undefined;
  const promoted=profile(focus.id,3,focus.wave,pack(me(),selected),leader.forge,level,leader);
  $('paths').dataset.house=s.faction;
  $('path-list').innerHTML=pathChoices(focus,rankPrice(p),promoted);
  show($('paths'));
};
$('path-list').onclick=e=>{
  const b=e.target.closest('[data-branch]');
  if(b&&order('upgrade',{slot:selected,branch:Number(b.dataset.branch)}))$('paths').close();
};
$('dismiss').onclick=()=>{
  const slot=selected;
  if(heroBearer(game.state.muster.leaders[0],me()[slot]?.id))return;
  if(fullRefund(game.state,me()[slot]))order('sell',{slot});
  else{
    const wood=lumberRefund(game.state,me()[slot]);
    confirmAction('Dismiss '+UNIT_MAP[me()[slot].id].name+'?', 'Remove this troop from future waves for '+refund(game.state,me()[slot])+' gold'+(MERCS[me()[slot].id]?' and '+crystalRefund(me()[slot],false)+' crystals':'')+(wood?' and '+wood+' lumber':'')+'.', 'Dismiss',()=>order('sell',{slot}));
  }
};
if(!frontier)all('[data-site],[data-mine]').forEach(b=>b.onclick=()=>order('mine',{site:Number(b.dataset.site??b.dataset.mine)}));
$('roster').onclick=e=>{
  if(e.target.closest('[data-camps]')){openCamp();return;}
  const b=e.target.closest('[data-unit]');if(b)pickCard(b.dataset.unit);};
$('roster').onpointermove=e=>{
  if(e.pointerType==='touch'||e.buttons)return;
  const next=e.target.closest('[data-unit]')?.dataset.unit||null;
  if(hover!==next){hover=next;details();}
};
let hideDetails;
function dismissDetails(){
  clearTimeout(hideDetails);
  hideDetails=setTimeout(()=>{
    if(!$('details').matches(':hover,:focus-within')&&!$('roster').matches(':hover')){
      hover=null;details();
    }
  },170);
}
$('roster').onpointerleave=$('details').onpointerleave=dismissDetails;
$('details').onpointerenter=()=>clearTimeout(hideDetails);
$('roster').onfocusin=e=>{if(e.target.matches(':focus-visible')){hover=e.target.dataset.unit;details();}};
$('roster').onfocusout=$('details').onfocusout=dismissDetails;
let tooltipKey;
function details(){
  const box=$('details');
  hide(box,!hover||!$('inspection').hidden||$('roster').classList.contains('carrying'));
  if(box.hidden)return;
  const leader=game.state.muster.leaders[0],{forge,skills}=leader,wave=nextTurnWave(game.state);
  const level=UNIT_MAP[hover].hero&&leader.heroXp!==undefined?heroLevel(heroBearer(leader,hover)||{}):undefined;
  const view=isDirect(leader)?outlook(hover,enemyField(game.state)):null,line=outlookLine(view);
  const key=[hover,wave,forge.power,forge.health,forge.haste,skills[hover],level,line].join('/');
  if(tooltipKey===key)return;
  tooltipKey=key;
  setHTML(box,'<div class="book-portrait">'+portrait(hover)+'</div>'+description(hover,wave,{forge,tier:skills[hover],frontier,level,leader})+(line?'<div class="outlook">'+line+'</div>':''));
}
document.addEventListener('keydown',e=>{
  if(cinema?.active||game?.state.muster.interlude)return;
  if(e.key==='Tab'&&!e.target.closest?.('#inspection,#details,#roster:has(:focus-visible)')&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!menuOpen()&&!finished&&
    (scores.open||!document.querySelector('dialog[open]'))){
    e.preventDefault();
    if(!e.repeat){if(scores.open)scores.close();else openScores();}
    return;
  }
  // A shortcut may arrive after the dialog closed but before its close event.
  if(!menuOpen()&&!finished&&field?.editing&&!field.baseOnly&&!document.querySelector('dialog[open]')){
    if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault();if(!e.repeat)reverse(e.shiftKey||e.code==='KeyY');return;
    }
    if(selected!==null&&e.key.startsWith('Arrow')){
      e.preventDefault();
      const slot=selected,u=me()[slot],p=pointOf(slot,u),step=e.shiftKey ? .5 : .1;
      const dx=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),dz=(e.key==='ArrowDown')-(e.key==='ArrowUp');
      const point=pointAt(.5+(p.x+dx*step)/YARD_WIDTH,.5+(p.z+dz*step)/YARD_DEPTH,u.id);
      if((point.x!==p.x||point.z!==p.z)&&order('move',{slot,to:slot,point})){selected=slot;updateHud();}
      return;
    }
  }
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||menuOpen()||document.querySelector('dialog[open]')||finished)return;
  if(trainer?.key(e))return;
  if(e.code==='Escape')clearSelection();
  if(e.code==='Space'&&!e.target.closest?.('.hint-seal,.tip-toggle,#inspection button,#rank,#rank-quick')){e.preventDefault();$('pause').click();}
  if(e.code==='KeyU'&&selected!==null&&field.editing&&!field.baseOnly)$('rank').click();
  if(e.code==='KeyK')$('keep').click();
  if(e.code==='KeyB')$('go-town').click();
  if(e.code==='KeyV')$('go-battle').click();
  if(e.code==='KeyM')$('map-view').click();
  if(e.code==='KeyG')$('forge').click();
  if(e.code==='KeyC'&&game.state.muster.direct)openCamp();
  if(e.code==='KeyF'){
    if(field.baseOnly)setView(true);
    else toggleView();
  }
  if(e.code==='KeyR'&&game.state.wave>0)$('scout').click();
  if(/^Digit[0-9]$/.test(e.code))pickCard(armyDeck(game.state.muster.leaders[0])[(Number(e.code.slice(-1))+9)%10].id);
  if(frontier&&e.code==='KeyL')pickCard(LEGEND[game.state.faction].id);
});

for(const id of ['board','mini']){
  $(id).style.setProperty('--ranks',RANKS);$(id).style.setProperty('--files',FILES);
}
for(let j=0;j<CAPACITY;j++){
  for(const id of ['board','mini']){
    const b=document.createElement('button');
    b.dataset[id==='board'?'cell':'mini']=j;
    b.onclick=e=>{if(e.detail===0)choose(j,e.shiftKey);};
    $(id).append(b);
  }
}
const placementOrders={
  tradition:()=>game.state.muster.leaders[0].tradition,
  slots:me,recruit:()=>recruit,selected:()=>selected,choose,cancel:clearSelection,
  snap:()=>$('snap').getAttribute('aria-pressed')==='true',
  blocked:swap=>{audio.play('deny');notify(swap?'No room to swap these troops.':'Troop footprints overlap.');},
  move:(slot,to,point)=>order('move',{slot,to,point}),
};
const placement=bindPlacement($('board'),placementOrders);
const miniature=bindPlacement($('mini'),placementOrders);
function clearDrag(){placement.clear();miniature.clear();cardDrag.clear();}
const cardDrag=bindRecruitDrag($('roster'),placement,{
  enabled:()=>field?.editing&&!field.baseOnly,
  pick:id=>pickCard(id,false),chosen:()=>recruit,cancel:clearSelection,
});
const dragging=()=>placement.active||miniature.active||cardDrag.active;
function placementActive(){return dragging()||selected!==null||!!recruit;}
function cancelPlacement(e){
  if(e.type==='mousedown'&&e.button!==2)return;
  if(cinema?.active||game?.state.muster.interlude)return;
  if(e.target.closest('#board,#mini,#roster'))e.preventDefault();
  else if(e.type!=='contextmenu'||!field?.editing||field.baseOnly)return;
  if(!placementActive())return;
  e.preventDefault();
  clearSelection();
}
// Mouse down also fires for a second button while the left one is held.
// Context menus can come from a trackpad or keyboard without a mouse event.
$('arena').addEventListener('mousedown',cancelPlacement);
$('arena').addEventListener('contextmenu',cancelPlacement);
window.addEventListener('blur',()=>{if(dragging())clearSelection();});
function reverse(redo){
  clearDrag();edits.apply(redo,order);updateHud();
}
$('undo').onclick=()=>reverse(false);
$('redo').onclick=()=>reverse(true);
$('form-up').hidden=!frontier;
$('form-up').onclick=()=>{
  const l=game.state.muster.leaders[0],preset=FORMATIONS[l.faction],prior=l.previousLayout;
  if(l.slots.filter(Boolean).length<2){notify('Recruit two troops to form up.');return;}
  clearDrag();
  const plan=prior?l.slots.map((p,j)=>p&&{id:p.id,point:prior[j]||undefined}):factionPlan(l);
  confirmAction(prior?'Restore positions?':preset.name,
    prior?'Return to your previous formation.':preset.text+' Restore your old positions any time before you move, recruit or dismiss a troop.',
    prior?'Restore':'Form up',()=>order('formation',{id:prior?'restore':'apply'}));
  const preview=document.createElement('span');
  preview.className='march-preview';
  preview.dataset.house=l.faction;
  preview.setAttribute('aria-label','Proposed formation facing right');
  for(const [j,p] of plan.entries())if(p){
    const pos=pointOf(j,p),node=document.createElement('span');
    node.style.left=(50+100*pos.x/YARD_WIDTH)+'%';node.style.top=(50+100*pos.z/YARD_DEPTH)+'%';
    node.title=UNIT_MAP[p.id].name;
    node.innerHTML=portrait(p.id);
    preview.append(node);
  }
  $('consequence').append(preview);
};
function setTokens(active){
  if(field)field.tokens=active;
  $('board').classList.toggle('tokens',active);
  $('tokens').setAttribute('aria-pressed',String(active));
}
setTokens(read(SAVE_KEY+'-tokens')==='on');
$('tokens').onclick=()=>{
  const active=!field.tokens;
  setTokens(active);
  try{localStorage.setItem(SAVE_KEY+'-tokens',active?'on':'off');}catch{}
};
function setGrid(visible){
  $('grid-toggle').setAttribute('aria-pressed',String(visible));
  $('board').classList.toggle('guided',visible);
  $('mini').classList.toggle('guided',visible);
}
$('snap').setAttribute('aria-pressed',String(read(SAVE_KEY+'-snap')==='on'));
$('snap').onclick=()=>{
  clearDrag();
  const active=!placementOrders.snap();
  $('snap').setAttribute('aria-pressed',String(active));
  try{localStorage.setItem(SAVE_KEY+'-snap',active?'on':'off');}catch{}
  audio.play('select');
};
setGrid(read(SAVE_KEY+'-grid')!=='off');
$('grid-toggle').onclick=()=>{
  const visible=!$('board').classList.contains('guided');
  setGrid(visible);
  try{localStorage.setItem(SAVE_KEY+'-grid',visible?'on':'off');}catch{}
};
function layout(){
  const key=[teamSize(game.state),field.editing,field.baseOnly,field.split,!!field.cameraTarget,field.overview,field.width,field.viewWidth,field.viewHeight,field.center.x,field.center.z].join('/');
  if(field.layoutKey===key)return;
  field.layoutKey=key;
  const edit=field.editing;
  const board=edit&&!field.baseOnly;
  hide($('board'),!board);
  hide($('formation-trim'),!board);
  $('field').classList.toggle('editing',edit);
  hide($('preview-label'),!field.baseOnly||field.viewHeight<310);
  const place=field.baseOnly?'go-town':edit?'go-formation':field.overview?'map-view':'go-battle';
  for(const b of $('views').children)attr(b,'aria-pressed',String(b.id===place));
  hide($('crossing'),edit);
  const scale=field.viewWidth/field.width;
  const atHome=frontier&&field.baseOnly&&!field.cameraTarget&&Math.abs(field.width-field.townWidth)<.01&&
    Math.abs(field.center.x-ESTATE_X)<1&&Math.abs(field.center.z)<1;
  $('field').classList.toggle('town-view',atHome);
  if(atHome)$('field').style.setProperty('--metre',scale+'px');
  // Tall screens have room for signs beyond the trees. Keep the routes
  // clear and aim the pointer for each sign at the building it controls.
  const outside=atHome&&field.viewHeight>scale*46+195;
  $('sites').classList.toggle('outside',outside);
  // The whole road fits across a portrait screen, but the landmarks
  // are too small to tap accurately at this scale.
  const extra=field.viewHeight/2-(frontier?74:47)*scale;
  const summary=$('map-summary');
  hide(summary,!field.overview||scale>=5||extra<134||field.center.z!==0||!!field.cameraTarget);
  if(!summary.hidden)summary.style.setProperty('--gap',Math.round(extra*.5)+'px');
  const project=(x,z)=>field.project(x,z);
  const at=(node,x,y)=>{node.style.left=x+'px';node.style.top=y+'px';};
  if(board){
    const p=project(CAMPS[0].x,CAMPS[0].z);
    const depth=project(0,YARD_DEPTH/2).y-project(0,-YARD_DEPTH/2).y;
    for(const node of [$('board'),$('formation-trim')]){
      at(node,p.x,p.y);node.style.width=YARD_WIDTH*scale+'px';node.style.height=depth+'px';
    }
    const headroom=p.y-depth/2-(field.viewWidth<560?84:44);
    $('field').style.setProperty('--yard-top',Math.round(p.y-depth/2)+'px');
    $('formation-trim').style.setProperty('--lift',Math.max(0,Math.min(17,headroom))+'px');
    $('formation-trim').classList.toggle('compact',YARD_WIDTH*scale<390);
    $('formation-trim').classList.toggle('slim',YARD_WIDTH*scale<287);
    $('formation-trim').classList.toggle('tight',field.viewHeight-depth<116);
    $('formation-trim').classList.toggle('rank-in-header',field.viewWidth-p.x-YARD_WIDTH*scale/2<70);
  }
  for(const [i,camp] of CAMPS.entries()){
    const label=$('camps').children[i],q=project(camp.x,camp.z);
    hide(label,i>=teamSize(game.state)||edit||q.y<24||q.y>field.viewHeight||q.x<0||q.x>field.viewWidth);
    if(label.hidden)continue;
    at(label,q.x,q.y+8);
    label.classList.toggle('compact',scale<5.5);
  }
  const showSites=edit?!(board&&field.split)&&(!frontier||field.width<=field.townWidth+.01||scale>=4.5):scale>=7;
  for(const b of $('sites').children){
    const site=field.sites[b.dataset.work||'mine'+b.dataset.site],p=project(site.x,site.z);
    const offset=frontier?(b.dataset.work==='village'?6.1:b.dataset.work==='hall'?7.65:b.dataset.assign==='lumber'?7:b.dataset.assign==='gold'?5.7:4.6):3.65;
    const y=project(site.x,site.z+offset).y+(frontier?(field.viewWidth<600?12:16):0);
    hide(b,!showSites||p.x<32||p.x>field.viewWidth-32||y<20||(!atHome&&y+18>field.viewHeight));
    if(b.hidden)continue;
    // Leave room for the widest locked label without measuring each button per frame.
    const inset=field.viewWidth<600?45:74,start=phoneShape()==='wide'?118:inset;
    if(outside&&b.dataset.work!=='hall'){
      const side=Math.sign(site.z);
      const rail=field.viewHeight/2+side*Math.min(field.viewHeight*.31,scale*34);
      const left=Math.max(65,Math.min(field.viewWidth-65,p.x));
      at(b,left,rail);
      b.classList.toggle('above',side<0);
      b.style.setProperty('--point',p.x-left+'px');
      b.style.setProperty('--stem',Math.max(12,Math.abs(rail-p.y)-scale*5-15)+'px');
    }else at(b,frontier?Math.max(start,Math.min(field.viewWidth-inset,p.x)):p.x,atHome?Math.min(y,field.viewHeight-19):y);
    b.style.setProperty('--model',Math.max(28,scale*(frontier?offset+3.2:4.4))+'px');
  }
}
function waveFlash(s){
  const pair=marchPair(s);
  const flash=$('wave-flash');
  if(duelAt(s.muster,s.wave+1)){
    flash.hidden=true;
    return;
  }
  audio.play('wave');
  const standard=i=>{
    const seat=document.createElement('span'),crest=document.createElement('i');
    crest.className='crest '+s.muster.leaders[i].faction;
    seat.append(crest,NAMES[i]);
    return seat;
  };
  const number=document.createElement('b');
  number.textContent='Wave '+s.wave;
  flash.replaceChildren(standard(pair),number,standard(pair+3));
  if(s.muster.frontier&&s.muster.tick<gunsAt(s.muster)&&gunsAt(s.muster)-s.muster.tick<=WAVE)
    flash.textContent='Hold the bridge · Siege guns in '+Math.ceil((gunsAt(s.muster)-s.muster.tick)/10)+'s';
  flash.hidden=false; clearTimeout(flashTimer);flashTimer=setTimeout(()=>flash.hidden=true,2350);
}
const hints={guard:'Sunwall · +70 shield',pack:'Pack hunt · +15% attack speed',harvest:'In Soul Harvest range at launch',
    bloom:'In Wild Bloom range at launch',vow:'In Last Vow range at launch'};
function renderMarkers(slots,summary,only){
  const leader=game.state.muster.leaders[0];
  const placing=recruit||slots[selected]?.id,plan=placing&&selected!==null?slots.slice():slots;
  if(placing&&selected!==null)plan[selected]=null;
  function marker(unit,j){
    const cell=$('board').children[j],mini=$('mini').children[j];
    const point=pointOf(j,unit),guide=gridSlot(point);
    const kit=KITS[unit?.siegeKit];
    const location='Row '+(1+fileOf(guide))+', column '+(1+rankOf(guide))+(rankOf(guide)===0?' rear':rankOf(guide)===RANKS-1?' front':'');
    const label=unit?(kit?.name||UNIT_MAP[unit.id].name)+' · '+rankHint(unit):'Empty';
    const shield=marchShield(leader,j),hasPack=pack(slots,j);
    if(only===undefined){
      if(shield)summary.count++;
      if(hasPack)summary.paired++;
    }
    const hint=placing&&!unit&&fits(plan,point,-1,placing)?placementHint(plan,j,placing,point,leader.tradition):'';
    const aura=game.state.muster.battlePlans&&leader.heroChoice&&unit&&formationAura(leader,j);
    const showAura=aura&&slots[selected]?.id===aura.id;
    const bearer=unit&&heroBearer(leader,unit.id),level=bearer?.heroXp!==undefined?heroLevel(bearer):0;
    const badge=(level?levelBadge(bearer):'')+rankBadge(unit);
    if(level&&only===undefined)summary.heroSlots.push(j);
    const tags=(hint?' hint '+hint:'')+(rankOf(guide)===RANKS-1?' front':'')+(unit?' occupied':'')+(j===selected?' active':'')+(shield?' covered':hasPack?' paired':'')+(showAura?' aura-target':'');
    for(const b of [cell,mini]){
      locateMarker(b,point,unit?.id);
      const css='square'+tags;
      if(b.className!==css)b.className=css;
      const title=label+(level?' · Level '+level+' · '+bearer.heroXp+' total XP':'')+(hint?' · '+hints[hint]:'')+(shield?' · '+shield+' shield':hasPack?' · +15% attack speed':'')+
        (unit?.tactic?' · '+TACTICS[unit.tactic].name:'')+(aura?' · '+aura.name+' at launch':'');
      attr(b,'aria-label',location+' · '+title);
      // Keep placement targets clear while moving a troop or placing recruits.
      if(unit&&!placing)attr(b,'data-hint',title);
      else if(b.hasAttribute('data-hint'))b.removeAttribute('data-hint');
    }
    setHTML(cell,unit?portrait(unit.id)+badge+(shield?glyph('shield'):hasPack?glyph('rank'):'')+(kit?'<em class="kit-tag">'+kit.short+'</em>':'')+(unit.tactic?tacticMark(unit.tactic):''):'');
    setHTML(mini,unit?portrait(unit.id)+badge:'');
  }
  if(only===undefined)slots.forEach(marker);
  else marker(slots[only],only);
}
function formation(s){
  const slots=me(),edit=field.editing;
  const p=slots[selected],def=UNIT_MAP[p?.id||recruit];
  const prep=beforeMarch(s);
  // The same formation appears on the large board and its miniature. A
  // countdown tick, a delivery or a hit in the lane doesn't change either.
  const order=s.muster.log.at(-1);
  const xp=heroesOf(s.muster.leaders[0]).map(h=>h.heroXp).join('/');
  if(!lastBoard||lastBoard.order!==order||lastBoard.selected!==selected||lastBoard.recruit!==recruit){
    lastBoard={order,selected,recruit,xp,count:0,paired:0,heroSlots:[],units:slots.filter(Boolean)};
    renderMarkers(slots,lastBoard);
  }else if(lastBoard.xp!==xp){
    // One nearby death only changes the hero marker, not the whole grid.
    lastBoard.xp=xp;
    for(const j of lastBoard.heroSlots)renderMarkers(slots,lastBoard,j);
    lastBoard.tier=null;
  }
  const {count,paired,units}=lastBoard,total=units.length;
  const army=ARMIES[s.faction];
  const focus=selectedUnit(),panel=$('inspection');
  if(!focus&&inspected!==null)inspected=field.selected=null;
  hide(panel,!focus);
  hide($('service-button'),!focus);
  plans?.(!!s.muster.battlePlans,p);
  hide($('refit-engine'),!s.muster.strongholds||!p||!canRefit(p.id));
  const closeUnit=$('close-unit');
  hide(closeUnit,!focus&&!recruit);
  changeText('close-unit',p||recruit?'Cancel':'← Recruits');
  attr(closeUnit,'title',p||recruit?'Cancel placement (right-click or Esc)':'Clear selection (Esc)');
  field.rangeFocus=focus?{key:focus.key,circles:ranges(focus.id,focus.stats.range,focus.tradition,focus.aura)}:null;
  disable($('repeat'),!!focus);
  disable($('undo'),!edits.canUndo);
  disable($('redo'),!edits.canRedo);
  if(frontier){
    const l=s.muster.leaders[0],restore=!!l.previousLayout;
    attr($('form-up'),'aria-pressed',String(restore));
    attr($('form-up'),'data-hint',restore?'Restore your previous formation.':'Preview '+FORMATIONS[l.faction].name+' · '+FORMATIONS[l.faction].text);
  }
  hide($('grid-toggle'),!edit||field.baseOnly);
  const guide=$('line').querySelector('.codex');
  hide(guide,!!focus);
  hide($('line-help'),!!focus);
  const label=recruit?'View stats':'Units';
  if(guide.textContent!==label)guide.textContent=label;
  let tip;
  if(focus){
    const d=UNIT_MAP[focus.id];
    const side=focus.team==='enemy'?'Enemy':focus.commander?'Ally':'You';
    const owner=focus.commander?side+' · '+NAMES[focus.commander]:side;
    changeText('line-title',PRIZE_NAMES[focus.prize]||KITS[focus.siegeKit]?.name||veteran(d.id,focus.branch)?.name||d.name);
    tip=p?(coarsePointer.matches?'Tap to move or swap':'Move or swap · Right-click to cancel'):
      owner+' · '+name(d.faction)+(focus.live?'':' · Next march');
    if(panel.dataset.house!==d.faction)panel.dataset.house=d.faction;
    if(panel.dataset.team!==focus.team)panel.dataset.team=focus.team;
    if($('line-title').dataset.house!==d.faction)$('line-title').dataset.house=d.faction;
    updateInspection($('inspect-stats'),focus);
  }else{
    if($('line-title').dataset.house)delete $('line-title').dataset.house;
    changeText('line-title',def?def.name:army.name);
    tip=count?count+' protected':paired?paired+' in packs':'';
    const synergy=s.muster.battlePlans&&SYNERGIES[s.faction];
    attr($('line-help'),'data-hint',army.trait+' · '+army.tip+'\n'+(synergy?synergy.name+' · '+synergy.text+'\n':'')+
      (coarsePointer.matches?'Hold a card for its role. Tap to select, then tap open ground.':
        'Hover a card for its role. Select it, then click open ground to recruit.'));
  }
  hide($('scout'),prep||field.viewWidth<550&&(!!recruit||!!focus));
  hide($('follow'),prep||edit);
  attr($('follow'),'aria-pressed',String(!!field.following));
  changeText('follow',field.following?'Following':'Follow');
  if(field.baseOnly&&!frontier)changeText('preview-label','Your base  ·  Select a building');
  $('board').classList.toggle('placing',!!recruit||!!p);
  const hoverHint=placement.hint||miniature.hint;
  const bonus=hints[hoverHint]||(hoverHint==='blocked'?'Footprints overlap':'');
  const trim=$('formation-trim');
  const cue=hoverHint==='blocked'?'Overlap':hoverHint==='swap'?'Swap':bonus?bonus.split(' ·')[0].split(' range')[0]:'';
  if(trim.dataset.cue!==hoverHint)trim.dataset.cue=hoverHint;
  const prefix=frontier&&trim.classList.contains('slim')?'':'Formation  ';
  const size=prefix+total+(frontier?(total===1?' troop':' troops'):'/'+CAPACITY);
  changeText('formation-caption',cue||(recruit?def.name+'  ·  '+costLabel(recruit):p?KITS[p.siegeKit]?.name||def.name:size));
  if(!focus){
    if(bonus)tip=bonus;
    else if(recruit)tip=(repeat?'Repeat · ':'')+def.job;
    else if(!total&&prep)tip=field.baseOnly?'Choose a recruit':'Select a troop card';
  }
  changeText('line-tip',tip);
  refreshRoster(s.muster.leaders[0],nextTurnWave(s),lastBoard);
  for(const {node,at} of lastBoard.countdowns){
    const seconds=Math.ceil((at-s.muster.tick)/10);
    const text=seconds+'s';
    if(node.textContent!==text)node.textContent=text;
  }
  hide($('actions'),!p);
  hide($('mini'),!!p);
  refreshRanks(slots,lastBoard,spendableGold(s.muster.leaders[0]));
  if(p){
    hide($('dismiss'),!!heroBearer(s.muster.leaders[0],p.id));
    if(!$('dismiss').hidden){
      const wood=lumberRefund(s,p);
      changeText('dismiss','Dismiss · +'+refund(s,p)+'g'+(wood?' '+wood+'L':'')+(MERCS[p.id]?' '+crystalRefund(p,fullRefund(s,p))+'c':''));
    }
  }
  disable($('march'),s.status==='preparation'&&!total);
  changeText('march',opening(s)?(edit&&!field.baseOnly?'My base':'Set formation'):
    prep?'Begin battle':edit?'Watch battle':'Edit formation');
  details();
}
function refreshRoster(leader,wave,board){
  // Orders (including training), new matches and changing the selected card
  // replace the board. Grave Tithe can increase yields between orders.
  const budget=spendableGold(leader),yieldGold=frontier&&loadSize(leader,'gold');
  const led=heroesOf(leader),summons=Math.max(0,...led.map(h=>summonWait(h,game.state.muster.tick))),gems=leader.goldMines===undefined?'':crystalText(leader,game.state.muster.tick,game.state.muster.practice);
  const tier=game.state.muster.evolution?Math.max(-1,...led.map(h=>readyTier(game.state.wave,h.build,h))):-1;
  if(board.budget===budget&&board.lumber===leader.lumber&&board.wave===wave&&board.yieldGold===yieldGold&&board.tier===tier&&board.crystals===gems&&board.summons===Math.ceil(summons/10))return;
  board.summons=Math.ceil(summons/10);
  board.crystals=gems;
  board.tier=tier;
  board.yieldGold=yieldGold;
  board.budget=budget;board.lumber=leader.lumber;board.wave=wave;
  const atLimit=full(leader);
  board.countdowns=[];
  const turnTicks=Math.round(timeToTurn(game.state)*10);
  const camps=$('roster').querySelector('[data-camps]');
  if(camps){
    const n=board.units.filter(p=>MERCS[p.id]).length,badge=camps.querySelector('.copies');
    hide(badge,!n);changeNode(badge,String(n));
    const open=!Object.keys(MERCS).every(id=>hireBlock(game.state,0,id)||MERCS[id].cost>budget);
    camps.classList.toggle('hero-ready',open);
    camps.classList.toggle('poor',!open);
    attr(camps,'aria-label','Mercenaries · '+n+' hired');
    setHTML(camps.querySelector('.stats'),'4 camps');
    setHTML(camps.querySelector('.purchase'),gem+crystalText(leader,game.state.muster.tick,game.state.muster.practice));
  }
  const pending=frontier&&!atLimit&&(leader.peasants.length||isDirect(leader))?forecast(leader,turnTicks,game.state.muster.tick):null;
  const foes=isDirect(leader)?enemyField(game.state):[];
  for(const card of $('roster').children){
    const mark=card.querySelector('.match');
    if(mark){
      const view=foes.length?outlook(card.dataset.unit,foes):null,verdict=view?.verdict;
      const shown=verdict&&verdict!=='even'?verdict:'';
      if((mark.dataset.verdict||'')!==shown){
        mark.dataset.verdict=shown;mark.hidden=!shown;
        mark.textContent=shown==='good'?'▲':shown?'▼':'';
        if(shown)card.setAttribute('aria-description',(shown==='good'?'Strong':'Weak')+' against the army the enemy last marched.');
        else card.removeAttribute('aria-description');
      }
    }
    if(!card.dataset.unit)continue;
    const u=UNIT_MAP[card.dataset.unit],offer=u.hero&&game.state.muster.heroDraft;
    const lock=offer?!heroReady(game.state):unlock(u)>leader.keep;
    const copies=board.units.filter(p=>p.id===u.id).length+Number(leader.heroReserve?.id===u.id),max=(u.hero||u.legendary)&&copies>0;
    const recruited=frontier&&u.hero&&max;
    if(offer&&game.state.muster.direct){
      // One card stands for every hero, hired or not.
      const next=heroCost(leader),block=led.length?heroBlock(leader):'',short=!block&&budget<next;
      card.classList.toggle('locked',!!block&&!led.length);
      card.classList.toggle('poor',!led.length&&short);
      card.classList.toggle('hero-ready',!block&&!short);
      card.classList.toggle('talented',!!led.length);
      card.classList.toggle('talent-ready',tier>=0);
      attr(card,'aria-label','Heroes · '+led.length+' of '+MAX_HEROES+' hired'+(block?'':' · Next costs '+next+' gold'));
      attr(card,'aria-haspopup','dialog');
      setHTML(card.querySelector('.stats'),summons?'Arrives '+Math.ceil(summons/10)+'s':led.length?led.length+' of '+MAX_HEROES:'Pick from 5');
      setHTML(card.querySelector('.purchase'),led.length===MAX_HEROES?'View ›':block?'<i class="lock"></i>'+keepName(led.length+1):'<span class="'+(short?'short':'')+'"><i class="coin"></i>'+next+'</span>');
      continue;
    }
    if(offer&&!recruited){
      card.classList.toggle('locked',lock);
      card.classList.toggle('poor',lock);
      card.classList.toggle('hero-ready',!lock);
      attr(card,'aria-label',lock?'Free hero when wave 5 marches':'Choose your free hero');
      attr(card,'aria-haspopup','dialog');
      setHTML(card.querySelector('.stats'),'Pick 1 of 5');
      setHTML(card.querySelector('.purchase'),lock?'<i class="lock"></i>Wave 5':'Free ✦');
      continue;
    }
    const level=u.hero&&leader.heroXp!==undefined?heroLevel(leader):undefined;
    const stats=recruited&&!leader.heroReserve?inspectUnit(game.state,{commander:0,slot:leader.slots.findIndex(p=>p?.id===u.id)}).stats:profile(u.id,1,wave,false,leader.forge,level,leader);
    setHTML(card.querySelector('.stats'),u.upgrade?'<span class="kinds">'+KIND_LABELS[u.attackType]+' · '+KIND_LABELS[u.armorType]+'</span>':glyph('hp')+fmt(stats.maxHp)+' '+glyph('hit')+fmt(stats.damage));
    setHTML(card.querySelector('.skill-pips'),'<i></i>'.repeat(leader.skills[u.id]||0));
    card.classList.toggle('locked',lock||!!max&&!frontier);
    card.classList.toggle('talented',!!recruited);
    card.classList.toggle('talent-ready',!!recruited&&tier>=0);
    if(frontier&&u.hero){
      card.dataset.recruitLabel??=card.getAttribute('aria-label');
      attr(card,'aria-label',recruited?u.name+' · '+(level?'Level '+level:FORMS[nextHeroStage(leader)])+' · Hero talents':card.dataset.recruitLabel);
    }
    card.classList.toggle('poor',!recruited&&(atLimit||budget<UNIT_MAP[u.id].cost||frontier&&leader.lumber<lumberPrice(u.id,game.state.muster)||lock||!!max));
    attr(card,'aria-pressed',String(recruit===u.id));
    const badge=card.querySelector('.copies');
    hide(badge,!copies);
    if(badge.textContent!==String(copies))badge.textContent=copies;
    if(frontier){
      const node=card.querySelector('.recruit-eta');
      const due=pending&&!lock&&!max?recruitTicks(leader,u.id,turnTicks,pending,game.state.muster):0;
      const soon=due>0&&Number.isFinite(due);
      hide(node,!soon);
      if(soon)board.countdowns.push({node,at:game.state.muster.tick+due});
    }
    setHTML(card.querySelector('.purchase'),recruited?(level?'Lv '+level+(tier>=0?' ✦':' ›'):(game.state.muster.evolution?tier<0:leader.heroTalents)?'Hero '+['','I','II','III'][nextHeroStage(leader)]+' ›':'Talents ✦'):max?'Recruited':lock?'<i class="lock"></i>'+keepName(unlock(u)):
      frontier?purchase(u.id,leader,UNIT_MAP[u.id].cost,game.state.muster):'<i class="coin"></i>'+UNIT_MAP[u.id].cost);
  }
}
function updateHud(){
  library?.refresh();
  const s=game.state,m=s.muster,prep=s.status==='preparation',leaders=m.leaders;
  if($('roster').dataset.hero!==(leaders[0].heroChoice||''))roster(s);
  draft?.refresh();
  heroes?.refresh();
  camp?.refresh();
  if(m.direct){
    const waiting=crystalWait(m.tick)>0&&!m.practice,text=crystalText(leaders[0],m.tick,m.practice),node=$('crystals');
    setHTML(node.querySelector('b'),text);
    setHTML(node.querySelector('small'),waiting?'until crystals':'+100 / min');
    attr(node,'aria-label',waiting?'First crystals in '+text:text+' crystals · Hire mercenaries');
    node.classList.toggle('waiting',waiting);
  }
  trainer?.refresh(s);
  const counts=leaders.map(()=>0);
  for(const u of s.units)counts[u.commander]++;
  if(game.online)announceDeputies(m);
  if(s.wave!==shownWave){
    if(frontier&&!game.online&&m.teamSize>1&&s.wave>1){
      const i=marchPair(s);
      const ally=leaders[i];
      if(i&&ally.lastMarch?.troops?.length&&(s.wave<=m.teamSize||ally.request||s.wave%(4*m.teamSize)<=m.teamSize&&s.wave%(4*m.teamSize)>0)){
        notify(NAMES[i]+' · '+commandStyle(s,i).name+' — '+strategy(s,i).detail);
      }
    }
    if(frontier&&shownWave===0){
      edits.reset();
      if(field.editing)notify(leaders[0].sent?'Your first wave is marching':'No troops sent. Your next turn is in '+clock(Math.ceil(timeToTurn(s)))+'.');
    }
    if(m.evolution&&leaders[0].heroChoice&&leaders[0].heroXp===undefined){
      const unlock=TIERS.find(t=>t.wave===s.wave&&t.wave!==30);
      if(unlock||s.wave===29)notify(s.wave===29?'Pick your legendary talent for wave 30':unlock.name+' unlocked · Tap your hero card');
    }
    shownWave=s.wave;waveFlash(s);
    audio.warmSignatures(s.units);
  }
  if(m.direct&&shownKeep&&leaders[0].keep>shownKeep){
    audio.play('upgrade');
    const keepII=m.goldV2?'Keep II is ready · Battle tradition active':'Keep II is ready · New troops, upgrades and a tradition';
    notify(leaders[0].keep===2?keepII:'Keep III is ready · Your strongest troops and the last upgrades');
  }
  shownKeep=leaders[0].keep;
  const payment=frontier?leaders[0].delivery?.tick:Math.floor(m.tick/100);
  if(payment!==paid){paid=payment;audio.play('pay');}
  const first=opening(s),eta=Math.ceil(timeToWave(s));
  duel?.warn(m.heroDraft&&!m.practice&&!m.direct&&!finished&&!m.interlude&&s.status==='playing'?s:null,eta);
  // The seal counts launched waves. While preparing, it previews wave one.
  changeText('wave-number',s.wave||1);
  changeText('clock-label',finished?'Final':prep?'Formation':s.paused?'Paused':pregame?.active?'Battle in':first?'First wave':
    duelAt(m,s.wave+1)?'Duel in':'Next in');
  changeText('clock',prep?'Ready':finished?clock(s.time):clock(pregame?.active?pregame.seconds:eta));
  changeText('elapsed',clock(s.time));
  dayClock?.(s.time);
  changeText('speed',s.speed+'×');
  document.body.classList.toggle('shop-locked',!!pregame?.active);
  const urgent=!prep&&!s.paused&&!finished&&eta<=10&&!pregame?.active;
  $('score-toggle').classList.toggle('urgent',urgent);
  $('keep-wave').classList.toggle('urgent',urgent);
  $('arena').classList.toggle('opening',first);
  hide($('break'),!s.paused||field.editing);
  disable($('pause'),!!game.online||prep||first||finished);
  setHTML($('pause'),icon(s.paused?'play':'pause'));
  attr($('pause'),'data-hint',first?'Pause unlocks after the first wave':s.paused?'Resume (Space)':'Pause (Space)');
  attr($('pause'),'aria-label',s.paused?'Resume':'Pause');
  $('arena').classList.toggle('at-war',!prep&&!first);
  const {owner,pressure,contested}=bridgeState(s);
  if(frontier)workforce.refresh(s,field.baseOnly);
  else{
    changeText('gold',s.gold);
    changeText('pay','+'+earnings(s,0,owner)+' in '+Math.ceil(timeToPay(s))+'s');
  }
  base.refresh();
  if(frontier){
    openForge.refresh();
    refreshScout();
    const next=pregame?.active?'Battle in '+clock(pregame.seconds):s.paused?'Paused':(first?'First wave':'Wave '+(s.wave+1))+' in '+clock(eta);
    changeText('keep-wave',next);
    changeText('forge-wave',s.paused||first?next:'Wave '+nextTurnWave(s)+' in '+clock(Math.ceil(timeToTurn(s))));
  }
  const {forge,keep}=leaders[0],budget=spendableGold(leaders[0]);
  const {skills}=leaders[0],lesson=id=>UNIT_MAP[id].upgrade;
  const affordable=m.direct?leaders[0].slots.some(p=>p&&!skills[p.id]&&lesson(p.id)?.tier<=keep&&budget>=lesson(p.id).cost):
    keep>=3&&leaders[0].slots.some(p=>p&&budget>=(costOf(p.id,skills[p.id]||0)??Infinity));
  $('forge').classList.toggle('ready',affordable||(m.direct||keep>=2)&&TECH.some(t=>!forgeBlock(leaders[0],t.id)&&budget>=COSTS[forge[t.id]]));
  const focus=me()[selected];
  changeText('forge-count',m.direct?focus&&lesson(focus.id)&&skills[focus.id]?'Upgraded':'Upgrades':keep===1?'Upgrades':keep===2?'Armory':focus?'Skills '+(leaders[0].skills[focus.id]||0)+'/3':'Upgrades');
  const pair=nextPair(s);
  const remaining=timeToTurn(s);
  $('orders').classList.toggle('imminent',!prep&&remaining<=10);
  const ready=me().filter(Boolean).length;
  if(frontier){
    // The top clock belongs to the whole battle. This one belongs to you.
    const troops=ready+(ready===1?' troop':' troops');
    changeText('wave',first?'Your army':'Your march');
    changeText('eta',first?troops:clock(Math.ceil(remaining)));
    changeText('turn',first?'':troops+' · '+(pair?NAMES[pair]+' next':'You’re next'));
    const cycle=first?firstWave(m):WAVE/10*teamSize(s);
    $('wave-progress').style.width=(100*(1-remaining/cycle))+'%';
  }else{
    changeText('wave',prep?'Formation':'Next · '+NAMES[pair]);
    changeText('turn',prep?'You march first':'You march in '+clock(Math.ceil(remaining)));
    changeText('eta',prep?ready+' / '+CAPACITY:eta+'s');
    $('wave-progress').style.width=(prep?ready/CAPACITY*100:m.tick%WAVE/WAVE*100)+'%';
  }
  if(!frontier)for(const [j,site] of MINES.entries()){
    const mine=$('mines').children[j],label=$('sites').children[j],lv=leaders[0].mines[j];
    const cost=minePrice(s,0,j);
    const detail=(lv?'+'+(site.bonus*lv)+'g':'+'+site.bonus+'g')+' / 10s';
    const action=prep&&lv?'Refund '+site.cost+'g':lv===2?'Max':(lv?'Upgrade ':'Build ')+cost+'g';
    const desc=site.name+' · '+action+' · '+detail;
    setHTML(mine,glyph('mine')+'<span><b>'+site.name+(lv?' '+lv:'')+'</b><small>'+detail+'</small></span><em>'+action+'</em>');
    setHTML(label,glyph('mine')+'<span>'+site.name+'<small>'+(lv&&prep?'Refund':lv===2?detail:lv?'↑ '+cost+'g':cost+'g')+'</small></span>');
    for(const node of [mine,label]){
      node.title=desc;
      node.setAttribute('aria-label',desc);node.classList.toggle('worked',!!lv);
      node.disabled=lv===2;
    }
  }
  changeText('bridge-side',contested?'Contested':owner>0?'Allied':owner<0?'Enemy':pressure?'Capturing':'Neutral');
  const attacks=defenses(s.structures,s.time);
  for(const [k,team] of SIDES.entries()){
    const panel=$(team);
    const castle=s.structures.find(b=>b.kind==='castle'&&b.team===team);
    const towers=s.structures.filter(b=>b.kind==='tower'&&b.team===team);
    const gates=s.structures.filter(b=>b.kind==='gate'&&b.team===team);
    const gateCount=gates.filter(g=>g.hp>0).length;
    const bank=k?'east':'west',liveCount=counts.slice(k*3,k*3+3).reduce((n,a)=>n+a,0);
    changeText(bank+'-count',liveCount+' '+(liveCount===1?'troop':'troops'));
    changeText(bank+'-towers',towers.filter(t=>t.hp>0).length+'/'+towers.length+(towers.length===1?' tower':' towers'));
    const hp=panel.querySelector('.hp'),health=fmt(castle.hp);
    if(hp.textContent!==health)hp.textContent=health;
    const target=attacks[team];
    const label=(k?'East':'West')+' castle';
    const action=target?defenseLabel(target)+' · Jump to the fight':
      (gates.length?gateCount+'/2 gates · ':'')+'Jump to '+label.toLowerCase();
    panel.classList.toggle('attacked',!!target);
    panel.classList.toggle('besieged',target?.kind==='castle');
    attr(panel,'data-target',String(target?.x??(k?1:-1)*castleFocus(s)));
    attr(panel,'data-hint',action);
    attr(panel,'aria-label',label+', '+health+' HP. '+action);
    panel.querySelector('.track i').style.width=(100*castle.hp/castle.maxHp)+'%';
    const line=gates.length?[gates[0],...towers.slice(0,2),gates[1],...towers.slice(2)]:towers;
    setHTML(panel.querySelector('small'),line.map(t=>{
      const gate=t.kind==='gate',name=t.z===0&&!gate?'Tower':(t.id.includes('inner')?'Inner':'Outer')+(gate?' gate':' tower');
      const status=target===t?'hit':t.hp<=0?'fallen':'';
      return '<i class="'+(gate?'gate ':'')+status+'" title="'+name+' · '+fmt(t.hp)+' HP" style="--hp:'+100*t.hp/t.maxHp+'%"></i>';
    }).join('')+
      [0,1,2].slice(0,teamSize(s)).map(n=>{
        const i=k*3+n;
        const count=prep||first?(k?'':leaders[i].slots.filter(Boolean).length):counts[i];
        const known=!k||leaders[i].sent>0;
        const title=known?name(leaders[i].faction):'Unrevealed';
        return '<span title="'+NAMES[i]+' · '+title+'" class="'+(n===pair?'next':'')+'" style="--banner:'+COLORS[i]+'"><em>'+NAMES[i]+'</em> '+count+'</span>';
      }).join(''));
  }
  for(const [i,camp] of Array.from($('camps').children).entries()){
    if(i>=teamSize(s))continue;
    camp.style.setProperty('--banner',COLORS[i]);
    camp.classList.toggle('next',i===pair);
    setHTML(camp,'<i class="crest '+factionOf(s,i)+'"></i>'+NAMES[i]+' <small>'+(prep?leaders[i].slots.filter(Boolean).length+' / '+CAPACITY:clock(Math.ceil(timeToTurn(s,i))))+'</small>');
  }
  hide($('crossing').querySelector('.track'),prep);
  const bonus=m.direct?CROSSING_INCOME:4;
  const crossing=contested&&m.fieldV2?(owner?(owner>0?'Allies':'Enemy')+' +'+bonus+'g · Contested':'Bridge contested'):contested&&!m.direct?'Bridge contested':owner>0?'Allies +'+bonus+' gold':owner<0?'Enemy +'+bonus+' gold':
    pressure>0?'Allies capturing':pressure<0?'Enemy capturing':'Bridge neutral';
  const guns=frontier&&m.tick>=gunsAt(m);
  const battery=contested?'Guns contested':!owner?'Capture the guns':(owner>0?'Allied':'Enemy')+' guns · '+Math.ceil(timeToPay(s))+'s';
  changeText('owner',first||prep?teamSize(s)+' vs '+teamSize(s)+'  ·  King’s Crossing':guns?battery:crossing);
  const influence=$('influence').style;
  influence.background=contested&&!m.direct?'#e1bc75':s.control>0?'#6acbfa':'#f48265';
  influence.left=(50+Math.min(s.control,0)*50)+'%';
  influence.width=Math.abs(s.control)*50+'%';
  formation(s);layout();radar(s,field,owner);
  objectiveUI?.(s);
  rewardUI?.(s);
  if(scores.open)refreshScores();
}
let collapseUntil=0;
function conclude() {
  draft?.reset();
  pregame?.reset();
  duel?.close();
  finished=true;save();
  const s=game.state, victory=s.status==='victory';
  $('outcome').textContent=victory?'Victory':'Defeat';
  $('reason').textContent=(victory?'You broke the enemy castle':'Your castle fell')+' at '+clock(s.time)+'. Custom battle · Unranked';
  const campaignBattle=!game.online&&s.muster.campaign!==undefined;
  if(s.muster.practice)$('reason').textContent='Practice · '+s.muster.practice+' · No rewards';
  else{
    if(campaignBattle)nextRung=climb.complete(s);
    mastery?.complete(game,campaignBattle?climb.reward:game.solo?
      {firstClear:game.result.first,allFactions:game.result.sweep,emperorFeat:trialMet(s,game.tier)}:undefined);
  }
  cinema?.finish(game);
  if(game.online){
    const {reason,delta,rating,winner}=game.result;
    if(winner===null)$('outcome').textContent='Battle ended';
    $('reason').textContent=reason+' '+(game.friendly?'Friendly battle · Unranked':winner===null?'Unrated.':
      rating+(game.solo?' vs AI rating':' Elo')+' ('+(delta>0?'+':'')+delta+')');
    // A win that opens the next ranked AI tier gets its own banner.
    const {first,sweep,me}=game.result;
    if(first){
      const mark=document.createElement('strong');
      mark.className='unlock';
      mark.textContent=NAMES[3]+' beaten · '+(sweep?'All six ':rivalCount(me.ai.beaten[game.tier])+' of 6 ')+AI_TIERS[game.tier].name+' rivals';
      $('reason').append(mark);
    }
    if(game.result.unlocked){
      const tier=AI_TIERS.findIndex(t=>t.name===game.result.unlocked);
      if(game.solo&&tier>=0)chooseTier(tier);
      const unlock=document.createElement('strong');
      unlock.className='unlock';
      unlock.textContent=game.result.unlocked+' AI unlocked';
      $('reason').append(unlock);
    }
  }
  $('result').dataset.victory=String(victory);
  $('numbers').innerHTML=[['Waves',s.wave],['Team kills',s.stats.kills],['Team losses',s.stats.losses]].map(([k,n])=>'<span><b>'+fmt(n)+'</b>'+k+'</span>').join('');
  $('debrief').innerHTML=SIDES.map((team,k)=>{
    const group=s.muster.leaders.slice(k*3,k*3+teamSize(s));
    const built=s.structures.filter(b=>b.team===team&&b.kind==='tower'),towers=built.filter(b=>b.hp>0).length;
    const gates=s.structures.filter(b=>b.team===team&&b.kind==='gate'&&b.hp>0).length;
    return '<section><h3>'+(k?'East':'West')+' · '+towers+'/'+built.length+(built.length===1?' tower':' towers')+(s.muster.gates?' · '+gates+'/2 gates':'')+'</h3>'+group.map((l,n)=>{
      const i=k*3+n;
      return '<div><i class="crest '+l.faction+'"></i><span style="color:'+COLORS[i]+'">'+NAMES[i]+
        '<small>'+name(l.faction)+' · '+keepName(l.keep)+'</small></span><b>'+fmt(l.sent)+'</b></div>';
    }).join('')+'</section>';
  }).join('')+'<p>Troops sent by each commander, excluding summons.</p>';
  for(const dialog of all('dialog[open]'))dialog.close();
  $('laurels').innerHTML=matchHonors(s);
  if(s.muster.duels?.length){
    const record=s.muster.duels,won=record.filter(d=>d.winner==='player').length,lost=record.filter(d=>d.winner==='enemy').length;
    const line=document.createElement('p');
    line.textContent='Bridge duels · '+won+' won · '+lost+' lost · '+(record.length-won-lost)+' drawn';
    $('laurels').append(line);
  }
  $('show-report').onclick=()=>openScores(true);
  if(s.status!=='playing')audio.play(s.status);
  const ruin=s.structures.find(b=>b.kind==='castle'&&b.hp<=0);
  if(!ruin||field.reducedMotion||field.contextLost){
    show($('result'));
    return;
  }
  // The result and the save are final. Let the castle fall in view even if
  // the commander was looking at the keep, then bring up the report.
  clearDrag();
  selected=recruit=inspected=hover=field.selected=null;
  $('arena').inert=true;
  audio.setActivity({ended:true,paused:false});
  field.view(false,true,false,ruin.x-Math.sign(ruin.x)*4);
  field.cameraTarget={x:ruin.x-Math.sign(ruin.x)*2,z:-2,width:Math.max(21,field.viewWidth/field.viewHeight*18)};
  updateHud();
  collapseUntil=performance.now()+1350;
}
let nextFrame=0;
const dialogs=document.getElementsByTagName('dialog'); // stays current, without a search every frame
function frame(now) {
  requestAnimationFrame(frame);
  if(cinema?.active)return;
  if(collapseUntil){
    // Draw presentation frames only. No orders or simulation ticks here.
    const dt=Math.max(0,Math.min(.1,(now-previous)/1000));
    previous=now;
    field.draw(game.state,dt/game.state.speed,[]);
    layout();
    if(now>=collapseUntil){
      collapseUntil=0;
      $('arena').inert=false;
      show($('result'));
    }
    return;
  }
  if(document.hidden||menuOpen()||activeDialog||finished||!game)return;
  const s=game.state;
  // Interpolated movement and camera input follow the display refresh rate.
  // Only throttle when the player is looking at a dialog over the match.
  let covered=false;
  for(const dialog of dialogs)if(dialog.open){covered=true;break;}
  if(covered&&now+.8<nextFrame)return;
  nextFrame=covered?now+1000/30:0;
  const elapsed=previous?Math.max(0,(now-previous)/1000):0,dt=Math.min(.25,elapsed);
  previous=previous?Math.max(previous,now):performance.now();
  // Keep paused navigation fluid, but leave the GPU idle between HUD ticks
  // when the camera is at rest. Commands still update the HUD immediately.
  if(s.paused&&!field.cameraTarget&&!field.drag&&!field.touchPointers.size&&now-lastHud<100)return;
  if(!s.paused&&!covered&&!field.contextLost&&budget.observe(elapsed*1000))field.applyBudget();
  const phase=s.muster.interlude;
  audio.setActivity({paused:s.paused||!!phase,hidden:false,ended:false});
  audio.weather(s.time,s.paused||!!phase);
  if(!pregame?.update(elapsed*1000))game.update(phase?elapsed:(opening(s)?elapsed:dt)*s.speed);
  if(duel&&s.muster.interlude?.kind==='duel'&&s.status==='playing'&&!game.result){
    if(!duel.active){
      clearDrag();clearHints();draft.reset();trainer.close();audio.setActivity({paused:true});
      if(!game.online)save();
    }
    duel.draw(s,dt);
    if(!game.online&&now-lastSave>3000){save();lastSave=now;}
    return;
  }
  if(duel?.active){
    duel.close();field.resize();budget.reset();lastHud=0;
    if(!game.online)save();
  }
  if(phase!==s.muster.interlude)lastHud=0;
  if (s.wave!==shownWave||now-lastHud>=100) { updateHud();lastHud=now; }
  if(s.muster.interlude?.kind==='pick'&&s.status==='playing'&&!game.result){
    if(!game.online&&now-lastSave>3000){save();lastSave=now;}
    return;
  }
  const cues=field.draw(s,dt,game.drainAudioEvents());layout();
  if(audio.enabled) {
    const audible=cues.map(c=>locate(c,field)).sort((a,b)=>b.level-a.level);
    for(const cue of audible)audio.play(cue.kind,cue);
    if(s.status==='playing'){
      audio.conduct(cues);
      audio.march(field);
    }
  }
  if (game.online?game.result:s.status==='victory'||s.status==='defeat') {updateHud();conclude();}
  else if (!game.online && now-lastSave>5000 && s.status==='playing' && !s.paused) {save();lastSave=now;}
}
document.addEventListener('visibilitychange',()=>{
  if(cinema?.active)return;
  if (document.hidden && game && !game.online && !menuOpen()) {
    if (game.state.status==='playing'&&!opening(game.state)&&!game.state.muster.interlude&&!game.state.paused) game.togglePause();
    save();updateHud();
  }else if(!document.hidden&&game&&!game.online&&!menuOpen()&&!pregame?.active&&opening(game.state)){
    // A hidden tab cannot postpone the opening. Catch up through the first
    // deployment only, keeping the usual background protection for combat.
    const s=game.state;
    game.update(Math.min(timeToWave(s),(performance.now()-previous)*s.speed/1000));
    updateHud();save();
  }
  budget.reset();nextFrame=0;
  audio.setActivity({hidden:document.hidden});previous=performance.now();
});
window.addEventListener('pagehide',save);
const saved=read(SAVE_KEY);
if (saved) {
  try {
    const match=resume(saved);
    if(!!match.state.muster.frontier!==frontier)throw Error('Wrong game mode.');
    game=match;
  }
  catch { $('tip').textContent='The saved match could not be loaded. Start a new one.'; }
}
menu();
if(FACTION.includes(params.get('faction'))){
  faction=params.get('faction');
  if(['easy','normal','hard'].includes(params.get('difficulty')))difficulty=params.get('difficulty');
  for(const el of allyInputs)el.value=FACTION.includes(params.get(el.id))?params.get(el.id):'';
  preferences();
}
if(frontier&&params.has('size')&&['1','2','3'].includes(params.get('size')))chooseSize(Number(params.get('size')));
const arenaHost=$('online').dataset.host;
if(frontier&&!arenaPage&&arenaHost){
  // The static site sends ranked players to the arena, which serves the
  // lobby and game together so sessions never need third-party cookies.
  const visit=hash=>{
    const url=new URL('/games/castlestrike/skirmish/',arenaHost);
    url.search=new URLSearchParams({faction,size});
    url.hash=hash;
    location.assign(url);
  };
  $('online').hidden=$('ranked-ai').hidden=$('invite').hidden=false;
  $('online').onclick=()=>visit('online');
  $('ranked-ai').onclick=()=>visit('online-ai');
  // Friend invites also run on the arena, so they use the same commander.
  $('invite').onclick=()=>visit('invite');
  if(/^#(invite$|join=|party=)/.test(location.hash))visit(location.hash.slice(1));
}else if(arenaLobby){
  party=initParty({...multiplayer,...arenaLobby});
}else if(frontier&&location.protocol!=='file:'&&window.isSecureContext){
  // A copy of the site without an arena connects the two browsers directly.
  initFriends(multiplayer);
}
if(frontier){
  hall=initHall(arenaPage?'':arenaHost||null,arenaLobby?.identity);
  modes=initModes(mode=>hall?.select(mode,size));
  initLadder();
  climb=createClimb({show,choose:challenge,faction:()=>faction});
  describeOnline();
}else{
  // The legacy ruleset is offline practice only.
  $('opponents').hidden=$('online-mode').hidden=true;
  $('ai-mode').hidden=false;
}
requestAnimationFrame(frame);
window.castleStrike={get game(){return game;},get battlefield(){return field;},get state(){return game?.state;},get audio(){return audio;}};
