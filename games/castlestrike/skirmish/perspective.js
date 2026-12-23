import { takeCasts } from './specials.js';
import { drainBattleCues } from './battle-cues.js';
import { mirrorDuel } from './duel-combat.js';

// Both clients run the same simulation, including targeting tie breaks and
// spawn order. Only the view changes. The eastern captain also edits a camp
// facing right: formation points and worker routes are already local to it.
const eastViews=new WeakMap(), westViews=new WeakMap(), originals=new WeakMap();
const otherTeam=t=>t==='player'?'enemy':t==='enemy'?'player':t;
const otherSeat=i=>i<3?i+3:i-3;
const swapTeams=t=>({player:t.enemy,enemy:t.player});
const swapHalves=list=>list.slice(list.length/2).concat(list.slice(0,list.length/2));
const otherId=id=>id?.startsWith('player-')?'enemy-'+id.slice(7):
  id?.startsWith('enemy-')?'player-'+id.slice(6):id;
const pose=p=>p&&{...p,targetId:otherId(p.targetId)};
const source=e=>({...e,team:otherTeam(e.team),sourceId:otherId(e.sourceId)});
const event=e=>({...source(e),targetId:otherId(e.targetId)});
const attack=e=>({...event(e),x:-e.x,tx:-e.tx});
const fort=b=>({...b,id:otherId(b.id),team:otherTeam(b.team),x:-b.x,attackPose:pose(b.attackPose)});
function fighter(u){
  const unit={...u,x:-u.x,heading:-u.heading,commander:otherSeat(u.commander),team:otherTeam(u.team),
    targetId:otherId(u.targetId),summonedBy:otherId(u.summonedBy),attackPose:pose(u.attackPose),poisonTeam:otherTeam(u.poisonTeam)};
  if(u.shieldSource)unit.shieldSource={id:otherId(u.shieldSource.id),team:otherTeam(u.shieldSource.team)};
  for(const key of ['poisons','slows','armorBreaks'])if(u[key]?.length)unit[key]=u[key].map(source);
  return unit;
}

function mirrorLedger(ledger){
  const sources={};
  for(const id in ledger.sources){
    const record=ledger.sources[id];
    sources[id]={...record,i:otherSeat(record.i)};
  }
  return {...ledger,sources,rows:swapHalves(ledger.rows),
    timeline:ledger.timeline.map(e=>e.kind?{...e,team:otherTeam(e.team)}:
      {...e,west:e.east,east:e.west,...(e.sides?{sides:swapHalves(e.sides)}:{})})};
}

// The full rolling event window can be large and the HUD needs only totals.
function mirrorTelemetry(t){
  return {window:t.window,summary:swapTeams(t.summary),damageByUnit:swapTeams(t.damageByUnit),
    get events(){return t.events.map(event);}};
}

// The formation HUD compares the latest order by identity. Append only new
// orders, rebuilding if the engine has trimmed its history.
const histories=new WeakMap();
function mirrorLog(log){
  let previous=histories.get(log);
  if(!previous||previous.first!==log[0]){
    previous={first:log[0],entries:[]};
    histories.set(log,previous);
  }
  for(let i=previous.entries.length;i<log.length;i++){
    previous.entries.push({...log[i],commander:otherSeat(log[i].commander??0)});
  }
  return previous.entries.slice();
}

// Refresh after advancing or issuing a command. Keep a stable root for the
// motion interpolator. Previews can replace a leader on the view without
// changing the canonical array. Leader records themselves stay read-only.
export function perspective(s,seat,displayCopy=false){
  if(seat!==3&&!displayCopy)return s;
  const views=seat===3?eastViews:westViews;
  let view=views.get(s);
  if(!view){
    view={};
    views.set(s,view);
    originals.set(view,s);
  }
  const m=s.muster;
  if(seat!==3)return Object.assign(view,s,{muster:{...m,leaders:m.leaders.slice(),log:m.log.slice()}});
  const ledger=mirrorLedger(m.ledger);
  const muster={...m,leaders:swapHalves(m.leaders),ledger,log:mirrorLog(m.log)};
  if(m.forts)muster.forts=swapTeams(m.forts);
  if(m.thickets)muster.thickets=m.thickets.map(p=>({...p,x:-p.x,team:otherTeam(p.team),commander:otherSeat(p.commander)}));
  if(m.objective){
    const o=m.objective;
    muster.objective={...o,progress:-o.progress,playerDamage:o.enemyDamage,enemyDamage:o.playerDamage,
      ...(o.winner?{winner:otherTeam(o.winner)}:{})};
  }
  if(m.objectiveHistory)muster.objectiveHistory=m.objectiveHistory.map(e=>({...e,winner:otherTeam(e.winner)}));
  if(m.interlude?.kind==='duel')muster.interlude=mirrorDuel(m.interlude);
  if(m.duels)muster.duels=m.duels.map(d=>({...d,winner:otherTeam(d.winner)}));
  if(m.humans)muster.humans=m.humans.map(otherSeat).sort((a,b)=>a-b);
  return Object.assign(view,s,{
    muster,faction:s.enemyFaction,enemyFaction:s.faction,control:-s.control,
    ...(s.scenario?{scenario:{...s.scenario,controlSeconds:swapTeams(s.scenario.controlSeconds),
      finishReason:otherId(s.scenario.finishReason)}}:{}),
    telemetry:mirrorTelemetry(s.telemetry),
    status:s.status==='victory'?'defeat':s.status==='defeat'?'victory':s.status,
    gold:s.enemy.gold,enemy:{...s.enemy,gold:s.gold,goldEarned:s.stats.goldEarned},
    stats:{...s.stats,kills:s.stats.losses,losses:s.stats.kills,goldEarned:s.enemy.goldEarned,
      damage:ledger.rows.slice(0,3).reduce((total,row)=>total+row.damage,0)},
    structures:swapHalves(s.structures).map(fort),units:s.units.map(fighter),
    pendingAttacks:s.pendingAttacks.map(attack),projectiles:s.projectiles.map(attack),effects:s.effects.map(attack),
  });
}

export function perspectiveAudio(events,seat){
  return seat===3?events.map(e=>({...event(e),x:-e.x})):events;
}

// Ability cues live outside game state. Drain each once, at render time.
const point=p=>({...p,x:-p.x});
const mirrorPoint=p=>({...point(p),team:otherTeam(p.team),id:otherId(p.id)});
export function takeBattleCues(view){
  const original=originals.get(view);
  const list=drainBattleCues(original||view);
  if(!original||westViews.get(original)===view)return list;
  return list.map(c=>({...c,source:mirrorPoint(c.source),targets:c.targets.map(mirrorPoint)}));
}
export function takePerspectiveCasts(view){
  const original=originals.get(view);
  if(!original)return takeCasts(view);
  if(westViews.get(original)===view)return takeCasts(original);
  return takeCasts(original).map(c=>({...c,source:point(c.source),
    targets:c.targets.map(point),allies:c.allies.map(point)}));
}
