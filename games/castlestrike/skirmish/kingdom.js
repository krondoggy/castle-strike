import * as THREE from '../vendor/three.module.js';
import { FIELD_RULES } from '../src/field-rules.js';
import { stampTown } from './town-ground.js';
import { part, bakedMesh } from '../src/model-parts.js';
import { FIELD, TOWER_Z, KEEP_X, WALLED_INNER_X as INNER_X, OUTER_X, CAMPS, works, estate, estates } from './board.js';

const {bridgeX,bridgeZ,battlefieldZ}=FIELD;
export const riverX=bridgeX-1.25;
const TAU=Math.PI*2;
const stone='#66655f',cap='#b9ad95',oak='#694128',gold='#efb458';
function seed(){
  let n=23571;
  return ()=> (n=Math.imul(1664525,n)+1013904223>>>0)/4294967296;
}

// Undeveloped land continues the forest past the inner walls. One mesh
// serves all four corners, built only for smaller matches.
export function reserveWoods(scene){
  const r=seed(),trees=[];
  for(let j=0;j<360;j++){
    const x=96+r()*147,z=32+r()*55;
    const glade=Math.abs(z-54-11*Math.sin(x*.08));
    if(glade<8&&r()<.85)continue;
    const h=3+r()*5,shade=r()<.5?['#143e39','#22634a','#4d8850']:['#24412f','#45713a','#739348'];
    part(trees,'box','#553223',x,.24*h,z,.52,.48*h,.52);
    for(let k=0;k<3;k++){
      const w=h*(.78-.15*k);
      part(trees,'pyramid',shade[k],x,h*(.44+.2*k),z,w,h*.6,w,0,x);
    }
  }
  const woods=bakedMesh(trees);
  return [-1,1].map(bank=>{
    const group=new THREE.Group();
    for(const side of [-1,1]){
      const mesh=woods.clone();mesh.scale.set(side,1,bank);group.add(mesh);
    }
    scene.add(group);
    return group;
  });
}

