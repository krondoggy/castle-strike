import { teams, resume, matchTick } from './lineup.js';
import { createForecast } from './duel-forecast.js';
import { MAX_BATCH } from './duel-inputs.js';
import { perspective, perspectiveAudio } from './perspective.js';

// Public headline numbers. The static site reads them from the arena's origin.
export async function summary(host='') {
  const response=await fetch(host+'/api/arena?visitor='+visitorId(),{signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Object.assign(new Error('Arena unavailable.'),{status:response.status});
  return response.json();
}
let visitor;
function visitorId(){
  if(visitor)return visitor;
  try{visitor=sessionStorage.getItem('frontier-visitor');}catch{}
  if(!/^[a-f0-9]{32}$/.test(visitor||'')){
    visitor=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
    try{sessionStorage.setItem('frontier-visitor',visitor);}catch{}
  }
  return visitor;
}

// keepalive lets a last message finish while the page is closing.
export async function request(action, payload={}, keepalive=false) {
  const response=await fetch('/api/arena',{
    method:'POST',keepalive,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(5000),
  });
  const data=await response.json();
  if(!response.ok)throw Object.assign(new Error(data.error),{status:response.status});
  return data;
}

// Only the referee (host tab or ranked server) controls time and accepts
// orders. Replaying inputs keeps traffic independent of the unit count.
export function replica(initial){
  // Ranked vs AI reports one human seat and the AI tier's difficulty and edge.
  // After a server restart the battle starts from its saved state instead.
  const {teamSize,faction,opponentFaction,allies,rivals,seed,seat,humans=[0,3],difficulty,edge=0,direct=false,fieldV2=false,goldV2=false,base}=initial;
  const simulation=base?resume(base):teams({frontier:true,teamSize,faction,opponentFaction,allies,rivals,seed,humans,difficulty,edge,direct,fieldV2,goldV2});
  const source=simulation.state;
  const state=perspective(source,seat,true);
  let offset=base?initial.after:0;
  function advance(tick){
    while(matchTick(source.muster)<tick&&source.status==='playing'){
      simulation.update((tick-matchTick(source.muster))/10);
    }
    if(matchTick(source.muster)!==tick)throw Error('Battle clock out of sync.');
  }
  function sync(data){
    if(data.after!==offset||!Number.isSafeInteger(data.tick)||data.tick<matchTick(source.muster))throw Error('Battle orders out of sync.');
    for(const order of data.orders){
      if(!Number.isSafeInteger(order.tick)||order.tick>data.tick)throw Error('Invalid order tick.');
      advance(order.tick);
      if(!simulation.command(order.cmd,order.seat).ok)throw Error('Battle order out of sync.');
      offset++;
    }
    advance(data.tick);
    perspective(source,seat,true);
  }

  // Purchases and placements need immediate feedback. Use the same rules
  // on a private copy of this camp while the server processes the input.
  // Never speculate about resource deliveries, wave timing or combat.
  const camp=teams({frontier:true,direct:!!source.muster.direct,fieldV2:!!source.muster.fieldV2,goldV2:!!source.muster.goldV2,faction:state.faction,teamSize});
  function preview(cmd){
    const d=state.muster.interlude;
    if(d&&cmd.type!=='hero')return {ok:false,message:'The battlefield is paused.'};
    const m=camp.state.muster;
    m.tick=state.muster.tick;
    if(state.muster.turn)m.turn=state.muster.turn;
    camp.state.wave=state.wave;
    m.leaders[0]=structuredClone(state.muster.leaders[0]);
    if(cmd.type==='reward'){
      m.duels=structuredClone(state.muster.duels);
      camp.state.structures=structuredClone(state.structures);
    }
    // Defenses belong to the whole team. Check them against the live battle,
    // so an ally's purchase counts and a rejected one can be tried again.
    if(cmd.type==='fortify'){
      m.forts=structuredClone(state.muster.forts);
      camp.state.structures=structuredClone(state.structures);
    }
    const result=camp.command(cmd);
    if(result.ok){
      state.muster.leaders[0]=m.leaders[0];
      if(cmd.type==='reward')state.muster.duels=m.duels;
      if(cmd.type==='fortify')state.muster.forts=m.forts;
      state.gold=m.leaders[0].gold;
      state.muster.log.push(m.log.pop());
    }
    return result;
  }
  sync(initial);
  return {state,source,preview,sync,reset:()=>perspective(source,seat,true),get offset(){return offset;},
    drainAudioEvents:()=>perspectiveAudio(simulation.drainAudioEvents(),seat)};
}

// outdated(data) reports whether the server moved to other game code. It then
// reloads the page, and the battle continues in the new version.
export function liveMatch(initial,{fault,connection,done,send=request,outdated=()=>false}){
  const {seat,id,opponent}=initial;
  const game=replica(initial);
  // Only the detached view needs the poll cadence for interpolation.
  // The simulation still advances by whole ticks confirmed by the referee.
  const interval=send.interval||100;
  game.state.syncInterval=interval/1000;
  // Duels are played ahead of the referee, so a key press shows at once.
  const forecast=createForecast(game.source,seat);
  const showDuel=()=>{if(forecast.active)game.state.muster.interlude=forecast.duel;};
  const confirm=(data,ms)=>{forecast.confirm(data.inputs,ms);showDuel();};
  confirm(initial);
  const pending=[];
  let running=false,timer,offline=false,leaving=false,closing=false;
  // The referee holds the clock while the players read the instructions.
  // Count down from its last report between replies.
  let startsAt=0,closed=false,waiting=[];
  function holdUntil({pregame}){
    startsAt=pregame?performance.now()+pregame.left:0;
    closed=closing||!!pregame?.closed;
    waiting=pregame?.waiting||[];
  }
  holdUntil(initial);
  const match={
    online:true,friendly:!!initial.friendly,players:initial.players,solo:!!initial.solo,tier:initial.tier,seat,opponent,state:game.state,forecast,
    update(dt){forecast.update(dt);showDuel();},
    drainAudioEvents:game.drainAudioEvents,
    get pregame(){return {left:Math.max(0,startsAt-performance.now()),closed,waiting};},
    closePregame(){closing=closed=true;void pump();},
    command(cmd){
      if(startsAt>performance.now())return {ok:false,message:'The battle has not started yet.'};
      if(offline||leaving||match.result||pending.length>=12)return {ok:false,message:'Waiting for the battle to sync.'};
      if(cmd.type==='duel'){
        const result=forecast.command(cmd);
        if(result.ok){showDuel();void pump();}
        return result;
      }
      const result=game.preview(cmd);
      if(result.ok){pending.push(cmd);void pump();}
      return result;
    },
    resign(){leaving=true;void pump();},
  };
  function finish(data){
    match.result=data;
    if(data.winner!==null)game.state.status=(data.winner<3)===(seat<3)?'victory':'defeat';
    connection(false);
    done(data);
  }
  async function pump(){
    if(running||match.result)return;
    running=true;
    clearTimeout(timer);
    const start=performance.now();
    const action=leaving?'resign':closing?'begin':pending.length?'order':forecast.unsent().length?'duel':'sync';
    let data;
    try{
      data=await send(action,{id,after:game.offset,
        ...(action==='order'&&{cmd:pending[0]}),...(action==='duel'&&{inputs:forecast.unsent().slice(0,MAX_BATCH)})});
    }catch(error){
      if(error.status===401||error.status===404){
        finish({winner:null,reason:match.friendly?'Friend disconnected.':'The arena no longer has this battle. If it already ended, your result is on the leaderboard.'});
        return;
      }
      offline=!error.status||error.status>=500;
      if(!offline&&action==='begin')closing=false;
      connection(offline);
      // An interrupted POST may already have succeeded. Reconcile from
      // the last known offset instead of paying for the same hire twice.
      if(!offline&&action==='duel')forecast.drop();
      if(pending.length){
        pending.length=0;
        game.reset();showDuel();
        fault(offline?'Connection lost. Checking orders…':error.message);
      }
    }finally{
      running=false;
    }
    if(data&&outdated(data))return;
    if(data){
      if(offline){offline=false;connection(false);}
      if(action==='order')pending.shift();
      if(action==='begin')closing=false;
      holdUntil(data);
      try{game.sync(data);confirm(data,performance.now()-start);}
      catch{
        finish({winner:null,reason:match.friendly?'Battle out of sync. Create a new invite.':'Battle out of sync. Reopen Online play to reconnect.'});
        return;
      }
      if(data.phase==='cancelled'||data.phase==='finished'){finish(data);return;}
      if(pending.some(cmd=>!game.preview(cmd).ok)){
        pending.length=0;
        game.reset();showDuel();
        fault('Your camp changed. Check the formation and try again.');
      }
    }
    const delay=offline?1200:pending.length||forecast.unsent().length||leaving||closing?0:Math.max(0,interval-(performance.now()-start));
    timer=setTimeout(pump,delay);
  }
  // Let the initial WebGL scene finish building before starting the
  // request timeout. Shader compilation can block a cold tab for seconds.
  timer=setTimeout(pump,0);
  return match;
}
