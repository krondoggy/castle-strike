import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { UNIT_MAP } from '../src/data.js';
import { animateUnit, createUnitModel, setUnitDetail } from '../src/unit-models.js';
import { canvasFigures } from '../src/figure-view.js';
import { TroopBatches } from '../skirmish/troop-batches.js';
import { equip, paintHero } from '../skirmish/regalia.js';
import { CHAMPIONS } from '../src/champions.js';
import { championPortrait } from '../skirmish/champion-art.js';

const heroes=Object.values(UNIT_MAP).filter(u=>u.hero).map(u=>u.model);
const shapes=root=>root.userData.joints.map(j=>j.geometry);
const cost=root=>shapes(root).reduce((sum,g)=>sum+g.attributes.position.count/3,0);
const same=(root,reference)=>assert.ok(shapes(root).every((g,i)=>g===reference[i]));

test('Each new hero has an original portrait and a rig matched to its weapon',()=>{
  const art=new Set();
  for(const {id,model,range} of Object.values(CHAMPIONS)){
    const icon=championPortrait(id);
    assert.match(icon,/<svg viewBox="0 0 64 64"/);
    assert.doesNotMatch(icon,/href=|script|foreignObject/);
    art.add(icon);
    const rig=createUnitModel(model).userData;
    assert.equal(!!(rig.caster||rig.championBow||rig.limbs.dart),range>3,id);
    if(['cassian','drogan','orrin','faelan','garron'].includes(id))assert.ok(rig.hasShield,id);
  }
  assert.equal(art.size,24);
  assert.equal(championPortrait('unknown'),'');
});

test('Thrown axes and ice spears leave the grip at contact while pennants and flails follow through',()=>{
  for(const [id,part] of [['razka','dart'],['skadi','dart'],['bryn','pennant'],['garron','flail']]){
    const root=createUnitModel(id),{limbs}=root.userData;
    const item=limbs[part],motion={delta:0,speed:2,spawn:1,walk:0,hit:0,death:0};
    const pose=attack=>animateUnit(root,{unitId:id,motion:{...motion,attack}},0);
    assert.equal(item.parent,limbs.handR);
    for(const heroStage of [1,2,3]){
      equip(root,{heroStage});
      if(part==='dart'){
        pose(.43);assert.ok(item.visible);
        pose(.44);assert.ok(!item.visible);
        pose(.7);assert.ok(item.visible&&item.scale.x<1);
        pose(Infinity);assert.equal(item.scale.x,1);
      }else{
        pose(.25);
        item.updateMatrix(); // settles the pose's final rotation
        const before=item.quaternion.clone();
        pose(.44);
        item.updateMatrix();
        assert.ok(item.quaternion.angleTo(before)>.2,id);
        assert.ok(item.visible);
      }
    }
  }
});

test('Evolving every hero preserves contact points, ranks, pose and the distant model budget',()=>{
  assert.equal(new Set(heroes).size,30);
  for(const id of heroes){
    for(const detail of [false,true,'distant']){
      const root=createUnitModel(id,'player',detail),other=createUnitModel(id,'player',detail);
      const initial=shapes(root),start=cost(root),height=root.userData.height;
      const grip=root.userData.limbs.handR;
      grip.rotation.x=-1.2;
      const previous=[];
      for(const heroStage of [2,3]){
        equip(root,{heroStage});
        assert.ok(cost(root)-start<(detail?800:1100),id+' stage '+heroStage+' '+detail);
        assert.ok(root.userData.height>height);
        assert.equal(grip,root.userData.limbs.handR);
        assert.equal(grip.rotation.x,-1.2);
        assert.equal(root.userData.joints.length,initial.length);
        assert.notEqual(root.userData.limbs.head.geometry,initial[root.userData.joints.indexOf(root.userData.limbs.head)]);
        assert.notEqual(root.userData.limbs.head.geometry,previous.at(-1));
        previous.push(root.userData.limbs.head.geometry);
        for(const geom of shapes(root)){
          assert.ok(Number.isFinite(geom.boundingSphere.radius));
          const {position,normal,color,finish}=geom.attributes;
          assert.ok([normal,color,finish].every(a=>a.count===position.count));
        }
        same(other,initial);
        equip(root,{heroStage,rank:3,branch:2});
        const outfitted=shapes(root);
        setUnitDetail(root,detail?false:'distant');
        equip(root,{heroStage,rank:3,branch:2});
        setUnitDetail(root,detail);
        equip(root,{heroStage,rank:3,branch:2});
        same(root,outfitted);
      }
      equip(root,{});
      same(root,initial);
      assert.equal(root.userData.height,height);
    }
  }
});

