import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume,WAVE,PICK_TICKS,matchTick} from '../skirmish/lineup.js';
import {CAPACITY} from '../skirmish/board.js';
import {MAX_HOUSES,population,populationLimit} from '../skirmish/frontier.js';
import {practiceBattle} from '../skirmish/formation-library.js';
import {XP_THRESHOLDS,ULTIMATE_LEVEL,ULTIMATE_TIER} from '../skirmish/lane-training.js';
import {RECOVERY} from '../skirmish/duel-skills.js';
// These checks count exact waves on the original clock, which older saves and
// replays still use. quick-start.test.mjs covers the 30-second first wave.

const pick=id=>({type:'hero',id});
const recruit=(slot,id='footman')=>({type:'recruit',slot,id});
const duel=(action,x,z)=>({type:'duel',action,x,z});
const threeAside=()=>teams({quickStart:false,frontier:true,teamSize:3,seed:111,humans:[0,1,2,3,4,5],
  faction:'alliance',opponentFaction:'alliance',allies:['storm','horde']});
function order(g,cmd,seat=0){
  const result=g.command(cmd,seat);
  assert.ok(result.ok,result.message);
}
function advance(g,ticks){
  // update() caps long frames. Step through the real economy and combat.
  for(;ticks>0;ticks-=WAVE)g.update(Math.min(ticks,WAVE)/10);
}
function restore(g){
  const save=g.serialize(),copy=resume(save);
  assert.ok(copy.serialize()===save,'Resume must preserve the complete snapshot');
  return copy;
}
function lane(g){
  const snapshot=JSON.parse(g.serialize());
  delete snapshot.accumulator;
  const m=snapshot.muster;
  delete m.interlude;
  delete m.breakTicks;
  delete m.log;
  delete m.duels;
  return snapshot;
}

test('Wave five freezes combat, workers and AI for exactly 20 seconds, even across a save',()=>{
  const g=teams({quickStart:false,frontier:true,teamSize:1,seed:123,opponentFaction:'storm'});
  order(g,{type:'hire',job:'gold'});
  order(g,{type:'hire',job:'lumber'});
  order(g,recruit(35));
  advance(g,5*WAVE-1);
  assert.equal(g.command(pick('aurelia')).ok,false);
  advance(g,1);
  const m=g.state.muster;
  assert.equal(PICK_TICKS,200);
  assert.deepEqual(m.interlude,{kind:'pick',wave:5,tick:0,duration:PICK_TICKS});
  assert.ok(g.state.units.length&&m.leaders[3].heroChoice);
  const frozen=lane(g);
  assert.equal(g.command({type:'hire',job:'gold'}).ok,false);
  advance(g,83);
  const restored=restore(g);
  const invalid=JSON.parse(g.serialize());
  invalid.muster.interlude.tick=PICK_TICKS;
  assert.throws(()=>resume(JSON.stringify(invalid)));
  for(const game of [g,restored]){
    const {muster:m}=game.state;
    advance(game,PICK_TICKS-83-1);
    assert.equal(m.interlude.tick,199);
    assert.equal(m.leaders[0].heroChoice,undefined);
    assert.deepEqual(lane(game),frozen);
    advance(game,1);
    assert.equal(m.interlude,undefined);
    assert.equal(m.tick,5*WAVE);
    assert.equal(matchTick(m),5*WAVE+PICK_TICKS);
    assert.equal(m.leaders[0].heroChoice,'paladin');
    assert.equal(game.command(pick('aurelia')).ok,false);
    advance(game,1);
    assert.equal(m.tick,5*WAVE+1);
  }
  assert.ok(g.serialize()===restored.serialize());
});

test('A full Keep I formation keeps every paid troop and deploys its free hero from reserve',()=>{
  const g=threeAside(),l=g.state.muster.leaders[0];
  // Seat zero last marched on wave four. Fill its yard before the draft.
  advance(g,4*WAVE);
  g.state.gold=l.gold=25000;l.lumber=5000;
  for(let n=l.houses;n<MAX_HOUSES;n++)order(g,{type:'house'});
  for(let slot=0;slot<CAPACITY;slot++)order(g,recruit(slot));
  advance(g,WAVE);
  assert.equal(l.keep,1);
  assert.equal(population(l),populationLimit(l));
  const funds=[l.gold,l.lumber],army=structuredClone(l.slots);
  order(g,pick('aurelia'));
  assert.deepEqual([l.gold,l.lumber],funds);
  assert.deepEqual(l.slots,army);
  assert.deepEqual(l.heroReserve,{id:'aurelia',rank:1});
  assert.equal(population(l),CAPACITY);
  const copy=restore(g),leader=copy.state.muster.leaders[0];
  advance(copy,PICK_TICKS+2*WAVE-1);
  assert.equal(copy.state.wave,6);
  assert.equal(copy.state.units.some(u=>u.commander===0),false);
  advance(copy,1);
  const deployed=copy.state.units.filter(u=>u.commander===0);
  assert.equal(deployed.length,CAPACITY+1);
  assert.equal(deployed.filter(u=>u.unitId==='footman').length,CAPACITY);
  assert.equal(deployed.find(u=>u.unitId==='aurelia').heroStage,1);
  assert.equal(leader.lastMarch.troops.length,CAPACITY+1);
  assert.equal(leader.heroReserve.service.marches,1);
  const after=restore(copy),captain=after.state.muster.leaders[0];
  order(after,{type:'sell',slot:43});
  assert.equal(captain.heroReserve,undefined);
  assert.deepEqual(captain.slots[43],leader.heroReserve);
  assert.equal(population(captain),CAPACITY-1);
  assert.equal(after.command({type:'sell',slot:43}).ok,false);
  restore(after);
});

