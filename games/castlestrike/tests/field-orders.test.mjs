import test from 'node:test';
import assert from 'node:assert/strict';
import { teams,resume } from '../skirmish/lineup.js';
import { pointOf } from '../skirmish/board.js';
import { factionPlan } from '../skirmish/formations.js';

test('Faction order restores precise free placements across a save without moving the last deployment',()=>{
  const g=teams({frontier:true,teamSize:1,humans:[0,3]});
  const l=g.state.muster.leaders[0];
  const apply={type:'formation',id:'apply'},restore={type:'formation',id:'restore'};
  assert.ok(!g.command(apply).ok);
  assert.ok(g.command({type:'recruit',id:'archer',slot:45,point:{x:1.001,z:3.01}}).ok);
  assert.ok(!g.command(apply).ok);
  assert.ok(g.command({type:'recruit',id:'footman',slot:90}).ok);
  g.update(35);
  const before=structuredClone(l.slots),march=structuredClone(g.state.units);
  assert.ok(g.command(apply).ok);
  assert.deepEqual(l.slots,factionPlan({faction:l.faction,slots:before}));
  assert.deepEqual(g.state.units,march);
  assert.ok(!g.command(apply).ok);
  const saved=resume(g.serialize());
  assert.ok(saved.command(restore).ok);
  assert.deepEqual(saved.state.muster.leaders[0].slots,before);
  const bad=JSON.parse(g.serialize());
  bad.muster.leaders[0].previousLayout[45]=pointOf(90);
  assert.throws(()=>resume(JSON.stringify(bad)));
  assert.ok(g.command({type:'move',slot:45,to:32,point:{x:-1,z:4}}).ok);
  assert.ok(!g.command(restore).ok);
});

test('A mirrored rival can use its own preset with no effect on the other leader’s wallet or camp',()=>{
  const g=teams({frontier:true,teamSize:1,humans:[0,3],opponentFaction:'horde'});
  const [west,,,east]=g.state.muster.leaders;
  const before=structuredClone(west);
  for(const slot of [43,54])assert.ok(g.command({type:'recruit',id:'grunt',slot},3).ok);
  const coins=east.gold;
  assert.ok(g.command({type:'formation',id:'apply'},3).ok);
  assert.equal(east.gold,coins);
  assert.deepEqual(west,before);
  assert.equal(g.state.muster.log.at(-1).commander,3);
  g.update(35);
  assert.equal(g.state.units.length,2);
  assert.ok(g.state.units.every(u=>u.commander===3&&Math.abs(u.z)>10));
});
