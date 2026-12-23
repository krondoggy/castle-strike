import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { teams, resume } from '../skirmish/lineup.js';
import { estate, estates, ESTATE_X } from '../skirmish/board.js';
import { plots, village, workshops } from '../skirmish/homestead.js';
import { guilds } from '../skirmish/town-craft.js';
import { stampTown } from '../skirmish/town-ground.js';
import { TownWorks } from '../skirmish/town-works.js';

function match(){
  const game=teams({frontier:true,teamSize:1});
  const {state}=game,l=state.muster.leaders[0];
  state.gold=l.gold=l.lumber=5000;
  const buy=(type,job)=>assert.ok(game.command({type,job}).ok);
  return {game,state,l,buy};
}

test('Construction follows actual purchases, coalesces site ranks and leaves saves untouched',()=>{
  const {game,state,l,buy}=match(),town=new TownWorks(null);
  town.update({},state,0);
  assert.equal(town.jobs.length,0);
  buy('keep');buy('industry','gold');buy('house');buy('house');
  const save=game.serialize();
  town.update({},state,.1);
  assert.deepEqual(town.jobs.map(j=>j.x),[estate.hall.x,estate.armory.x,
    village.x+plots[1][0],village.x+plots[2][0],workshops[0].x]);
  assert.ok(town.jobs.every(j=>j.guild===guilds[l.faction]));
  town.update({},state,0);
  assert.ok(town.jobs.every(j=>j.age===.1));
  assert.equal(game.serialize(),save);
  buy('keep');buy('industry','gold');buy('industry','lumber');
  town.update({},state,.2);
  assert.equal(town.jobs.length,7);
  assert.equal(town.jobs.filter(j=>j.x===estate.hall.x).length,1);
  assert.ok(town.jobs.some(j=>j.x===estate.academy.x&&j.z>0));
  assert.ok(town.jobs.some(j=>j.x===workshops[1].x&&j.z>0));
  town.update({},state,4);
  assert.equal(town.jobs.length,0);
});

test('Restoring saves, switching matches, rewinding and reduced motion suppress old construction',()=>{
  const {game,state,buy}=match(),town=new TownWorks(null);
  town.update({},state,0);
  buy('keep');buy('keep');
  town.update({},state,.1);
  assert.equal(town.jobs.length,3);
  const restored=resume(game.serialize()).state;
  town.update({},restored,.1);
  assert.equal(town.jobs.length,0);
  restored.muster.tick++;
  restored.muster.leaders[3].houses++;
  town.update({},restored,.1);
  assert.deepEqual(town.jobs.map(j=>j.x),[-village.x-plots[1][0]]);
  restored.muster.tick--;
  town.update({},restored,.1);
  assert.equal(town.jobs.length,0);
  restored.muster.leaders[0].houses++;
  town.update({reducedMotion:true},restored,.1);
  town.update({},restored,.1);
  assert.equal(town.jobs.length,0);
  town.update({},teams({frontier:true}).state,0);
  assert.equal(town.jobs.length,0);
});

test('A local scaffold waits for the building panel to close and the estate to return to view',t=>{
  let open=true;
  globalThis.document={querySelector:()=>open};
  t.after(()=>delete globalThis.document);
  const {state,buy}=match(),town=new TownWorks(null);
  const field={center:{x:ESTATE_X},width:96,viewWidth:720};
  town.update(field,state,0);
  buy('house');
  town.update(field,state,5);
  assert.equal(town.jobs[0].age,0);
  open=false;
  field.center.x=0;
  town.update(field,state,5);
  assert.equal(town.jobs[0].age,0);
  field.center.x=ESTATE_X;
  town.update(field,state,.2);
  assert.equal(town.jobs[0].age,.2);
  buy('house');
  open=true;
  town.update(field,state,16);
  assert.equal(town.jobs.length,0);
});

test('WebGL and fallback share two paving canvases across all six camps',t=>{
  const noop=()=>{};
  const gradient=()=>({addColorStop:noop});
  const ctx={scale:noop,translate:noop,rotate:noop,save:noop,restore:noop,beginPath:noop,
    moveTo:noop,quadraticCurveTo:noop,stroke:noop,roundRect:noop,fill:noop,fillRect:noop,arc:noop,
    ellipse:noop,closePath:noop,lineTo:noop,createLinearGradient:gradient,createRadialGradient:gradient};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>delete globalThis.document);
  const scene=new THREE.Scene(),town=new TownWorks(scene);
  const {state}=teams({frontier:true}),leaders=state.muster.leaders;
  town.update({},state,0);
  assert.equal(scene.children.length,0);
  for(const l of leaders)l.keep=2;
  town.update({reducedMotion:true},state,.1);
  assert.equal(scene.children.length,6);
  const [west,,,east]=scene.children;
  assert.equal(east.position.x,-west.position.x);
  assert.equal(east.scale.x,-west.scale.x);
  assert.equal(east.material,west.material);
  assert.equal(scene.children[1].position.z-west.position.z,estates[1].z);
  const first=west.material.map;
  leaders[0].keep=leaders[3].keep=3;
  town.update({},state,.1);
  assert.notEqual(first,west.material.map);
  assert.equal(east.material,west.material);
  assert.equal(scene.children[1].material.map,first);
  assert.ok(scene.children.every(mesh=>mesh.geometry===west.geometry));
  const images=[],ground={drawImage:source=>images.push(source)};
  for(const tier of [1,2,3])stampTown(ground,0,tier);
  assert.equal(images.length,5);
  assert.equal(images[2],first.image);
  assert.equal(images[4],west.material.map.image);
  const duel=match().state;
  duel.muster.leaders[0].keep=2;
  town.update({},duel,.1);
  assert.deepEqual(scene.children.filter(mesh=>mesh.visible),[west]);
  assert.equal(west.material.map,first);
  let disposed=0;
  for(const object of [first,west.geometry,east.material.map])object.addEventListener('dispose',()=>disposed++);
  town.destroy();
  assert.equal(disposed,3);
  assert.equal(scene.children.length,0);
});
