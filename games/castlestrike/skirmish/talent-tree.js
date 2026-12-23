import { TIERS, canLearn, emptyBuild, readyTier, options, laneUltimate } from './evolution.js';
import { rune } from './spell-art.js';
import { heroLevel,points,ULTIMATE_TIER } from './lane-training.js';

const glyphs=[
  'M12 1l3 7 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1Z',
  'M13 1 4 14h7l-1 9 10-14h-7Z',
  'M13 1c1 6-5 6-3 12C6 11 6 7 6 7-6 27 30 29 19 8l-2 4c0-6-4-11-4-11Zm0 12c7 10-7 10 0 0Z',
  'M2 2l6 2 4 5-3 3-5-4Zm20 0-2 6-11 9 2 2-2 2-2-2-3 3-2-2 3-3-2-2 2-2 2 2L16 4Zm-8 11 3 2 2-2 2 2-2 2 3 3-2 2-3-3-2 2-2-2 2-2-3-2Z',
  'M1 5l6 5 5-8 5 8 6-5-3 12H4Zm3 14h16v3H4Z',
];
const glyph=i=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="'+glyphs[i]+'"/></svg>';

// A preview never touches the leader. The menu holds a full practice build,
// while a running match keeps only the active tier's unconfirmed choice.
export function createTalentTree({panel,match,owner,order,spells}){
  const tiers=panel.querySelector('#hero-tiers'),adopt=panel.querySelector('#hero-adopt');
  const next=panel.querySelector('#hero-next');
  let id,tier,pending,preview,strip,choices,legend,lastBook;
  const wave=()=>preview?0:match()?.wave||0;
  const owned=()=>owner()?.heroChoice===id;
  const saved=()=>owner()?.build||emptyBuild();
  const leveled=()=>preview||owner()?.heroXp!==undefined;
  const gate=t=>leveled()?'Level '+t.level:'Wave '+t.wave;
  const ready=(i,build)=>!build[i]&&canLearn(wave(),i,owner())&&
    (i!==ULTIMATE_TIER||!leveled()||points(owner())>0);
  const stamp=stage=>preview?'practice':[stage,wave(),owned(),...saved(),...(owner()?.spellRanks||[]),owner()?.heroXp].join('/');
  function open(unit,browse){
    id=unit;
    pending=0;
    preview=browse?emptyBuild():null;
    const build=preview||saved();
    const available=readyTier(wave(),build,preview?null:owner());
    const first=build.indexOf(0);
    tier=available>=0?available:first>=0?first:TIERS.length-1;
    lastBook=null;
    tiers.innerHTML='<div class="talent-steps" role="group" aria-label="Talent unlocks">'+
      TIERS.map((t,i)=>'<button type="button" data-tier="'+i+'" aria-controls="talent-offer">'+
        glyph(i)+'<span><small>'+gate(t).replace(' ','</small>')+'</span><i aria-hidden="true"></i></button>').join('')+
      '</div><fieldset id="talent-offer"><legend></legend><div></div></fieldset>';
    strip=tiers.firstChild;
    choices=tiers.querySelector('fieldset>div');
    legend=tiers.querySelector('legend');
    adopt.textContent='Learn talent';
  }
  function render(){
    const build=preview||saved(),mine=!preview&&owned();
    const learned=!preview&&build[tier],value=learned||preview?.[tier]||pending;
    const current=[...build];
    current[tier]=value;
    const data=TIERS[tier],available=mine&&ready(tier,build),early=!leveled()&&canLearn(wave(),tier)&&wave()<data.wave;
    const costsPoint=leveled()&&tier===ULTIMATE_TIER;
    for(const [i,button] of [...strip.children].entries()){
      const state=build[i]?(preview?'Selected':'Learned'):preview?'Preview':mine&&ready(i,build)?'Available':'Locked';
      const label=gate(TIERS[i])+' · '+TIERS[i].name+' · '+state;
      button.dataset.state=state;
      button.setAttribute('aria-label',label);
      button.title=label;
      button.setAttribute('aria-pressed',i===tier);
    }
    const label=learned?'Learned':available?'Choose one':'Preview';
    legend.textContent=data.name+(tier===2?' · Duel stats':'')+' · '+label;
    const list=options(id,tier,current);
    if(choices.dataset.offer!==String(tier)){
      choices.dataset.offer=tier;
      choices.innerHTML=list.map((t,i)=>'<button type="button" data-choice="'+(i+1)+'">'+
        (t.icon?rune(t):'')+'<b></b><span></span></button>').join('');
    }
    for(const [i,button] of [...choices.children].entries()){
      button.querySelector('b').textContent=list[i].name;
      button.lastChild.textContent=list[i].text;
      button.setAttribute('aria-pressed',i+1===value);
      button.disabled=!!learned;
    }
    const key=current.join('/');
    if(lastBook!==key){
      lastBook=key;
      spells(laneUltimate(id,current),current);
    }
    adopt.hidden=!available;
    adopt.disabled=!available||!pending;
    let title,description;
    if(preview){
      const count=preview.filter(Boolean).length;
      title='Practice build · '+count+'/'+TIERS.length;
      description=count?'Tap again to remove a talent.':'Try any talents in an unranked duel.';
    }else if(!mine){
      title='Hero preview';
      description='Choose your hero at wave 5.';
    }else if(learned){
      title=list[learned-1].name+' · Learned';
      description=early?'Active from wave '+data.wave+'.':'Applies on future marches and duels.';
    }else if(!available){
      title=leveled()?(costsPoint&&heroLevel(owner())>=data.level?'Requires a spell point':'Unlocks at level '+data.level):
        tier===4?'Prepare at wave 29':'Unlocks at wave '+data.wave;
      description=(leveled()?'Level '+heroLevel(owner()):'Wave '+wave())+' · Preview any talent.';
    }else{
      title=early?'Prepare for wave '+data.wave:pending?list[pending-1].name:gate(data)+' · '+data.name;
      description=costsPoint?'1 spell point · Choose one ultimate.':pending?'Free · Permanent this match.':'Select a talent to learn it.';
    }
    next.innerHTML='<b>'+title+'</b><span>'+description+'</span>';
  }
  function choose(target){
    const b=target.closest('button');
    if(!b||b.disabled)return;
    if(b.dataset.tier!==undefined){
      if(tier===+b.dataset.tier)return;
      tier=+b.dataset.tier;
      pending=0;
    }else if(b.dataset.choice){
      const n=+b.dataset.choice;
      if(preview)preview[tier]=preview[tier]===n?0:n;
      else pending=pending===n?0:n;
    }else return;
    render();
  }
  function confirm(){
    if(!pending||preview||!owned()||adopt.disabled||!ready(tier,saved()))return;
    if(!order('learn',{tier,choice:pending}))return;
    pending=0;
    const build=saved();
    const nextTier=TIERS.findIndex((_,i)=>i!==tier&&ready(i,build));
    if(nextTier<0){panel.close();return;}
    tier=nextTier;
    render();
    strip.children[tier].focus();
  }
  return {open,render,stamp,choose,confirm,sample:()=>preview?.slice()};
}
