import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume,WAVE} from '../skirmish/lineup.js';
import {perspective} from '../skirmish/perspective.js';
import {recording,playback,validRecording} from '../skirmish/replay.js';
// These checks count exact waves on the original clock, which older saves and
// replays still use. quick-start.test.mjs covers the 30-second first wave.

// Two human seats, one normal economy and no direct edits to game state.
// Delay the first formation until the warning, then respond to the second
// announcement by moving the same four recruits to the opposite wing.
function order(g,cmd,seat=0){
  const result=g.command(cmd,seat);
  assert.ok(result.ok,result.message);
}
function advance(g,tick){
  const m=g.state.muster;
  while(m.tick<tick){
    const previous=m.tick;
    g.update(Math.min(30,(tick-previous)/10));
    assert.ok(m.tick>previous,'The battle must still be running');
  }
  assert.equal(m.tick,tick);
}
const files=[[9,'footman'],[4,'archer'],[19,'footman'],[14,'archer']];
function formation(objectives=true,noCamps=true){
  const g=teams({quickStart:false,frontier:true,teamSize:1,humans:[0,3],faction:'alliance',
    opponentFaction:'horde',seed:590,heroDraft:false,objectives,noCamps});
  for(const i of [0,3])for(const job of ['gold','lumber'])order(g,{type:'hire',job},i);
  advance(g,9*WAVE);
  for(const [slot,id] of files)order(g,{type:'recruit',slot,id});
  return g;
}
function turnSouth(g){
  advance(g,14*WAVE);
  for(const [slot] of files)order(g,{type:'move',slot,to:slot+80});
}
function capture(g,wave,done){
  const m=g.state.muster;
  if(m.tick<wave*WAVE)advance(g,wave*WAVE);
  while(m.tick<(wave+2)*WAVE&&!done(m.objective)&&g.state.status==='playing')g.update(.1);
  assert.ok(done(m.objective),'Expected objective state on wave '+wave);
  return m.tick;
}
const rewarded=o=>o?.phase==='won';
const partial=o=>o?.phase==='active'&&o.progress>0&&o.progress<1;
const view=(g,seat)=>perspective(g.state,seat,true);
const signature=s=>({
  tick:s.muster.tick,objective:s.muster.objective,history:s.muster.objectiveHistory,
  structures:s.structures.map(b=>[b.id,b.hp]),
  units:s.units.map(u=>[u.id,u.x,u.z,u.team,u.hp,u.damage,u.blessed,u.prize,u.prizeWave,u.summonedBy]),
});

test('A real shrine reward and two mercenaries from an older battle survive saves before, during and after capture',()=>{
  const g=formation(true,false),m=g.state.muster;
  assert.equal(m.objective.phase,'warning');
  assert.equal(m.objective.side,'north');
  const warning=resume(g.serialize());
  const victory=capture(g,10,rewarded);
  assert.equal(capture(warning,10,rewarded),victory);
  assert.ok(warning.serialize()===g.serialize());
  assert.equal(m.objective.winner,'player');
  const next=Math.floor(victory/WAVE)+1;
  advance(g,next*WAVE);
  const blessed=g.state.units.filter(u=>u.blessed===next);
  assert.equal(blessed.length,files.length);
  for(const u of blessed){
    const prior=g.state.units.find(v=>v.slot===u.slot&&!v.blessed&&v.team===u.team);
    assert.ok(prior);
    assert.equal(u.damage,Math.round(prior.damage*1.1));
  }
  turnSouth(g);
  assert.equal(m.objective.side,'south');
  capture(g,15,partial);
  const fighting=resume(g.serialize());
  const end=capture(g,15,rewarded);
  assert.equal(capture(fighting,15,rewarded),end);
  assert.ok(g.serialize()===fighting.serialize());
  const hired=g.state.units.filter(u=>u.prize==='camp');
  assert.equal(hired.length,2);
  assert.ok(hired.every(u=>u.prizeWave===15&&u.team==='player'&&u.summonedBy==='player-castle'));
  const after=resume(g.serialize());
  for(const copy of [g,after])advance(copy,end+40);
  assert.ok(after.serialize()===g.serialize());
  assert.deepEqual(after.state.units.filter(u=>u.prize).map(u=>u.id),hired.map(u=>u.id));
});

