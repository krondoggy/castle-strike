import { FIELD } from './board.js';
import * as THREE from '../vendor/three.module.js';

const TAU=2*Math.PI;
const brass='#d5aa5b';

// A fine, repeating grain above the low-resolution terrain texture. Everything
// else, including the bridge and boot shadows, sits above this single plane.
function gravel(scene){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  let n=5938;
  const rand=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
  for(let i=0;i<22000;i++){
    const x=rand()*512,y=rand()*512,r=rand()**5;
    if(r>.65){c.fillStyle='#ffe0af38';c.fillRect(x,y-1,2+r*3,r*2);}
    c.fillStyle=i%3?'#1a120f43':'#ffc99850';
    c.fillRect(x,y,1+r*4,.94+r*2.3);
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(10,FIELD.bridgeZ/9.3);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(184,FIELD.bridgeZ*2-.2),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  mesh.rotation.x=-Math.PI/2;mesh.position.y=-.096;mesh.renderOrder=-5;scene.add(mesh);
  return mesh;
}

// A bronze compass inlaid in the crossing. Only acquired territory fills
// the full ring, using the same threshold as the gold bonus.
export function crossing(scene,world){
  world.gravel=gravel(scene);
  world.ring.visible=false;
  const art=document.createElement('canvas');art.width=art.height=512;
  const c=art.getContext('2d');c.translate(256,256);
  const circle=(radius,color,width)=>{
    c.beginPath();c.arc(0,0,radius,0,TAU);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  };
  c.fillStyle='#1f2e3b99';c.beginPath();c.arc(0,0,218,0,TAU);c.fill();
  for(const r of [142,198,216]){
    circle(r,'#211913da',9);circle(r,brass,4);
  }
  for(let n=0;n<32;n++){
    c.rotate(TAU/32);
    c.fillStyle=n%4?'#f6d79eac':'#fff1b7';c.fillRect(-2,201,4,11);
    if(n%4!==0)continue;
    const reach=n%8?135:188;
    for(const d of [-1,1]){
      c.fillStyle=d>0?'#957040':'#f6d487';
      c.beginPath();c.moveTo(0,-reach);c.lineTo(32*d,-76);c.lineTo(0,-59);c.fill();
    }
  }
  circle(73,'#2f241b',14);circle(73,brass,6);
  c.beginPath();c.moveTo(-48,-26);c.lineTo(-24,-10);c.lineTo(0,-42);
  c.lineTo(24,-10);c.lineTo(48,-26);c.lineTo(34,19);c.lineTo(-34,19);c.closePath();
  c.fillStyle='#f2ce88';c.fill();c.fillRect(-34,25,68,8);
  const tex=new THREE.CanvasTexture(art);tex.colorSpace=THREE.SRGBColorSpace;
  const seal=new THREE.Mesh(new THREE.PlaneGeometry(6.9,6.9),
    new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.76,depthWrite:false,toneMapped:false}));
  seal.position.y=.302;seal.rotation.x=-Math.PI/2;seal.renderOrder=-2;scene.add(seal);
  const arc=new THREE.Mesh(new THREE.RingGeometry(2.7,2.88,100,1,Math.PI/2),
    new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}));
  arc.rotation.x=-Math.PI/2;arc.position.y=.316;arc.renderOrder=-1;scene.add(arc);
  return (control,t,contested)=>{
    const owned=Math.abs(control)>.7;
    arc.geometry.setDrawRange(0,6*(owned?100:Math.floor(Math.abs(control)*140)));
    arc.material.color.set(contested?'#e1bc75':control>0?'#60d4ff':'#ff7c62');
    arc.material.opacity=owned&&!contested?.86+.12*Math.cos(t*3):.82;
  };
}

