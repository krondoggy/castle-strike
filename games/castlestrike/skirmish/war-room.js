import { WORKS } from './fortifications.js';
import { BASTIONS } from './bastions.js';
import { CARDS, TROOPS } from './armies.js';
import { fits,pointOf,rankOf,fileOf } from './board.js';
import { canRefit, KITS, fittedProfile } from './siege-workshop.js';
import { spendableGold,lumberPrice,population,populationLimit } from './frontier.js';
import { createUnitModel,animateUnit } from '../src/unit-models.js';
import { miniature } from '../src/figure-view.js';

const $=id=>document.getElementById(id);
const works=Object.keys(WORKS);
const tier=n=>['','I','II','III'][n];
const crests={
  reinforced:'M2 3h5v4h3V3h4v4h3V3h5v7H2zM4 11h16v10h-6v-6h-4v6H4Z',
  archers:'M3 3Q22 2 21 21L3 3Zm6 0 12 12M1 23 22 2m-7 1 7-1-1 7M3 18l3 3',
  battery:'M2 5h20l-3 5-3 1 3 8H5l3-8-3-1ZM9 21h6M8 3h8',
  specialized:'M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9ZM12 8 9 12 12 16 15 12Z',
};
const emblem=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill-rule="evenodd" fill="'+(id==='archers'?'none':'currentColor')+'" d="'+crests[id]+'"/></svg>';
const art=new Map();
function paint(canvas,id,kit){
  const key=id+'-'+kit;
  if(!art.has(key)){
    const root=createUnitModel(id,'player',false,kit);
    root.rotation.y=.82;
    animateUnit(root,{action:'idle'},0,true);
    const sprite=document.createElement('canvas');
    sprite.width=216;sprite.height=180;
    miniature(sprite,true)(root,.29,kit==='tower'?25:kit==='trebuchet'?34:kit?43:46,147);
    art.set(key,sprite);
  }
  canvas.getContext('2d').drawImage(art.get(key),0,0);
}

// Prefer the center files, with assault engines in front and ranged
// machines behind. Existing exact placements always take precedence.
function emptySlot(l,id,kit){
  let best,score=Infinity;
  for(let j=0;j<l.slots.length;j++){
    if(l.slots[j]||!fits(l.slots,pointOf(j),-1,id))continue;
    const front=kit==='ram'||kit==='tower';
    const cost=Math.abs(4.5-fileOf(j))+Math.abs((front?9:kit==='crew'?4:0)-rankOf(j))*2;
    if(cost<score){best=j;score=cost;}
  }
  return best;
}

