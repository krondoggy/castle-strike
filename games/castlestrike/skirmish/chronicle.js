import {ARMIES,CARDS} from './armies.js';
import {activeSeats,NAMES,teamSize} from './lineup.js';
import {impact,waveTotals} from './ledger.js';
import {portrait} from './cards.js';

const fmt=n=>Number.isFinite(n)?Math.round(n).toLocaleString('en-US'):'—';
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');

export function unitPerformance(row){
  return Object.entries(row.units).map(([id,stats])=>{
    const cost=row.investment?.[id],points=impact(stats);
    return {id,points,cost,damage:stats.damage,healing:stats.healing,kills:stats.kills,
      absorbed:stats.taken+stats.blocked,sent:stats.deployed,efficiency:cost>0?100*points/cost:null};
  }).sort((a,b)=>b.points-a.points);
}

export function intervals(s){
  const log=s.muster.ledger.timeline;
  const starts=log.filter(e=>!e.kind);
  const last=waveTotals(s);
  return starts.map((e,index)=>{
    const next=starts[index+1];
    const sides=[0,1].map(k=>{
      const side=k?'east':'west',before=e.sides?.[k],after=next?next.sides?.[k]:last[k];
      const delta=key=>before&&after?after[key]-before[key]:null;
      return {sent:before?.sent,value:before?.value,kills:delta('kills'),absorbed:delta('absorbed'),
        damage:(next?next[side]:last[k].damage)-e[side],healing:delta('healing')};
    });
    return {wave:e.wave,time:e.time,replayTick:e.replayTick??Math.round(e.time*10),end:next?.time??s.time,sides,pair:(e.wave-1)%teamSize(s),
      falls:log.filter(f=>f.kind&&f.wave===e.wave)};
  });
}

function troops(body,s){
  const seats=activeSeats(s);
  body.innerHTML='<div class="report-sort"><label>Commander<select id="review-seat"></select></label>'+
    '<label>Sort by<select id="review-metric"><option value="points">Impact</option><option value="efficiency">Impact per 100g</option>'+
    '<option value="damage">Damage</option><option value="healing">Healing</option><option value="absorbed">Absorbed</option>'+
    '<option value="kills">Kills</option></select></label></div><div class="unit-results"></div>';
  const commander=body.querySelector('#review-seat'),metric=body.querySelector('#review-metric');
  for(const i of seats)commander.add(new Option(NAMES[i]+' · '+ARMIES[s.muster.leaders[i].faction].name,i));
  const results=body.querySelector('.unit-results');
  function render(){
    const units=unitPerformance(s.muster.ledger.rows[+commander.value]);
    if(!units.length){results.innerHTML='<p>No troops took the field for this commander.</p>';return;}
    const best=units[0],key=metric.value;
    const rated=units.filter(r=>r.efficiency!==null&&r.sent>=2);
    const lowest=rated.sort((a,b)=>a.efficiency-b.efficiency)[0];
    const badges=best.points?[['Unit MVP',best,fmt(best.points)+' impact']]:[];
    if(rated.length>=2&&lowest.efficiency<rated.at(-1).efficiency)
      badges.push(['Lowest return',lowest,fmt(lowest.efficiency)+' per 100g']);
    const sorted=units.sort((a,b)=>(b[key]??-1)-(a[key]??-1));
    const high=sorted[0][key]||1;
    const chart=sorted.map(row=>{
      const vals=[['Damage',row.damage],['Healed',row.healing],['Absorbed',row.absorbed],['Kills',row.kills],['Gold',row.cost],['Per 100g',row.efficiency]];
      return '<li><div class="unit-meter"><b>'+CARDS[row.id].name+'</b>'+
        '<span><i style="width:'+100*(row[key]||0)/high+'%"></i></span><strong>'+fmt(row[key])+'</strong></div>'+
        '<div class="unit-values">'+vals.map(([label,n])=>'<span><small>'+label+'</small>'+fmt(n)+'</span>').join('')+'</div></li>';
    }).join('');
    results.innerHTML='<div class="report-badges">'+badges.map(([title,r,n])=>'<div><span class="honor-face">'+portrait(r.id)+'</span>'+
      '<span><small>'+title+'</small><b>'+CARDS[r.id].name+'</b>'+n+'</span></div>').join('')+'</div>'+
      '<ol class="unit-ratings">'+chart+'</ol><p>Impact counts damage, healing and half of damage absorbed. Return is impact per 100 gold spent on recruits, promotions and lessons, minus refunds. Lowest return compares troops deployed at least twice. A dash means no tracked cost or result.</p>';
  }
  commander.onchange=metric.onchange=render;
  render();
}