// The exposed keep calls for aid. Twin beacon fires rise from its actual
// gate sconces when its last tower falls. Smaller window lights below work
// from the same castle offsets in WebGL and the illustrated fallback.
function beacons(field,b,t,k,lean){
  const c=field.ink;
  const gust=field.weather.gust;
  c.save();c.globalCompositeOperation='lighter';
  for(const d of [-1,1]){
    const x=b.x+d*1.82,z=b.z+5.11;
    field.glow(x,z,.25,'#ff530d',k*5.6,.24);
    field.glow(x,z,3.24,'#ff4a0a',k*3.45,.41);
    for(let i=0;i<4;i++){
      const a=(t*1.3+i/4)%1;
      field.glow(x+.5*gust*a*a+.15*Math.sin(a*6+d),z,3.2+a*2.84,
        i%2?'#ff6412':'#ffad17',k*(.75-.58*a),.87-.56*a);
    }
    if(lean||field.reducedMotion)continue;
    for(let i=0;i<18;i++){
      const a=(t*(.31+.07*(i%3))+i/18)%1;
      const p=field.project(x+Math.sin(i*18.7+a*7)*(.26+a*.82)+1.85*a*a*gust,z,3.6+a*(4.3+i%5));
      c.fillStyle=i%2?'#ff651d':'#ffdf80';c.globalAlpha=.94*(1-a);
      c.fillRect(p.x,p.y,k*.09,k*(.09+a*.14));
    }
  }
  c.restore();
}
function windows(field,b,k,lean){
  const light=field.weather.lamps;
  const castle=b.kind==='castle';
  if(light<.02||!castle&&b.hp<=b.maxHp*.25)return;
  const c=field.ink;
  c.save();c.globalCompositeOperation='lighter';
  if(castle){
    for(const d of [-1,1]){
      if(!(field.siege&(b.team==='player'?1:2)))field.glow(b.x+d*1.82,b.z+5.11,3.1,'#ff8517',k*2.1,light*.64);
      field.glow(b.x+d*.76,b.z+2.37,5.93,'#ffab34',k*1.45,light*.44);
      if(!lean)field.glow(b.x+d*1.53,b.z+2.29,8.04,'#ff9923',k*.8,light*.47);
    }
    field.glow(b.x,b.z+.73,9.88,'#ff9a34',k*2.1,light*.42);
  }else{
    field.glow(b.x,b.z+.96,3.3,'#ffa634',k*1.23,light*.47);
    if(!lean)for(const d of [-1,1])field.glow(b.x+d*.7,b.z+.7,3.3,'#ffa634',k*.8,light*.47);
  }
  c.restore();
}

export function drawSiege(field,structures,t,scale){
  if(scale<3)return;
  const c=field.ink,lean=field.quality==='low'||scale<7;
  c.save();
  for(const b of structures){
    const hp=b.hp/b.maxHp;
    if(Math.abs(b.x-field.center.x)>field.width*.53+8)continue;
    const tower=b.kind==='tower',dir=b.team==='player'?1:-1;
    if(field.weather&&hp>0){
      windows(field,b,scale,lean);
      if(!tower&&(field.siege&(dir===1?1:2)))beacons(field,b,t,scale,lean);
    }
    if(hp>.6)continue;
    if(hp<=0){
      field.glow(b.x,b.z,tower?.54:1.19,'#e84d0d',scale*(tower?.7:1.31),.32+.07*Math.sin(t*3));
      continue;
    }
    const critical=hp<=.25,steps=lean?3:7;
    const count=critical&&!tower?3:1;
    for(let j=0;j<count;j++){
      // Match the roof, exposed rear turret and breached gate in the model.
      const x=b.x+(tower||j===2?0:dir*3.34);
      const z=b.z+(tower?0:j===0?3.37:j===1?-3.31:4.86);
      const y=tower?(critical?2.3:4.3):j===0?(critical?2.45:5):j===1?6.38:1.2;
      for(let k=0;k<steps;k++){
        const a=(t*.48+k/steps+j*.14)%1;
        const p=field.project(x+a*1.2+a*a*2.1*(field.weather?.gust??.25)+Math.sin(k)*.36,z,y+1+a*4.6);
        const r=scale*(.6+a*1.49);
        c.globalAlpha=.59*(1-a);
        c.drawImage(smokeSprite(),p.x-r,p.y-r,2*r,2*r);
      }
      c.globalCompositeOperation='lighter';
      field.glow(x,z,y,'#f85d15',scale*1.5,.63);
      for(let k=0;k<steps;k++){
        const a=(t*1.28+k/steps)%1;
        field.glow(x+Math.cos(k)*.34+a*.17,z,y+a*1.9,'#ff871f',scale*(.45-a*.38),.82-a*.55);
      }
      c.globalCompositeOperation='source-over';
    }
  }
  c.restore();
}

let smoke;
function smokeSprite(){
  if(smoke)return smoke;
  smoke=document.createElement('canvas');
  smoke.width=smoke.height=64;
  const c=smoke.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#2b2222');g.addColorStop(.42,'#47393bbe');g.addColorStop(1,'#574a4600');
  c.fillStyle=g;c.fillRect(0,0,64,64);
  return smoke;
}
