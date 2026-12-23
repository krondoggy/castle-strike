import * as THREE from '../vendor/three.module.js';
import { bake, part } from './model-parts.js';
import { figureMaterial } from './unit-finish.js';

// Only the additions are cached by tier and garrison. The large stone
// meshes, moving doors and flags are still shared by all upgrade paths.
const models=new Map(),material=figureMaterial(),sides=[-1,1];
const gold='#ecb34c',brass='#9e602c',iron='#2f2632',cap='#d6c6ac';
const sigils={
  alliance:'#fff5a4',horde:'#ff6a27',undead:'#a579fb',
  grove:'#a2f15b',storm:'#64edff',oath:'#ffdd76',
};
export const fortLight=faction=>sigils[faction]||gold;

export function fortKey(b,faction,stage){
  if(stage===3)return '';
  const level=b.tier||1;
  const upgrades=b.kind==='gate'?Number(!!b.archers)+2*Number(!!b.reinforced):
    b.kind==='tower'?(b.specialized?faction:'')+(b.battery?'+battery':''):'';
  if(level===1&&!upgrades)return '';
  const damage=b.kind==='gate'?stage:b.kind==='tower'&&stage===2?2:0;
  return b.kind+':'+b.team+':'+level+':'+damage+':'+upgrades;
}

