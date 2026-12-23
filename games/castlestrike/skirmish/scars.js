import * as THREE from '../vendor/three.module.js';
import { FIELD } from './board.js';
import { bridgeHeight } from '../src/render-motion.js';
import { animateUnit, createUnitModel } from '../src/unit-models.js';
import { miniature } from '../src/figure-view.js';
import { drawWearTile, WEAR_LIMIT, WALL_WEAR_LIMIT } from './road-wear.js';

const MAX = 144, TILE = 192, STAMP = TILE/4, TAU = 2*Math.PI;
const capacity=MAX+WEAR_LIMIT+WALL_WEAR_LIMIT;
const tile = {blood:0,ichor:1,scorch:2,bone:3,spray:4,spatter:5,crater:6,wreck:7,
  westArms:8,eastArms:9,ruts:10,rubble:11,
  frost:12,roots:13,cracks:14,tracks:15,rune:16,holy:17,puddle:18,web:19};
// Laid by abilities. The pale ones take the caster's color.
const abilityMarks=new Set(['frost','roots','cracks','tracks','rune','holy','puddle','web']);
const rows=Math.ceil(Object.keys(tile).length/4),slots=16*9;

// One small texture for the entire match. Draw the ragged edges and isolated
// drops here so that each stain on the ground only needs one textured patch.
function paintAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = TILE*4;canvas.height=rows*TILE+9*STAMP;
  const c = canvas.getContext('2d');
  let seed = 893;
  const r = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
  function oval(x,y,w,h,a,color){
    c.fillStyle=color;
    c.beginPath();c.ellipse(x,y,w,h,a,0,TAU);c.fill();
  }
  for (const [key,index] of Object.entries(tile)) {
    c.save();
    c.translate(TILE*(index%4+.5),TILE*(Math.floor(index/4)+.5));
    if(abilityMarks.has(key)){
      paintAbilityMark(c,key,r,oval);
    }else if(index>=8){
      drawWearTile(c,key,r);
    } else if (key==='blood'||key==='ichor') {
      const [edge,body,fresh,glint] = key==='blood'
        ? ['#460811','#840b17','#b20c18','#ee5542'] : ['#190d27','#402038','#742544','#c95c69'];
      for (let n=0;n<92;n++) {
        const a=r()*TAU, d=19+r()*63, w=1+r()**3*4.4;
        oval(Math.cos(a)*d,Math.sin(a)*d,w*(1+r()),w*.75,a,n%3?body:edge);
      }
      for (let n=0;n<21;n++) {
        const a=r()*TAU, d=28+r()*41;
        oval(Math.cos(a)*d*.56,Math.sin(a)*d*.56,d*.52,1+r()*4,a,body);
      }
      for (const [size,color] of [[1,edge],[.9,body],[.61,fresh]]) {
        c.fillStyle=color;c.beginPath();
        for (let j=0;j<84;j++) {
          const a=j*TAU/84, k=(32+Math.sin(a*5)*4+Math.sin(a*9)*3+r()*6)*size;
          c.lineTo(Math.cos(a)*k,Math.sin(a)*k);
        }
        c.fill();
      }
      for (let n=0;n<10;n++) oval(r()*40-20,r()*20-17,1+r()*4,.3+r()*.8,-.3,glint);
    } else if(key==='spray'||key==='spatter'){
      // The left edge sits at the wound. Droplets disperse as they travel
      // downrange and taper toward the end of the directional trail.
      const body=key==='spray'?'#930d19':'#68203a',edge=key==='spray'?'#470911':'#210e28';
      for(let i=0;i<86;i++){
        const d=r(),x=-73+150*d,y=(r()-.5)*(20+145*d),a=Math.atan2(y,x+91);
        const w=(1+2*r())*(1.3-d*.7);
        oval(x,y,w*(1+4*r()),w,a,i%3?body:edge);
      }
    } else if(key==='crater'){
      // Perspective comes from the lit near lip, dark far wall and a
      // ragged ring of ejecta. The centre stays below the soldiers.
      const pit=c.createRadialGradient(0,0,6,0,0,85);
      for(const [stop,color] of [[0,'#150d0c'],[.55,'#28130ceb'],[.79,'#351f16cd'],[1,'#311f1300']])pit.addColorStop(stop,color);
      c.fillStyle=pit;c.fillRect(-87,-87,174,174);
      for(let i=0;i<73;i++){
        const a=i*TAU/73,d=52+r()*16,x=Math.cos(a)*d,y=Math.sin(a)*d;
        const w=1+7*r(),h=w*(.3+.7*r());
        oval(x,y+2,w*1.36,h*1.43,a,'#170b08bf');
        oval(x,y,w,h,a,y>0?'#94775e':'#47332b');
        if(i%4===1)oval(x*.61,y*.61,3,1.5,a,'#e8702e');
        oval(x*1.27,y*1.27,3+r()*5,1.5,a,'#33180dbd');
      }
    } else if(key==='wreck'){
      for(let j=0;j<14;j++){
        c.save();c.translate(r()*86-43,r()*86-43);c.rotate(r()*TAU);
        c.fillStyle='#31190de6';c.fillRect(-27,-4,54,10);
        c.fillStyle='#956138';c.fillRect(-27,-4,54,4);c.restore();
      }
      c.lineWidth=7;c.strokeStyle='#2c201b';c.beginPath();c.arc(24,-24,30,.55,5.6);c.stroke();
      for(let j=0;j<6;j++)oval(24+14*Math.cos(j),-24+14*Math.sin(j),17,2,j,'#5d391c');
    } else {
      if (key==='scorch') {
        const soot=c.createRadialGradient(0,0,3,0,0,89);
        soot.addColorStop(0,'#160f0beb');soot.addColorStop(.55,'#301b13ad');soot.addColorStop(1,'#301b1300');
        c.fillStyle=soot;c.fillRect(-90,-90,180,180);
      }
      for(let j=0;j<(key==='scorch'?85:18);j++){
        const a=r()*TAU, d=r()*78, x=Math.cos(a)*d, y=Math.sin(a)*d;
        const w=1+r()*8;
        oval(x,y+2,w,2,a,'#160c0cab');
        oval(x,y,w,1+r()*2,a,key==='bone'?'#e2cca2':j%3?'#331f1699':'#140c08a1');
      }
    }
    c.restore();
  }
  return canvas;
}

