import * as THREE from '../vendor/three.module.js';
import { bake, part } from './model-parts.js';
import { figureMaterial } from './unit-finish.js';
import { miniature } from './figure-view.js';
import { dressFort, fortKey } from './fort-detail.js';

// Three openings span the actual formation. The end walls turn inward to
// meet the towers three metres behind them. Z runs along the curtain wall.
const span=26/3,half=span/2,ends=[-1,1],bays=[-span,0,span];
const material=figureMaterial(),walls=new Map(),doors=new Map();
const gold='#dda449',brass='#87502c',iron='#29232d',ember='#ff881a';
const houses={
  alliance:['#ab9f8c','#ebd8ab','#51495c','#63e1ff','spire'],
  horde:   ['#946044','#d4a36b','#512d25','#ff7719','cone'],
  undead:  ['#7d768e','#cdc2df','#3b324d','#d07fff','fang'],
  grove:   ['#837c52','#e1c993','#4a4129','#9fec5a','leaf'],
  storm:   ['#798c98','#ccedee','#39455d','#6af6ff','bolt'],
  oath:    ['#c49164','#ffdf9d','#653c36','#ffc23c','pyramid'],
};

export function gateFaction(state,team){
  const faction=state.muster?.leaders?.[team==='player'?0:3]?.faction;
  return houses[faction]?faction:team==='player'?'alliance':'horde';
}

function masonry(team,faction,stage){
  const key=team+':'+faction+':'+stage;
  if(walls.has(key))return walls.get(key);
  const [stone,cap,shade,gem,peak]=houses[faction];
  const dir=team==='player'?1:-1,cloth=dir===1?'#2061bc':'#c12932';
  const p=[],box=(...args)=>part(p,'box',...args);
  const ruined=stage===3;
  for(const sign of ends){
    // Corner bastions and returns to the independently destructible towers.
    const z=sign*13;
    box(shade,-dir*1.33,.19,z,2.74,.38,1.62);
    box(shade,0,.19,sign*14.68,1.7,.38,2.64);
    if(!ruined){
      const h=stage===2?1.03:1.86;
      box(stone,-dir*1.31,h*.5,z,2.14,h,1.19);
      box(cap,-dir*1.33,h,z,2.33,.16,1.31);
      box(stone,0,h*.5,sign*14.68,1.29,h,2.58);
      box(cap,0,h,sign*14.68,1.52,.16,2.62);
      for(const stop of [14.46,15.63]){
        box(stone,0,h+.3,stop*sign,1.34,.49,.65);
        box(cap,0,h+.58,stop*sign,1.49,.14,.73);
      }
    }
    for(const pos of [half,13]){
      const z=pos*sign,center=pos===half;
      const broken=ruined||stage===2&&(!center||sign<0)||stage===1&&!center&&sign<0;
      const h=ruined?(center?.49:1.24):broken?1.85:center?3.26:2.64;
      box(shade,0,.21,z,2.33,.42,2.06);
      box(stone,0,h/2,z,1.73,h,1.49);
      box(cap,0,.52,z,2.05,.22,1.76);
      if(broken){
        for(let j=0;j<7;j++){
          const tilt=j*2.62+pos;
          box(j%2?shade:stone,Math.cos(tilt)*.69,h, z+Math.sin(tilt)*.54,
            .64,.29+.31*Math.cos(j)**2,.61,tilt*.45,tilt,.34);
        }
        continue;
      }
      // Banded piers, arrow slit, and a house-specific lantern or finial.
      box(shade,0,h-.39,z,1.99,.32,1.7);
      box(cap,0,h-.15,z,2.23,.22,1.89);
      box(iron,0,h-1.19,z+.76,.52,1.21,.06);
      box(ember,0,h-1.16,z+.81,.22,.81,.06);
      box(gold,0,h-1.78,z+.79,.74,.11,.23);
      box(cloth,0,h+.12,z,2.05,.37,1.74);
      if(peak==='spire'||peak==='pyramid'){
        part(p,peak,cloth,0,h+.73,z,2.47,1.3,2.47,0,Math.PI/4);
        part(p,'rock',gold,0,h+1.44,z,.42,.63,.42);
      }else{
        for(const d of ends){
          part(p,peak,peak==='cone'?cap:gem,d*.48,h+.84,z,.65,1.45,.61,0,d*.2,-d*.34);
        }
        part(p,'rock',gold,0,h+.45,z+.29,.81,.82,.86);
        part(p,'rock',gem,0,h+.55,z+.43,.54,.61,.61);
      }
    }
  }
  if(ruined){
    // Scattered remains leave the middle of each gap visibly passable.
    for(const z of bays)for(const d of ends)for(let i=0;i<9;i++){
      const a=i*2.551+z,r=1.08+i*.21;
      box([stone,shade,iron,brass][i%4],1.1*Math.sin(a),.12,
        z+d*(r+.44*Math.sin(i)),.26+r*.16,.12+r*.08,.49,a,.74*a,i*.29);
    }
  }
  const geometry=bake(p,({color})=>({
    metal:color===gold||color===brass?1:0,light:color===gem||color===ember?1:0,
  }));
  walls.set(key,geometry);
  return geometry;
}