test('East and west can rewind an older battle from a camp reward through live combat and the first warning',()=>{
  const g=formation(true,false);
  turnSouth(g);
  const hit=capture(g,15,partial);
  const partialWest=structuredClone(signature(view(g,0))),partialEast=structuredClone(signature(view(g,3)));
  assert.equal(partialEast.objective.side,'south');
  assert.equal(partialEast.objective.progress,-partialWest.objective.progress);
  assert.equal(partialEast.objective.hp,partialWest.objective.hp);
  assert.equal(partialEast.objective.enemyDamage,partialWest.objective.playerDamage);
  assert.equal(partialEast.objective.playerDamage,0);
  const end=capture(g,15,rewarded);
  for(const seat of [0,3]){
    const state=view(g,seat),winner=seat===3?'enemy':'player';
    const tape=recording({state,online:true,seat});
    assert.ok(validRecording(tape));
    assert.equal(tape.setup.objectives,true);
    assert.equal(tape.setup.noCamps,undefined);
    const film=playback(tape);
    assert.deepEqual(signature(film.advance(end)),signature(state));
    assert.deepEqual(film.state.muster.objectiveHistory.map(e=>e.winner),[winner,winner]);
    for(const u of film.state.units.filter(u=>u.prize)){
      assert.equal(u.team,winner);
      assert.equal(u.summonedBy,winner+'-castle');
      assert.equal(u.commander,seat);
    }
    assert.deepEqual(signature(film.advance(hit)),seat===3?partialEast:partialWest);
    assert.equal(film.advance(9*WAVE).muster.objective.phase,'warning');
    assert.equal(film.advance(0).muster.objective,undefined);
    assert.deepEqual(signature(film.advance(end)),signature(state));
  }
});

test('Two AI teammates respond identically to a public warning across a 2v2 checkpoint',()=>{
  const g=teams({quickStart:false,frontier:true,seed:923,humans:[0,3],opponentFaction:'horde',teamSize:2,difficulty:'hard',edge:2});
  for(const seat of [0,3])order(g,{type:'hire',job:'gold'},seat);
  while(g.state.wave<9&&g.state.status==='playing')g.update(1);
  assert.equal(g.state.muster.objective.phase,'warning');
  const atWarning=resume(g.serialize());
  for(const game of [g,atWarning])advance(game,12*WAVE);
  assert.ok(atWarning.serialize()===g.serialize());
  assert.equal(g.state.muster.objectiveHistory[0].kind,'shrine');
  const tape=recording(g),film=playback(tape);
  for(const t of [tape.ticks,9*WAVE,tape.ticks]){
    const result=film.advance(t);
    if(t===tape.ticks)assert.deepEqual(signature(result),signature(g.state));
    else assert.equal(result.muster.objective.phase,'warning');
  }
});

test('Older stronghold saves and replay headers keep objectives disabled through both sites',()=>{
  const g=formation(false);
  const copy=resume(g.serialize());
  for(const game of [g,copy]){
    turnSouth(game);
    advance(game,17*WAVE);
    assert.equal(game.state.muster.objectives,undefined);
    assert.equal(game.state.muster.objectiveHistory,undefined);
    assert.ok(game.state.units.every(u=>!u.blessed&&!u.prize));
  }
  assert.ok(copy.serialize()===g.serialize());
  const tape=recording(g);
  assert.equal(tape.setup.objectives,false);
  delete tape.setup.objectives;
  const film=playback(tape);
  for(const n of [9,10,11,14,15,16])assert.equal(film.advance(n*WAVE).muster.objective,undefined);
  assert.deepEqual(signature(film.advance(tape.ticks)),signature(g.state));
});

test('A new battle records its camp-free rotation, and the replay captures the same mine',()=>{
  const g=formation();
  turnSouth(g);
  const end=capture(g,15,rewarded);
  assert.equal(g.state.muster.objective.kind,'mine');
  assert.ok(g.state.units.every(u=>!u.prize));
  const tape=recording(g);
  assert.equal(tape.setup.noCamps,true);
  assert.deepEqual(signature(playback(tape).advance(end)),signature(g.state));
  assert.equal(validRecording({...tape,setup:{...tape.setup,noCamps:'no'}}),false);
});
