import {teams,resume,matchTick} from './lineup.js';
import {FACTION} from './armies.js';
import {EDGE_THINK} from './ai-tiers.js';
import {perspective,canonical,takeBattleCues,takePerspectiveCasts} from './perspective.js';

const KEY='frontier-last-replay-v1';
const MAX_TICKS=1000000;
const ending=s=>s.structures.map(t=>Math.round(t.hp*100)).join(',');
// A replay is a seed, configuration and accepted human orders. Never copy
// rolling telemetry or player identifiers into the local archive.
export function recording(match){
  const view=match.state,s=canonical(view),m=s.muster,seat=match.seat||0;
  if(!m.frontier||!m.timedStart||m.practice||m.logTruncated||!m.tick)return null;
  const explicit=match.online||m.campaign!==undefined||m.humans.length>1;
  const setup={frontier:true,gates:!!m.gates,strongholds:!!m.strongholds,objectives:!!m.objectives,evolution:!!m.evolution,heroDraft:!!m.heroDraft,teamSize:m.teamSize,difficulty:s.difficulty,seed:m.seed,
    faction:s.faction,allies:m.picks,humans:m.humans,edge:m.edge||0,
    ...(explicit?{opponentFaction:s.enemyFaction}:{}),...(!explicit||m.rivals?{rivals:m.rivals||[]}:{})};
  const log=m.log.map(c=>({...c}));
  if(m.battlePlans)setup.battlePlans=true;
  if(m.laneTraining)setup.laneTraining=true;
  if(m.duelPacing)setup.duelPacing=true;
  if(m.swordplay)setup.swordplay=true;
  if(m.oneHero)setup.oneHero=true;
  if(m.noCamps)setup.noCamps=true;
  if(m.sharp)setup.sharp=true;
  if(m.quickStart)setup.quickStart=true;
  if(m.direct)setup.direct=true;
  if(m.fieldV2)setup.fieldV2=true;
  if(m.goldV2)setup.goldV2=true;
  const waves=m.ledger.timeline.filter(e=>!e.kind).map(e=>e.replayTick??Math.round(e.time*10));
  return {version:1,setup,log,east:seat>=3,...(seat%3?{seat}:{}),ticks:matchTick(m),waves,ending:ending(view),outcome:view.status};
}
export function validRecording(r){
  const o=r?.setup;
  const picks=(list,n)=>Array.isArray(list)&&list.length<=n&&list.every(f=>f===''||FACTION.includes(f));
  if(!o||r.version!==1||o.frontier!==true||(o.heroDraft!==undefined&&typeof o.heroDraft!=='boolean')||typeof r.east!=='boolean'||!FACTION.includes(o.faction)||
     !Number.isInteger(r.ticks)||r.ticks<1||r.ticks>MAX_TICKS||!Number.isInteger(o.seed)||o.seed<0||o.seed>0xffffffff||
     ![1,2,3].includes(o.teamSize)||!['easy','normal','hard'].includes(o.difficulty)||
     !Number.isInteger(o.edge)||!EDGE_THINK[o.edge]||!picks(o.allies,2)||
     !(o.opponentFaction===undefined?picks(o.rivals,3):FACTION.includes(o.opponentFaction)&&(o.rivals===undefined||picks(o.rivals,3)))||
     r.seat!==undefined&&(![1,2,4,5].includes(r.seat)||r.east!==r.seat>=3||!Array.isArray(o.humans)||!o.humans.includes(r.seat))||
     !Array.isArray(o.humans)||o.humans.length>6||!o.humans.includes(0)||r.east&&!o.humans.includes(r.seat??3)||
     new Set(o.humans).size!==o.humans.length||!o.humans.every(i=>Number.isInteger(i)&&i>=0&&i<6&&i%3<o.teamSize)||
     !Array.isArray(r.log)||r.log.length>25000||typeof r.ending!=='string'||
     (o.strongholds!==undefined&&typeof o.strongholds!=='boolean')||(o.strongholds&&!o.gates)||
     (o.objectives!==undefined&&typeof o.objectives!=='boolean')||(o.objectives&&!o.strongholds)||
     (o.evolution!==undefined&&typeof o.evolution!=='boolean')||(o.evolution&&!o.heroDraft)||
     (o.battlePlans!==undefined&&typeof o.battlePlans!=='boolean')||
     (o.laneTraining!==undefined&&typeof o.laneTraining!=='boolean')||
     (o.duelPacing!==undefined&&typeof o.duelPacing!=='boolean')||
     (o.swordplay!==undefined&&typeof o.swordplay!=='boolean')||(o.swordplay&&!o.duelPacing)||
     (o.oneHero!==undefined&&typeof o.oneHero!=='boolean')||(o.oneHero&&!o.heroDraft)||
     (o.noCamps!==undefined&&typeof o.noCamps!=='boolean')||(o.noCamps&&!o.objectives)||
     (o.sharp!==undefined&&typeof o.sharp!=='boolean')||
     (o.quickStart!==undefined&&typeof o.quickStart!=='boolean')||
     (o.fieldV2!==undefined&&(typeof o.fieldV2!=='boolean'||o.fieldV2&&!o.direct))||
     (o.goldV2!==undefined&&(typeof o.goldV2!=='boolean'||o.goldV2&&!o.fieldV2))||
     (o.direct!==undefined&&typeof o.direct!=='boolean')||(o.direct&&o.gates)||
     (o.gates!==undefined&&typeof o.gates!=='boolean')||!(o.direct?/^\d+(,\d+){3}$/:o.gates?/^\d+(,\d+){13}$/:/^\d+(,\d+){9}$/).test(r.ending))return false;
  let tick=0;
  if(r.waves!==undefined&&(!Array.isArray(r.waves)||r.waves.length>3000||
    !r.waves.every((t,i)=>Number.isInteger(t)&&t>(r.waves[i-1]||0)&&t<=r.ticks)))return false;
  for(const c of r.log){
    if(!c||typeof c.type!=='string'||!Number.isInteger(c.tick)||c.tick<tick||c.tick>r.ticks||
      !o.humans.includes(c.commander??0))return false;
    tick=c.tick;
  }
  return true;
}
export function storeReplay(r,storage){
  if(!validRecording(r))return false;
  try{(storage??localStorage).setItem(KEY,JSON.stringify(r));return true;}catch{return false;}
}
export function lastReplay(storage){
  try{
    const data=JSON.parse((storage??localStorage).getItem(KEY));
    if(validRecording(data))return data;
  }catch{}
  return null;
}

