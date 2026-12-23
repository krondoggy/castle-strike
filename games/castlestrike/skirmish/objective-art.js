import * as THREE from '../vendor/three.module.js';
import { part, bakedMesh, armyMaterial, createUnitModel, animateUnit } from '../src/unit-models.js';
import { miniature } from '../src/figure-view.js';
import { UNIT_MAP } from '../src/data.js';

const gold='#f5b840',ivory='#ffefae',bronze='#ae621d',wood='#73391d',iron='#303044',steel='#bac5cf';
const tau=Math.PI*2, ally='#60daff',foe='#ff6653',locked='#ffbd45';
const gems={shrine:'#6bfff2',camp:'#ff9435',mine:'#ffdf61',outpost:'#ffb148',titan:'#c589ff'};
const lights={shrine:[0,2.3,1.87],camp:[1.86,.66,1.52],mine:[1.02,1.16,1.43],
  outpost:[0,2.24,1.09],titan:[0,3.3,1.67]};
const leader=o=>o.contested?locked:o.progress>0?ally:o.progress<0?foe:gems[o.kind];
const beam=(p,c,...a)=>part(p,'box',c,...a);
const gem=(p,c,...a)=>part(p,'rock',c,...a);

// These decorations follow the articulated golem's head, hands and chest.
// Only the prize wears them. The normal Stormkin rig and its caches stay intact.
let ornaments;
function crown(){
  const head=[],body=[],cuff=[];
  part(head,'drum',bronze,0,.6,.04,1.44,.31,1.15);
  part(head,'drum',gold,0,.74,.04,1.5,.18,1.23);
  part(head,'drum',iron,0,.86,.04,1.09,.18,.92);
  for(let i=0;i<7;i++){
    const a=i*tau/7,x=Math.sin(a),z=Math.cos(a);
    part(head,'pyramid',i%2?gold:ivory,.67*x,1.06,.04+.53*z,.42,i? .76:1.18,.38,z*.28,a,-x*.28);
  }
  gem(head,'#d274ff',0,.69,.68,.37,.55,.25);
  for(const d of [-1,1]){
    part(body,'armor',bronze,d*1.12,1.26,-.01,1.1,.47,1.38,0,0,-d*.36);
    part(body,'armor',gold,d*1.17,1.45,-.01,1.19,.18,1.43,0,0,-d*.36);
    part(body,'rock','#422070',d*1.14,1.68,-.07,1.08,.74,1.27,0,0,-d*.36);
    for(let i=0;i<3;i++)part(body,'spire',i===1?'#dd97ff':'#9349e0',d*(1.23+i*.19),1.94-i*.1,-.5+i*.39,
      .46,1.17-i*.18,.53,-.2,0,-d*.54);
    beam(body,gold,d*.4,.51,.68,.86,.17,.21,0,0,d*.39);
  }
  part(body,'shield',gold,0,.46,.72,.88,.75,.22);
  gem(body,'#742ccb',0,.49,.84,.73,.91,.45);
  gem(body,'#f4cfff',0,.53,.99,.36,.52,.32);
  part(cuff,'armor',gold,0,.05,.09,1.05,.38,1.05);
  part(cuff,'armor',iron,0,.05,.09,1.11,.2,1.1);
  gem(cuff,'#d68eff',0,.03,.63,.33,.33,.28);
  return [head,body,cuff].map(parts=>bakedMesh(parts).geometry);
}
function dressTitan(root){
  const d=root.userData;
  // Detail changes replace the source rig's height, but preserve its joints.
  // The far shoulder's horns project above the crown in the angled view.
  d.height=8.55;
  if(d.crowned)return;
  d.crowned=true;
  d.baseScale*=1.39;
  const [head,body,cuff]=ornaments??=crown();
  for(const [limb,geometry] of [['head',head],['body',body],['handL',cuff],['handR',cuff]]){
    const mesh=new THREE.Mesh(geometry,armyMaterial);
    d.limbs[limb].add(mesh);
  }
}
export const titanAppearance={...UNIT_MAP.golem,appearance:'ancient-titan',legendary:true,prepareFigure:dressTitan};

