import assert from 'node:assert/strict';
import test from 'node:test';
import {fight,TROOP_IDS} from './equal-gold.mjs';
import {DIRECT_CARDS,FIELD_CARDS,FACTION,TROOPS,bestAnswer,odds} from '../skirmish/armies.js';
import {answered,enemyField,outlook} from '../skirmish/matchups.js';
import {ODDS} from '../skirmish/odds.js';
import {FIELD_ODDS} from '../skirmish/field-odds.js';

const answer=(id,faction,keep,fieldV2=true)=>{
  const cards=fieldV2?FIELD_CARDS:DIRECT_CARDS;
  return bestAnswer(cards[id],TROOPS[faction].map(d=>cards[d.id]).filter(d=>!d.hero&&d.tier<=keep),fieldV2);
};

for(const [version,table,fieldV2] of [['field',FIELD_ODDS,true],['legacy',ODDS,false]]){
  test(version+' · every troop has a measured record against every other',()=>{
    assert.deepEqual(Object.keys(table),TROOP_IDS);
    for(const a of TROOP_IDS)for(const b of TROOP_IDS){
      assert.ok(Math.abs(odds(a,b,fieldV2))<=1);
      assert.ok(Math.abs(odds(a,b,fieldV2)+odds(b,a,fieldV2))<.1,a+' and '+b);
    }
  });

  test(version+' · at most eight Keep III faction matchups lack a clear counter',()=>{
    const weak=[];
    for(const id of TROOP_IDS)for(const f of FACTION)if(odds(answer(id,f,3,fieldV2),id,fieldV2)<=.15)weak.push(id+' by '+f);
    assert.ok(weak.length<=8,weak.join(', '));
  });

  test(version+' · the shop marks troops by the army the enemy last marched',()=>{
    const march=ids=>({muster:{direct:true,fieldV2,teamSize:1,leaders:[{},{},{},{lastMarch:{troops:ids.map(id=>({id}))}}]}});
    const field=enemyField(march(['gryphon','gryphon','footman']));
    assert.deepEqual(field.map(g=>[g.id,g.count]),[['gryphon',2],['footman',1]]);
    assert.equal(outlook('footman',field).verdict,'bad');
    assert.equal(outlook('cryptfiend',field).verdict,'good');
    assert.equal(outlook('footman',[]),null);
    const leader={goldMines:0,fieldV2,slots:[{id:'cryptfiend'},null]};
    assert.equal(answered({id:'gryphon',count:1},leader),true);
    assert.equal(answered({id:'gryphon',count:2},leader),false);
  });
}

// Guards the record too: it goes stale when a troop's numbers change.
test('field · suggested counters reproduce their measured results on mirrored budgets',()=>{
  const lost=[];
  for(const [i,id] of TROOP_IDS.entries()){
    const pick=answer(id,FACTION[i%FACTION.length],3);
    if(odds(pick,id)<=.15)continue;
    // The generator gives seed 1 to the side with the earlier roster index.
    const first=TROOP_IDS.indexOf(pick)<i?1:2;
    const n=[1200,2400].reduce((sum,gold)=>sum+(fight(pick,id,gold,first)-fight(id,pick,gold,3-first))/4,0);
    if(Math.abs(n-odds(pick,id))>.1)lost.push(pick+' against '+id+' '+n.toFixed(2)+', recorded '+odds(pick,id).toFixed(2));
  }
  assert.deepEqual(lost,[]);
});
