import test from 'node:test';
import assert from 'node:assert/strict';
import { UNIT_MAP } from '../src/data.js';
import { canvasFigures } from '../src/figure-view.js';
import { strideLength } from '../src/unit-animation.js';

// Use the game's mesh rasterizer, retaining the actual frame identities as
// well as the colors. The only mocked layer is the browser's canvas storage.
function scene(t,livery){
  const previous=globalThis.document;
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  let allocated=0;
  const rigs=new Map();
  globalThis.document={createElement(){
    allocated++;
    return {
      getContext(){return this;},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData({data}){this.pixels=data;},
      drawImage(source){this.pixels=source.pixels.slice();},
    };
  }};
  const stamp=canvasFigures(true,livery);
  const ctx={save(){},restore(){},translate(){},scale(){},drawImage(sprite){this.frame=sprite;}};
  function draw(id,motion,at=0,unit='u1',reduced=false){
    const spec={...UNIT_MAP[id],prepareFigure:root=>rigs.set(id,root.userData)};
    stamp(ctx,spec,{id:unit,team:'player',motion},{x:0,y:0},12,at,reduced);
    return ctx.frame;
  }
  return {draw,rigs,count:()=>allocated};
}

test('Canvas feet follow ground covered, including a halt, half-stride and return to the same planted foot',t=>{
  const {draw,rigs}=scene(t);
  for(const id of ['footman','knight','ballista']){
    const at=(travel,time,unit)=>draw(id,{walk:1,travel},time,unit);
    const start=at(0,0);
    const data=rigs.get(id);
    const cycle=data.baseScale*(id==='ballista'?Math.PI*2*.578:2*strideLength(data));
    assert.equal(at(0,1),start);
    assert.notEqual(at(0,1,'u2'),start);
    assert.notDeepEqual(at(cycle/2,2).pixels,start.pixels);
    assert.equal(at(cycle,3),start);
  }
});

test('Resting fighters and hovering flyers keep individual rhythms that stop with reduced motion',t=>{
  const {draw}=scene(t);
  for(const id of ['footman','gryphon']){
    const motion={walk:0,travel:0,attack:Infinity};
    const a=draw(id,motion);
    assert.notDeepEqual(draw(id,motion,0,'u2').pixels,a.pixels);
    assert.notDeepEqual(draw(id,motion,.32).pixels,a.pixels);
    const resting=draw(id,motion,0,'u1',true);
    assert.equal(draw(id,{...motion,walk:1,travel:5,hit:.8,charge:1,guard:1,ready:1},2,'u2',true),resting);
  }
});

test('A busy Canvas frame never borrows a pose across the arrow or siege release',t=>{
  const {draw,rigs}=scene(t);
  for(const id of ['grunt','knight','gryphon','footman'])draw(id,{walk:1});
  for(const [id,joint] of [['archer','arrow'],['ballista','ammo']]){
    const before=draw(id,{attack:.439});
    assert.equal(rigs.get(id).limbs[joint].visible,true);
    const after=draw(id,{attack:.44});
    assert.equal(rigs.get(id).limbs[joint].visible,false);
    assert.notEqual(before,after);
    assert.equal(draw(id,{attack:.441}),after);
  }
});

test('Canvas uses distinct ready, alternating strike and directional recoil poses',t=>{
  const {draw}=scene(t);
  const idle=draw('grunt',{});
  const ready=draw('grunt',{ready:1});
  assert.notDeepEqual(ready.pixels,idle.pixels);
  const strike=n=>draw('grunt',{attack:.44,attackIndex:n},n);
  const first=strike(1);
  assert.notDeepEqual(first.pixels,strike(2).pixels);
  assert.equal(strike(3),first);
  const hit=(side,strength)=>draw('grunt',{hit:strength,impact:{front:0,side}});
  assert.notDeepEqual(hit(1,.8).pixels,hit(-1,.8).pixels);
  assert.notDeepEqual(hit(1,.8).pixels,hit(1,.36).pixels);
});

test('Canvas recycles old poses and keeps the most recently used fighter in the 360-frame cache',t=>{
  const {draw,count}=scene(t,{uniform:u=>({id:u.id}),dressFighter(){}});
  const first=draw('footman',{},0,'favorite');
  for(let i=0;i<410;i++){
    draw('footman',{},i,'uniform'+i);
    if(i===350)assert.equal(draw('footman',{},0,'favorite'),first);
  }
  assert.equal(count(),361,'one scratch surface and 360 pose surfaces');
  assert.equal(draw('footman',{},0,'favorite'),first);
});
