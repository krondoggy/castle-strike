import * as THREE from '../vendor/three.module.js';
import { bridgeHeight } from '../src/render-motion.js';
import { FIELD, KEEP_X } from './board.js';
import { riverX } from './kingdom.js';
import { bronzeCompass } from './scenery.js';

const {bridgeX:X,bridgeZ:Z}=FIELD;
const tau=Math.PI*2;
function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}

// The masonry, mortar and inlays share one cached texture. The longer road
// costs fewer triangles than building each paving block as a separate box.
function paving(){
  const canvas=document.createElement('canvas'),px=32;
  canvas.width=2*X*px;canvas.height=Math.ceil(2*Z*px);
  const c=canvas.getContext('2d');
  c.scale(px,canvas.height/(2*Z));c.translate(X,Z);
  const rand=random(871);
  const slab=['#95897b','#a4947d','#8b837c','#a79a85','#8f8374','#9e9388'];
  c.fillStyle='#453c39';c.fillRect(-X,-Z,2*X,2*Z);
  for(let row=-15;row<15;row++){
    const z=row*Z/15;
    for(let x=-X-rand()*1.5;x<X;){
      const w=1.27+rand()*.94;
      c.fillStyle=slab[Math.floor(rand()*slab.length)];
      c.beginPath();c.roundRect(x,z,w-.033,Z/15-.05,[.08,.13,.07+rand()*.12,.08]);c.fill();
      c.fillStyle='#f4dcb258';c.fillRect(x+.13,z+.032,w-.28,.052);
      c.fillStyle='#261d2c62';c.fillRect(x+.1,z+Z/15-.145,w-.3,.09);
      for(let i=0;i<10;i++){
        c.fillStyle=i%3?'#35273729':'#f5e3ca42';
        c.fillRect(x+rand()*(w-.29),z+rand()*.86,.02+rand()**3*.21,.056);
      }
      x+=w;
    }
  }
  const shade=c.createLinearGradient(0,-Z,0,Z);
  for(const [t,color] of [[0,'#1e1526d0'],[.13,'#31213744'],[.5,'#5936251a'],[.88,'#251e3141'],[1,'#170f1ecf']])shade.addColorStop(t,color);
  c.fillStyle=shade;c.fillRect(-X,-Z,2*X,2*Z);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    // Distinguish the two capture thresholds without painting a solid stripe.
    const heraldry=side<0?'#1c4d71cf':'#822d29c9';
    c.fillStyle=heraldry;c.fillRect(X-.92,-Z,.84,2*Z);
    for(const offset of [.06,.89,1.13]){
      c.fillStyle='#3d2c2e';c.fillRect(X-offset-.06,-Z,.15,2*Z);
      c.fillStyle='#d3ab69';c.fillRect(X-offset,-Z,.06,2*Z);
    }
    for(let i=-7;i<=7;i++){
      c.save();c.translate(X-.49,2*i);c.rotate(Math.PI/4);
      c.fillStyle='#ddb66d';c.fillRect(-.22,-.22,.44,.44);
      c.fillStyle=heraldry;c.fillRect(-.126,-.126,.252,.252);c.restore();
    }
    for(const bank of [-1,1]){
      c.fillStyle='#463335ad';c.fillRect(0,bank*(Z-.68)-.093,X-1.12,.186);
      c.fillStyle='#cfad73c7';c.fillRect(0,bank*(Z-.68)-.037,X-1.12,.074);
      const glow=c.createRadialGradient(X*.75,bank*Z,0,X*.75,bank*Z,3.6);
      glow.addColorStop(0,'#ff9d4098');glow.addColorStop(1,'#ff7e1a00');
      c.fillStyle=glow;c.fillRect(X*.75-3.6,bank*Z-3.6,7.2,7.2);
    }
    c.restore();
  }
  for(let i=0;i<63;i++){
    let x=(rand()*2-1)*(X-1),z=(rand()*2-1)*Z;
    const a=rand()*tau;
    c.beginPath();c.moveTo(x,z);
    for(let j=0;j<7;j++){
      x+=Math.cos(a)*.24+rand()*.36-.18;z+=Math.sin(a)*.24+rand()*.36-.18;
      c.lineTo(x,z);
      if(j===3){c.lineTo(x+rand()*.54-.27,z+rand()*.68-.34);c.moveTo(x,z);}
    }
    c.lineWidth=.026+rand()*.046;c.strokeStyle='#21162378';c.stroke();
  }
  return canvas;
}

// Narrow streaks of current and shallows by the two banks. This small tile
// repeats along the river under the existing animated glints.
function waterTile(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=384;
  const c=canvas.getContext('2d'),rand=random(182);
  const flow=c.createLinearGradient(0,0,384,0);
  for(const [p,color] of [[0,'#48695d'],[.08,'#428d88'],[.5,'#215c71'],[.92,'#428d88'],[1,'#48695d']])flow.addColorStop(p,color);
  c.fillStyle=flow;c.fillRect(0,0,384,384);
  for(let i=0;i<1300;i++){
    const x=rand()*384,y=rand()*384;
    c.fillStyle=i%3?'#16334229':'#b0fff126';
    c.beginPath();c.ellipse(x,y,.5+rand()*1.5,3+rand()*17,rand()*.21-.1,0,tau);c.fill();
  }
  return canvas;
}

