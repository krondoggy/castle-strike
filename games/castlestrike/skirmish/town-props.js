import { part, bakedMesh } from '../src/model-parts.js';
import { farm, well, stalls } from './town-ground.js';
import { estate } from './board.js';
import { guilds } from './town-craft.js';

const oak='#613a26',beam='#a36833',cream='#ffe6ab',stone='#b3a58b',iron='#39333c',gold='#ffbc3a';
const box=(p,...args)=>part(p,'box',...args);
const drum=(p,c,x,y,z,w,h)=>part(p,'drum',c,x,y,z,w,h,w);
const rock=(p,c,x,y,z,w,h=w)=>part(p,'rock',c,x,y,z,w,h,w,.24,x,.18);
const sides=[-1,1];

function tree(p,x,z,h,autumn=false){
  const [deep,leaf,light]=autumn?['#c55322','#ed8529','#ffbd38']:['#498030','#80a536','#aec549'];
  part(p,'taper',oak,x,h*.3,z,.68,h*.6,.62);
  rock(p,deep,x,h*.6,z,h*.95,h*.66);
  for(const d of sides)rock(p,leaf,x+h*.23*d,h*(.68+d*.04),z+.25,h*.6,h*.59);
  rock(p,light,x-.23,h*.88,z-.16,h*.73,h*.52);
}

// Unbuilt house plots start as fruit trees. Both rows use the same local
// coordinates as the cottages and are submitted as a single instanced mesh.
export function orchard(){
  const p=[];
  tree(p,-.52,-.25,3.95);
  for(const d of sides){
    rock(p,'#3e7836',1.55,.61,d*.44,1.97,1.46);
    rock(p,'#92b43d',1.67,1,d*.39,1.38,1.2);
    rock(p,'#ff5524',-.72+d*.92,2.8,1.02,.53);
    box(p,oak,d*2.24,.61,1.99,.24,1.33,.23);
  }
  rock(p,'#ff6726',-.93,3.6,.82,.51);
  box(p,beam,0,.88,1.99,4.46,.22,.2);
  return bakedMesh(p);
}

function spring(p,near){
  tree(p,-203.7,.16,5.7,true);
  for(let i=0;i<28;i++){
    const a=i*Math.PI/14,r=1+.1*Math.sin(a*3)+.05*Math.sin(a*7);
    const x=-197+7.35*r*Math.cos(a),z=.5+4.26*r*Math.sin(a);
    if(i%4!==0)rock(p,i%3?'#879379':'#ced0a0',x,.18,z,.68+.6*Math.sin(i)**2,.92);
    if(i%5===0)for(let k=-1;k<=1;k++){
      part(near,'cone','#aab639',x+k*.22,.53,z,.29,1.84-k*.35,.22,0,0,-k*.21);
    }
  }
  for(const [x,z] of [[-200,2],[-199,2.25],[-194,-1],[-193.4,-.6]]){
    drum(near,'#83bc52',x,-.01,z,.9,.09);
    rock(near,'#fff3c0',x,.14,z,.38);
  }
}

function grain(p,near){
  const {x,z}=farm;
  drum(p,'#877267',x,.46,z,4.59,.98);
  part(p,'taper',cream,x,3.32,z,4.32,5.84,4.32);
  for(const [y,w] of [[1,4.36],[3.56,3.97],[5.98,4.25]])drum(p,oak,x,y,z,w,.31);
  for(const d of sides){
    box(p,oak,x+d*1.05,3.4,z+1.36,.19,5,.18,0,0,d*.067);
    box(near,beam,x+d*.64,4.59,z+1.63,.2,2.49,.16,0,0,d*.56);
  }
  part(p,'arch',oak,x,1.39,z+2,1.32,2.6,.31);
  part(p,'arch',beam,x,1.36,z+2.16,.95,2.1,.15);
  drum(p,'#bf4927',x,6.26,z,4.6,.35);
  part(p,'spire','#d35725',x,7.63,z,4.68,2.67,4.68);
  rock(p,gold,x,9.03,z,.61);
  for(let i=0;i<45;i++){
    const px=-188.4+(i%9)*1.68,pz=13.4+Math.floor(i/9)*1.66;
    if(Math.hypot(px-x,pz-z)<2.45)continue;
    part(near,'rock',i%3?'#efaf31':'#fed655',px,.4,pz,1.45,1.6+Math.cos(i)*.6,1.71,.1,0,-.16);
  }
}

// The canvas sails are a single moving piece. The stone tower lives in the
// static tile so its shadow remains valid while the wheel turns.
export function windmill(){
  const p=[];
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2,s=Math.sin(a),c=Math.cos(a);
    box(p,oak,2.49*c,2.49*s,0,5.05,.19,.21,0,0,a);
    box(p,cream,3.31*c-.55*s,3.31*s+.55*c,0,3.48,1.03,.12,0,0,a);
    for(const r of [1.62,2.65,3.68,4.86]){
      box(p,r===4.86?'#bf4927':beam,r*c-.54*s,r*s+.54*c,.078,r===4.86?.35:.088,1.2,.08,0,0,a);
    }
  }
  part(p,'cylinder',oak,0,0,-.54,1.25,2.03,1.25,Math.PI/2);
  rock(p,gold,0,0,.48,.73);
  const sails=bakedMesh(p);
  sails.castShadow=false;
  sails.position.set(farm.x,5.59,farm.z+2.32);
  return sails;
}