// Bake all tracks, paths, patches of scrub and fort foundations once. Texture
// coordinates here are world metres so changing the keep spacing moves the art.
export function* paintRoad(world,frontier=false,budget,sizePerSide=3,fieldV2=false){
  // This one-shot texture is read back for WebGL. Keep its thousands of
  // tiny paths off the GPU queue while the scene's shaders are compiling.
  const r=seed(),map=world.ground.material.map,c=map.image.getContext('2d',{willReadFrequently:true});
  const w=frontier?500:356,h=frontier?216:148;
  const size=budget&&budget.tier<2?2048:4096;
  c.canvas.width=size;c.canvas.height=frontier?size/2:1536;
  c.scale(c.canvas.width/w,c.canvas.height/h);c.translate(w/2,h/2);
  const band=c.createLinearGradient(0,-h/2,0,h/2);
  for(const [stop,color] of [[0,'#1b3730'],[.21,'#365337'],[.36,'#707740'],[.48,'#8a733e'],[.62,'#717d40'],[.8,'#3f603c'],[1,'#1c382e']])band.addColorStop(stop,color);
  c.fillStyle=band;c.fillRect(-w/2,-h/2,w,h);
  const mark=(x,z,a,b,color,t=0)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,z,a,b,t,0,TAU);c.fill();
  };
  for(let j=0;j<9300;j++){
    if(j%512===0)yield;
    mark((r()-.5)*w,(r()-.5)*h,r()*3.9,.2+r()*1.5,
      ['#122c2821','#cab45916','#8dca761a','#11373321'][j%4],r()*TAU);
  }
  function path(x,z,x2,z2,width,color){
    c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;
    c.beginPath();c.moveTo(x,z);c.lineTo(x2,z2);c.stroke();
  }
  const homes=(frontier?estates:CAMPS).slice(0,sizePerSide),sites=frontier?estate:works;
  for(const sign of frontier?[1,-1]:[1]){
    c.save();c.scale(sign,1);
    c.fillStyle='#204c3870';c.fillRect(-w/2,-h/2,w/2-102,h);
    for(const width of [5.6,4.3,3.5]){
      if(sizePerSide>1)path(-103,CAMPS[1].z,-103,sizePerSide===3?CAMPS[2].z:0,width,'#b6926248');
      for(const [i,{z}] of homes.entries()){
        if(frontier&&i){
          path(estate.hall.x,z,-119,z,width,'#c3926259');
          path(-119,z,-119,CAMPS[i].z,width,'#c3926259');
        }
        path(frontier?(i?-119:estate.hall.x):-151,CAMPS[i].z,i?-103:-90,CAMPS[i].z,width,'#c3926259');
        if(!frontier)for(const a of Object.values(sites)){
          path(a.x,z,a.x,z+a.z,width,'#af835d47');
          mark(a.x,z+a.z,4.3,4,'#987a5050');
        }
      }
    }
    for(let k=0;k<(frontier?8700:2100);k++){
      if(k%512===0)yield;
      const x=-101-(frontier?127:57)*(1-r()),z=(frontier?180:98)*(r()-.5);
      mark(x,z,.12+r()*.84,.04+r()*.37,k%3?'#ffdf9e22':'#1f292843',r()*TAU);
    }
    if(frontier)for(const {z} of homes){yield;stampTown(c,z);}
    c.restore();
  }
  for(let j=0;j<9;j++)path(-KEEP_X,0,KEEP_X,0,2*bridgeZ+1.4-j*.88,j<4?'#623f2952':'#b98f6046');
  // Damp wheel ruts, worn shale and moss at the road margins.
  for(let j=0;j<6200;j++){
    if(j%512===0)yield;
    const x=(r()-.5)*184,z=(j%2?1:-1)*(bridgeZ-1.8+r()*4.4+Math.sin(x*.71)*.36);
    mark(x,z,.16+r()*1.1,.1+r()*.54,j%4?'#24433039':'#a7b85946',r()*2);
  }
  for(let j=0;j<5200;j++){
    if(j%512===0)yield;
    const x=(r()-.5)*(KEEP_X*2+6),z=(r()-.5)*(2*bridgeZ-1.6);
    mark(x,z,.12+r()*2,.035+r()*.36,j%3?'#ffe0a617':'#3b241f24',r()*.4-.2);
  }
  for(const side of [-1,1]){
    // Curved cart ruts break up the long straight stretches.
    for(const offset of [-9.8,-8.6,-3.6,-2.4,2.4,3.6,8.6,9.8]){
      for(const line of [.28,.11]){
        c.strokeStyle=line>.2?'#613e2c34':'#deb37548';c.lineWidth=line;
        c.beginPath();
        for(let j=bridgeX;j<KEEP_X;j++)c.lineTo(j*side,offset+Math.sin(.32*j)*.26+Math.sin(.12*j)*.6+line*.6);
        c.stroke();
      }
    }
    const keep=fieldV2?FIELD_RULES.keep:KEEP_X;
    for(const x of fieldV2?[FIELD_RULES.tower,keep]:[OUTER_X,INNER_X,keep]){
      const radius=x===keep?8.1:4.2;
      for(const z of fieldV2||x===keep?[0]:[-TOWER_Z,TOWER_Z]){
        for(let j=0;j<4;j++)mark(side*x,z,radius+1-j*.48,radius+1-j*.48,'#46362a42');
        for(let j=0;j<27;j++){
          const a=TAU*j/27;
          mark(side*x+radius*Math.cos(a),z+radius*Math.sin(a),radius*.11,.29,j%2?'#a39677ad':'#98886a9c',a+Math.PI/2);
        }
      }
    }
    // Staggered, bevelled paving. The transition to dirt follows patches
    // of wear instead of scattering isolated bricks across the lane.
    const edge=Math.floor((bridgeZ-1)/.87);
    for(let i=0;i<KEEP_X;i++)for(let j=-edge;j<=edge;j++){
      if(j===-edge&&i%4===0)yield;
      const x=i+(Math.abs(j)%2)*.55+r()*.08,z=j*.87+r()*.08;
      const patch=Math.cos(x*.56+z*.46)*.8+Math.sin(x*.93-z*.66)*.55;
      const reach=Math.max(bridgeX+5-x,x-INNER_X+2,Math.abs(z)-bridgeZ+2.7);
      if(x<bridgeX-.65||reach+patch+r()*.9<.1)continue;
      c.save();c.translate(x*side,z);c.rotate((r()-.5)*.125);
      c.globalAlpha=Math.min(.94,.42+Math.max(0,reach+patch)*.15);
      c.fillStyle='#312c28';c.beginPath();c.roundRect(-.5,-.42,1,.89,.13);c.fill();
      c.fillStyle=['#a29579','#857c69','#b19e80','#948774'][Math.floor(r()*4)];
      c.beginPath();c.roundRect(-.46,-.4,.93,.76,.12);c.fill();
      c.fillStyle='#edd8a363';c.fillRect(-.34,-.39,.71,.082);
      c.fillStyle='#4b443a6b';c.fillRect(-.35,.27,.73,.09);
      for(let n=0;n<5;n++)mark(r()*.76-.38,r()*.54-.25,r()*.1,.05,'#4037344a');
      c.restore();
    }
    // Weathered compass mosaics laid into the road.
    for(const x of [OUTER_X-14,INNER_X-16]){
      c.save();c.translate(side*x,0);
      c.strokeStyle='#68483594';c.lineWidth=.14;c.beginPath();c.arc(0,0,1.66,0,TAU);c.stroke();
      for(let i=0;i<8;i++){
        c.rotate(TAU/8);
        c.fillStyle=i%2?'#ebcc8c99':side<0?'#263e51a6':'#792b23a6';
        c.beginPath();c.moveTo(-.44,0);c.lineTo(0,i%2?1.25:2.13);c.lineTo(.44,0);c.fill();
      }
      mark(0,0,.33,.33,'#ecc98d');c.restore();
    }
    for(let j=0;j<750;j++)mark(side*(riverX-.9+r()*1.8),(r()-.5)*h,.2+r()*.4,r()*1.43,j%2?'#3e504591':'#a8a28c85');
  }
  for(let j=0;j<27000;j++){
    if(j%512===0)yield;
    mark((r()-.5)*w,(r()-.5)*68,.03+r()*.24,.02+r()*.081,j%4?'#301c1633':'#fdd9a239',r()*.85);
  }
  world.ground.material.color.set('#dedbda');
  map.anisotropy=size===2048?1:4;
  world.ground.scale.set(frontier?2.6:1.7,2,1);
  map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;
  map.repeat.set(240*world.ground.scale.x/w,480/h);map.offset.set((1-map.repeat.x)*.5,(1-map.repeat.y)*.5);
  map.needsUpdate=true;
  world.water.scale.set(riverX*2/world.water.geometry.parameters.width,2,1);
}

