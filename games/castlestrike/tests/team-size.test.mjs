import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, teamSize, activeSeats, nextPair, timeToTurn, earnings } from '../skirmish/lineup.js';

const mine={type:'hire',job:'gold'};
const recruit=(id='footman')=>({type:'recruit',id,slot:5});
const rosters=[[0,3],[0,1,3,4],[0,1,2,3,4,5]];

for(const size of [1,2,3]){
  test(size+'v'+size+' rotates real pairs after 30s, then every 35s and leaves all other seats idle',()=>{
    const game=teams({frontier:true,teamSize:size,allies:['grove','oath']});
    const s=game.state,m=s.muster;
    assert.equal(teamSize(s),size);
    assert.deepEqual(activeSeats(s),rosters[size-1]);
    assert.deepEqual(m.picks,['grove','oath'].map((f,i)=>i+1<size?f:''));
    assert.ok(game.command(recruit()).ok);
    const initial=structuredClone(m.leaders);
    s.control=1;
    for(let wave=1;wave<=size+1;wave++){
      const seat=(wave-1)%size;
      assert.equal(nextPair(s),seat);
      const wait=wave===1?30:35;
      assert.equal(timeToTurn(s,seat),wait);
      assert.equal(timeToTurn(s,seat+3),wait);
      game.update(wait);
      assert.equal(s.wave,wave);
      for(const i of [seat,seat+3]){
        assert.equal(m.leaders[i].lastMarch.wave,wave);
        assert.ok(m.leaders[i].lastMarch.troops.length);
        assert.equal(timeToTurn(s,i),35*size);
      }
    }
    assert.equal(m.leaders[0].sent,2);
    assert.ok(m.ledger.rows[0].earned>=4);
    for(const [i,l] of m.leaders.entries()){
      if(activeSeats(s).includes(i))assert.ok(l.sent>0);
      else {
        assert.deepEqual(l,initial[i]);
        assert.equal(earnings(s,i,1),0);
        assert.equal(m.ledger.rows[i].earned,0);
        assert.equal(m.ledger.rows[i].march,null);
        assert.equal(timeToTurn(s,i),Infinity);
      }
    }
    const restored=resume(game.serialize());
    game.update(35);
    restored.update(35);
    assert.equal(restored.serialize(),game.serialize());
  });
}

test('Online captains issue independent orders on one replayable clock',()=>{
  const options={frontier:true,teamSize:2,humans:[0,3],opponentFaction:'horde',difficulty:'hard'};
  const game=teams(options),s=game.state,m=s.muster;
  game.update(4);
  assert.equal(s.gold,300);
  assert.equal(s.enemy.gold,300);
  assert.equal(m.leaders[1].aiAt,m.leaders[4].aiAt);
  for(const i of [1,2,4,5,-1,'3',6])assert.equal(game.command(mine,i).ok,false);
  assert.equal(game.command(recruit(),3).ok,false);
  assert.equal(m.log.length,0);
  assert.ok(game.command({...mine,commander:3}).ok);
  assert.equal(s.gold,225);
  assert.equal(s.enemy.gold,300);
  assert.ok(game.command(recruit('grunt'),3).ok);
  assert.ok(game.command(recruit()).ok);
  game.update(31);
  assert.equal(m.leaders[0].lastMarch.troops[0].id,'footman');
  assert.equal(m.leaders[3].lastMarch.troops[0].id,'grunt');
  assert.ok(game.command({type:'sell',slot:5},3).ok);
  assert.equal(m.leaders[3].lastMarch.troops[0].id,'grunt');
  assert.ok(m.leaders[0].slots[5]);
  assert.deepEqual(m.log.map(entry=>entry.commander),[0,3,0,3]);
  const replay=teams(options);
  for(const entry of m.log){
    replay.update((entry.tick-replay.state.muster.tick)/10);
    assert.ok(replay.command(entry,entry.commander).ok);
  }
  assert.equal(replay.serialize(),game.serialize());
});

test('Identical faction choices and human allies survive a saved battle',()=>{
  const game=teams({frontier:true,teamSize:2,humans:[0,1,3,4],opponentFaction:'alliance'});
  for(const i of [0,3])assert.ok(game.command(recruit(),i).ok);
  game.update(50);
  const restored=resume(game.serialize());
  assert.equal(restored.state.faction,restored.state.enemyFaction);
  assert.ok(restored.command(mine,4).ok);
  restored.update(20);
  const m=restored.state.muster;
  assert.equal(m.leaders[1].gold,300);
  assert.equal(m.leaders[4].peasants.length,1);
  assert.deepEqual(m.leaders[4].lastMarch,{wave:2,troops:[]});
});

test('Team settings reject invalid seats and default old saves to single-player 3v3',()=>{
  for(const options of [{teamSize:0},{teamSize:4},{teamSize:1.5},{humans:[0,0]},{humans:[0,6]},
    {humans:[3]},{teamSize:1,humans:[0,4]},{opponentFaction:'bogus'}])assert.throws(()=>teams(options));
  const game=teams({frontier:true});
  game.update(35);
  const old=JSON.parse(game.serialize());
  delete old.muster.humans;
  delete old.muster.teamSize;
  delete old.muster.leaders[0].lastMarch;
  const restored=resume(old);
  assert.equal(teamSize(restored.state),3);
  assert.deepEqual(restored.state.muster.humans,[0]);
  assert.equal(restored.command(mine,3).ok,false);
  for(const change of [{teamSize:1},{teamSize:'3'},{humans:[0,0]},{humans:null}]){
    const invalid=structuredClone(old);
    Object.assign(invalid.muster,change);
    assert.throws(()=>resume(invalid));
  }
});
