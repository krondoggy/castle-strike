import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Scene} from '../vendor/three.module.js';
import {createUnitModel,animateUnit,setUnitDetail} from '../src/unit-models.js';
import {makeLandmark,titanAppearance,ObjectiveArt} from '../skirmish/objective-art.js';

test('Each objective has its own bounded landmark with static shadow maps unaffected',()=>{
  const outlines=new Set();
  for(const kind of ['shrine','camp','mine','outpost','titan']){
    const model=makeLandmark(kind);
    const box=new Box3().setFromObject(model,true);
    const vertices=[];
    model.traverse(mesh=>{
      if(!mesh.isMesh)return;
      assert.equal(mesh.castShadow,false);
      const {position,color}=mesh.geometry.attributes;
      assert.equal(position.count,color.count);
      assert.equal(position.count%3,0);
      vertices.push(position.count);
    });
    assert.ok(vertices.length&&vertices.reduce((n,v)=>n+v,0)<9000);
    for(const x of [box.min.x,box.max.x])for(const z of [box.min.z,box.max.z]){
      assert.ok(Math.hypot(x,z-.52)<3.8,kind);
    }
    assert.ok(box.max.y>2.7&&box.max.y<5,kind);
    outlines.add(vertices.join('/'));
  }
  assert.equal(outlines.size,5);
});

test('The Titan crown follows the moving head across detail changes without altering ordinary golems',()=>{
  const base=createUnitModel('golem'),prize=createUnitModel(titanAppearance.model);
  const original=base.userData.baseScale;
  const {head}=prize.userData.limbs;
  for(const detail of [false,true,'distant',false]){
    setUnitDetail(prize,detail);
    titanAppearance.prepareFigure(prize);
    animateUnit(prize,{action:'idle'},0,true);
    assert.equal(prize.userData.baseScale,original*1.39);
    assert.equal(head.children.length,1);
    assert.equal(base.userData.limbs.head.children.length,0);
    assert.equal(base.userData.baseScale,original);
    prize.updateMatrixWorld(true);
    const before=head.children[0].matrixWorld.clone();
    animateUnit(prize,{motion:{attack:.43,delta:0,speed:0,walk:0,hit:0,spawn:1,death:0}},1);
    prize.updateMatrixWorld(true);
    assert.equal(head.children[0].matrixWorld.equals(before),false);
    assert.ok(head.children[0].matrixWorld.elements.every(Number.isFinite));
  }
});

test('A hidden flank creates no scene resources. Resolution and duels clear the prior marker',()=>{
  const scene=new Scene(),art=new ObjectiveArt(scene);
  const o={kind:'shrine',x:0,z:-11,phase:'active'};
  const field={renderedState:{muster:{objective:o}},center:{x:-90,z:0},width:40,viewWidth:800,viewHeight:440};
  art.sync(field);
  assert.equal(scene.children.length,0);
  for(const phase of ['won','expired','active']){
    const prior=makeLandmark('shrine');
    scene.add(prior);
    art.current=prior;
    art.site=o;
    field.center.x=0;
    o.phase=phase;
    if(phase==='active')field.renderedState.muster.interlude={kind:'duel'};
    art.sync(field);
    assert.equal(prior.visible,false);
    assert.equal(art.site,null);
    scene.remove(prior);
  }
  art.destroy();
});
