import { SPECIALS, LESSONS, LESSON_DELAY, MAX_SKILL, costOf, skillText } from './specials.js';
import { heroLevel } from './lane-training.js';
import { COSTS, TECH, forgeLevel } from './forge.js';
import { CARDS, ARMIES, TROOPS, profile, pack, armyDeck } from './armies.js';
import { portrait } from './cards.js';
import { typeIcon } from '../src/unit-types.js';
import { spendableGold } from './frontier.js';
import { keepName } from './lineup.js';
import { keepUpgrade } from './base.js';
import { price } from './workforce.js';
import { veteran, veteranStats } from './veterans.js';

const $=id=>document.getElementById(id);
const emblems={
  power:'M7 28l19-19 9-2-2 9-19 19 M5 21l14 14 M8 31l-4 5 M17 23l10-10',
  health:'M20 4l14 5v10q0 10-14 17Q6 29 6 19V9Z M20 12v15 M13 19h14',
  haste:'M3 9l10 11L3 31M15 9l10 11-10 11M27 9l10 11-10 11',
};
const glyphs={
  strike:'M7 18L21 4l-1 6L10 20M5 14l7 7M8 18l-5 5M4 20l2 2',
  volley:'M3 21L20 4M13 5l7-1-1 7M2 14L12 4M4 5l8-1M10 22l10-10M19 20l1-8',
  nova:'M12 1l2 7 6-4-4 6 7 2-7 2 4 6-6-4-2 7-2-7-6 4 4-6-7-2 7-2-4-6 6 4Z',
  ward:'M12 2L21 5v5q0 8-9 12Q3 18 3 10V5Z M12 6l3 5-3 5-3-5Z',
  heal:'M10 3h4v6h6v5h-6v7h-4v-7H4V9h6Z M3 2v4M1 4h4M21 17v4M19 19h4',
  hex:'M1 12Q12-2 23 12Q12 26 1 12Z M12 8l3 4-3 4-3-4Z M12 1v2M12 21v2M3 3l2 2M19 19l2 2M3 21l2-2M19 5l2-2',
};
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
  shop.innerHTML=TECH.map(t=>'<section class="tech '+t.id+'">'+
    '<svg aria-hidden="true" viewBox="0 0 40 40"><path d="'+emblems[t.id]+'"/></svg>'+
    '<div><b>'+t.name+'</b><small></small><div class="levels">'+
    COSTS.map(()=>'<i></i>').join('')+'</div></div><div class="forge-result"></div>'+
    '<button data-tech="'+t.id+'"></button></section>').join('');
  let skills=false,active,shownGold,shownWood,shownWave,shownKeep;
  const requiredTier=()=>skills?3:2;
  function renderGate(l){
    const tier=requiredTier();
    gate.hidden=l.keep>=tier;
    if(gate.hidden)return;
    const name=skills?'Academy':'Armory';
    const {cost,wood,available,need}=keepUpgrade(l);
    $('forge-requirement').textContent=name+' opens at '+keepName(tier);
    const reserve=l.gold-spendableGold(l);
    $('forge-shortfall').textContent=[need?'Need '+need:'',
      reserve?reserve+'g held for first peasant':''].filter(Boolean).join(' · ');
    const next='Upgrade to '+keepName(l.keep+1);
    upgrade.disabled=!available;
    upgrade.dataset.hint=next+' for '+cost+' gold'+(wood?' and '+wood+' lumber':'');
    upgrade.setAttribute('aria-label',upgrade.dataset.hint);
    upgrade.innerHTML='<span>'+next+'</span>'+price(cost,wood);
  }
  upgrade.onclick=()=>{
    const l=match().muster.leaders[0];
    if(l.keep>=requiredTier()||!order('keep'))return;
    render();
    content.scrollTop=0;
  };
  function training(leader){
    const roster=armyDeck(leader);
    const counts=new Map();
    for(const p of [...leader.slots,leader.heroReserve])if(p)counts.set(p.id,(counts.get(p.id)||0)+1);
    const tier=id=>leader.skills[id]||0;
    const grid=$('skill-grid');
    const key=leader.faction+'/'+(leader.heroChoice||'');
    if(grid.dataset.army!==key){
      grid.dataset.army=key;
      const pips='<small aria-hidden="true">'+numerals.map(()=>'<i></i>').join('')+'</small>';
      grid.innerHTML=roster.map(d=>'<button data-student="'+d.id+'"><div>'+portrait(d.id)+typeIcon(d.role)+'</div><span>'+d.name+pips+'</span></button>').join('');
    }
    for(const b of grid.children){
      const id=b.dataset.student,n=counts.get(id)||0,level=tier(id);
      b.setAttribute('aria-pressed',id===active);
      b.classList.toggle('reserve',!n);
      b.querySelector('div').dataset.learned=numerals[level-1]||'';
      for(const [k,pip] of b.querySelectorAll('small i').entries())pip.classList.toggle('lit',k<level);
      b.dataset.hint=CARDS[id].name+' · '+CARDS[id].job+' · '+n+' in formation · '+level+' of '+MAX_SKILL+' learned';
      b.setAttribute('aria-label',b.dataset.hint);
    }
    const skill=SPECIALS[active],level=tier(active),owned=counts.has(active);
    $('skill-detail').style.setProperty('--spell',skill.color);
    $('skill-picture').innerHTML=portrait(active)+typeIcon(CARDS[active].role);
    $('skill-unit').textContent=CARDS[active].name+' · '+skill.seconds+'s base cooldown';
    $('skill-name').textContent=skill.name;
    $('skill-current').textContent=skillText(active,0);
    // All lessons, even locked ones, can be inspected without buying them.
    $('skill-next').innerHTML=LESSONS[active].map(({style,name,text},i)=>{
      const learned=i<level;
      const need=leader.keep<3?'Requires Keep III':!owned?'Recruit '+CARDS[active].name+' first':
        i>level?'Learn '+LESSONS[active][i-1].name+' first':'';
      const state=learned?'Learned':need?'Locked':'Next';
      const hint='Preview '+name+' · '+(learned?'Learned':need||'Next to learn');
      const isPreview=i===Math.min(level,MAX_SKILL-1);
      const cost=costOf(active,i);
      return '<button'+(isPreview?' id="try-skill"':'')+' data-lesson="'+(i+1)+'" class="lesson '+style+' '+state.toLowerCase()+'"'+
        ' aria-label="'+hint+'. '+(learned?'':cost+' gold. ')+text+'" data-hint="'+hint+'">'+
        '<span class="lesson-rune" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="'+glyphs[style]+'"/></svg></span>'+
        '<span class="lesson-title"><b>'+numerals[i]+' · '+name+'</b><span>'+
          '<svg aria-hidden="true" viewBox="0 0 18 18"><path d="'+lessonMarks[state]+'"/></svg>'+
          (learned?'':price(cost))+'</span></span>'+
        '<span class="lesson-text">'+text+'</span></button>';
    }).join('');
  }
  function skillPrice(leader){
    const train=$('train-skill'),level=leader.skills[active]||0,cost=costOf(active,level);
    const budget=spendableGold(leader),owned=leader.slots.some(p=>p?.id===active);
    train.disabled=leader.keep<3||!cost||!owned||budget<cost;
    train.dataset.hint=cost?'Teach '+LESSONS[active][level].name+' to every '+CARDS[active].name+' from your next march.':'All three skills learned.';
    train.innerHTML=leader.keep<3?'Requires Keep III':!cost?'All skills learned':!owned?'Recruit '+CARDS[active].name+' first':
      train.disabled?'Need '+(cost-budget)+' more gold':'Learn '+LESSONS[active][level].name+price(cost);
  }
  const render=()=>{
    const s=match(),l=s.muster.leaders[0],f=l.forge;
    shownGold=s.gold;shownWood=l.lumber;shownKeep=l.keep;shownWave=wave(s);
    renderGate(l);
    $('forge-army').textContent=ARMIES[l.faction].name+' · '+(!gate.hidden||skills?keepName(l.keep):
      forgeLevel(f)+'/'+TECH.length*COSTS.length+' forged');
    $('forge-gold').textContent=s.gold.toLocaleString('en-US');
    if(!s.muster.frontier)$('forge-wave').textContent='Next deployment · Wave '+shownWave;
    panel.dataset.house=l.faction;
    $('forge-title').textContent=skills?'Academy':'Armory';
    $('forge-scope').textContent=(skills?'All copies':'Whole army')+' · Next march';
    $('forge-hint').dataset.hint=skills?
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
    const stats=forge=>veteranStats(profile(active,rank,shownWave,paired,forge,l.heroXp===undefined?undefined:heroLevel(l)),path);
    const current=stats(f),name=path?.name||CARDS[active].name;
    $('forge-focus').innerHTML='<div>'+portrait(active)+typeIcon(CARDS[active].role)+'</div><div><b>'+name+'</b><small>'+
      (unit?'Rank '+numerals[rank-1]+(paired?' · Pack hunt':''):'Preview')+'</small></div>';
    TECH.forEach((t,i)=>{
      const n=f[t.id],cost=COSTS[n],row=shop.children[i],button=row.querySelector('button');
      const label=t.stat+' +'+n*t.bonus+'%'+(cost?' → +'+(n+1)*t.bonus+'%':'');
      row.querySelector('small').textContent='+'+(cost?t.bonus:n*t.bonus)+'% '+t.stat.toLowerCase();
      const value=valueOf[t.id],next=cost?value(stats({...f,[t.id]:n+1})):null,suffix=units[t.id];
      row.querySelector('.forge-result').innerHTML=value(current)+(next!==null?' → <strong>'+next+suffix+'</strong>':suffix);
      for(const [k,pip] of row.querySelectorAll('.levels i').entries())pip.classList.toggle('lit',k<n);
      const hint=t.name+' · '+n+'/'+COSTS.length+' levels. '+label+'.';
      button.dataset.hint=hint;
      button.setAttribute('aria-label',hint+' '+(cost?name+' from '+value(current)+suffix+' to '+next+suffix+'. Upgrade for '+cost+' gold.':'Max level.'));
    });
    techPrices(l);
  };
  function techPrices(leader){
    const budget=spendableGold(leader);
    TECH.forEach((t,i)=>{
      const n=leader.forge[t.id],cost=COSTS[n],button=shop.children[i].querySelector('button');
      button.disabled=leader.keep<2||!cost||budget<cost;
      button.innerHTML=cost?'<span><i class="coin"></i>'+cost+'</span>'+(leader.keep>=2&&budget<cost?'<small>Need '+(cost-budget)+'g</small>':''):'Max';
    });
  }
  function openForge(tab){
    const {muster}=match(),leader=muster.leaders[0];
    skills=tab==='academy'||(!tab&&leader.keep>=3&&!!leader.slots[selected()]);
    $('skill-tab').disabled=!muster.frontier&&leader.keep<3;
    $('skill-tab').textContent=$('skill-tab').disabled?'Academy (III)':'Academy';
    $('army-tab').textContent='Armory';
    active=(leader.slots[selected()]||leader.slots.find(Boolean)||TROOPS[leader.faction][0]).id;
    if(CARDS[active].legendary){
      if(!tab)skills=false;
      active=leader.slots.find(p=>p&&!CARDS[p.id].legendary)?.id||TROOPS[leader.faction][0].id;
    }
    $('forge-note').textContent='';
    render();show(panel);content.scrollTop=0;
  }
  openForge.refresh=()=>{
    if(!panel.open)return;
    const s=match(),l=s.muster.leaders[0];
    const nextWave=wave(s);
    if(shownWave===nextWave&&shownGold===s.gold&&shownWood===l.lumber&&shownKeep===l.keep)return;
    const top=content.scrollTop;
    if((!skills&&shownWave!==nextWave)||shownKeep!==l.keep)render();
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
    $('forge-note').textContent=LESSONS[active][level-1].name+' learned · Wave '+shownWave;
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
