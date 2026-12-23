import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume } from '../skirmish/lineup.js';
import { depthScale, centerOf, deploymentOrder, fits, gridSlot, openSlot, pointAt, pointOf, position, previewPosition, CAMPS, CAPACITY, FILES, RANKS } from '../skirmish/board.js';
import { covered, pack, placementHint } from '../skirmish/armies.js';
import { legacyPoint } from './legacy-camp.mjs';

function issue(game,command) {
  const result=game.command(command);
  assert.ok(result.ok,result.message);
}

test('Two recruits can share one guide square, move within it, swap and resume at the same points',()=>{
  const game=teams(),s=game.state,slots=s.muster.leaders[0].slots;
  const a={x:7.25,z:-6.75},b={x:8.85,z:-4.94},c={x:7.7,z:-6.85};
  assert.equal(gridSlot(a),gridSlot(b));
  const first=openSlot(slots,a);
  issue(game,{type:'recruit',id:'footman',slot:first,point:{...a}});
  const second=openSlot(slots,b);
  assert.notEqual(first,second);
  issue(game,{type:'recruit',id:'archer',slot:second,point:b});
  assert.deepEqual(deploymentOrder(slots),[second,first]);
  assert.deepEqual(previewPosition(0,second,slots[second]),{x:CAMPS[0].x+b.x,z:b.z});
  assert.equal(openSlot(slots,c,first),first);
  issue(game,{type:'move',slot:first,to:first,point:c});
  issue(game,{type:'upgrade',slot:first});
  issue(game,{type:'move',slot:first,to:second});
  assert.equal(slots[second].id,'footman');
  assert.equal(slots[second].rank,2);
  assert.deepEqual(slots[first].point,c);
  assert.deepEqual(slots[second].point,b);
  issue(game,{type:'start'});
  const soldier=s.units.find(u=>u.commander===0&&u.slot===second);
  assert.equal(soldier.rankZ,b.z);
  assert.equal(soldier.x,position(0,second,slots[second]).x);
  const later={x:-.723,z:2.58};
  issue(game,{type:'move',slot:second,to:4,point:later});
  later.x=99;
  assert.deepEqual(soldier.point,b);
  assert.equal(slots[4].point.x,-.723);
  const replay=teams();
  for(const order of s.muster.log)issue(replay,order);
  assert.equal(replay.serialize(),game.serialize());
  const restored=resume(game.serialize());
  restored.update(4);
  game.update(4);
  assert.equal(restored.serialize(),game.serialize());
});

test('Invalid or overlapping points never spend gold, move a troop or change the log',()=>{
  const game=teams(),slots=game.state.muster.leaders[0].slots;
  issue(game,{type:'recruit',id:'footman',slot:0,point:{x:0,z:0}});
  issue(game,{type:'recruit',id:'footman',slot:23});
  assert.deepEqual(pointOf(23,slots[23]),centerOf(23));
  const original=game.serialize();
  for(const point of [null,{}, {x:NaN,z:0},{x:0,z:Infinity},{x:-12,z:1},{x:1,z:12},{x:0,z:0},{x:1.36,z:0},{x:0,z:.91}]){
    assert.equal(game.command({type:'recruit',id:'footman',slot:2,point}).ok,false);
    assert.equal(game.command({type:'move',slot:23,to:2,point}).ok,false);
    assert.equal(game.serialize(),original);
  }
  assert.ok(fits(slots,pointAt(0,0))&&fits(slots,pointAt(1,1)));
  const tampered=JSON.parse(original);
  tampered.muster.leaders[0].slots[23].point={x:0,z:.5};
  assert.throws(()=>resume(JSON.stringify(tampered)));
  issue(game,{type:'move',slot:0,to:23});
  assert.deepEqual(pointOf(23,slots[23]),centerOf(23));
  assert.deepEqual(slots[0].point,{x:0,z:0});
});

test('A full version 8 yard preserves default and custom points separately for recruits and marching troops',()=>{
  const game=teams({humans:[0,1,2,3,4,5]}),s=game.state;
  s.gold=s.muster.leaders[0].gold=12000;
  for(let slot=0;slot<48;slot++){
    const point=slot===47?{x:9.1,z:10.25}:legacyPoint(slot);
    issue(game,{type:'recruit',id:'footman',slot,point});
  }
  issue(game,{type:'start'});
  issue(game,{type:'move',slot:47,to:47,point:{x:9.8,z:10.6}});
  game.update(1);

  // The 6x8 save omitted points for troops on their default squares.
  const old=JSON.parse(game.serialize());
  old.muster.version=8;
  for(const l of old.muster.leaders){
    l.slots.length=48;
    for(const [slot,p] of l.slots.entries())if(p&&slot!==47)delete p.point;
  }
  for(const u of old.units)if(u.slot!==47)delete u.point;
  for(const e of old.muster.log)if(e.slot!==47)delete e.point;
  for(const corrupt of [v=>v.muster.leaders[0].slots.pop(),v=>v.units[0].slot=48,v=>v.units[0].rankZ++]){
    const invalid=structuredClone(old);
    corrupt(invalid);
    assert.throws(()=>resume(invalid));
  }

  const restored=resume(old);
  assert.equal(restored.state.muster.version,9);
  assert.deepEqual(restored.state.muster.leaders,s.muster.leaders);
  assert.deepEqual(restored.state.units,s.units);
  issue(restored,{type:'recruit',id:'footman',slot:99,point:{x:0,z:0}});
  assert.equal(resume(restored.serialize()).serialize(),restored.serialize());
});