export function initWarRoom({match,order,price}){
  const room=document.createElement('section');
  room.id='war-room';room.hidden=true;
  room.innerHTML='<div id="works-tabs"><button data-chapter="works">Castle defenses</button>'+
    '<button data-chapter="machines">Siege workshop</button></div>'+
    '<section id="defense-shop"><div id="works-summary"></div><div id="works-list"></div></section>'+
    '<section id="engine-shop" hidden><label>Formation <select id="engine-select"></select></label>'+
    '<div id="engine-line"></div><div id="kit-info"></div>'+
    '<div id="kit-footer"><span id="kit-stock"></span><button id="fit-kit" class="gold"></button></div></section>'+
    '<p role="status" id="works-message"></p>';
  $('keep-layout').append(room);
  const selector=$('engine-select'),button=$('fit-kit');
  let chapter='works',slot=-1,selected,army,choices,prior,stock,lastState;
  const leader=()=>match().muster.leaders[0];
  function chooseSlot(value){
    slot=value;
    selected=leader().slots[slot]?.siegeKit;
    prior='';
    $('works-message').textContent='';
  }
  function open(value){
    chapter=value===undefined?'works':'machines';
    lastState=match();
    chooseSlot(value??-1);
    refresh();
  }
  function refresh(){
    if(room.hidden)return;
    const s=match(),l=leader(),m=s.muster;
    if(!m.strongholds)return;
    if(lastState!==s){open();return;}
    const siege=TROOPS[l.faction].find(u=>canRefit(u.id)),special=BASTIONS[l.faction];
    if(army!==l.faction){
      army=l.faction;
      choices=[undefined,...Object.keys(KITS)];
      $('works-list').innerHTML=works.map(id=>{
        const data=WORKS[id],spec=id==='specialized'?special:data;
        return '<article><i>'+emblem(id)+'</i><div><strong>'+spec.name+'</strong>'+
          '<p>'+spec.text+(id==='specialized'?' Every 8s per tower.':'')+'</p></div>'+
          '<button data-build="'+id+'" aria-label="Build '+spec.name+'"></button></article>';
      }).join('');
      $('engine-line').innerHTML=choices.map(key=>'<button data-kit="'+(key||'standard')+'" aria-label="'+
        (KITS[key]?.name||siege.name)+'"><canvas width="216" height="180"></canvas>'+(KITS[key]?.short||'Base')+'</button>').join('');
      $('kit-info').textContent='';
    }
    const frontline=m.forts.player,buildings=s.structures.filter(b=>b.team==='player');
    const gates=buildings.filter(b=>b.kind==='gate'&&b.hp>0).length;
    const towers=buildings.filter(b=>b.kind==='tower'&&b.hp>0).length;
    const list=l.slots.flatMap((u,j)=>u&&canRefit(u.id)?[j]:[]);
    const options=[siege.id,...list.map(j=>j+'-'+l.slots[j].siegeKit)].join('/');
    if(stock!==options){
      stock=options;
      if(slot!==-1&&!list.includes(slot))chooseSlot(-1);
      selector.replaceChildren(new Option('Recruit a new engine',-1));
      list.forEach(j=>{
        const u=l.slots[j],pt=pointOf(j,u);
        selector.add(new Option('Refit #'+(j+1)+' · '+(KITS[u.siegeKit]?.name||siege.name)+
          (pt.z<0?' · North':' · South'),j));
      });
    }
    const key=[options,slot,chapter,selected,l.keep,l.gold,l.lumber,population(l),l.houses,frontline.tier,
      gates,towers,...works.map(id=>frontline[id]),m.log.length].join('/');
    if(key===prior)return;
    prior=key;
    for(const b of $('works-tabs').children)b.setAttribute('aria-pressed',b.dataset.chapter===chapter);
    $('defense-shop').hidden=chapter!=='works';
    $('engine-shop').hidden=chapter!=='machines';
    const gold=spendableGold(l);
    if(chapter==='works'){
      if(!$('works-message').textContent)$('works-message').textContent='You pay once. Your whole team benefits.';
      const castle=buildings.find(b=>b.kind==='castle');
      $('works-summary').innerHTML='<b>Castle '+tier(frontline.tier)+'</b> '+castle.maxHp.toLocaleString('en-US')+
        ' max HP · '+gates+'/2 gates · '+towers+'/4 towers';
      for(const b of $('works-list').querySelectorAll('button')){
        const id=b.dataset.build,w=WORKS[id],done=!!frontline[id],intact=w.kind==='gate'?gates:towers;
        b.disabled=done||!intact||l.keep<w.tier||gold<w.gold||l.lumber<w.lumber;
        b.parentElement.classList.toggle('built',done);
        b.innerHTML=done?'Built':!intact?'Fallen':l.keep<w.tier?'Keep '+tier(w.tier):price(w.gold,w.lumber);
        b.dataset.hint=w.gold+' gold · '+w.lumber+' lumber · Applies to your team';
      }
      return;
    }
    selector.value=String(slot);
    for(const [index,b] of Array.from($('engine-line').children).entries()){
      const k=choices[index];
      if(!b.dataset.painted){paint(b.firstChild,siege.id,k);b.dataset.painted='1';}
      b.setAttribute('aria-pressed',k===selected);
    }
    const kit=KITS[selected],stat=fittedProfile({...siege,maxHp:siege.hp},selected);
    $('kit-info').innerHTML='<strong>'+(kit?.name||siege.name)+'</strong><span>Base · '+stat.maxHp+
      ' HP · '+stat.damage+' damage · '+stat.range+' m</span><p>'+(kit?.text||siege.text)+'</p>';
    const missing=slot<0,wood=lumberPrice(siege.id,m),same=!missing&&l.slots[slot]?.siegeKit===selected;
    const reason=l.keep<2?'Requires Keep II':same?'Equipped':!missing?'':population(l)>=populationLimit(l)?'Population full':
      gold<siege.cost||l.lumber<wood?'Need resources':emptySlot(l,siege.id,selected)===undefined?'No room':'';
    $('kit-stock').innerHTML=missing?price(siege.cost,wood):'Free · Next march';
    button.disabled=!!reason;button.textContent=reason||(missing?'Recruit':'Refit');
  }
  $('works-tabs').onclick=e=>{
    if(!e.target.dataset.chapter)return;
    chapter=e.target.dataset.chapter;
    $('works-message').textContent='';refresh();
  };
  $('works-list').onclick=e=>{
    const id=e.target.closest('[data-build]')?.dataset.build;
    if(id&&order('fortify',{id}))$('works-message').textContent='Built for all allied commanders.';
  };
  selector.onchange=()=>{chooseSlot(Number(selector.value));refresh();};
  $('engine-line').onclick=e=>{
    const k=e.target.closest('[data-kit]')?.dataset.kit;
    if(k){selected=k==='standard'?undefined:k;$('works-message').textContent='';refresh();}
  };
  button.onclick=()=>{
    const l=leader(),id=TROOPS[l.faction].find(u=>canRefit(u.id)).id;
    const hire=slot===-1;
    const cmd=hire?{slot:emptySlot(l,id,selected),id,...(selected?{siegeKit:selected}:{})}:{slot,id:selected||'standard'};
    if(!order(hire?'recruit':'refit',cmd))return;
    $('works-message').textContent=(KITS[selected]?.name||CARDS[id].name)+' · '+(hire?'In formation at #'+(cmd.slot+1):'Refitted for your next march');
    refresh();
  };
  return {open,refresh};
}
