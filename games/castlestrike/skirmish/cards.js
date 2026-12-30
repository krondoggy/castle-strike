import { heroBearer } from './hero-roster.js';
import { namedCounter } from './matchups.js';
import { veteran, benefits } from './veterans.js';
import { keepName } from './lineup.js';
import { lumberPrice } from './frontier.js';
import { HERO_COST, HERO_COSTS } from './direct.js';
import { SPECIALS } from './specials.js';
import { MERCS, CAMPS } from '../src/mercenaries.js';
import { createDisplay } from './display.js';
import { ATTACK_NAMES, ARMOR_NAMES, bane, upgradeText } from '../src/direct-units.js';
import { ARMIES, FACTION, TROOPS, ROSTERS, SHOWN as CARDS, noCommander, unlock, profile } from './armies.js';
import { legendPortrait } from './regalia.js';
import { championPortrait } from './champion-art.js';
import { typeIcon } from '../src/unit-types.js';
import { attributes, life, moves, moveBar, heroBar, laneIcons, tip, hint } from './unit-info.js';
import { statIcon } from './unit-glyphs.js';
import { heroLevel } from './lane-training.js';

// The guide lists the hired camps beside the six factions.
const guides={...Object.fromEntries(FACTION.map(f=>[f,ARMIES[f]])),free:{name:'Mercenaries',style:'Hired for gold and crystals',trait:'Four camps for hire',
  effect:'Any commander can hire them for gold and crystals, up to a limit per kind. They march with every wave.',counter:'They take no ranks, traditions or unit upgrades.'}};

const round=n=>Number(n.toFixed(2));

const art = Object.fromEntries(FACTION.flatMap((f,j)=>TROOPS[f].map(({id},i)=>{
  const tile=i===9?j:i, sheet=i===9?'extras':f;
  return [id,'<i aria-hidden="true" class="art '+sheet+'" style="background-position:'+tile%3*50+'% '+Math.floor(tile/3)*50+'%"></i>'];
})));
Object.values(MERCS).forEach(({id},i)=>{
  art[id]='<i aria-hidden="true" class="art mercs" style="background-position:'+i%4*100/3+'% '+Math.floor(i/4)*50+'%"></i>';
});
export const portrait = id=>CARDS[id]?.legendary?legendPortrait(id):art[id]||championPortrait(id);
const motifs={
  grove:'M3 35Q1 1 34 3Q12 8 8 22L7 31Z M12 21Q10 10 25 10Q22 20 12 21Z',
  storm:'M2 35V3H30L9 8Z M10 26L16 11L26 10L19 17H26L12 33L16 23Z',
  oath:'M3 34V3H32L12 8L8 13Z M10 23L17 10L24 15L18 25Z M12 28L17 31L11 36Z',
  free:'M3 30V3H30L20 7L16 13L8 12L7 22Z M10 21L21 10L18 20Z',
  alliance:'M3 28V3H28L20 8H10L8 20Z M11 11L19 12L12 19Z M4 35L6 27L8 35L6 40Z',
  horde:'M2 33V2H31L17 8L21 13L8 10L12 18Z M5 38L16 21L10 36Z',
  undead:'M3 34V3H33Q12 7 10 19L12 22L7 30Z M11 9L15 4L19 9L15 14Z M15 21L22 13L18 25Z',
};
export function frame(f){
  return '<svg class="edge" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+
    ['','translate(100 0) scale(-1 1)','translate(0 100) scale(1 -1)','translate(100 100) scale(-1 -1)']
      .map(t=>'<path transform="'+t+' scale(.68)" d="'+motifs[f]+'"/>').join('')+'</svg>';
}
export function factionButton(f){
  const army=ARMIES[f];
  return '<button data-faction="'+f+'" data-house="'+f+'" title="'+army.name+' · '+army.style+'" aria-label="'+army.name+', '+army.style+'">'+
    '<i class="crest '+f+'" aria-hidden="true"></i><span>'+army.name+'</span></button>';
}