test('3v3 duels at waves 20 and 30 preserve active casts, lane state and both clocks through resume',()=>{
  let g=threeAside();
  advance(g,5*WAVE);
  for(const seat of [0,3])order(g,pick('aurelia'),seat);
  advance(g,PICK_TICKS);
  // Start the first march at level five so all lane copies share the
  // correct stats, then choose a real ultimate before entering the duel.
  g.state.muster.leaders[0].heroXp=XP_THRESHOLDS[ULTIMATE_LEVEL-1];
  let breaks=PICK_TICKS;
  const results=[];
  for(const wave of [20,30]){
    const m=g.state.muster;
    advance(g,wave*WAVE-m.tick-1);
    if(wave===20)order(g,{type:'learn',tier:ULTIMATE_TIER,choice:1});
    assert.equal(m.interlude,undefined);
    assert.equal(matchTick(m),wave*WAVE+breaks-1);
    advance(g,1);
    const d=m.interlude,frozen=lane(g);
    assert.deepEqual([d.kind,d.wave,d.tick],['duel',wave,0]);
    assert.deepEqual(d.fighters.map(f=>[f.seat,f.unitId]),m.leaders.map((l,i)=>[i,l.heroChoice]));
    assert.equal(d.fighters[0].ultimateLocked,undefined);
    assert.equal(d.fighters[3].ultimateLocked,true);
    assert.equal(g.command(recruit(22)).ok,false);
    order(g,duel('move',-4,0));
    advance(g,d.start);
    order(g,duel('q',9,0));
    assert.equal(g.command(duel('w',9,0)).ok,false);
    order(g,duel('dash',3,-2));
    assert.ok(d.shots.length&&d.fighters[0].cd.dash);
    assert.equal(m.log.at(-1).tick,wave*WAVE+breaks+d.start);
    advance(g,RECOVERY);
    order(g,duel('w',9,0));
    advance(g,RECOVERY);
    order(g,duel('e',8,-1));
    assert.ok(d.zones.length);
    assert.equal(g.command(duel('r',8,0)).ok,false);
    advance(g,d.fighters[0].cd.r);
    order(g,duel('r',8,0));
    assert.ok(d.zones.some(z=>z.action==='r'));
    const restored=restore(g);
    for(const game of [g,restored]){
      const muster=game.state.muster;
      advance(game,d.duration-muster.interlude.tick-1);
      assert.equal(muster.interlude.tick,d.duration-1);
      assert.ok(muster.interlude.winner);
      assert.deepEqual(lane(game),frozen);
      advance(game,1);
      assert.equal(muster.interlude,undefined);
      assert.deepEqual(lane(game),frozen);
    }
    breaks+=d.duration;
    results.push({wave,winner:d.winner});
    assert.deepEqual(m.duels,results);
    assert.equal(matchTick(m),wave*WAVE+breaks);
    assert.ok(g.serialize()===restored.serialize());
    g=restore(restored);
    advance(g,1);
    assert.equal(g.state.muster.tick,wave*WAVE+1);
  }
});

function uninterrupted(g){
  const restored=restore(g),m=restored.state.muster;
  for(const wave of [5,20]){
    advance(restored,wave*WAVE-m.tick);
    assert.equal(restored.state.wave,wave);
    assert.equal(m.interlude,undefined);
    assert.equal(m.breakTicks,undefined);
    assert.equal(m.duels,undefined);
  }
  restore(restored);
}

test('Legacy saves keep purchased heroes and skip draft and duel rounds',()=>{
  const g=teams({quickStart:false,frontier:true,teamSize:1,heroDraft:false,opponentFaction:'alliance',humans:[0,3]});
  for(const seat of [0,3]){
    const l=g.state.muster.leaders[seat];
    l.gold=9000;l.lumber=2000;
    order(g,{type:'keep'},seat);
    order(g,{type:'keep'},seat);
    order(g,recruit(43,'paladin'),seat);
  }
  assert.equal(g.state.muster.heroDraft,undefined);
  assert.equal(g.command(pick('aurelia')).ok,false);
  uninterrupted(g);
});

test('Practice accepts an immediate free choice and honors the saved opponent hero without breaks',()=>{
  const plan={version:1,name:'Bridge drill',faction:'alliance',troops:[{id:'aurelia',slot:43,rank:1}]};
  const g=practiceBattle(teams,'alliance',plan);
  const [player,,,enemy]=g.state.muster.leaders;
  assert.equal(enemy.slots[43].id,'aurelia');
  assert.equal(enemy.heroChoice,'aurelia');
  assert.equal(g.state.wave,0);
  const gold=player.gold;
  order(g,pick('aurelia'));
  assert.equal(player.gold,gold);
  assert.equal(g.command(pick('aurelia')).ok,false);
  // Practice starts at Keep III, so all three heroes are free to try.
  for(const id of ['cassian','bryn'])order(g,pick(id));
  assert.equal(player.gold,gold);
  assert.equal(g.command(pick('lucan')).ok,false);
  uninterrupted(g);
});
