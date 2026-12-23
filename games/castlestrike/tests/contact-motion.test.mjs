import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleMotion } from '../src/render-motion.js';
import { animateUnit, createUnitModel } from '../src/unit-models.js';
import { specialPose } from '../skirmish/gestures.js';

function duel(x,z,extra={}){
  const motion=new BattleMotion();
  const defender={id:'guard',unitId:'footman',team:'player',hp:400,maxHp:400,x:0,z:0,heading:0,...extra};
  const attacker={id:'foe',unitId:'grunt',team:'enemy',hp:350,x,z};
  const state={version:3,status:'playing',time:0,units:[defender,attacker],effects:[]};
  const draw=(time,accumulator=.1)=>{
    Object.assign(state,{time,accumulator});
    const before=JSON.stringify(state);
    const result=motion.sample(state,state.units);
    assert.equal(JSON.stringify(state),before);
    return result.units[0].motion;
  };
  const contact=(phase,startedAt)=>state.effects.push({id:phase,sourceId:'foe',targetId:'guard',
    phase,semanticKind:'melee',startedAt,life:.2,maxLife:.2});
  draw(0);
  return {defender,attacker,draw,contact};
}

function pose(id,overrides={},reduced=false){
  const root=createUnitModel(id);
  root.userData.phase=0;
  const motion={attack:Infinity,walk:0,hit:0,death:0,spawn:1,delta:0,speed:2,...overrides};
  animateUnit(root,{unitId:id,motion},0,reduced);
  root.updateMatrixWorld(true);
  return root;
}
const position=(root,limb)=>root.userData.limbs[limb].matrixWorld.elements.slice(12,15);

test('Blows turn the torso away from the attacker at contact and keep the original direction',()=>{
  for(const sign of [-1,1]){
    const {defender,attacker,draw,contact}=duel(0,2*sign,{heading:Math.PI/2});
    defender.hp-=100;
    contact('impact',.1);
    assert.equal(draw(.1,.05).hit,0);
    const m=draw(.2,.06);
    assert.equal(m.impact.side,-sign);
    const root=pose('footman',m);
    assert.ok((position(root,'body')[0]-position(pose('footman'),'body')[0])*sign>.15);
    attacker.z*=-1;
    assert.equal(draw(.3,.03).impact.side,-sign);
    assert.equal(draw(.4).impact,undefined);
  }
});

test('Back-to-back attacks display each loss on its own tick, including a stronger second hit',()=>{
  const {defender,draw}=duel(0,2);
  defender.hp-=25;
  assert.equal(draw(.1,.05).hit,0);
  defender.hp-=110;
  const first=draw(.2,.05);
  const second=draw(.3,.05);
  assert.equal(first.impact.at,.1);
  assert.equal(second.impact.at,.2);
  assert.ok(second.impact.force>first.impact.force);
});

test('Shields anticipate frontal swings and cushion absorbed hits without reacting to expired wards',()=>{
  const {defender,draw,contact}=duel(0,2,{shield:70});
  contact('windup',0);
  const guard=draw(.2,.05);
  assert.ok(guard.guard>.75);
  for(const id of ['footman','crag','vigil','skeleton','spearman','templar']){
    assert.ok(position(pose(id,guard),'handL')[1]>position(pose(id),'handL')[1]+.18,id);
  }
  assert.deepEqual(position(pose('grunt',guard),'handL'),position(pose('grunt'),'handL'));
  defender.shield=30;
  defender.hitFlash=1;
  contact('impact',.3);
  draw(.3);
  const block=draw(.4,.06);
  assert.ok(block.impact.blocked);
  const hit={...block,impact:{...block.impact,blocked:false}};
  assert.ok(position(pose('footman',block),'body')[2]>position(pose('footman',hit),'body')[2]);
  defender.shield=0;
  defender.hitFlash=.6;
  defender.hp-=1;
  assert.equal(draw(.6).hit,0);
  const rear=duel(0,-2);
  rear.contact('windup',0);
  assert.equal(rear.draw(.2,.05).guard,undefined);
});

test('Charge carries through the first contact only and keeps the hooves planted',()=>{
  for(const unitId of ['knight','ram','crusader']){
    const {defender,draw}=duel(0,2,{unitId,chargeDistance:4,chargeUsed:false,attacks:0});
    defender.attackPose={startedAt:0,releaseAt:.2,recoveryAt:.5};
    assert.equal(draw(.1).charge,1);
    defender.attacks=1;defender.chargeUsed=true;
    const contact=draw(.2);
    assert.equal(contact.charge,1);
    const powered=pose(unitId,contact),plain=pose(unitId,{...contact,charge:0});
    assert.ok(position(powered,'handR')[2]>position(plain,'handR')[2]+.2);
    assert.deepEqual(position(powered,'footLB'),position(plain,'footLB'));
    defender.attackPose={startedAt:.5,releaseAt:.7,recoveryAt:.9};
    assert.equal(draw(.6).charge,0);
  }
});

test('A melee step lands at release with a planted back foot, recovery returns to stance',()=>{
  for(const id of ['footman','grunt','spearman']){
    const ready=pose(id),step=pose(id,{attack:.32}),strike=pose(id,{attack:.44});
    const front=position(ready,'bootL'),rear=position(ready,'bootR');
    assert.ok(position(step,'bootL')[1]>front[1]+.04);
    assert.ok(position(strike,'bootL')[2]>front[2]+.18);
    assert.ok(Math.abs(position(strike,'bootL')[1]-front[1])<1e-6);
    assert.ok(position(strike,'bootR').every((v,i)=>Math.abs(v-rear[i])<1e-6));
    assert.deepEqual(position(pose(id,{attack:1}),'bootL'),front);
  }
});

test('Reduced motion suppresses recoil, shield lifts and charges without changing contact timing',()=>{
  for(const id of ['knight','footman','gryphon','ballista','nightcat']){
    const still=pose(id,{attack:.44},true);
    const hit=pose(id,{attack:.44,guard:1,charge:1,hit:.8,impact:{side:1,front:0,force:1.2}},true);
    for(const joint of still.userData.joints)assert.deepEqual(position(hit,joint.name),position(still,joint.name));
  }
});

test('Briarwild opens both arms, Stormkin drives the staff down and Oathbound bows over the book',()=>{
  const cast=(id,t)=>{
    const root=pose(id);
    specialPose(root,t);
    return root.userData.limbs;
  };
  assert.ok(cast('druid',0).armL.rotation.z<cast('druid',-.16).armL.rotation.z-.5);
  assert.ok(cast('stormseer',0).armR.rotation.x>cast('stormseer',-.16).armR.rotation.x+1);
  assert.ok(cast('abbess',-.16).head.rotation.x>cast('abbess',0).head.rotation.x+.5);
});
