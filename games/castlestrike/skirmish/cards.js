import { veteran, benefits, cooldownOf } from './veterans.js';
import { keepName } from './lineup.js';
import { lumberPrice } from './frontier.js';
import { SPECIALS, LESSONS, skillText, costOf } from './specials.js';
import { createDisplay } from './display.js';
import { ARMIES, FACTION, TROOPS, ROSTERS, CARDS, unlock, profile } from './armies.js';
import { legendPortrait } from './regalia.js';
import { championPortrait } from './champion-art.js';
import { typeIcon } from '../src/unit-types.js';
import { KITS } from './siege-workshop.js';
import { OBJECTIVES } from './objectives.js';

const art = Object.fromEntries(FACTION.flatMap((f,j)=>TROOPS[f].map(({id},i)=>{
  const tile=i===9?j:i, sheet=i===9?'extras':f;
  return [id,'<i aria-hidden="true" class="art '+sheet+'" style="background-position:'+tile%3*50+'% '+Math.floor(tile/3)*50+'%"></i>'];
})));
export const portrait = id=>CARDS[id]?.legendary?legendPortrait(id):art[id]||championPortrait(id);
const motifs={
  grove:'M3 35Q1 1 34 3Q12 8 8 22L7 31Z M12 21Q10 10 25 10Q22 20 12 21Z',
  storm:'M2 35V3H30L9 8Z M10 26L16 11L26 10L19 17H26L12 33L16 23Z',
  oath:'M3 34V3H32L12 8L8 13Z M10 23L17 10L24 15L18 25Z M12 28L17 31L11 36Z',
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
    'aria-label="Recruit '+d.name+' for '+d.cost+' gold'+(wood?' and '+wood+' lumber':'')+'. '+d.job+'. '+d.ability+'. '+d.text+' Special: '+SPECIALS[d.id].name+'.">'+
    '<div class="portrait">'+portrait(d.id)+frame(d.faction)+'<kbd>'+(d.legendary?'L':(i+1)%10)+'</kbd><i class="copies" hidden aria-hidden="true"></i><i class="skill-pips" aria-hidden="true"></i>'+
    (frontier?'<small class="recruit-eta" hidden></small>':'')+typeIcon(d.role)+'</div>'+
    '<b>'+(d.legendary?d.name.split(' ').at(-1):d.name)+'</b><div class="stats"></div><div class="purchase"></div></button>';
}
const decimal=n=>Number(n.toFixed(2));
const life=p=>Math.ceil(p.health)+' / '+p.maxHp+' HP'+(p.shield?'  +'+Math.ceil(p.shield)+' shield':'');
const skillRank=tier=>tier?tier+' / 3':'Base';
const stat=(label,value,detail)=>'<span><small>'+label+'</small><b>'+value+'</b><small>'+detail+'</small></span>';

