import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { ARMIES } from '../skirmish/armies.js';
import { estate } from '../skirmish/board.js';
import { COLORS } from '../skirmish/lineup.js';
import { settlement, paintKeep } from '../skirmish/settlement.js';

const factions=Object.keys(ARMIES),size=160;
function paint(faction,level,trim){
  const ctx={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData({data}){this.pixels=data;},
  };
  paintKeep({width:size,height:size,getContext:()=>ctx},level,trim,faction);
  return ctx.pixels;
}

test('Every faction and tier has a distinct Keep outline and a visible commander pennant',()=>{
  const silhouettes=new Map();
  for(const faction of factions)for(const tier of [1,2,3]){
    const name=faction+' '+tier,mask=new Uint8Array(size*size);
    const blue=paint(faction,tier,COLORS[0]),red=paint(faction,tier,COLORS[3]);
    let area=0,cloth=0;
    for(let i=0;i<mask.length;i++){
      const n=4*i;
      if(blue[n+3]!==255)continue;
      if(i%size===0||i%size===size-1||i<size||i>=mask.length-size)assert.fail(name+' is clipped');
      mask[i]=1;
      area++;
      if(blue[n+2]>blue[n]+20&&red[n]>red[n+2]+20)cloth++;
    }
    assert.ok(area>mask.length*.15,name+' is too small to read');
    assert.ok(cloth>area*.005,name+' hides the pennant');
    for(const [other,outline] of silhouettes){
      const difference=mask.reduce((n,pixel,i)=>n+(pixel^outline[i]),0);
      assert.ok(difference>area*.03,name+' resembles '+other);
    }
    silhouettes.set(name,mask);
  }
});

test('Faction switches update both workshops at the same tier and share static geometry across banks',()=>{
  const west=new THREE.Group(),east=new THREE.Group();
  const draw=settlement(west,{x:-178,z:0},COLORS[0],estate);
  const mirror=settlement(east,{x:178,z:0},COLORS[3],estate);
  const [hall,forge,school,relic]=west.children,flag=hall.children[0];
  for(const tier of [1,2,3]){
    const seen=new Map();
    for(const faction of factions){
      draw(tier,1,faction);
      mirror(tier,2,faction);
      assert.equal(hall.children[0],flag);
      assert.equal(relic.visible,tier===3);
      assert.equal(east.children[0].position.x,-hall.position.x);
      let triangles=0;
      for(const [i,m] of west.children.entries()){
        if(!m.visible)continue;
        assert.equal(m.geometry,east.children[i].geometry);
        const positions=m.geometry.attributes.position;
        assert.ok(positions.count>0&&positions.array.every(Number.isFinite));
        triangles+=positions.count/3;
        const shapes=seen.get(m)??[];
        for(const shape of shapes)assert.notDeepEqual(positions.array,shape);
        shapes.push(positions.array);
        seen.set(m,shapes);
      }
      assert.ok(triangles<7500,faction+' district exceeds the static geometry budget');
    }
  }
  const [fullForge,fullSchool]=[forge.geometry,school.geometry];
  draw(2,2,factions.at(-1));
  assert.equal(forge.geometry,fullForge);
  assert.notEqual(school.geometry,fullSchool);
  draw(1,2,factions.at(-1));
  assert.notEqual(forge.geometry,fullForge);
});