function shrine(p){
  for(const [r,y,h,c] of [[3.55,.12,.24,iron],[3.24,.32,.17,gold],[2.96,.48,.2,'#787d93'],
    [2.41,.7,.32,iron],[2.5,.91,.15,gold],[1.93,1,.13,'#00aebd']])part(p,'drum',c,0,y,0,r,h,r);
  for(const d of [-1,1]){
    part(p,'fang',gold,d*1.16,1.47,.08,.86,2.15,.5,0,0,d*.32);
    part(p,'spire',ivory,d*1.36,2.65,.08,.45,1.09,.49,0,0,-d*.17);
    gem(p,gems.shrine,d*1.13,1.55,.36,.34,.61,.29);
  }
  part(p,'torus',gold,0,1.9,-.43,2.36,2.36,1.26);
}
function camp(p){
  part(p,'pyramid','#b63624',0,1.34,-.17,4.89,2.76,4.41,0,Math.PI/4);
  for(const d of [-1,1]){
    beam(p,wood,d*.94,1.16,.83,.13,3.62,.16,-.47,0,d*.53);
    beam(p,'#e75724',d*.95,1.14,.9,.27,3.22,.24,-.47,0,d*.53);
    beam(p,ivory,d*.69,1.17,.91,.13,2.64,.14,-.5,0,d*.46);
    part(p,'shield',bronze,d*1.31,.74,1.24,.92,1.24,.27,0,d*.35);
    part(p,'shield',iron,d*1.31,.76,1.41,.73,.96,.2,0,d*.35);
    gem(p,gold,d*1.31,.79,1.55,.4,.42,.36);
    beam(p,steel,d*.15,2.57,.04,.19,1.7,.2,0,0,-d*.74);
    beam(p,gold,-d*.31,2.09,.08,.61,.16,.2,0,0,-d*.74);
  }
  part(p,'pyramid','#26131c',0,1.03,1.06,2.53,2.16,1.84,-.46,Math.PI/4);
  for(const d of [-1,1])beam(p,wood,0,.19,1.97,1.04,.24,.21,0,d*.67);
  part(p,'cone','#fc6010',0,.58,1.93,.9,1.27,.82);
  part(p,'leaf',ivory,0,.57,2.24,.84,.72,.2);
}
function outpost(p){
  for(let i=0;i<2;i++){
    const material=i?steel:'#65748e';
    part(p,'drum',material,0,.25+i*.5,0,3.3-i*.39,.47,3.3-i*.39);
  }
  part(p,'drum',iron,0,1.08,0,3.29,.36,3.29);
  part(p,'drum',bronze,0,1.31,0,3.48,.14,3.48);
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    beam(p,steel,1.36*Math.sin(a),1.57,1.36*Math.cos(a),.68,.56,.51,0,a);
  }
  part(p,'drum',iron,0,1.94,0,1.51,.47,1.51);
  beam(p,wood,0,2.34,0,.58,.53,3.22,.21);
  for(const d of [-1,1]){
    beam(p,gold,d*.27,2.61,.06,.13,.19,3.34,.21);
    beam(p,bronze,d*1.03,2.3,.63,2.41,.41,.33,0,d*.57);
    beam(p,iron,d*1.03,2.51,.63,2.41,.17,.37,0,d*.57);
    beam(p,ivory,d*.98,2.48,-.61,2.36,.058,.063,0,-d*.57);
    beam(p,gold,d*1.94,2.43,.07,.34,.69,.43,0,d*.57);
  }
  beam(p,steel,0,2.69,.14,.2,.2,3.38,.21);
  part(p,'pyramid',ivory,0,2.31,2.06,.65,1.09,.65,Math.PI/2+.21,0,.785);
}
function mine(p){
  for(let i=0;i<5;i++)gem(p,i%2?'#566277':'#7e8699',(i-2)*.72,.93,-.43,
    2.04,3.83-Math.abs(i-2)*.96,2.82,.13,i,.18);
  part(p,'arch',iron,0,.99,.78,2.41,2.22,.34);
  part(p,'arch','#191323',0,.93,1.01,1.75,1.87,.18);
  beam(p,wood,0,1.95,1.07,2.94,.4,.45);
  beam(p,gold,0,2.1,1.21,2.99,.12,.38);
  for(let j=0;j<3;j++)beam(p,wood,0,.054,1.39+j*.48,1.54,.14,.24);
  for(const d of [-1,1]){
    beam(p,wood,d*1.08,.88,1.1,.34,1.96,.4,0,0,d*.07);
    beam(p,steel,d*.48,.14,1.78,.12,.12,1.51);
    beam(p,iron,d*1.04,1.69,1.23,.38,.37,.46);
    for(let j=0;j<4;j++)gem(p,j%2?gold:ivory,d*(1.55+Math.sin(j)*.3),.47+j*.49,
      1.18-j*.23,.78,1.04,.63,-.11,0,-d*.42);
  }
  gem(p,gold,.11,2.48,.63,1.28,1.08,1.14);
}