export function playback(r){
  const fail=()=>{throw Error('The recorded orders no longer match this version of the game.');};
  if(!validRecording(r))fail();
  // Replays saved before the draft used paid Keep III heroes.
  const create=()=>teams({...r.setup,heroDraft:r.setup.heroDraft===true,gates:r.setup.gates===true,strongholds:r.setup.strongholds===true,objectives:r.setup.objectives===true,evolution:r.setup.evolution===true,battlePlans:r.setup.battlePlans===true,laneTraining:r.setup.laneTraining===true,duelPacing:r.setup.duelPacing===true,oneHero:r.setup.oneHero===true,noCamps:r.setup.noCamps===true,quickStart:r.setup.quickStart===true,swordplay:r.setup.swordplay===true,sharp:r.setup.sharp===true,direct:r.setup.direct===true,fieldV2:r.setup.fieldV2===true,goldV2:r.setup.goldV2===true});
  let game=create(),pos=0,view;
  const seat=r.seat??(r.east?3:0);
  const tick=()=>matchTick(game.state.muster);
  const orders=()=>{
    while(r.log[pos]?.tick===tick()){
      const cmd=r.log[pos++];
      if(!game.command(cmd,cmd.commander??0).ok)fail();
    }
  };
  orders();
  view=perspective(game.state,seat);
  // Keep a few recent checkpoints only for rewinding. Discard transient
  // presentation cues on long seeks. They must never fire a second time.
  const checkpoints=[];
  let bytes=0;
  function remember(){
    if(!tick()||tick()%1200||checkpoints.some(c=>c.tick===tick())||tick()===r.ticks)return;
    const json=game.serialize();
    checkpoints.push({tick:tick(),pos,json});bytes+=json.length;
    while(checkpoints.length>6||bytes>3000000)bytes-=checkpoints.shift().json.length;
  }
  function advance(target,deadline=Infinity){
    if(!Number.isFinite(target))fail();
    target=Math.max(0,Math.min(r.ticks,Math.floor(target)));
    const saved=checkpoints.reduce((best,c)=>c.tick<=target&&c.tick>(best?.tick||0)?c:best,null);
    if(target<tick()||saved&&saved.tick>tick()){
      game=saved?resume(saved.json):create();pos=saved?.pos||0;orders();
    }
    while(tick()<target){
      const next=Math.min(target,r.log[pos]?.tick??Infinity,tick()+10,tick()+1200-tick()%1200);
      game.update((next-tick())/10);
      if(tick()!==next)fail();
      orders();
      game.drainAudioEvents();
      if(tick()<target){takeBattleCues(game.state);takePerspectiveCasts(game.state);}
      remember();
      if(deadline!==Infinity&&performance.now()>=deadline)break;
    }
    view=perspective(game.state,seat);
    if(tick()===r.ticks&&ending(view)!==r.ending)fail();
    return view;
  }
  return {advance,get state(){return view;},get tick(){return tick();},duration:r.ticks,waves:r.waves};
}
