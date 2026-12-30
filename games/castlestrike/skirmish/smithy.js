import { heroesOf, heroBearer } from './hero-roster.js';
import { SPECIALS, LESSONS, LESSON_DELAY, MAX_SKILL, costOf, skillText } from './specials.js';
import { heroLevel } from './lane-training.js';
import { COSTS, TECH, forgeLevel, forgeBlock } from './forge.js';
import { upgradeText } from '../src/direct-units.js';
import { SHOWN as CARDS, ARMIES, TROOPS, profile, pack, armyDeck } from './armies.js';
import { portrait } from './cards.js';
import { typeIcon } from '../src/unit-types.js';
import { spendableGold } from './frontier.js';
import { keepName } from './lineup.js';
import { keepUpgrade } from './base.js';
import { price } from './workforce.js';
import { veteran, veteranStats } from './veterans.js';
import { abilityIcon } from './ability-art.js';
import { statIcon } from './unit-glyphs.js';
import { tip, hint } from './unit-info.js';

const $=id=>document.getElementById(id);
const emblems={
  power:'M7 28l19-19 9-2-2 9-19 19 M5 21l14 14 M8 31l-4 5 M17 23l10-10',
  health:'M20 4l14 5v10q0 10-14 17Q6 29 6 19V9Z M20 12v15 M13 19h14',
  haste:'M3 9l10 11L3 31M15 9l10 11-10 11M27 9l10 11-10 11',
};
const lessonKinds={strike:'Strike',volley:'Volley',nova:'Area',ward:'Ward',heal:'Heal',hex:'Hex'};
const signatureLocked=(leader,id)=>CARDS[id].hero&&leader.heroXp!==undefined&&!heroBearer(leader,id)?.spellRanks?.[3];
const numerals=['I','II','III'];
const lessonMarks={
  Learned:'M3 9l4 4 8-9',
  Locked:'M5 8V6a4 4 0 0 1 8 0v2M3.5 8h11v8h-11ZM9 11v2',
  Next:'M3 9h11M9 4l5 5-5 5',
};
const valueOf={
  power:p=>p.damage,
  health:p=>p.maxHp,
  haste:p=>p.attackSpeed.toFixed(2),
};
const units={power:' ATK',health:' HP',haste:'s / hit'};

