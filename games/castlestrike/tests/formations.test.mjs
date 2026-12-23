import test from 'node:test';
import assert from 'node:assert/strict';
import { TROOPS, CARDS, pack, covered } from '../skirmish/armies.js';
import { CAPACITY, centerOf, position, fits, gridSlot } from '../skirmish/board.js';
import { FORMATIONS, factionPlan } from '../skirmish/formations.js';

const plan=(faction,...ids)=>factionPlan({faction,slots:ids.map(id=>({id,rank:1}))});
test('All six formations fit sparse armies through 100 units, keeping identity, promotions and records',()=>{
  const names=new Set(),layouts=new Set();
  for(const [faction,cards] of Object.entries(TROOPS)){
    names.add(FORMATIONS[faction].name);
    assert.ok(FORMATIONS[faction].text);
    layouts.add(plan(faction,...cards.map(c=>c.id)).map(p=>gridSlot(p.point)).sort((a,b)=>a-b).join(','));
    const slots=Array(CAPACITY).fill(null);
    assert.deepEqual(factionPlan({faction,slots}),slots);
    for(let n=0;n<CAPACITY;n++){
      const slot=(n*37+11)%CAPACITY;
      const recruit={id:cards[n%cards.length].id,rank:3,branch:n%2+1,service:{tag:'r'+n},point:{x:0,z:0}};
      slots[slot]=Object.freeze(recruit);
      const output=factionPlan({faction,slots});
      assert.notEqual(output,slots);
      assert.equal(output.length,slots.length);
      assert.deepEqual(factionPlan({faction,slots:output}),output);
      output.forEach((p,i)=>{
        if(!p){assert.equal(slots[i],null);return;}
        assert.notEqual(p,slots[i]);
        assert.deepEqual({...p,point:slots[i].point},slots[i]);
        assert.deepEqual(p.point,centerOf(gridSlot(p.point)));
        assert.ok(fits(output,p.point,i),faction+' '+n+' at '+i);
      });
    }
    const siege=cards.find(d=>d.role==='siege').id;
    const train=plan(faction,...Array(CAPACITY).fill(siege));
    assert.ok(train.every((p,i)=>fits(train,p.point,i)));
  }
  assert.equal(names.size,6);
  assert.equal(layouts.size,6);
});

test('Sunwall protects every eligible ranged, siege and support troop a single infantry file can cover',()=>{
  const slots=plan('alliance','priest','knight','mage','footman','paladin','ballista','archer','engineer');
  for(const i of [0,2,5,6,7])assert.ok(covered(slots,i),slots[i].id);
  const many=plan('alliance','footman',...Array(18).fill('archer'),'spearman');
  assert.equal(many.filter((_,i)=>covered(many,i)).length,18);
});

test('Twin Fangs keeps small packs together and leaves room to hold the center',()=>{
  for(const n of [2,3,4,5,7,12,19,20,21,50,100]){
    const slots=plan('horde',...Array(n).fill('grunt'));
    const paired=slots.filter((_,j)=>pack(slots,j)).length;
    assert.ok(paired>=Math.min(4,n));
    if(n>4)assert.ok(paired<n);
    if(n===100)assert.equal(paired,20);
  }
});

test('Compact ranks keep allies in healing range and place medics behind the initial charge',()=>{
  for(const [faction,front,hero,healer,radius] of [['undead','ghoul','deathknight','necromancer',6],['oath','monk','iselle','abbess',5]]){
    const units=plan(faction,front,healer,hero,front,front);
    const locations=units.map((p,i)=>position(0,i,p));
    const medic=locations[1];
    assert.equal(CARDS[units[1].id].role,'support');
    assert.ok(medic.x<locations[0].x);
    for(const p of locations)assert.ok(Math.hypot(p.x-medic.x,p.z-medic.z)<=radius);
  }
});

test('Briarwild wraps forward and Stormkin reserves a staggered screen in front of its casters',()=>{
  const grove=plan('grove','oak','oak','druid','dryad','sylva','moth');
  assert.equal(grove[0].point.x,grove[1].point.x);
  assert.equal(grove[0].point.z,-grove[1].point.z);
  assert.ok(grove[0].point.x>grove[2].point.x);
  const storm=plan('storm','crag','golem','rain','stormseer','rune','coil');
  assert.notEqual(storm[0].point.x,storm[1].point.x);
  for(const p of storm.slice(2))assert.ok(p.point.x<Math.min(storm[0].point.x,storm[1].point.x));
});
