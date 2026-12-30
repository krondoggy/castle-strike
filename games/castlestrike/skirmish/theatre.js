import { heroesOf, heroBearer } from './hero-roster.js';
import { TroopBatches } from './troop-batches.js';
import { inSlices, yieldToBrowser } from './loading.js';
import { paintTable } from './war-table.js';
import { equip } from './regalia.js';
import { localLivery } from './mastery-colors.js';
import { paintStandards } from './standards.js';
import { marchShield } from './traditions.js';
import { nextHeroStage } from './heroes.js';
import { xpProgress,points } from './lane-training.js';
import { paintRanges } from './ranges.js';
import { veteran, cooldownOf } from './veterans.js';
import { crossing, drawSiege } from './scenery.js';
import { ObjectiveArt, titanAppearance } from './objective-art.js';
import { valleyLights, weatherAt, siegeMask } from './daylight.js';
import { lightEstates, lamp, paintWeather } from './weather.js';
import { wearKey, roadWear } from './road-wear.js';
import { CombatText } from './feedback.js';
import { UNIT_MAP } from '../src/data.js';
import { specialPose } from './gestures.js';
import { WINDUP, castLife, groundMarks, paintCast, paintWindup } from './ability-effects.js';
import { CARDS } from './armies.js';
import { SPECIALS } from './specials.js';
import { takePerspectiveCasts as takeCasts } from './perspective.js';
import * as THREE from '../vendor/three.module.js';
import { paintRoad, fortifications, reserveWoods, riverX } from './kingdom.js';
import { stoneBridge, canvasCrossing } from './stone-bridge.js';
import { Contacts } from './contacts.js';
import { Aftermath } from './aftermath.js';
import { paintDuelGround } from './royal-decree.js';
import { Clashes } from './clashes.js';
import { Battlefield } from '../src/battlefield.js';
import { ImpactBatches, createCombatEffect, disposeCombatEffect } from '../src/combat-effects.js';
import { getAttackReach } from '../src/tactics.js';
import { ease, lerp } from '../src/render-motion.js';
import { part, bakedMesh, createUnitModel } from '../src/unit-models.js';
import { COLORS, MINES, CAMPS, KEEP_X, previewPosition, bridgeState, teamSize } from './lineup.js';

import { FIELD,RANKS,FILES,CAPACITY,TEAM_LIMIT,YARD_WIDTH,YARD_DEPTH,works,estate,estates,ESTATE_X,ESTATE_WIDTH,ESTATE_DEPTH } from './board.js';
import { phoneShape } from './phone.js';
import { settlement } from './settlement.js';
import { TownWorks } from './town-works.js';
import { homesteads, paintHomesteads, lightTown, village } from './homestead.js';

const {bridgeX,bridgeZ,battlefieldZ}=FIELD;
const lamps=[-bridgeZ-.37,bridgeZ+.37];
const gold='#ffc75d', oak='#774327', stone='#787a78';
const noise = n => {const v=Math.sin(12.13*n)*23651.71;return v-Math.floor(v);};
const teamColor = i => COLORS[i]||'#c7d2df';
const planScale=({legendary,type})=>legendary?.36:type==='flying'?.48:type==='mounted'?.55:.65;
const shownHeight=data=>data.height*(data.unit.rosterId==='plan'?planScale(data):1);

function shaft() {
  const group=new THREE.Group(), mound=[], pieces=[], wheel=[];
  const iron='#38343c',honey='#d68b43';
  for(let n=0;n<10;n++){
    const x=(noise(n+1)-.5)*4, z=noise(30+n)*1.6-1.3;
    part(mound,'rock',n%2?stone:'#485567',x,.54,z,2.2,1.8+noise(n)*3,1.8,.17,n,.04);
  }
  // An arched tunnel flanked by ore seams, with a short stretch of cart track.
  part(pieces,'arch','#bc5d23',0,1.34,1.14,2.57,2.74,.37);
  part(pieces,'arch','#21171c',0,1.18,1.35,2.13,2.46,.14);
  for(let i=0;i<4;i++)part(pieces,'box',oak,0,.044,1.55+i*.58,1.72,.095,.25);
  for(const d of [-1,1]){
    for(let i=0;i<4;i++){
      part(mound,'rock',i%2?'#ffdb57':'#dd8522',d*(1.75+noise(i)*.52),.53+i*.55,
        1.16-.22*i,.86,1.67,.84,.22,i,-d*.44);
    }
    part(pieces,'box','#87929c',d*.54,.118,2.46,.12,.09,2.25);
    part(pieces,'box',oak,d*1.21,1.42,1.57,.42,2.84,.54,0,0,d*.1);
    part(pieces,'box',iron,d*1.32,.36,1.57,.52,.44,.64);
    part(pieces,'box',honey,d*.9,2.06,1.72,.21,1.19,.24,0,0,d*.69);
    part(pieces,'box',iron,d*1.41,2,1.94,.5,.7,.47);
    part(pieces,'box','#ffdb5a',d*1.41,2,2,.47,.47,.49);
    for(let i=0;i<3;i++){
      part(pieces,'box',i===1?'#496273':'#334557',d*(.31+i*.6),3.41-i*.33,.87,
        .85,.21,2.43,0,0,-d*.49);
    }
    part(pieces,'box',honey,d*.93,3.07,2.08,2.24,.2,.23,0,0,-d*.49);
    part(pieces,'box',oak,d*.48,3.87,1.5,.19,1.58,.26);
  }
  part(pieces,'box',oak,0,2.51,1.68,3.6,.29,.6);
  part(pieces,'box',gold,0,3.64,.86,.27,.23,2.57);
  part(pieces,'box',iron,0,4.24,1.81,1.36,.29,.75);
  // Mount the winch on top of the gable so its movement reads from above.
  part(wheel,'torus','#e89b32',0,0,0,1.75,1.75,2.46);
  for(let n=0;n<4;n++)part(wheel,'box',gold,0,0,0,.15,1.79,.14,0,0,n*Math.PI/4);
  part(wheel,'facet',iron,0,0,.11,.6,.31,.6,Math.PI/2);
  part(wheel,'rock','#ffe88a',0,0,.31,.45,.45,.46);
  const mine=bakedMesh(pieces), rotor=bakedMesh(wheel);
  rotor.position.set(0,4.24,2.18);
  const rock=bakedMesh(mound);
  group.add(rock,mine,rotor);group.scale.setScalar(.81);
  return {group,mine,rotor,rock};
}

