import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { DAY, minuteOfDay, skyPhase, weatherAt, siegeMask, valleyLights } from '../skirmish/daylight.js';
import { wearKey, roadWear, WEAR_LIMIT } from '../skirmish/road-wear.js';

test('The clock wraps at midnight and the same battle time always gives the same sky',()=>{
  for(const [seconds,minute,name] of [
    [0,660,'Day'],[15,720,'Day'],[90,1020,'Dusk'],[135,1200,'Night'],
    [194.9,1439,'Night'],[195,0,'Night'],[270,300,'Dawn'],[315,480,'Day'],
  ]){
    assert.equal(minuteOfDay(seconds),minute);
    assert.equal(minuteOfDay(seconds+3*DAY),minute);
    assert.equal(skyPhase(minute),name);
  }
  for(const t of [105,195,300]){
    const phase=skyPhase(minuteOfDay(t)).toLowerCase();
    assert.equal(weatherAt(t,true)[phase],1);
  }
});

test('Daylight passes smoothly through dusk, moonlight, storm, fog and dawn using game seconds',()=>{
  assert.equal(weatherAt(0).night,0);
  assert.equal(weatherAt(111).dusk,1);
  assert.equal(weatherAt(163).night,1);
  assert.equal(weatherAt(DAY+186).rain,1);
  assert.equal(weatherAt(271).mist,1);
  assert.equal(weatherAt(305).dawn,1);
  const frame=weatherAt(95);
  for(let second=0;second<=3*DAY;second++){
    assert.equal(weatherAt(second,false,frame),frame,'reuse the frame without storing a time history');
    const result=weatherAt(second+3*DAY);
    assert.deepEqual({...result,time:frame.time},frame);
    for(const [key,n] of Object.entries(frame)){
      if(key!=='time'&&key!=='gust')assert.ok(n>=0&&n<=1,key);
    }
    const still=weatherAt(second,true);
    assert.equal(still.gust+still.lightning+still.time,0);
    assert.equal(still.night,frame.night);
  }
  assert.ok(weatherAt(DAY+183.4).lightning>.9);
  assert.equal(weatherAt(DAY+183.4,true).lightning,0);
});

test('Changing weather reuses the opening lights and fixed shadow projection',()=>{
  const scene=new THREE.Scene(),sun=new THREE.DirectionalLight(),rim=new THREE.DirectionalLight();
  scene.add(sun,new THREE.DirectionalLight(),new THREE.HemisphereLight(),rim);
  scene.background=new THREE.Color();scene.fog=new THREE.Fog('#68717c',105,185);
  const world={ground:{material:new THREE.MeshStandardMaterial()},gravel:{material:new THREE.MeshBasicMaterial()}};
  const apply=valleyLights({scene,sun,world},rim);
  const source=sun.position.clone();
  apply(weatherAt(0));const start=sun.color.clone();
  apply(weatherAt(DAY+186));assert.ok(sun.color.b>sun.color.r);
  assert.ok(world.ground.material.roughness<.6);
  apply(weatherAt(3*DAY));assert.deepEqual(sun.color,start);
  assert.equal(world.ground.material.roughness,1);
  assert.deepEqual(sun.position,source);
  assert.equal(sun.shadow.needsUpdate,false);
  assert.equal(scene.children.length,4);
});

function battlefield(){
  const structures=['player','enemy'].flatMap(team=>{
    const d=team==='player'?-1:1;
    const make=(kind,x,z)=>({team,kind,x:d*x,z,hp:100,maxHp:100});
    return [make('castle',90,0),make('tower',42,13),make('tower',42,-13),make('tower',76,13),make('tower',76,-13)];
  });
  return {structures,muster:{ledger:{rows:Array.from({length:6},()=>({losses:0}))}}};
}
test('Siege beacons depend on each side’s last standing tower and go dark when its keep falls',()=>{
  const {structures}=battlefield();
  assert.equal(siegeMask(structures),0);
  for(let i=1;i<=3;i++)structures[i].hp=0;
  assert.equal(siegeMask(structures),0);
  structures[4].hp=0;
  assert.equal(siegeMask(structures),1);
  for(let i=6;i<=9;i++)structures[i].hp=0;
  assert.equal(siegeMask(structures),3);
  structures[0].hp=0;
  assert.equal(siegeMask(structures),2);
  assert.equal(siegeMask([structures[5]]),0);
});
test('Weapon debris and fort rubble reconstruct from saved loss totals and damage within a fixed budget',()=>{
  const s=battlefield(),key=wearKey(s);
  assert.deepEqual(roadWear(s),[]);
  s.muster.ledger.rows[1].losses=5;
  assert.notEqual(wearKey(s),key);
  assert.equal(roadWear(s)[0].type,'westArms');
  for(const row of s.muster.ledger.rows)row.losses=7000;
  for(const b of s.structures)b.hp=0;
  const copy=structuredClone(s);
  const marks=roadWear(s);
  assert.equal(marks.length,WEAR_LIMIT);
  assert.deepEqual(marks,roadWear(copy));
  assert.deepEqual(copy,s);
  assert.ok(marks.every(m=>Math.abs(m.x)>5.9&&Math.abs(m.x)<=90&&Math.abs(m.z)<=13));
  assert.equal(roadWear(battlefield()).length,0);
});
