import * as THREE from '../vendor/three.module.js';
import { geometry, part, bake } from './model-parts.js';
import { UNIT_MAP } from './data.js';
import { COMBAT_STATUSES, activeStatuses } from './combat-status.js';
import { bridgeHeight, isPreview } from './render-motion.js';
import { meleeStyle } from './unit-animation.js';

const clamp = n => Math.max(0,Math.min(1,n));
const colors = { heal:'#9bffac',rally:'#ffd173',root:'#e7c597',stun:'#ffeaa2',poison:'#a1df62',slow:'#91e1ff',armorBreak:'#ffb079',revive:'#92eab3',meteor:'#ffb05f',collapse:'#e2be89',chain:'#c3eaff' };
export const effectKind = effect => effect.semanticKind || ({magic:'bolt',slash:'melee',explosion:'siege',lightning:'chain'}[effect.type] || effect.type);
const signature = {
  footman:'#ffe9a0',spearman:'#fefbcb',knight:'#ffefba',paladin:'#ffc642',
  shaman:'#ff8932',mage:'#76dfff',priest:'#ffe376',gryphon:'#9dd8ff',
  grunt:'#ffad48',ironmaw:'#ff6446',tauren:'#ffb159',blademaster:'#ff571d',
  ballista:'#fff298',demolisher:'#ff641c',graveengine:'#53ffde',
  necromancer:'#73fdd5',deathknight:'#44ffcd',banshee:'#96faff',
  wyvern:'#b0fb39',frostwyrm:'#77deff',cryptfiend:'#e5baff',
};
const isProjectile = effect => effect.phase === 'release' || (effect.type === 'meteor' && effect.phase !== 'impact') || (!effect.phase && ['arrow','magic'].includes(effect.type));
const {PI,sin,cos}=Math;
const wide=new Set(['ironmaw','blademaster','tauren','abomination','briarhide','golem']);
const combatant=e=>UNIT_MAP[e.unitId || e.sourceUnitId];
// The engine places an impact at the victim's position. Use the attacker's
// frozen position at contact for the swing, even if it turns before recovery.
function bearing(e) {
  const dx=(e.tx??e.x)-(e.sourceX??e.x),dz=(e.tz??e.z)-(e.sourceZ??e.z);
  if (dx || dz) return Math.atan2(dz,dx);
  return e.team==='enemy'?PI:0;
}
const weight=d=>d?.legendary?1.62:wide.has(d?.model)||d?.hero?1.22:d?.role==='cavalry'?1.1:1;
const travel=t=>1-(1-t)**3;
const traceAlpha=(t,reduced)=>reduced?.52*(1-t):.94*(1-t*t)*(1-t);
// Each shooter looses its own weapon. Anything unlisted fires a plain arrow.
const missiles={quarrel:'bolt',headhunter:'javelin',dryad:'javelin',harpoon:'javelin',skadi:'javelin',
  razka:'axe',engineer:'rivet',drummer:'wave',hatchet:'axe',hurler:'boulder',slayer:'javelin'};
const tumbling=new Set(['axe','boulder']);
const missileTint={headhunter:'#a9e13b',dryad:'#ffcf56',harpoon:'#a6e9ff',skadi:'#a6f0ff',slayer:'#ffd45e'};
const missileOf=d=>Object.hasOwn(missiles,d?.id)?missiles[d.id]:'arrow';
// Longer shots climb higher. Point-blank shots and drumbeats fly flat.
function flightArc(kind,e){
  if(kind==='siege')return 4;
  if(kind==='meteor')return 0;
  if(kind!=='arrow')return .25;
  const type=missileOf(combatant(e));
  if(type==='wave'||type==='rivet')return .12;
  const distance=Math.hypot((e.tx??e.x)-e.x,(e.tz??e.z)-e.z);
  return Math.min(1.5,.35*distance,.75+.07*distance)*(type==='bolt'?.45:type==='axe'?.8:type==='boulder'?1.5:1);
}
const bank=style=>style===2?.21:style===0?1.28:-style*1.36;

