import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { estates, ESTATE_X } from '../skirmish/board.js';
import { foundKeep, gather, workerPose } from '../skirmish/frontier.js';
import { homesteads, lightTown } from '../skirmish/homestead.js';
import { anvil, guilds, smith, forgeTime } from '../skirmish/town-craft.js';

function town(){
  const scene=new THREE.Scene();
  const shaft=()=>({group:new THREE.Group().add(new THREE.Group(),new THREE.Group(),new THREE.Group())});
  const draw=homesteads(scene,shaft,estates.map(()=>'#db8548'));
  const leaders=estates.map(()=>{
    const l={keep:1,faction:'alliance',gold:0};
    foundKeep(l);
    return l;
  });
  const leader=leaders[0];
  leader.peasants=['gold','lumber'].map(job=>({job,site:job,distance:0,work:0}));
  const state={status:'playing',time:0,accumulator:0,muster:{leaders,teamSize:1}};
  const field={center:new THREE.Vector3(ESTATE_X,0,0),viewWidth:1366,viewHeight:446,width:128,sun:{shadow:{}}};
  const base=scene.children[0];
  const houses=base.children.find(n=>n.isInstancedMesh);
  const artisan=base.children.find(n=>n.position.x===smith.x);
  const crew=base.children.find(n=>n.children[0]?.instanceMatrix?.usage===THREE.DynamicDrawUsage);
  function frame(time=state.time){
    state.time=time;
    draw(field,state);
  }
  return {frame,field,state,leader,houses,crew,artisan};
}

test('Rematches switch houses, outfits and smiths at both zoom levels and reuse prior models',()=>{
  const {frame,field,leader,houses,crew,artisan}=town();
  leader.keep=2;
  function meshes(faction){
    leader.faction=faction;
    field.width=128;
    frame();
    const detail=[houses.geometry,crew.children[0].geometry,artisan.geometry];
    field.width=478;
    frame();
    assert.ok(!artisan.visible);
    return [...detail,houses.geometry];
  }
  const designs=Object.keys(guilds).map(meshes);
  for(let i=0;i<4;i++){
    const shapes=designs.map(row=>row[i].attributes.position.array.join(','));
    assert.equal(new Set(shapes).size,6);
  }
  meshes('alliance').forEach((mesh,i)=>assert.equal(mesh,designs[0][i]));
});

test('A pick and an axe swing at the work sites, making way for cargo on the return trip',()=>{
  const {frame,leader,crew,field}=town();
  const counts=()=>crew.children.map(n=>n.count);
  frame();
  assert.deepEqual(counts(),[2,4,4,0,0,0,0]);
  function advanceTo(phase){
    for(let i=0;i<200;i++){
      gather(leader,i);
      if(leader.peasants.every((p,j)=>workerPose(p,j)[phase]))return;
    }
    assert.fail('workers never reached '+phase);
  }
  advanceTo('working');
  const sample=time=>{
    frame(time);
    return crew.children.slice(-2).map(n=>n.instanceMatrix.array.slice(0,16));
  };
  const first=sample(.11);
  assert.deepEqual(counts(),[2,4,4,0,0,1,1]);
  sample(.36).forEach((pose,i)=>assert.notDeepEqual(pose,first[i]));
  field.reducedMotion=true;
  assert.deepEqual(sample(.11),sample(.36));
  advanceTo('returning');
  frame();
  assert.deepEqual(counts(),[2,4,4,1,1,0,0]);
});

test('The armory unlocks a working forge with sparks timed to impact and respects reduced motion',()=>{
  const {frame,field,state,leader,artisan}=town();
  const hits=[],sparks=[];
  field.renderedState=state;
  field.project=(x,z)=>({x,y:z});
  field.glow=(x,z,y)=>{if(x===anvil.x&&z===anvil.z)hits.push(y);};
  field.ink={beginPath(){},arc(){},fill(){},fillRect(x,z){if(x===anvil.x&&z===anvil.z)sparks.push(x);}};
  function pose(cycle){
    field.clock=cycle/forgeTime(1);
    frame(field.clock);
    lightTown(field,leader,10);
    return artisan.children[1].rotation.x;
  }
  pose(0);
  assert.ok(!artisan.visible);
  assert.equal(hits.length,0);
  leader.keep=2;
  const impact=pose(0);
  assert.ok(artisan.visible);
  assert.ok(sparks.length>0);
  const burst=sparks.length;
  assert.notEqual(pose(.71),impact);
  assert.equal(sparks.length,burst);
  assert.deepEqual(hits,[anvil.y,anvil.y]);
  field.reducedMotion=true;
  assert.equal(pose(.71),impact);
  pose(1);
  assert.equal(sparks.length,burst);
  assert.equal(hits.length,2);
  leader.keep=1;
  pose(.1);
  assert.ok(!artisan.visible);
});
