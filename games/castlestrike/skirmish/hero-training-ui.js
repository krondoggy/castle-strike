import { heroesOf } from './hero-roster.js';
import { CARDS } from './armies.js';
import { portrait } from './cards.js';
import { fighterKit,laneUltimate,readyTier } from './evolution.js';
import { abilityIcon } from './ability-art.js';
import { laneCooldown,laneEffect } from './lane-spells.js';
import { rune } from './spell-art.js';
import { SPECIALS,skillText } from './specials.js';
import { BASICS,XP_RADIUS,ULTIMATE_LEVEL,ULTIMATE_TIER,SPELL_TIER,points,ranks,rankLimit,xpProgress } from './lane-training.js';

const progressText=x=>x.needed?x.earned+' / '+x.needed+' XP':'Max level';
const percent=x=>Math.round(x.progress*100)+'%';
export function levelBadge(l){
  const x=xpProgress(l);
  return '<span class="hero-level" aria-hidden="true" style="--xp:'+percent(x)+'">'+x.level+'</span>';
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
    return row(SPELL_TIER,i+1,rune(spell),spell.name,laneEffect(spell)+' · '+time,
      rank===3?'Max':!next?'Lv '+(2*rank+1):rank?'Rank '+(rank+1):'Learn',next,rank,3);
  }).join('');
  const signature=ranks(l)[3];
  return basic+row(SPELL_TIER,4,abilityIcon(id,0),SPECIALS[id].name,
    'Signature · '+skillText(id),signature?'Learned':'Learn',!signature,signature)+
    '<h4>Ultimate <span>'+(chosen?'Chosen':level<ULTIMATE_LEVEL?'Level '+ULTIMATE_LEVEL:'Choose one')+'</span></h4>'+
    [1,2].map(n=>{
      const spell=laneUltimate(id,[0,0,n,0,0]);
      return row(ULTIMATE_TIER,n,rune(spell),spell.name,spell.text,
        chosen===n?'Learned':chosen?'Locked':level<ULTIMATE_LEVEL?'Lv '+ULTIMATE_LEVEL:'Learn',
        !chosen&&level>=ULTIMATE_LEVEL,Number(chosen===n));
    }).join('');
}
// Everything a waiting point can buy, with the key that picks it. Q, W and E
// match the duel keys. R stays with scouting, so the rest sit around them.
const KEYS=['Q','W','E','T','Z','X'];
function offers(l){
  const id=l.heroChoice,kit=fighterKit({unitId:id,build:l.build});
  const {level}=xpProgress(l),list=BASICS.map((k,i)=>{
    const spell=kit[k],rank=ranks(l)[i],cap=rankLimit(level,i);
    return {tier:SPELL_TIER,choice:i+1,icon:rune(spell),name:spell.name,rank,max:3,ready:rank<cap,
      why:rank===3?'Mastered':'Next rank at level '+(2*rank+1),
      text:laneEffect(spell)+' · every '+laneCooldown(spell,false,Math.min(3,rank+1))+'s'};
  });
  const signature=ranks(l)[3];
  list.push({tier:SPELL_TIER,choice:4,icon:abilityIcon(id,0),name:SPECIALS[id].name,rank:signature,max:1,ready:!signature,
    why:'Learned',text:skillText(id)});
  if(level>=ULTIMATE_LEVEL&&!l.build?.[ULTIMATE_TIER])for(const n of [1,2]){
    const spell=laneUltimate(id,[0,0,n,0,0]);
    list.push({tier:ULTIMATE_TIER,choice:n,icon:rune(spell),name:spell.name,rank:0,max:1,ready:true,ultimate:true,
      text:'Ultimate, pick one · '+spell.text});
  }
  return list.map((o,i)=>({...o,key:KEYS[i]}));
}
export function initHeroTraining({order,openTalents,notify,audio,match}){
  const post=document.createElement('div'),tray=document.createElement('section');
  const button=document.createElement('button'),panel=document.createElement('section');
  post.id='hero-post';post.hidden=true;
  button.type='button';button.id='hero-training';
  button.setAttribute('aria-keyshortcuts','H');
  button.setAttribute('aria-controls','hero-lessons');
  button.setAttribute('aria-expanded','false');
  button.innerHTML='<span class="hero-face"></span><b></b><span class="xp-track" role="progressbar" aria-label="Hero experience"></span><strong></strong><output></output>';
  panel.id='hero-lessons';panel.hidden=true;
  panel.setAttribute('aria-label','Hero spells');
  panel.innerHTML='<header><div><h3></h3><small></small></div><button type="button" aria-label="Close spellbook">×</button></header>'+
    '<div class="xp-track"></div><p>Earn XP from enemy deaths within '+XP_RADIUS+' m. Your hero casts learned spells automatically in battle. You cast them yourself in duels.</p>'+
    '<h4>Lane spells <span></span></h4><div class="learn-rows"></div><button type="button" class="talent-link"></button>';
  tray.id='hero-tray';tray.setAttribute('aria-label','Hero abilities');
  tray.innerHTML='<div class="tray-pick" hidden><header><b></b><button type="button" class="tray-later" aria-label="Choose later">×</button></header>'+
    '<div class="tray-row"></div><p class="tray-detail"></p></div>'+
    '<button type="button" class="tray-call" hidden></button>'+
    '<div class="tray-auto" hidden></div>';
  const [pick,call,auto]=tray.children;
  const title=pick.querySelector('header b'),row=pick.querySelector('.tray-row'),detail=pick.querySelector('.tray-detail');
  // Portraits of the other heroes. Tap one to manage it instead.
  const mates=document.createElement('div');
  mates.id='hero-mates';mates.setAttribute('role','group');mates.setAttribute('aria-label','Your other heroes');
  post.append(button,mates,tray);
  document.getElementById('field').append(post);
  document.getElementById('arena').append(panel);
  const face=button.firstChild,track=button.querySelector('.xp-track'),gain=button.lastChild;
  const rows=panel.querySelector('.learn-rows'),talents=panel.lastChild;
  let current,previous,id,stamp,shownXp,held=null,matesKey;
  const levels=new Map();
  // The tray opens by itself for every new point. On a phone it would hide
  // the formation grid, so there it waits behind the level-up button.
  const narrow=matchMedia('(max-width:950px),(max-height:530px)');
  let wanted=null,editing,list=[],focus=-1,trayStamp,autoStamp,openedAt=0,casts=null;
  const hint='Cast automatically in battle.';
  function describe(i){
    focus=i;
    const o=list[i];
    detail.innerHTML=o?'<b>'+o.name+'</b> '+(o.ready?o.text:o.why):hint;
    [...row.children].forEach((b,j)=>b.classList.toggle('aimed',j===i));
  }
  function take(i){
    const o=list[i];
    if(!o?.ready)return false;
    if(!order('learn',{tier:o.tier,choice:o.choice,id}))return false;
    held=null;
    audio.play('upgrade');
    return true;
  }
  function hideTray(){
    post.hidden=true;pick.hidden=true;wanted=null;trayStamp=autoStamp=casts=null;focus=-1;
  }
  function drawTray(s,l,x,bank,tier){
    const field=document.getElementById('field').classList.contains('editing');
    if(field!==editing){editing=field;if(wanted)wanted=null;}
    const open=!!bank&&panel.hidden&&(wanted??!(narrow.matches&&editing));
    if(open&&pick.hidden){openedAt=performance.now();describe(-1);}
    pick.hidden=!open;
    const talent=!bank&&tier>=0;
    call.hidden=open||!bank&&!talent;
    const crew=heroesOf(s.muster.leaders[0]).length;
    const key=[crew,id,x.level,bank,tier,...ranks(l),...(l.build||[])].join('/');
    if(key!==trayStamp){
      trayStamp=key;
      list=bank?offers(l):[];
      title.innerHTML='<em>'+(crew>1?CARDS[id].name:'Level '+x.level)+'</em> Choose '+(bank>1?bank+' abilities':'an ability');
      row.innerHTML=list.map((o,i)=>'<button type="button" data-pick="'+i+'"'+(o.ready?'':' aria-disabled="true"')+
        (o.ultimate?' class="ultimate"':'')+' aria-keyshortcuts="'+o.key+'" aria-label="'+(o.rank?'Upgrade ':'Learn ')+o.name+'">'+
        o.icon+'<kbd>'+o.key+'</kbd>'+(o.ready?'<i class="plus" aria-hidden="true">+</i>':'')+
        '<span>'+o.name+'</span><span class="rank-marks" aria-hidden="true">'+'<i class="filled"></i>'.repeat(o.rank)+'<i></i>'.repeat(o.max-o.rank)+'</span></button>').join('');
      describe(-1);
      call.innerHTML=talent?'<b>✦</b> Choose a talent':'<b>+'+bank+'</b> Choose '+(bank>1?'abilities':'ability');
      call.dataset.talent=talent?'1':'';
    }
    drawAuto(s,l,open);
  }
  // Learned abilities, with the live hero's own cooldowns. Nothing here can
  // be pressed: the battlefield hero casts them itself.
  function drawAuto(s,l,covered){
    const kit=fighterKit({unitId:id,build:l.build}),known=ranks(l),ult=l.build?.[ULTIMATE_TIER];
    const any=known.some(Boolean)||ult;
    auto.hidden=covered||!any;
    if(!any)return;
    const key=[id,...known,ult||0].join('/');
    if(key!==autoStamp){
      autoStamp=key;casts=null;
      const item=(k,icon,name)=>'<span data-spell="'+k+'" role="img" aria-label="'+name+'">'+icon+'</span>';
      auto.innerHTML=BASICS.map((k,i)=>known[i]?item(i+1,rune(kit[k]),kit[k].name+' rank '+known[i]):'').join('')+
        (known[3]?item(4,abilityIcon(id,0),SPECIALS[id].name):'')+
        (ult?item('r',rune(laneUltimate(id,l.build)),laneUltimate(id,l.build).name):'')+'<small>Auto</small>';
      auto.dataset.hint='Your hero casts these by itself in battle. You cast them in duels.';
    }
    const hero=s.units.find(u=>u.commander===0&&u.unitId===id&&u.heroStage&&u.hp>0&&!u.summonedBy);
    auto.classList.toggle('away',!hero);
    const next={hero:hero?.id};
    for(const node of auto.querySelectorAll('[data-spell]')){
      const n=node.dataset.spell,k=BASICS[n-1];
      let left=0;
      if(k&&hero){
        const until=hero.laneSpells?.[k]||0;
        left=Math.max(0,until-s.muster.tick)/10/laneCooldown(kit[k],hero.boon==='arcane',known[n-1]);
        next[n]=until;
      }else if(n==='r'&&hero){left=hero.ultimateUsed?1:0;next[n]=left;}
      node.style.setProperty('--wait',Math.round(100*Math.min(1,left))+'%');
      if(casts&&casts.hero===next.hero&&next[n]>casts[n]){
        node.classList.remove('cast');void node.offsetWidth;node.classList.add('cast');
      }
    }
    casts=next;
  }
  function close(){
    panel.hidden=true;button.setAttribute('aria-expanded','false');
  }
  // Show the hero the player picked, or else one with a point to spend.
  function shown(team){
    const now=team.find(h=>h.heroChoice===held)||team.find(h=>h.heroChoice===id);
    return now&&(held||points(now)||!team.some(points))?now:team.find(points)||team[0];
  }
  function drawMates(team,l){
    const others=team.filter(h=>h!==l);
    mates.hidden=!others.length;
    const key=others.map(h=>[h.heroChoice,xpProgress(h).level,points(h)].join(':')).join('/');
    if(key===matesKey)return;
    matesKey=key;
    mates.innerHTML=others.map(h=>{
      const {level}=xpProgress(h),bank=points(h),name=CARDS[h.heroChoice].name;
      return '<button type="button" data-mate="'+h.heroChoice+'"'+(bank?' class="can-learn"':'')+' aria-label="'+name+' · Level '+level+
        (bank?' · '+bank+' spell point'+(bank===1?'':'s'):'')+'"><span class="hero-face">'+portrait(h.heroChoice)+'</span><b>'+level+'</b><strong>'+(bank?'+'+bank:'')+'</strong></button>';
    }).join('');
  }
  function refresh(s){
    const leader=s.muster.leaders[0],team=heroesOf(leader);
    if(current!==s.muster.seed){levels.clear();held=null;}
    for(const h of team){
      const {level}=xpProgress(h),seen=levels.get(h.heroChoice);
      levels.set(h.heroChoice,level);
      if(!seen||level<=seen||h.heroChoice===id)continue;
      held=null;audio.play('upgrade');
      notify(CARDS[h.heroChoice].name+' reached level '+level+' · Choose an ability');
    }
    const l=shown(team)||leader;
    if(l.heroXp===undefined||s.muster.interlude||s.status!=='playing'){
      close();hideTray();previous=stamp=current=null;
      return;
    }
    const x=xpProgress(l),bank=points(l),tier=readyTier(s.wave,l.build,l);
    post.hidden=false;
    if(id!==l.heroChoice||current!==s.muster.seed){
      current=s.muster.seed;id=l.heroChoice;face.innerHTML=portrait(id);previous=stamp=shownXp=null;
      wanted=trayStamp=autoStamp=null;
    }
    const name=CARDS[id].name;
    if(previous&&l.heroXp>previous.xp){
      const up=x.level>previous.level;
      gain.textContent=up?'Level '+x.level:'+'+(l.heroXp-previous.xp)+' XP';
      gain.className=up?'level-up':'';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        gain.animate([{opacity:1,transform:'translateY(4px)'},{opacity:1,offset:.62},{opacity:0,transform:'translateY(-14px)'}],{duration:1350});
      if(up){
        wanted=null;
        audio.play('upgrade');
        notify(name+' reached level '+x.level+(x.level===ULTIMATE_LEVEL?' · Choose an ultimate!':' · Choose an ability'));
        burst();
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
    drawTray(s,l,x,bank,tier);
    drawMates(team,l);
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
  function burst(){
    button.classList.remove('leveled');void button.offsetWidth;button.classList.add('leveled');
  }
  mates.onclick=e=>{
    const mate=e.target.closest('[data-mate]');
    if(!mate)return;
    held=mate.dataset.mate;refresh(match());
  };
  pick.querySelector('.tray-later').onclick=()=>{wanted=false;refresh(match());};
  call.onclick=()=>{
    if(call.dataset.talent)return openTalents(id);
    wanted=true;refresh(match());
  };
  row.addEventListener('pointerover',e=>{
    const b=e.target.closest('[data-pick]');
    if(b&&e.pointerType==='mouse')describe(+b.dataset.pick);
  });
  row.addEventListener('focusin',e=>{
    const b=e.target.closest('[data-pick]');
    if(b?.matches(':focus-visible'))describe(+b.dataset.pick);
  });
  // A finger cannot hover. Its first tap explains the ability, the next learns it.
  let touched=false;
  row.addEventListener('pointerdown',e=>{touched=e.pointerType!=='mouse';});
  row.onclick=e=>{
    const b=e.target.closest('[data-pick]');
    if(!b)return;
    const i=+b.dataset.pick,explain=touched&&e.detail>0&&focus!==i;
    touched=false;
    if(explain){
      describe(i);
      if(list[i].ready)detail.insertAdjacentHTML('beforeend',' <em>Tap again to learn</em>');
      return;
    }
    if(take(i))refresh(match());
  };
  // The battle screen forwards keys here after its own dialog checks. Ignore
  // keys still being mashed as a duel ends, since a choice is permanent.
  function key(e){
    if(post.hidden)return false;
    if(e.code==='KeyH'){
      if(!panel.hidden)close();
      else if(points(shown(heroesOf(match().muster.leaders[0])))){wanted=pick.hidden;refresh(match());}
      else button.click();
      return true;
    }
    if(pick.hidden||performance.now()-openedAt<900)return false;
    const i=list.findIndex(o=>e.code==='Key'+o.key);
    if(i<0)return false;
    if(take(i))refresh(match());
    else describe(i);
    return true;
  }
  panel.querySelector('header button').onclick=close;
  talents.onclick=()=>{close();openTalents(id);};
  rows.onclick=e=>{
    const option=e.target.closest('button');
    if(!option||option.disabled)return;
    if(order('learn',{tier:+option.dataset.learn,choice:+option.dataset.spell,id})){
      held=null;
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
  return {refresh,close,key};
}
