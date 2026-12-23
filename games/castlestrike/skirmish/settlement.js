import * as THREE from '../vendor/three.module.js';
import { part, bake } from '../src/model-parts.js';
import { figureMaterial } from '../src/unit-finish.js';
import { miniature } from '../src/figure-view.js';
import { works } from './board.js';
import { houses, buildHall, dress, sunCrest } from './landmarks.js';

const sides=[-1,1],quarter=Math.PI/4;
const iron='#322c3c',shade='#736773',stone='#b3a391',ivory='#eddbb6',oak='#663b27',wood='#ba7740';
const brass='#b77530',gold='#f8bd4c',fire='#ff6814',amber='#ffbd3b',crystal='#60f5ff';
const west={eave:'#162854',tile:'#245bb8',ridge:'#428df4'};
const east={eave:'#56172e',tile:'#b52037',ridge:'#ef4931'};
const box=(p,...args)=>part(p,'box',...args);
const drum=(p,c,x,y,z,w,h)=>part(p,'drum',c,x,y,z,w,h,w);
const hip=(p,c,x,y,z,w,h,d=w)=>part(p,'pyramid',c,x,y+h/2,z,w*Math.SQRT2,h,d*Math.SQRT2,0,quarter);

function foundation(p,size){
  box(p,iron,0,.08,0,size,.32,size);
  box(p,shade,0,.23,0,size-.34,.18,size-.34);
  const w=size/5;
  for(const d of sides)for(let i=-2;i<=2;i++){
    box(p,i%2?stone:'#9e8f80',i*w,.28,d*(size-.58)/2,w-.04,.25,.55);
    if(Math.abs(i)<2)box(p,stone,d*(size-.58)/2,.28,i*w,.55,.25,w-.04);
  }
}

function stairs(p,z,width){
  for(let i=0;i<3;i++)box(p,i===2?ivory:stone,0,.04+i*.19,z-i*.32,width-.17*i,.24,.39);
}

// The two building sites already have their final footprints. Idle masonry,
// folded canvas and stacked materials give way to lit windows on unlock.
function forgeSite(p){
  foundation(p,5.6);
  for(const d of sides){
    for(const e of sides){
      const x=d*2.31,z=e*2.23,h=e<0?2.81:1.59;
      box(p,oak,x,h/2,z,.35,h,.35);
      box(p,wood,x,h,z,.36,.13,.36);
      box(p,iron,x,h-.22,z,.41,.19,.41);
    }
    box(p,wood,d*2.32,.98,0,.2,.23,4.25);
    box(p,oak,d*2.32,.96,0,.25,.24,4.11,-.25);
    box(p,d<0?shade:stone,1.55*d,.71,-.78,1,1,1.27);
    box(p,stone,1.55*d,1.3,-.78,1.18,.27,1.47);
    for(let j=0;j<3;j++)box(p,j%2?wood:oak,1.62*d,.51+j*.21,1.14,.89,.19,1.56);
    box(p,'#ab6542',d*1.14,2.53,-1.96,2.26,.14,1.65,.31);
  }
  box(p,oak,0,2.56,-2.31,5.21,.25,.3);
  box(p,wood,0,2.25,-1.16,4.68,.2,.18);
  box(p,iron,0,.51,-.08,2,.35,2.68);
  for(let j=0;j<4;j++)box(p,shade,0,.76,.91-.66*j,1.56,.26,.56);
  box(p,oak,0,.89,2.26,4.5,.28,.19);
  box(p,wood,0,1.31,2.28,4.5,.22,.21);
}

function academySite(p){
  drum(p,iron,0,.12,0,6,.38);
  drum(p,stone,0,.36,0,5.66,.21);
  drum(p,'#544c66',0,.49,0,4.86,.16);
  part(p,'band',brass,0,.61,0,2.81,2.81,1.46,Math.PI/2);
  for(const d of sides){
    for(const e of sides){
      const x=1.78*d,z=1.65*e,h=e<0?1.86:1.07;
      drum(p,shade,x,.5,z,1.23,.39);
      drum(p,stone,x,h/2+.43,z,.88,h);
      drum(p,ivory,x,h+.48,z,1.05,.22);
    }
    box(p,oak,d*2.42,1,0,.22,.24,3.51,.24);
    box(p,'#74618f',d*1.78,2.06,-1.06,1.08,.1,1.44,.52);
    box(p,brass,0,.6,0,.23,.08,3.65,0,d*quarter);
  }
  drum(p,brass,0,.68,0,1.14,.18);
  hip(p,'#9893ba',0,.78,0,.68,.42);
  stairs(p,3.23,2.66);
}

