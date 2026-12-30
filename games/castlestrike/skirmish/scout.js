import { answered, counterAdvice, responseTo, summarizeMarch, threatOrder } from './matchups.js';
export { counterFor, responseTo } from './matchups.js';
import { ATTACK_NAMES, ARMOR_NAMES, DIRECT_DAMAGE, upgradeText } from '../src/direct-units.js';
import { ARMIES, SHOWN as CARDS } from './armies.js';
import { NAMES, COLORS, teamSize, timeToTurn, marchPair, nextPair } from './lineup.js';
import { portrait } from './cards.js';
import { typeIcon } from '../src/unit-types.js';
import { lumberPrice, spendableGold, population, populationLimit, populationMessage } from './frontier.js';
import { LESSONS } from './specials.js';
import { tradition, traditionText } from './traditions.js';
import { TACTICS } from './battle-plans.js';
import { tacticMark } from './battle-plan-ui.js';

const $=id=>document.getElementById(id);

export function sightings(s,i){
  if(!Number.isInteger(i)||i<3||i>=3+teamSize(s))return null;
  const leader=s.muster.leaders[i],report=leader.lastMarch;
  if(!report)return null;
  return summarizeMarch(report,leader.faction);
}

export function offerBlocker(leader,id,frontier,muster){
  if(!leader.slots.includes(null))return 'Formation full. Dismiss a troop to free a spot.';
  if(frontier&&population(leader)>=populationLimit(leader))return populationMessage(leader);
  const gold=CARDS[id].cost-spendableGold(leader),wood=frontier?lumberPrice(id,muster)-leader.lumber:0;
  const need=[gold>0&&gold+' gold',wood>0&&wood+' lumber'].filter(Boolean);
  return need.length?'Need '+need.join(' and ')+'.':'';
}