function standard(parts,x,z,side){
  const fabric=side<0?'#1d64bd':'#b13229';
  part(parts,'box',oak,x,2.66,z,.19,5.32,.19);
  part(parts,'cone',gold,x,5.58,z,.5,.85,.5);
  part(parts,'box',gold,x,4.97,z,1.88,.13,.14);
  for(const d of [-1,1]){
    part(parts,'box',fabric,x+d*.38,3.65,z+.08,.76,2.52,.09);
    part(parts,'box',gold,x+d*.73,3.65,z+.14,.07,2.52,.06);
    part(parts,'box',gold,x+d*.19,3.47,z+.19,.49,.125,.08,0,0,d*.85);
  }
  part(parts,'box',gold,x,4.05,z+.19,.48,.48,.08,0,0,.785);
}

function tent(p,x,z,color){
  part(p,'box','#433026',x,.81,z,3.33,1.63,2.6);
  for(const sign of [-1,1]){
    part(p,'box',color,x+sign*.96,1.69,z,3.99,.2,3.81,0,0,-sign*1.03);
    part(p,'box',cap,x+sign*.96,1.73,z+1.78,4.01,.23,.2,0,0,-sign*1.03);
    part(p,'box',oak,x+sign*1.84,.55,z+1.68,.19,1.1,.19);
  }
  part(p,'box',oak,x,3.44,z,.23,.25,4.26);
  part(p,'box','#211b1b',x,.93,z+1.4,1.65,1.86,.1);
  part(p,'box','#a16c3f',x+1.8,.46,z+2.4,1.2,.96,1.05,0,.26);
  for(const d of [-1,1]){
    part(p,'box','#504136',x+1.8+d*.41,.46,z+2.4-d*.11,.105,1.01,1.11,0,.26);
  }
}

