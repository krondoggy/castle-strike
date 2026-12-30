import test from 'node:test';
import assert from 'node:assert/strict';
import { RenderBudget } from '../skirmish/render-budget.js';
import { createUnitModel, setUnitDetail } from '../src/unit-models.js';
import { UNIT_MAP } from '../src/data.js';
import { equip } from '../skirmish/regalia.js';
import { WarField } from '../skirmish/theatre.js';
import { syncInstances, ImpactBatches, MAX_EFFECTS, createCombatEffect, updateCombatEffect, disposeCombatEffect } from '../src/combat-effects.js';
import * as THREE from '../vendor/three.module.js';

function sample(budget,frames,ms){
  let changes=0;
  for(let i=0;i<frames;i++)if(budget.observe(ms))changes++;
  return changes;
}

test('Auto tolerates stalls, lowers resolution for sustained slow frames and recovers gradually',()=>{
  const budget=new RenderBudget('unrecognized');
  assert.equal(budget.mode,'auto');
  const ratio=()=>budget.ratio(1440,580,2);
  const before=ratio();
  assert.equal(sample(budget,1,5000),0);
  assert.equal(sample(budget,120,16.7),0);
  budget.reset();
  assert.equal(sample(budget,25,40),0);
  assert.equal(sample(budget,25,40),1);
  assert.ok(ratio()<before);
  assert.equal(sample(budget,300,16.7),0);
  assert.equal(sample(budget,300,16.7),1);
  assert.equal(ratio(),before);
});

test('Graphics caps pixel count on dense displays, respects manual selection and smaller devices',()=>{
  const phone=new RenderBudget('auto',true);
  assert.ok(phone.ratio(390,480,3)<=1.3);
  assert.equal(sample(phone,1200,16.7),0);
  assert.equal(sample(phone,120,50),1);
  assert.equal(phone.ratio(390,480,3),1);
  phone.select('high');
  assert.equal(sample(phone,300,60),0);
  assert.equal(phone.ratio(390,480,3),1.6);
  phone.select('performance');
  assert.equal(sample(phone,1200,16.7),0);
  assert.ok(phone.ratio(3840,2160,2)**2*3840*2160<=720001);
  assert.ok(phone.ratio(640,400,1)<=1);
});

test('Auto reacts to repeated stalls quickly, and also catches sustained 45 Hz rendering',()=>{
  const budget=new RenderBudget('auto');
  assert.equal(sample(budget,9,64),0);
  assert.equal(sample(budget,1,16),0);
  assert.equal(sample(budget,10,64),1);
  assert.equal(budget.tier,1);
  assert.equal(sample(budget,100,1000/45),1);
  assert.equal(budget.tier,0);
});

test('Off-screen effects leave room for impacts and shots crossing the view',()=>{
  const field=Object.assign(Object.create(WarField.prototype),{
    width:40,viewWidth:1000,viewHeight:500,center:{x:130,z:12},
  });
  assert.equal(field._effectInView({x:0,z:0,tx:14,tz:0}),false);
  assert.equal(field._effectInView({x:130,z:90,tx:130,tz:100}),false);
  assert.equal(field._effectInView({x:130,z:12}),true);
  assert.equal(field._effectInView({x:90,z:12,tx:171,tz:12}),true);
});

test('The inspected fighter marks only a live opponent or fort within reach',()=>{
  const marks=[];
  const ink={
    save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},rotate(){},setLineDash(){},
    translate(x,y){marks.push([x,y]);},
  };
  const archer={team:'player',unitId:'archer',targetId:'u2',range:14,x:0,z:0};
  const foe={id:'u2',team:'enemy',unitId:'grunt',x:12,z:1,hp:300};
  const tower={id:'t',kind:'tower',team:'enemy',x:15,z:0,hp:1500};
  const field=Object.assign(Object.create(WarField.prototype),{
    viewWidth:390,viewHeight:480,width:40,units:new Map(),ink,
    renderedState:{units:[archer,foe],structures:[tower]},
    project:(x,z,h)=>({x:x*10+100,y:z*10+200-h}),
  });
  field.markTarget(archer);
  field.markTarget({...archer,attackPose:{targetId:'t'}});
  field.markTarget({...archer,stunTime:1});
  field.markTarget({...archer,range:2});
  field.markTarget({...archer,rosterId:'plan'});
  field.markTarget({...archer,targetId:'missing'});
  field.overview=true;
  field.markTarget(archer);
  field.overview=false;
  foe.hp=0;
  field.markTarget(archer);
  assert.deepEqual(marks,[[220,208.8],[250,197.6]]);
});

test('Only occupied marker and health bar instances are uploaded',()=>{
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),512);
  mesh.setColorAt(0,new THREE.Color());
  syncInstances(mesh,32);
  syncInstances(mesh,3);
  assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:0,count:48}]);
  assert.deepEqual(mesh.instanceColor.updateRanges,[{start:0,count:9}]);
  syncInstances(mesh,0);
  assert.equal(mesh.instanceMatrix.version,2);
  assert.equal(mesh.visible,false);
  syncInstances(mesh,1);
  assert.equal(mesh.visible,true);
});