export function inspectionCard({id,rank,stats:p,live,tier,readiness,branch,record,nextLesson,siegeKit,prize,xp,spellRanks}){
  const kit=KITS[siegeKit],specialist=kit&&siegeKit!=='trebuchet';
  const path=veteran(id,branch);
  const d=CARDS[id],skill=SPECIALS[id],summon=tier===null;
  const role=typeIcon(d.role)+d.job+(d.hero?' Lv '+p.level:'')+
    (xp?(xp.needed?' · '+xp.earned+'/'+xp.needed+' XP':' · Max'):summon?' · Summoned':d.legendary?'':' · Rank '+rank);
  const counter=CARDS[d.counter];
  const effects=p.statuses.length?p.statuses.join(' · '):'Weak to '+typeIcon(counter.role)+counter.name;
  const subtitle=summon?'Cannot cast':spellRanks?.[3]===0?'Unlearned':skillRank(tier)+' · '+(live?readiness:cooldownOf(skill.seconds,path)+'s cooldown');
  return '<span class="likeness">'+portrait(id)+frame(d.faction)+'<em>Guide ↗</em></span>'+
    '<span class="combat-sheet">'+
      '<span class="standing"><b>'+role+'</b><span>'+effects+'</span></span>'+
      '<span class="life" style="--health:'+100*Math.min(1,p.health/p.maxHp)+'%">'+life(p)+'</span>'+
      '<span class="attributes">'+stat('Attack',decimal(p.damage),p.attackType)+stat('Armor',p.armor,p.armorType)+
        stat('Range',p.range+'m',d.canHitAir?'Air & land':'Ground')+
        stat('Interval',decimal(p.attackInterval)+'s',decimal(p.damage/p.attackInterval)+' DPS')+
      '</span></span>'+
    '<span class="techniques">'+
        '<span><b>'+(prize?OBJECTIVES[prize].name:kit?.name||d.ability)+'</b><small>'+(prize?OBJECTIVES[prize].reward:kit?.text||d.text)+'</small></span>'+
        (specialist?'<span><b>Academy</b> <em>'+skillRank(tier)+'</em><small>'+
          (siegeKit==='crew'?'+15 HP per repair':'+8% attack damage')+' per artillery lesson.</small></span>':
          '<span><b>'+(prize?'Reinforcement':summon?(d.faction==='oath'?'Recalled':'Summoned guard'):nextLesson?LESSONS[id][nextLesson-1].name:skill.name)+'</b> <em>'+subtitle+'</em>'+
          (summon?'':'<small>'+(nextLesson||!tier?skillText(id,nextLesson):LESSONS[id].slice(0,tier).map(m=>m.name).join(' → '))+'</small>')+'</span>')+
      (record?'<span class="quick-tally">'+record.kills+(record.kills===1?' kill · ':' kills · ')+Math.round(record.damage)+' damage · '+Math.round(record.healing)+' healed</span>':'')+
    '</span>';
}

export function description(id,wave,rank=1,paired=false,forge,tier=0,inspection,linkCounter=false){
  const skill=SPECIALS[id];
  const d=CARDS[id], p=inspection?.stats||profile(id,rank,wave,paired,forge);
  const path=veteran(id,inspection?.branch);
  const health=inspection?life(p):p.maxHp+' HP';
  const status=inspection?[inspection.live?'In battle':'Wave '+inspection.wave, 'Rank '+inspection.rank,...p.statuses].join(' · '):'';
  const counter=CARDS[d.counter];
  const weakness='Weak to <span>'+typeIcon(counter.role)+counter.name+' ('+counter.job+')</span>';
  return '<div class="unit-info"><small>'+typeIcon(d.role)+d.job+' · '+ARMIES[d.faction].name+'</small>'+
    '<strong>'+d.name+'</strong><div class="vitals">'+health+' · '+decimal(p.damage)+' ATK · '+p.armor+' armor</div>'+
    (status?'<small>'+status+'</small>':'')+
    (path?'<span class="path-note"><b>'+path.name+'</b> · '+benefits(path).join(' · ')+'</span>':'')+
    '<span><b>'+d.ability+'</b> · '+d.text+'</span>'+
    '<div class="skill-copy" style="--spell:'+skill.color+'"><b>'+skill.name+'</b> · '+(tier==null?'Summons cannot cast':cooldownOf(skill.seconds,path)+'s cooldown<br>'+skillText(id)+
      (tier?'<br>'+LESSONS[id].slice(0,tier).map(m=>m.name).join(' → '):''))+'</div>'+
    '<small>'+d.attackType+' · '+(d.canHitAir?'Air & ground':'Ground only')+' · Range '+p.range+' · '+decimal(p.attackInterval??p.attackSpeed)+'s per hit</small>'+
    (linkCounter?'<button class="counter" id="counter-link">'+weakness+' →</button>':
      '<div class="counter">'+weakness+'</div>')+'</div>';
}

