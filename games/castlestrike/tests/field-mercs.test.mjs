import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume} from '../skirmish/lineup.js';
import {castSpecial} from '../skirmish/specials.js';
import {commandAI} from '../skirmish/commanders.js';

const match=fieldV2=>teams({frontier:true,direct:true,fieldV2,teamSize:1,humans:[0,3],
  faction:'alliance',opponentFaction:'alliance'});

test('Nullify interrupts ready spells, extends cooldowns and keeps the result loadable',()=>{
  const g=match(true),s=g.state,l=s.muster.leaders[0];
  g.update(60);g.update(60);
  l.keep=3;l.crystals=1200;
  for(const [seat,id,slot] of [[0,'nullmage',49],[3,'footman',49],[3,'archer',59]])
    assert.ok(g.command({type:'recruit',id,slot},seat).ok);
  g.update(21);
  const [caster,ready,cooling]=s.units;
  caster.x=0;ready.x=cooling.x=4;
  caster.attacks=1;caster.castAt=s.time;
  ready.castAt=s.time+.2;
  cooling.specialReady=s.time+9;
  const tools={nearby:()=>[ready,cooling],abilityHits:[]};
  castSpecial(s,caster,ready,tools);
  assert.equal(tools.abilityHits.length,2);
  assert.equal(ready.castAt,0);
  assert.equal(ready.specialReady,s.time+4);
  assert.equal(cooling.specialReady,s.time+12);
  const copy=resume(g.serialize());
  g.update(5);copy.update(5);
  assert.equal(copy.serialize(),g.serialize());
});

test('Nullify respects hero immunity and the previous rules for old matches',()=>{
  for(const fieldV2 of [false,true]){
    const s=match(fieldV2).state;
    s.time=136;
    const caster={id:'a',unitId:'nullmage',attacks:1,castAt:s.time,x:0,z:0,range:10};
    const hero={id:'b',unitId:'paladin',hero:true,specialReady:0,castAt:s.time+.1,x:2,z:0,hp:100};
    const guard={...hero,id:'c',unitId:'footman',hero:false,x:3};
    castSpecial(s,caster,hero,{nearby:()=>[hero,guard],abilityHits:[]});
    assert.equal(hero.specialReady,0);
    assert.equal(hero.castAt,s.time+.1);
    assert.equal(guard.specialReady,fieldV2?s.time+4:4);
  }
});

test('A full AI formation promotes the eligible recruit instead of the mercenary',()=>{
  for(const fieldV2 of [false,true]){
    const s=match(fieldV2).state,l=s.muster.leaders[0];
    Object.assign(l,{keep:3,tradition:'guild',goldMines:4,skills:{archer:1},
      forge:{power:6,health:6,haste:6}});
    l.slots=l.slots.map((_,i)=>i===0?{id:'powder',rank:1}:{id:'archer',rank:i===1?1:3});
    const orders=[];
    commandAI(s,0,(_seat,order)=>{orders.push(order);return {ok:true};},'normal',50);
    assert.deepEqual(orders,[{type:'upgrade',slot:fieldV2?1:0}]);
  }
});