function waterWell(p){
  const {x,z}=well;
  drum(p,'#7e7068',x,.53,z,3.26,1.1);
  drum(p,stone,x,1.18,z,3.49,.36);
  drum(p,'#185063',x,1.39,z,2.54,.09);
  for(const d of sides){
    box(p,oak,x+d*1.34,2.08,z,.26,4.18,.32);
    box(p,'#247e86',x,4.04,z+d*.92,4.16,.22,2.21,d*.51);
    box(p,beam,x,3.59,z+d*1.91,4.24,.19,.18);
  }
  box(p,oak,x,4.58,z,4.42,.23,.32);
  box(p,beam,x,2.51,z,3.47,.19,.19);
}

function stall(p,near,[x,z]){
  box(p,oak,x,.57,z+.75,4.78,1.17,1.78);
  box(p,beam,x,1.22,z+.75,4.96,.22,1.98);
  for(const side of sides)box(p,oak,x+side*2.23,1.69,z,.21,3.5,.23);
  for(let j=-3;j<=3;j++){
    const px=x+j*.765;
    for(const d of sides)rock(near,['#ea4421','#ffa51e','#9bc23e'][Math.floor((j+3)/3)],px+d*.19,1.47,z+1.16+d*.28,.56);
  }
  for(const d of sides){
    const px=x+d*2.51,pz=z+1.92;
    drum(near,beam,px,.51,pz,.95,1.12);
    for(const y of [.24,.89])drum(near,iron,px,y,pz,1,.11);
  }
}

export function market(p,near){
  grain(p,near);
  spring(p,near);
  waterWell(p);
  for(const site of stalls)stall(p,near,site);
  for(const [x,z,h] of [[-147,-20.7,5.1],[-150.2,-13.9,3.6],[-148,17.6,4],[-166,21.4,3.6],[-136,-20,4.7]]){
    tree(p,x,z,h,h>5||h===4);
  }
  // A low crenellated curtain wall opens onto the road to the formation.
  for(const side of sides){
    const x=-134.3;
    box(p,'#817974',x,.86,13.4*side,1.24,1.86,17.9);
    box(p,stone,x,1.89,13.4*side,1.43,.32,17.9);
    for(let i=0;i<10;i++)box(p,stone,x,2.32,side*(4.9+1.88*i),1.34,.63,1.1);
    for(const z of [side*4.91,side*21.83]){
      drum(p,'#918787',x,1.65,z,2.74,3.4);
      drum(p,stone,x,3.27,z,3.16,.52);
      part(p,'spire','#325170',x,4.6,z,3.68,2.27,3.68);
      rock(p,gold,x,5.72,z,.49);
      box(p,iron,x,2.82,z+1.34,.29,.82,.12);
    }
  }
}

// Keep the themed parts on one small mesh. The forests and cliff can then
// use the same large buffers, regardless of how the six seats are filled.
export function guildFrontage(faction){
  const p=[],{roof,trim,light}=guilds[faction];
  const emblem={alliance:'drum',horde:'fang',undead:'rock',grove:'leaf',storm:'bolt',oath:'shield'}[faction];
  for(const [x,z] of stalls){
    for(let j=-3;j<=3;j++){
      const px=x+j*.765,color=j%2?roof:trim;
      for(const d of sides)box(p,color,px,3.46,z+d*.82,.771,.16,1.98,d*.5);
      box(p,color,px,2.79,z+1.68,.774,.53,.18);
    }
    part(p,'sash',roof,x,2.79,z+1.81,1.44,1.29,.13);
    part(p,emblem,trim,x,2.67,z+1.94,.8,.86,.13);
  }
  const yard=estate.mine1;
  for(const d of sides){
    // The sawmill ridge, gable and loading beams frame the stacked logs.
    const x=yard.x-1.65,z=yard.z+4.1;
    box(p,roof,x+1.8*d,4.95,z,4.43,.25,3.98,0,0,-d*.56);
    box(p,trim,x+1.8*d,4.95,z+2.22,4.43,.21,.14,0,0,-d*.56);
    part(p,'sash',roof,x+2.74*d,3.23,z+1.55,.94,1.46,.13);
    // Brace both mine portals without covering their moving winches.
    for(const offset of [-3.3,2.7]){
      const px=estate.mine0.x+offset,pz=estate.mine0.z+(offset>0?0:1.4);
      box(p,roof,px+d*1.41,4.61,pz+1.34,3.06,.28,3.77,0,0,-d*.5);
      box(p,trim,px+d*1.41,4.61,pz+3.25,3.2,.22,.18,0,0,-d*.5);
      part(p,emblem,light,px+d*2.11,2.98,pz+3.16,.67,.68,.18);
    }
  }
  return bakedMesh(p);
}
