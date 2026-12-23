import * as THREE from '../vendor/three.module.js';
import { animateUnit, createUnitModel, setHeroStage } from './unit-models.js';
import { wingRate, strideLength, gaitOffset } from './unit-animation.js';

// Small orthographic views of the same articulated meshes. The guide doesn't
// allocate another WebGL context, and Canvas-only devices use the same poses.
// Geometry is non-indexed. Cache all three vertex colors for painted gradients.
const view=new THREE.Matrix4(), transform=new THREE.Matrix4();
// Incoming direction is sampled at contact, independent of where the
// attacker moves next. Never interrupt the launch frame of an active attack.
const reactions={
  front:{front:1,side:0},back:{front:-1,side:0},
  left:{front:0,side:-1},right:{front:0,side:1},
};
const displayColors=new WeakMap();
function srgb(geometry){
  if(!displayColors.has(geometry)){
    const src=geometry.attributes.color.array,bytes=new Uint8ClampedArray(src.length);
    for(let i=0;i<src.length;i++){
      bytes[i]=255*(src[i] < .0031308 ? 12.92*src[i] : 1.055*src[i]**(1/2.4)-.055);
    }
    displayColors.set(geometry,bytes);
  }
  return displayColors.get(geometry);
}

// For the large turntable only. Reuse the software depth buffer to let
// overlapping plates, hair and hoods cast short shadows onto the layer below.
function relief(rgba,depth,w,h,scale){
  const close=Math.max(1,Math.round(scale*.026));
  const far=Math.max(close+1,Math.round(scale*.073));
  const edge=close*2,shade=far*1.46;
  for(let y=far;y<h-close;y++)for(let x=far;x<w-close;x++){
    const i=y*w+x,z=depth[i];
    if(z===-Infinity){
      // A fine ink edge separates pale helmets and airborne units from the
      // painted sky. Read depth so newly inked pixels cannot grow the edge.
      if(depth[i-1]!==-Infinity||depth[i+1]!==-Infinity||
          depth[i-w]!==-Infinity||depth[i+w]!==-Infinity){
        rgba[i*4]=15;rgba[i*4+1]=13;rgba[i*4+2]=29;rgba[i*4+3]=138;
      }
      continue;
    }
    const crease=z+edge,cast=z+shade;
    const shadow=(depth[i-close]>crease?.11:0)+(depth[i+close]>crease?.09:0)+
      (depth[i-w*close]>crease?.15:0)+(depth[i+w*close]>crease?.055:0)+
      (depth[i-far-w*far]>cast?.092:0)+(depth[i-w*far]>cast?.088:0);
    if(!shadow)continue;
    rgba[i*4]*=1-shadow;rgba[i*4+1]*=1-shadow*.98;rgba[i*4+2]*=1-shadow*.79;
  }
}