export function makeLandmark(kind){
  const group=new THREE.Group();
  if(kind==='titan'){
    const guardian=createUnitModel('golem','player',true);
    dressTitan(guardian);
    guardian.userData.phase=0;
    guardian.rotation.y=-.23;
    animateUnit(guardian,{action:'idle'},0,true);
    group.add(guardian);
    group.userData.guardian=guardian;
    group.scale.setScalar(.79);
  }else{
    const pieces=[];
    ({shrine,camp,outpost,mine})[kind](pieces);
    group.add(bakedMesh(pieces));
    if(kind==='shrine'){
      const parts=[];
      part(parts,'spire','#75ffff',0,.65,0,1.35,1.35,1.35);
      part(parts,'spire','#029dcf',0,-.54,0,1.35,1.09,1.35,Math.PI);
      part(parts,'drum',ivory,0,0,0,1.39,.14,1.39);
      const crystal=bakedMesh(parts);
      crystal.position.y=2.25;group.add(crystal);group.userData.crystal=crystal;
    }
    group.rotation.y=kind==='outpost'?.43:-.22;
  }
  group.traverse(mesh=>{if(mesh.isMesh)mesh.castShadow=false;});
  return group;
}

// The same small inlay is a deck texture in WebGL and a ground stamp in
// Canvas. Regenerate it on a change of ownership or progress, never on a pan.
function dial(canvas,o,step){
  const c=canvas.getContext('2d'),warning=o.phase==='warning',color=leader(o);
  c.clearRect(0,0,256,256);
  c.save();c.translate(128,128);
  const ring=(r,w,paint,length=1)=>{
    c.beginPath();c.arc(0,0,r,-Math.PI/2,tau*length-Math.PI/2);
    c.lineWidth=w;c.strokeStyle=paint;c.stroke();
  };
  const shadow=c.createRadialGradient(0,0,4,0,0,115);
  shadow.addColorStop(0,'#090512f5');shadow.addColorStop(.47,'#10091899');
  shadow.addColorStop(.8,gems[o.kind]+'22');shadow.addColorStop(1,'#15243880');
  c.fillStyle=shadow;c.beginPath();c.arc(0,0,118,0,tau);c.fill();
  ring(117,18,'#1d1120');ring(124,3,gold);ring(111,2,ivory);ring(90,1.7,'#fbe1b77f');
  if(warning)c.setLineDash([18,12]);
  ring(117,7,warning?'#d3b891':gems[o.kind]+'82');
  c.setLineDash([]);
  if(step)ring(117,9,o.progress>0?ally:foe,step/100);
  if(o.contested){
    c.setLineDash([14,9]);ring(107,6,locked);c.setLineDash([]);
  }
  for(let i=0;i<32;i++){
    c.rotate(tau/32);
    if(i%4){
      c.fillStyle='#e5bf80ce';c.fillRect(-1.4,-108,2.8,5);continue;
    }
    c.beginPath();c.moveTo(0,-116);c.lineTo(6,-104);c.lineTo(0,-91);c.lineTo(-6,-104);c.closePath();
    c.fillStyle=warning?gold:color;c.fill();c.strokeStyle=iron;c.lineWidth=2;c.stroke();
    c.fillStyle=ivory;c.fillRect(-1.4,-108,2.8,7);
  }
  c.restore();
}
const canvas=(w,h)=>{
  const sprite=document.createElement('canvas');
  sprite.width=w;sprite.height=h;return sprite;
};
const anchorZ=-.52;
function guardianPose(field){
  if(field.reducedMotion)return Infinity;
  const strike=field.renderedState.effects.find(f=>f.sourceId==='neutral-titan');
  return strike?1-.61*strike.life/strike.maxLife:Infinity;
}
function standard(ctx,p,size,cloth,dir,t){
  const flutter=Math.sin(t*3.2+dir)*.08;
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(dir*size,size);
  ctx.fillStyle='#211621';ctx.fillRect(-.07,-1.83,.14,1.89);
  ctx.fillStyle='#f6cb73';ctx.fillRect(-.04,-1.83,.054,1.89);
  ctx.fillStyle=ivory;ctx.beginPath();ctx.moveTo(0,-2.18);ctx.lineTo(.16,-1.82);
  ctx.lineTo(0,-1.68);ctx.lineTo(-.16,-1.82);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(.03,-1.72);ctx.lineTo(1.08,-1.67+flutter);ctx.lineTo(.86,-1.24+flutter);
  ctx.lineTo(1.08,-.85+flutter);ctx.lineTo(.03,-.94);ctx.closePath();
  ctx.lineWidth=.15;ctx.strokeStyle='#211222';ctx.stroke();
  ctx.fillStyle=cloth;ctx.fill();ctx.lineWidth=.064;ctx.strokeStyle=ivory;ctx.stroke();
  ctx.translate(.47,-1.3+flutter*.5);ctx.rotate(Math.PI/4);
  ctx.fillStyle=iron;ctx.fillRect(-.17,-.17,.34,.34);
  ctx.fillStyle=ivory;ctx.fillRect(-.085,-.085,.17,.17);ctx.restore();
}
const marker=(field,u,k)=>{
  const size=Math.max(3,Math.min(7,k*.28)),c=field.ink;
  const titan=u.prize==='titan';
  const p=field.fallback?field.project(u.x,u.z):
    field.project(u.x,u.z,(field.units.get(u.id)?.userData.height??3)+field.groundHeight(u.x,u.z)+.27);
  if(field.fallback)p.y-=Math.max(6,k)*(titan?6.21:2.72);
  if(p.x<-size*4||p.x>field.viewWidth+size*4||p.y<0||p.y>field.viewHeight+size)return;
  c.save();c.translate(p.x-(titan?1.3:.77)*k-size,p.y);c.scale(size,size);
  c.beginPath();c.moveTo(-1,-1.1);c.lineTo(1,-1.1);c.lineTo(1,.32);c.lineTo(0,1.18);
  c.lineTo(-1,.32);c.closePath();c.strokeStyle=ivory;c.lineWidth=.34;c.stroke();
  c.fillStyle=u.team==='player'?'#0b4787':'#942228';c.fill();c.rotate(Math.PI/4);
  c.fillStyle=gold;c.fillRect(-.4,-.4,.8,.8);c.restore();
  if(titan){
    c.save();c.globalCompositeOperation='lighter';
    field.glow(u.x,u.z,4.43,gems.titan,k*1.24,.34);c.restore();
  }
};