// The banks frame the lane. Place tall props outside the playable road and
// leave the six tower approaches and all of the formation squares unobstructed.
export function fortifications(p,frontier=false){
  const r=seed(),fires=[];
  function brazier(x,z){
    part(p,'taper','#483c32',x,.78,z,.95,1.6,.95);
    part(p,'taper','#ac7143',x,1.78,z,1.44,.56,1.44,Math.PI);
    part(p,'cone','#ff8718',x,2.39,z,.91,1.57,.91);
    part(p,'cone','#ffe578',x+.12,2.43,z+.18,.52,1.1,.52,0,0,-.32);
    fires.push({x,z});
  }
  for(const sign of [-1,1]){
    const flag=sign<0?'#2564a2':'#9e3024';
    for(const bank of [-1,1]){
      // Tiered ramparts behind the keep wrap around the inner two towers.
      for(let j=0;INNER_X+j*1.45<KEEP_X+9;j++){
        const x=sign*(INNER_X+j*1.45),z=bank*(battlefieldZ+1.6);
        const high=bank<0?2.66:1.6;
        part(p,'box',stone,x,high*.5,z,1.46,high,1.01);
        part(p,'box',cap,x,high,z,1.48,.28,1.3);
        part(p,'box',stone,x,high+.47,z,.81,.76,1.09);
        if(j%4===0)part(p,'box','#514738',x,high*.55,z,1,high*1.2,1.56);
      }
      for(let j=2;j*1.59<battlefieldZ+1.59;j++){
        const x=sign*(KEEP_X+9),z=bank*(j*1.59+.54);
        part(p,'box',stone,x,1.6,z,1.1,3.2,1.61);
        part(p,'box',cap,x,3.18,z,1.36,.32,1.62);
        part(p,'box',stone,x,3.75,z,1.14,.86,.93);
      }
      const gate=sign*(KEEP_X+9);
      part(p,'box',stone,gate,2.1,bank*3.12,1.72,4.2,1.4);
      part(p,'pyramid',flag,gate,5,bank*3.12,2.9,2.05,2.9,0,.785);
      part(p,'box',gold,gate,4.24,bank*3.12,1.93,.23,1.78);
      for(const x of [INNER_X,OUTER_X]){
        standard(p,sign*(x+3.5),(battlefieldZ+1.36)*bank,sign);
        brazier(sign*(x-2.9),(battlefieldZ+1.1)*bank);
      }
      for(let j=0;j<12;j++){
        const x=sign*(OUTER_X+5+j*.75), z=bank*(battlefieldZ+1.31);
        part(p,'box',oak,x,.73,z,.63,1.68,.64,0,.1,.08);
        part(p,'pyramid','#cd9559',x,1.93,z,.86,.73,.86,0,.785);
        part(p,'box','#45261c',x,.96,z+.36,.8,.23,.1);
      }
      for(let j=0;j<105;j++){
        const x=sign*(riverX+.2+r()*1.25),z=bank*(bridgeZ+1.4+r()*44),s=.32+r()**3*1.43;
        part(p,'rock',j%3?'#687374':'#a7a493',x,s*.12,z,s*1.32,s,s*1.83,r(),r());
      }
      for(let j=0;j<9;j++){
        const x=sign*(bridgeX+4+j*9.1+r()*3), z=bank*(battlefieldZ+3+r()*1.6);
        if(Math.abs(x)>INNER_X||Math.abs(Math.abs(x)-OUTER_X)<5)continue;
        for(let k=0;k<4;k++){
          const h=1+r()*1.57;
          part(p,'rock',k%2?'#63705d':'#736861',x+k*.93,.3,z,2,h,1.82,r(),r());
        }
        if(j%3===0||j===1){
          const h=bank>0?2.6:4.1;
          part(p,'taper',oak,x+1,h*.46,z,.45,h,.48);
          for(let k=0;k<3;k++)part(p,'cone',['#703819','#ba6023','#eb973e'][k],x+1,h*(.65+k*.22),z,3.1-k*.67,h*.77,3.1-k*.67);
        }
      }
    }
    for(const z of [-battlefieldZ-1,battlefieldZ+1])brazier(sign*(KEEP_X-6.7),z);
    tent(p,sign*56,battlefieldZ+4,flag);
  }
  if(frontier)return fires;
  for(const [i,camp] of CAMPS.entries()){
    const {x,z}=camp;
    for(const d of [-1,1]){
      brazier(x-12.8,z+d*11.7);
      brazier(x+12.8,z+d*11.7);
      tent(p,-143,z+d*11.7,['#33699c','#2a7568','#74518d'][i]);
      for(let j=0;j<13;j++){
        const px=-155+j*2;
        part(p,'cylinder',oak,px,.73,z+d*13.9,.38,1.5,.38);
        part(p,'cone',gold,px,1.63,z+d*13.9,.47,.48,.47);
      }
      for(const y of [.55,1.15])part(p,'box',oak,-143,y,z+d*13.9,24,.21,.25);
    }
  }
  for(let i=0;i<420;i++){
    const x=-173+r()*74,z=(r()-.5)*118;
    if(x>-156&&Math.abs(z)<50&&Math.abs(Math.abs(z)-17)>1.5)continue;
    const h=x>-156&&Math.abs(z)<53?1.65+r()*.61:2.9+r()*4;
    part(p,'cylinder',oak,x,h*.24,z,.6,h*.48,.6);
    for(let k=0;k<3;k++)part(p,'cone',['#143f37','#235337','#527244'][k],x,h*(.48+.19*k),z,h*(.68-.11*k),h*.62,h*(.68-.11*k));
  }
  return fires;
}