// A half gate runs from its jamb toward +Z. Six instances share the same
// mesh and retract in pairs into the piers, exposing lanes for allied ranks.
function leaf(team,stage,reinforced=false){
  const key=team+':'+stage+':'+reinforced;
  if(doors.has(key))return doors.get(key);
  const p=[],box=(...args)=>part(p,'box',...args);
  const paint=team==='player'?'#257cd9':'#dd3929',rim=team==='player'?'#80deff':'#ffa160';
  const length=half-.68;
  box(iron,0,.25,length/2,1.11,.38,length);
  for(let i=0;i<6;i++){
    const z=(i+.5)*length/6;
    const missing=stage>0&&(i===2||stage===2&&(i===3||i===0));
    const h=missing?.85:2.34;
    box(i%2?'#754225':'#a15b33',0,h/2,z,1.07,h,.57);
    if(reinforced){
      box(i%2?'#62616b':'#444452',0,h*.55,z,1.38,h*.8,.57);
      box(gold,0,h+.06,z,1.62,.2,.59);
      if(!missing&&i%2===0)part(p,'pyramid',iron,0,h+.5,z,.74,.84,.74,0,Math.PI/4);
    }
    for(const d of ends)box(iron,d*.58,h-.08,z,.19,.35,.64);
    if(i===1||i===4){
      box(iron,0,h+.07,z,1.46,.21,.25);
      for(const d of ends)part(p,'pyramid',gold,d*.53,h+.29,z,.24,.34,.24);
    }
    if(i===5){
      box(gold,0,h+.17,z,1.59,.25,.65);
      box(paint,0,h+.34,z,1.39,.18,.59);
      part(p,'rock',rim,0,h+.49,z+.13,.71,.44,.45);
    }
  }
  for(const z of [.32,length-.31])box(iron,0,1.17,z,1.23,2.26,.2);
  box(brass,0,.59,length/2,1.22,.18,length);
  const geometry=bake(p,({color})=>({metal:color===brass||color===gold?1:0,light:color===rim?.7:0}));
  doors.set(key,geometry);
  return geometry;
}

const transform=new THREE.Matrix4();
function slide(center,side,open){
  const length=Math.max(.01,1-open);
  transform.makeScale(side,1,side*length);
  return transform.setPosition(0,0,center-side*(half-.68));
}

export function makeGate(team,faction,stage){
  const root=new THREE.Group(),body=new THREE.Mesh(masonry(team,faction,stage),material);
  const panels=new THREE.InstancedMesh(leaf(team,Math.min(2,stage)),material,6);
  panels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  body.castShadow=body.receiveShadow=panels.receiveShadow=true;
  root.add(body,panels);
  root.userData={flags:[],team,faction,stage,height:4.54};
  moveGate(root,faction,stage,0,0,false);
  return root;
}

export function moveGate(root,faction,stage,open,time,animate,reinforced=false){
  const d=root.userData,{team}=d,[body,panels]=root.children;
  const changed=d.stage!==stage||d.faction!==faction||d.reinforced!==reinforced;
  if(changed){
    if(stage===3&&d.stage!==3&&animate){d.fall=time;d.lastOpen=d.open;}
    body.geometry=masonry(team,faction,stage);
    if(stage!==3)panels.geometry=leaf(team,stage,reinforced);
    d.reinforced=reinforced;
    d.faction=faction;d.stage=stage;d.dye=undefined;
  }
  // Panels sink and tip into the breach before the lane clears completely.
  if(stage!==3||!animate||time<d.fall||time-d.fall>.51)d.fall=undefined;
  // The simulation clears the wall immediately. Let its last visible door
  // configuration pitch outward before the debris settles.
  if(d.fall!==undefined)open=d.lastOpen;
  panels.visible=open<1&&(stage!==3||d.fall!==undefined);
  const t=d.fall===undefined?0:(time-d.fall)/.51;
  panels.position.y=-3.85*t*t;
  panels.rotation.z=(team==='player'?1:-1)*.61*t;
  if(open!==d.open){
    let index=0;
    for(const center of bays)for(const side of ends)panels.setMatrixAt(index++,slide(center,side,open));
    panels.instanceMatrix.needsUpdate=true;
    // The closed state encloses every animation pose. Keep its broad bounds
    // during a march instead of measuring six matrices again each frame.
    panels.boundingSphere??=new THREE.Sphere(new THREE.Vector3(0,1.5,0),13);
    d.open=open;
  }
  return changed;
}

// Canvas mode uses the same geometry. Cache the fixed stonework separately
// from one moving bay so a gate animation never redraws an entire fortress.
export function paintGate(ctx,cache,team,faction,stage,open,point,scale,b={},livery){
  const pixels=20,step=Math.round(open*8),ratio=scale/pixels;
  const draw=(key,height,baseline,z,model)=>{
    if(!cache.has(key)){
      const sprite=document.createElement('canvas');
      sprite.width=120;sprite.height=height;
      miniature(sprite)(model(),Math.asin(.75),pixels,baseline);
      cache.set(key,sprite);
    }
    const sprite=cache.get(key);
    ctx.drawImage(sprite,point.x-60*ratio,point.y+.75*z*scale-baseline*ratio,120*ratio,height*ratio);
  };
  if(stage!==3&&step<8){
    for(const z of bays)draw('leaf:'+team+':'+stage+':'+step+':'+!!b.reinforced,172,111,z,()=>{
      const pair=new THREE.Group();
      for(const side of ends){
        const panel=new THREE.Mesh(leaf(team,stage,!!b.reinforced),material);
        panel.applyMatrix4(slide(0,side,step/8));
        pair.add(panel);
      }
      return pair;
    });
  }
  const dye=livery?.fort(team);
  draw('wall:'+team+':'+faction+':'+stage+fortKey(b,faction,stage)+(dye?.id??''),570,320,0,()=>{
    const root=new THREE.Group();
    root.add(new THREE.Mesh(masonry(team,faction,stage),material));
    dressFort(root,b,faction,stage);
    livery?.dressCastle(root,dye);
    return root;
  });
}