export function card(d,i,frontier=false,muster){
  const wood=lumberPrice(d.id,muster);
  return '<button class="troop '+(d.legendary?'legendary':d.hero?'champion':d.role)+'" data-unit="'+d.id+'" '+
    'aria-label="Recruit '+d.name+' for '+d.cost+' gold'+(wood?' and '+wood+' lumber':'')+'. '+d.job+'. '+d.ability+'. '+d.text+' Special: '+SPECIALS[d.id].name+'.'+(d.upgrade?' '+kinds(d)+'. Upgrade: '+d.upgrade.name+'. '+upgradeText(d.upgrade):'')+'">'+
    '<div class="portrait">'+portrait(d.id)+frame(d.faction)+'<kbd>'+(d.legendary?'L':(i+1)%10)+'</kbd><i class="match" hidden aria-hidden="true"></i><i class="copies" hidden aria-hidden="true"></i><i class="skill-pips" aria-hidden="true"></i>'+
    (frontier?'<small class="recruit-eta" hidden></small>':'')+typeIcon(d.role)+'</div>'+
    '<b>'+(d.legendary?d.name.split(' ').at(-1):d.name)+'</b><div class="stats"></div><div class="purchase"></div></button>';
}
export const kinds=d=>ATTACK_NAMES[d.attackType]+' attack · '+ARMOR_NAMES[d.armorType]+(d.armorType==='unarmored'?'':' armor');
// Name the attack type to bring as well as a troop that has it.
const counterTo=d=>CARDS[namedCounter(d)||d.counter];
const weakTo=(d,counter)=>'Weak to '+(d.direct&&d.upgrade?'<b>'+ATTACK_NAMES[bane(d.armorType)].toLowerCase()+'</b> attacks'+
  (counter.attackType===bane(d.armorType)?', such as ':' and to '):'');
// How a troop fares against the army the enemy last marched, in names.
export function outlookLine(view){
  if(!view)return '';
  const names=ids=>ids.slice(0,3).map(id=>CARDS[id].name).join(', ')+(ids.length>3?' and '+(ids.length-3)+' more':'');
  return [view.wins.length&&'<b class="good">▲ Beats their '+names(view.wins)+'.</b>',
    view.loses.length&&'<b class="bad">▼ Loses to their '+names(view.loses)+'.</b>'].filter(Boolean).join(' ')||'An even match for their army.';
}
function readout(focus,list){
  const {id,rank,stats:p,live,tier,readiness,nextLesson,xp,record}=focus;
  const d=CARDS[id],counter=counterTo(d);
  const current=list.find(m=>m.key===(nextLesson||0))||list[0];
  const rankLabel=d.hero?'Lv '+p.level+(xp?(xp.needed?' · '+xp.earned+'/'+xp.needed+' XP':' · Max'):''):
    tier===null?'Summoned':d.camp?CAMPS[d.camp].name:d.legendary?'':'Rank '+rank;
  const role=typeIcon(d.role)+d.job+(rankLabel?' · '+rankLabel:'');
  const effects=p.statuses.length?tip('conditions',p.statuses[0]+(p.statuses.length>1?' +'+(p.statuses.length-1):''),
    'Active effects',p.statuses.join('\n')):(d.upgrade?'Weak to '+ATTACK_NAMES[bane(d.armorType)].toLowerCase()+' · ':'Weak to ')+typeIcon(counter.role)+counter.name;
  const status=!current.known?'Unlearned':live&&current.key!=='trait'?readiness:current.meta;
  const totals=record?[record.kills,Math.round(record.damage),Math.round(record.healing)]:[];
  const tally=record?tip('unit-tally',statIcon('kill')+totals[0]+' '+statIcon('damage')+totals[1]+' '+statIcon('heal')+totals[2],
    'Combat record',totals[0]+' kills · '+totals[1]+' damage · '+totals[2]+' healed'):'';
  return {
    standing:'<b>'+role+'</b><span>'+effects+'</span>',health:life(p),percent:100*Math.min(1,p.health/p.maxHp)+'%',
    action:'<b>'+current.name+'</b><span>'+statIcon('cooldown')+status+'</span>',
    tally,stats:[p.damage,p.armor,p.range,p.attackInterval,p.speed].join('/'),
    cooldowns:focus.autoSpells?[...Object.values(focus.autoSpells).map(Math.ceil),focus.ultimateUsed].join('/'):'',
  };
}

