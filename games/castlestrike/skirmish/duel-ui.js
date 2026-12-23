import { CARDS } from './armies.js';
import { portrait } from './cards.js';
import { createDuel, stepDuel, duelOrder } from './duel-combat.js';
import { DUEL_SKILLS, recoveryOf } from './duel-skills.js';
import { arenaBounds } from './duel-terrain.js';
import { peek } from './duel-forecast.js';
import { createDuelField } from './duel-field.js';
import { fighterKit } from './evolution.js';
import { keyLabel, spellOrder, walkKeys } from './spellbook.js';
import { rune } from './spell-art.js';
import { duelists, isDuelWave } from './lineup.js';
import { initRoyalDecree } from './royal-decree.js';
import { KINGS, verdict } from './lore.js';

const keys={KeyQ:'q',KeyE:'e',KeyR:'r',KeyC:'guard',Space:'dash'};
const motion={KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
// Hold a press made this many ticks before the spell is ready. In a stance
// duel that covers the whole recovery and the end of a stun or root, so no press is lost.
const early=f=>f.stance?recoveryOf(f):3;
const label=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const stamp=ticks=>(ticks/10).toFixed(1);
const aimTypes={guard:'Parry',dash:'Move',wave:'Pierce',bolt:'Shot',ring:'Area'};
const aimType=d=>d.kind==='guard'?'Block':d.range===0?'Self':aimTypes[d.kind]||'Aim';
const veterans=(team,heroes)=>'<div class="duel-party '+team+'">'+heroes.map(id=>
  '<span>'+portrait(id)+'<b>'+CARDS[id].name+'</b></span>').join('')+'</div>';

// Count the final marching wave on the simulation clock. Pausing the
// match, resuming a save and changing speed all keep the warning in sync.
function duelWarning(){
  const call=document.createElement('aside');
  call.hidden=true;call.id='duel-call';call.setAttribute('aria-label','Upcoming bridge duel');
  document.getElementById('field').append(call);
  let wave,last;
  return function warn(s,seconds){
    if(!s||!isDuelWave(s.wave+1)){
      if(!call.hidden){call.hidden=true;wave=last=null;}
      return;
    }
    if(wave!==s.wave){
      wave=s.wave;last=Infinity;
      const {teamSize:n,leaders}=s.muster;
      const names=start=>leaders.slice(start,start+n).map(l=>l.heroChoice);
      call.innerHTML=veterans('west',names(0))+
        '<div class="challenge"><small>Wave '+(wave+1)+' · '+n+' vs '+n+'</small><strong>Bridge duel</strong>'+
        '<span>Take control in <b></b></span></div>'+veterans('east',names(3));
      call.hidden=false;
    }
    if(last===seconds)return;
    last=seconds;
    label(call.querySelector('.challenge b'),seconds+'s');
    call.classList.toggle('imminent',seconds<=10);
    call.classList.toggle('crossing-over',seconds===1);
  };
}
export function initBridgeDuel(match,audio){
  const strip=duelWarning(),scroll=initRoyalDecree(audio);
  const warn=(s,seconds)=>{strip(s,seconds);scroll.update(s,seconds);};
  const swear=(id,faction)=>scroll.swear(id,KINGS[faction]);
  const wrap=document.createElement('section');
  wrap.hidden=true;
  wrap.id='duel-overlay';
  wrap.setAttribute('aria-label','Hero duel on the bridge');
  wrap.innerHTML='<div id="duel-field"></div>'+
    '<div id="duel-header"><div id="duel-west"></div><div id="duel-title"><small></small><b></b></div><div id="duel-east"></div></div>'+
    '<div id="duel-announcement" role="status"></div><div id="duel-bar">'+
    '<div class="duel-help"><button id="duel-leave" type="button" hidden>End practice</button>'+
    '<button id="duel-bind" type="button"></button><div id="duel-hint"></div></div>'+
    '<div class="duel-tools"><button id="duel-trait" type="button"></button><div id="duel-actions"></div></div></div>';
  document.body.append(wrap);
  const $=sel=>wrap.querySelector(sel);
  const field=$('#duel-field'),bar=$('#duel-actions'),hint=$('#duel-hint'),banner=$('#duel-announcement');
  const held=new Set(),badges=new Map();
  const touch=window.matchMedia('(pointer: coarse)').matches;
  const bind=$('#duel-bind'),trait=$('#duel-trait'),leave=$('#duel-leave');
  let training,trainingFrame;
  let walk=walkKeys(),actions;
  function buttons(){
    bind.hidden=touch;
    bind.textContent=(walk?'WASD':'QWER')+' ⇄';
    bind.title=walk?'Use QWER spells with click or arrow movement':'Use WASD movement with Q, E, F and R spells';
    bind.setAttribute('aria-label',bind.title);
    actions=[...spellOrder(walk),'dash',...(me.stance?['guard']:[])];
    bar.style.setProperty('--extra',me.stance?1:0);
    trait.innerHTML=rune(kit.trait)+'<span>Passive</span>';
    trait.setAttribute('aria-label',kit.trait.name+' · '+kit.trait.text);
    bar.innerHTML=actions.map(k=>{
      const spell=kit[k],key=keyLabel(k,walk);
      return '<button type="button" data-duel-action="'+k+'" style="--ink:'+spell.color+
        '" aria-keyshortcuts="'+key+'" aria-label="'+spell.name+' · '+spell.text+'">'+
        rune(spell)+'<b>'+spell.name+'</b><kbd>'+key+'</kbd><small></small></button>';
    }).join('');
  }
  let cursor,ahead,aheadOf,renderer,duel,me,kit,aim,armed,queued,hovered,capture,drag,previous=-1,direction='',notice='',expires=0,film=false;
  const interactive=()=>duel&&duel.tick>=duel.start&&!film&&!duel.winner&&me?.hp>0;
  function say(text,ms=950){
    notice=text;expires=performance.now()+ms;
  }
  bind.onclick=()=>{
    if(!duel||film)return;
    if(direction)send('stop');
    release();walk=!walk;
    try{localStorage.setItem('frontier-keys',walk?'wasd':'qwer');}catch{}
    buttons();bind.blur();
    say(walk?'WASD to move · Q E F R to cast · C or right click to parry':'Click or use arrows to move · Q W E R to cast · C to parry',2200);
  };
  trait.onfocus=trait.onpointerenter=()=>{hovered='trait';};
  trait.onblur=trait.onpointerleave=()=>{hovered=null;};
  trait.onclick=()=>{if(kit)say(kit.trait.name+' · '+kit.trait.text,3000);trait.blur();};
  function send(action,point){
    if(!interactive())return;
    const cmd={type:'duel',action};
    if(point){
      cmd.x=Math.round(point.x*100)/100;cmd.z=Math.round(point.z*100)/100;
      if(!Number.isFinite(cmd.x+cmd.z))return;
    }
    ahead=null;
    const res=training?duelOrder(duel,0,cmd):match()?.command(cmd);
    if(res&&!res.ok&&action!=='move'&&action!=='stop')say(res.message||'Not ready');
  }
  function movement(force=false){
    if(!interactive())return;
    let x=0,z=0;
    for(const key of held){x+=motion[key][0];z+=motion[key][1];}
    if(renderer.portrait)[x,z]=[-z,x];
    const dir=x||z?x+'/'+z:'';
    if(!dir&&direction)send('stop');
    if(dir&&(dir!==direction||force||duel.tick-previous>=3)){
      const length=Math.hypot(x,z);
      send('move',{x:me.x+x/length*4,z:me.z+z/length*4});
      previous=duel.tick;
    }
    direction=dir;
  }
  const stuck=action=>Math.max(me.stun,action==='dash'?me.root:0);
  function cast(action,target){
    armed=null;drag=null;queued=null;
    if(!interactive())return;
    if(action==='r'&&me.ultimateLocked){say('Learn an ultimate at level 5 in the lane');return;}
    if(action==='guard'&&!me.stance)return;
    const free=action==='dash'||action==='guard';
    const wait=Math.max(me.cd[action],free?0:me.recovery||0,me.stance?stuck(action):0);
    if(wait&&wait<=early(me)){queued={action,target};return;}
    if(me.cd[action]){say(kit[action].name+' · '+stamp(me.cd[action])+'s');return;}
    if(me.recovery&&!free){say('Recovering · '+stamp(me.recovery)+'s');return;}
    if(!target&&action==='dash'&&direction){
      const [x,z]=direction.split('/').map(Number);
      target={x:me.x+x*6,z:me.z+z*6};
    }
    if(action==='guard'){send(action);return;}
    if(!target)target=duel.fighters.filter(f=>f.seat>=3&&f.hp>0)
      .sort((a,b)=>Math.hypot(a.x-me.x,a.z-me.z)-Math.hypot(b.x-me.x,b.z-me.z))[0];
    send(action,target||me);
  }
  function arm(action){
    if(!interactive())return;
    if(kit[action].range===0){cast(action,me);return;}
    armed=armed===action?null:action;
    expires=0;
  }
  function point(e){
    if(e.pointerType!=='touch')cursor={clientX:e.clientX,clientY:e.clientY};
    return project(e);
  }
  // The camera moves under a resting mouse, so ask again on every frame.
  function project(e){
    const {X,Z}=arenaBounds(duel?.version),p=renderer?.project(e.clientX,e.clientY);
    if(!p||!Number.isFinite(p.x+p.z))return null;
    return {x:Math.max(-X,Math.min(X,p.x)),z:Math.max(-Z,Math.min(Z,p.z))};
  }
  const button=e=>e.target.closest('[data-duel-action]');
  const preview=e=>{hovered=button(e)?.dataset.duelAction;};
  const clearPreview=()=>{hovered=null;};
  bar.addEventListener('focusin',preview);
  bar.addEventListener('focusout',clearPreview);
  bar.addEventListener('pointerover',preview);
  bar.addEventListener('pointerleave',clearPreview);
  bar.addEventListener('pointerdown',e=>{
    const b=button(e);
    if(!interactive()||!b||b.disabled)return;
    drag={key:b.dataset.duelAction,id:e.pointerId,x:e.clientX,y:e.clientY,aiming:false};
    b.setPointerCapture(e.pointerId);
  });
  bar.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<14)return;
    drag.aiming=true;armed=drag.key;aim=point(e);
  });
  bar.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.aiming)cast(drag.key,point(e));else arm(drag.key);
    drag=null;hovered=null;
  });
  bar.addEventListener('pointercancel',()=>{drag=null;armed=null;});
  bar.addEventListener('click',e=>{if(!e.detail&&button(e))arm(button(e).dataset.duelAction);});
  field.oncontextmenu=e=>e.preventDefault();
  field.onpointerdown=e=>{
    if(!interactive())return;
    aim=point(e);
    if(!aim)return;
    // The right button blocks, like the off hand. With mouse movement it walks.
    if(e.button===2&&walk&&me.stance){
      if(armed)armed=null;
      else cast('guard');
      return;
    }
    if(armed&&e.button!==2){cast(armed,aim);return;}
    armed=null;
    capture=e.pointerId;
    field.setPointerCapture(capture);
    send('move',aim);
    previous=duel.tick;
  };
  field.onpointermove=e=>{
    if(!interactive())return;
    aim=point(e);
    if(aim&&e.pointerId===capture&&duel.tick-previous>=1){
      previous=duel.tick;send('move',aim);
    }
  };
  field.onlostpointercapture=()=>{capture=null;};
  function release(){
    held.clear();direction='';armed=queued=hovered=aim=cursor=ahead=drag=capture=null;
    previous=-1;expires=0;
  }
  window.addEventListener('blur',()=>{if(direction)send('stop');release();});
  window.addEventListener('keydown',e=>{
    if(!duel||film||e.metaKey||e.ctrlKey||e.altKey)return;
    const action=keys[e.code]||(e.code===(walk?'KeyF':'KeyW')?'w':null);
    const moving=motion[e.code]&&(walk||e.code.startsWith('Arrow'));
    if(!moving&&!action&&e.key!=='Escape')return;
    e.preventDefault();e.stopPropagation();
    if(training&&e.key==='Escape'&&!armed){close();return;}
    if(e.repeat||!interactive())return;
    if(moving){held.add(e.code);movement();}
    else if(action){
      if(cursor)aim=project(cursor);
      cast(action,aim);
    }
    else armed=null;
  },true);
  window.addEventListener('keyup',e=>{if(held.delete(e.code))movement();},true);
  function open(d,review){
    warn(null);
    banner.removeAttribute('data-phase');
    wrap.classList.remove('leaving');
    film=review;
    if(!film&&!training){
      for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
      document.getElementById('arena').inert=true;
      document.body.classList.add('dueling');
    }
    wrap.hidden=false;
    wrap.classList.toggle('duel-review',review);
    wrap.dataset.size=d.fighters.length/2;
    renderer=createDuelField(field,d);
    kit=fighterKit(me);
    leave.hidden=!training;
    label($('#duel-title small'),training?'Practice':'Duel · Wave '+d.wave);
    for(const [group,root] of [['player',$('#duel-west')],['enemy',$('#duel-east')]]){
      root.replaceChildren();
      for(const f of d.fighters.filter(f=>f.team===group)){
        const badge=document.createElement('div');
        badge.className='duel-hero'+(f.seat===0?' mine':'');
        badge.innerHTML='<div>'+portrait(f.unitId)+'</div><span><b>'+CARDS[f.unitId].name+'</b><i><u></u><em></em></i><small></small></span>';
        root.append(badge);
        badges.set(f.seat,{badge,health:badge.querySelector('em'),trail:badge.querySelector('u'),hp:badge.querySelector('small')});
      }
    }
    buttons();
  }
  function close(){
    warn(null);
    if(!duel)return;
    if(!film)audio.duel(null);
    if(!film&&!training&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      document.getElementById('arena').animate([{opacity:.15},{opacity:1}],{duration:480,easing:'ease-out'});
    if(training){
      cancelAnimationFrame(trainingFrame);
      training.close();document.body.append(wrap);training.remove();training=null;
    }else if(!film){
      document.body.classList.remove('dueling');
      document.getElementById('arena').inert=!document.getElementById('menu').hidden;
    }
    duel=me=kit=null;wrap.hidden=true;badges.clear();release();
    renderer?.dispose();renderer=null;field.replaceChildren();
  }
  function draw(s,dt,review=false){
    const d=s?.muster?.interlude;
    if(d?.kind!=='duel'){close();return false;}
    if(duel&&(d.wave!==duel.wave||review!==film))close();
    me=d.fighters.find(f=>f.seat===0);
    if(!duel)open(d,review);
    duel=d;
    if(held.size)movement();
    if(queued){
      const {action,target}=queued;
      if(!interactive())queued=null;
      else if(!stuck(action)&&!me.cd[action]&&(action==='dash'||action==='guard'||!me.recovery))cast(action,target);
    }
    const before=d.tick<d.start,locked=before||!!d.winner||!me.hp;
    for(const f of d.fighters){
      const {badge,health,trail,hp}=badges.get(f.seat);
      badge.classList.toggle('fallen',f.hp<=0);
      health.style.width=trail.style.width=Math.max(0,f.hp/f.maxHp*100)+'%';
      label(hp,f.hp<=0?'Fallen':Math.ceil(f.hp)+(f.shield>0?' +'+Math.ceil(f.shield):''));
    }
    const seconds=Math.ceil(Math.max(0,(before?d.start:d.end)-d.tick)/10);
    label($('#duel-title b'),d.winner?'Final':before?'Ready':seconds+'s');
    const phase=d.winner||(before?'count':d.tick<d.start+9?'fight':'live');
    if(phase!==banner.dataset.phase){
      banner.dataset.phase=phase;banner.dataset.outcome=d.winner||'';
      banner.hidden=phase==='live';
      if(before){
        const side=team=>d.fighters.filter(f=>f.team===team).map(f=>f.unitId);
        banner.innerHTML='<small>By order of the kings</small><div class="face-off">'+veterans('west',side('player'))+
          '<strong></strong>'+veterans('east',side('enemy'))+'</div><em>Bridge duel · '+d.fighters.length/2+' vs '+d.fighters.length/2+'</em>';
      }else{
        label(banner,({player:'Duel won',enemy:'Duel lost',draw:'Draw',fight:'Fight!',live:''})[phase]);
        if(d.winner&&!training){
          const word=document.createElement('em');
          word.textContent=verdict(d.winner,CARDS[me.unitId].faction,d.wave);
          banner.append(word);
        }
      }
    }
    if(before){
      const count=banner.querySelector('strong');
      if(count.textContent!==String(seconds)){
        count.textContent=seconds;
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          count.animate([{opacity:.3,transform:'scale(1.45)'},{opacity:1,transform:'scale(1)'}],{duration:340,easing:'ease-out'});
      }
    }
    if(d.winner&&d.duration-d.tick<=5)wrap.classList.add('leaving');
    if(!review){
      audio.duel(d);
      for(const [i,k] of actions.entries()){
        const b=bar.children[i],cool=me.cd[k];
        if(k==='r'&&me.ultimateLocked){
          if(!b.disabled){
            b.disabled=true;b.classList.add('unlearned');
            b.setAttribute('aria-label','Ultimate locked · Learn one in lane at level 5');
            label(b.lastElementChild,'Locked');
          }
          continue;
        }
        if(b.disabled&&!locked&&!cool)b.classList.add('charged');
        if(cool||locked)b.classList.remove('charged');
        if(b.disabled!==!!(locked||cool))b.disabled=!!(locked||cool);
        const pressed=String(armed===k);
        if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
        // The ultimate starts on a short warmup, separate from its real
        // cooldown. Repaint only when a simulation tick changes the dial.
        const rest=k==='dash'||k==='guard'||k==='r'&&me.ultimateLocked?0:me.recovery||0,dial=cool+'/'+rest;
        if(b.lastCool!==dial){
          b.lastCool=dial;
          const duration=k==='r'&&d.tick<d.start+kit.r.warmup?kit.r.warmup:kit[k].cooldown;
          b.classList.toggle('recovering',rest>cool);
          b.style.setProperty('--wait',Math.round(100*(rest>cool?rest/recoveryOf(me):cool/duration))+'%');
          label(b.lastElementChild,cool?stamp(cool)+'s':k==='r'?'Ultimate':aimType(kit[k]));
        }
      }
      label(hint,d.winner?(training?'Returning to heroes':d.winner==='player'&&me.build?'Choose a team reward after the duel':'Returning to the battlefield'):!me.hp?'Fallen · Watching your allies':
        performance.now()<expires?notice:armed?'Aim '+kit[armed].name+' · Release or tap to cast':
        hovered==='r'&&me.ultimateLocked?'Ultimate locked · Learn one in lane at level 5':
        hovered?kit[hovered].name+' · '+kit[hovered].text:
        before?kit.trait.name+' · '+kit.trait.text:
        me.stance&&me.riposte?'Riposte! Your next attack hits 60% harder':
        me.stance?(touch?'Tap Parry when the ring closes on you · Dash out of red circles':(walk?'C or right click':'C')+' to parry when the ring closes on you · Space to dash out of red circles'):
        touch?'Tap to move · Drag a skill to aim and release':(walk?'WASD':'Arrows')+' or click to move · Aim with mouse · Auto attack');
    }
    if(cursor&&!film)aim=project(cursor);
    const live=film||training?null:match()?.forecast;
    if(!live&&(!ahead||aheadOf!==d.tick)){
      aheadOf=d.tick;
      ahead=peek(d,training?[0]:duelists(s.muster));
    }
    const fraction=film?undefined:live?live.partial:s.accumulator*10;
    const fresh=renderer.draw(d,dt,!film&&aim&&me.hp&&!d.winner?{...aim,action:armed||'move'}:null,fraction,live?live.next:ahead);
    if(!film)audio.duelCues(fresh,d);
    return true;
  }
  // The drill has its own clock and never touches a saved match, command
  // log, rank or reward. Closing the dialog restores the hero being viewed.
  leave.onclick=close;
  function practice(id,build){
    if(duel||training||document.getElementById('menu').hidden)return;
    const rivals=Object.keys(DUEL_SKILLS).filter(k=>CARDS[k].faction!==CARDS[id].faction);
    const fighter=k=>({heroChoice:k,faction:CARDS[k].faction,heroMarches:2});
    const leaders=[fighter(id),null,null,fighter(rivals[Math.floor(Math.random()*rivals.length)])];
    if(build){
      leaders[0].build=build.slice();
      leaders[3].build=build.map((v,i)=>v?[1,3,1,2,2][i]:0);
    }
    const s={wave:0,muster:{teamSize:1,leaders,evolution:true,laneTraining:true,duelPacing:true,swordplay:true}};
    const d=s.muster.interlude=createDuel(s);
    training=document.createElement('dialog');
    training.id='duel-practice';
    training.setAttribute('aria-label','Practice duel');
    training.oncancel=e=>{e.preventDefault();close();};
    training.append(wrap);document.body.append(training);training.showModal();
    draw(s,0);
    let last=performance.now(),acc=0;
    function frame(now){
      const dt=Math.max(0,Math.min(.25,(now-last)/1000));
      last=now;acc+=dt;
      while(acc>=.1){
        acc-=.1;
        if(stepDuel(d,[0])){close();return;}
      }
      s.accumulator=acc;
      draw(s,dt);trainingFrame=requestAnimationFrame(frame);
    }
    trainingFrame=requestAnimationFrame(frame);
  }
  return {draw,close,warn,swear,practice,get active(){return !!duel;}};
}