// A fletched arrow needs a single draw and a single immutable mesh shape
// shared across volleys. Its material still belongs to the individual shot.
const missileShapes=new Map();
function missileGeometry(type,tint='#fffdf3'){
  const key=type+tint;
  if(!missileShapes.has(key)){
    const parts=[];
    if(type==='javelin'){
      part(parts,'cylinder','#7a4526',0,0,-.15,.1,2.1,.1,PI/2);
      part(parts,'rock',tint,0,0,1.12,.3,.2,.95);
      part(parts,'cylinder','#f3d08a',0,0,.68,.17,.14,.17,PI/2);
      part(parts,'pyramid',tint,0,0,-1.15,.2,.3,.2,PI/2);
    }else if(type==='bolt'){
      part(parts,'cylinder','#6b3a35',0,0,-.1,.12,.82,.12,PI/2);
      part(parts,'pyramid','#f4f8ff',0,0,.44,.3,.4,.3,PI/2);
      part(parts,'pyramid','#d8394b',0,0,-.42,.28,.3,.28,PI/2);
    }else if(type==='axe'){
      part(parts,'cylinder','#573126',0,-.1,0,.13,1.25,.13);
      part(parts,'axe','#d4edf9',0,.42,.12,1.15,1.2,.14,0,-PI/2);
      part(parts,'axe','#a51827',0,.42,.06,.85,.8,.19,0,-PI/2);
    }else if(type==='boulder'){
      part(parts,'rock','#8b7c70',0,0,0,1.05,.95,1);
      part(parts,'rock','#b5a696',.22,.24,.12,.55,.5,.55);
    }else if(type==='rivet'){
      part(parts,'cylinder','#ff8a2b',0,0,-.05,.17,.5,.17,PI/2);
      part(parts,'rock','#ffe9a6',0,0,.26,.38,.38,.24);
    }else if(type==='wave'){
      for(const [z,size] of [[0,1.5],[-.42,1.1],[-.8,.74]])part(parts,'torus','#ffd08a',0,0,z,size,size,size);
    }else{
    part(parts,'cylinder','#f3c994',0,0,-.19,.092,1.22,.092,PI/2);
    part(parts,'pyramid','#fffdf3',0,0,.6,.29,.42,.29,PI/2);
    part(parts,'pyramid','#ffedbf',0,0,-.65,.22,.38,.22,PI/2);
    }
    missileShapes.set(key,bake(parts));
  }
  return missileShapes.get(key);
}

// Each ribbon tapers at both ends. Changing the transform, rather than
// rebuilding the mesh, lets a whole melee line share a single instance layer.
function bladeArc(){
  const segments=18;
  const geo=new THREE.RingGeometry(.8,1,segments,1,-1.1,2.2);
  const p=geo.attributes.position;
  for(let j=0;j<=segments;j++){
    const radius=1-.18*sin(PI*j/segments);
    p.setXY(j,p.getX(j+segments+1)*radius,p.getY(j+segments+1)*radius);
  }
  geo.userData.combatOwned=true;
  return geo;
}

function drawSweep(group,e,t,reduced){
  const d=combatant(e),style=meleeStyle(d?.model||e.unitId,e.attackIndex);
  const thrust=style===0,overhead=style===2;
  const k=reduced?.24:travel(t),size=weight(d)*(reduced?.73:1);
  // Local +X points along the attack. Roll around it to distinguish the
  // plane of a left or right cut from a falling hammer or a level jab.
  group.rotation.set(bank(style),-bearing(e),0,'YXZ');
  group.scale.setScalar(size);
  for(const part of group.children){
    const claw=part.userData.claw;
    if(claw!==undefined){
      const reach=1+.23*k;
      part.rotation.set(0,0,thrust?-PI/2:.19-1.26*k);
      part.position.set(thrust?-.48+k:-.86,thrust?.22:.16*claw,.18*claw);
      part.scale.set(thrust?.24:reach,thrust?.87:reach*(overhead?.92:1.09),1);
    }else{
      const side=part.userData.side;
      const angle=side===1?.63:-.39,dist=.15+k*(side===1?1.1:.83);
      part.visible=!reduced;
      part.position.set(dist*cos(angle),dist*sin(angle),side*.32*k);
      part.rotation.set(0,-side*.32,angle);
      part.scale.set(.14+.67*(1-k),.11,.1);
    }
  }
}
const impactRadius = (effect,kind) => effect.radius ? Math.min(9,effect.radius) : kind==='siege'?2.8:kind==='collapse'?4:1.05;
const effectColor = (effect,kind,def) => colors[kind] || signature[def?.id] || (def?.abilityId==='frost'?'#9ce6ff':def?.faction==='undead'?'#b6e3ac':effect.team==='enemy'?'#ffaf78':'#9cddff');