export function inspectionCard(focus,list=moves(CARDS[focus.id],focus.tier,focus),view=readout(focus,list)){
  const {id,stats:p}=focus,d=CARDS[id];
  return '<button type="button" class="likeness" aria-haspopup="dialog"'+hint('Open '+d.name+' in the unit guide')+'>'+
    portrait(id)+frame(d.faction)+'<em>'+statIcon('guide')+' Guide</em></button>'+
    '<div class="combat-sheet"><div class="standing">'+view.standing+'</div>'+
      '<button type="button" class="life" aria-haspopup="dialog" data-hint="Health · Open the unit guide" style="--health:'+view.percent+'">'+view.health+'</button>'+
      attributes(d,p,true)+'</div>'+
    '<div class="techniques"><div class="technique-now">'+view.action+'</div>'+
      moveBar(id,list)+(d.hero&&focus.autoSpells?heroBar(id,focus):'<div class="tally-wrap">'+view.tally+'</div>')+'</div>';
}

// The HUD refreshes ten times a second. Keep art, focus and pinned hints
// mounted when a hit changes health or a spell comes off cooldown.
export function updateInspection(box,focus){
  const {key,id,live,tier,rank,branch,siegeKit,spellRanks,build,prize,boon}=focus;
  const stamp=[key,id,live,tier,rank,branch,siegeKit,spellRanks,build,prize,boon,!!focus.autoSpells].join('/');
  const before=box._readout;
  if(box._stamp!==stamp){
    box._stamp=stamp;
    box._moves=moves(CARDS[id],tier,focus);
    box._readout=readout(focus,box._moves);
    box.innerHTML=inspectionCard(focus,box._moves,box._readout);
    return;
  }
  const next=readout(focus,box._moves);
  if(next.health!==before.health){
    const bar=box.querySelector('.life');
    bar.textContent=next.health;
    bar.style.setProperty('--health',next.percent);
  }
  if(next.standing!==before.standing)box.querySelector('.standing').innerHTML=next.standing;
  if(next.action!==before.action)box.querySelector('.technique-now').innerHTML=next.action;
  if(next.tally!==before.tally&&!focus.autoSpells)box.querySelector('.tally-wrap').innerHTML=next.tally;
  if(next.stats!==before.stats)box.querySelector('.attributes').outerHTML=attributes(CARDS[id],focus.stats,true);
  if(next.cooldowns!==before.cooldowns){
    const buttons=box.querySelectorAll('.lane-icons button');
    laneIcons(id,focus).forEach(({title,detail},i)=>{
      const text=title+'\n'+detail;
      if(buttons[i].dataset.hint!==text)buttons[i].dataset.hint=text;
    });
  }
  box._readout=next;
}

const movePanel=(id,list)=>'<div class="skill-copy">'+moveBar(id,list,true)+
  '<div class="move-description"><b class="move-name"></b> <small></small><div class="move-text"></div></div></div>';

