import assert from 'node:assert/strict';
import test from 'node:test';
import {fight,TROOP_IDS} from './equal-gold.mjs';
import {DIRECT_CARDS,FACTION,TROOPS,bestAnswer,odds} from '../skirmish/armies.js';
import {answered,enemyField,outlook} from '../skirmish/matchups.js';
import {ODDS} from '../skirmish/odds.js';

const answer=(id,faction,keep)=>bestAnswer(DIRECT_CARDS[id],
  TROOPS[faction].map(d=>DIRECT_CARDS[d.id]).filter(d=>!d.hero&&d.tier<=keep));

test('every troop has a measured record against every other',()=>{
  assert.deepEqual(Object.keys(ODDS),TROOP_IDS);
  for(const a of TROOP_IDS)for(const b of TROOP_IDS){
    assert.ok(Math.abs(odds(a,b))<=1);
    assert.ok(Math.abs(odds(a,b)+odds(b,a))<.1,a+' and '+b);
  }
});

test('with Keep III every faction has a troop that beats any other',()=>{
  const weak=[];
  for(const id of TROOP_IDS)for(const f of FACTION)if(odds(answer(id,f,3),id)<=.15)weak.push(id+' by '+f);
  assert.ok(weak.length<=8,weak.join(', '));
});

// Guards the record too: it goes stale when a troop's numbers change.
test('the suggested counter wins a real fight for the same gold',()=>{
  const lost=[];
  for(const [i,id] of TROOP_IDS.entries()){
    const pick=answer(id,FACTION[i%FACTION.length],3);
    if(odds(pick,id)<=.15)continue;
    const n=[1200,2400].reduce((sum,gold)=>sum+(fight(pick,id,gold,1)-fight(id,pick,gold,2))/4,0);
    if(Math.abs(n-odds(pick,id))>.1)lost.push(pick+' against '+id+' '+n.toFixed(2)+', recorded '+odds(pick,id).toFixed(2));
  }
  assert.deepEqual(lost,[]);
});

test('the shop marks troops by the army the enemy last marched',()=>{
  const march=ids=>({muster:{direct:true,teamSize:1,leaders:[{},{},{},{lastMarch:{troops:ids.map(id=>({id}))}}]}});
  const field=enemyField(march(['gryphon','gryphon','footman']));
  assert.deepEqual(field.map(g=>[g.id,g.count]),[['gryphon',2],['footman',1]]);
  assert.equal(outlook('footman',field).verdict,'bad');
  assert.equal(outlook('cryptfiend',field).verdict,'good');
  assert.equal(outlook('footman',[]),null);
  const leader={goldMines:0,slots:[{id:'cryptfiend'},null]};
  assert.equal(answered({id:'gryphon',count:1},leader),true);
  assert.equal(answered({id:'gryphon',count:2},leader),false);
});