export function initSmithy({show,order,match,selected,wave,preview}){
  const panel=$('smithy'), shop=$('tech'),content=panel.querySelector('.building-content');
  content.insertAdjacentHTML('afterbegin',
    '<section id="forge-lock" hidden aria-labelledby="forge-requirement">'+
      '<div><strong id="forge-requirement"></strong><small id="forge-shortfall"></small></div>'+
      '<button id="forge-upgrade-keep" aria-describedby="forge-shortfall"></button>'+
    '</section>');
  const gate=$('forge-lock'),upgrade=$('forge-upgrade-keep');
  const school=document.createElement('div');
  school.className='academy-pair';
  panel.querySelector('.skill-heading').append(school);
  const focus=$('forge-focus');
  focus.tabIndex=0;
  focus.classList.add('tip-toggle');
  shop.innerHTML=TECH.map(t=>'<section class="tech '+t.id+'">'+
    '<svg aria-hidden="true" viewBox="0 0 40 40"><path d="'+emblems[t.id]+'"/></svg>'+
    '<div><b>'+t.name+'</b><small></small><div class="levels">'+
    COSTS.map(()=>'<i></i>').join('')+'</div></div><div class="forge-result"></div>'+
    '<button data-tech="'+t.id+'"></button></section>').join('');
  let skills=false,active,shownGold,shownWood,shownWave,shownKeep,shownLevel;
  const direct=()=>!!match().muster.direct;
  const requiredTier=()=>direct()?1:skills?3:2;
  function renderGate(l){
    const tier=requiredTier();
    gate.hidden=l.keep>=tier;
    if(gate.hidden)return;
    const name=skills?'Academy':'Armory';
    const {cost,wood,available,need,building}=keepUpgrade(l);
    $('forge-requirement').textContent=name+' opens at '+keepName(tier);
    const reserve=l.gold-spendableGold(l);
    $('forge-shortfall').textContent=[need?'Need '+need:'',
      reserve?reserve+'g held for first peasant':''].filter(Boolean).join(' · ');
    const next='Upgrade to '+keepName(l.keep+1);
    upgrade.disabled=!available;
    upgrade.dataset.hint=next+' for '+cost+' gold'+(wood?' and '+wood+' lumber':'');
    upgrade.setAttribute('aria-label',upgrade.dataset.hint);
    upgrade.innerHTML=building?'<span>'+keepName(l.keep+1)+' is being built</span>':'<span>'+next+'</span>'+price(cost,wood);
  }
  upgrade.onclick=()=>{
    const l=match().muster.leaders[0];
    if(l.keep>=requiredTier()||!order('keep'))return;
    render();
    content.scrollTop=0;
  };
  function training(leader){
    // Heroes grow through experience there, and engines have no upgrade.
    const roster=direct()?TROOPS[leader.faction].filter(d=>!d.hero):[...armyDeck(leader),...(leader.heroes||[]).map(h=>CARDS[h.heroChoice])];
    const counts=new Map();
    for(const p of [...leader.slots,leader.heroReserve])if(p)counts.set(p.id,(counts.get(p.id)||0)+1);
    const tier=id=>leader.skills[id]||0;
    const grid=$('skill-grid');
    const key=[leader.faction,...heroesOf(leader).map(h=>h.heroChoice)].join('/');
    if(grid.dataset.army!==key){
      grid.dataset.army=key;
      const pips='<small aria-hidden="true">'+(direct()?[1]:numerals).map(()=>'<i></i>').join('')+'</small>';
      grid.innerHTML=roster.map(d=>'<button data-student="'+d.id+'"><div>'+portrait(d.id)+typeIcon(d.role)+'</div><span>'+d.name+pips+'</span></button>').join('');
    }
    for(const b of grid.children){
      const id=b.dataset.student,n=counts.get(id)||0,level=tier(id);
      b.setAttribute('aria-pressed',id===active);
      b.classList.toggle('reserve',!n);
      b.querySelector('div').dataset.learned=direct()?(level?'✓':''):numerals[level-1]||'';
      for(const [k,pip] of b.querySelectorAll('small i').entries())pip.classList.toggle('lit',k<level);
      b.dataset.hint=CARDS[id].name+' · '+CARDS[id].job+' · '+n+' in formation · '+(direct()?CARDS[id].upgrade.name+(level?' learned':' · Keep '+numerals[CARDS[id].upgrade.tier-1]+' · '+CARDS[id].upgrade.cost+' gold'):level+' of '+MAX_SKILL+' learned');
      b.setAttribute('aria-label',b.dataset.hint);
    }
    const d=CARDS[active],skill=SPECIALS[active],level=tier(active),owned=counts.has(active);
    const notice=signatureLocked(leader,active)?'Learn '+skill.name+' from your hero portrait to activate these spells.':'';
    $('skill-detail').style.setProperty('--spell',skill.color);
    $('skill-picture').innerHTML=portrait(active)+typeIcon(d.role);
    $('skill-unit').innerHTML=d.name+' '+statIcon('cooldown')+skill.seconds+'s';
    $('skill-name').textContent=skill.name;
    $('skill-current').textContent=notice||skillText(active,0);
    school.innerHTML=tip('academy-trait',abilityIcon(active)+'Trait',d.ability,d.text)+
      tip('academy-special',abilityIcon(active,0)+'Special',skill.name+' · '+skill.seconds+'s cooldown',
        skillText(active,0)+(notice?'\n'+notice:''));
    if(d.direct){
      const u=d.upgrade,need=leader.keep<u.tier?'Requires '+keepName(u.tier):!owned?'Recruit '+d.name+' first':'';
      const state=level?'Learned':need?'Locked':'Next';
      $('skill-next').innerHTML='<div class="lesson unit-upgrade '+state.toLowerCase()+'">'+
        '<span class="academy-move">'+abilityIcon(active,1)+'</span>'+
        '<span class="lesson-title"><b>'+u.name+'</b><span><svg aria-hidden="true" viewBox="0 0 18 18"><path d="'+lessonMarks[state]+'"/></svg>'+
          (level?'Learned':need||price(u.cost))+'</span></span>'+
        '<span class="lesson-text">'+upgradeText(u)+'</span></div>';
      return;
    }
    // All lessons, even locked ones, can be inspected without buying them.
    $('skill-next').innerHTML=LESSONS[active].map(({style,name,text},i)=>{
      const learned=i<level;
      const need=leader.keep<3?'Requires Keep III':!owned?'Recruit '+d.name+' first':
        i>level?'Learn '+LESSONS[active][i-1].name+' first':'';
      const state=learned?'Learned':need?'Locked':'Next';
      const isPreview=i===Math.min(level,MAX_SKILL-1);
      const cost=costOf(active,i);
      const after=i?LESSONS[active][i-1].name:skill.name;
      const detail=text+'\nCasts '+LESSON_DELAY+'s after '+after+'.'+(need?'\n'+need:'');
      return '<button type="button"'+(isPreview?' id="try-skill"':'')+' data-lesson="'+(i+1)+'" class="lesson '+style+' '+state.toLowerCase()+'"'+
        hint('Preview '+name+' · '+(learned?'Learned':cost+' gold'),detail)+'>'+
        '<span class="academy-move">'+abilityIcon(active,i+1)+'<em>'+numerals[i]+'</em></span>'+
        '<span class="lesson-title"><b>'+name+'</b><span>'+
          '<svg aria-hidden="true" viewBox="0 0 18 18"><path d="'+lessonMarks[state]+'"/></svg>'+
          (learned?'':price(cost))+'</span></span>'+
        '<span class="lesson-kind">'+lessonKinds[style]+'<span aria-hidden="true">▶</span> Preview</span></button>';
    }).join('');
  }
  function upgradePrice(leader){
    const train=$('train-skill'),d=CARDS[active],u=d.upgrade,budget=spendableGold(leader);
    const learned=!!leader.skills[active],owned=leader.slots.some(p=>p?.id===active);
    train.disabled=learned||leader.keep<u.tier||!owned||budget<u.cost;
    train.dataset.hint=u.name+' reaches every '+d.name+' from your next march.\n'+upgradeText(u);
    train.innerHTML=learned?statIcon('academy')+u.name+' learned':leader.keep<u.tier?statIcon('lock')+'Requires '+keepName(u.tier):
      !owned?statIcon('lock')+'Recruit '+d.name+' first':budget<u.cost?'Need '+(u.cost-budget)+' more gold':abilityIcon(active,1)+'Learn '+u.name+price(u.cost);
  }
  function skillPrice(leader){
    if(direct()){upgradePrice(leader);return;}
    const train=$('train-skill'),level=leader.skills[active]||0,cost=costOf(active,level);
    const budget=spendableGold(leader),owned=leader.heroReserve?.id===active||leader.slots.some(p=>p?.id===active);
    train.disabled=leader.keep<3||!cost||!owned||budget<cost;
    const locked=signatureLocked(leader,active);
    train.dataset.hint=cost?'Teach '+LESSONS[active][level].name+' to every '+CARDS[active].name+' from your next march.\n'+
      skillText(active,level+1)+(locked?'\nRequires the hero’s signature spell to cast.':''):'All three skills learned.';
    train.innerHTML=leader.keep<3?statIcon('lock')+'Requires Keep III':!cost?statIcon('academy')+'All skills learned':
      !owned?statIcon('lock')+'Recruit '+CARDS[active].name+' first':
      train.disabled?'Need '+(cost-budget)+' more gold':abilityIcon(active,level+1)+'Learn '+LESSONS[active][level].name+price(cost);
  }
  const render=()=>{
    const s=match(),l=s.muster.leaders[0],f=l.forge;
    shownGold=s.gold;shownWood=l.lumber;shownKeep=l.keep;shownWave=wave(s);shownLevel=heroLevel(heroBearer(l,active)||l);
    renderGate(l);
    $('forge-army').textContent=ARMIES[l.faction].name+' · '+(!gate.hidden||skills?keepName(l.keep):
      forgeLevel(f)+'/'+TECH.length*COSTS.length+' forged');
    $('forge-gold').textContent=s.gold.toLocaleString('en-US');
    if(!s.muster.frontier)$('forge-wave').textContent='Next deployment · Wave '+shownWave;
    panel.dataset.house=l.faction;
    $('forge-title').textContent=skills?(direct()?'Unit upgrades':'Academy'):'Armory';
    $('forge-scope').textContent=(skills?'All copies':'Whole army')+' · Next march';
    $('forge-hint').dataset.hint=skills&&direct()?'Each troop has one upgrade. It reaches every copy from your next march and lasts for the battle.':skills?
      'Select a skill to preview it. From your next march, every copy casts learned skills in order, '+LESSON_DELAY+'s apart after its special.':
      'Use the arrows to compare troops. Upgrades affect your entire army from your next march. Lit marks show levels you own.';
    $('army-shop').hidden=skills;
    $('skill-shop').hidden=!skills;
    $('army-tab').setAttribute('aria-pressed',!skills);
    $('skill-tab').setAttribute('aria-pressed',skills);
    if(skills){
      training(l);skillPrice(l);return;
    }
    // Match the march calculations, including hero growth, formation and
    // veteran modifiers. Keep a selected copy when duplicates have different ranks.
    const slot=selected(),j=l.slots[slot]?.id===active?slot:l.slots.findIndex(p=>p?.id===active);
    const unit=l.slots[j],rank=unit?.rank||1,path=veteran(active,unit?.branch);
    const paired=!!unit&&pack(l.slots,j);
    const stats=forge=>veteranStats(profile(active,rank,shownWave,paired,forge,l.heroXp===undefined?undefined:heroLevel(heroBearer(l,active)||l),l),path);
    const current=stats(f),name=path?.name||CARDS[active].name;
    focus.dataset.hint=CARDS[active].name+' · '+CARDS[active].job+'\n'+current.maxHp+
      ' HP · '+current.damage+' attack · '+current.armor+' armor\n'+current.range+'m range · '+current.attackSpeed.toFixed(2)+'s per hit';
    focus.innerHTML='<div>'+portrait(active)+typeIcon(CARDS[active].role)+'</div><div><b>'+name+'</b><small>'+
      (unit?'Rank '+numerals[rank-1]+(paired?' · Pack hunt':''):'Preview')+'</small></div>';
    TECH.forEach((t,i)=>{
      const n=f[t.id],cost=COSTS[n],row=shop.children[i],button=row.querySelector('button');
      const label=t.stat+' +'+n*t.bonus+'%'+(cost?' → +'+(n+1)*t.bonus+'%':'');
      row.querySelector('small').textContent='+'+(cost?t.bonus:n*t.bonus)+'% '+t.stat.toLowerCase();
      const value=valueOf[t.id],next=cost?value(stats({...f,[t.id]:n+1})):null,suffix=units[t.id];
      row.querySelector('.forge-result').innerHTML=value(current)+(next!==null?' → <strong>'+next+suffix+'</strong>':suffix);
      for(const [k,pip] of row.querySelectorAll('.levels i').entries())pip.classList.toggle('lit',k<n);
      const hint=t.name+' · '+n+'/'+COSTS.length+' levels. '+label+'.';
      row.dataset.hint=hint;
      button.dataset.hint=hint;
      button.setAttribute('aria-label',hint+' '+(cost?name+' from '+value(current)+suffix+' to '+next+suffix+'. Upgrade for '+cost+' gold.':'Max level.'));
    });
    techPrices(l);
  };
  function techPrices(leader){
    const budget=spendableGold(leader);
    TECH.forEach((t,i)=>{
      const n=leader.forge[t.id],cost=COSTS[n],button=shop.children[i].querySelector('button');
      const block=forgeBlock(leader,t.id);
      button.disabled=!direct()&&leader.keep<2||block||!cost||budget<cost;
      button.innerHTML=cost&&block?'<span>'+statIcon('lock')+keepName(leader.keep+1)+'</span>':cost?'<span><i class="coin"></i>'+cost+'</span>'+((direct()||leader.keep>=2)&&budget<cost?'<small>Need '+(cost-budget)+'g</small>':''):'Max';
    });
  }
  function openForge(tab){
    const {muster}=match(),leader=muster.leaders[0];
    skills=tab==='academy'||(!tab&&(muster.direct||leader.keep>=3)&&!!leader.slots[selected()]);
    $('skill-tab').disabled=!muster.frontier&&leader.keep<3;
    $('skill-tab').textContent=$('skill-tab').disabled?'Academy (III)':muster.direct?'Unit upgrades':'Academy';
    $('army-tab').textContent='Armory';
    active=(leader.slots[selected()]||leader.slots.find(Boolean)||TROOPS[leader.faction][0]).id;
    const plain=id=>!CARDS[id].legendary&&!CARDS[id].camp&&!(muster.direct&&CARDS[id].hero);
    if(!plain(active)){
      if(!tab)skills=false;
      active=leader.slots.find(p=>p&&plain(p.id))?.id||TROOPS[leader.faction][0].id;
    }
    $('forge-note').textContent='';
    render();show(panel);content.scrollTop=0;
  }
  openForge.refresh=()=>{
    if(!panel.open)return;
    const s=match(),l=s.muster.leaders[0];
    const nextWave=wave(s);
    const levelChanged=!skills&&CARDS[active].hero&&shownLevel!==heroLevel(heroBearer(l,active)||l);
    if(!levelChanged&&shownWave===nextWave&&shownGold===s.gold&&shownWood===l.lumber&&shownKeep===l.keep)return;
    const top=content.scrollTop;
    if(levelChanged||(!skills&&shownWave!==nextWave)||shownKeep!==l.keep)render();
    else{
      // Only Armory stats scale by wave. Keep the selected Academy lesson
      // and keyboard focus intact through deposits and new deployments.
      shownGold=s.gold;shownWood=l.lumber;shownWave=nextWave;
      renderGate(l);
      $('forge-gold').textContent=shownGold.toLocaleString('en-US');
      if(skills)skillPrice(l);else techPrices(l);
    }
    content.scrollTop=top;
  };
  function switchTab(value){
    if(value&&direct()&&CARDS[active].hero)active=TROOPS[match().faction][0].id;
    if(skills!==value)content.scrollTop=0;
    skills=value;$('forge-note').textContent='';render();
  }
  $('army-tab').onclick=()=>switchTab(false);
  $('skill-tab').onclick=()=>switchTab(true);
  function cycle(step){
    const roster=armyDeck(match().muster.leaders[0]),i=roster.findIndex(p=>p.id===active);
    active=roster[(i+step+roster.length)%roster.length].id;
    switchTab(false);
  }
  $('forge-prev').onclick=()=>cycle(-1);
  $('forge-next').onclick=()=>cycle(1);
  $('skill-grid').onclick=e=>{
    const id=e.target.closest('[data-student]')?.dataset.student;
    if(id){active=id;switchTab(true);}
  };
  $('skill-next').onclick=e=>{
    const row=e.target.closest('[data-lesson]');
    if(row)preview(active,Number(row.dataset.lesson));
  };
  $('train-skill').onclick=()=>{
    if(!order('skill',{id:active}))return;
    render();
    const level=match().muster.leaders[0].skills[active];
    $('forge-note').textContent=(direct()?CARDS[active].upgrade.name:LESSONS[active][level-1].name)+' learned · Wave '+shownWave;
  };
  shop.onclick=e=>{
    const id=e.target.closest('[data-tech]')?.dataset.tech;
    if(!id||!order('forge',{tech:id}))return;
    render();
    const l=match().muster.leaders[0],t=TECH.find(t=>t.id===id);
    $('forge-note').textContent=t.name+' · +'+l.forge[id]*t.bonus+'% '+t.stat.toLowerCase();
  };
  return openForge;
}