export function createCombatEffect(effect, quality='high', groundHeight=bridgeHeight) {
  const group=new THREE.Group(),kind=effectKind(effect),def=combatant(effect);
  const color=effectColor(effect,kind,def);
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide});
  // Both faces use the same unlit color. Rings and sparks need no separate
  // back-face draw, even when a volley produces hundreds of transparent parts.
  material.forceSinglePass=true;
  const add=(shape,scale=[1,1,1],position=[0,0,0],mat=material)=>{
    const mesh=new THREE.Mesh(geometry(shape),mat);mesh.scale.set(...scale);mesh.position.set(...position);group.add(mesh);return mesh;
  };
  const ring=(radius=1,thickness=.05,start=0,length=Math.PI*2)=>{
    const mesh=new THREE.Mesh(new THREE.RingGeometry(Math.max(.02,radius-thickness),radius,32,1,start,length),material);
    mesh.geometry.userData.combatOwned=true;mesh.rotation.x=-Math.PI/2;group.add(mesh);return mesh;
  };
  group.userData={kind,projectile:isProjectile(effect),phase:effect.phase,quality};
  if(effect.phase==='windup') {
    ring(.45,.075);group.userData.mode='windup';
  } else if(isProjectile(effect)) {
    group.userData.mode='projectile';
    if(def?.id==='cryptfiend'){
      for(let i=0;i<3;i++)add('torus',[.64,.64,.64]).rotation.y=i*Math.PI/3;
      add('rock',[.25,.25,.25]);
    }else if(def?.id==='ballista'||def?.id==='frostwyrm'||def?.id==='wyvern'){
      const width=kind==='siege'?.53:.342;
      add('rock',[width,width,1.53]);
      if(quality==='high')for(const d of [-1,1])add('rock',[.14,.14,.85],[d*.156,0,-.418]);
    }else if(kind==='arrow'){
      material.vertexColors=true;
      const type=missileOf(def);
      group.userData.missile=type;
      material.color.lerp(new THREE.Color(0xffffff),type==='arrow'?.64:.9);
      group.add(new THREE.Mesh(missileGeometry(type,missileTint[def?.id]),material));
      if(quality!=='low'&&type!=='wave'){
        // A soft streak keeps a small missile readable from the full view.
        const trail=new THREE.MeshBasicMaterial({color:missileTint[def?.id]||color,transparent:true,depthWrite:false});
        const length=tumbling.has(type)?1.7:2.6;
        const wake=add('cone',[.15,length,.15],[0,0,-length/2],trail);
        wake.rotation.x=-PI/2;
        wake.userData.wake=length;
        wake.userData.fade=.42;
      }
    } else {
      const size=kind==='meteor'?.95:kind==='siege'?.48:.29;
      add(kind==='siege'?'rock':'sphere',[size*2,size*2,size*2]);
      if(quality==='high'){
        // One tapered wake replaces three separate beads behind a spell.
        const wake=add('cone',[size*1.28,size*4.6,size*1.28],[0,0,-size*2.3]);
        wake.rotation.x=-PI/2;
        wake.userData.wake=size*4.6;
      }
    }
  } else if((kind==='chain'||kind==='heal') && Math.hypot(effect.tx-effect.x,effect.tz-effect.z)>.05) {
    group.userData.mode='link';
    const points=[];
    for(let i=0;i<=12;i++){
      const t=i/12,jitter=kind==='chain'&&i>0&&i<12?Math.sin(i*13.7)*.22:0;
      const sy=effect.sourceY||1.5,ty=(effect.targetY||1.5)+groundHeight(effect.tx,effect.tz)-groundHeight(effect.x,effect.z);
      points.push(new THREE.Vector3((effect.tx-effect.x)*t+jitter,sy+(ty-sy)*t+Math.sin(t*Math.PI)*(kind==='heal'?.7:.3), (effect.tz-effect.z)*t));
    }
    const geo=new THREE.BufferGeometry().setFromPoints(points);geo.userData.combatOwned=true;
    group.add(new THREE.Line(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity:.85,depthWrite:false})));
    const pulse=ring(.85,.1);pulse.position.set(effect.tx-effect.x,(effect.targetY>3?effect.targetY-1:0)+.06,effect.tz-effect.z);
    if(kind==='heal')add('sphere',[.38,.38,.38],[effect.tx-effect.x,effect.targetY||1.5,effect.tz-effect.z]);
  } else if(kind==='root') {
    group.userData.mode='target';
    for(let i=-1;i<=1;i++) { const line=add('box',[1.65,.025,.035],[0,.1,i*.45]);line.rotation.y=.4; const cross=add('box',[.035,.025,1.65],[i*.45,.1,0]);cross.rotation.y=.4; }
    ring(.95,.045);
  } else if(kind==='melee') {
    group.userData.mode='sweep';
    const slashes=quality==='high'&&def?.id==='ghoul'?3:1;
    const ribbon=bladeArc();
    for(let i=0;i<slashes;i++){
      const swipe=new THREE.Mesh(ribbon,material);
      swipe.userData.claw=i-(slashes-1)/2;group.add(swipe);
    }
    if(quality==='high')for(const d of [-1,1])add('rock').userData.side=d;
  } else {
    group.userData.mode='impact';
    const radius=impactRadius(effect,kind);
    group.userData.radius=radius;ring(1,kind==='rally'||kind==='stun'?.06:.13);
    const pieces=quality==='low'?0:['siege','collapse','meteor','stun'].includes(kind)?6:3;
    for(let i=0;i<pieces;i++) { const particle=add('rock',[.17,.24,.17]);particle.userData.particle=i; }
  }
  return group;
}

