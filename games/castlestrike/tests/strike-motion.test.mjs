import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Group } from '../vendor/three.module.js';
import { BattleMotion } from '../src/render-motion.js';
import { createCombatEffect, updateCombatEffect, disposeCombatEffect, drawFallbackStrike, ImpactBatches } from '../src/combat-effects.js';

const event=(unitId,semanticKind='melee',more={})=>({
  id:'blow',phase:'impact',unitId,semanticKind,team:'player',
  x:1,z:2,tx:1,tz:2,sourceX:1,sourceZ:0,attackIndex:1,life:.22,maxLife:.22,...more,
});
function sample(pose,e,t,reduced=false){
  updateCombatEffect(pose,{...e,life:(1-t)*e.maxLife},0,reduced,()=>0);
  pose.updateMatrixWorld();
  return pose.children[0];
}

test('An impact keeps the source direction and weapon side captured on contact',()=>{
  const motion=new BattleMotion();
  const striker={unitId:'footman',id:'a',x:1,z:0,team:'player',attacks:2,hp:200};
  const victim={...striker,id:'b',z:2,team:'enemy',attacks:0};
  const hit=event('footman','melee',{sourceId:'a',targetId:'b',startedAt:0});
  delete hit.sourceX;delete hit.sourceZ;delete hit.attackIndex;
  const s={status:'playing',time:0,accumulator:.1,version:3,units:[striker,victim],effects:[hit]};
  const first=motion.sample(s,s.units).effects[0];
  s.time=.1;striker.x=2;striker.attacks++;
  const last=motion.sample(s,s.units).effects[0];
  for(const e of [first,last]){
    assert.deepEqual([e.sourceX,e.sourceZ,e.attackIndex],[1,0,2]);
    const arc=createCombatEffect(e);
    sample(arc,e,.2);
    const dir=new Vector3(1,0,0).applyQuaternion(arc.quaternion);
    assert.ok(dir.distanceTo(new Vector3(0,0,1))<1e-6);
    disposeCombatEffect(arc);
  }
  assert.equal(hit.sourceX,undefined);
});

test('Sword cuts alternate, spears thrust forward, hammers descend and a still pose just fades',()=>{
  const sword=event('footman'),arc=createCombatEffect(sword);
  sample(arc,sword,.13);const bank=arc.rotation.x;
  sample(arc,{...sword,attackIndex:2},.13);
  assert.equal(arc.rotation.x,-bank);
  const tip=()=>new Vector3(1,0,0).applyMatrix4(arc.children[0].matrixWorld);
  for(const id of ['spearman','tauren']){
    const e=event(id);
    sample(arc,e,0);const start=tip();
    sample(arc,e,.6);const end=tip();
    if(id==='spearman')assert.ok(end.z>start.z+.75);
    else assert.ok(end.y<start.y-.5);
  }
  const held=sample(arc,sword,0,true),matrix=held.matrixWorld.clone(),alpha=held.material.opacity;
  sample(arc,sword,.8,true);
  assert.ok(held.matrixWorld.equals(matrix));
  assert.ok(held.material.opacity<alpha);
  assert.ok(arc.children.slice(1).every(part=>!part.visible));
  disposeCombatEffect(arc);
});

test('Short-range missiles stay bright until impact and a midair target sheds sparks above the ground',()=>{
  for(const [id,kind] of [['archer','arrow'],['mage','bolt']]){
    const e=event(id,kind,{phase:'release',x:0,z:0,life:.1,maxLife:.1,targetY:5.5});
    const shot=createCombatEffect(e);
    assert.ok(sample(shot,e,.95).material.opacity>.9);
    if(kind==='arrow'){
      // The missile and its streak. Low quality keeps the single draw.
      assert.equal(shot.children.length,2);
      const plain=createCombatEffect(e,'low');
      assert.equal(plain.children.length,1);
      disposeCombatEffect(plain);
    }
    sample(shot,e,1);
    const hit=event(id,kind,{targetY:5.5}),burst=createCombatEffect(hit);
    sample(burst,hit,0);
    assert.ok(burst.position.equals(shot.position));
    const early=burst.children[1].getWorldPosition(new Vector3());
    sample(burst,hit,.42);
    assert.ok(burst.children[1].getWorldPosition(new Vector3()).z>early.z);
    disposeCombatEffect(shot);disposeCombatEffect(burst);
  }
});

test('A mixed melee uses only two draws, including the three parallel claw trails',()=>{
  const parent=new Group(),batches=new ImpactBatches(parent);
  batches.begin();
  for(const unit of ['grunt','footman','ghoul','spearman','golem','titan']){
    assert.ok(batches.add(event(unit),'high',0,false));
  }
  batches.finish();
  assert.equal(parent.children.length,2);
  assert.equal(batches.layers.get('sweep').count,8);
  assert.equal(batches.layers.get('spark').count,12);
  batches.destroy();
});

test('Canvas uses the same airborne hit point and projected flight tangent',()=>{
  const calls=[];
  const c=new Proxy({}, {get:(_,op)=>(...args)=>calls.push([op,...args])});
  const e=event('archer','arrow',{phase:'release',targetY:5.5,x:-3,z:2,life:0});
  const p={x:22,y:48};
  assert.ok(drawFallbackStrike(c,e,p,10,false));
  assert.deepEqual(calls.find(a=>a[0]==='translate'),['translate',22,48-5.5*6.4]);
  assert.ok(calls.find(a=>a[0]==='rotate')[1]>0);
  calls.length=0;
  assert.ok(drawFallbackStrike(c,{...e,phase:'impact',life:.22},p,10,false));
  assert.deepEqual(calls.find(a=>a[0]==='translate'),['translate',22,48-5.5*6.4]);
  assert.equal(drawFallbackStrike(c,event('ballista','siege'),p,10,false),false);
});
