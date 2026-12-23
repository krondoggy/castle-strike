import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { LEGENDS } from '../src/legends.js';
import { createUnitModel, animateUnit, setUnitDetail } from '../src/unit-models.js';
import { specialPose } from '../skirmish/gestures.js';
import { legendFrames } from '../skirmish/display.js';
import { legendPortrait } from '../skirmish/regalia.js';
import { TroopBatches } from '../skirmish/troop-batches.js';

const ids=Object.keys(LEGENDS);
test('Six legendary engines have independent attack, cast and turntable poses',()=>{
  assert.equal(ids.length,6);
  const tiles=new Set();
  for(const id of ids){
    const root=createUnitModel(id),{joints,type}=root.userData;
    assert.ok(root.userData.legendary);
    assert.equal(type,LEGENDS[id].role);
    const art=legendPortrait(id);
    assert.ok(art.includes('art legend'));
    tiles.add(art.match(/background-position:([^"]+)/)[1]);
    root.userData.phase=type==='flying'?1.94:.4;
    const pose=()=>joints.flatMap(j=>[...j.position,j.rotation.x,j.rotation.y,j.rotation.z]);
    animateUnit(root,{action:'idle'},0,true);
    const rest=pose();
    specialPose(root,0);
    assert.notDeepEqual(pose(),rest,id+' cast');
    animateUnit(root,{action:'idle'},3,true);
    assert.deepEqual(pose(),rest,id+' reduced motion');
    const lens=legendFrames[id],bounds=new THREE.Box3();
    for(const attack of [.25,.44,.58,.81])for(let i=0;i<8;i++){
      const motion={delta:.08,walk:0,speed:0,spawn:1,hit:0,death:0,attack};
      animateUnit(root,{motion},attack*1.4);
      assert.notDeepEqual(pose(),rest,id+' attack');
      if(type==='flying')root.position.y-=2.64;
      root.rotation.set(type==='flying'?.394:.205,i*Math.PI/4,0,'XYZ');
      bounds.setFromObject(root,true);
      const scale=root.userData.baseScale;
      assert.ok(Math.max(-bounds.min.x,bounds.max.x)<scale*lens.width/2,id+' width');
      assert.ok(bounds.max.y<scale*lens.height*lens.baseline,id+' top');
      assert.ok(-bounds.min.y<scale*lens.height*(1-lens.baseline),id+' bottom');
    }
  }
  assert.equal(tiles.size,6);
});

test('Six legendary rigs share limb buffers across a second march at every detail level',()=>{
  const scene=new THREE.Scene(),rigs=new THREE.Group();
  scene.add(rigs);
  const batches=new TroopBatches(scene,rigs);
  for(let i=0;i<12;i++){
    const root=createUnitModel(ids[i%6]);
    animateUnit(root,{action:'walk'},i*.12);
    rigs.add(root);
  }
  const mammoth=rigs.children[1].userData.limbs;
  assert.notEqual(mammoth.footLF,mammoth.footRB);
  assert.equal(mammoth.footLF.geometry,mammoth.footRB.geometry);
  for(const [detail,cap] of [[false,20000],[true,12500],['distant',10000]]){
    for(const root of rigs.children)setUnitDetail(root,detail);
    batches.sync();
    const visible=batches.draws.children.filter(m=>m.visible);
    assert.equal(visible.length,6);
    assert.ok(visible.every(m=>m.geometry.instanceCount===2));
    const tris=visible.reduce((n,m)=>n+m.geometry.attributes.position.count/3*m.geometry.instanceCount,0);
    assert.ok(tris>0&&tris<cap*2,'six '+detail+' siege engines cost '+tris/2+' triangles');
    assert.equal(mammoth.footLF.geometry,mammoth.footRB.geometry);
  }
  batches.destroy();
  assert.equal(batches.batches.size,0);
});