// The gilt eastern edge is the leading rank, closest to the castle.
function yard(p,{x,z},index){
  const w=YARD_WIDTH,h=YARD_DEPTH,trim=COLORS[index];
  part(p,'box','#524e44',x,-.09,z,w+1.3,.22,h+1.3);
  // One continuous drill yard. The optional guide is painted by the editor.
  part(p,'box','#284344',x,.005,z,w,.09,h);
  for(const d of [-1,1]){
    part(p,'box','#97825a',x,.062,z+d*(h/2-.26),w-.44,.015,.055);
    part(p,'box',d>0?gold:'#97825a',x+d*(w/2-.26),.062,z,.06,.015,h-.44);
  }
  for(let j=0;j<FILES;j++){
    const a=previewPosition(index,j*RANKS+RANKS-1);
    for(const d of [-1,1])part(p,'box',gold,x+w/2+1.12,.11,a.z+d*.39,.24,.14,1.16,0,-d*.82);
  }
  for(const d of [-1,1]){
    part(p,'box',trim,x,.09,z+d*(h/2+.18),w+.5,.14,.24);
    part(p,'box',d>0?gold:trim,x+d*(w/2+.18),.09,z,.24,.14,h+.5);
    for(const e of [-1,1]){
      const px=x+d*(w/2+.38),pz=z+e*(h/2+.38);
      part(p,'box','#9a9279',px,.32,pz,.86,.7,.86);
      part(p,'pyramid',gold,px,.86,pz,1.3,.54,1.3,0,.785);
      if(e>0)continue;
      part(p,'cylinder',oak,px,2.1,pz,.14,3.3,.14);
      part(p,'sphere',gold,px,3.84,pz,.31,.31,.31);
      part(p,'box',trim,px+d*.68,2.85,pz,1.35,1.18,.14);
      part(p,'box','#24354c',px+d*.68,2.85,pz+.08,.52,.52,.06,0,0,.785);
    }
  }
}

function landscape(world,scene,table,frontier,camps){
  stoneBridge(scene,world);
  // Group nearby scenery so looking at the bridge skips the distant camps.
  const p=[];
  const leather=new THREE.CanvasTexture(table);leather.colorSpace=THREE.SRGBColorSpace;
  const top=new THREE.Mesh(new THREE.PlaneGeometry(YARD_WIDTH,YARD_DEPTH),
    new THREE.MeshBasicMaterial({map:leather,toneMapped:false}));
  top.rotation.x=-Math.PI/2;
  CAMPS.forEach((camp,i)=>{
    const frame=[];
    yard(frame,camp,i);
    const surface=top.clone();
    surface.position.set(camp.x,.081,camp.z);camps[i].add(bakedMesh(frame),surface);
  });
  for(const sign of [-1,1]){
    for(let n=0;n<160;n++){
      const x=(bridgeX+1+noise(n+213)*(KEEP_X-bridgeX-7))*(n%2?1:-1),z=sign*(bridgeZ+noise(n)*6);
      if(MINES.some(a=>Math.hypot(Math.abs(x)+a.x,z-a.z)<3))continue;
      for(let k=0;k<3;k++)part(p,'cone',k===1?'#859553':'#527c46',x+k*.14,.2,z,.2,.48+noise(n*k+15)*.6,.19,0,n,.38-k*.36);
      if(n%3===0)part(p,'sphere',n%4?'#ffca6d':'#e2bbfc',x,.49,z,.28,.27,.29);
    }
    for(let n=0;bridgeX+.5+n*.87<KEEP_X-4;n++){
      const x=(bridgeX+.5+n*.87)*sign;
      for(const z of [-bridgeZ+.4,bridgeZ-.4])part(p,'box',n%3?'#a59578':'#b8aa85',x,-.03,z+noise(n)*.24,.72,.21,.48,0,noise(n)*.35);
    }
    for(const bank of [-1,1]){
      const x=sign*(bridgeX+.7),z=bank*(bridgeZ+.5);
      part(p,'cylinder','#574231',x,2.15,z,.14,4.35,.14);
      part(p,'cone',gold,x,4.56,z,.41,.85,.41);
      part(p,'box',sign<0?'#1e588e':'#942634',x+sign*.63,3.18,z,1.26,1.8,.1);
      part(p,'box',gold,x+sign*.65,3.24,z+.06,.56,.56,.06,0,0,.79);
      for(const y of [2.36,4.07])part(p,'box',gold,x+sign*.63,y,z,1.36,.09,.13);
    }
    for(const x of [-bridgeX*.75,bridgeX*.75]){
      const z=(bridgeZ+.37)*sign;
      part(p,'cylinder','#51473f',x,1.54,z,.58,.72,.58);
      part(p,'taper','#d5a056',x,1.98,z,.92,.65,.92,Math.PI);
      part(p,'cone','#ff9e22',x,2.64,z,.68,1.22,.68);
      part(p,'cone','#ffe7a3',x,2.5,z+.16,.47,.91,.47,0,0,-.23);
    }
  }
  const fires=fortifications(p,frontier);
  const districts=new Map();
  for(const piece of p){
    const key=Math.floor(piece.x/40)+','+Math.floor(piece.z/40);
    if(!districts.has(key))districts.set(key,[]);
    districts.get(key).push(piece);
  }
  for(const district of districts.values())scene.add(bakedMesh(district));
  const animate=world.animate;
  world.animate=(time,control)=>{
    animate(time,control);
    world.water.material.color.setHSL(.51,.16,.88+.014*Math.sin(time*.9));
  };
  return fires;
}

