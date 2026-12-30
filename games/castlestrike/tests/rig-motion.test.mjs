import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three.module.js';
import {createUnitModel,animateUnit} from '../src/unit-models.js';
import {gaitOffset,meleeStyle,strideLength} from '../src/unit-animation.js';
import {UNIT_MAP} from '../src/data.js';

function draw(root,options={},t=0,id,reduced=false){
  const motion={delta:1/60,distance:0,walk:0,attack:Infinity,hit:0,death:0,spawn:1,...options};
  animateUnit(root,{id,motion},t,reduced);
  root.updateMatrixWorld(true);
  return root.userData.limbs;
}
const point=(joint,y=0)=>new Vector3(0,y,0).applyMatrix4(joint.matrixWorld);
const same=(a,b)=>assert.ok(a.distanceTo(b)<1e-6,a.toArray()+' vs '+b.toArray());
const model=id=>{
  const root=createUnitModel(id);
  root.userData.phase=0;
  return root;
};

test('Alternating cuts pass through the same front arc in opposite directions and return to the same guard',()=>{
  for(const id of ['footman','grunt','blademaster']){
    const root=model(id);
    const tip=(attack,attackIndex)=>point(draw(root,{attack,attackIndex,ready:1}).handR,1.26);
    const start=tip(0,1);
    for(const attackIndex of [1,2]){
      const side=meleeStyle(id,attackIndex);
      const cocked=tip(.265,attackIndex),contact=tip(.44,attackIndex),follow=tip(.565,attackIndex);
      assert.ok(cocked.x*side>.7,id+' draws from the correct side');
      assert.ok(contact.z>2,id+' reaches forward');
      assert.ok(follow.x*side<-.4,id+' carries the edge past the center line');
      same(tip(1,attackIndex),start);
    }
  }
  assert.equal(meleeStyle('spearman',2),0);
  assert.equal(meleeStyle('paladin',2),2);
});

test('Footwork survives culling, camera returns and model reuse without emitting stale footfalls',()=>{
  for(const id of ['footman','knight','mammoth','nightcat','ballista']){
    const root=model(id),copy=model(id);
    const d=root.userData,length=strideLength(d)*d.baseScale;
    const travel=(6.25-gaitOffset('u7')*2)*length;
    const pose={walk:1,travel,distance:.02};
    draw(root,{...pose,travel:0},0,'u7');
    draw(root,pose,2,'u7');
    assert.equal(d.pushOff,null);
    draw(copy,{...pose,walk:0,travel:0},0,'u8');
    draw(copy,pose,2,'u7');
    assert.equal(copy.userData.pushOff,null);
    for(const j of d.joints)same(point(j),point(copy.userData.limbs[j.name]));
    assert.ok(Math.abs(d.stridePhase/Math.PI-6.25)<1e-6);
    assert.notEqual(gaitOffset('u7'),gaitOffset('u8'));
  }
});

test('Ready troops keep their arms up between strikes and shorten close swings while their feet stay planted',()=>{
  const root=model('footman');
  const rest=draw(root),heel=point(rest.bootR),arm=point(rest.handR);
  const ready=draw(root,{ready:1});
  assert.ok(point(ready.handR).z-arm.z>.15);
  // The fighting stance is wider than parade rest, and then it holds.
  assert.ok(heel.z-point(ready.bootR).z>.05);
  heel.copy(point(ready.bootR));
  const long=point(draw(root,{ready:1,attack:.44,tight:0}).head);
  const close=draw(root,{ready:1,attack:.44,tight:1});
  assert.ok(long.z-point(close.head).z>.3);
  same(point(close.bootR),heel);
  const plant=point(close.bootL);
  for(const attack of [.46,.49,.53,.57]){
    const step=draw(root,{ready:1,attack,tight:1});
    same(point(step.bootR),heel);
    same(point(step.bootL),plant);
  }
  const reduced=flag=>point(draw(root,{ready:flag},0,undefined,true).handR);
  same(reduced(1),reduced(0));
});

test('Both windups and recovery stay continuous through contact on every battlefield rig',()=>{
  for(const {model:id} of Object.values(UNIT_MAP)){
    const root=model(id);
    for(const attackIndex of [1,2]){
      const pose=attack=>{
        draw(root,{attack,attackIndex,ready:1,turn:.27,tight:.75});
        return root.userData.joints.map(j=>point(j));
      };
      for(const t of [0,.44,1]){
        const before=pose(t-1e-7),after=pose(t+1e-7);
        assert.ok(before.every((p,i)=>p.distanceTo(after[i])<1e-4),id+' at '+t);
      }
    }
  }
});