export class ObjectiveArt {
  constructor(scene){
    this.scene=scene;
    this.models=new Map();
  }
  start(){
    this.disc=canvas(256,256);
    if(!this.scene)return;
    const map=new THREE.CanvasTexture(this.disc);map.colorSpace=THREE.SRGBColorSpace;
    this.ghost=new THREE.MeshLambertMaterial({vertexColors:true,transparent:true,color:'#b7a895',opacity:.63});
    this.floor=new THREE.Mesh(new THREE.PlaneGeometry(1,1),
      new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    this.floor.rotation.x=-Math.PI/2;this.floor.renderOrder=-2;
    this.scene.add(this.floor);
  }
  model(kind){
    if(this.models.has(kind))return this.models.get(kind);
    const model=makeLandmark(kind);
    if(this.scene){
      model.traverse(mesh=>{if(mesh.isMesh)mesh.userData.solid=mesh.material;});
      this.scene.add(model);
    }else{
      const sprite=canvas(272,288);
      miniature(sprite,true)(model,.76,36,206);
      model.userData.sprite=sprite;
    }
    this.models.set(kind,model);
    return model;
  }
  sync(field){
    const {muster}=field.renderedState,o=muster?.objective;
    const k=field.viewWidth/field.width;
    const visible=o&&(o.phase==='warning'||o.phase==='active')&&!muster.interlude&&
      Math.abs(o.x-field.center.x)<field.width/2+6&&Math.abs(o.z-field.center.z)<field.viewHeight/k+10;
    if(!visible){
      if(this.current)this.current.visible=false;
      if(this.floor)this.floor.visible=false;
      this.current=null;this.site=null;
      return;
    }
    if(!this.disc)this.start();
    this.site=o;
    const step=Math.round(Math.abs(o.progress)*100);
    const key=[o.kind,o.phase,Math.sign(o.progress)*step,leader(o)].join('/');
    if(this.key!==key){
      dial(this.disc,o,step);
      if(this.floor)this.floor.material.map.needsUpdate=true;
      this.key=key;
    }
    const model=this.model(o.kind);
    if(model!==this.current){
      if(this.current)this.current.visible=false;
      this.current=model;
    }
    if(!this.scene)return;
    const warning=o.phase==='warning',y=field.groundHeight(o.x,o.z);
    const t=field.reducedMotion||warning?0:field.time;
    this.floor.visible=model.visible=true;
    this.floor.position.set(o.x,y+.029,o.z);
    this.floor.scale.setScalar(o.radius*2.14);
    this.floor.material.opacity=warning?.61:1;
    model.position.set(o.x,y+.034,o.z+anchorZ);
    if(model.userData.warning!==warning){
      model.userData.warning=warning;
      model.traverse(mesh=>{if(mesh.isMesh)mesh.material=warning?this.ghost:mesh.userData.solid;});
    }
    const {guardian,crystal}=model.userData;
    if(guardian){
      const attack=warning?Infinity:guardianPose(field);
      animateUnit(guardian,{motion:{attack,delta:0,walk:0,spawn:1,hit:0,death:0,speed:0}},t,field.reducedMotion);
    }
    if(crystal){
      crystal.position.y=2.25+Math.sin(t*2.4)*.17;
      crystal.rotation.y=t*.7;
    }
  }
  paintFloor(field){
    const o=this.site;if(!o)return;
    const c=field.ctx,k=field.viewWidth/field.width,p=field.project(o.x,o.z),r=k*o.radius*1.07;
    c.save();
    c.globalAlpha=o.phase==='warning'?.61:1;
    c.drawImage(this.disc,p.x-r,p.y-r*.75,r*2,r*1.5);
    const sprite=this.current.userData.sprite;
    const strike=o.kind==='titan'&&o.phase==='active'?guardianPose(field):Infinity;
    const lift=Number.isFinite(strike)?Math.sin((1-strike)*Math.PI*1.65)*k*.31:0;
    c.drawImage(sprite,p.x-136*k/36,p.y+k*(anchorZ*.75-206/36)+lift,sprite.width*k/36,sprite.height*k/36);
    c.restore();
  }
  paint(field){
    const c=field.ink,k=field.viewWidth/field.width,o=this.site;
    const t=field.reducedMotion?0:field.time;
    for(const u of field.renderedState.units)if(u.prize&&u.hp>0)marker(field,u,k);
    if(!o)return;
    const y=field.fallback?0:field.groundHeight(o.x,o.z),p=field.project(o.x,o.z,y);
    if(p.y<-k*6||p.y>field.viewHeight+k*6)return;
    const warning=o.phase==='warning';
    c.save();c.globalAlpha=warning?.68:1;
    for(const d of [-1,1]){
      const base=field.project(o.x+o.radius*.81*d,o.z+.87,y);
      standard(c,base,Math.max(5,k),warning?'#856a54':leader(o),d,warning?0:t);
    }
    if(!warning){
      c.save();c.globalCompositeOperation='lighter';
      const [z,h,r]=lights[o.kind];
      field.glow(o.x,o.z+anchorZ+z,y+h,gems[o.kind],k*r,.41+.09*Math.sin(t*3.5));
      c.restore();
      if(o.kind==='camp'||o.kind==='titan'){
        const w=Math.max(28,k*3.67),h=Math.max(3,k*.21);
        const {x,y:top}=field.project(o.x,o.z+o.radius*.65,y);
        c.fillStyle='#1c101b';c.fillRect(x-w/2-1,top-1,w+2,h+2);
        c.fillStyle=gems[o.kind];c.fillRect(x-w/2,top,w*o.hp,h);
        c.fillStyle='#fff4d7aa';c.fillRect(x-w/2,top,w*o.hp,1);
      }
    }
    c.restore();
  }
  destroy(){
    if(this.floor){
      this.scene.remove(this.floor);
      this.floor.geometry.dispose();this.floor.material.map.dispose();
      this.floor.material.dispose();this.ghost.dispose();
    }
    for(const model of this.models.values()){
      this.scene?.remove(model);
      // The golem and its crown use shared geometry from the unit pool.
      if(!model.userData.guardian)model.traverse(m=>{if(m.isMesh)m.geometry.dispose();});
    }
    this.models.clear();
  }
}
