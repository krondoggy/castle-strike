import { SHOWN as CARDS, ARMIES } from './armies.js';
import { OBJECTIVES } from './objectives.js';
import { NAMES, COLORS, earnings, keepName, activeSeats, teamSize } from './lineup.js';
import { impact, armyInfo } from './ledger.js';
import { PATHS, benefits, veteran, veteranStats, cooldownOf } from './veterans.js';
import { SPECIALS } from './specials.js';
import { ranges } from './ranges.js';
import { portrait,frame } from './cards.js';
import { typeIcon } from '../src/unit-types.js';
import { FORMS, heroPath, capstone } from './heroes.js';
import { fighterKit, laneUltimate, options } from './evolution.js';
import { REWARDS } from './duel-rewards.js';
import { waveAt } from './campaign.js';
import { TACTICS } from './battle-plans.js';
import { BASICS, laneCooldown, laneEffect } from './lane-spells.js';
import { abilityIcon } from './ability-art.js';
import { statIcon } from './unit-glyphs.js';
import { rune } from './spell-art.js';
import { moves, tip } from './unit-info.js';

const fmt=n=>Math.round(n).toLocaleString('en-US');
const stamp=t=>[Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':');
const face=id=>'<span class="honor-face">'+portrait(id)+frame(CARDS[id].faction)+'</span>';
const compactTotal=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1});
const tally=(icon,label,n,help)=>{
  const value=n>=100000?compactTotal.format(n):fmt(n);
  return tip('record-stat',statIcon(icon)+'<b>'+value+'</b>',label+' · '+fmt(n),help);
};
const reduced=(t,k)=>t.reduce((sum,r)=>sum+r[k],0);

export function serviceSheet(focus){
  const {id,stats:p,record:r,rank,branch,live}=focus,d=CARDS[id],path=veteran(id,branch);
  const casts=[];
  function addCast(icon,name,kind,total,detail){
    const count=total||0;
    const html=icon+'<span><b>'+name+'</b><small>'+kind+'</small></span><strong>×'+fmt(count)+'</strong>';
    casts.push(tip('record-cast',html,name+' · '+fmt(count)+(count===1?' cast':' casts'),kind+'\n'+detail));
  }
  if(focus.autoSpells){
    const kit=fighterKit({unitId:id,build:focus.build});
    for(const [i,k] of BASICS.entries()){
      const level=focus.spellRanks?.[i];
      if(level===0)continue;
      const spell=kit[k],remaining=focus.autoSpells[k];
      const cycle=laneCooldown(spell,focus.boon==='arcane',level)+'s';
      const status=live?(remaining?remaining+'s':'Ready'):cycle+' cycle';
      addCast(rune(spell),spell.name,(level?'Rank '+level:'Auto')+' · '+status,r?.heroCasts?.[k],
        laneEffect(spell)+(live?'\n'+cycle+' cooldown':''));
    }
  }
  if(focus.tier!=null&&focus.spellRanks?.[3]!==0){
    for(const m of moves(d,focus.tier,focus)){
      if(m.key==='trait'||!m.known||d.direct&&m.key===1)continue;
      addCast(abilityIcon(id,m.key),m.name,m.tag?'Academy '+m.tag:m.meta,r?.casts?.[m.key],m.text);
    }
  }
  if(focus.xp?focus.build?.[2]:focus.heroStage===3){
    const spell=laneUltimate(id,focus.build);
    addCast(rune(spell),spell.name,'Ultimate',r?.ultimates,spell.text);
  }
  const sequence=casts.length?'<section class="cast-record"><h3>Abilities used</h3><div>'+casts.join('')+
    '</div></section>':focus.xp?'<p>No spells learned.</p>':'';
  const hero=focus.heroStage?[focus.xp&&('Level '+focus.xp.level+' · '+(focus.xp.needed?focus.xp.earned+'/'+focus.xp.needed+' XP':'Max level')),FORMS[focus.heroStage],heroPath(id,focus.heroTalents)?.name,
    focus.heroStage===3&&capstone(id,focus.heroTalents)?.name,
    ...(focus.build||[]).map((v,i)=>v&&options(id,i,focus.build)[v-1].name)].filter(Boolean).join(' · '):'';
  const legend=ranges(id,p.range,focus.tradition,focus.aura).map(r=>'<span style="--ring:'+r.color+'">'+r.name+' · '+r.radius+'m</span>').join('');
  const details=[TACTICS[focus.tactic],focus.aura,...(focus.benefits||[])].filter(Boolean)
    .map(t=>tip('record-tag',t.name,t.name,t.text)).join('');
  const note=live?'Only this deployment counts. Select the recruit in camp for all marches.':
    'This record follows your recruit through moves and promotions.';
  const marches=r?.marches||0;
  const scope=live?'In battle · '+NAMES[focus.commander]:marches+(marches===1?' march':' marches');
  return '<header>'+face(id)+'<div><small>'+typeIcon(d.role)+d.job+' · Rank '+rank+'</small><h2 id="service-name">'+(path?.name||d.name)+'</h2>'+
    tip('record-scope',statIcon(live?'guide':'march')+scope,scope,note)+'</div></header>'+
    (hero?'<p class="path-note">'+hero+'</p>':'')+'<div class="ring-key">'+legend+'</div>'+details+
    '<div class="honor-stats">'+tally('kill','Kills',r?.kills||0,'Enemies finished by this unit.')+
      tally('damage','Damage dealt',r?.damage||0,'Damage this unit inflicted.')+
      tally('heal','Healing',r?.healing||0,'Health restored by this unit.')+
      tally('taken','Damage taken',r?.taken||0,'Health lost to attacks and abilities.')+
      tally('shield','Shield blocked',r?.blocked||0,'Damage stopped by shields on this unit.')+
      tally('absorbed','Absorbed',r?r.taken+r.blocked:0,'Health lost plus damage stopped by shields.')+'</div>'+
    sequence+(path?'<p class="path-note">'+benefits(path).join(' · ')+'</p>':'');
}