export function updateCombatEffect(group,effect,time,reducedMotion=false,groundHeight=bridgeHeight) {
  // A cached pose can be used by several weapons within the same frame.
  const progress=clamp(1-effect.life/(effect.maxLife||1)),{mode}=group.userData,kind=effectKind(effect);
  const tx=effect.tx??effect.x,tz=effect.tz??effect.z;
  let opacity=Math.min(.9,effect.life/Math.min(.24,effect.maxLife||1));
  if(mode==='projectile'){
    const arc=flightArc(kind,effect);
    const sy=(effect.sourceY||1.5)+groundHeight(effect.x,effect.z),ty=(effect.targetY||1.5)+groundHeight(tx,tz);
    // A constant downward acceleration gives the projectile the same apex
    // and arrival time. Aim along its tangent so bolts rise nose-first.
    const y=kind==='meteor'?1+(1-progress)*13:sy+(ty-sy)*progress+4*progress*(1-progress)*arc;
    group.position.set(effect.x+(tx-effect.x)*progress,y,effect.z+(tz-effect.z)*progress);
    const dy=kind==='meteor'?-13:ty-sy+4*arc*(1-2*progress);
    group.lookAt(group.position.x+tx-effect.x,y+dy,group.position.z+tz-effect.z);
    // Stay visible right up to the impact frame. A short flight may be
    // just one simulation tick, shorter than the old generic fade.
    opacity=.98;
    const {missile}=group.userData,lodged=effect.stuck;
    if(tumbling.has(missile))group.children[0].rotation.x=progress*effect.maxLife*(missile==='axe'?21:9);
    else if(missile==='wave')group.scale.setScalar(.55+.75*progress);
    if(lodged!==undefined){
      // The shaft shivers once in the wound, then fades.
      group.translateZ(-.22);
      if(!reducedMotion)group.rotateX(.13*sin(lodged*34)*(1-lodged)**2);
      opacity*=1-lodged**3;
    }
    for(const child of group.children)if(child.userData.wake){
      const reach=child.userData.wake*clamp(progress*effect.maxLife/.075);
      child.position.z=-reach/2;child.scale.y=reach;
      child.visible=reach>0&&!reducedMotion&&lodged===undefined;
    }
  }else if(mode==='sweep'){
    group.position.set(tx,groundHeight(tx,tz)+(effect.targetY||1.5),tz);
    drawSweep(group,effect,progress,reducedMotion);
    opacity=traceAlpha(progress,reducedMotion);
  }else if(mode==='link')group.position.set(effect.x,groundHeight(effect.x,effect.z)+.15,effect.z);
  else if(mode==='target')group.position.set(tx,(effect.targetY>3?effect.targetY-1:0)+groundHeight(tx,tz)+.16,tz);
  else if(mode==='windup'){
    // A very brief gather on the attacking side replaces a full ring
    // pulsing under every pair of feet throughout the windup.
    const angle=bearing(effect),amount=reducedMotion?0:clamp((progress-.5)*2);
    const reach=kind==='melee'?.54:.85;
    group.position.set(effect.x+cos(angle)*reach,groundHeight(effect.x,effect.z)+(effect.sourceY||1.5),effect.z+sin(angle)*reach);
    group.rotation.y=-angle;
    group.scale.setScalar(1-.65*amount);
    group.children[0].visible=amount>0;
    opacity=amount*(kind==='melee'?.29:.58);
  }else if(effect.phase==='impact'&&(kind==='arrow'||kind==='bolt')&&!effect.radius){
    // Break at the projectile's true contact height, including air units.
    // Sparks peel away in a small fan in the direction of travel.
    const k=reducedMotion?.25:travel(progress),size=kind==='arrow'?.77:1;
    group.position.set(tx,groundHeight(tx,tz)+(effect.targetY||1.5),tz);
    group.rotation.y=-bearing(effect);
    group.scale.setScalar(size);
    const ring=group.children[0];
    ring.rotation.set(.15,1.03,0);
    ring.scale.setScalar(.19+.48*k);
    for(const child of group.children)if(child.userData.particle!==undefined){
      const i=child.userData.particle,a=(i-1)*.87,d=(.18+.96*k)*(i===1?1:.75);
      child.position.set(cos(a)*d,sin(a)*d+.12*k-.42*progress*progress,(i-1)*.41*k);
      child.rotation.set(0,(1-i)*.4,a);
      child.scale.set(.48-.38*k,.09,.09);
      child.visible=!reducedMotion;
    }
    opacity=traceAlpha(progress,reducedMotion);
  }else{
    const burst=kind==='siege'||kind==='meteor'||kind==='collapse';
    group.position.set(tx,(effect.targetY>3?effect.targetY-1:0)+groundHeight(tx,tz)+.18,tz);
    group.rotation.y=0;
    const radius=group.userData.radius||1;
    const scale=reducedMotion?radius:radius*(burst?.26+.74*travel(progress):.45+progress*.55);
    group.scale.setScalar(scale);
    const ring=group.children[0];
    ring.scale.setScalar(1);ring.rotation.set(-PI/2,0,0);
    for(const child of group.children)if(child.userData.particle!==undefined){
      const i=child.userData.particle,a=i*2.399;
      if(burst){
        const r=radius*progress*(.78+.26*cos(i*17));
        const height=.11+progress*(radius*(1.85+.62*sin(i*29))-2.6*radius*progress);
        child.position.set(cos(a)*r/scale,Math.max(0,height)/scale,sin(a)*r/scale);
        child.rotation.set(a+8*progress,progress*4,a-11*progress);
        child.scale.setScalar((.29+.09*cos(a))*radius/scale*(1-progress));
      }else{
        child.position.set(cos(a)*progress,.2+sin(progress*PI)*.6,sin(a)*progress);
        child.rotation.set(0,0,0);child.scale.set(.17,.24,.17);
      }
      child.visible=!reducedMotion;
    }
    if(burst)opacity=.84*(1-progress)**2;
  }
  for(const child of group.children)if(child.material?.transparent)child.material.opacity=opacity*(child.userData.fade??1);
}