function waves(body,s,cinema){
  const rounds=intervals(s);
  if(!rounds.length){body.innerHTML='<p>The battle ended before the first recorded march.</p>';return;}
  const peak=Math.max(1,...rounds.map(r=>Math.max(r.sides[0].damage,r.sides[1].damage)));
  body.innerHTML='<div class="wave-key"><b>West damage</b><span>Choose a wave</span><b>East damage</b></div>'+
    '<div class="wave-rail">'+rounds.map(({sides,wave,falls})=>'<button aria-label="Wave '+wave+'" title="Wave '+wave+'" '+
      'data-wave="'+wave+'" class="'+(falls.length?'fell':'')+'">'+
      sides.map(t=>'<i style="height:'+Math.max(2,Math.round(t.damage/peak*64))+'px"></i>').join('')+'<b>'+wave+'</b></button>').join('')+'</div>'+
    '<div class="wave-nav"><button data-shift="-1" aria-label="Previous interval">‹</button><b></b><button data-shift="1" aria-label="Next interval">›</button></div>'+
    '<section class="wave-body" aria-live="polite"></section><p>Each interval includes all troops in combat until the next horn. Gold marks a wave when a defense fell.</p>';
  const rail=body.querySelector('.wave-rail'),nav=body.querySelector('.wave-nav'),details=body.querySelector('.wave-body');
  let selected;
  function select(n){
    selected=Math.min(rounds.length-1,Math.max(0,n));
    const r=rounds[selected],[west,east]=r.sides;
    const row=(label,k)=>'<div><b>'+fmt(west[k])+'</b><span>'+label+'</span><b>'+fmt(east[k])+'</b></div>';
    const button=rail.children[selected];
    rail.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');
    rail.scrollLeft+=button.getBoundingClientRect().left-rail.getBoundingClientRect().left-rail.clientWidth/2+button.clientWidth/2;
    nav.querySelector('b').textContent='Wave '+r.wave+' · '+clock(r.time)+' – '+clock(r.end);
    nav.firstElementChild.disabled=!selected;
    nav.lastElementChild.disabled=selected===rounds.length-1;
    const duel=s.muster.duels?.find(d=>d.wave===r.wave);
    details.innerHTML='<h3><strong>'+NAMES[r.pair]+'</strong>March<strong>'+NAMES[r.pair+3]+'</strong></h3>'+
      row('Troops sent','sent')+row('Army value (g)','value')+row('Damage','damage')+row('Healing','healing')+
      row('Absorbed','absorbed')+row('Kills','kills')+
      (duel?'<p>Bridge duel · '+({player:'Victory',enemy:'Defeat',draw:'Draw'})[duel.winner]+'</p>':'')+
      r.falls.map(e=>'<p>'+clock(e.time)+' · '+(e.team==='player'?'West':'East')+' '+e.kind+' fell</p>').join('')+
      (cinema.available?'<button class="gold" id="watch-wave">Watch wave '+r.wave+'</button>':'');
    const watch=details.querySelector('#watch-wave');
    if(watch)watch.onclick=()=>cinema.play(r.replayTick);
  }
  rail.onclick=e=>{const b=e.target.closest('button');if(b)select([...rail.children].indexOf(b));};
  nav.onclick=e=>{const b=e.target.closest('button');if(b)select(selected+Number(b.dataset.shift));};
  select(rounds.length-1);
}

export function battleInsights(root,s,cinema){
  root.innerHTML='<nav aria-label="Report views"><button>Armies</button><button>Troop value</button><button>Waves</button></nav><div class="report-detail"></div>';
  const nav=root.firstElementChild,detail=root.lastElementChild;
  function tab(index){
    [...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
    document.getElementById('score-content').hidden=!!index;
    document.getElementById('score-key').hidden=!!index;
    detail.hidden=!index;
    if(index===1)troops(detail,s);
    if(index===2)waves(detail,s,cinema);
  }
  nav.onclick=e=>{if(e.target.tagName==='BUTTON')tab([...nav.children].indexOf(e.target));};
  tab(0);
}