export function pathChoices({id,rank},cost,base){
  const d=CARDS[id];
  return '<header>'+face(id)+'<div><small>'+d.name+' · Rank III</small><h2 id="paths-title">Choose a path</h2>'+
    '<p>'+(rank===3?'Promotion already paid':fmt(cost)+' gold · Includes promotion')+'</p></div></header>'+
    '<div class="path-options">'+PATHS[id].map((v,i)=>{
      const p=veteranStats(base,v);
      return '<button data-branch="'+(i+1)+'"><span class="path-mark" aria-hidden="true">'+pathMark(i)+'</span><b>'+v.name+'</b>'+
        '<span class="path-stats">'+fmt(p.maxHp)+' HP · '+p.damage+' ATK · '+p.armor+' armor</span>'+
        '<span>'+benefits(v).join('</span><span>')+'</span>'+
        '<small>'+p.range+'m · '+Number(p.attackSpeed.toFixed(2))+'s per hit · '+cooldownOf(SPECIALS[id].seconds,v)+'s special</small></button>';
    }).join('')+'</div><p>Choose once for this '+d.name+'. Other copies can follow a different path. Changes take effect on the next march.</p>';
}
function pathMark(i){
  return '<svg viewBox="0 0 48 48"><path d="'+(i?
    'M23 3 32 16 27 32 40 27 42 31 27 38 24 46 20 38 6 31 8 27 21 32 16 16Z M24 10v18':
    'M24 3 42 10 39 28 24 45 9 28 6 10Z M24 11 33 16 31 25 24 34 17 25 15 16Z')+'"/></svg>';
}
function honors(s){
  const entries=activeSeats(s).map(i=>({row:s.muster.ledger.rows[i],i}));
  const mvp=entries.sort((a,b)=>impact(b.row)-impact(a.row))[0];
  const best=entries.flatMap(({row,i})=>Object.entries(row.units).map(([id,r])=>({r,id,i})))
    .sort((a,b)=>impact(b.r)-impact(a.r))[0];
  if(!best||!impact(best.r))return '';
  return '<div class="honors"><div><i class="crest '+s.muster.leaders[mvp.i].faction+'"></i><span>MVP<b>'+NAMES[mvp.i]+'</b>'+fmt(impact(mvp.row))+' points</span></div>'+
    '<div>'+face(best.id)+'<span>Top troop · '+NAMES[best.i]+'<b>'+CARDS[best.id].name+'</b>'+fmt(impact(best.r))+' points</span></div></div>';
}
export function matchHonors(s){
  return honors(s)+'<button id="show-report">Full battle report</button>';
}
function battleHistory(s){
  const events=s.muster.ledger.timeline;
  const milestones=events.filter(e=>e.kind).map(e=>({
    time:e.time,wave:e.wave,label:(e.team==='player'?'West':'East')+' '+e.kind+' fell'
  }));
  for(const e of s.muster.objectiveHistory||[]){
    const result=e.winner==='player'?'Allies won':e.winner==='enemy'?'Enemy won':'Unclaimed';
    milestones.push({time:e.at/10,wave:e.wave,label:OBJECTIVES[e.kind].name+' · '+result});
  }
  for(const d of s.muster.duels||[]){
    const win=d.winner==='draw'?'Duel drawn':(d.winner==='player'?'West':'East')+' won the duel';
    milestones.push({time:waveAt(s.muster,d.wave)/10,wave:d.wave,label:win+(d.reward?' · '+REWARDS[d.reward].name:'')});
  }
  milestones.sort((a,b)=>a.time-b.time);
  const waves=events.filter(e=>!e.kind);
  const rows=s.muster.ledger.rows;
  const damage=start=>reduced(rows.slice(start,start+teamSize(s)),'damage');
  const series=[...waves,{time:s.time,west:damage(0),east:damage(3)}];
  const max=Math.max(1,...series.map(e=>Math.max(e.west,e.east)));
  const X=t=>Math.round(600*t/Math.max(1,s.time)),Y=n=>Math.round(95-87*n/max);
  const lines=['west','east'].map((k,i)=>'<polyline stroke="'+COLORS[i*3]+'" points="'+series.map(e=>X(e.time)+','+Y(e[k])).join(' ')+'"/>').join('');
  const chart='<svg class="history-plot" role="img" aria-label="Cumulative troop damage by wave" viewBox="0 0 600 100" preserveAspectRatio="none">'+lines+'</svg>';
  return '<section class="battle-history"><h3>Battle timeline</h3><p>Troop damage by wave · <b>West '+fmt(series.at(-1).west)+'</b> · <b>East '+fmt(series.at(-1).east)+'</b></p>'+
    chart+'<div class="history-time"><span>'+stamp(s.muster.ledger.since)+'</span><span>'+s.wave+' waves</span><span>'+stamp(s.time)+'</span></div>'+
    (milestones.length?'<ol>'+milestones.map(e=>'<li><time>'+stamp(e.time)+'</time> · '+e.label+' · Wave '+e.wave+'</li>').join('')+'</ol>':'')+'</section>';
}
// Aggregate the same service records used for honors, including recruits
// dismissed during the match. The final report is stable while expanded.
function troopBreakdown(row,i){
  const troops=Object.entries(row.units).sort((a,b)=>impact(b[1])-impact(a[1]));
  if(!troops.length)return '';
  const total=impact(row);
  const share=r=>total?Math.round(100*impact(r)/total):0;
  const [id,top]=troops[0];
  const lead=total?'<span>'+CARDS[id].name+' · '+share(top)+'% of points</span>':'';
  const columns=['K / L','Damage','Healed','Absorbed'];
  const records=troops.map(([id,r])=>{
    const values=[r.kills+' / '+r.losses,fmt(r.damage),fmt(r.healing),fmt(r.taken+r.blocked)];
    return '<tr><th scope="row"><div>'+portrait(id)+'<b>'+CARDS[id].name+'</b>'+
      '<small>'+fmt(impact(r))+' pts</small></div></th>'+
      values.map((value,j)=>'<td data-label="'+columns[j]+'">'+value+'</td>').join('')+'</tr>';
  }).join('');
  return '<details class="troop-breakdown"><summary>Troop breakdown <span class="sr-only">for '+NAMES[i]+'</span> '+lead+'</summary>'+
    '<table aria-label="Troop records for '+NAMES[i]+'"><thead><tr><th scope="col">Troop</th>'+
    columns.map(label=>'<th scope="col">'+label+'</th>').join('')+
    '</tr></thead><tbody>'+records+'</tbody></table></details>';
}

