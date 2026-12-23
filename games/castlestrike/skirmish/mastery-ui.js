import * as THREE from '../vendor/three.module.js';
import { miniature } from '../src/figure-view.js';
import { makeCastle } from '../src/castle-model.js';
import { animateUnit, createUnitModel } from '../src/unit-models.js';
import { FACTION, ARMIES, TROOPS } from './armies.js';
import { portrait } from './cards.js';
import { liveries } from './standards.js';
import { commanderLevel, masteryRank, nextMastery, honors, collection, earn, equip, loadProfile, saveProfile } from './mastery.js';
import { dressCastle, dressFighter, setLivery, livery } from './mastery-colors.js';

const pages={houses:'Factions',titles:'Honors',portraits:'Portraits',colors:'Colors'};
const art=id=>'<span class="m-portrait">'+portrait(id)+'</span>';
const meter=percent=>'<span class="m-meter" aria-hidden="true"><i style="width:'+percent+'%"></i></span>';
const number=n=>n.toLocaleString('en-US');
const rankName=['','I','II','III','IV','V'];
const title=p=>collection(p,'title').find(o=>o.id===p.worn.title).name;
const portraitCard=p=>art(p.worn.portrait)+'<span><b>'+title(p)+'</b><small>Lv '+commanderLevel(p.xp)+' · Commander</small>'+meter(p.xp%160/1.6)+'</span>';
const selection=(p,slot,o,html)=>'<button type="button" data-wear="'+slot+'" data-choice="'+o.id+
  '" aria-pressed="'+(o.id===p.worn[slot])+'"'+(o.lock?' disabled':'')+'>'+html+'</button>';

function records(p){
  const sum=key=>FACTION.reduce((n,f)=>n+p.houses[f][key],0);
  return '<div class="m-stats">'+[['Battles',sum('games')],['Victories',sum('wins')],['Win streak',p.streak],['Best streak',p.best]]
    .map(([label,n])=>'<span><b>'+number(n)+'</b>'+label+'</span>').join('')+'</div>'+
    '<div class="m-houses">'+FACTION.map(f=>{
      const h=p.houses[f],rank=masteryRank(h.xp),next=nextMastery(h.xp);
      const diamonds=Array.from({length:5},(_,i)=>'<i'+(i<rank?' class="won"':'')+'></i>').join('');
      return '<article data-house="'+f+'"><i class="crest '+f+'"></i><div><div><strong>'+ARMIES[f].name+
        '</strong><b>Rank '+rankName[rank]+'</b></div>'+meter(next?h.xp/next*100:100)+
        '<div><small>'+h.wins+'W · '+(h.games-h.wins)+'L</small><small>'+number(h.xp)+(next?' / '+number(next):'')+' XP</small></div></div>'+
        '<span class="m-diamonds" aria-hidden="true">'+diamonds+'</span></article>';
    }).join('')+'</div><p>Rank II unlocks a hero portrait, rank III a siege portrait and rank V a title.</p>';
}
function distinctions(p){
  return '<p>Choose a title to display above your level. '+p.honors.length+' of '+honors.length+' honors earned.</p>'+
    '<div class="m-honors">'+collection(p,'title').map(o=>selection(p,'title',o,
      '<i aria-hidden="true">✦</i><span><b>'+o.name+'</b><small>'+(o.lock||o.goal|| (o.id==='captain'?'Starting title':'Mastery rank V'))+
      '</small></span>')).join('')+'</div>';
}
function portraits(p){
  return '<p>Choose a portrait for your commander. Unlock more by playing each faction.</p><div class="m-faces">'+
    collection(p,'portrait').map(o=>selection(p,'portrait',o,art(o.id)+'<b>'+o.name+'</b>'+
      (o.lock?'<small>'+o.lock+'</small>':''))).join('')+'</div>';
}
function colors(p,faction){
  const [fabric,thread,mark]=liveries[faction];
  const cloth=livery.banner?.cloth??fabric,trim=livery.banner?.trim??thread;
  const banner='<svg viewBox="0 0 146 120" aria-hidden="true"><path d="M4 9H142M73 7V115" stroke="#553420" stroke-width="8"/>'+
    '<path d="M4 8H142M73 7V115" stroke="#e5b557" stroke-width="3"/><path d="M32 9H114V84L73 109 32 84Z" stroke="'+trim+'" stroke-width="3" fill="'+cloth+'"/>'+
    '<path d="M38 15H108V81L73 102 38 81Z" stroke="'+trim+'" fill="none"/><path d="M45 36V84L65 93V12H45ZM90 12V92L98 88V12Z" fill="#090714" opacity=".15"/>'+
    '<path transform="translate(73 53) scale(2.9)" d="'+mark+'" fill="'+trim+'" fill-rule="evenodd"/></svg>';
  return '<p>Customize your army on this device. Colors have no effect on combat.</p><div class="m-paints">'+
    ['banner','castle','armor'].map(slot=>{
      return '<article><h3>'+(slot==='armor'?'Troop armor':slot==='castle'?'Castle':'Banner')+'</h3><div>'+
        (slot==='banner'?banner:'<canvas width="284" height="230" data-rig="'+slot+'" aria-hidden="true"></canvas>')+
        '</div><section>'+collection(p,slot).map(o=>selection(p,slot,o,'<i style="--cloth:'+o.cloth+';--thread:'+o.trim+'"></i>'+
          '<b>'+o.name+'</b>'+(o.lock?'<small>'+o.lock+'</small>':''))).join('')+'</section></article>';
    }).join('')+'</div>';
}