// Camp models use separate IDs and never enter targeting or saved state.
export class WarField extends Battlefield {
  constructor(container,handlers){
    // At maximum zoom-out both armies and all allied camp previews can be on screen.
    const maxVisible=2*TEAM_LIMIT+CAMPS.length*CAPACITY;
    super(container,{...handlers,bridgeX,bridgeZ,maxVisible,livery:handlers.frontier?localLivery:null,paintTerrain:false,reserveGround:(x,z,r)=>
      ((handlers.frontier?Math.abs(x):-x)>100-r&&Math.abs(z)<(handlers.frontier?90:51)+r)||
      Math.abs(x)<KEEP_X+7&&Math.abs(z)<battlefieldZ+1+r});
    this.minWidth=20;this.maxWidth=410;this.panLimit=154;this.panDepth=52;
    this.frontier=!!handlers.frontier;
    this.sites=this.frontier?{...estate,village}:works;
    if(this.frontier){
      this.panLimit=Math.abs(ESTATE_X)+ESTATE_WIDTH/2;
      this.panDepth=ESTATE_DEPTH*1.5;
      this.maxWidth=610;
    }
    this.combatText=new CombatText();
    this.lessonPoses=new Map();
    this.clock=0;this.dust=[];this.cameraTarget=null;
    this.table=document.createElement('canvas');
    this.projection=new THREE.Vector3();
    this.fx=document.createElement('canvas');this.fx.className='atmosphere';this.fx.setAttribute('aria-hidden','true');
    container.appendChild(this.fx);this.ink=this.fx.getContext('2d');
    this.aftermath=new Aftermath(this.fallback?null:this.scene);
    this.clashes=new Clashes();
    if(this.frontier){
      this.objectiveArt=new ObjectiveArt(this.fallback?null:this.scene);
      this.townWorks=new TownWorks(this.fallback?null:this.scene);
      this.weather=weatherAt(0);
    }
    if(this.fallback){this._paintCrossing=canvasCrossing();return;}
    this.troopBatches=new TroopBatches(this.scene,this.unitGroup);
    this.impactBatches=new ImpactBatches(this.effectGroup);
    this.scene.fog.color.set('#68717c');
    this.sun.color.set('#ffcf93'); this.sun.intensity=2.42;
    this.sun.position.set(-122,136,76);this.sun.shadow.radius=3;
    Object.assign(this.sun.shadow.camera,{left:-136,right:136,top:151,bottom:-151,far:326});
    if(this.frontier)Object.assign(this.sun.shadow.camera,{left:-205,right:205,top:198,bottom:-198,far:400});
    this.sun.shadow.camera.updateProjectionMatrix();
    // The sun and terrain are fixed. Rebuild the shadow map only when a
    // building changes. Moving troops use the existing contact shadows.
    this.sun.shadow.autoUpdate=false;
    this.sun.shadow.needsUpdate=true;
    this.buildings=[];
    this.renderer.toneMappingExposure=1.05;
    this.scene.children.find(x=>x.isHemisphereLight)?.color.set('#a7bfeb');
    const rim = new THREE.DirectionalLight('#8fc8ff',.98);rim.position.set(10,15,-33);this.scene.add(rim);
    if(this.frontier)this.daylight=valleyLights(this,rim);
    const homes=this.frontier?estates:CAMPS;
    this.camps=homes.map(()=>new THREE.Group());
    this.scene.add(...this.camps);
    this.fires=landscape(this.world,this.scene,this.table,this.frontier,this.camps);
    this.seal=crossing(this.scene,this.world);
    this.bases=homes.map((camp,i)=>settlement(this.camps[i],camp,COLORS[i],this.sites));
    if(this.frontier){
      this.harvest=homesteads(this.scene,shaft,COLORS);
      return;
    }
    this.shafts=CAMPS.flatMap((camp,i)=>MINES.map(site=>{
      const model=shaft();model.group.position.set(site.x,0,camp.z+site.z);
      model.group.scale.setScalar(1.14);this.camps[i].add(model.group);return model;
    }));
  }
  resize(){
    const w=this.viewWidth,h=this.viewHeight;
    super.resize();
    // The roster can reflow after the first frame. Refit only on a change
    // to the playable area, leaving wheel, pinch and graphics changes alone.
    if(this.frontier&&this.baseOnly&&!this.cameraTarget&&(w!==this.viewWidth||h!==this.viewHeight)){
      this.view(true,true,false,0,true);
    }
  }
  _updateCamera(){
    if(!this.camera)return;
    this._clearHover();
    this.tilt=this.cameraTarget?.tilt??this.cameraTilt(this.width);
    this.camera.position.set(this.center.x,74-this.tilt*11,this.center.z+63+this.tilt*11);
    this.camera.lookAt(this.center.x,0,this.center.z);this.camera.updateMatrixWorld();
    this.barRight.set(1,0,0);
  }
  cameraTilt(width){
    return this.editing||this.overview?0:1-ease((width-32)/32);
  }
  project(x,z,y=0){
    if(this.fallback){
      const p=this._fallbackProject(x,z);p.y-=y*this.viewWidth/this.width*.64;return p;
    }
    const v=this.projection.set(x,y,z).project(this.camera);
    return {x:(v.x+1)*this.viewWidth/2,y:(1-v.y)*this.viewHeight/2};
  }
  get townWidth(){
    return Math.max(ESTATE_WIDTH,41*this.viewWidth/Math.max(this.viewHeight,1));
  }
  view(editing,immediate=false,overview=false,x=0,baseOnly=false){
    this.following=false;
    this.editing=editing;
    this.overview=overview;
    const narrow=this.viewWidth<700;
    const ratio=this.viewWidth/Math.max(this.viewHeight,1);
    this.baseOnly=editing&&baseOnly;
    this.split=this.frontier||this.viewWidth<=960||ratio<1.85;
    const wide=Math.min(this.maxWidth,this.frontier?Math.max(478,ratio*148):Math.max(270,ratio*85));
    if(editing){
      const single=baseOnly||this.split;
      // Reserve a rail above and below the yard for the title and tools.
      const phone=phoneShape();
      const rails=phone==='wide'?44:phone?154:this.viewWidth<560?Math.min(140,Math.max(132,this.viewHeight*.4)):this.viewHeight<270?86:106;
      const height=baseOnly?27:Math.max(22.6,YARD_DEPTH*.77*this.viewHeight/Math.max(96,this.viewHeight-rails));
      // Sideways phones keep the views and tools beside the yard.
      const least=phone==='wide'?YARD_WIDTH*this.viewWidth/Math.max(150,this.viewWidth-218):phone?24.3:26;
      const width=Math.max(single?baseOnly?29:least:58,ratio*height);
      // The view tabs above a phone's yard are taller than the tools below it.
      const drop=!baseOnly&&(phone||this.viewWidth<560)?-(phone==='wide'?12:phone?17:15)*width/(.77*this.viewWidth):0;
      this.cameraTarget={x:baseOnly?this.sites.hall.x:this.split?CAMPS[0].x:-128.6,z:drop,width};
      if(this.frontier&&baseOnly)this.cameraTarget={x:ESTATE_X,z:-.65,width:this.townWidth};
    }else{
      // Fit both wings plus headroom for health bars even on wide screens.
      const height=2*bridgeZ*.76+7;
      const width=overview?wide:Math.max(narrow?32:40,ratio*height);
      this.cameraTarget={x:overview&&!this.frontier?-28:x,z:overview?0:-.8,width};
    }
    if(immediate||this.reducedMotion)this.fly(1);
  }
  follow(s){
    this.view(false,false,false);
    this.following=true;
    this.followX=null;
    this.track(s,1);
  }
  track(s,dt){
    // Stay with the front rather than jumping back to the keep on each wave.
    let front=null,foe=null;
    for(const unit of s.units){
      if(unit.hp<=0||unit.rosterId==='plan')continue;
      if(unit.team==='player'){
        if(!front||front.x<unit.x)front=unit;
      }else if(!foe||foe.x>unit.x)foe=unit;
    }
    const lead=front||foe;
    if(!lead)return;
    // Frame both front lines on contact and retain the rear ranks on a march.
    let x=lead.x+(front?1:-1)*Math.min(3,this.width*.085);
    if(front&&foe){
      const gap=foe.x-front.x;
      const contact=ease((26-gap)/16)*ease((gap+18)/12);
      x=lerp(x,(front.x+foe.x)/2,contact);
    }
    // Filter leader changes before moving the camera. A single casualty
    // shouldn't whip the view back to a different wave.
    this.followX=lerp(this.followX??x,x,1-Math.exp(-10*dt));
    if(this.cameraTarget){
      this.cameraTarget.x=this.followX;
      return;
    }
    const gap=this.followX-this.center.x;
    const step=1-Math.exp(-9*dt);
    this.center.x+=gap*step;
    this._updateCamera();
  }
  focus(x,z){
    this.following=false;this.cameraTarget=null;
    super.focus(x,z);
  }
  fly(dt){
    const target=this.cameraTarget;if(!target)return;
    // Interpolate from a fixed start even when the destination keeps moving.
    // Ease the zoom and pitch together when returning from a close-up.
    const start=target.start??={x:this.center.x,z:this.center.z,width:this.width,tilt:this.tilt??0,elapsed:0};
    start.elapsed+=dt;
    const k=this.reducedMotion?1:THREE.MathUtils.smootherstep(start.elapsed,0,.36);
    this.center.set(lerp(start.x,target.x,k),0,lerp(start.z,target.z,k));
    this.width=lerp(start.width,target.width,k);
    target.tilt=lerp(start.tilt,this.cameraTilt(target.width),k);
    if(k===1)this.cameraTarget=null;
    if(this.fallback)return;
    const h=this.width*this.viewHeight/this.viewWidth;
    Object.assign(this.camera,{left:-this.width/2,right:this.width/2,top:h/2,bottom:-h/2});
    this.camera.updateProjectionMatrix();this._updateCamera();
  }
  _paintGroundEffects(){
    this.aftermath.scars.update(this.aftermath.time,this);
    this.objectiveArt?.paintFloor(this);
  }
  _renderFallback(state){
    // Draw the practice troops at board scale, separate from live fighters.
    super._renderFallback({...state,units:state.units.filter(u=>u.rosterId!=='plan')});
    this.fallbackUnits=state.units;
    const c=this.ctx,k=this.viewWidth/this.width;
    if(this.frontier)paintHomesteads(this,state,COLORS,shaft);
    for(const [i,camp] of CAMPS.entries()){
      if(i>=teamSize(state))continue;
      const l=state.muster.leaders[i],p=this.project(camp.x,camp.z);
      c.save();c.translate(p.x,p.y);c.scale(k,.75*k);
      c.drawImage(this.table,-YARD_WIDTH/2,-YARD_DEPTH/2,YARD_WIDTH,YARD_DEPTH);
      c.lineWidth=.15;c.strokeStyle=COLORS[i];
      c.strokeRect(-YARD_WIDTH/2,-YARD_DEPTH/2,YARD_WIDTH,YARD_DEPTH);
      if(!this.frontier)for(const [name,site] of Object.entries(works)){
        const mine=name.startsWith('mine'),active=mine?l.mines[Number(name.at(-1))]:l.keep>=({hall:1,armory:2,academy:3})[name];
        c.save();c.translate(site.x-camp.x,site.z);
        c.fillStyle='#413633';c.fillRect(-2.6,-2.1,5.2,4.2);
        if(active){
          c.fillStyle='#b1a68c';c.fillRect(-2,-1,4,2.8);
          c.fillStyle='#302b25';c.fillRect(-.56,.1,1.12,1.75);
        }
        c.fillStyle=mine?gold:!active?'#857f79':name==='hall'?COLORS[i]:name==='armory'?'#cc542e':'#8b70b5';
        c.beginPath();c.moveTo(-2.7,-.37);c.lineTo(0,-3.6);c.lineTo(2.7,-.37);c.fill();
        c.restore();
      }
      c.restore();
    }
    for(const u of state.units)if(u.rosterId==='plan'){
      if(this.tokens&&this.editing&&u.commander===0)continue;
      const p=this.project(u.x,u.z+.26);
      this.paintFigure(c,UNIT_MAP[u.unitId],u,p,k*.66,this.time,this.reducedMotion);
    }
  }
  _pickUnit(event){
    // Keep precise model hits. On a tap between limbs or on a health bar,
    // use the nearest figure at its rendered (interpolated) position.
    if(!this.fallback){
      const hit=super._pickUnit(event);
      if(hit||event.type!=='pointerup')return hit;
    }
    const rect=this.canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    const scale=this.viewWidth/this.width;
    const radius=Math.max(event.pointerType==='touch'?16:9,scale*.72);
    let best=radius,choice=null;
    const consider=(u,foot,head)=>{
      if(u.hp<=0||u.action==='dead')return;
      const dy=y-(head.y+foot.y)/2;
      const score=Math.hypot(x-foot.x,Math.max(0,Math.abs(dy)-(foot.y-head.y)/2))+.2*Math.abs(dy);
      if(score<best){best=score;choice=u;}
    };
    if(this.fallback){
      for(const u of this.fallbackUnits||[]){
        const p=this.project(u.x,u.z);
        consider(u,p,{y:p.y-Math.max(12,scale*1.6)});
      }
    }else{
      for(const {position:p,userData} of this.units.values()){
        const u=userData.unit;
        const h=shownHeight(userData);
        consider(u,this.project(p.x,p.z,p.y),this.project(p.x,p.z,p.y+h+.25));
      }
    }
    return choice;
  }
  _visibleUnits(s){
    // Live fighters stay in the motion tracker for follow, audio and deaths.
    // Yard previews are purely visual and can be skipped before interpolation.
    if(!this.cameraTarget&&Math.abs(this.center.x-CAMPS[0].x)>this.width/2+YARD_WIDTH/2+6)return s.units;
    const units=s.units.slice();
    for(let i=0;i<teamSize(s);i++){
      if(!this.cameraTarget&&Math.abs(this.center.z-CAMPS[i].z)>this.width*this.viewHeight/this.viewWidth*.8+YARD_DEPTH/2+12)continue;
      const slots=s.muster.leaders[i].slots;
      slots.forEach((p,j)=>{
        if(!p)return;
        units.push({id:'plan-'+i+'-'+j,team:'player',commander:i,slot:j,unitId:p.id,siegeKit:p.siegeKit,...previewPosition(i,j,p),
          ...(UNIT_MAP[p.id].hero?{heroStage:nextHeroStage(heroBearer(s.muster.leaders[i],p.id)||s.muster.leaders[i]),hero:true}:{}),
          action:'idle',hp:1,maxHp:1,heading:Math.PI/2,rosterId:'plan',shield:marchShield(s.muster.leaders[i],j),rank:p.rank,branch:p.branch});
      });
    }
    return units;
  }
  _unitAppearance(u){
    return u.prize==='titan'?titanAppearance:undefined;
  }
  _equipUnit(root,u){
    if(u.prize==='titan'){titanAppearance.prepareFigure(root);return;}
    equip(root,u);
    if(this.frontier)localLivery.dressFighter(root,localLivery.uniform(u));
  }
  _syncUnits(visible){
    // onFrame has now resolved the camera. Leave enough room for the tallest
    // flyers, shadows and swinging weapons to cross either screen edge.
    const dx=this.width/2+7,dz=this.width*this.viewHeight/this.viewWidth*.8+14;
    visible=visible.filter(u=>Math.abs(u.x-this.center.x)<=dx&&Math.abs(u.z-this.center.z)<=dz);
    // Hysteresis avoids rebuilding distant rigs repeatedly at a zoom boundary.
    const scale=this.viewWidth/this.width, tier=this.budget?.tier??3;
    const dense=visible.length>=(this.compactUnits?32:48);
    const threshold=tier===0?26:tier===1?16:8;
    const distant=tier<3&&scale<(tier===0?14:7)+(this.compactUnits==='distant'?1:0);
    this.compactUnits=distant?'distant':scale<threshold+(this.compactUnits?1:0)||(tier<3&&dense&&scale<28);
    super._syncUnits(visible);
    const color=new THREE.Color();let index=0;
    for(const u of visible){
      const root=this.units.get(u.id);if(!root||u.hp<=0||u.action==='dead')continue;
      this.teamRings.setColorAt(index++,color.set(teamColor(u.commander)));
      if(!this.reducedMotion&&!u.stunTime&&!u.summonedBy&&!u.siegeKit){
        const lesson=this.lessonPoses.get(u.id);
        if(lesson!==undefined&&!u.castAt){
          // Follow-ups use a shorter gesture driven only by the release cue.
          specialPose(root,(this.time-lesson)*1.8-.4);
        }else{
          const at=u.castAt||u.specialReady-cooldownOf(SPECIALS[u.unitId].seconds,veteran(u.unitId,u.branch));
          if(at>0)specialPose(root,this.time-at);
        }
      }
      const {type}=root.userData;
      if(u.rosterId==='plan'){
        root.visible=!(this.tokens&&this.editing&&u.commander===0);
        // Keep silhouettes inside the selectable rank, even for airborne troops.
        root.scale.multiplyScalar(planScale(root.userData));
        root.position.z+=.08;
        if(type==='flying')root.position.y=.4;
      }else if(this.viewWidth<700)root.scale.multiplyScalar(1.1);
    }
    this.troopBatches.sync();
  }
  _flagInView(group){
    const {12:x,14:z}=group.matrixWorld.elements;
    return Math.abs(x-this.center.x)<this.width/2+12&&
      Math.abs(z-this.center.z)<this.width*this.viewHeight/this.viewWidth*.8+24;
  }
  _effectInView(f){
    // Don't allocate spell meshes for a fight across the map. Check the
    // whole path so incoming shots and beams can start outside the camera.
    // Contacts, sound and the simulation still receive every event.
    const {x,z}=this.center,dx=this.width/2+10,dz=this.width*this.viewHeight/this.viewWidth*.8+20;
    const tx=f.tx??f.x,tz=f.tz??f.z;
    return Math.min(f.x,tx)<=x+dx&&Math.max(f.x,tx)>=x-dx&&
      Math.min(f.z,tz)<=z+dz&&Math.max(f.z,tz)>=z-dz;
  }
  onFrame(frame){
    if(frame.reset)this.dust.length=0;
    // Track interpolated fighters on the same frame as their rings and bars.
    if(this.following)this.track(frame,this.viewDelta);
    this.fly(this.viewDelta);
    this.world?.setDistant?.(this.viewWidth/this.width<6);
    this.objectiveArt?.sync(this);
    this.harvest?.(this,this.renderedState);
    if(this.frontier){
      weatherAt(frame.time,this.reducedMotion,this.weather);
      this.daylight?.(this.weather);
      this.siege=siegeMask(frame.structures);
      const wear=wearKey(this.renderedState);
      if(wear!==this.wear){
        this.roadWear=roadWear(this.renderedState);
        this.wear=wear;
      }
    }
    const cues=this.contacts.read(frame,frame.time,this.audioEvents);
    this.audioEvents=[];
    this.cues=cues.sounds;
    this.casts=this.casts.filter(f=>frame.time-f.at<castLife(f));
    this.lessonPoses.clear();
    for(const f of this.casts){
      if(f.at>frame.time+.00001)continue;
      if(f.lesson)this.lessonPoses.set(f.sourceId,f.at);
      if(f.played)continue;
      f.played=true;
      this.aftermath.mark(groundMarks(f));
      this.cues.unshift({kind:'signature',unitId:f.unitId,x:f.source.x,z:f.source.z,tier:f.tier,lesson:f.lesson});
    }
    this.combatText.update(frame,this.casts,!this.reducedMotion&&!this.editing&&this.width<99);
    this.clashes.advance(this,frame,cues.hits);
    this.aftermath.advance(this,cues.hits,frame.delta);
  }
  glow(x,z,y,color,size,alpha){
    const p=this.project(x,z,y),c=this.ink;
    if(p.x<-size||p.x>this.viewWidth+size||p.y<-size||p.y>this.viewHeight+size)return;
    c.globalAlpha=alpha;c.drawImage(lamp(color),p.x-size,p.y-size,size*2,size*2);
  }
  ambient(s,dt,owner){
    const c=this.ink,w=this.viewWidth,h=this.viewHeight,t=this.reducedMotion?0:this.clock,scale=w/this.width;
    const lean=this.quality==='low';
    if(this.fx.width!==w||this.fx.height!==h){this.fx.width=w;this.fx.height=h;}
    c.clearRect(0,0,w,h);
    // Fade into the shadow of the forest beyond its outermost trees. On a
    // tall phone a full view of the valley exposes land past the camera.
    for(const sign of [-1,1]){
      const edge=this.frontier?ESTATE_DEPTH*1.5:51;
      const start=this.project(0,edge*sign).y,end=this.project(0,(edge+35)*sign).y;
      if(sign<0?start<=0:start>=h)continue;
      const mist=c.createLinearGradient(0,start,0,end);
      mist.addColorStop(0,'#0b212600');mist.addColorStop(.5,'#0b2126b3');mist.addColorStop(1,'#0a1b22');
      c.fillStyle=mist;c.fillRect(0,start,w,sign<0?-start:h-start);
    }
    if(this.frontier)paintWeather(this,scale);
    drawSiege(this,s.structures,this.weather?.time??t,scale);
    c.save();c.globalCompositeOperation='lighter';
    const light=this.weather?.lamps||0;
    if(this.frontier)lightEstates(this,s,scale);
    if(this.frontier&&this.baseOnly&&scale>=3&&Math.abs(this.center.x-ESTATE_X)<ESTATE_WIDTH/2){
      lightTown(this,s.muster.leaders[0],scale);
    }
    for(const f of this.fires||[]){
      if(Math.abs(f.x-this.center.x)>this.width*.55+2)continue;
      if(light>.02&&!lean)this.glow(f.x,f.z,.1,'#fa7215',scale*4,.28*light);
      this.glow(f.x,f.z,2.43,'#ff801d',scale*(1.9+light),.53+Math.sin(t*10+f.x+f.z)*.11);
      if(lean||scale<7||this.reducedMotion)continue;
      for(let j=0;j<5;j++){
        const a=(t*.63+j*.2+noise(f.x*f.z+j))%1;
        this.glow(f.x+Math.cos(f.z+j*5+a*2)*.46+a*.53,f.z,2.65+a*1.96,'#ff9c33',scale*.1,1-a);
      }
    }
    if(!lean&&Math.abs(this.center.x)<this.width/2+riverX)for(let n=0;n<120;n++){
      const z=(n*3.27+t*.71)%90-45;
      if(Math.abs(z)<bridgeZ+1)continue;
      const p=this.project((noise(n+46)*2-1)*(riverX-.5),z);
      c.fillStyle='#c1ffff';c.globalAlpha=.13+.11*Math.sin(n+t*2);
      c.fillRect(p.x,p.y,(.2+noise(n+9)*.6)*scale,1.2);
    }
    for(const x of [-bridgeX*.75,bridgeX*.75])for(const z of lamps){
      if(light>.02)this.glow(x,z,.38,'#ff7314',scale*4.7,.27*light);
      this.glow(x,z,2.45,'#ff832d',scale*(1.35+light),.52+Math.sin(t*11+x+z)*.1);
    }
    this.glow(0,-bridgeZ-3.6,2.3,owner<0?'#ff4b44':owner>0?'#4acafc':'#e1bc75',scale*1.7,.48);
    for(const [i,camp] of (this.frontier?estates:CAMPS).entries()){
      if(i%3>=teamSize(s))continue;
      const {keep,mines}=s.muster.leaders[i];
      if(!this.frontier)for(const [j,site] of MINES.entries()){
        const level=mines[j],x=site.x,z=camp.z+site.z;
        this.glow(x,z+1.15,.85,gold,scale*(level?1.6:.95),.42+.1*Math.sin(t*3));
        if(level)for(let k=0;k<4;k++){
          const a=(t*.6+k*.25)%1;
          this.glow(x+Math.sin(k*13+a)*.86,z,1.5+a*2.1,gold,4,Math.sin(a*Math.PI));
        }
      }
      const {armory,academy}=this.sites;
      const sign=camp.x>0?-1:1;
      if(keep>=2)this.glow(sign*armory.x,camp.z+armory.z+2.4,1.52,'#ff7414',scale*1.8,.55+.13*Math.sin(t*9));
      if(keep>=3)this.glow(sign*academy.x,camp.z+academy.z,this.frontier?7.33:5.73,'#68afff',scale*2,.45+.18*Math.sin(t*3));
    }
    // A light puff at toe-off, using the articulated foot after rendering.
    // Keep it at the contact point as the formation moves on.
    if(this.reducedMotion)this.dust.length=0;
    if(!lean&&!this.reducedMotion&&dt>0&&scale>7&&!(this.weather?.rain>.3))for(const u of s.units){
      if(this.dust.length>=96)break;
      if(u.hp<=0||Math.abs(u.x-this.center.x)>this.width*.55)continue;
      const data=this.units.get(u.id)?.userData;
      const foot=data?.pushOff?.matrixWorld.elements;
      if(!foot)continue;
      this.dust.push({x:foot[12],y:foot[13],z:foot[14],born:this.time,
        size:((data.heavy||data.limbs.horse) ? .52 : .36)*(.9+.2*noise(t+u.z))});
    }
    this.dust=this.dust.filter(e=>this.time-e.born<.43);
    for(const e of this.dust){
      const progress=(this.time-e.born)/.43;
      const pt=this.project(e.x,e.z,e.y+progress*.25);
      c.fillStyle='#e7c68c';c.globalAlpha=ease(progress/.13)*(1-progress)**2*.21;
      const radius=(progress+.35)*scale*e.size;
      c.beginPath();c.ellipse(pt.x,pt.y,radius,radius*.68,0,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  // Only the inspected fighter gets an aim line. Ignore distant march goals
  // and use the displayed poses so the marker stays attached during a pause.
  markTarget(u){
    const id=u.attackPose?.targetId??u.targetId;
    if(!id||u.stunTime||this.editing||this.overview||u.rosterId==='plan')return;
    const found=this.renderedState.units.find(v=>v.id===id)??this.renderedState.structures.find(v=>v.id===id);
    const target=found?.kind==='gate'?{...found,z:u.z}:found;
    if(!target||target.hp<=0||target.team===u.team||Math.hypot(target.x-u.x,target.z-u.z)>getAttackReach(u,target)+.5)return;
    const aim=v=>{
      const root=this.units.get(v.id);
      const height=root?root.position.y+root.userData.height*.53:
        v.kind==='castle'?4:v.kind==='tower'?2.4:UNIT_MAP[v.unitId]?.role==='flying'?5:1.2;
      return this.project(v.x,v.z,height);
    };
    const a=aim(u),b=aim(target);
    if([a,b].some(p=>p.x<0||p.x>this.viewWidth||p.y<0||p.y>this.viewHeight))return;
    const c=this.ink,r=Math.max(7,Math.min(17,this.viewWidth/this.width*.78));
    const dx=a.x-b.x,dy=a.y-b.y,len=Math.hypot(dx,dy);
    const accent=target.team==='enemy'?'#ffb292':'#8aeaff';
    const stroke=(width,color)=>{
      c.lineWidth=width+3;c.strokeStyle='#150b0bf0';c.stroke();
      c.lineWidth=width;c.strokeStyle=color;c.stroke();
    };
    c.save();c.translate(b.x,b.y);c.lineCap='round';c.lineJoin='round';
    if(len>2*r+6){
      c.setLineDash([5,6]);c.beginPath();
      c.moveTo(dx*(r+3)/len,dy*(r+3)/len);c.lineTo(dx*(1-r/len),dy*(1-r/len));
      stroke(2,'#ffe298');c.setLineDash([]);
    }
    c.beginPath();
    for(let i=0;i<4;i++){
      c.moveTo(-r*.32,-r*.73);c.lineTo(0,-r);c.lineTo(r*.32,-r*.73);
      c.rotate(Math.PI/2);
    }
    stroke(2.4,accent);c.restore();
  }
  heroLevels(s){
    const c=this.ink,now=performance.now();
    const calm=this.reducedMotion;
    // Remember each commander's last level. A lower one means a new match.
    const rises=this.heroRises??=new Map();
    if(rises.seed!==s.muster.seed){rises.clear();rises.seed=s.muster.seed;}
    for(const [i,l] of s.muster.leaders.entries())for(const h of heroesOf(l)){
      if(h.heroXp===undefined)continue;
      const key=i+h.heroChoice,{level}=xpProgress(h),seen=rises.get(key);
      if(!seen||seen.level!==level)rises.set(key,{level,at:seen&&level>seen.level?now:-Infinity});
    }
    c.save();
    c.font='bold 12px Georgia,serif';c.textAlign='center';c.textBaseline='middle';
    for(const u of this.renderedState.units){
      if(!u.heroStage||u.hp<=0||u.action==='dead'||(this.editing&&u.rosterId==='plan'))continue;
      const l=heroBearer(s.muster.leaders[u.commander],u.unitId);
      if(l?.heroXp===undefined)continue;
      const root=this.units?.get(u.id);
      if(!this.fallback&&!root?.visible)continue;
      const p=root?this.project(root.position.x,root.position.z,root.position.y+shownHeight(root.userData)+.25):
        this.project(u.x,u.z,2.75);
      const x=Math.round(p.x),y=Math.round(p.y)-17-(this.selected===u.id?14:0);
      if(x<-16||x>this.viewWidth+16||y<-16||y>this.viewHeight+16)continue;
      const {level,progress}=xpProgress(l),age=(now-rises.get(u.commander+u.unitId).at)/1800;
      if(age<1)this.levelUp(c,root?this.project(root.position.x,root.position.z,root.position.y):this.project(u.x,u.z,0),y,age,u.commander===0?level:0,calm);
      c.beginPath();c.arc(x,y,9,0,Math.PI*2);
      c.lineWidth=3;c.strokeStyle='#100c12';c.stroke();
      c.fillStyle='#151520';c.fill();
      c.lineWidth=1.5;c.strokeStyle=u.team==='enemy'?'#ff8062':u.commander?'#70dcff':'#ffdf86';c.stroke();
      c.fillStyle='#fff1c1';c.fillText(level,x,y+1);
      c.fillStyle='#100d1a';c.fillRect(x-13,y+8,26,5);
      c.fillStyle='#b799ff';c.fillRect(x-12,y+9,Math.round(24*progress),3);
      // An unspent point stays marked on the hero itself.
      if(u.commander===0&&points(l)>0){
        const beat=calm?0:Math.sin(now/190)*1.4;
        c.beginPath();c.arc(x+20,y,8.5+beat,0,Math.PI*2);
        c.fillStyle='#74c228';c.fill();c.lineWidth=2;c.strokeStyle='#12200a';c.stroke();
        c.fillStyle='#fffbd6';c.fillRect(x+15,y-1.5,10,3);c.fillRect(x+18.5,y-5,3,10);
      }
    }
    c.restore();
  }
  // A golden pillar, rising motes and a ring at the feet as a hero levels.
  levelUp(c,foot,top,age,level,calm){
    const x=foot.x,fade=Math.min(1,(1-age)*1.8),tall=Math.max(60,foot.y-top+34);
    c.save();
    if(!calm){
      c.globalCompositeOperation='lighter';
      const wide=26*(1-.45*age),glow=c.createLinearGradient(0,foot.y,0,foot.y-tall);
      glow.addColorStop(0,'rgba(255,205,80,'+.75*fade+')');glow.addColorStop(1,'rgba(255,235,150,0)');
      c.fillStyle=glow;c.fillRect(x-wide,foot.y-tall,wide*2,tall);
      c.lineWidth=3;c.strokeStyle='rgba(255,222,120,'+fade+')';
      c.beginPath();c.ellipse(x,foot.y,16+48*age,(16+48*age)*.42,0,0,Math.PI*2);c.stroke();
      for(let i=0;i<9;i++){
        const rise=(age*1.7+i/9)%1,turn=i*2.4+age*7;
        c.fillStyle='rgba(255,241,170,'+fade*(1-rise)+')';
        c.beginPath();c.arc(x+Math.cos(turn)*wide,foot.y-rise*tall,2.4,0,Math.PI*2);c.fill();
      }
    }
    if(level){
      c.globalCompositeOperation='source-over';c.globalAlpha=fade;
      c.font='bold 19px Georgia,serif';c.lineWidth=4;c.strokeStyle='#1b0f04';c.fillStyle='#ffe27a';
      const y=top-26-(calm?0:16*age);
      c.strokeText('Level '+level+'!',x,y);c.fillText('Level '+level+'!',x,y);
    }
    c.restore();
  }
  markSelection(){
    const root=this.units?.get(this.selected);
    const u=this.fallback?this.fallbackUnits?.find(unit=>unit.id===this.selected):root?.userData.unit;
    if(!u||u.hp<=0||u.action==='dead')return;
    this.markTarget(u);
    const p=root?this.project(root.position.x,root.position.z,root.position.y+shownHeight(root.userData)+.25)
      :this.project(u.x,u.z,2.4);
    const c=this.ink;
    c.save();
    c.translate(Math.round(p.x),Math.round(p.y)-6);
    c.beginPath();
    c.moveTo(-8,-11);c.lineTo(0,-8);c.lineTo(8,-11);c.lineTo(0,0);c.closePath();
    c.fillStyle='#ffdf77';c.strokeStyle='#231610';c.lineWidth=2;
    c.stroke();c.fill();c.restore();
  }
  applyBudget(){
    this.quality=this.budget.tier===0?'low':'high';
    this.resize();
  }
  *prepareGround(size,fieldV2=false){
    this.groundV2=fieldV2;
    // A cancelled briefing must never leave a half-painted map marked ready.
    this.sizePerSide=null;
    if(!this.tableReady){
      yield* paintTable(this.table);
      this.tableReady=true;
    }
    if(!this.camps){this.sizePerSide=size;return;}
    yield* paintRoad(this.world,this.frontier,this.budget,size,fieldV2);
    this.camps.forEach((group,i)=>group.visible=i%3<size);
    if(this.frontier&&size<3)this.woods??=reserveWoods(this.scene);
    this.woods?.forEach((group,i)=>group.visible=i+1>=size);
    this.sizePerSide=size;
    this.sun.shadow.needsUpdate=true;
  }
  // The first arrow or lightning bolt used to stop the battle while its shader
  // compiled, and the last one to fade threw the shader away again. Keep one
  // of each kind for as long as the battlefield exists.
  rehearse(){
    if(this.rehearsal)return;
    const kit=this.rehearsal=new THREE.Group();
    const shot={team:'player',x:0,z:0,tx:4,tz:0,life:.5,maxLife:1,radius:0,startedAt:0};
    for(const [unitId,phase,semanticKind] of [['archer','release','arrow'],['mage','release','bolt'],['ballista','release','siege'],
      ['mage','ability','chain'],['druid','ability','heal'],['oak','ability','root'],['shaman','ability','rally']])
      kit.add(createCombatEffect({...shot,unitId,phase,semanticKind},'high',this.groundHeight));
    for(const semanticKind of ['melee','arrow','siege'])
      this.impactBatches.add({...shot,unitId:'footman',phase:'impact',semanticKind},'high',0,false,this.groundHeight);
    this.impactBatches.begin();
    const soldier=createUnitModel('footman');
    this.troopBatches.sample(soldier);
    kit.add(soldier);
  }
  async warm(preview,current){
    let shaders;
    if(this.renderer){
      // Start shader compilation before the road so the driver and CPU can
      // work in parallel. The normal first render also covers older drivers.
      this._syncStructures(preview,true);
      this.rehearse();
      shaders=Promise.all([this.renderer.compileAsync(this.scene,this.camera),
        this.renderer.compileAsync(this.rehearsal,this.camera,this.scene),
        this.renderer.compileAsync(this.troopBatches.draws,this.camera,this.scene)]).catch(()=>{});
    }
    if(!await inSlices(this.prepareGround(teamSize(preview),!!preview.muster.fieldV2),current))return;
    if(this.renderer){
      this.renderer.initTexture(this.world.ground.material.map);
      await shaders;
    }
    await yieldToBrowser();
    if(current())this.draw(preview,0);
  }
  draw(s,dt,events=[]){
    // Direct resumes, practice, and replays can enter without a briefing.
    if(this.sizePerSide!==teamSize(s)||this.groundV2!==!!s.muster.fieldV2){
      for(const _ of this.prepareGround(teamSize(s),!!s.muster.fieldV2)){ /* finish before rendering */ }
    }
    if(this.lastState!==s){
      this.standardBearers=[];
      this.contacts=new Contacts();this.aftermath.clear();this.casts=[];this.combatText.reset();
      if(this.sun)this.sun.shadow.needsUpdate=true;
    }
    this.casts.push(...takeCasts(s));
    if(this.casts.length>96)this.casts.splice(0,this.casts.length-96);
    this.audioEvents=events;
    const delta=s.paused?0:dt;
    this.clock+=delta;
    this.viewDelta=dt;
    // Keep the camera and the formation overlay in sync during a view change.
    const bridge=bridgeState(s);
    this.contested=bridge.contested;
    this.seal?.(s.control,this.clock,bridge.contested);
    this.bases?.forEach((draw,i)=>{
      if(!this.camps[i].visible)return;
      const l=s.muster.leaders[i];draw(l.keep,this.reducedMotion?0:this.clock,this.frontier?l.faction:undefined);
      const level=this.frontier?l.faction+l.keep:l.keep*100+l.mines[0]*10+l.mines[1];
      if(this.buildings[i]!==level){
        this.buildings[i]=level;
        this.sun.shadow.needsUpdate=true;
      }
      if(this.frontier)return;
      l.mines.forEach((lv,j)=>{
        const {mine,rotor}=this.shafts[i*2+j];
        mine.visible=rotor.visible=!!lv;
        if(lv)rotor.rotation.z-=delta*(lv===2?1.9:1.12);
        rotor.scale.setScalar(lv===2?1.32:1);
      });
    });
    this.townWorks?.update(this,s,delta);
    super.render(s,s.paused?0:dt*s.speed);
    this.ambient(this.renderedState,delta,bridge.owner);
    this.townWorks?.paint(this);
    this.aftermath.draw(this);
    paintDuelGround(this,this.renderedState);
    this.objectiveArt?.paint(this);
    paintStandards(this,this.renderedState.units,COLORS,this.standardBearers);
    if(this.rangeFocus)paintRanges(this,this.rangeFocus);
    if(this.fallback){
      const c=this.ink;
      for(const u of this.fallbackUnits)if(u.rank>1&&u.hp>0){
        const p=this.project(u.x,u.z,2.35);
        c.fillStyle=u.rank===2?'#f3e5ca':u.branch===2?'#ff9561':'#8ceeff';
        c.fillRect(p.x-4,p.y-2,8,2);
        if(u.rank===3)c.fillRect(p.x-3,p.y-5,6,2);
      }
    }
    const project=p=>this.project(p.x,p.z,p.y);
    // Cull distant effects without suppressing sound. Reserve a full ranged
    // attack's reach outside the view so incoming volleys still have tails.
    const scale=this.viewWidth/this.width,compact=this.quality==='low'||scale<7;
    const dx=this.width*.5+24,dz=this.viewHeight/scale*.8+28;
    const near=p=>Math.abs(p.x-this.center.x)<=dx&&Math.abs(p.z-this.center.z)<=dz;
    this.windups(scale,project,near,compact);
    // Heroes, legends and area spells keep their full art in a crowd. The
    // rest simplify once several are already on screen, newest first.
    const shown=this.casts.filter(f=>f.at<=this.time&&near(f.source));
    const weight=f=>(f.lesson?0:2)+(CARDS[f.unitId].legendary||CARDS[f.unitId].role==='hero'?2:0)+(f.zone?1:0);
    const order=shown.map((f,i)=>({f,w:weight(f)+i/shown.length})).sort((a,b)=>b.w-a.w).slice(0,compact?10:22);
    const full=compact?0:9;
    // Paint the most important last, on top.
    for(let i=order.length-1;i>=0;i--){
      const {f}=order[i];
      paintCast(this.ink,f,this.time-f.at,scale,project,this.reducedMotion,i>=full);
    }
    this.clashes.paint(this);
    this.combatText.draw(this);
    if(s.muster.laneTraining)this.heroLevels(s);
    if(this.selected)this.markSelection();
    return this.cues;
  }
  // The picture runs a tick behind the simulation, which clears the timer as
  // it releases. Hold each wind-up to its release so a meteor is still on
  // screen when it lands. An interrupted cast takes its missile with it.
  windups(scale,project,near,compact){
    const held=this.winding??=new Map();
    if(this.reducedMotion){held.clear();return;}
    for(const u of this.lastState.units)if(u.castAt>0&&u.hp>0)held.set(u.id,{at:u.castAt,targetId:u.targetId});
    if(!held.size)return;
    const s=this.renderedState,actors=new Map([...s.structures,...s.units].map(t=>[t.id,t]));
    const live=new Map(this.lastState.units.map(u=>[u.id,u]));
    const body=u=>({x:u.x,z:u.z,y:CARDS[u.unitId]?.role==='flying'?3.9:u.kind?2.3:1.2});
    let left=compact?6:16;
    for(const [id,w] of held){
      const u=actors.get(id),k=1-(w.at-this.time)/WINDUP;
      const stopped=!live.get(id)?.castAt&&!this.casts.some(f=>f.sourceId===id&&Math.abs(f.at-w.at)<.11);
      if(!u||u.hp<=0||k>1||k<-1||stopped){held.delete(id);continue;}
      if(k<0||!left||!near(u)||!SPECIALS[u.unitId])continue;
      const target=actors.get(w.targetId);
      paintWindup(this.ink,u.unitId,k,body(u),target&&body(target),scale,project,compact);
      left--;
    }
  }
  destroy(){
    this.objectiveArt?.destroy();
    this.townWorks?.destroy();
    this.aftermath.scars.destroy();
    this.rehearsal?.children.forEach(item=>{if(item.userData.mode)disposeCombatEffect(item);});
    this.impactBatches?.destroy();
    this.troopBatches?.destroy();
    this.fx.remove();
    super.destroy();
  }
}