export function initBook(show,listen,frontier=false,match){
  const $=id=>document.getElementById(id);
  const tabs=$('book-tabs'),units=$('book-units'),entry=$('book-entry');
  const display=createDisplay($('codex'),$('figure'),$('pose-controls'),listen);
  let wave=1, inspectedId, inspectedTeam, training, lessonPreview;
  function choose(id){
    for(const b of units.children)b.setAttribute('aria-pressed',b.dataset.entry===id);
    const d=CARDS[id];
    const counter=CARDS[d.counter];
    const wood=lumberPrice(id,match?.());
    display(d,id===inspectedId?inspectedTeam:undefined,id===inspectedId?training?.inspection:null);
    const own=d.faction===training?.faction;
    const chosen=own&&training.unit?.id===id;
    const focus=id===inspectedId?training?.inspection:null;
    const tier=focus?focus.tier:own?training.skills?.[id]||0:id===inspectedId?training?.sighting||0:0;
    entry.innerHTML=lessonPreview?
      '<div class="unit-info"><small>'+typeIcon(d.role)+d.job+' · '+ARMIES[d.faction].name+'</small><strong>'+d.name+'</strong>'+
      '<div class="skill-copy" style="--spell:'+SPECIALS[id].color+'"></div></div>':
      description(id,wave,chosen?training.unit.rank:1,chosen&&training.paired,own?training.forge:null,tier,focus,true)+
      '<div class="book-cost">'+(frontier&&d.hero?'Free choice · Wave 5':'<i class="coin"></i>'+d.cost+' gold'+(wood?' · '+wood+' lumber':'')+' · '+keepName(unlock(d)))+'</div>'+
      (frontier&&d.hero?'<button type="button" data-hero-info="'+id+'" aria-haspopup="dialog">Hero talents &amp; evolution ›</button>':'');
    if(!lessonPreview)$('counter-link').onclick=()=>browse(counter.faction,counter.id);
    if(tier===null)return;
    const skill=SPECIALS[id],section=entry.querySelector('.skill-copy');
    const names=[skill.name,...(LESSONS[id]||[]).map(m=>m.name)];
    const cycle=cooldownOf(skill.seconds,veteran(id,focus?.branch));
    section.innerHTML='<div class="move-bar" role="group" aria-label="Preview attacks in cast order">'+
      names.map((name,i)=>'<button data-move="'+i+'" title="Preview '+name+'" aria-label="Preview '+name+'"'+
        (i<=tier?' class="known"':'')+'>'+['Base','I','II','III'][i]+'</button>').join('')+
      '</div><b class="move-name"></b> <small></small><div class="move-text"></div>';
    function describeMove(i){
      for(const b of section.querySelectorAll('button'))b.setAttribute('aria-pressed',+b.dataset.move===i);
      section.querySelector('.move-name').textContent=names[i];
      section.querySelector('small').textContent=i?(i<=tier?'Learned':'Academy · '+costOf(id,i-1)+'g'):cycle+'s cycle';
      section.querySelector('.move-text').textContent=skillText(id,i)+(i?' Follows '+names[i-1]+'.':'');
    }
    section.onclick=e=>{
      const b=e.target.closest('[data-move]');
      if(!b)return;
      const i=+b.dataset.move;
      describeMove(i);
      display.preview(i);
    };
    describeMove(0);
  }
  function browse(f,id){
    $('codex').dataset.house=f;
    for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.tab===f);
    const a=ARMIES[f];
    $('book-trait').innerHTML='<b>'+a.trait+'</b> · '+a.effect+' '+a.counter;
    units.innerHTML=(frontier?ROSTERS:TROOPS)[f].map(d=>'<button data-entry="'+d.id+'" aria-label="'+d.name+' · '+d.job+'"><div>'+
      portrait(d.id)+typeIcon(d.role)+'</div><b data-role="'+d.job+'">'+d.name+'</b></button>').join('');
    choose(id||TROOPS[f][0].id);
  }
  tabs.innerHTML=FACTION.map(f=>'<button data-tab="'+f+'">'+ARMIES[f].name+'</button>').join('');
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
