import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume} from '../skirmish/lineup.js';
import {TROOPS} from '../skirmish/armies.js';
import {recording,playback,validRecording,lastReplay,storeReplay} from '../skirmish/replay.js';
import {unitPerformance,intervals} from '../skirmish/chronicle.js';
import {waveTotals} from '../skirmish/ledger.js';
import {perspective} from '../skirmish/perspective.js';
import {challengeOptions} from '../skirmish/campaign.js';
import {queueFormation} from '../skirmish/formation-library.js';

const match=opts=>teams({frontier:true,teamSize:1,...opts});
function order(g,cmd,i=0){
  const result=g.command(cmd,i);
  assert.ok(result.ok,result.message);
}
function recruit(g,i=0){
  order(g,{type:'recruit',slot:49,id:TROOPS[g.state.muster.leaders[i].faction][0].id},i);
}
function compare(a,b){
  assert.equal(a.status,b.status);
  assert.equal(a.seed,b.seed);
  assert.equal(a.muster.tick,b.muster.tick);
  assert.deepEqual(a.structures.map(t=>t.hp),b.structures.map(t=>t.hp));
  assert.deepEqual(a.units.map(u=>[u.id,u.hp,u.x,u.z]),b.units.map(u=>[u.id,u.hp,u.x,u.z]));
  assert.deepEqual(a.muster.ledger,b.muster.ledger);
}

test('A full battle replays to the same castle fall after seeking backwards and reopening the archive',()=>{
  const g=match({difficulty:'hard'});
  recruit(g);
  order(g,{type:'recruit',slot:44,id:'archer'});
  for(let i=0;i<30&&g.state.status==='playing';i++)g.update(60);
  assert.equal(g.state.status,'defeat');
  const db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
  assert.ok(storeReplay(recording(g),storage));
  const tape=lastReplay(storage),film=playback(tape);
  const original=g.serialize();
  assert.ok(film.advance(tape.ticks,0).muster.tick<tape.ticks);
  compare(film.advance(tape.ticks),g.state);
  assert.equal(film.advance(1250).muster.tick,1250);
  assert.equal(film.advance(0).wave,0);
  compare(film.advance(tape.ticks),g.state);
  assert.equal(g.serialize(),original);
  const waves=intervals(g.state),totals=waveTotals(g.state);
  assert.equal(waves.length,g.state.wave);
  assert.equal(waves.at(-1).falls.at(-1).kind,'castle');
  for(const i of [0,1])for(const key of ['damage','healing','absorbed','kills']){
    const sum=waves.reduce((n,r)=>n+r.sides[i][key],0);
    assert.ok(Math.abs(sum-totals[i][key])<.001,key);
  }
});

test('Custom allies, opposing factions, council requests and paid auto-build orders replay across a save',()=>{
  const g=match({teamSize:3,allies:['','grove'],rivals:['undead','horde','storm']});
  order(g,{type:'request',id:'siege',seat:1});
  order(g,{type:'hire',job:'gold'});
  queueFormation(g.state,{version:1,name:'Guards',faction:'alliance',troops:[
    {slot:18,id:'footman',rank:1},{slot:15,id:'archer',rank:1}]});
  g.update(40);
  const loaded=resume(g.serialize());
  assert.equal(loaded.state.muster.log.filter(c=>c.type==='recruit').length,2);
  order(loaded,{type:'move',slot:18,to:20});
  for(let i=0;i<4;i++)loaded.update(55);
  const tape=recording(loaded);
  assert.equal(JSON.stringify(tape).includes('Guards'),false);
  compare(playback(tape).advance(tape.ticks),loaded.state);
  assert.deepEqual(intervals(loaded.state).slice(0,4).map(r=>r.pair),[0,1,2,0]);
});

test('The eastern captain sees a mirrored ledger and replay from the original two-player orders',()=>{
  const g=match({teamSize:2,humans:[0,3],opponentFaction:'undead'});
  recruit(g);g.update(2.6);recruit(g,3);
  g.update(60);g.update(60);g.update(13.2);
  const state=perspective(g.state,3,true);
  const tape=recording({state,online:true,seat:3});
  assert.deepEqual(tape.log.map(c=>c.commander),[0,3]);
  assert.deepEqual(intervals(state)[0].sides[0],intervals(g.state)[0].sides[1]);
  compare(playback(tape).advance(tape.ticks),state);
});

test('A chosen Emperor rival retains its doctrine, seed and difficulty in playback',()=>{
  const g=teams(challengeOptions('oath',5,5,'storm'));
  g.state.muster.campaign=5;
  recruit(g);
  g.update(60);g.update(60);
  const tape=recording(g);
  assert.equal(tape.setup.opponentFaction,'storm');
  compare(playback(tape).advance(tape.ticks),g.state);
});

test('Return uses actual payments and refunds, with missing legacy values kept separate from zero',()=>{
  const g=match(),s=g.state,l=s.muster.leaders[0],row=s.muster.ledger.rows[0];
  l.gold=s.gold=6000;l.lumber=1000;
  recruit(g);order(g,{type:'upgrade',slot:49});
  g.update(35);
  order(g,{type:'sell',slot:49});
  const net=row.spent;
  assert.ok(net>0);
  assert.equal(row.investment.footman,net);
  g.update(60);
  const [unit]=unitPerformance(row);
  assert.equal(unit.sent,1);
  assert.ok(unit.points>0);
  assert.equal(unit.efficiency,100*unit.points/net);
  row.investment.footman=-1;
  assert.throws(()=>resume(g.serialize()));
  delete row.investment;
  s.muster.ledger.timeline[0].sides[0].sent=-1;
  assert.throws(()=>resume(g.serialize()));
  delete s.muster.ledger.timeline[0].sides;
  const old=resume(g.serialize()).state;
  assert.equal(unitPerformance(old.muster.ledger.rows[0])[0].efficiency,null);
  assert.equal(intervals(old)[0].sides[0].healing,null);
});

test('Practice, incomplete histories, invalid orders and unavailable storage never replace a valid replay',()=>{
  const g=match();
  assert.equal(recording(g),null);
  recruit(g);g.update(10);
  const tape=recording(g);
  assert.ok(validRecording(tape));
  assert.equal(storeReplay(tape,{setItem(){throw Error('Full');}}),false);
  assert.equal(lastReplay({getItem:()=>'{'}),null);
  assert.equal(validRecording({...tape,log:[{type:'keep',tick:101}]}),false);
  assert.throws(()=>playback({...tape,log:[{type:'keep',tick:0}]}));
  assert.equal(validRecording({...tape,setup:{...tape.setup,humans:[0,0]}}),false);
  assert.equal(validRecording({...tape,setup:{...tape.setup,rivals:['missing']}}),false);
  assert.throws(()=>playback({...tape,ending:'0,0,0,0,0,0,0,0,0,0'}).advance(tape.ticks));
  g.state.muster.practice='Practice';
  assert.equal(recording(g),null);
  delete g.state.muster.practice;
  g.state.muster.logTruncated=true;
  assert.equal(recording(g),null);
});