function paintAbilityMark(c,key,r,oval){
  c.lineCap=c.lineJoin='round';
  const vein=(a,length,width,color,wander=.5,forks=2)=>{
    let x=0,y=0;c.strokeStyle=color;
    for(let d=0;d<length;d+=9){
      a+=(r()-.5)*wander;
      const nx=x+Math.cos(a)*9,ny=y+Math.sin(a)*9;
      c.lineWidth=Math.max(1,width*(1-d/length));
      c.beginPath();c.moveTo(x,y);c.lineTo(nx,ny);c.stroke();
      if(forks&&d>length*.3&&r()<.2){c.save();c.translate(nx,ny);vein(a+(r()<.5?-.8:.8),length*.36,width*.5,color,wander,0);c.restore();}
      x=nx;y=ny;
    }
  };
  const wash=(stops)=>{const g=c.createRadialGradient(0,0,4,0,0,88);for(const [k,v] of stops)g.addColorStop(k,v);c.fillStyle=g;c.fillRect(-90,-90,180,180);};
  if(key==='frost'){
    wash([[0,'#e9faffd0'],[.6,'#a9def19c'],[1,'#a9def100']]);
    for(let i=0;i<11;i++)vein(i*TAU/11+r()*.3,80,5,'#ffffffe0',.35);
  }else if(key==='web'){
    for(let i=0;i<10;i++){const a=i*TAU/10;c.lineWidth=2.4;c.strokeStyle='#f6f0ffd8';c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*84,Math.sin(a)*84);c.stroke();}
    for(const d of [18,36,55,74]){c.beginPath();for(let i=0;i<=10;i++){const a=i*TAU/10;c.quadraticCurveTo(Math.cos(a-TAU/20)*d*.8,Math.sin(a-TAU/20)*d*.8,Math.cos(a)*d,Math.sin(a)*d);}c.stroke();}
  }else if(key==='roots'){
    wash([[0,'#24170dbb'],[.7,'#24170d55'],[1,'#24170d00']]);
    for(let i=0;i<9;i++){const a=i*TAU/9+r()*.4;vein(a,82,11,'#2c1b0e',.9,1);}
    for(let i=0;i<9;i++){const a=i*TAU/9+r()*.4;vein(a,78,6,'#7d5a31',.9,1);}
    for(let i=0;i<16;i++){const a=r()*TAU,d=20+r()*60;oval(Math.cos(a)*d,Math.sin(a)*d,7,3,a,i%2?'#6fa23a':'#91c14f');}
  }else if(key==='cracks'){
    for(let i=0;i<8;i++)vein(i*TAU/8+r()*.5,82,10,'#140c09e8',.8);
    oval(0,0,14,11,0,'#140c09e8');
  }else if(key==='tracks'){
    for(let i=0;i<26;i++){const a=r()*TAU,d=r()*70;oval(Math.cos(a)*d,Math.sin(a)*d,12+r()*12,3+r()*3,(r()-.5)*.7,i%3?'#3f2c1c8c':'#a98d6a70');}
  }else if(key==='puddle'){
    c.beginPath();for(let i=0;i<60;i++){const a=i*TAU/60,d=62+Math.sin(a*3)*9+Math.sin(a*7)*6;c.lineTo(Math.cos(a)*d,Math.sin(a)*d);}
    c.fillStyle='#8a8a8ad0';c.fill();
    for(let i=0;i<16;i++){const a=r()*TAU,d=r()*50,w=2+r()*7;oval(Math.cos(a)*d,Math.sin(a)*d,w,w,0,'#ffffffb0');}
    for(let i=0;i<12;i++){const a=r()*TAU,d=68+r()*16;oval(Math.cos(a)*d,Math.sin(a)*d,3,3,0,'#a8a8a8d0');}
  }else{
    wash([[0,'#ffffff18'],[.8,'#ffffff40'],[1,'#ffffff00']]);
    c.strokeStyle='#ffffffe0';
    for(const [d,w] of [[82,4],[70,2]]){c.lineWidth=w;c.beginPath();c.arc(0,0,d,0,TAU);c.stroke();}
    c.lineWidth=3;
    if(key==='holy')for(let i=0;i<8;i++){const a=i*TAU/8,b=i%2?30:66;c.beginPath();c.moveTo(Math.cos(a-.22)*20,Math.sin(a-.22)*20);c.lineTo(Math.cos(a)*b,Math.sin(a)*b);c.lineTo(Math.cos(a+.22)*20,Math.sin(a+.22)*20);c.stroke();}
    else{
      for(const o of [0,TAU/6]){c.beginPath();for(let i=0;i<4;i++)c.lineTo(Math.cos(i*TAU/3+o)*68,Math.sin(i*TAU/3+o)*68);c.stroke();}
      for(let i=0;i<12;i++){c.save();c.rotate(i*TAU/12);c.beginPath();c.moveTo(73,-3);c.lineTo(79,0);c.lineTo(73,3);c.stroke();c.restore();}
    }
  }
}