// The camera looks down on the roofs. Leave air between the four corner
// towers so the changing skyline reads even at phone size.
function keepTower(p,x,z,h,roof,spire,trim){
  drum(p,iron,x,.27,z,2.38,.54);
  drum(p,shade,x,.68,z,2.28,.42);
  drum(p,stone,x,(h+.65)/2,z,1.96,h-.65);
  drum(p,ivory,x,.99,z,2.1,.24);
  for(let j=-1;j<=1;j++){
    const a=j*quarter;
    if(trim&&!j){
      part(p,'sash',gold,x,h-1.49,z+.96,.78,1.83,.09);
      part(p,'sash',roof.tile,x,h-1.46,z+1.01,.63,1.65,.08);
      box(p,trim,x,h-1.52,z+1.07,.33,.33,.08,0,0,quarter);
      continue;
    }
    const slit=(c,r,w,height)=>box(p,c,x+r*Math.sin(a),h-1.34,z+r*Math.cos(a),w,height,.09,0,a);
    slit(iron,.92,.43,1.19);
    slit(amber,.968,.17,.81);
  }
  // A deep shadow line below the projecting machicolations.
  drum(p,shade,x,h-.49,z,2.14,.22);
  drum(p,iron,x,h-.3,z,2.31,.19);
  drum(p,ivory,x,h-.08,z,2.5,.34);
  if(!spire){
    drum(p,roof.eave,x,h+.11,z,2.18,.14);
    for(let j=0;j<8;j++){
      const a=j*quarter;
      box(p,ivory,x+.95*Math.sin(a),h+.33,z+.95*Math.cos(a),.52,.63,.47,0,a);
    }
    return;
  }
  drum(p,roof.eave,x,h+.18,z,2.73,.22);
  drum(p,gold,x,h+.32,z,2.8,.17);
  for(const [dy,w,rise,c] of [[.39,2.71,1.97,roof.tile],[1.11,2.06,1.82,roof.tile],[1.88,1.46,1.55,roof.ridge]]){
    if(dy>.4)drum(p,dy>1.8?brass:roof.eave,x,h+dy-.04,z,w,.15);
    part(p,'spire',c,x,h+dy+rise/2,z,w,rise,w);
  }
  drum(p,gold,x,h+2.8,z,.63,.16);
  part(p,'rock',gold,x,h+3.36,z,.44,.73,.44);
}

function gatehouse(p,roof,trim){
  // The outer arch sits proud of the oak doors. Dress each jamb with
  // a torch, then carry the heraldic colors down the entry steps.
  box(p,stone,0,2.03,1.91,3.59,3.76,1.95);
  part(p,'arch',ivory,0,1.98,2.95,2.95,3.66,.32);
  part(p,'arch',shade,0,1.89,3.13,2.51,3.31,.2);
  part(p,'arch',iron,0,1.81,3.25,2.26,3.06,.12);
  part(p,'arch',oak,0,1.81,3.32,1.94,2.62,.08);
  for(let j=-2;j<=2;j++){
    box(p,j%2?wood:'#995227',j*.36,1.74,3.38,.31,2.48-.13*j*j,.06);
  }
  for(const y of [1.19,2.21])box(p,iron,0,y,3.44,1.96,.16,.12);
  box(p,iron,0,1.82,3.44,.12,2.55,.11);
  for(let i=0;i<4;i++){
    const z=4.45-i*.29;
    box(p,i%2?stone:ivory,0,.04+i*.16,z,3.15-.18*i,.24,.31);
    box(p,gold,0,.17+i*.16,z,1.61,.06,.31);
    box(p,roof.tile,0,.2+i*.16,z,1.26,.055,.31);
  }
  for(const d of sides){
    part(p,'rock',gold,d*.24,1.72,3.54,.26,.32,.17);
    box(p,shade,d*1.51,.66,3.07,.66,1.21,.95);
    box(p,ivory,d*1.51,1.25,3.07,.72,.22,1);
    box(p,iron,d*1.48,2.02,3.18,.31,1.32,.45);
    box(p,brass,d*1.48,2.26,3.46,.46,.26,.52);
    part(p,'rock',fire,d*1.48,2.59,3.49,.49,.81,.47);
    part(p,'rock',amber,d*1.48,2.64,3.62,.31,.65,.3);
  }
  // Gabled canopy with a deep fascia and a shield tilted towards the camera.
  box(p,roof.eave,0,3.81,2.11,3.68,.29,2.62);
  box(p,oak,0,4.19,2.26,1.39,1.39,2.38,0,0,quarter);
  for(const d of sides){
    for(let j=0;j<3;j++){
      box(p,j===0?roof.ridge:roof.tile,d*(.32+j*.62),4.88-j*.44,2.24,.98,.24,2.47,0,0,-d*.49);
    }
    box(p,gold,d*.92,4.43,3.49,2.32,.18,.19,0,0,-d*.59);
  }
  box(p,brass,0,5.14,2.3,.21,.19,2.65);
  part(p,'shield',gold,0,4.19,3.7,1.59,1.38,.2,-.58);
  part(p,'shield',roof.eave,0,4.26,3.81,1.27,1.13,.12,-.58);
  part(p,'rock',trim,0,4.36,3.98,.86,1.15,.51,-.58);
}