function build(b,faction,stage){
  const p=[],west=b.team==='player',dir=west?1:-1,level=b.tier||1;
  const roof=west?'#295aca':'#bc2332',dark=west?'#162348':'#571f30',gem=west?'#68dbff':'#ff9445';
  const box=(...args)=>part(p,'box',...args);
  const oct=(color,x,y,z,w,h)=>part(p,'drum',color,x,y,z,w,h,w);
  const light=fortLight(faction),metal=level===3?gold:brass;
  function archer(z){
    // A projecting timber platform, a hooded bowman and a drawn bow.
    const x=1.22*dir;
    box(iron,x,2.13,z,1.19,.19,1.54);
    box(brass,x,2.26,z,1.22,.13,1.58);
    for(const d of sides)box(iron,dir*1.18,1.71,z+d*.54,1.21,.19,.17,0,0,dir*.74);
    box(iron,x,2.56,z,.53,.51,.54);
    part(p,'taper',roof,x,2.95,z,.71,.64,.82);
    part(p,'rock',roof,x,3.38,z,.74,.78,.75);
    box(gold,x,3.39,z,.64,.12,.71);
    box(iron,x+.24*dir,3.33,z,.28,.29,.51);
    box('#ffc582',x+.39*dir,3.35,z,.04,.09,.31);
    for(const d of sides){
      box(brass,x+.64*dir,3.1+d*.36,z,.12,.82,.09,0,0,d*dir*.48);
      box(iron,x+.48*dir,3.1+d*.34,z,.047,.7,.04,0,0,-d*dir*.39);
      box(roof,x+.34*dir,3.06,z+d*.25,.67,.19,.19,0,d*dir*.44);
    }
    box(cap,x+.74*dir,3.1,z,1.21,.055,.055);
    part(p,'cone',gold,x+1.4*dir,3.1,z,.16,.31,.16,0,0,-dir*Math.PI/2);
  }
  function gate(){
    for(const sign of sides)for(const stop of [13,13/3]){
      const z=stop*sign,center=stop<10;
      const broken=stage===2&&(!center||sign<0)||stage===1&&!center&&sign<0;
      if(level>=2){
        const x=-dir*.77;
        box(dark,x,.57,z,1.53,1.06,2.62);
        box(metal,x,1.1,z,1.56,.2,2.67);
        if(!broken)for(const d of sides){
          const crest=(center?3.26:2.64)+.23;
          box(metal,0,crest,z+d*.91,2.21,.3,.25);
          if(level===3){
            part(p,'pyramid',gold,0,crest+.63,z+d*.91,.69,1.09,.69,0,Math.PI/4);
            part(p,'rock',gem,0,crest+1.14,z+d*.91,.3,.43,.33);
          }
        }
      }
      if(b.reinforced){
        box(iron,dir*1.02,1.1,z,.33,2.21,1.67);
        for(const yy of [.42,1.75])box(metal,dir*1.23,yy,z,.25,.23,1.86);
        part(p,'shield',gold,dir*1.28,1.14,z,1.01,1.14,.14,0,Math.PI/2);
      }
      if(b.archers)archer(z);
    }
  }
  function castle(){
    // Flanking guardhouses rise beside the entrance. At tier III a new
    // pair of high lantern spires brackets the keep's existing roof.
    for(const d of sides){
      const x=2.93*d;
      oct(iron,x,.21,5.1,2.26,.4);
      oct(dark,x,1.46,5.1,1.76,2.18);
      oct(metal,x,2.49,5.1,2,.22);
      oct(cap,x,2.76,5.1,1.94,.29);
      part(p,'arch',gem,x,1.69,5.95,.54,1.12,.11);
      part(p,'spire',roof,x,3.72,5.1,2.31,1.7,2.31);
      part(p,'rock',gold,x,4.57,5.1,.38,.62,.38);
      for(let n=0;n<3;n++)box(gold,x,1+n*.52,6.02,.72,.09,.15);
      if(level<3)continue;
      const xx=d*3.83;
      oct(dark,xx,6.92,-.64,1.97,6.72);
      for(const y of [4.28,8.12,10.14])oct(gold,xx,y,-.64,2.29,.24);
      oct(cap,xx,9.06,-.64,2.05,1.68);
      for(const m of [-1,0,1]){
        const a=m*Math.PI/4,ax=xx+Math.sin(a)*.97,az=-.64+Math.cos(a)*.97;
        part(p,'arch',iron,ax,9.08,az,.51,1.28,.15,0,a);
        part(p,'arch',gem,ax,9.08,az,.28,.91,.21,0,a);
      }
      part(p,'spire',roof,xx,11.46,-.64,2.62,2.61,2.62);
      oct(gold,xx,11.76,-.64,1.18,.13);
      part(p,'rock',gold,xx,12.82,-.64,.51,1.21,.51);
      box(gold,d*1.16,5.41,4.68,.21,1.54,.27,0,0,-.49*d);
      part(p,'rock',gem,d*1.54,6.14,4.68,.45,.65,.45);
    }
  }
  function tower(){
    if(level>=2){
      oct(dark,0,1.33,0,2.48,.76);
      oct(metal,0,1.69,0,2.65,.18);
      for(const d of sides){
        box(metal,d*1.1,1.93,0,.67,1.9,.92);
        part(p,'pyramid',roof,d*1.1,3.13,0,1.05,.81,1.05,0,Math.PI/4);
      }
    }
    if(level===3&&stage<2){
      oct(gold,0,3.94,0,3.02,.29);
      for(let i=0;i<8;i++){
        const a=(i+.5)*Math.PI/4,x=1.37*Math.sin(a),z=1.37*Math.cos(a);
        box(dark,x,4.26,z,.58,.61,.45,0,a);
        part(p,'pyramid',gold,x,4.92,z,.62,.87,.62,0,a);
      }
    }
    if(b.battery){
      // A heavy counterweight bow on the lane-facing balcony.
      const y=stage===2?2.54:3.84,z=1.93;
      box(iron,dir*.71,y-.48,z-.31,1.71,.37,1.73);
      box(brass,dir*.78,y-.19,z,1.95,.27,.57);
      for(const d of sides){
        box(gold,dir*1.15,y,z+d*.57,.21,.24,1.39,0,dir*d*-.57);
        box(iron,dir*.47,y,z+d*.61,.085,.08,1.38,0,dir*d*.43);
        part(p,'rock',gold,dir*.8,y,z+d*1.14,.39,.41,.39);
      }
      box(cap,dir*1.11,y+.17,z,2.24,.15,.15);
      part(p,'pyramid',gem,dir*2.21,y+.17,z,.54,.85,.54,0,0,-dir*Math.PI/2);
    }
    if(!b.specialized)return;
    // The specialized tower's rune remains on its base after its roof falls.
    part(p,'shield',iron,0,1.85,1.29,1.31,1.57,.18);
    part(p,'rock',light,0,1.98,1.44,.64,.92,.34);
    if(stage===2)return;
    const y=4.34;
    for(const d of sides){
      const x=d*1.62;
      box(dark,x*.8,y-.31,0,1.35,.39,.95);
      box(metal,x,y,0,.9,.21,1);
      if(faction==='alliance'){
        for(let i=0;i<3;i++)part(p,'leaf',i===1?gold:light,x+d*i*.28,y+.59+i*.28,0,.56,1.52,.35,0,0,-d*(.27+i*.17));
      }else if(faction==='horde'){
        part(p,'taper',iron,x,y+.49,0,1.17,.82,1.17,Math.PI);
        oct(brass,x,y+.87,0,1.18,.13);
        for(const m of [-1,0,1])part(p,'cone',m?light:'#ffdb57',x+.26*m,y+1.3,0,.51,m?.75:1.5,.59,0,0,-m*.31);
      }else if(faction==='undead'){
        part(p,'rock','#f5d8b1',x,y+.52,0,1.21,1.23,1.15);
        for(const m of sides)box(iron,x+m*.18,y+.55,.41,.24,.26,.26);
        part(p,'cone','#f5d8b1',x+d*.13,y+1.54,0,.77,1.89,.78,0,0,-d*.31);
        part(p,'rock',light,x+d*.4,y+2.48,0,.42,.73,.43);
      }else if(faction==='grove'){
        box('#674126',x,y+.79,0,.44,1.58,.43,0,0,-d*.37);
        for(let i=0;i<4;i++)part(p,'leaf',i%2?'#389343':light,x+d*i*.24,y+.64+i*.32,.12,.91,1.38,.64,0,0,d*(i%2?.59:-.77));
      }else if(faction==='storm'){
        for(const m of sides)part(p,'spire','#84a3d9',x+m*.35,y+.8,0,.47,1.61,.52,0,0,-m*.21);
        part(p,'bolt',light,x,y+1.66,.28,1.13,1.89,.27);
      }else{
        part(p,'band',gold,x,y+1.15,0,1.24,1.99,.77);
        part(p,'rock',light,x,y+1.14,0,.83,1.27,.67);
      }
    }
  }
  if(b.kind==='gate')gate();
  else if(b.kind==='castle')castle();
  else tower();
  return bake(p,({color})=>({metal:color===gold||color===brass?1:0,light:color===light||color===gem?1.03:0}));
}

export function dressFort(root,b,faction,stage){
  const data=root.userData,key=fortKey(b,faction,stage);
  if(key===data.fortDetail)return false;
  data.fortDetail=key;
  data.detail?.removeFromParent();
  if(key){
    if(!models.has(key))models.set(key,build(b,faction,stage));
    const mesh=data.detail??=new THREE.Mesh(models.get(key),material);
    mesh.geometry=models.get(key);
    mesh.castShadow=mesh.receiveShadow=true;
    (b.kind==='gate'?root:root.children[0]).add(mesh);
  }
  return true;
}