export function description(id,wave,{rank=1,paired=false,forge,tier=0,inspection,linkCounter=false,frontier=false,level,abilities,leader=noCommander()}={}){
  const d=CARDS[id],p=inspection?.stats||profile(id,rank,wave,paired,forge,level,leader);
  const path=veteran(id,inspection?.branch),counter=counterTo(d);
  const health=inspection?life(p):p.maxHp+' HP';
  const status=inspection?[inspection.live?'In battle':'Wave '+inspection.wave,
    d.hero?'Lv '+p.level:'Rank '+inspection.rank,...p.statuses].join(' · '):'';
  const weakness=weakTo(d,counter)+'<span>'+typeIcon(counter.role)+counter.name+' ('+counter.job+')</span>';
  const role=typeIcon(d.role)+d.job;
  const list=abilities||moves(d,tier,inspection);
  if(!linkCounter){
    return '<div class="unit-info"><div class="unit-identity"><strong>'+d.name+'</strong><small>'+role+'</small></div>'+
      '<div class="hover-vitals">'+statIcon('hp')+health+' '+statIcon('attack')+round(p.damage)+' '+statIcon('armor')+p.armor+' '+statIcon('range')+p.range+'m '+statIcon('speed')+round(p.attackSpeed??p.attackInterval)+'s</div>'+
      (d.upgrade?'<div class="hover-kinds">'+kinds(d)+'</div>':'')+'<div class="hover-skills">'+moveBar(id,list)+'<b>'+d.ability+'</b></div><div>'+d.text+'</div>'+
      (d.upgrade?'<div class="hover-upgrade"><b>'+d.upgrade.name+'</b> '+list.at(-1).meta.replace('Upgrade · ','')+'<br>'+upgradeText(d.upgrade)+'</div>':'')+
      '<div class="counter">'+weakness+'</div></div>';
  }
  return '<div class="unit-info">'+
    '<div class="unit-identity"><div><strong>'+d.name+'</strong><small>'+role+'</small></div>'+
      (frontier&&d.hero?tip('book-cost','<i class="coin"></i>'+HERO_COST,'Hero','Hire up to three heroes from the hero card for '+HERO_COSTS.join(', ')+' gold. The second needs Keep II, the third Keep III.'):
      tip('book-cost',statIcon('gold')+d.cost+' '+(d.camp?'<i class="gem" aria-hidden="true"></i>'+d.crystals+' ':'')+statIcon('keep')+keepName(unlock(d)),d.cost+' gold'+(d.camp?' and '+d.crystals+' crystals':''),(d.camp?'Up to '+d.limit+' per commander. ':'')+keepName(unlock(d))+' required.'+
        (d.legendary?' One per commander. Survives between waves until defeated.':'')))+'</div>'+
    '<div class="book-combat"><div class="vitals">'+statIcon('hp')+health+
      (inspection?tip('status-info',statIcon('info'),status,path?path.name+' · '+benefits(path).join(' · '):''):'')+'</div>'+
      attributes(d,p)+'<button class="counter" id="counter-link"'+hint('View '+counter.name,ARMIES[counter.faction].name+' · '+counter.job+'\n'+counter.text)+'>'+
      '<i class="counter-art">'+portrait(counter.id)+'</i><div>'+weakness+'</div>'+statIcon('arrow')+'</button></div>'+
    movePanel(id,list)+
    (frontier&&d.hero?'<div class="book-spells">'+heroBar(id,inspection)+
      '<button type="button" data-hero-info="'+id+'" aria-haspopup="dialog"'+hint('Talents & duel skills','Explore both ultimate choices and your duel kit.')+'>'+statIcon('guide')+' Talents & duel skills</button></div>':'')+'</div>';
}