export function disposeCombatEffect(group) {
  const materials=new Set(),geometries=new Set();
  group.traverse(child=>{if(child.material)materials.add(child.material);if(child.geometry?.userData.combatOwned)geometries.add(child.geometry);});
  materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
}

// Match the fallback camera's 3/4-depth, .64-height projection. Draw
// projectile silhouettes on the tangent and cuts in their weapon plane.
export function drawFallbackStrike(c,e,p,s,reduced){
  const kind=effectKind(e),flight=isProjectile(e),blade=kind==='melee';
  const shot=kind==='arrow'||kind==='bolt';
  if(!blade&&!shot || !flight&&e.phase!=='impact' || shot&&!flight&&e.radius)return false;
  const d=combatant(e),t=clamp(1-e.life/(e.maxLife||1));
  const ty=e.targetY||1.5;
  c.save();
  c.fillStyle=effectColor(e,kind,d);
  if(flight){
    const sy=e.sourceY||(e.sourceKind==='gate'?3.1:1.5),arc=flightArc(kind,e);
    const lift=sy+(ty-sy)*t+4*arc*t*(1-t),dy=(ty-sy)+4*arc*(1-2*t);
    c.translate(p.x,p.y-.64*s*lift);
    c.rotate(Math.atan2(.75*((e.tz??e.z)-e.z)-.64*dy,(e.tx??e.x)-e.x));
    c.scale(Math.max(s,5),Math.max(s,5));
    if(kind==='arrow'){
      const type=missileOf(d),long=type==='javelin'?1.5:type==='bolt'?.72:1;
      if(e.stuck!==undefined)c.globalAlpha=1-e.stuck**3;
      if(type==='wave'){
        c.lineWidth=.14;c.strokeStyle='#ffd08a';
        for(let i=0;i<3;i++){c.beginPath();c.arc(-.4-i*.35,0,.85-i*.2,-.9,.9);c.stroke();}
      }else if(type==='boulder'){
        c.rotate(t*e.maxLife*9);
        c.fillStyle='#8b7c70';c.beginPath();
        for(const [x,y] of [[.52,.1],[.2,.48],[-.36,.4],[-.54,-.08],[-.2,-.46],[.36,-.38]])c.lineTo(x,y);
        c.fill();
        c.fillStyle='#b5a696';c.fillRect(-.1,-.28,.34,.3);
      }else{
        if(type==='axe')c.rotate(t*e.maxLife*21);
        if(missileTint[d?.id])c.fillStyle=missileTint[d.id];
        c.fillRect(-.86*long,-.06,1.28*long,.12);
        c.fillStyle='#fff5d4';c.beginPath();
        if(type==='axe')c.arc(.42,.12,.42,-.4,PI+.4);
        else{c.moveTo(.78*long,0);c.lineTo(.29*long,-.17);c.lineTo(.29*long,.17);}
        c.fill();
      }
    }else{
      const length=reduced?0:1.65*clamp(t*e.maxLife/.075);
      c.beginPath();c.moveTo(-length,0);c.arc(0,0,.31,-PI/2,PI/2);c.fill();
      c.fillStyle='#fff9e5';c.beginPath();c.arc(0,0,.13,0,2*PI);c.fill();
    }
  }else{
    const k=reduced?.24:travel(t),a=bearing(e);
    c.translate(p.x,p.y-.64*s*ty);c.scale(s,s);
    c.globalAlpha=traceAlpha(t,reduced);
    if(blade){
      const style=meleeStyle(d?.model||e.unitId,e.attackIndex),tilt=bank(style);
      const size=weight(d)*(reduced?.73:1);
      c.transform(cos(a),.75*sin(a),-sin(a)*sin(tilt),.75*cos(a)*sin(tilt)-.64*cos(tilt),0,0);
      c.scale(size,size);
      c.translate(style===0?-.48+k:-.86,style===0?.22:0);
      c.rotate(style===0?-PI/2:.19-1.26*k);
      c.scale(style===0?.24:1+.23*k,style===0?.87:1+.23*k);
      c.beginPath();c.arc(0,0,1,-1.1,1.1);
      c.quadraticCurveTo(1.2,0,cos(1.1),-sin(1.1));c.fill();
    }else{
      c.rotate(Math.atan2(.75*sin(a),cos(a)));
      c.beginPath();c.arc(0,0,.36-.21*k,0,2*PI);c.fill();
      if(!reduced)for(let i=-1;i<=1;i++){
        c.beginPath();c.moveTo(.24*k,i*.41*k-.11);c.lineTo(.23+k,i*.65*k);
        c.lineTo(.24*k,i*.41*k+.11);c.fill();
      }
    }
  }
  c.restore();
  return true;
}

