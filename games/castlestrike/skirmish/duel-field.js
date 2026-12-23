import {animateUnit,createUnitModel,setHeroStage} from '../src/unit-models.js';
import {miniature} from '../src/figure-view.js';
import {bridgeArt,webglBridge,standards,terrainMesh,stoneStage} from './duel-bridge.js';
import { PILLAR_HP,intercept,VENTS,untilFlare,WARNING } from './duel-terrain.js';
import {fighterKit} from './evolution.js';
import {duelPose,duelShot} from './duel-motion.js';
import {createCamera} from './duel-camera.js';
import {createCues,parryBurst,stances,windups} from './duel-fx.js';
import {meleeStyle} from '../src/unit-animation.js';

const TAU=Math.PI*2;
const clamp=(n,b=1)=>Math.max(-b,Math.min(b,n));
const lerp=(a,b,t)=>a+(b-a)*t;
const teamColor=f=>standards[Number(f.team==='enemy')];
const gold='#ffdf89';

function circle(c,x,y,r,color,weight=0,squash=1){
  c.beginPath();c.ellipse(x,y,r,r*squash,0,0,TAU);
  if(weight){c.lineWidth=weight;c.strokeStyle=color;c.stroke();}
  else{c.fillStyle=color;c.fill();}
}
function streak(c,x,y,xx,yy,color,width){
  c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function glow(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,'transparent');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function ring(c,v,x,z,r,color,thickness=1.65){
  circle(c,v.x(x,z),v.y(x,z),v.scale*r,color,thickness,v.sin);
}
function target(c,v,p,aim,cover){
  const {scale:k,sin,layout:{X,Z}}=v;
  if(p.f.goal){
    const g=p.f.goal;
    c.setLineDash([3,5]);
    streak(c,v.x(p.x,p.z),v.y(p.x,p.z),v.x(g.x,g.z),v.y(g.x,g.z),'#bcf9feaf',1.8);c.setLineDash([]);
    ring(c,v,g.x,g.z,.337,'#9de8ff');
  }
  if(!aim||!Number.isFinite(aim.x)||!Number.isFinite(aim.z))return;
  const skill=fighterKit(p.f)?.[aim.action];
  const dx=aim.x-p.x,dz=aim.z-p.z,dist=Math.max(.001,Math.hypot(dx,dz));
  const length=skill?Math.min(dist,skill.range):dist;
  const x=clamp(p.x+dx*length/dist,X),z=clamp(p.z+dz*length/dist,Z);
  const color=skill?.color||'#a7edff',radius=skill?.radius||.43;
  c.save();
  if(skill){
    const w=2*k*v.halfWidth,h=2*k*sin*v.halfDepth;
    c.beginPath();c.rect(v.cx-w/2,v.cy-h/2,w,h);c.clip();
    c.setLineDash([6,7]);ring(c,v,p.x,p.z,skill.range,'#ffeedd91',1.2);c.setLineDash([]);
    if(['wave','bolt','dash'].includes(skill.kind)){
      // Project a lane along the entire shot, including targets past the cursor.
      const limit=skill.kind==='dash'&&cover?length:skill.range;
      const block=cover&&intercept(cover,p,dx/dist,dz/dist,limit,radius);
      const endX=p.x+dx*(block?.t??limit)/dist,endZ=p.z+dz*(block?.t??limit)/dist;
      const edgeX=dz*radius/dist,edgeZ=-dx*radius/dist;
      streak(c,v.x(p.x,p.z),v.y(p.x,p.z),v.x(endX,endZ),v.y(endX,endZ),color+'43',Math.max(2,radius*k*1.48));
      for(const side of [-1,1]){
        const sx=side*edgeX,sz=side*edgeZ;
        streak(c,v.x(p.x+sx,p.z+sz),v.y(p.x+sx,p.z+sz),
          v.x(endX+sx,endZ+sz),v.y(endX+sx,endZ+sz),color,1.3);
      }
      if(block){
        const px=v.x(endX,endZ),py=v.y(endX,endZ),half=Math.max(4,k*.25);
        for(const r of [-1,1])streak(c,px-half,py+r*half,px+half,py-r*half,'#ffac71',2.5);
      }
    }else{
      circle(c,v.x(x,z),v.y(x,z),k*radius,color+'2c',0,sin);
      ring(c,v,x,z,radius,color,2);
    }
  }
  const px=v.x(x,z),py=v.y(x,z),r=Math.max(7,k*.33);
  circle(c,px,py,r,'#0c182c',3.2,sin);circle(c,px,py,r,color,1.4,sin);
  streak(c,px-r*1.3,py,px+r*1.3,py,color,1.2);
  streak(c,px,py-r*sin*1.3,px,py+r*sin*1.3,color,1.2);
  c.restore();
}
function warning(c,v,q,partial){
  const color=q.team==='enemy'?'#ff5240':'#68daff';
  const r=q.radius*v.scale,x=v.x(q.x,q.z),y=v.y(q.x,q.z);
  const ratio=1-Math.max(0,q.life-partial)/q.maxLife;
  circle(c,x,y,r,color+'32',0,v.sin);
  circle(c,x,y,r,color,2,v.sin);circle(c,x,y,r*ratio,color+'81',2,v.sin);
  c.setLineDash([3,6]);circle(c,x,y,r*.917,'#fff6c1',1.2,v.sin);c.setLineDash([]);
}
function scenery(c,v,d,partial){
  const k=v.scale,left=untilFlare(d),warn=left<=WARNING,flare=left===0||left>59;
  for(const p of d.cover)if(p.hp){
    const x=v.x(p.x,p.z),y=v.y(p.x,p.z,stoneStage(p)===2?3.19:1.86);
    const w=Math.max(10,k*1.05);
    c.fillStyle='#171318';c.fillRect(x-w/2-1,y-1,w+2,4);
    c.fillStyle='#e9b66c';c.fillRect(x-w/2,y,w*p.hp/PILLAR_HP,2);
  }
  if(d.tick<d.start||d.winner)return;
  for(const p of VENTS){
    const x=v.x(p.x,p.z),y=v.y(p.x,p.z),r=k*p.radius;
    if(flare){
      const t=((left===0?0:64-left)+partial)/5;
      c.save();c.globalAlpha=1-t;
      glow(c,x,y,r*1.8,'#ff761f');
      for(let i=0;i<9;i++){
        const a=i*TAU/9;
        const px=x+Math.cos(a)*r*.66,py=y+Math.sin(a)*r*v.sin*.66;
        streak(c,px,py,px,py-r*(.38+t),'#ffc458',k*.19);
        streak(c,px,py,px,py-r*t,'#fff8de',k*.095);
      }
      c.restore();
    }else if(warn){
      const progress=1-(left-partial)/WARNING;
      circle(c,x,y,r,'#ff7b244a',0,v.sin);
      circle(c,x,y,r,'#ffc16e',1.7,v.sin);
      circle(c,x,y,r*progress,'#ff723d',2.4,v.sin);
      c.save();c.font='900 '+Math.max(12,Math.round(k*.74))+'px Georgia';c.textAlign='center';
      c.lineWidth=3;c.strokeStyle='#36100c';c.strokeText('!',x,y+5);
      c.fillStyle='#ffdb7f';c.fillText('!',x,y+5);c.restore();
    }else glow(c,x,y,r,'#ff77244c');
  }
}
function missiles(c,v,d,actors,partial,reduced,next){
  const k=v.scale;
  for(const s of d.shots){
    const point=duelShot(s,actors.get(s.seat).f,partial,next);
    if(!point)continue;
    const r=Math.max(3,k*s.radius),x=v.x(point.x,point.z),y=v.y(point.x,point.z,1.12);
    const a=v.portrait?Math.atan2(-s.vx*v.sin,s.vz):Math.atan2(s.vz*v.sin,s.vx);
    const length=Math.max(.01,Math.min(point.trail,Math.hypot(s.vx,s.vz)*1.32))*k;
    const color=s.color||gold;
    c.save();c.translate(x,y);c.rotate(a);
    const tail=c.createLinearGradient(-length,0,0,0);
    tail.addColorStop(0,'transparent');tail.addColorStop(1,color);
    c.fillStyle=tail;
    c.beginPath();c.moveTo(-length,0);c.lineTo(0,-r*.67);c.lineTo(0,r*.67);c.fill();
    glow(c,0,0,r*2.2,color);
    circle(c,0,0,r*.719,teamColor(s),1.59);circle(c,0,0,r*.477,'#fff8da');
    c.restore();
  }
  for(const e of d.effects){
    const t=(1-Math.max(0,e.life-partial)/e.maxLife)*(e.kind==='hit'&&d.cover?2:1);
    if(t>=1)continue;
    const x=v.x(e.x,e.z),y=v.y(e.x,e.z),color=e.color||gold;
    c.globalAlpha=Math.max(0,1-t*t);
    if(e.kind==='parry')parryBurst(c,v,e,t,reduced);
    else if(e.kind==='guard'||e.kind==='miss'){/* Shown by the guard itself and by the text. */}
    else if(e.kind==='finish'){
      const xx=v.x(e.tx,e.tz),yy=v.y(e.tx,e.tz)-k*.8;
      glow(c,xx,yy,k*(1.9-t),color);
      if(!reduced){
        streak(c,x,y-k,xx,yy,'#ffc35283',k*.58*(1-t));
        streak(c,x,y-k,xx,yy,'#fff0bd',2.2);
        streak(c,xx,yy,xx,yy-k*(2.5+t*2.1),'#ffd679aa',k*.3*(1-t));
        streak(c,xx,yy,xx,yy-k*(2.5+t*2.1),'#fff9df',2);
      }
      ring(c,v,e.tx,e.tz,.6+t*1.76,color,2);
    }else if(e.kind==='shatter'||e.kind==='chip'){
      const big=e.kind==='shatter';
      glow(c,x,y-k*.7,k*(big?1.8:.85),color);
      for(let j=0;j<(big?13:6);j++){
        const a=TAU*j/13+e.id,travel=k*(.4+t*(big?1.75:1));
        const px=x+Math.cos(a)*travel,py=y+Math.sin(a)*travel*v.sin-k*(1-t)*(1+Math.sin(t*4));
        const r=k*(big ? .21 : .1)*(1-t*.75);
        c.fillStyle=j%2?'#cca26c':'#483b45';c.fillRect(px-r,py-r,r*2,r*2);
      }
    }else if(d.cover&&e.kind==='death'){
      ring(c,v,e.x,e.z,1+t*1.4,teamColor(e),1.5);
      for(let j=0;j<12;j++){
        const a=TAU*j/12+e.id,r=k*(.6+1.2*t),h=y-k*(.75+t);
        streak(c,x+Math.cos(a)*r*.6,h+Math.sin(a)*r*.6,x+Math.cos(a)*r,h+Math.sin(a)*r,'#ffdf87',2.1);
      }
    }else if(!reduced&&e.kind==='strike'&&Math.hypot(e.tx-e.x,e.tz-e.z)<3.6){
      const actor=actors.get(e.seat);
      const style=meleeStyle(actor.f.unitId,actor.motion.attackIndex);
      const h=k*v.cos*1.18,xx=v.x(e.tx,e.tz),yy=v.y(e.tx,e.tz)-h;
      const dx=xx-x,dy=yy-y+h,reach=Math.max(1,Math.hypot(dx,dy));
      // A short tapered ribbon follows the hand beyond the hit. Hammers
      // descend, thrusts stay straight and alternating cuts cross the blade.
      const rise=style===2?-k:style*dx*k*.76/reach;
      const sweep=style===2?0:-style*dy*k*.76/reach;
      const past=1-(1-t)**3;
      const baseX=x+dx*(.32+.5*past),baseY=y-h+dy*(.32+.5*past);
      c.globalAlpha=(1-t)**2;
      c.fillStyle='#fff5cc';c.beginPath();
      c.moveTo(baseX+sweep,baseY+rise);
      c.quadraticCurveTo(xx+dx*.21,yy+dy*.21,xx-sweep*past,yy-rise*past);
      c.quadraticCurveTo(xx-dx*.17,yy-dy*.17-k*.09,baseX+sweep,baseY+rise);
      c.fill();
    }else if(e.kind==='dash'||e.kind==='strike'){
      const h=k*v.cos*.97;
      streak(c,x,y-h,v.x(e.tx,e.tz),v.y(e.tx,e.tz)-h,color+'83',k*(1-t)*.579+1);
      streak(c,x,y-h,v.x(e.tx,e.tz),v.y(e.tx,e.tz)-h,'#fff6e2',1.73);
    }else if(e.kind==='ring'||e.kind==='ward'){
      const r=e.radius||1;
      circle(c,x,y,k*r,color+'1f',0,v.sin);
      ring(c,v,e.x,e.z,r*(.57+t*.43),color,1.5+k*(1-t)*.135);
      for(let i=0;i<9;i++){
        const a=TAU*i/9;
        const px=x+k*r*Math.cos(a),py=y+k*r*Math.sin(a)*v.sin;
        streak(c,px,py,px,py-k*(1-t),color,1.25);
      }
    }else{
      const y0=y-k*(.72+(e.kind==='heal'?t:0));
      glow(c,x,y0,k*.888,color);
      for(let i=0;i<7;i++){
        const a=i*TAU/7+e.id,r=(.54+.68*t)*k;
        streak(c,x+Math.cos(a)*r*.57,y0+Math.sin(a)*r*.57,x+Math.cos(a)*r,y0+Math.sin(a)*r,color,2);
      }
    }
    c.globalAlpha=1;
  }
}
function numbers(c,v,d,partial,bars){
  c.save();
  c.textAlign='center';c.lineWidth=3;
  const base=Math.max(10,Math.min(22,Math.round(v.scale*.58)));
  for(const e of d.effects)if(e.kind==='hit'&&e.value!==undefined||e.kind==='parry'||e.kind==='miss'){
    const t=1-Math.max(0,e.life-partial)/e.maxLife;
    // Big blows and good defense read at a glance. Numbers pop, then settle.
    const loud=e.kind==='parry'||e.riposte||e.combo,pop=1+.45*Math.max(0,1-t*5);
    const height=Math.round(base*(loud?1.35:e.kind==='miss'?.9:Math.min(1.3,.85+(e.value||0)/300))*pop);
    c.font='800 '+height+'px system-ui';
    const label=e.kind==='parry'?'Parry!':e.kind==='miss'?e.x===e.tx&&e.z===e.tz?'Dodged':'Missed':
      e.blocked?'Guard':e.riposte?'Riposte '+e.value:e.combo?'Combo '+e.value:'−'+e.value;
    const width=c.measureText(label).width+5;
    const ideal=v.x(e.tx,e.tz)+(e.team==='player'?1:-1)*(width*.5+v.scale*.85);
    const x=Math.min(v.width-width*.5,Math.max(width*.5,ideal));
    let y=v.y(e.tx,e.tz,1.65)-t*17;
    for(;;){
      const b=bars.find(b=>Math.abs(x-b.x)<(width+b.width)*.5+2&&y-height<b.bottom&&y+3>b.top);
      if(!b)break;
      y=b.top-4;
    }
    bars.push({x,width,top:y-height,bottom:y+3});
    c.globalAlpha=Math.min(1,(1-t)*2);
    c.strokeStyle='#17101b';c.fillStyle=e.kind==='parry'||e.riposte?'#ffe27a':e.blocked||e.kind==='miss'?'#99edff':e.combo?'#ffdf68':e.team==='player'?'#ffffec':'#ff8a6f';
    c.strokeText(label,x,y);c.fillText(label,x,y);
  }
  c.restore();
}
// Leave space for taller helmets and crests on evolved hero models.
const heroHeight=stage=>4.35+.38*stage;
function status(c,v,p,bars){
  const {f}=p;
  if(!f.hp)return;
  const local=f.seat===0,blue=teamColor(f);
  const width=Math.max(local?28:21,Math.min(84,v.scale*(local?1.42:1.08)));
  const x=v.x(p.x,p.z),y=v.y(p.x,p.z),h=local?5:4;
  const natural=y-v.scale*p.size*heroHeight(f.heroStage||1)*v.cos-7;
  let bar=natural;
  // Reserve the text and commander marker, too. A later hero's health strip
  // should never paint over an earlier hero's status in a crowded melee.
  const top=local?12:4;
  const overlap=(w,y0,y1)=>bars.find(b=>Math.abs(x-b.x)<(w+b.width)*.5+4&&y0<b.bottom&&y1>b.top);
  for(let j=0;j<bars.length;j++){
    const conflict=overlap(width,bar-top,bar+h+2);
    if(!conflict)break;
    bar=conflict.top-h-3;
  }
  const label=f.stun?'Stun':f.root?'Root':f.burn?'Burn':f.broken?'Break':f.slow?'Slow':
    f.curse?'Curse':f.haste?'Haste':f.rally?'Rally':'';
  const baseline=bar-top-3,showLabel=label&&!overlap(38,baseline-11,baseline+3);
  bars.push({x,width:showLabel?Math.max(38,width):width,top:showLabel?baseline-11:bar-top,bottom:bar+h+2});
  if(bar!==natural)streak(c,x,bar+h,x,natural,blue+'b0',1.25);
  const left=x-width*.5;
  if(f.shield){
    const r=v.scale*p.size*1.73;
    circle(c,x,y-r*.82,r,'#94eaff2c');
    circle(c,x,y-r*.82,r,'#b6ffffd0',1.6);
  }
  c.fillStyle='#130f18';c.fillRect(left-2,bar-2,width+4,h+4);
  c.fillStyle='#482633';c.fillRect(left,bar,width,h);
  c.fillStyle=local?'#67eab1':blue;c.fillRect(left,bar,width*f.hp/f.maxHp,h);
  if(f.shield){
    c.fillStyle='#ffdd77';c.fillRect(left,bar-3,width*Math.min(1,f.shield/f.maxHp),2);
  }
  if(local){
    c.beginPath();c.moveTo(x-5,bar-11);c.lineTo(x+5,bar-11);c.lineTo(x,bar-4);
    c.closePath();c.strokeStyle='#272226';c.lineWidth=2;c.stroke();c.fillStyle=gold;c.fill();
  }
  if(showLabel){
    c.font='bold 10px system-ui';c.lineWidth=2.8;c.strokeStyle='#100f19';
    c.textAlign='center';c.strokeText(label,x,baseline);
    c.fillStyle=f.burn?'#ffb270':gold;c.fillText(label,x,baseline);
  }
}
function fire(c,v,time){
  for(const {x,z} of v.layout.hearths){
    const px=v.x(x,z),py=v.y(x,z,1.25),r=v.scale;
    const f=Math.sin(time*9+x+z);
    glow(c,px,py,r*1.8,'#ff791cab');
    for(let j=0;j<3;j++){
      const a=(j-1)*r*.152,b=r*(j===1?.918:.576);
      c.fillStyle=j===1?'#fff68e':'#ffa02f';
      c.beginPath();c.moveTo(px+a-r*.173,py);
      c.lineTo(px+a+r*.068*f,py-b*(1+.151*f));c.lineTo(px+a+r*.167,py);
      c.closePath();c.fill();
    }
  }
}
function illustrated(c,art){
  const {Z,flags,hearths,deckX,deckZ,railCount,railWidth}=art.layout;
  // The lane sprites only face east or west. Keep one software pose per
  // duelist so every player can actually see which way their hero is aiming.
  const figures=new Map(),terrain=new Map();
  function stampTerrain(v,p,stage){
    const key=stage+(v.portrait?'/p':'/w');
    let tile=terrain.get(key);
    if(!tile){
      tile=document.createElement('canvas');
      tile.width=tile.height=176;
      const model=terrainMesh(stage);
      model.rotation.y=v.portrait?Math.PI/2:0;
      miniature(tile,true)(model,Math.asin(v.pitch),28,107);
      model.geometry.dispose();
      terrain.set(key,tile);
    }
    const scale=v.scale/28;
    c.drawImage(tile,v.x(p.x,p.z)-88*scale,v.y(p.x,p.z)-107*scale,176*scale,176*scale);
  }
  function stamp(v,p,x,y,time,reduced){
    const {f,motion}=p;
    let sprite=figures.get(f.seat);
    if(!sprite){
      const tile=document.createElement('canvas');
      tile.width=tile.height=162;
      const actor=createUnitModel(f.unitId,f.team,true);
      actor.userData.phase=f.seat*.9;setHeroStage(actor,f.heroStage||1);
      sprite={tile,actor,draw:miniature(tile),last:-1,travel:0};
      figures.set(f.seat,sprite);
    }
    sprite.travel+=motion.distance;
    const contact=motion.attack>=.44&&motion.attack<.6&&sprite.strike!==motion.attackIndex;
    const refresh=motion.walk||motion.attack<1||motion.hit?1/30:1/18;
    if(time-sprite.last+1e-6>=refresh||contact||sprite.portrait!==v.portrait){
      const {actor}=sprite;
      actor.rotation.y=p.heading+(v.portrait?Math.PI/2:0);
      animateUnit(actor,{motion:{...motion,delta:Math.min(.12,time-sprite.last),distance:sprite.travel},stunTime:f.stun},time,reduced);
      sprite.draw(actor,Math.asin(v.sin),15,99);
      sprite.last=time;sprite.portrait=v.portrait;sprite.travel=0;
      if(contact)sprite.strike=motion.attackIndex;
    }
    const scale=v.scale*p.size/15;
    c.drawImage(sprite.tile,x-81*scale,y-99*scale,162*scale,162*scale);
  }
  return (v,poses,time,reduced,cover)=>{
    const k=v.scale;
    c.save();c.translate(v.cx,v.cy);
    c.scale(k,k*v.sin);
    const span=16,offset=time%span;
    // Cover the screen wherever the camera is centered.
    const nx=Math.ceil((v.width/2+Math.abs(v.cx-v.width/2))/(k*span))+1,nz=Math.ceil((v.height/2+Math.abs(v.cy-v.height/2))/(k*span*v.sin))+1;
    for(let i=-nx;i<nx;i++)for(let j=-nz;j<nz;j++)c.drawImage(art.river,i*span,j*span+offset,span+.05,span+.05);
    if(v.portrait)c.rotate(-Math.PI/2);
    c.fillStyle='#292430';c.fillRect(-deckX-.4,-deckZ-.3,2*deckX+.8,2*deckZ+1.688);
    c.drawImage(art.deck,-deckX,-deckZ,2*deckX,2*deckZ);
    for(const d of [-1,1]){
      c.save();c.scale(d,1);
      c.fillStyle='#594f49';c.fillRect(deckX,-deckZ-1,5,2*deckZ+2);
      for(let i=0;i<4;i++){
        c.fillStyle=i%2?'#655855':'#70635b';c.fillRect(deckX+.05+i*1.17,-deckZ-1,1.08,2*deckZ+2);
      }
      c.fillStyle=d<0?'#1f3562':'#6b2832';c.fillRect(deckX,-1.9,5,3.8);
      for(const s of [-1,1]){c.fillStyle=gold;c.fillRect(deckX,s*1.67,5,.075);}
      circle(c,deckX+2.5,0,.67,'#5b3a30');circle(c,deckX+2.5,0,.531,'#d09241');c.restore();
      for(let i=0;i<railCount;i++){
        const x=(i-railCount*.5)*railWidth,z=(Z+.78)*d;
        c.fillStyle='#302831';c.fillRect(x,z-.628,railWidth+.02,1.45);
        c.fillStyle=i%2?'#8e7d69':'#7c6a5e';c.fillRect(x+.03,z-.659,railWidth-.07,.92);
      }
    }
    c.restore();
    for(const {x,z,side} of flags){
      streak(c,v.x(x,z),v.y(x,z),v.x(x,z),v.y(x,z,4.15),'#191626',k*.18);
      c.fillStyle=side<0?'#236abb':'#b13136';
      c.fillRect(v.x(x,z)-k*.799,v.y(x,z,3.531),k*1.599,k*2*v.cos);
      circle(c,v.x(x,z),v.y(x,z,2.6),k*.377,gold,k*.071);
    }
    for(const {x,z} of hearths){
      circle(c,v.x(x,z),v.y(x,z,.664),k*.589,'#38323a');
      circle(c,v.x(x,z),v.y(x,z,1.123),k*.51,'#ac5c1c');
    }
    if(cover){
      for(const p of VENTS)stampTerrain(v,p,'vent');
      for(const p of cover)stampTerrain(v,p,stoneStage(p));
    }
    for(const p of poses){
      const {f,motion}=p;
      if(motion.death>=1)continue;
      const x=v.x(p.x,p.z),y=v.y(p.x,p.z);
      circle(c,x,y,k,'#120e2066',0,v.sin*.78);
      ring(c,v,p.x,p.z,.94,teamColor(f),2);
      c.globalAlpha=1-motion.death;
      stamp(v,p,x,y,time,reduced);
      c.globalAlpha=1;
    }
  };
}

export function createDuelField(container,duel,{follow=true}={}){
  const compact=container.clientWidth<760;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const art=bridgeArt(duel?.version),actors=new Map(),{X,Z}=art.layout;
  const canvas=()=>{
    const layer=document.createElement('canvas');
    layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    layer.setAttribute('aria-hidden','true');container.append(layer);return layer;
  };
  const base=canvas(),overlay=canvas(),c=overlay.getContext('2d');
  const v={layout:art.layout,width:0,height:0,cx:0,cy:0,scale:1,sin:.71,cos:.704,portrait:false,
    x(x,z){return this.cx+(this.portrait?z:x)*this.scale;},
    y(x,z,h=0){return this.cy+this.scale*((this.portrait?-x:z)*this.sin-h*this.cos);}};
  const camera=createCamera(),cues=createCues();
  let scene,flat,time=0,stamp=-1,partial=0,closed=false,hurt=0;
  try{
    const gl=base.getContext('webgl2',{alpha:false,antialias:!compact,powerPreference:'high-performance'});
    if(gl)scene=webglBridge(base,gl,art,compact);
  }catch{ /* Low-memory browsers can refuse the second WebGL context. */ }
  function fallback(){
    if(!closed){flat=illustrated(c,art);base.hidden=true;}
  }
  if(!scene)fallback();
  base.addEventListener('webglcontextlost',fallback);
  // A slow GPU can reduce the 3D backing store twice during this duel.
  // Leave the overlay, camera and pointer projection at full resolution.
  // Wait out load spikes, ignore pauses, and never churn between sizes.
  let detail=1,slowFrames=0;
  function sizeScene(){
    const scale=Math.min(1,Math.max(detail,420/Math.min(overlay.width,overlay.height)));
    const width=Math.round(overlay.width*scale),height=Math.round(overlay.height*scale);
    if(width!==base.width||height!==base.height)scene.resize(width,height);
  }
  function adapt(dt){
    if(detail<=.65||flat)return;
    if(!dt||dt>.16||document.hidden){slowFrames=0;return;}
    slowFrames=dt>.043?slowFrames+1:Math.max(0,slowFrames-2);
    if(slowFrames<12)return;
    slowFrames=0;
    detail=detail===1 ? .8 : .65;
    sizeScene();
  }
  function resize(count){
    const w=container.clientWidth||1,h=container.clientHeight||1;
    if(v.width===w&&v.height===h)return;
    v.width=w;v.height=h;v.cx=w*.5;
    v.portrait=w<h*.92;
    v.halfWidth=v.portrait?Z:X;v.halfDepth=v.portrait?X:Z;
    // Only measure the HUD at a resize. Ignore its translucent fades and
    // leave extra headroom for the hero, health bar and local-player arrow.
    const hud=container.parentElement;
    const band=(selector,padding)=>{
      const el=hud?.querySelector(selector);
      return el?.offsetHeight?el.offsetHeight-parseFloat(getComputedStyle(el)[padding]):0;
    };
    const top=band('#duel-header','paddingBottom'),bottom=band('#duel-bar','paddingTop');
    const available=Math.max(h*.42,h-top-bottom-24);
    const widthFit=w/(2*v.halfWidth+(v.portrait?3.5:4.5));
    const pitch=available/(2*v.halfDepth*widthFit+4);
    v.pitch=v.portrait?Math.min(.79,Math.max(.67,pitch)):Math.min(.73,Math.max(.55,pitch));
    // Keep models legible when a larger floor has to fit a small viewport.
    const base=count>4?.619:count>2?.686:.763;
    v.size=base*(duel?.version===2?1:1.21)*(widthFit<18?1.11:1);
    const rise=v.size*heroHeight(3)*Math.sqrt(1-v.pitch*v.pitch);
    v.fit=Math.min(widthFit,available/(2*v.halfDepth*v.pitch+rise+1));
    v.cy0=(top+20+rise*v.fit+h-bottom-4-v.fit)/2;
    // The close camera centers the fighters' bodies, not their feet.
    v.room=available;v.rise=rise+.6;v.middle=0;v.top=top;v.bottom=bottom;
    const ratio=Math.min(window.devicePixelRatio||1,1.75,Math.sqrt(1700000/(w*h)));
    overlay.width=Math.round(w*ratio);overlay.height=Math.round(h*ratio);
    c.setTransform(ratio,0,0,ratio,0,0);c.lineCap='round';
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#060719c4');shade.addColorStop(.243,'#09071800');
    shade.addColorStop(.717,'#09071800');shade.addColorStop(1,'#090515e8');
    v.shade=shade;
    v.pain=c.createRadialGradient(w/2,h/2,Math.min(w,h)*.38,w/2,h/2,Math.hypot(w,h)*.55);
    v.pain.addColorStop(0,'#c0181800');v.pain.addColorStop(1,'#c01818');
    slowFrames=0;
    if(!flat)sizeScene();
  }
  // Shake and flash for what just happened to the local hero, and return the
  // new events so the page can play their sounds.
  function react(d){
    const fresh=cues(d),me=d.fighters.find(f=>f.seat===0);
    for(const e of fresh){
      const hitMe=me&&(e.kind==='hit'||e.kind==='parry')&&Math.hypot(e.tx-me.x,e.tz-me.z)<1.2&&(e.team!==me.team||e.kind==='parry');
      if(e.kind==='parry')camera.kick(.8);
      else if(e.kind==='death')camera.kick(1);
      else if(e.kind==='hit'&&(hitMe||e.seat===0))camera.kick(Math.min(.9,.25+(e.value||0)/260));
      if(hitMe&&e.kind==='hit'&&e.value)hurt=Math.min(.75,Math.max(hurt,.22+e.value/350));
    }
    return fresh;
  }
  // `next` is the following step of the duel. Without it, movement waits for
  // the next step to be known.
  function draw(d,dt,aim,fraction,next=null){
    if(closed)return [];
    resize(d.fighters.length);
    if(d.cover&&!d.winner)adapt(dt);
    dt=Math.min(.1,Math.max(0,dt||0));time+=dt;
    partial=Number.isFinite(fraction)?Math.min(1,Math.max(0,fraction)):
      stamp===d.tick?Math.min(1,partial+dt*10):0;
    stamp=d.tick;
    const entrance=reduced||d.tick>=d.start?1:1-(1-(d.tick+partial)/d.start)**3;
    const portrait=v.portrait;
    v.sin=lerp(.591,v.pitch,entrance);v.cos=Math.sqrt(1-v.sin*v.sin);
    c.clearRect(0,0,v.width,v.height);
    const poses=d.fighters.map(f=>duelPose(actors,d,f,next,partial,dt,v.size,reduced)).sort((a,b)=>portrait?b.x-a.x:a.z-b.z);
    const fresh=react(d);
    v.middle=v.top+(v.height-v.top-v.bottom)/2+v.rise*v.cos*v.scale*.3;
    camera.frame(v,poses,dt,{entrance,winner:d.winner,still:reduced||!follow});
    if(flat)flat(v,poses,time,reduced,d.cover);else scene.draw(v,poses,time,reduced,d.cover);
    c.fillStyle=v.shade;c.fillRect(0,0,v.width,v.height);
    fire(c,v,reduced?0:time);
    if(d.cover)scenery(c,v,d,partial);
    windups(c,v,actors,partial);
    for(const zone of d.zones||[])warning(c,v,zone,partial);
    const mine=actors.get(0);
    if(mine?.hp)target(c,v,mine,aim,d.cover);
    missiles(c,v,d,actors,partial,reduced,next);
    stances(c,v,actors,reduced?0:time);
    const bars=[];
    if(mine)status(c,v,mine,bars);
    for(let n=poses.length-1;n>=0;n--)if(poses[n]!==mine)status(c,v,poses[n],bars);
    if(d.cover)numbers(c,v,d,partial,bars);
    hurt=Math.max(0,hurt-dt*1.7);
    // The edges stay red while the local hero is close to falling.
    const low=mine?.f.hp&&!d.winner?Math.max(0,.3-mine.f.hp/mine.f.maxHp)*(reduced?1:1+.3*Math.sin(time*6)):0;
    if(hurt+low>.01){
      c.globalAlpha=Math.min(.8,hurt+low);c.fillStyle=v.pain;c.fillRect(0,0,v.width,v.height);c.globalAlpha=1;
    }
    return fresh;
  }
  return {
    draw,
    get portrait(){return v.portrait;},
    project(clientX,clientY){
      const rect=overlay.getBoundingClientRect();
      if(!rect.width||!rect.height)return null;
      const right=((clientX-rect.left)*v.width/rect.width-v.cx)/v.scale;
      const down=((clientY-rect.top)*v.height/rect.height-v.cy)/(v.scale*v.sin);
      return v.portrait?{x:clamp(-down,X),z:clamp(right,Z)}:{x:clamp(right,X),z:clamp(down,Z)};
    },
    dispose(){
      closed=true;base.removeEventListener('webglcontextlost',fallback);
      scene?.dispose();actors.clear();base.remove();overlay.remove();
    }
  };
}
