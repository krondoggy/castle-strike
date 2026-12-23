import { CARDS } from './armies.js';
import { portrait } from './cards.js';
import { fighterKit,laneUltimate,readyTier } from './evolution.js';
import { laneCooldown,laneAmount } from './lane-spells.js';
import { rune } from './spell-art.js';
import { SPECIALS,skillText } from './specials.js';
import { BASICS,XP_RADIUS,ULTIMATE_LEVEL,ULTIMATE_TIER,SPELL_TIER,points,ranks,rankLimit,xpProgress } from './lane-training.js';

const progressText=x=>x.needed?x.earned+' / '+x.needed+' XP':'Max level';
const percent=x=>Math.round(x.progress*100)+'%';
export function levelBadge(l){
  const x=xpProgress(l);
  return '<span class="hero-level" aria-hidden="true" style="--xp:'+percent(x)+'">'+x.level+'</span>';
}
function effect(spell){
  const tags=[({ring:'Area',ward:'Ward',wave:'Wave',bolt:spell.pierce?'Pierce':'Shot'})[spell.kind]];
  for(const [k,label] of Object.entries({damage:'dmg',heal:'heal',shield:'shield',arc:'chain',grace:'heal',absorb:'shield'})){
    if(spell[k])tags.push(laneAmount(spell[k])+' '+label);
  }
  for(const [k,label] of Object.entries({cleanse:'Cleanse',stun:'Stun',root:'Root',slow:'Slow',burn:'Burn',leech:'Drain',haste:'Haste',pull:'Snare',break:'Shred'})){
    if(spell[k])tags.push(label);
  }
  return tags.filter(Boolean).join(' · ');
}
function choices(l){
  const id=l.heroChoice,kit=fighterKit({unitId:id,build:l.build});
  const {level}=xpProgress(l),bank=points(l),chosen=l.build?.[ULTIMATE_TIER];
  const row=(tier,n,icon,name,detail,action,available,rank=0,max=1)=>
    '<button type="button" data-learn="'+tier+'" data-spell="'+n+'"'+(available&&bank?'':' disabled')+
    (rank?' class="trained"':'')+'>'+icon+'<span><b>'+name+'</b><small>'+detail+'</small></span>'+
    '<span class="spell-cost">'+action+'<span class="rank-marks" aria-label="Rank '+rank+' of '+max+'">'+
    '<i class="filled"></i>'.repeat(rank)+'<i></i>'.repeat(max-rank)+'</span></span></button>';
  const basic=BASICS.map((k,i)=>{
    const spell=kit[k],rank=ranks(l)[i],next=rank<rankLimit(level,i);
    const cd=n=>laneCooldown(spell,false,n)+'s';
    const time=rank?cd(rank)+(next&&bank?' → '+cd(rank+1):''):cd(1);
    return row(SPELL_TIER,i+1,rune(spell),spell.name,effect(spell)+' · '+time,
      rank===3?'Max':!next?'Lv '+(2*rank+1):rank?'Rank '+(rank+1):'Learn',next,rank,3);
  }).join('');
  const signature=ranks(l)[3];
  return basic+row(SPELL_TIER,4,'<span class="signature-face">'+portrait(id)+'</span>',SPECIALS[id].name,
    'Signature · '+skillText(id),signature?'Learned':'Learn',!signature,signature)+
    '<h4>Ultimate <span>'+(chosen?'Chosen':level<ULTIMATE_LEVEL?'Level '+ULTIMATE_LEVEL:'Choose one')+'</span></h4>'+
    [1,2].map(n=>{
      const spell=laneUltimate(id,[0,0,n,0,0]);
      return row(ULTIMATE_TIER,n,rune(spell),spell.name,spell.text,
        chosen===n?'Learned':chosen?'Locked':level<ULTIMATE_LEVEL?'Lv '+ULTIMATE_LEVEL:'Learn',
        !chosen&&level>=ULTIMATE_LEVEL,Number(chosen===n));
    }).join('');
}
export function initHeroTraining({order,openTalents,notify,audio,match}){
  const button=document.createElement('button'),panel=document.createElement('section');
  button.type='button';button.id='hero-training';button.hidden=true;
  button.setAttribute('aria-controls','hero-lessons');
  button.setAttribute('aria-expanded','false');
  button.innerHTML='<span class="hero-face"></span><b></b><span class="xp-track" role="progressbar" aria-label="Hero experience"></span><strong></strong><output></output>';
  panel.id='hero-lessons';panel.hidden=true;
  panel.setAttribute('aria-label','Hero spells');
  panel.innerHTML='<header><div><h3></h3><small></small></div><button type="button" aria-label="Close spellbook">×</button></header>'+
    '<div class="xp-track"></div><p>Earn XP from enemy deaths within '+XP_RADIUS+' m. Learned spells cast automatically in lane.</p>'+
    '<h4>Lane spells <span></span></h4><div class="learn-rows"></div><button type="button" class="talent-link"></button>';
  document.getElementById('field').append(button);
  document.getElementById('arena').append(panel);
  const face=button.firstChild,track=button.querySelector('.xp-track'),gain=button.lastChild;
  const rows=panel.querySelector('.learn-rows'),talents=panel.lastChild;
  let current,previous,id,stamp,shownXp;
  function close(){
    panel.hidden=true;button.setAttribute('aria-expanded','false');
  }
  function refresh(s){
    const l=s.muster.leaders[0];
    if(l.heroXp===undefined||s.muster.interlude||s.status!=='playing'){
      close();button.hidden=true;previous=stamp=current=null;
      return;
    }
    const x=xpProgress(l),bank=points(l),tier=readyTier(s.wave,l.build,l);
    button.hidden=false;
    if(id!==l.heroChoice||current!==s.muster.seed){
      current=s.muster.seed;id=l.heroChoice;face.innerHTML=portrait(id);previous=stamp=shownXp=null;
    }
    const name=CARDS[id].name;
    if(previous&&l.heroXp>previous.xp){
      const up=x.level>previous.level;
      gain.textContent=up?'Level '+x.level:'+'+(l.heroXp-previous.xp)+' XP';
      gain.className=up?'level-up':'';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        gain.animate([{opacity:1,transform:'translateY(4px)'},{opacity:1,offset:.62},{opacity:0,transform:'translateY(-14px)'}],{duration:1350});
      if(up){
        audio.play('upgrade');
        notify(name+' · Level '+x.level+(x.level===ULTIMATE_LEVEL?' · Choose an ultimate!':' · +1 spell point'));
      }
    }
    if(!previous||previous.xp!==l.heroXp||previous.bank!==bank||previous.tier!==tier){
      previous={xp:l.heroXp,level:x.level,bank,tier};
      const text=name+' · Level '+x.level+' · '+progressText(x)+' · '+(bank?bank+' spell point'+(bank===1?'':'s'):'View spells');
      button.title=text;button.setAttribute('aria-label',text);
      button.querySelector('b').textContent=x.level;
      button.querySelector('strong').textContent=bank?'+'+bank:tier>=0?'✦':'';
      button.classList.toggle('can-learn',!!bank);
      track.setAttribute('aria-valuenow',x.needed?x.earned:1);
      track.setAttribute('aria-valuemax',x.needed||1);
      track.setAttribute('aria-valuetext',progressText(x));
      track.dataset.xp=x.needed?x.earned+'/'+x.needed+' XP':'MAX';
      track.style.setProperty('--xp',percent(x));
    }
    if(panel.hidden)return;
    if(shownXp!==l.heroXp){
      shownXp=l.heroXp;
      panel.querySelector('h3').textContent=name+' · Level '+x.level;
      panel.querySelector('header small').textContent=progressText(x)+(x.needed?' to level '+(x.level+1):'');
      panel.querySelector('.xp-track').style.setProperty('--xp',percent(x));
    }
    const key=[id,x.level,bank,...ranks(l),...(l.build||[])].join('/');
    if(key===stamp)return;
    stamp=key;
    panel.querySelector('h4 span').textContent=bank?bank+' point'+(bank===1?'':'s')+' available':'No points left';
    rows.innerHTML=choices(l);
    talents.textContent=tier<0?'View talents & duel skills':'✦ Choose a talent';
  }
  panel.querySelector('header button').onclick=close;
  talents.onclick=()=>{close();openTalents(id);};
  rows.onclick=e=>{
    const option=e.target.closest('button');
    if(!option||option.disabled)return;
    if(order('learn',{tier:+option.dataset.learn,choice:+option.dataset.spell})){
      audio.play('upgrade');
      if(!previous?.bank)close();
    }
  };
  document.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))close();
  },true);
  window.addEventListener('keydown',e=>{
    if(!panel.hidden&&e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();close();button.focus();
    }
  },true);
  button.onclick=()=>{
    if(!panel.hidden)return close();
    panel.hidden=false;button.setAttribute('aria-expanded','true');
    refresh(match());
  };
  return {refresh,close};
}