// These buffers are sized for the biggest possible battle. Upload only the
// live prefix, and keep empty layers out of Three's render queue entirely.
export function syncInstances(mesh,count=mesh.count) {
  mesh.count=count;
  mesh.visible=count>0;
  if(!count)return;
  upload(mesh.instanceMatrix,count);
  if(mesh.instanceColor)upload(mesh.instanceColor,count);
}
function upload(buffer,count) {
  buffer.clearUpdateRanges();
  buffer.addUpdateRange(0,count*buffer.itemSize);
  buffer.needsUpdate=true;
}

export const MAX_EFFECTS = 100;

// Animate one reusable pose per attack shape. Each visible part contributes
// its own transform and RGBA to a shared draw, so independent hits can fade
// without creating a material, mesh and ring geometry for every soldier.
export class ImpactBatches {
  constructor(parent) {
    this.parent=parent;
    this.layers=new Map();
    this.poses=new Map();
    this.color=new THREE.Color();
    this.material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide});
    this.material.forceSinglePass=true;
  }
  layer(shape,source) {
    if(this.layers.has(shape))return this.layers.get(shape);
    // A ghoul has three claw arcs. A siege hit can have six sparks.
    const capacity=MAX_EFFECTS*(shape==='spark'?6:shape==='sweep'?3:1);
    const geo=source.clone();
    const rgba=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    geo.setAttribute('color',rgba.setUsage(THREE.DynamicDrawUsage));
    const mesh=new THREE.InstancedMesh(geo,this.material,capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.frustumCulled=false; // the battlefield has already culled whole effects
    this.parent.add(mesh);
    this.layers.set(shape,mesh);
    return mesh;
  }
  begin() {
    for(const mesh of this.layers.values())mesh.count=0;
  }
  add(effect,quality,time,reducedMotion,groundHeight) {
    const kind=effectKind(effect),def=combatant(effect);
    let style;
    if(effect.phase==='windup')style='windup';
    else if(effect.phase!=='impact')return false;
    else if(kind==='melee')style=def?.id==='ghoul'?'claws':'sweep';
    else if(kind==='bolt'||kind==='arrow')style='hit';
    else if(kind==='siege'||kind==='meteor')style='burst';
    else return false;
    const key=style+quality;
    let pose=this.poses.get(key);
    if(!pose){
      pose=createCombatEffect(effect,quality,groundHeight);
      const ring=style==='claws'?'sweep':style==='burst'?'hit':style;
      for(const part of pose.children){
        part.userData.layer=this.layer(part.geometry.type==='RingGeometry'?ring:'spark',part.geometry);
      }
      this.poses.set(key,pose);
    }
    if(pose.userData.mode==='impact')pose.userData.radius=impactRadius(effect,kind);
    updateCombatEffect(pose,effect,time,reducedMotion,groundHeight);
    pose.updateMatrixWorld();
    const {r,g,b}=this.color.set(effectColor(effect,kind,def));
    for(const part of pose.children){
      if(!part.visible)continue;
      const mesh=part.userData.layer,index=mesh.count++;
      mesh.setMatrixAt(index,part.matrixWorld);
      mesh.geometry.attributes.color.setXYZW(index,r,g,b,part.material.opacity);
    }
    return true;
  }
  finish() {
    for(const mesh of this.layers.values()){
      syncInstances(mesh);
      if(mesh.count)upload(mesh.geometry.attributes.color,mesh.count);
    }
  }
  destroy() {
    for(const mesh of this.layers.values()){
      this.parent.remove(mesh);mesh.dispose();mesh.geometry.dispose();
    }
    for(const pose of this.poses.values())disposeCombatEffect(pose);
    this.material.dispose();
    this.layers.clear();this.poses.clear();
  }
}