export function stoneBridge(scene,world){
  const water=new THREE.CanvasTexture(waterTile());
  water.colorSpace=THREE.SRGBColorSpace;water.wrapT=THREE.RepeatWrapping;water.repeat.y=18;
  world.water.material.map=water;
  const map=new THREE.CanvasTexture(paving());
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const deck=new THREE.PlaneGeometry(2*X,2*Z,Math.ceil(2*X*5),1);
  const positions=deck.attributes.position;
  for(let i=0;i<positions.count;i++){
    positions.setZ(i,bridgeHeight(positions.getX(i),0,Z,X));
  }
  deck.computeVertexNormals();
  const stone=new THREE.Mesh(deck,new THREE.MeshStandardMaterial({map,roughness:1}));
  stone.rotation.x=-Math.PI/2;stone.receiveShadow=true;scene.add(stone);
}

// A small strip just for the road avoids allocating the full estate atlas
// on devices without WebGL. The outer edges fade into the fallback meadow.
function causeway(){
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=288;
  const c=canvas.getContext('2d'),rand=random(624);
  const flow=c.createLinearGradient(0,0,0,288);
  for(const [p,color] of [[0,'#77513100'],[.1,'#705136'],[.5,'#9b734b'],[.9,'#705136'],[1,'#77513100']])flow.addColorStop(p,color);
  c.fillStyle=flow;c.fillRect(0,0,canvas.width,canvas.height);
  for(let i=0;i<12000;i++){
    c.fillStyle=i%3?'#33201b3d':'#edcd943e';
    c.fillRect(rand()*canvas.width,rand()*266+11,.4+rand()*7,.6+rand()*1.5);
  }
  c.translate(768,144);c.scale(768/KEEP_X,144/(Z+1));
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    for(let j=-15;j<=15;j++){
      for(let x=X-.45+(j%2)*.46;x<X+4+rand()*2;x+=1.02){
        c.fillStyle=rand()<.5?'#6b5442':'#876e51';
        c.fillRect(x,j-.45,.97,.9);c.fillStyle='#b69872';c.fillRect(x+.09,j-.42,.8,.1);
      }
    }
    c.restore();
  }
  return canvas;
}

export function canvasCrossing(){
  const deck=paving(),seal=bronzeCompass(),water=waterTile(),road=causeway();
  return function(c,center,s,control){
    if(!(s>0))return;
    const w=this.viewWidth,h=this.viewHeight;
    const edge=KEEP_X*s,bank=(Z+1)*s*.75;
    if(center.x+edge>0&&center.x-edge<w)c.drawImage(road,center.x-edge,center.y-bank,edge*2,bank*2);
    if(center.x+(X+1)*s<0||center.x-(X+1)*s>w)return;
    c.save();c.translate(center.x,center.y);c.scale(s,s*.75);
    const stride=2*riverX;
    for(let z=Math.floor(-center.y/(s*.75*stride))*stride;z<(h-center.y)/(s*.75);z+=stride){
      c.drawImage(water,-riverX,z,stride,stride+.1);
    }
    c.drawImage(deck,-X,-Z,X*2,Z*2);
    c.drawImage(seal,-3.45,-3.45,6.9,6.9);
    // The floating shrine at the northern edge reflects current ownership.
    c.save();c.translate(0,-Z-3.6);
    c.fillStyle='#776a57';c.beginPath();c.arc(0,0,2.2,0,tau);c.fill();
    c.fillStyle='#bea880';c.beginPath();c.arc(0,-.22,1.64,0,tau);c.fill();
    c.fillStyle=Math.abs(control)<.7?'#72dabe':control>0?'#59bbff':'#ff7256';
    c.beginPath();c.moveTo(0,-3.25);c.lineTo(.72,-2);c.lineTo(0,-.39);c.lineTo(-.72,-2);c.fill();c.restore();
    if(control){
      c.beginPath();c.arc(0,0,2.77,-Math.PI/2,-Math.PI/2+tau*Math.min(1,Math.abs(control)/.7));
      c.strokeStyle=this.contested?'#e1bc75':control>0?'#60d4ff':'#ff7c62';c.lineWidth=.18;c.stroke();
    }
    for(const sign of [-1,1]){
      const z=sign*(Z+.37);
      c.fillStyle='#35303b';c.fillRect(-X,z-1,2*X,1.53);
      c.fillStyle='#b59b72';c.fillRect(-X,z-.91,2*X,.64);
      for(let i=-4;i<=4;i++){
        const x=X*i/4;
        c.fillStyle='#41343a';c.fillRect(x-.57,z-1.73,1.14,2.3);
        c.fillStyle=i<0?'#23639b':i>0?'#982d25':'#b6803d';c.fillRect(x-.42,z-1.13,.84,1.55);
        c.fillStyle='#c7ad87';c.fillRect(x-.55,z-1.72,1.1,.78);
        c.fillStyle='#edbe6f';c.fillRect(x-.19,z-.48,.38,.44);
        if(Math.abs(i)!==3)continue;
        c.fillStyle='#ff9d29';c.beginPath();c.ellipse(x,z-2.02,.35,.82,0,0,tau);c.fill();
      }
    }
    c.restore();
  };
}
