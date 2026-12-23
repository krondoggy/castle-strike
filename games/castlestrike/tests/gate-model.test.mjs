import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from '../vendor/three.module.js';
import { gateFaction, makeGate, moveGate } from '../src/gate-model.js';

test('All three pairs of doors slide toward their own jambs, with no geometry rebuild',()=>{
  const gate=makeGate('player','alliance',0),[body,panels]=gate.children;
  assert.equal(panels.count,6);
  const shapes=gate.children.map(m=>m.geometry);
  body.geometry.computeBoundingBox();
  const {min,max}=body.geometry.boundingBox;
  assert.ok(min.z<=-15.95&&max.z>=15.95);
  function edge(index){
    const matrix=new Matrix4();
    panels.getMatrixAt(index,matrix);
    return matrix.elements[14]+matrix.elements[10]*(13/3-.68);
  }
  for(let j=0;j<6;j+=2)assert.ok(Math.abs(edge(j)-edge(j+1))<1e-5);
  moveGate(gate,'alliance',0,.5,.3,true);
  for(let j=0;j<6;j+=2)assert.ok(Math.abs(edge(j)-edge(j+1))>3.6);
  moveGate(gate,'alliance',0,1,.5,true);
  assert.equal(panels.visible,false);
  moveGate(gate,'alliance',0,0,1,true);
  assert.equal(panels.visible,true);
  gate.children.forEach((mesh,i)=>assert.equal(mesh.geometry,shapes[i]));
});

test('Gate rubble and collapse recover on replay, with the right house on rematch',()=>{
  const leaders=[{faction:'oath'},null,null,{faction:'storm'}];
  const state={muster:{leaders}};
  assert.equal(gateFaction(state,'player'),'oath');
  assert.equal(gateFaction(state,'enemy'),'storm');
  const gate=makeGate('enemy','storm',0),[body,panels]=gate.children;
  const start=body.geometry;
  for(let stage=1;stage<=3;stage++)assert.ok(moveGate(gate,'storm',stage,0,stage,true));
  moveGate(gate,'storm',3,0,3.3,true);
  assert.ok(panels.visible&&panels.position.y<0);
  moveGate(gate,'storm',3,0,4,true);
  assert.equal(panels.visible,false);
  moveGate(gate,'storm',0,0,0,false);
  assert.ok(panels.position.y===0);
  assert.equal(body.geometry,start);
  assert.ok(panels.visible);
  moveGate(gate,'grove',0,0,0,false);
  assert.notEqual(body.geometry,start);
  moveGate(gate,'grove',3,0,1,false);
  assert.equal(panels.visible,false,'reduced motion shows the breached wall immediately');
});
