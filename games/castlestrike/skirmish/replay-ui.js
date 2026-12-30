import {lastReplay,recording,playback,storeReplay} from './replay.js';
import {castleFocus} from './board.js';
import {WAVE,CAMPS} from './lineup.js';
import {ARMIES} from './armies.js';
import {skyClock} from './sky-clock.js';
const $=id=>document.getElementById(id);
const stamp=ticks=>[Math.floor(ticks/600),Math.floor(ticks/10)%60].map(n=>String(n).padStart(2,'0')).join(':');
const fmt=n=>Math.ceil(n).toLocaleString('en-US');

export function createPlayback({prepare,show,duel}){
  const dayClock=skyClock($('film-clock'));
  const panel=$('playback'),slider=$('film-slider'),play=$('film-play'),camera=$('film-camera'),speed=$('film-speed');
  let current,session,field,back,previous,focus,frame=0,playing=false,pending=null,partial=0,first=false,lastDraw=0;
  const updateArchive=()=>{$('last-replay').hidden=!lastReplay();};
  updateArchive();
  function banner(text){
    const el=$('film-overlay');
    if(el.textContent!==text)el.textContent=text;
    el.hidden=!text;
  }
  function move(){
    const s=session.state;
    lastDraw=0;
    first=s.wave===0;
    if(camera.value==='follow'){
      if(first)field.view(false,true,false,CAMPS[0].x);
      else {field.follow(s);if(!playing)field.fly(1);}
    }else field.view(false,true,camera.value==='road',({west:-castleFocus(s),bridge:0,east:castleFocus(s)})[camera.value]??0);
  }
  function pause(on){
    playing=!on;
    play.textContent=playing?'Pause':session.tick>=session.duration?'Restart':'Play';
  }
  function seek(t){
    pending=Math.min(session.duration,Math.max(0,t));
    slider.value=pending;partial=0;
  }
  function draw(now){
    if(!session)return;
    const dt=Math.min(.25,Math.max(0,(now-previous)/1000));previous=now;
    frame=requestAnimationFrame(draw);
    if(document.hidden)return;
    if(!playing&&pending===null&&!field.cameraTarget&&!field.drag&&!field.touchPointers.size&&now-lastDraw<100)return;
    try{
      let target=pending;
      if(target===null&&playing){
        partial+=dt*Number(speed.value)*10;
        target=Math.min(session.duration,session.tick+Math.floor(partial));
        partial%=1;
      }
      const s=target===null||target===session.tick?session.state:session.advance(target,performance.now()+12);
      if(pending!==null){
        if(session.tick!==pending){
          banner('Seeking · '+stamp(session.tick)+' / '+stamp(pending));
          return;
        }
        pending=null;move();pause(!playing);
      }
      if(first&&s.wave>0&&camera.value==='follow')move();
      const end=session.tick===session.duration;
      if(end&&playing)pause(true);
      const phase=s.muster.interlude;
      banner(end?'End of replay':phase?.kind==='pick'?'Hero selection · '+Math.ceil((phase.duration-phase.tick)/10)+'s':'');
      if(slider.valueAsNumber!==session.tick)slider.value=session.tick;
      $('film-time').textContent=stamp(session.tick);
      dayClock(s.time);
      $('film-wave').textContent=s.wave?'Wave '+s.wave:'Opening';
      for(const b of s.structures)if(b.kind==='castle'){
        const west=b.team==='player',army=ARMIES[west?s.faction:s.enemyFaction];
        const el=$(west?'film-west':'film-east'),label=army.name+' · '+fmt(b.hp);
        if(el.textContent!==label)el.textContent=label;
      }
      if(!playing&&field.cameraTarget)field.fly(1);
      const delta=playing?dt*Number(speed.value):0;
      if(!duel.draw(s,delta,true))field.draw(s,delta,[]);
      lastDraw=now;
    }catch{
      cancelAnimationFrame(frame);pause(true);
      banner('Replay interrupted. The recorded orders no longer match this game.');
    }
  }
  function exit(){
    if(!session)return;
    cancelAnimationFrame(frame);session=null;pending=null;
    duel.close();
    document.body.classList.remove('replaying');panel.hidden=true;
    $('arena').inert=!$('menu').hidden;
    field.resize();
    for(const d of back)show(d);
    focus?.focus({preventScroll:true});
    field=focus=back=null;
  }
  function start(tape,tick=0){
    if(!tape||session)return;
    try{session=playback(tape);}catch{
      if($('menu').hidden){$('replay-note').hidden=false;$('replay-note').textContent='Replay unavailable in this version.';}
      else $('tip').textContent='Replay unavailable in this version.';
      return;
    }
    back=[$('result'),$('scores')].filter(d=>d.open);
    focus=document.activeElement;
    for(const d of back.slice().reverse())d.close();
    document.body.classList.add('replaying');
    $('arena').inert=false;
    panel.hidden=false;
    slider.max=session.duration;
    $('film-end').textContent=stamp(session.duration);
    speed.value='1';camera.value='follow';
    field=prepare(session.state);
    field.rangeFocus=null;field.resize();
    seek(tick);pause(false);move();
    play.focus();banner('');previous=performance.now();
    frame=requestAnimationFrame(draw);
  }
  $('last-replay').onclick=()=>start(lastReplay());
  $('watch-replay').onclick=()=>start(current);
  $('film-exit').onclick=exit;
  play.onclick=()=>{
    if(!playing&&session.tick===session.duration)seek(0);
    pause(playing);
  };
  $('film-back').onclick=()=>seek(session.waves?session.waves.findLast(t=>t<(pending??session.tick))||0:Math.floor(((pending??session.tick)-1)/WAVE)*WAVE);
  $('film-next').onclick=()=>seek(session.waves?session.waves.find(t=>t>(pending??session.tick))||session.duration:(Math.floor((pending??session.tick)/WAVE)+1)*WAVE);
  camera.onchange=move;
  slider.oninput=()=>seek(slider.valueAsNumber);
  document.addEventListener('keydown',e=>{
    if(!session)return;
    if(e.code==='Escape'){e.preventDefault();exit();}
    else if(e.code==='Space'&&!e.target.closest('button,select,input')){e.preventDefault();play.click();}
  });
  return {
    get active(){return !!session;},get state(){return session?.state;},
    get available(){return !!current;},
    play:tick=>start(current,tick),
    finish(match){
      current=recording(match);
      $('watch-replay').hidden=!current;
      const note=$('replay-note');
      note.textContent=current?(storeReplay(current)?'':'Replay available until you leave this result.') :
        match.state.muster.logTruncated?'Order history incomplete. Replay unavailable.':'';
      note.hidden=!note.textContent;
      updateArchive();
    },
  };
}