const standardHeight=[0,9.9,10.59,12.42];
function hall(p,level,trim,roof){
  const h=level===1?5.85:6.29;
  box(p,iron,0,.19,-.12,5.89,.5,5.11);
  box(p,shade,0,.61,-.14,5.7,.4,5.01);
  box(p,stone,0,1.96,-.13,5.42,2.38,4.49);
  box(p,shade,0,3.05,-.13,5.86,.31,4.4);
  for(const d of sides){
    for(let i=-1;i<=1;i++)box(p,ivory,d*2.72,3.31,i*.64,.46,.66,.43);
    keepTower(p,2.83*d,-1.59,level===1?4.36:level===2?4.89:5.34,roof,level>=2);
    keepTower(p,2.73*d,1.96,level===1?3.55:level===2?4.17:4.24,roof,level===3,level>=2?trim:null);
  }
  // Upper hall with a gallery of illuminated lancets under the swept eaves.
  box(p,stone,0,h-1.66,-.96,3.28,3.28,3.07);
  box(p,ivory,0,h-1.79,-.96,3.48,.26,3.26);
  for(let j=-1;j<=1;j++){
    part(p,'arch',ivory,j*.93,h-.96,.64,.87,1.47,.19);
    part(p,'arch',iron,j*.93,h-.96,.76,.65,1.31,.12);
    part(p,'arch',amber,j*.93,h-.96,.84,.36,1.03,.08);
    box(p,oak,j*.93,h-.95,.91,.42,.11,.09);
  }
  box(p,roof.eave,0,h-.13,-.97,3.62,.34,3.62);
  box(p,gold,0,h+.09,-.97,3.77,.17,3.77);
  if(level===3){
    hip(p,roof.tile,0,h+.16,-.97,3.7,1.84);
    keepTower(p,0,-.97,7.36,roof,true);
  }else{
    for(let i=0;i<3;i++){
      const w=3.67-i*.86;
      hip(p,i===2?roof.ridge:roof.tile,0,h+.16+.61*i,-.97,w,2.38-.31*i);
      if(i)box(p,roof.eave,0,h+.13+.61*i,-.97,w,.14,w);
    }
    // Bronze ribs follow the hips up to the foot of the standard.
    for(const x of sides)for(const z of sides){
      box(p,gold,x*.93,h+1.74,-.97+z*.93,.115,4.08,.115,-z*.535,0,x*.47);
    }
  }
  gatehouse(p,roof,trim);
  const y=standardHeight[level];
  box(p,brass,0,y-.59,-.97,.14,2.62,.14);
  part(p,'rock',gold,0,y+.71,-.97,.36,.66,.36);
}

