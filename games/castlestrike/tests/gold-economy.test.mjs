import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, earnings } from '../skirmish/lineup.js';
import { TRADITIONS } from '../skirmish/traditions.js';

const match=options=>teams({frontier:true,direct:true,teamSize:1,humans:[0,3],...options});
function order(g,cmd,seat=0){
  const result=g.command(cmd,seat);
  assert.ok(result.ok,result.message);
}

test('Direct income pays two at 0.4s intervals, preserving the tick through a reload',()=>{
  const g=match();
  assert.equal(g.state.muster.goldV2,true);
  assert.equal(g.state.gold,280);
  g.update(.3);
  assert.equal(g.state.gold,280);
  const copy=resume(g.serialize());
  for(const game of [g,copy]){
    game.update(.1);
    assert.equal(game.state.gold,282);
    game.update(.3);
    assert.equal(game.state.gold,282);
    game.update(.1);
    assert.equal(game.state.gold,284);
    game.update(34.2);
    assert.equal(game.state.wave,1);
    assert.equal(game.state.gold,454);
    game.update(25);
    assert.equal(game.state.gold,580);
  }
  assert.equal(copy.serialize(),g.serialize());
});

test('Mine and midfield each pay one gold at the two-second boundary',()=>{
  const g=match(),s=g.state;
  order(g,{type:'mine'});
  s.control=1;
  g.update(1.9);
  assert.deepEqual([s.gold,s.enemy.gold],[138,288]);
  g.update(.1);
  assert.deepEqual([s.gold,s.enemy.gold],[142,290]);
  s.control=-1;
  g.update(2);
  assert.deepEqual([s.gold,s.enemy.gold],[153,301]);
});

test('All six factions get only their combat tradition when Keep II completes',()=>{
  const seats=[0,1,2,3,4,5],g=match({teamSize:3,humans:seats}),s=g.state;
  const leaders=s.muster.leaders;
  assert.equal(new Set(leaders.map(l=>l.faction)).size,6);
  for(const i of seats)order(g,{type:'keep'},i);
  g.update(44.9);
  assert.ok(leaders.every(l=>l.keep===1&&!l.tradition));
  g.update(.1);
  for(const [i,l] of leaders.entries()){
    const [battle,town]=TRADITIONS[l.faction];
    assert.equal(l.keep,2);
    assert.equal(l.tradition,battle.id);
    assert.equal(g.command({type:'tradition',id:town.id},i).ok,false);
    order(g,{type:'mine'},i);
    assert.equal(earnings(s,i,0),55);
  }
  s.control=1;
  g.update(60);
  for(const [i,l] of leaders.entries()){
    // 280 initial, 224 earned by 45s, 250 for Keep II and 150 for the mine.
    assert.equal(l.gold,104+330+(i<3?30:0),l.faction);
  }
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Only previous games award War Spoils for a kill and count Grave Tithe losses',()=>{
  for(const goldV2 of [false,true]){
    const g=match({goldV2,faction:'horde',opponentFaction:'undead'}),s=g.state;
    for(const i of [0,3])order(g,{type:'keep'},i);
    g.update(45);
    for(const [i,id] of [[0,'plunder'],[3,'tithe']]){
      assert.equal(g.command({type:'tradition',id},i).ok,!goldV2);
    }
    order(g,{type:'recruit',id:'grunt',slot:49});
    order(g,{type:'recruit',id:'ghoul',slot:49},3);
    g.update(25);
    const [source,target]=s.units;
    const before=s.gold;
    target.hp=1;
    target.poisons.push({sourceId:source.id+'-special',unitId:source.unitId,
      team:source.team,amount:500,expiresAt:s.time+1});
    g.update(.1); // No scheduled income on the first tick after a march.
    assert.ok(target.hp<=0);
    assert.equal(s.gold-before,goldV2?0:6);
    assert.equal(s.muster.leaders[3].souls,goldV2?undefined:1);
  }
});

test('Earlier direct saves retain one gold every 0.2s and the Guild Charter yield',()=>{
  const g=match({goldV2:false,faction:'alliance'});
  g.update(.2);
  assert.equal(g.state.gold,281);
  order(g,{type:'keep'});
  g.update(45);
  order(g,{type:'tradition',id:'guild'});
  order(g,{type:'mine'});
  const copy=resume(g.serialize()),before=copy.state.gold;
  assert.equal(earnings(copy.state,0),57);
  copy.update(10);
  assert.equal(copy.state.gold-before,57);
});