export function miniature(canvas,detailed=false){
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(w,h),rgba=pixels.data,depth=new Float32Array(w*h);
  return function paint(root,elevation,scale,baseline,center=w*.5){
    depth.fill(-Infinity);
    rgba.fill(0);
    view.makeRotationX(elevation);
    root.updateMatrixWorld(true);
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      const xyz=mesh.geometry.attributes.position.array,rgb=srgb(mesh.geometry);
      const finish=mesh.geometry.attributes.finish?.array;
      const m=transform.multiplyMatrices(view,mesh.matrixWorld).elements;
      const mirrored=transform.determinant()<0;
      const x0=center+m[12]*scale,y0=baseline-m[13]*scale;
      for(let i=0;i<xyz.length;i+=9){
        const a=xyz[i],b=xyz[i+1],c=xyz[i+2];
        const x=x0+scale*(m[0]*a+m[4]*b+m[8]*c),y=y0-scale*(m[1]*a+m[5]*b+m[9]*c);
        const z=scale*(m[2]*a+m[6]*b+m[10]*c+m[14]);
        const u=xyz[i+3]-a,v=xyz[i+4]-b,j=xyz[i+5]-c;
        const r=xyz[i+6]-a,s=xyz[i+7]-b,t=xyz[i+8]-c;
        const ux=scale*(m[0]*u+m[4]*v+m[8]*j),uy=-scale*(m[1]*u+m[5]*v+m[9]*j);
        const vx=scale*(m[0]*r+m[4]*s+m[8]*t),vy=-scale*(m[1]*r+m[5]*s+m[9]*t);
        const area=ux*vy-uy*vx;
        if((mirrored?area:-area)<.0001)continue;
        const left=Math.max(0,Math.ceil(x+Math.min(0,ux,vx))),right=Math.min(w-1,Math.floor(x+Math.max(0,ux,vx)));
        const top=Math.max(0,Math.ceil(y+Math.min(0,uy,vy))),bottom=Math.min(h-1,Math.floor(y+Math.max(0,uy,vy)));
        if(top>bottom||left>right)continue;
        const uz=scale*(m[2]*u+m[6]*v+m[10]*j),vz=scale*(m[2]*r+m[6]*s+m[10]*t);
        const dx=(uz*vy-vz*uy)/area,dy=(vz*ux-uz*vx)/area;
        const nz=1/Math.sqrt(1+dx*dx+dy*dy);
        const light=(.46*dx+.72*dy+.56)*nz;
        const metal=finish?.[i/3*2]||0,glow=finish?.[i/3*2+1]||0;
        const shade=.745+.412*light+.61*glow;
        const rim=(1-nz)**3*(65+58*metal);
        const shine=Math.max(0,(.32*dx+.52*dy+.84)*nz)**18*metal*87;
        const red=rim*.54+shine,green=rim*.78+shine,blue=rim+shine+6;
        const r0=rgb[i],g0=rgb[i+1],b0=rgb[i+2];
        const r1=rgb[i+3]-r0,g1=rgb[i+4]-g0,b1=rgb[i+5]-b0;
        const r2=rgb[i+6]-r0,g2=rgb[i+7]-g0,b2=rgb[i+8]-b0;
        for(let py=top;py<=bottom;py++){
          for(let px=left;px<=right;px++){
            const q=((px-x)*vy-(py-y)*vx)/area;
            if(q<0||q>1)continue;
            const f=((py-y)*ux-(px-x)*uy)/area;
            if(f<0||q+f>1)continue;
            const offset=py*w+px,at=z+q*uz+f*vz;
            if(at<=depth[offset])continue;
            depth[offset]=at;
            const n=offset*4;
            rgba[n]=red+shade*(r0+q*r1+f*r2);
            rgba[n+1]=green+shade*(g0+q*g1+f*g2);
            rgba[n+2]=blue+(shade*.83+.16)*(b0+q*b1+f*b2);
            rgba[n+3]=255;
          }
        }
      }
    });
    if(detailed)relief(rgba,depth,w,h,scale);
    ctx.putImageData(pixels,0,0);
  };
}

// Give each soldier a stable starting foot and breath without caching a
// separate sprite for every recruit. Neighboring unit IDs start out of step.
const tau=2*Math.PI;

// The release is its own frame. Rounding across it would make missiles
// disappear from hands before the simulation launches them.
function strikeStep(t){
  return t<.44?Math.min(6,Math.round(t*7/.44)):7+Math.round((t-.44)*9/.56);
}
const strikeTime=step=>step<7?step*.44/7:.44+(step-7)*.56/9;