test('Shields and flanking speed use the actual positions on either side of a guide line',()=>{
  const slots=Array(CAPACITY).fill(null);
  slots[0]={id:'footman',point:{x:5,z:-.6}};
  assert.equal(placementHint(slots,47,'archer',{x:1,z:.4}),'guard');
  slots[47]={id:'archer',point:{x:1,z:.4}};
  assert.ok(covered(slots,47));
  slots[47].point.z=2;
  assert.equal(covered(slots,47),false);
  slots[0]={id:'grunt',point:{x:3,z:10.2}};
  slots[47]={id:'grunt',point:{x:-2,z:9.5}};
  assert.ok(pack(slots,0)&&pack(slots,47));
  slots[0].point.z=-10.2;
  assert.equal(pack(slots,47),false);
});

test('100 staggered troops hold their custom positions past the towers and across the bridge',()=>{
  const game=teams({seed:103}),s=game.state,leader=s.muster.leaders[0];
  leader.keep=3;
  leader.slots=leader.slots.map((_,i)=>{
    const p=centerOf(i);
    return {id:i%2?'footman':'ballista',rank:1,
      point:{x:p.x+(i%3-1)*.1,z:p.z+(i%2?-.18:.18)}};
  });
  const slots=leader.slots;
  assert.ok(slots.every((u,i)=>fits(slots,u.point,i)));
  assert.equal(openSlot(slots,{x:0,z:0}),-1);
  issue(game,{type:'start'});
  const wave=s.units=s.units.filter(u=>!u.commander);
  assert.equal(wave.length,CAPACITY);
  for(let i=1;i<=430;i++){
    game.update(.1);
    if(i%10)continue;
    const progress=wave.map(u=>{
      const initial=position(0,u.slot,slots[u.slot]);
      assert.ok(Math.abs(u.z-initial.z)<.001&&u.formed);
      return u.x-initial.x;
    });
    assert.ok(Math.max(...progress)-Math.min(...progress)<.001);
  }
  assert.ok(wave.every(u=>u.x>8));
});

test('Troops can regain their free positions after crossing one another in combat',()=>{
  for(const pair of [
    [{x:.45,z:0},{x:2,z:0}], // front and rear in the same guide square
    [{x:.45,z:-.8},{x:1,z:1}], // opposite sides of the center line
  ]){
    const game=teams(),s=game.state,slots=s.muster.leaders[0].slots;
    pair.forEach((point,slot)=>issue(game,{type:'recruit',slot,id:'footman',point}));
    issue(game,{type:'start'});
    s.units=s.units.filter(u=>u.commander===0);
    for(const u of s.units){
      const other=1-u.slot;
      Object.assign(u,position(0,other,slots[other]));
      u.x+=55;
      u.formed=false;
      u.attacks=2;
    }
    game.update(10);
    const progress=s.units.map(u=>{
      assert.ok(u.formed&&Math.abs(u.z-pair[u.slot].z)<.001);
      return u.x-position(0,u.slot,slots[u.slot]).x;
    });
    assert.ok(Math.abs(progress[0]-progress[1])<.001);
  }
});

test('Placement stops exactly at the combined ground radii, including adjacent files and the rim',()=>{
  const slots=Array(CAPACITY).fill(null);
  slots[0]={id:'footman',point:{x:0,z:0}};
  for(const [id,r] of [['footman',.46],['knight',.57],['ballista',.66]]){
    const limit=r+.46;
    assert.ok(fits(slots,{x:0,z:limit},-1,id));
    assert.ok(fits(slots,{x:limit/depthScale,z:0},-1,id));
    assert.ok(!fits(slots,{x:0,z:limit-.001},-1,id));
    assert.ok(!fits(slots,{x:(limit-.001)/depthScale,z:0},-1,id));
    const edge=pointAt(1,0,id);
    assert.ok(fits(slots,edge,-1,id));
    assert.ok(!fits(slots,{...edge,x:edge.x+.01},-1,id));
  }
});

test('A larger troop cannot swap into a space that only fits infantry',()=>{
  const game=teams(),leader=game.state.muster.leaders[0];
  leader.keep=3;
  leader.gold=game.state.gold=2000;
  for(const [slot,id,z] of [[2,'footman',0],[3,'archer',.94],[6,'ballista',4]])
    issue(game,{type:'recruit',id,slot,point:{x:0,z}});
  const before=game.serialize();
  assert.equal(game.command({type:'move',slot:6,to:2}).ok,false);
  assert.equal(game.serialize(),before);
  issue(game,{type:'move',slot:2,to:3});
  assert.equal(leader.slots[2].id,'archer');
});

test('A compact formation of 100 troops can march shoulder to shoulder and resume without fanning out',()=>{
  const game=teams(),s=game.state,slots=s.muster.leaders[0].slots;
  for(let j=0;j<CAPACITY;j++){
    const point={x:(j%RANKS-(RANKS-1)/2)*1.38,z:(Math.floor(j/RANKS)-(FILES-1)/2)*.92};
    assert.ok(fits(slots,point,-1,'footman'));
    slots[j]={id:'footman',rank:1,point};
  }
  issue(game,{type:'start'});
  s.units=s.units.filter(u=>u.commander===0);
  game.update(14);
  const copy=resume(game.serialize());
  game.update(27);copy.update(27);
  assert.equal(game.serialize(),copy.serialize());
  const ourWave=s.units.filter(u=>u.commander===0);
  assert.equal(ourWave.length,CAPACITY);
  const progress=ourWave.map(u=>{
    const origin=position(0,u.slot,slots[u.slot]);
    assert.ok(u.formed&&Math.abs(origin.z-u.z)<.001);
    return u.x-origin.x;
  });
  assert.ok(Math.min(...progress)>85);
  assert.ok(Math.max(...progress)-Math.min(...progress)<.001);
});
