import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, restoreGame } from '../src/engine.js';
import { FACTION, TROOPS, placementHint, unlock } from '../skirmish/armies.js';
import { CAPACITY } from '../skirmish/board.js';
import { teams, resume, factionsFor } from '../skirmish/lineup.js';
import { castSpecial } from '../skirmish/specials.js';

test('Auto covers every draw and reserves both manual choices before filling slots',()=>{
  for(const f of FACTION){
    const orders=new Set();
    for(let seed=0;seed<120;seed++){
      const draw=factionsFor(f,seed);
      assert.equal(draw[0],f);
      assert.deepEqual(new Set(draw),new Set(FACTION));
      orders.add(draw.join(','));
    }
    assert.equal(orders.size,120);
  }
  for(const allies of [['','oath'],['storm','storm'],['grove','oath'],['grove','grove']]){
    const g=teams({faction:'grove',seed:87,allies});
    const draw=resume(g.serialize()).state.muster.leaders.map(l=>l.faction);
    assert.deepEqual(draw,factionsFor('grove',87,allies));
    allies.forEach((f,i)=>{if(f)assert.equal(draw[i+1],f);});
    assert.equal(new Set(draw.slice(3)).size,3);
    assert.ok(draw.slice(3).every(f=>!draw.slice(0,3).includes(f)));
  }
});

test('Each roster unlocks four, four and two troops, and Classic stays independent',()=>{
  for(const f of FACTION){
    const troops=TROOPS[f];
    assert.deepEqual([1,2,3].map(t=>troops.filter(d=>unlock(d)===t).length),[4,4,2]);
    const id=troops[9].id,g=teams({faction:f}),s=g.state;
    const recruit=()=>g.command({type:'recruit',id,slot:23});
    assert.equal(recruit().ok,false);
    s.gold=s.muster.leaders[0].gold=1000;
    assert.ok(g.command({type:'keep'}).ok);
    assert.ok(recruit().ok);
    assert.equal(resume(g.serialize()).state.muster.leaders[0].slots[23].id,id);
  }
  assert.throws(()=>createGame({faction:'grove'}));
  const classic=createGame();
  classic.state.tier=3;
  assert.equal(classic.recruit('engineer').ok,false);
  const old=JSON.parse(createGame().serialize());
  old.roster[0].unitId='engineer';
  assert.throws(()=>restoreGame(old));
});

test('Formation highlights use the opening march distances for Wild Bloom and Last Vow',()=>{
  const slots=Array(CAPACITY).fill(null);
  // Three ranks back and one file over is between the 5m and 6m radii.
  slots[49]={id:'oak',rank:1};
  assert.equal(placementHint(slots,36,'druid'),'bloom');
  assert.equal(placementHint(slots,45,'druid'),'');
  slots[49]={id:'vigil',rank:1};
  assert.equal(placementHint(slots,46,'templar'),'vow');
  assert.equal(placementHint(slots,36,'templar'),'');
});

function cast(id,friends,foes){
  const u={id:'caster',unitId:id,team:'player',x:0,z:0,hp:80,maxHp:100,
    attacks:1,range:10,castAt:0,specialLevel:0,specialReady:0};
  const s={time:1,units:[u,...friends,...foes]},abilityHits=[];
  const tools={abilityHits,applyStatus(){},heal(t,n){t.hp+=n;},
    nearby:(a,team,r)=>s.units.filter(t=>t.team===team&&Math.hypot(a.x-t.x,a.z-t.z)<=r)};
  castSpecial(s,u,foes[0],tools);
  s.time+=.4;
  castSpecial(s,u,foes[0],tools);
  return abilityHits.map(h=>[h.target.id,h.damage]);
}
const enemies=()=>[1,2,3,4,7].map(x=>({id:String(x),unitId:'grunt',x,z:0,team:'enemy',hp:300}));

test('Wild Bloom heals just the lowest health fraction in reach and Spring Rain clears poison',()=>{
  const friends=[2,6,7].map(x=>({id:String(x),team:'player',x,z:0,maxHp:100,hp:40,poisons:[{}]}));
  friends[1].maxHp=200;
  friends[2].hp=1;
  cast('dryad',friends,enemies());
  assert.deepEqual(friends.map(t=>t.hp),[40,70,1]);
  cast('druid',friends,enemies());
  assert.ok(friends.every(t=>!t.poisons.length));
});

test('Conduction reaches a fourth foe once and never repeats an existing hit or arcs past 4m',()=>{
  const foes=enemies();
  foes[0].rootTime=1;
  // The rest of its own area already takes half, so nothing is left to arc to.
  assert.deepEqual(cast('stormseer',[],foes),[['1',67.5],['2',45],['3',45],['4',22.5],['7',22.5]]);
  assert.deepEqual(cast('harpoon',[],foes).at(-1)[1],22);
  assert.deepEqual(cast('crag',[],[foes[0],foes[4]]),[['1',47]]);
  assert.deepEqual(cast('rain',[],foes),[]);
});

test('Last Vow shields the two most injured nearby survivors and expires after five seconds',()=>{
  const g=teams({faction:'oath'}),s=g.state;
  for(const slot of [49,39,59,48,0])s.muster.leaders[0].slots[slot]={id:'vigil',rank:1};
  assert.ok(g.command({type:'start'}).ok);
  const troop=slot=>s.units.find(u=>u.commander===0&&u.slot===slot);
  const u=troop(49);
  u.hp=1;
  u.poisons=[{sourceId:null,unitId:'headhunter',team:'enemy',amount:100,expiresAt:1}];
  for(const slot of [0,39,48,59])troop(slot).hp=slot+5;
  g.update(.1);
  assert.deepEqual([0,39,48,59].map(slot=>troop(slot).shield),[0,50,50,0]);
  const copy=resume(g.serialize());
  g.update(5.1);copy.update(5.1);
  assert.equal(troop(39).shield,0);
  assert.equal(g.serialize(),copy.serialize());
});