test('Simultaneous stages share unchanged geometry and draw once per stage',()=>{
  const scene=new THREE.Scene(),units=new THREE.Group();
  scene.add(units);
  const batches=new TroopBatches(scene,units);
  for(let i=0;i<9;i++){
    const root=createUnitModel('paladin','player',true);
    equip(root,{heroStage:1+i%3});
    animateUnit(root,{action:'walk'},i*.13);
    units.add(root);
  }
  batches.sync();
  const drawings=()=>batches.draws.children.filter(m=>m.visible);
  const counts=()=>drawings().map(m=>m.geometry.instanceCount);
  const shared=limb=>new Set(units.children.map(root=>root.userData.limbs[limb].geometry)).size;
  assert.deepEqual(counts(),[3,3,3]);
  assert.equal(shared('head'),3);
  assert.equal(shared('legR'),1);
  for(const root of units.children)equip(root,{heroStage:3});
  batches.sync();
  assert.deepEqual(counts(),[9]);
  batches.destroy();
});

function sprite(){
  return {
    getContext(){return this;},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData({data}){this.pixels=data;},
    drawImage(source){this.pixels=source.pixels.slice();},
  };
}
function visiblePixels(canvas){
  const {width:w,height:h,pixels}=canvas;
  let lit=0,edge=0;
  for(let i=0;i<w*h;i++)if(pixels[4*i+3]){
    lit++;
    if(i%w===0||i%w===w-1||i<w||i>=w*(h-1))edge++;
  }
  assert.equal(edge,0,'Keep the full hero inside the portrait or sprite');
  return lit;
}
test('All hero stage previews use visible and distinct equipment with space for the full silhouette',()=>{
  for(const id of heroes){
    let previous;
    for(const stage of [1,2,3]){
      const canvas=Object.assign(sprite(),{width:192,height:192});
      paintHero(canvas,id,stage);
      assert.ok(visiblePixels(canvas)>3500,id);
      if(previous){
        let changed=0;
        for(let i=0;i<previous.length;i+=4)if(Math.abs(previous[i]-canvas.pixels[i])>30)changed++;
        assert.ok(changed>750,id+' stage '+stage);
      }
      previous=canvas.pixels;
    }
  }
});

test('Software poses cache stages separately, even at rest and under reduced motion',t=>{
  const prior=globalThis.document;
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  globalThis.document={createElement:sprite};
  const draw=canvasFigures(true);
  const ctx={save(){},translate(){},scale(){},restore(){},drawImage(canvas){this.canvas=canvas;}};
  for(const id of heroes){
    const seen=new Set();
    for(const heroStage of [1,2,3,1]){
      const motion={walk:0,attack:Infinity,guard:0,hit:0};
      draw(ctx,UNIT_MAP[id],{team:'player',heroStage,motion},{x:0,y:0},17,0,true);
      assert.ok(visiblePixels(ctx.canvas)>150,id);
      seen.add(ctx.canvas);
    }
    assert.equal(seen.size,3,id);
    for(const heroStage of [2,3])for(const motion of [{walk:1},{attack:.25},{attack:.44},{attack:7/12}]){
      const render=team=>{
        draw(ctx,UNIT_MAP[id],{team,heroStage,motion},{x:0,y:0},17,.6,false);
        return ctx.canvas;
      };
      const west=render('player'),east=render('enemy');
      assert.ok(visiblePixels(west)>150,id+' stage '+heroStage);
      let marks=0;
      for(let i=0;i<west.pixels.length;i+=4){
        const blue=west.pixels[i+2]-west.pixels[i];
        const red=east.pixels[i]-east.pixels[i+2];
        if(blue>20&&red>20)marks++;
      }
      assert.ok(marks>=12,id+' team colors at stage '+heroStage+' '+JSON.stringify(motion));
    }
  }
});