test('Batched hits retain the animated pose, independent color and fade of each attack',()=>{
  const group=new THREE.Group(),batches=new ImpactBatches(group);
  const events=[
    ['footman','melee'],['grunt','melee'],['ghoul','melee'],['ironmaw','melee'],
    ['archer','arrow'],['mage','bolt'],['ballista','siege'],[null,'meteor'],['mage','windup'],
  ].map(([unitId,kind],i)=>({
    unitId,phase:kind==='windup'?'windup':'impact',semanticKind:kind==='windup'?'bolt':kind,
    team:i%2?'player':'enemy',x:i,z:-i,tx:i+1,tz:1-i,targetY:i===5?5.5:1.5,
    life:.02*(i+1),maxLife:.35,radius:i===7?7:undefined,
  }));
  for(const [quality,reduced] of [['high',false],['low',false],['high',true]]){
    batches.begin();
    const expected=[];
    for(const e of events){
      assert.ok(batches.add(e,quality,1,reduced));
      const effect=createCombatEffect(e,quality);
      updateCombatEffect(effect,e,1,reduced);
      effect.updateMatrixWorld();
      for(const part of effect.children)if(part.visible){
        expected.push([...part.matrixWorld.elements,...part.material.color.toArray(),part.material.opacity]);
      }
      disposeCombatEffect(effect);
    }
    assert.equal(batches.add({...events[0],phase:'release'},quality,1,reduced),false);
    assert.equal(batches.add({...events[0],semanticKind:'chain'},quality,1,reduced),false);
    batches.finish();
    const actual=[];
    for(const mesh of group.children)for(let i=0;i<mesh.count;i++){
      actual.push([...mesh.instanceMatrix.array.slice(i*16,i*16+16),
        ...mesh.geometry.attributes.color.array.slice(i*4,i*4+4)]);
    }
    const sorted=parts=>parts.map(p=>Array.from(new Float32Array(p))).sort();
    assert.deepEqual(sorted(actual),sorted(expected));
  }
  batches.destroy();
  assert.equal(group.children.length,0);
});

test('A full salvo fits in bounded layers and clears when the camera pans away',()=>{
  const effectGroup=new THREE.Group(),impactBatches=new ImpactBatches(effectGroup);
  const field=Object.assign(Object.create(WarField.prototype),{
    effectGroup,impactBatches,effects:new Map(),quality:'high',time:1,
    width:40,viewWidth:390,viewHeight:480,center:{x:0,z:0},
  });
  const salvo=Array.from({length:MAX_EFFECTS+20},(_,id)=>({
    id,phase:'impact',semanticKind:'siege',unitId:'ballista',x:0,z:0,life:.2,maxLife:.6,
  }));
  field._syncEffects(salvo);
  assert.equal(impactBatches.layers.get('hit').count,MAX_EFFECTS);
  const sparks=impactBatches.layers.get('spark');
  assert.equal(sparks.count,MAX_EFFECTS*6);
  assert.equal(sparks.geometry.attributes.color.count,sparks.count);
  assert.equal(field.effects.size,0);
  field.center.x=125;
  field._syncEffects(salvo);
  assert.ok(effectGroup.children.every(mesh=>!mesh.visible&&mesh.count===0));
  field.center.x=0;
  field._syncEffects(salvo.slice(0,1));
  assert.equal(impactBatches.layers.get('spark'),sparks);
  assert.deepEqual(sparks.geometry.attributes.color.updateRanges,[{start:0,count:24}]);
  impactBatches.destroy();
});

test('Compact troops preserve the full skeleton and promoted gear for every unit type',()=>{
  let full=0,small=0,distant=0;
  for(const {model,camp} of Object.values(UNIT_MAP)){
    if(camp)continue; // Mercenaries earn no ranks. skins.test covers their figures.
    const normal=createUnitModel(model),compact=createUnitModel(model,'player',true);
    assert.deepEqual(Object.keys(compact.userData.limbs),Object.keys(normal.userData.limbs));
    assert.equal(compact.userData.height,normal.userData.height);
    const joint=normal.userData.joints[0],base=joint.geometry;
    equip(normal,{rank:3,branch:1});
    setUnitDetail(normal,true);
    assert.equal(normal.userData.joints[0],joint);
    assert.equal(joint.geometry,compact.userData.joints[0].geometry);
    equip(normal,{rank:3,branch:1});
    setUnitDetail(normal,false);
    assert.equal(joint.geometry,base);
    equip(compact,{rank:3,branch:1});
    equip(compact,{rank:1});
    for(const joint of normal.userData.joints){
      const other=compact.userData.limbs[joint.name];
      assert.deepEqual(other.position,joint.position);
      full+=joint.geometry.attributes.position.count;
      small+=other.geometry.attributes.position.count;
      assert.equal(other.geometry.attributes.position.count,other.geometry.attributes.finish.count);
    }
    setUnitDetail(compact,'distant');
    equip(compact,{rank:3,branch:2});
    equip(compact,{rank:1});
    for(const joint of compact.userData.joints){
      assert.deepEqual(joint.position,normal.userData.limbs[joint.name].position);
      distant+=joint.geometry.attributes.position.count;
      assert.equal(joint.geometry.attributes.position.count,joint.geometry.attributes.finish.count);
    }
  }
  assert.ok(small<full*.65,'compact figures save at least 35% of vertices');
  assert.ok(distant<small*.8,'distant figures save at least another 20%');
});

test('Auto climbs to full resolution on a large desktop screen once frames stay fast',()=>{
  const desk=new RenderBudget('auto');
  const ratio=()=>desk.ratio(3440,894,1);
  assert.equal(desk.tier,2);
  assert.ok(ratio()<.75,'starts below native on an ultrawide');
  assert.equal(sample(desk,2500,4.2),1);
  assert.equal(desk.tier,3);
  assert.ok(ratio()>.95,'reaches native resolution');
  desk.reset();
  assert.equal(sample(desk,50,40),1);
  assert.equal(desk.tier,2);
});
