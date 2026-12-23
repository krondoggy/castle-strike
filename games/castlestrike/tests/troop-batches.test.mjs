import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createUnitModel} from '../src/unit-models.js';
import {equip} from '../skirmish/regalia.js';
import {TroopBatches} from '../skirmish/troop-batches.js';

function fixture(count,model='footman'){
  const scene=new THREE.Scene(),rigs=new THREE.Group();
  scene.add(rigs);
  for(let i=0;i<count;i++){
    const root=createUnitModel(model);
    root.position.set(i,1,i*2);
    root.rotation.y=.05*i;
    rigs.add(root);
  }
  const batches=new TroopBatches(scene,rigs);
  function draw(){
    batches.sync();
    scene.updateMatrixWorld();
    const draws=[];
    scene.traverseVisible(node=>{if(node.geometry?.isInstancedBufferGeometry)draws.push(node);});
    return draws;
  }
  // Read back the matrix the shader uses for one joint of the nth soldier.
  function matrix(mesh,soldier,joint){
    const slot=mesh.geometry.attributes.pose.getX(soldier)+joint,m=batches.poses.value.image.data.slice(slot*12,slot*12+12);
    return new THREE.Matrix4().set(...m,0,0,0,1);
  }
  return {scene,rigs,batches,draw,matrix};
}
const meshes=root=>{
  const list=[];
  root.traverse(node=>{if(node.geometry?.attributes.position.count)list.push(node);});
  return list;
};
const vertices=mesh=>mesh.geometry.attributes.position.count;

test('a wave shares one draw while preserving hidden subtrees, individual poses and promotions',()=>{
  const {rigs,batches,draw,matrix}=fixture(96);
  const [first,second]=rigs.children;
  const {body,armL,handL}=first.userData.limbs;
  const [opening,...rest]=draw();
  assert.equal(rest.length,0);
  assert.equal(opening.geometry.instanceCount,96);
  assert.equal(vertices(opening),meshes(first).reduce((n,m)=>n+vertices(m),0));
  assert.equal(rigs.children.length,96);
  first.userData.limbs.armL.visible=false;
  second.userData.limbs.body.rotation.x=.8;
  rigs.children[2].visible=false;
  const [moved]=draw();
  assert.equal(moved.geometry.instanceCount,95);
  const order=meshes(first);
  for(const joint of [armL,handL])assert.ok(matrix(moved,0,order.indexOf(joint)).elements.slice(0,15).every(v=>v===0));
  assert.notEqual(matrix(moved,0,order.indexOf(body)).determinant(),0);
  assert.deepEqual(matrix(moved,1,order.indexOf(body)).elements,second.userData.limbs.body.matrixWorld.elements.map(Math.fround));
  equip(second,{rank:2});
  const promoted=draw();
  assert.deepEqual(promoted.map(mesh=>mesh.geometry.instanceCount).sort((a,b)=>a-b),[1,94]);
  batches.destroy();
});

test('every vertex follows its own joint, and mirrored wings keep one winding order',()=>{
  const {rigs,draw,batches,matrix}=fixture(8,'gryphon');
  const root=rigs.children[3],order=meshes(root),[mesh]=draw();
  assert.ok(root.userData.limbs.wingL.matrixWorld.determinant()<0);
  const {position,joint}=mesh.geometry.attributes;
  let start=0;
  order.forEach((node,i)=>{
    const local=matrix(mesh,3,i),source=node.geometry.attributes.position;
    assert.ok(local.determinant()>0);
    for(let v=0;v<source.count;v++){
      assert.equal(joint.getX(start+v),i);
      const from=node.matrixWorld.determinant()>0||v%3===0?v:v%3===1?v+1:v-1;
      const expected=new THREE.Vector3().fromBufferAttribute(source,from).applyMatrix4(node.matrixWorld);
      const actual=new THREE.Vector3().fromBufferAttribute(position,start+v).applyMatrix4(local);
      assert.ok(actual.distanceTo(expected)<1e-4);
    }
    start+=source.count;
  });
  batches.destroy();
});

test('retiring batches releases the merged copies only, and small waves render directly',()=>{
  const {scene,rigs,batches,draw}=fixture(8);
  const [opening]=draw();
  let disposed=0,shared=0;
  opening.geometry.addEventListener('dispose',()=>disposed++);
  const onDispose=()=>shared++,parts=meshes(rigs.children[0]);
  for(const {geometry,material} of parts){
    geometry.addEventListener('dispose',onDispose);
    material.addEventListener('dispose',onDispose);
  }
  const added=createUnitModel('footman');
  rigs.add(added);
  const [expanded]=draw();
  assert.equal(expanded,opening);
  assert.equal(expanded.geometry.instanceCount,9);
  rigs.remove(added,rigs.children[0]);
  assert.equal(draw().length,0);
  assert.equal(rigs.parent,scene);
  for(let i=0;i<600;i++)draw();
  assert.equal(disposed,1);
  rigs.add(added);
  const [rebuilt]=draw();
  assert.notEqual(rebuilt,opening);
  rebuilt.geometry.addEventListener('dispose',()=>disposed++);
  batches.destroy();
  assert.equal(rigs.parent,scene);
  assert.equal(disposed,2);
  assert.equal(shared,0);
  for(const {geometry,material} of parts){
    geometry.removeEventListener('dispose',onDispose);
    material.removeEventListener('dispose',onDispose);
  }
});

test('the pose texture grows with the armies and never drops a soldier already placed',()=>{
  const {rigs,batches,draw,matrix}=fixture(400);
  const [mesh]=draw(),order=meshes(rigs.children[0]);
  assert.equal(mesh.geometry.instanceCount,400);
  for(const i of [0,150,399])
    assert.deepEqual(matrix(mesh,i,0).elements,meshes(rigs.children[i])[0].matrixWorld.elements.map(Math.fround));
  assert.ok(batches.poses.value.image.height*256>=400*order.length);
  batches.destroy();
});
