import * as THREE from '../vendor/three.module.js';
import { part, bake } from '../src/model-parts.js';
import { UNIT_MAP } from '../src/data.js';
import { animateUnit, createUnitModel, setHeroStage } from '../src/unit-models.js';
import { miniature } from '../src/figure-view.js';

// The atlas is rendered from the actual rigs in tests/legend-gallery.mjs.
const portraits=['colossus','mammoth','titan','worldtree','leviathan','archon'];
export function legendPortrait(id){
  const n=portraits.indexOf(id);
  if(n<0)return '';
  return '<i class="art legend" aria-hidden="true" data-legend="'+id+'" style="background-position:'+(n%3)*50+'% '+Math.floor(n/3)*100+'%"></i>';
}

// Add trim to the animated limb itself. Share the upgraded geometry across
// troops, leaving the original mesh and the number of draw calls unchanged.
const fittings=new WeakMap();
const devices={
  alliance:['leaf','#ffe1a0'], horde:['fang','#ff864a'], undead:['fang','#daaaff'],
  grove:['leaf','#9ad56a'], storm:['bolt','#9bdeff'], oath:['shield','#f18069'],
};
function fitted(base,key,name,rank,branch,faction,compact){
  if(!fittings.has(base))fittings.set(base,new Map());
  const cache=fittings.get(base);
  if(cache.has(key))return cache.get(key);
  const trim=rank===2?'#c6d5e7':'#ffcf61';
  const [device,enamel]=devices[faction];
  const plate=compact?'facet':'armor';
  const gem=branch===2?'#ff7141':branch===1?'#76f5ff':'#d7eeff';
  const parts=[];
  base.computeBoundingBox();
  const {max,min}=base.boundingBox;
  const w=max.x-min.x;
  const shoulder=name.startsWith('arm');
  const hand=name.startsWith('hand');
  const result=base.clone();
  if(shoulder){
    const d=name==='armR'?1:-1;
    // Wrap just the crown of the pauldron so the team band stays exposed.
    const span=Math.min(w,1.07);
    part(parts,plate,trim,0,.233,0,span*1.1,.181,span*1.19,0,0,-d*.23);
    part(parts,plate,'#303047',0,.314,0,span*.89,.134,span*.99,0,0,-d*.23);
    if(rank===3){
      const lift=branch===2?.635:.5;
      const tilt=(device==='fang'?Math.PI:0)-d*.705;
      part(parts,device,trim,d*span*.46,.411,-.033,.56,lift,.155,-.26,d*.15,tilt);
      part(parts,device,enamel,d*span*.46,.411,.012,.387,lift*.82,.136,-.26,d*.15,tilt);
      part(parts,'rock',gem,d*span*.37,.272,.224,.228,.287,.271);
    }
  }else if(hand||name==='weapon'){
    // Refinish only metal. Keep cloth, enamel, hands and magic intact, and
    // keep bow tips and launchers aligned with their separate moving parts.
    const {color:c,finish}=result.attributes;
    const metal=new THREE.Color(trim);
    for(let i=0;finish&&i<c.count;i++){
      if(finish.getX(i)<.8||finish.getY(i)>0)continue;
      const tone=rank===3?.58:.34;
      const value=.43+.57*Math.max(c.getX(i),c.getY(i),c.getZ(i));
      c.setXYZ(i,c.getX(i)*(1-tone)+tone*value*metal.r,c.getY(i)*(1-tone)+tone*value*metal.g,c.getZ(i)*(1-tone)+tone*value*metal.b);
    }
    if(hand){
      part(parts,plate,trim,0,.01,0,.43,.22,.45);
      if(rank===3)part(parts,'rock',gem,0,.02,.225,.19,.2,.16);
    }else{
      for(const d of [-1,1])part(parts,plate,trim,d*w*.21,max.y*.76,0,.16,.24,1.2);
      part(parts,'rock',gem,0,max.y,.03,.5,.5,.68);
    }
  }else{
    // Beast, spider and flying rigs wear a ridged chanfron.
    const h=(max.y-min.y)*.39;
    part(parts,plate,trim,0,h,.23,w*1.06,.23,.59);
    if(rank===3){
      for(const d of [-1,1])part(parts,'cone',trim,d*w*.33,h+.26,.18,.19,.71,.25,-.37,0,-d*.39);
      part(parts,'rock',gem,0,h+.08,.56,.32,.42,.3);
    }
  }
  if(parts.length){
    // Some rigs carry a metal/glow channel in addition to vertex colors.
    const finish=p=>({metal:p.color===trim?.88:.17,light:p.color===gem?.38:0});
    const extra=bake(parts,base.attributes.finish?finish:undefined);
    for(const [key,a] of Object.entries(result.attributes)){
      const b=extra.attributes[key];
      const data=new Float32Array(a.array.length+b.array.length);
      data.set(a.array);data.set(b.array,a.array.length);
      result.setAttribute(key,new THREE.BufferAttribute(data,a.itemSize));
    }
    extra.dispose();
  }
  result.computeBoundingBox();result.computeBoundingSphere();
  cache.set(key,result);
  return result;
}