function armory(p){
  foundation(p,5.7);
  box(p,oak,0,1.62,-.36,4.87,2.69,3.68);
  box(p,shade,0,.68,-.32,5.19,.81,4.21);
  box(p,iron,0,2.96,-.36,5.55,.25,4.23);
  hip(p,'#9a3225',0,3.08,-.36,5.71,1.78,4.34);
  hip(p,'#dd5f25',0,3.64,-.36,4.38,1.49,3.51);
  box(p,brass,0,4.93,-.36,2.16,.26,.35);
  // A pair of iron-bound stacks with glowing mouths above the copper roof.
  for(const d of sides){
    const x=d*1.72,h=d<0?5.83:5.13;
    box(p,'#855048',x,h/2,-.99,1.13,h,1.19);
    for(const y of [h-.94,h-.11])box(p,iron,x,y,-.99,1.4,.33,1.46);
    box(p,brass,x,h+.1,-.99,1.45,.14,1.54);
    box(p,iron,x,h+.18,-.99,1.12,.09,1.21);
    box(p,fire,x,h+.24,-.99,.84,.08,.92);
    box(p,amber,x,h+.29,-.99,.49,.06,.49);
    box(p,wood,x,1.9,1.56,.42,2.81,.45);
    box(p,iron,x,1.38,1.57,.56,.21,.55);
    box(p,iron,x,2.57,1.57,.56,.21,.55);
    box(p,stone,d*1.32,1.61,2.03,.58,2.54,.87);
    box(p,shade,d*1.32,.75,2.03,.78,.81,1.14);
  }
  box(p,stone,0,2.62,1.83,2.97,1.45,1.11);
  part(p,'arch',iron,0,1.66,2.35,2.54,2.58,.37);
  part(p,'arch',fire,0,1.51,2.57,1.94,2.17,.1);
  part(p,'arch',amber,0,1.29,2.66,1.46,1.64,.09);
  for(let j=-2;j<=2;j++)box(p,iron,j*.39,1.14,2.78,.14,1.43,.12);
  box(p,iron,0,.53,2.69,2.25,.32,.59);
  box(p,iron,0,3.34,2.1,3.72,.31,1.35);
  box(p,brass,0,3.54,2.12,3.84,.17,1.41);
  box(p,iron,0,3.87,2.02,1.96,.54,.89);
  for(let j=0;j<8;j++){
    const a=j*quarter;
    box(p,brass,Math.sin(a)*.82,3.79+Math.cos(a)*.73,2.72-Math.cos(a)*.38,.28,.46,.31,-.48,0,-a);
  }
  part(p,'torus',gold,0,3.79,2.76,1.38,1.38,1.38,-.48);
  part(p,'drum',iron,0,3.79,2.76,1.06,.33,1.06,Math.PI/2-.48);
  part(p,'rock',gold,0,3.9,2.99,.57,.51,.39);
}

function academy(p){
  const plum='#51358b',violet='#8b64d2';
  drum(p,iron,0,.14,0,6,.43);
  drum(p,stone,0,.43,0,5.68,.29);
  drum(p,ivory,0,.64,0,5.21,.21);
  drum(p,plum,0,1.83,0,4.39,2.25);
  for(let j=0;j<8;j++){
    const a=j*quarter,x=Math.sin(a),z=Math.cos(a);
    part(p,'arch',iron,x*2.06,1.68,z*2.06,j?1:1.59,1.97,.14,0,a);
    part(p,'arch',crystal,x*2.15,1.68,z*2.15,j ? .53 : 1.11,1.53,.08,0,a);
    if(j%2){
      drum(p,ivory,x*2.39,1.88,z*2.39,.92,2.76);
      drum(p,gold,x*2.39,3.21,z*2.39,1.11,.27);
      part(p,'spire',violet,x*2.39,4.04,z*2.39,1.33,1.54,1.33);
      part(p,'rock',gold,x*2.39,4.83,z*2.39,.28,.52,.28);
    }
  }
  stairs(p,3.23,2.36);
  drum(p,gold,0,2.94,0,4.74,.23);
  drum(p,plum,0,3.13,0,4.87,.2);
  part(p,'taper',violet,0,3.55,0,4.71,.82,4.71);
  drum(p,gold,0,3.98,0,3.55,.16);
  drum(p,iron,0,4.12,0,3.36,.16);
  part(p,'torus',crystal,0,4.22,0,2.89,2.89,1.59,Math.PI/2);
}

function astrolabe(p){
  for(const d of sides){
    part(p,'spire',d>0?crystal:'#367abc',0,d*.74,0,1.88,1.48,1.88,d>0?0:Math.PI);
    part(p,'torus',d>0?gold:brass,0,0,0,3.31,3.31,2.41,Math.PI/2+d*.67);
    part(p,'rock',crystal,d*1.66,0,0,.38,.38,.38);
  }
}

// Use the castle's single-pass finish for gilding and lit windows. Bake each
// design once, and share the static geometry across all six districts.
const material=figureMaterial(),designs=new Map();
function design(id,build,faction){
  if(!designs.has(id)){
    const p=[];
    build(p);
    const style=houses[faction];
    designs.set(id,bake(p,({color})=>({
      metal:color===gold||color===brass||color===style?.edge?1:0,
      light:color===crystal||color===amber||color===fire||color===style?.light?1.18:0,
    })));
  }
  return designs.get(id);
}