const cell=(label,html)=>'<span data-label="'+label+'">'+html+'</span>';
export function scoreboard(s,final){
  const {rows,since}=s.muster.ledger;
  const max=Math.max(1,...activeSeats(s).map(i=>rows[i].damage));
  const headings=['Commander','K / L','Damage','Healed','Absorbed','Army','Income','Upgrades'];
  if(final)headings.push('Dmg / 100g');
  const groups=['West','East'].map((name,k)=>{
    const side=rows.slice(3*k,3*k+teamSize(s));
    const members=side.map((r,j)=>{
      const i=k*3+j,l=s.muster.leaders[i];
      // While the match is active, only publish the enemy's last launch.
      const a=k&&!final?r.march:{...armyInfo(l),income:earnings(s,i)};
      const upgrades=a?a.armory+' / '+a.academy+' / '+a.veterans:'—';
      return '<div class="score-row" style="--flag:'+COLORS[i]+'">'+
        '<span class="lord">'+(a?'<i class="crest '+l.faction+'"></i>':'<i class="unknown">?</i>')+
        '<span><b>'+NAMES[i]+'</b><small>'+(a?ARMIES[l.faction].name+' · '+keepName(a.keep):'Unrevealed')+'</small></span></span>'+
        cell('K / L',r.kills+' / '+r.losses)+cell('Damage','<b>'+fmt(r.damage)+'</b><i class="damage-strip" style="width:'+100*r.damage/max+'%"></i>')+
        cell('Healed',fmt(r.healing))+cell('Absorbed',fmt(r.blocked+r.taken))+
        cell('Army',a?fmt(a.value)+'g':'-')+cell('Income',a?'+'+a.income+'g'+(s.muster.frontier&&!s.muster.direct?'<br>+'+a.lumber+'L':''):'-')+cell('Upgrades',upgrades)+
        (final?cell('Dmg / 100g',r.spent?fmt(100*r.damage/r.spent):'—')+troopBreakdown(r,i):'')+'</div>';
    }).join('');
    const casts=side.reduce((sum,r)=>sum+(r.casts?.slice(1).reduce((n,v)=>n+v,0)||0),0);
    return '<section class="host"><h3>'+name+' castle <small>'+fmt(reduced(side,'damage'))+' damage · '+reduced(side,'kills')+(reduced(side,'kills')===1?' kill':' kills')+
      (casts?' · '+fmt(casts)+' Academy casts':'')+'</small></h3>'+members+'</section>';
  }).join('');
  const notes=since?'<p class="ledger-key">Records start at '+stamp(since)+' in this older save.</p>':'';
  return (final?honors(s):'')+'<div class="score-labels">'+headings.map(h=>'<span>'+h+'</span>').join('')+'</div>'+groups+notes+
    (final?battleHistory(s):'');
}