// Batch all the transparent patches in one depth-tested draw, under models,
// rings and the bridge parapets. The extra row of vertices follows the crown.
export class Scars {
  constructor(scene) {
    this.list=[];
    this.atlas=paintAtlas();
    this.fallen=new Map();
    if (!scene) return;
    const map=this.map=new THREE.CanvasTexture(this.atlas);
    map.colorSpace=THREE.SRGBColorSpace;map.flipY=false;
    const g=this.geometry=new THREE.BufferGeometry(), indices=[];
    for (const [name,stride] of [['position',3],['color',4],['uv',2]]) {
      g.setAttribute(name,new THREE.BufferAttribute(new Float32Array(capacity*9*stride),stride).setUsage(THREE.DynamicDrawUsage));
    }
    for (let n=0;n<capacity;n++) for(const j of [0,1,3,4]) {
      const v=9*n+j;
      indices.push(v,v+3,v+1,v+1,v+3,v+4);
    }
    g.setIndex(indices);g.setDrawRange(0,0);
    const mesh=this.mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map,vertexColors:true,
      transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1}));
    mesh.frustumCulled=false;mesh.renderOrder=-2;
    scene.add(mesh);
  }
  // Cache each fallen model and team once on the bottom of the same
  // atlas. No additional soldiers, joints or draw calls survive a death.
  stamp(key,model,team){
    const i=this.fallen.size;
    if(i>=slots)return;
    if(!this.sprite){
      this.sprite=document.createElement('canvas');
      this.sprite.width=this.sprite.height=STAMP;
      this.paint=miniature(this.sprite);
    }
    const figure=createUnitModel(model,team,'distant');
    animateUnit(figure,{action:'dead',unitId:model,team},0);
    figure.scale.setScalar(figure.userData.baseScale);
    figure.rotation.set(-.62,0,-1.53);
    const box=new THREE.Box3().setFromObject(figure);
    const size=Math.max(box.max.x-box.min.x,box.max.z-box.min.z)*1.12;
    const scale=STAMP/size;
    this.paint(figure,Math.PI/2,scale,(STAMP-scale*(box.max.z+box.min.z))/2,
      (STAMP-scale*(box.max.x+box.min.x))/2);
    const x=i%16*STAMP,y=rows*TILE+Math.floor(i/16)*STAMP;
    this.atlas.getContext('2d').drawImage(this.sprite,x,y);
    this.fallen.set(key,{x,y,size:Math.min(5,size*.79)});
    if(this.map)this.map.needsUpdate=true;
  }
  add(type,x,z,size,angle,time,life,unit,tint) {
    // A volley of light wounds should not erase the fallen or the rubble.
    if(this.list.length>=MAX){
      const firstTrail=this.list.findIndex(m=>m.life<=8);
      if(firstTrail>=0)this.list.splice(firstTrail,1);
      else if(life<=8)return;
      else {
        // Leave room for the ruins from all fortifications. Craters,
        // bodies and troop wrecks otherwise rotate in arrival order.
        const older=this.list.findIndex(m=>m.life<120);
        if(older>=0)this.list.splice(older,1);
        else this.list.shift();
      }
    }
    const m={type,x,z,size,angle,time,life,stretch:type==='crater'?.91:.56+Math.random()*.32};
    if(tint)m.tint=new THREE.Color(tint);
    if(abilityMarks.has(type))m.stretch=1;
    if(unit)Object.assign(m,{key:unit.team+unit.unitId,team:unit.team,model:unit.unitId,stretch:1});
    this.list.push(m);
  }
  update(now,field) {
    this.list=this.list.filter(m=>now<m.time+m.life);
    const g=this.geometry;
    const width=field.width*.5+5,depth=field.width*field.viewHeight/field.viewWidth*.8+6;
    let count=0,painted=false;
    const road=field.roadWear,n=road?.length||0;
    for (let i=-n;i<this.list.length;i++) {
      const permanent=i<0,m=permanent?road[n+i]:this.list[i];
      const age=permanent?0:now-m.time;
      if(age<0||Math.abs(m.x-field.center.x)>width||Math.abs(m.z-field.center.z)>depth)continue;
      let x0,y0,w=TILE;
      let size=m.size;
      if(m.key){
        // At most one new rasterization and texture upload per frame.
        if(!painted&&!this.fallen.has(m.key)){
          this.stamp(m.key,m.model,m.team);
          painted=true;
        }
        const stamp=this.fallen.get(m.key);
        if(!stamp)continue;
        x0=stamp.x;y0=stamp.y;w=STAMP;size=stamp.size;
      }else{
        x0=tile[m.type]%4*TILE;y0=Math.floor(tile[m.type]/4)*TILE;
        if(!permanent&&!field.reducedMotion)size*=1-.46*Math.exp(-age*7);
      }
      const fade=permanent?m.alpha:Math.min(1,(m.life-age)/Math.min(5,m.life*.48));
      const wet=(m.key?.45:Math.max(.62,1-age*.054))*(1-(field.weather?.night||0)*.38);
      if (field.fallback) {
        const p=field.project(m.x,m.z), scale=field.viewWidth/field.width, ctx=field.ctx;
        ctx.save();ctx.translate(p.x,p.y);ctx.scale(scale,scale*.75);ctx.rotate(m.angle);
        ctx.globalAlpha=fade*.66;
        ctx.drawImage(this.atlas,x0,y0,w,w,-size/2,-size*m.stretch/2,size,size*m.stretch);
        ctx.restore();continue;
      }
      const cs=Math.cos(m.angle),sn=Math.sin(m.angle);
      const {position,uv,color}=g.attributes;
      for (let j=0;j<9;j++) {
        const v=count*9+j, a=j%3-1, b=Math.floor(j/3)-1;
        const x=m.x+size*.5*(cs*a-sn*b*m.stretch), z=m.z+size*.5*(sn*a+cs*b*m.stretch);
        position.setXYZ(v,x,bridgeHeight(x,z,FIELD.bridgeZ,FIELD.bridgeX)+.017,z);
        uv.setXY(v,(x0+w*.5+a*(w*.5-1))/this.atlas.width,(y0+w*.5+b*(w*.5-1))/this.atlas.height);
        const ink=m.tint;
        color.setXYZW(v,wet*(ink?.r??1),wet*(ink?.g??1),wet*(ink?.b??1),fade*.93);
      }
      count++;
    }
    if (!g)return;
    this.mesh.visible=count>0;
    g.setDrawRange(0,count*24);
    if(count)for(const attr of Object.values(g.attributes)){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*9*attr.itemSize);attr.needsUpdate=true;
    }
  }
  destroy(){
    this.mesh?.removeFromParent();
    this.map?.dispose();this.geometry?.dispose();this.mesh?.material.dispose();
  }
}