function keepDesign(roof,trim,level,faction){
  if(!faction)return design(roof.tile+trim+level,p=>hall(p,level,trim,roof));
  return design(faction+level,p=>{
    if(faction==='alliance'){
      hall(p,level,gold,west);
      sunCrest(p,level);
    }
    else buildHall(p,faction,level,standardHeight[level]);
  },faction);
}

const workshops={armory,academy,forgeSite,academySite,astrolabe};
function workshop(key,faction){
  return design(key+(faction||''),p=>{
    if(key!=='astrolabe'||!faction||faction==='alliance')workshops[key](p);
    if(faction)dress(p,faction,key);
  },faction);
}

// Only the cloth moves. Each district reuses one small strip for all tiers.
const silk=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
function standard(trim){
  const vertices=[],colors=[],columns=new Map(),cloth=new THREE.BufferGeometry();
  const thread=new THREE.Color(gold),dye=new THREE.Color(trim);
  function stitch(i,j,color){
    const u=i/10,v=[-.5,-.41,0,.41,.5][j];
    const edge=1-Math.abs(v)*2;
    const x=2.25*u-Math.max(0,u-.7)*2.01*edge;
    if(!columns.has(x))columns.set(x,[]);
    columns.get(x).push(vertices.length);
    vertices.push(x,v*1.24,-v*.58);
    const light=.77+.23*Math.cos(8*u);
    colors.push(color.r*light,color.g*light,color.b*light);
  }
  for(let i=0;i<10;i++)for(let j=0;j<4;j++){
    const c=j===0||j===3?thread:dye;
    stitch(i,j,c);stitch(i+1,j,c);stitch(i+1,j+1,c);
    stitch(i,j,c);stitch(i+1,j+1,c);stitch(i,j+1,c);
  }
  const xyz=new THREE.Float32BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage);
  cloth.setAttribute('position',xyz);
  cloth.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const flag=new THREE.Mesh(cloth,silk);
  let previous;
  function fly(level,t){
    flag.position.set(0,standardHeight[level]-.14,-.97);
    if(previous===t)return;
    previous=t;
    for(const [x,indices] of columns){
      const a=3.49*x-4.6*t,dy=x*(.08*Math.cos(a)-.08),dz=x*.17*Math.sin(a);
      for(const i of indices){
        xyz.array[i+1]=vertices[i+1]+dy;
        xyz.array[i+2]=vertices[i+2]+dz;
      }
    }
    xyz.needsUpdate=true;
  }
  return {flag,fly};
}

// Frame the same model on the Keep panel, including the height of each tier.
export function paintKeep(canvas,level,trim='#59c6ff',faction){
  const model=new THREE.Mesh(keepDesign(west,trim,level,faction),material);
  const {flag,fly}=standard(trim);
  fly(level,0);
  model.add(flag);
  model.rotation.x=.55;
  const {min,max}=new THREE.Box3().setFromObject(model,true);
  const scale=.94*Math.min(canvas.width/(max.x-min.x),canvas.height/(max.y-min.y));
  miniature(canvas,true)(model,0,scale,canvas.height/2+scale*(max.y+min.y)/2);
}

const empty=new THREE.BufferGeometry();
export function settlement(scene,camp,trim,sites=works){
  const eastBank=camp.x>0,roof=eastBank?east:west;
  const model=key=>{
    const mesh=new THREE.Mesh(empty,material),{x,z}=sites[key];
    mesh.position.set(eastBank?-x:x,0,camp.z+z);
    mesh.castShadow=mesh.receiveShadow=true;
    if(sites!==works)mesh.scale.setScalar(key==='hall'?1.5:1.28);
    scene.add(mesh);return mesh;
  };
  const keepModel=model('hall'),{flag,fly}=standard(trim);
  keepModel.add(flag);
  const smith=model('armory'),school=model('academy'),gem=model('academy');
  let tier,style;
  return (keep,t,faction)=>{
    if(keep!==tier||faction!==style){
      tier=keep;style=faction;
      keepModel.geometry=keepDesign(roof,trim,keep,faction);
      smith.geometry=workshop(keep>=2?'armory':'forgeSite',faction);
      school.geometry=workshop(keep>=3?'academy':'academySite',faction);
      gem.visible=keep>=3;
      if(gem.visible)gem.geometry=workshop('astrolabe',faction);
    }
    fly(keep,t);
    gem.position.y=5.73*gem.scale.y+.23*Math.sin(2*t);
    gem.rotation.y=t;
  };
}