// Use the live low-poly models for the wardrobe. The miniature painter
// needs a triangle list and computes the silhouette once per selection.
function sample(canvas,faction){
  const castle=canvas.dataset.rig==='castle';
  const root=castle?makeCastle('player'):createUnitModel(TROOPS[faction][0].id);
  if(castle){
    dressCastle(root,livery.castle);
    for(const group of root.userData.flags){
      const flag=group.userData.flag;
      flag.geometry=flag.geometry.toNonIndexed();
    }
  }else{
    dressFighter(root,livery.armor);
    animateUnit(root,{motion:{walk:0,speed:0,delta:0,spawn:1,death:0,attack:Infinity,hit:0}},.3,true);
  }
  root.rotation.set(castle?.36:.14,castle?1.98:.43,0,'XYZ');
  const {min,max}=new THREE.Box3().setFromObject(root,true);
  const w=canvas.width,h=canvas.height,s=.94*Math.min(w/(max.x-min.x),h/(max.y-min.y));
  miniature(canvas,true)(root,0,s,h/2+s*(max.y+min.y)/2,w/2-s*(max.x+min.x)/2);
}

export function createMastery({show,faction}){
  const p=loadProfile(),completed=new WeakSet();
  const button=document.createElement('button'),dialog=document.createElement('dialog');
  const award=document.getElementById('mastery-award');
  button.id='commander-button';
  button.type='button';
  button.setAttribute('aria-haspopup','dialog');
  dialog.id='mastery';
  dialog.setAttribute('aria-labelledby','commander-heading');
  dialog.innerHTML='<button class="icon close" type="button" aria-label="Close commander profile">×</button>'+
    '<header></header><nav aria-label="Commander records">'+Object.entries(pages).map(([id,label])=>
      '<button type="button" data-page="'+id+'">'+label+'</button>').join('')+'</nav>'+
    '<div class="m-pages"></div><footer aria-live="polite"></footer>';
  document.querySelector('#menu .menu-top').append(button);
  document.body.append(dialog);
  const body=dialog.querySelector('.m-pages');
  let page='houses',temporary=false;
  function update(){
    button.innerHTML=portraitCard(p);
    button.setAttribute('aria-label','Commander profile · '+title(p)+' · Level '+commanderLevel(p.xp));
    setLivery(p.worn);
  }
  function render(){
    dialog.dataset.house=faction();
    dialog.querySelector('header').innerHTML=art(p.worn.portrait)+'<div><small>Commander · Level '+commanderLevel(p.xp)+
      '</small><h2 id="commander-heading">'+title(p)+'</h2>'+meter(p.xp%160/1.6)+'<small>'+number(p.xp)+' XP · '+
      (160-p.xp%160)+' XP to next level</small></div>';
    for(const tab of dialog.querySelectorAll('[data-page]'))tab.setAttribute('aria-pressed',String(tab.dataset.page===page));
    body.innerHTML=({houses:records,titles:distinctions,portraits,colors})[page](p,faction());
    for(const canvas of body.querySelectorAll('canvas'))sample(canvas,faction());
    dialog.querySelector('footer').textContent=temporary?'Storage unavailable · This session only':'Local progress · Saved in this browser';
  }
  function open(){
    page='houses';render();show(dialog);dialog.scrollTop=body.scrollTop=0;
  }
  button.onclick=open;
  dialog.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.classList.contains('close')){dialog.close();return;}
    const {page:next,wear,choice}=b.dataset;
    if(next){page=next;render();dialog.scrollTop=body.scrollTop=0;}
    if(wear&&equip(p,wear,choice)){
      temporary=!saveProfile(p);update();render();
      body.querySelector('[data-wear="'+wear+'"][aria-pressed=true]').focus({preventScroll:true});
    }
  };
  update();
  return {
    begin(){award.hidden=true;award.replaceChildren();},
    complete(game,bonus){
      if(completed.has(game))return;
      const reward=earn(p,game,bonus);
      if(!reward)return;
      completed.add(game);
      temporary=!saveProfile(p);
      update();
      const {xp,level,levelUp,mastery,rankUp,unlocks}=reward;
      award.hidden=false;
      award.innerHTML='<button type="button" aria-haspopup="dialog">'+art(p.worn.portrait)+
        '<span><strong>+'+xp+' XP</strong> · '+(levelUp?'Level up! ':'Level ')+level+' · '+ARMIES[game.state.faction].name+
        (rankUp?' ↑ ':' ')+rankName[mastery]+meter(p.xp%160/1.6)+
        (unlocks.length?'<small>Unlocked · '+unlocks.join(' · ')+'</small>':'')+
        (temporary?'<small>This session only</small>':'')+'</span><b>›</b></button>';
      award.querySelector('button').onclick=open;
    },
  };
}
