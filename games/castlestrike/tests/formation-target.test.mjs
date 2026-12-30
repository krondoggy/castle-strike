import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPACITY, FILES, RANKS, centerOf, pointAt, fits, distance } from '../skirmish/board.js';
import { placementTarget } from '../skirmish/placement.js';
import { teams, resume } from '../skirmish/lineup.js';

test('Snap uses the center of every visible square and leaves free placement precise',()=>{
  const slots=Array(CAPACITY).fill(null);
  for(let slot=0;slot<CAPACITY;slot++){
    const x=(slot%RANKS)/RANKS,y=Math.floor(slot/RANKS)/FILES;
    const drop=placementTarget(slots,x,y,null,'ballista',true);
    assert.equal(drop.state,'clear');
    assert.equal(drop.to,slot);
    assert.deepEqual(drop.point,centerOf(slot));
  }
  assert.deepEqual(placementTarget(slots,1,1,null,'footman',true).point,centerOf(CAPACITY-1));
  assert.deepEqual(placementTarget(slots,.837,.241,null,'footman',false).point,pointAt(.837,.241,'footman'));
});

test('A saved free formation can accept a snapped recruit and swap without moving the other points',()=>{
  const game=teams(),slots=game.state.muster.leaders[0].slots;
  const point=pointAt(.71,.41,'footman');
  assert.ok(game.command({type:'recruit',id:'footman',slot:42,point}).ok);
  const drop=placementTarget(slots,.23,.47,null,'archer',true);
  assert.equal(drop.state,'guard');
  assert.notEqual(drop.to,42);
  assert.deepEqual(drop.point,centerOf(42));
  assert.ok(game.command({type:'recruit',id:drop.id,slot:drop.to,point:drop.point}).ok);
  const before=game.serialize();
  assert.equal(placementTarget(slots,.28,.41,null,'footman',true).state,'blocked');
  assert.equal(placementTarget(slots,.21,.42,drop.to,null,true,true),null);
  assert.deepEqual(placementTarget(slots,.71,.41,null,null,true),{hit:42});
  const swap=placementTarget(slots,.71,.41,drop.to,null,true);
  assert.equal(swap.state,'swap');
  assert.equal(swap.to,42);
  assert.equal(game.serialize(),before);
  assert.ok(game.command({type:'move',slot:drop.to,to:swap.to}).ok);
  assert.deepEqual(slots[42].point,point);
  assert.deepEqual(slots[drop.to].point,centerOf(42));
  assert.equal(resume(game.serialize()).serialize(),game.serialize());
});

test('Snap previews check the final footprint, including swaps and a full camp',()=>{
  const slots=Array(CAPACITY).fill(null);
  // The pointer is clear, but the center of the square touches a neighbor.
  const center=centerOf(54);
  slots[0]={id:'footman',point:{...center,z:center.z+.96}};
  slots[1]={id:'ballista',point:centerOf(11)};
  assert.equal(placementTarget(slots,.45,.51,1,null,false).state,'clear');
  assert.equal(placementTarget(slots,.45,.51,1,null,true).state,'blocked');
  slots[2]={id:'archer',point:center};
  const swap=placementTarget(slots,.46,.54,1,null,true);
  assert.ok(swap.swap);
  assert.equal(swap.state,'blocked');
  slots.fill({id:'footman'});
  assert.equal(placementTarget(slots,.85,.15,null,'archer',true).state,'blocked');
  assert.equal(placementTarget(slots,.85,.15,0,null,true).state,'swap');
});

test('The preview uses the destination bonus and excludes the moved troop itself',()=>{
  const slots=Array(CAPACITY).fill(null);
  slots[0]={id:'grunt'};
  assert.equal(placementTarget(slots,.14,.09,0,null,true).state,'clear');
  slots[2]={id:'grunt'};
  assert.equal(placementTarget(slots,.14,.09,0,null,true).state,'pack');
  assert.equal(placementTarget(slots,.14,.11,0,null,true).state,'clear');
});

test('a finger that lands too close to a troop finds the nearest open ground',()=>{
  const slots=Array(CAPACITY).fill(null);
  slots[0]={id:'footman',point:pointAt(.5,.5,'footman')};
  const mouse=placementTarget(slots,.53,.5,null,'footman',false);
  assert.equal(mouse.state,'blocked');
  for(const snap of [false,true]){
    const finger=placementTarget(slots,.53,.5,null,'footman',snap,false,false,undefined,true);
    assert.notEqual(finger.state,'blocked');
    assert.ok(fits(slots,finger.point,-1,'footman'));
    assert.ok(distance(finger.point,slots[0].point)<3.5);
  }
  // Open ground is used exactly where it was touched.
  assert.deepEqual(placementTarget(slots,.837,.241,null,'footman',false,false,false,undefined,true).point,pointAt(.837,.241,'footman'));
});