export function initBook(show,listen,frontier=false){
  const $=id=>document.getElementById(id);
  const tabs=$('book-tabs'),units=$('book-units'),entry=$('book-entry');
  const display=createDisplay($('codex'),$('figure'),$('pose-controls'),listen);
  let wave=1, inspectedId, inspectedTeam, training, lessonPreview;
  function choose(id){
    for(const b of units.children)b.setAttribute('aria-pressed',b.dataset.entry===id);
    const d=CARDS[id];
    const counter=counterTo(d);
    display(d,id===inspectedId?inspectedTeam:undefined,id===inspectedId?training?.inspection:null);
    const own=d.faction===training?.faction;
    const chosen=own&&training.unit?.id===id;
    const focus=id===inspectedId?training?.inspection:null;
    const tier=focus?focus.tier:own?training.skills?.[id]||0:id===inspectedId?training?.sighting||0:0;
    const level=d.hero&&frontier?heroLevel(own&&heroBearer(training,id)||{}):undefined;
    const list=moves(d,tier,focus);
    entry.innerHTML=lessonPreview?
      '<div class="unit-info"><div class="unit-identity"><strong>'+d.name+'</strong>'+typeIcon(d.role)+d.job+'</div>'+
      movePanel(id,list)+'</div>':
      description(id,wave,{rank:chosen?training.unit.rank:1,paired:chosen&&training.paired,forge:own?training.forge:null,
        tier,leader:own?training:undefined,inspection:focus,linkCounter:true,frontier,level,abilities:list});
    if(!lessonPreview)$('counter-link').onclick=()=>browse(counter.faction,counter.id);
    const section=entry.querySelector('.skill-copy');
    function describeMove(key){
      const move=list.find(m=>String(m.key)===key);
      for(const b of section.querySelectorAll('[data-move]'))b.setAttribute('aria-pressed',b.dataset.move===key);
      section.querySelector('.move-name').textContent=move.name;
      section.querySelector('small').textContent=move.meta;
      section.querySelector('.move-text').textContent=move.text;
    }
    section.onclick=e=>{
      const b=e.target.closest('[data-move]');
      if(!b)return;
      describeMove(b.dataset.move);
      display.preview(b.dataset.move==='trait'||d.direct&&b.dataset.move==='1'?'trait':+b.dataset.move);
    };
    describeMove(list.length===1?'trait':'0');
  }
  function browse(f,id){
    $('codex').dataset.house=f;
    for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.tab===f);
    const a=guides[f];
    tabs.lastElementChild.hidden=!noCommander().direct;
    $('book-trait').innerHTML=tip('house-trait',statIcon('shield')+a.trait+statIcon('info'),a.trait,a.effect+' '+a.counter);
    units.innerHTML=(f==='free'?Object.values(MERCS):(frontier?ROSTERS:TROOPS)[f]).map(d=>'<button data-entry="'+d.id+'"'+hint(d.name+' · '+d.job,d.ability+' · '+d.text)+'><div>'+
      portrait(d.id)+typeIcon(d.role)+'</div><b data-role="'+d.job+'">'+d.name+'</b></button>').join('');
    choose(id||(f==='free'?'hatchet':TROOPS[f][0].id));
  }
  tabs.innerHTML=Object.keys(guides).map(f=>'<button data-tab="'+f+'" data-house="'+f+'"'+hint(guides[f].name,guides[f].style)+'><i class="crest '+f+'" aria-hidden="true"></i><span>'+guides[f].name+'</span></button>').join('');
  for(const button of $('pose-controls').children){
    const pose=button.dataset.pose,label=button.textContent;
    button.dataset.hint=label+' animation';
    button.setAttribute('aria-label',label);
    button.innerHTML=statIcon(pose==='special'?'magic':pose)+'<b>'+label+'</b>';
  }
  tabs.onclick=e=>{const b=e.target.closest('[data-tab]');if(b)browse(b.dataset.tab);};
  units.onclick=e=>{const b=e.target.closest('[data-entry]');if(b)choose(b.dataset.entry);};
  return (f,id,currentWave=1,team,preview,lesson)=>{
    training=preview;
    lessonPreview=!!lesson;
    $('codex').classList.toggle('lesson-preview',lessonPreview);
    $('codex-title').textContent=lessonPreview?'Skill preview':'Unit guide';
    wave=currentWave;inspectedId=id;inspectedTeam=team;
    browse(f,id);
    show($('codex'));
    $('codex').scrollTop=0;
    if(lesson)entry.querySelector('[data-move="'+lesson+'"]').click();
  };
}
