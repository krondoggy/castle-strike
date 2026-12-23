import { CARDS } from './armies.js';
import { TACTICS } from './battle-plans.js';
import { SYNERGIES } from './synergies.js';
import { AURAS, formationAura } from './commander-auras.js';
import { portrait } from './cards.js';

const $=id=>document.getElementById(id);
export function tacticMark(id){
  return '<svg class="order-mark" viewBox="0 0 24 24" aria-hidden="true" data-order="'+id+'"><path d="'+TACTICS[id].icon+'"/></svg>';
}
export function initBattlePlans({selected,leader,order,show}){
  const trigger=document.createElement('button'),panel=document.createElement('dialog');
  trigger.type='button';trigger.id='tactic-order';trigger.hidden=true;
  trigger.setAttribute('aria-haspopup','dialog');
  $('service-button').before(trigger);
  panel.id='battle-plan';
  panel.setAttribute('aria-labelledby','plan-heading');
  panel.innerHTML='<header><div class="order-portrait"></div><div><small>Next march</small><h2 id="plan-heading"></h2></div>'+
    '<button type="button" class="close" aria-label="Close orders">×</button></header>'+
    '<label><input type="checkbox" id="tactic-group"><span>All of this type</span> <small></small></label>'+
    '<div class="order-list">'+Object.entries(TACTICS).map(([id,t])=>
      '<button type="button" data-tactic="'+id+'">'+tacticMark(id)+'<span><b>'+t.name+'</b><small>'+t.text+'</small></span></button>').join('')+
    '</div><section id="plan-bonuses"></section>';
  document.body.append(panel);
  const all=$('tactic-group'),box=all.parentElement;
  let slot,unit;
  function current(){
    const l=leader(),p=l.slots[slot];
    if(!p||p.id!==unit){panel.close();return;}
    const group=all.checked?l.slots.filter(q=>q?.id===unit):[p];
    for(const b of panel.querySelectorAll('button[data-tactic]')){
      const set=group.every(q=>(q.tactic||'standard')===b.dataset.tactic);
      b.setAttribute('aria-pressed',String(set));
    }
  }
  panel.querySelector('.close').onclick=()=>panel.close();
  all.onchange=current;
  trigger.onclick=()=>{
    const l=leader();
    slot=selected();
    const p=l.slots[slot];
    if(!p)return;
    unit=p.id;
    const card=CARDS[unit],tradition=SYNERGIES[l.faction],a=AURAS[unit]||formationAura(l,slot);
    panel.dataset.house=l.faction;
    panel.querySelector('.order-portrait').innerHTML=portrait(unit);
    $('plan-heading').textContent=card.name+' orders';
    const count=l.slots.filter(q=>q?.id===unit).length;
    all.checked=false;
    box.hidden=count<2;
    box.lastElementChild.textContent='× '+count;
    $('plan-bonuses').innerHTML='<p><b>'+tradition.name+'</b> '+tradition.text+'</p>'+
      (a?'<p><b>'+a.name+' · '+a.radius+'m</b> '+(a===AURAS[unit]?'':'In range at launch. ')+a.text+'</p>':'');
    current();
    show(panel);panel.scrollTop=0;
  };
  panel.querySelector('.order-list').onclick=e=>{
    const b=e.target.closest('[data-tactic]');
    if(!b)return;
    if(b.getAttribute('aria-pressed')==='true'){panel.close();return;}
    if(leader().slots[slot]?.id!==unit){panel.close();return;}
    if(order('tactic',{slot,id:b.dataset.tactic,...(all.checked?{group:1}:{})}))panel.close();
  };
  return (enabled,p)=>{
    const visible=enabled&&!!p;
    if(visible===trigger.hidden)trigger.hidden=!visible;
    if(!visible)return;
    const id=p.tactic||'standard';
    if(trigger.dataset.order!==id){
      trigger.dataset.order=id;
      trigger.innerHTML=tacticMark(id)+'Orders';
      trigger.title='Next march · '+TACTICS[id].name;
      trigger.setAttribute('aria-label','Orders · '+TACTICS[id].name);
    }
  };
}