// Says why a counter works, from both sides of the damage table.
export function matchText(d,enemy){
  const deal=DIRECT_DAMAGE[d.attackType][enemy.armorType],take=DIRECT_DAMAGE[enemy.attackType][d.armorType];
  const parts=[];
  if(enemy.hero)return ATTACK_NAMES[d.attackType]+' hits deal '+Math.round(deal*100)+'% to hero armor. '+CARDS.slayer.name+' at Keep III deals 80% extra to heroes.';
  if(deal!==1)parts.push(ATTACK_NAMES[d.attackType]+' hits deal '+Math.round(deal*100)+'% to '+(enemy.armorType==='unarmored'?'unarmored troops':ARMOR_NAMES[enemy.armorType].toLowerCase()+' armor')+'.');
  if(d.role==='flying'&&!enemy.canHitAir)parts.push('Their basic attacks cannot hit flyers.');
  else if(take!==1)parts.push('It takes '+Math.round(take*100)+'% damage in return.');
  return parts.join(' ')||d.text;
}
const labels={legacy:'Counter',win:'Counter',close:'Close fight',loss:'Fallback',estimate:'By type'};
export function adviceText(advice,enemy){
  const d=CARDS[advice.pick];
  if(!d.direct)return d.text;
  const verdict={win:'Ahead at equal gold.',close:'Close at equal gold.',loss:'Behind at equal gold.',estimate:'Type estimate.'};
  const next=advice.next?'Keep '+(advice.keep===2?'II':'III')+' unlocks a stronger answer, '+CARDS[advice.next].name+'.':matchText(d,enemy);
  return verdict[advice.verdict]+' '+next;
}
export function initScout({match,show,inspect,edit,choose}){
  const panel=$('intel'),list=$('intel-list'),pick=$('answer-wave');
  const reason=document.createElement('div');
  reason.id='intel-shortfall';
  pick.setAttribute('aria-describedby',reason.id);
  $('intel-tip').setAttribute('aria-live','polite');
  $('intel-tip').after(reason);
  let current=3,seen,seenKeep,offer=null,target=null;
  function countdown(s){
    for(const button of $('commanders').children){
      const timer=button.lastElementChild;
      const text='Next in '+Math.ceil(timeToTurn(s,+button.dataset.chief))+'s';
      if(timer.textContent!==text)timer.textContent=text;
    }
  }
  function updateOffer(s){
    const problem=offerBlocker(s.muster.leaders[0],offer,s.muster.frontier,s.muster);
    if(reason.textContent!==problem)reason.textContent=problem;
    if(pick.disabled!==!!problem)pick.disabled=!!problem;
  }
  function recommend(s,against){
    const advice=counterAdvice(against,s.muster.leaders[0]),d=CARDS[advice.pick];
    for(const b of list.querySelectorAll('[data-against]')){
      b.setAttribute('aria-pressed',b.dataset.against===against);
    }
    $('intel-tip').innerHTML='<b>Against '+CARDS[against].name+', try '+typeIcon(d.role)+d.name+'.</b> '+adviceText(advice,CARDS[against]);
    pick.hidden=false;
    const wood=lumberPrice(d.id,s.muster);
    pick.innerHTML='<span>Select '+d.name+'</span><small>'+d.cost+' gold'+(wood?' · '+wood+' lumber':'')+'</small>';
    offer=d.id;
    updateOffer(s);
  }
  function select(i,preferred){
    current=i;
    const s=match(),report=sightings(s,i),leader=s.muster.leaders[0];
    seen=report?.wave;
    seenKeep=leader.keep;
    offer=target=null;
    reason.textContent='';
    for(const [j,b] of Array.from($('commanders').children).entries()){
      b.setAttribute('aria-pressed',j+3===i);
    }
    pick.hidden=true;
    panel.dataset.house=s.faction;
    countdown(s);
    if(!report){
      $('last-march').textContent='No march sighted yet.';
      list.innerHTML='';
      $('intel-tip').textContent='Scouts will report the troops that leave the castle.';
      return;
    }
    const {faction,total,groups,wave}=report;
    const seenChoice=tradition(faction,s.muster.leaders[i].lastMarch.tradition);
    // Only the departed wave is public. Changing an order in camp must
    // never change what another commander sees in the scouting report.
    const orders=new Map();
    for(const p of s.muster.leaders[i].lastMarch.troops)if(p.tactic){
      if(!orders.has(p.id))orders.set(p.id,new Map());
      const counts=orders.get(p.id);
      counts.set(p.tactic,(counts.get(p.tactic)||0)+1);
    }
    panel.dataset.house=faction;
    $('last-march').innerHTML='<i class="crest '+faction+'"></i><b>'+ARMIES[faction].name+
      '</b> · Wave '+wave+' · '+total+(total===1?' troop':' troops')+
      (seenChoice?'<span class="seen-tradition" data-hint="'+traditionText(seenChoice,s.muster.leaders[i])+'">'+seenChoice.name+'</span>':'');
    list.innerHTML=threatOrder(groups,leader).map(({id,ranks,count,tier=0})=>{
      const d=CARDS[id],advice=counterAdvice(id,leader),counter=CARDS[advice.pick];
      const coverage=d.direct&&advice.verdict!=='estimate'?'<small class="cover" data-cover="'+(answered({id,count},leader)?'good">▲ Your army answers this':'bad">▼ Needs an answer')+'</small>':'';
      const observed=orders.has(id)?'<small class="seen-orders">'+Array.from(orders.get(id),([k,n])=>
        '<span>'+tacticMark(k)+TACTICS[k].name+(n<count?' ×'+n:'')+'</span>').join('')+'</small>':'';
      const levels='Rank '+ranks.map((n,j)=>n?['I','II','III'][j]+' ×'+n:'').filter(Boolean).join(' · ');
      const latest=tier?'<small class="lesson">'+(d.direct?d.upgrade.name+' · '+upgradeText(d.upgrade):'Academy '+['','I','II','III'][tier]+' · '+LESSONS[id][tier-1].name)+'</small>':'';
      return '<div class="sighting"><button data-sighting="'+id+'" data-tier="'+tier+'" aria-haspopup="dialog"><div>'+portrait(id)+typeIcon(d.role)+'</div><span><b>'+d.name+
        ' × '+count+'</b><small>'+d.job+' · '+levels+'</small>'+coverage+observed+latest+'</span><i aria-hidden="true">›</i></button>'+
        '<button data-against="'+id+'" aria-label="Try '+counter.name+' against '+d.name+'" aria-controls="intel-tip responses">'+
        '<small>'+labels[advice.verdict]+'</small><strong>'+typeIcon(counter.role)+counter.name+'</strong></button></div>';
    }).join('');
    if(!total){$('intel-tip').textContent='No troops deployed on this turn.';return;}
    if(groups.some(g=>g.id===preferred))target=preferred;
    recommend(s,target||responseTo(report,leader).against);
  }
  pick.onclick=()=>{panel.close();choose(offer);};
  $('commanders').onclick=e=>{
    const b=e.target.closest('[data-chief]');
    if(b){select(+b.dataset.chief);list.scrollTop=0;}
  };
  $('intel-list').onclick=e=>{
    const b=e.target.closest('[data-sighting]');
    if(b)inspect(current,b.dataset.sighting,Number(b.dataset.tier));
    const counter=e.target.closest('[data-against]');
    if(counter){
      target=counter.dataset.against;
      recommend(match(),target);
    }
  };
  $('return-board').onclick=()=>{panel.close();edit();};
  $('scout').onclick=()=>{
    const s=match(),size=teamSize(s);
    // The same page can start another match with a new roster or opponent.
    $('commanders').replaceChildren(...NAMES.slice(3,3+size).map((name,j)=>{
      const button=document.createElement('button');
      button.dataset.chief=3+j;
      button.style.setProperty('--color',COLORS[3+j]);
      button.textContent=name;
      button.append(document.createElement('small'));
      return button;
    }));
    select(3+(s.wave?marchPair(s):nextPair(s)));
    show(panel);panel.scrollTop=list.scrollTop=0;
  };
  return function refresh(){
    if(!panel.open)return;
    const s=match();
    if(seen!==s.muster.leaders[current].lastMarch?.wave||seenKeep!==s.muster.leaders[0].keep){
      const focus=document.activeElement,unit=focus?.dataset.sighting,against=focus?.dataset.against;
      const top=panel.scrollTop,offset=list.scrollTop;
      select(current,target);
      if(unit||against||focus===pick){
        const next=unit?list.querySelector('[data-sighting="'+unit+'"]'):
          against?list.querySelector('[data-against="'+against+'"]'):!pick.hidden&&!pick.disabled&&pick;
        (next||$('commanders').children[current-3]).focus({preventScroll:true});
      }
      panel.scrollTop=top;list.scrollTop=offset;
    }else{
      countdown(s);
      if(offer)updateOffer(s);
    }
  };
}