/** One instanced draw per status, regardless of how many soldiers share it. */
export class StatusMarkers {
  constructor(scene,capacity=512) {
    this.scene=scene;this.layers=new Map();this.dummy=new THREE.Object3D();this.right=new THREE.Vector3();
    const geo=new THREE.PlaneGeometry(.5,.5);this.geometry=geo;
    for(const status of COMBAT_STATUSES){
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#101a14e8';ctx.beginPath();ctx.roundRect(4,4,56,56,9);ctx.fill();ctx.strokeStyle=status.color;ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle=status.color;ctx.font='bold 42px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(status.symbol,32,32);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
      const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,depthTest:false});
      const mesh=new THREE.InstancedMesh(geo,material,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=11;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);this.layers.set(status.id,mesh);
    }
    const arc=new THREE.RingGeometry(.78,.84,20,1,-Math.PI*.4,Math.PI*.8);arc.rotateX(-Math.PI/2);
    this.shields=new THREE.InstancedMesh(arc,new THREE.MeshBasicMaterial({color:'#bfe8ff',transparent:true,opacity:.65,depthWrite:false,side:THREE.DoubleSide}),capacity);
    this.shields.count=0;this.shields.frustumCulled=false;scene.add(this.shields);
  }
  sync(models,camera,quality,groundHeight=bridgeHeight) {
    for(const mesh of this.layers.values())mesh.count=0;this.shields.count=0;
    this.right.set(1,0,0).applyQuaternion(camera.quaternion);
    for(const object of models.values()){
      const unit=object.userData.unit;if(!unit||unit.hp<=0||isPreview(unit))continue;
      const statuses=activeStatuses(unit),d=this.dummy;
      const count=Math.min(statuses.length,quality==='low'?2:3);
      for(let index=0;index<count;index++){
        const mesh=this.layers.get(statuses[index].id);if(mesh.count>=mesh.instanceMatrix.count)continue;
        d.position.set(unit.x,object.position.y+object.userData.height+.75,unit.z).addScaledVector(this.right,(index-(count-1)/2)*.56);
        d.quaternion.copy(camera.quaternion);d.scale.setScalar(1);d.updateMatrix();mesh.setMatrixAt(mesh.count++,d.matrix);
      }
      if(unit.shield>0){d.position.set(unit.x,groundHeight(unit.x,unit.z)+.15,unit.z);d.rotation.set(0,unit.heading-Math.PI/2,0);d.scale.setScalar(unit.hero?1.3:1);d.updateMatrix();this.shields.setMatrixAt(this.shields.count++,d.matrix);}
    }
    for(const mesh of this.layers.values())syncInstances(mesh);
    syncInstances(this.shields);
  }
  destroy(){for(const mesh of [...this.layers.values(),this.shields]){this.scene.remove(mesh);mesh.material.map?.dispose();mesh.material.dispose();}this.geometry.dispose();this.shields.geometry.dispose();}
}

export function drawFallbackStatuses(ctx,unit,x,y,quality) {
  const statuses=activeStatuses(unit).slice(0,quality==='low'?2:3);
  ctx.save();ctx.font='bold 10px Georgia,serif';ctx.textAlign='center';
  statuses.forEach((status,i)=>{const px=x+(i-(statuses.length-1)/2)*13;ctx.fillStyle='#102018ee';ctx.fillRect(px-6,y-9,12,13);ctx.fillStyle=status.color;ctx.fillText(status.symbol,px,y+1);});
  ctx.restore();
}
