import test from 'node:test';
import assert from 'node:assert/strict';
import { battle, scenarios } from './frontier-balance.mjs';
import { FACTION, CARDS, unlock } from '../skirmish/armies.js';
import { lumberPrice } from '../skirmish/frontier.js';

test('Frontier balance covers every card with matched budgets and legal Keep unlocks',()=>{
  const fixtures=scenarios(),seen=new Set();
  assert.equal(fixtures.length,18);
  for(const {stage,rosters} of fixtures){
    assert.equal(stage.lumber,0);
    assert.deepEqual(rosters.map(r=>r.faction),FACTION);
    for(const {faction,slots,cost,wood} of rosters){
      assert.ok(cost<=stage.gold&&cost>=stage.gold*.95&&wood<=stage.lumber);
      assert.equal(slots.reduce((n,p)=>n+(CARDS[p.id].hero?0:CARDS[p.id].cost),0),cost);
      assert.equal(slots.reduce((n,p)=>n+(CARDS[p.id].hero?0:lumberPrice(p.id)),0),wood);
      assert.equal(new Set(slots.map(p=>p.slot)).size,slots.length);
      assert.equal(slots.filter(p=>CARDS[p.id].hero).length,stage.tier===3?1:0);
      for(const {id} of slots){
        assert.equal(CARDS[id].faction,faction);
        assert.ok(unlock(CARDS[id])<=stage.tier);
        seen.add(id);
      }
    }
  }
  assert.deepEqual(seen,new Set(Object.keys(CARDS).filter(id=>!CARDS[id].legendary&&!CARDS[id].camp)));
  for(const {rosters,stage} of scenarios({legends:true}))for(const r of rosters){
    assert.equal(r.wood,0);
    assert.equal(r.slots.filter(p=>CARDS[p.id].legendary).length,1);
    assert.ok(r.cost<=stage.gold&&r.wood<=stage.lumber);
    r.slots.forEach(p=>seen.add(p.id));
  }
  assert.deepEqual(seen,new Set(Object.keys(CARDS).filter(id=>!CARDS[id].camp)));
});

test('The early forms field legal spells and cannot cast an ultimate before level five',()=>{
  for(const form of [1,2]){
    const {stage,tactic,rosters:[a,b]}=scenarios({form,sets:[0]})[0];
    const fixture=battle(a,b,stage,tactic,73);
    assert.equal(fixture.westUltimates+fixture.eastUltimates,0);
  }
});

test('The same Frontier encounter reproduces a seeded outcome and supports opposite seats and legendary forms',()=>{
  const {stage,tactic,rosters:[a,b]}=scenarios({form:3,sets:[1]})[0];
  const fixture=battle(a,b,stage,tactic,73);
  assert.deepEqual(battle(a,b,stage,tactic,73),fixture);
  const mirrored=battle(b,a,stage,tactic,73);
  assert.equal(mirrored.west,fixture.east);
  assert.equal(mirrored.east,fixture.west);
  assert.equal(mirrored.form,3);
  assert.ok(mirrored.westUltimates+fixture.westUltimates>0);
  assert.ok(mirrored.eastUltimates+fixture.eastUltimates>0);
});