// Cache small, quantized frames for the non-WebGL battlefield only. Project
// the left and right teams with their own cloth, then mirror the screen pose.
export function canvasFigures(compact=false,livery){
  const poses=new Map(),models=new Map(),limit=360;
  const temp=document.createElement('canvas');
  temp.width=144;temp.height=120;
  const paint=miniature(temp);
  let hero,paintHero,lastTime,renders=0;
  return (ctx,spec,unit,p,scale,time,reduced)=>{
    const id=spec.model,team=unit.team,m=unit.motion;
    const attacking=Number.isFinite(m.attack)&&m.attack>=0&&m.attack<1;
    const moving=!attacking&&m.walk>.35&&!reduced&&!unit.stunTime;
    const flyer=spec.role==='flying',camp=unit.rosterId==='plan';
    // Bias the origin toward the back for long swings. Wings need extra
    // vertical room during a dive. Undo both offsets when stamping the pose.
    const density=spec.legendary?14:flyer?14.5:17,origin=flyer?78:60,baseline=flyer?78:88;
    const rate=wingRate[id]||2.58;
    const actor=(spec.appearance||id)+team+(unit.siegeKit||'');
    if(!models.has(actor)){
      const model=createUnitModel(id,team,compact,unit.siegeKit);
      spec.prepareFigure?.(model);
      models.set(actor,model);
    }
    const model=models.get(actor);
    const stage=unit.heroStage||1,advanced=stage>1||spec.legendary||unit.siegeKit==='tower'||unit.siegeKit==='trebuchet';
    const guard=!reduced&&model.userData.hasShield&&(m.guard>.4||m.hit>.37&&m.impact?.front>.45);
    const charge=!reduced&&model.userData.type==='mounted'&&m.charge>.65&&(moving||attacking);
    let reaction='';
    if(!reduced&&!guard&&!attacking&&!moving&&m.hit>.18&&m.impact&&!m.impact.blocked){
      const {front,side}=m.impact;
      reaction=Math.abs(side)>.7?(side>0?'right':'left'):(front>0?'front':'back');
    }
    const data=model.userData;
    const flying=data.type==='flying';
    const walking=moving&&!flying&&data.type!=='ghost';
    const frames=walking?12:flying?16:8;
    // Ground contact and wheel rotation follow the same travel and scale
    // as the WebGL rig. Wings keep beating when a flyer stops to hover.
    let step=0;
    if(attacking)step=strikeStep(m.attack);
    else if(reaction)step=m.hit*(m.impact.force??1)>.58?1:0;
    else if(!reduced&&(!guard||moving)){
      const cycle=walking&&Number.isFinite(m.travel)?m.travel/(data.baseScale*(data.type==='siege'&&!data.legendary
        ?tau*.578:2*strideLength(data))):time*(walking?1.4:rate/tau);
      step=Math.round((cycle+gaitOffset(unit.id))*frames)%frames;
    }
    const fighter=data.type==='mounted'||data.type==='humanoid'||data.type==='ghost';
    const ready=fighter&&!reduced&&m.ready>.5&&!attacking&&!moving&&!reaction&&!guard;
    const alternate=attacking&&fighter&&!reduced&&data.rig!=='archer'&&m.attackIndex%2===0;
    const dye=livery?.uniform(unit);
    const action=attacking?(alternate?'b':'a'):moving?'w':ready?'r':'i';
    const strip=actor+stage+action+(guard?'g':'')+(charge?'c':'')+reaction+':'+(dye?.id??'')+':';
    const left=advanced?84:origin,bottom=spec.legendary?102:advanced?118:baseline;
    if(lastTime!==time){lastTime=time;renders=0;}
    let key=strip+step;
    let sprite=poses.get(key);
    // On a crowded frame, borrow a neighboring pose of this exact action
    // while the cache fills. Never cross the weapon release boundary.
    if(!sprite&&renders>=4&&!reaction&&!reduced&&(!attacking||step!==7)){
      if(!attacking||step>0&&step!==8){
        key=strip+(attacking?step-1:(step+frames-1)%frames);
        sprite=poses.get(key);
      }
      if(!sprite&&(!attacking||step<16&&step!==6)){
        key=strip+(attacking?step+1:(step+1)%frames);
        sprite=poses.get(key);
      }
    }
    if(sprite){
      // Keep the poses the current army uses hot during long fights.
      poses.delete(key);
      poses.set(key,sprite);
    }else{
      renders++;
      setHeroStage(model,stage);
      livery?.dressFighter(model,dye);
      if(advanced&&!hero){
        hero=document.createElement('canvas');
        hero.width=176;hero.height=156;
        paintHero=miniature(hero);
      }
      const phase=attacking?strikeTime(step)*tau:reaction?0:step*tau/frames;
      Object.assign(data,{stridePhase:phase,wheelAngle:phase,phase:0,walkBlend:moving?1:0});
      model.rotation.y=1.045;
      animateUnit(model,{motion:{walk:moving?1:0,speed:0,delta:0,spawn:1,death:0,
        attack:attacking?strikeTime(step):Infinity,attackIndex:alternate?2:1,ready:ready||attacking?1:0,
        hit:reaction?(step?.77:.36):0,impact:reactions[reaction],guard:guard?1:0,charge:charge?1:0}},phase/rate);
      if(flyer)model.position.y-=3;
      const surface=advanced?hero:temp;
      (advanced?paintHero:paint)(model,.473,density,bottom,left);
      // Reuse the evicted backing store. A run through many different
      // armies and siege kits must not continually allocate new canvases.
      if(poses.size>=limit){
        const oldest=poses.keys().next().value;
        sprite=poses.get(oldest);poses.delete(oldest);
      }else sprite=document.createElement('canvas');
      if(sprite.width!==surface.width)sprite.width=surface.width;
      if(sprite.height!==surface.height)sprite.height=surface.height;
      const copy=sprite.getContext('2d');
      copy.globalCompositeOperation='copy';
      copy.drawImage(surface,0,0);
      poses.set(strip+step,sprite);
    }
    const k=scale/density*(camp?(spec.legendary?.51:flyer?.52:.72):1);
    ctx.save();
    ctx.translate(p.x,p.y-(flyer&&!camp?scale*1.63:0));
    if(Math.sin(unit.heading??(team==='enemy'?-1:1))<0)ctx.scale(-1,1);
    ctx.drawImage(sprite,-left*k,-bottom*k,sprite.width*k,sprite.height*k);
    ctx.restore();
  };
}