export function equip(root,{rank=1,branch=0,heroStage=1}={}){
  setHeroStage(root,heroStage);
  const d=root.userData,key=rank*3+branch;
  if(d.gear===key)return;
  d.gear=key;
  const limbs=d.limbs;
  const names=limbs.armL?['armL','armR','handL','handR']:limbs.weapon?['weapon']:limbs.head?['head']:['beast'];
  for(const name of names){
    const limb=limbs[name];
    if(!limb)continue;
    const base=limb.userData.plain??=limb.geometry;
    limb.geometry=rank>=2?fitted(base,key,name,rank,branch,UNIT_MAP[d.model].faction,d.compact):base;
  }
}

// Use the combat rig in its neutral stance, including promotions. Fit the
// actual projected bounds instead of cropping the rider or the high crowns.
function pose(canvas,id,heroStage,{team='player',rank=1,branch=0}={}){
  const figure=createUnitModel(id,team);
  equip(figure,{heroStage,rank,branch});
  figure.userData.phase=.35;
  animateUnit(figure,{motion:{walk:0,speed:0,delta:0,spawn:1,death:0,attack:Infinity,hit:0}},.3,true);
  const riding=figure.userData.type==='mounted',yaw=riding?.217:id==='paladin'?.137:.399;
  if(riding)figure.userData.limbs.beast.rotation.x+=.36;
  figure.rotation.set(riding?.267:.2,yaw,0,'XYZ');
  const {min,max}=new THREE.Box3().setFromObject(figure,true);
  const scale=.95*Math.min(canvas.width/(max.x-min.x),canvas.height/(max.y-min.y));
  return {figure,riding,yaw,min,max,scale};
}
export function paintHero(canvas,id,heroStage=1,options){
  const {figure,min,max,scale}=pose(canvas,id,heroStage,options);
  miniature(canvas,true)(figure,0,scale,canvas.height/2+scale*(max.y+min.y)/2,canvas.width/2-scale*(max.x+min.x)/2);
}
// A living version of the same portrait. The hero breathes, sways on the
// plinth and swings once when called forward. Room is left for the swing.
export function heroPlinth(canvas){
  const paint=miniature(canvas,true);
  let actor,time=0,strike=Infinity,count=0;
  return {
    show(id){
      actor=pose(canvas,id,1);time=0;strike=-.25;count++;
    },
    draw(dt){
      if(!actor)return;
      const {figure,riding,yaw,min,max}=actor,scale=actor.scale*.8;
      time+=dt;strike+=dt/1.05;
      const attack=strike>=0&&strike<1?strike:Infinity;
      animateUnit(figure,{motion:{walk:0,speed:0,delta:dt,spawn:1,death:0,attack,attackIndex:count,ready:.6,hit:0}},time);
      if(riding)figure.userData.limbs.beast.rotation.x+=.36;
      figure.rotation.y=yaw+.3*Math.sin(time*.7);
      // Stand on the plinth instead of floating at the middle of the frame.
      paint(figure,0,scale,canvas.height*.93+scale*min.y,canvas.width/2-scale*(max.x+min.x)/2);
    },
  };
}
