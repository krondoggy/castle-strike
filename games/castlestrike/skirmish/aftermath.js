import { FIELD } from './board.js';
import { bridgeHeight } from '../src/render-motion.js';
import { Scars } from './scars.js';

const TAU=Math.PI*2, rand=Math.random;
const colors={
  blood:['#580312','#8c0713','#ca151c','#710416'],
  ichor:['#230d2d','#801935','#bd2c46'],
  bone:['#8f7863','#fae6bc','#d5b78c'],
  timber:['#4d2916','#ad6032','#edb967'],
  stone:['#373333','#857369','#c1b095'],
  spirit:['#a9faed','#9e8dff','#fff7ef'],shield:['#a1eaff','#e3feff'],
  spark:['#ffb845','#ffe399','#fff5b4'],smoke:['#332825','#675548','#493835'],
};
const liquid = surface => surface==='blood'||surface==='ichor';
const remains = type => liquid(type)||type==='spray'||type==='spatter'||type==='fallen';
const MAX_PARTICLES=360;

export class Aftermath {
  constructor(scene) {
    this.scars=new Scars(scene);
    this.clear();
  }
  clear(){
    this.scars.list=[];this.particles=[];this.shocks=[];this.time=0;
  }
  setBlood(enabled){
    this.blood=enabled;
    if (!enabled){
      this.scars.list=this.scars.list.filter(m=>!remains(m.type));
      this.particles=this.particles.filter(p=>!liquid(p.type));
    }
  }
  // World-space launch vectors keep spray on the struck side as the camera pans.
  eject(e,type,count,power,spread=TAU){
    const wet=liquid(type),smoke=type==='smoke',glow=type==='spirit'||type==='shield';
    if(this.lean)count=Math.ceil(count*.44);
    for(let j=0;j<count&&this.particles.length<(this.lean?120:MAX_PARTICLES);j++){
      const a=(e.angle||0)+(rand()-.5)*spread;
      const speed=(.24+rand()*.76)*power, palette=colors[type];
      const y=(e.y??(e.air?4.35:smoke?.44:1.12))+rand()*.48;
      const vy=(.25+rand()*.78)*power*(wet?.78:1.18);
      const life=smoke?1+rand()*.93:glow?.35+rand()*.43:(vy+Math.sqrt(vy*vy+48*y))/24;
      this.particles.push({type,x:e.x,z:e.z,dx:Math.cos(a)*speed,dz:Math.sin(a)*speed,
        y,vy,life,born:this.time+(e.delay||0),color:palette[j%palette.length],glow,wet,smoke,
        size:(.52+rand()*.85)*(smoke?.85:wet?.068:glow||type==='spark'?.058:
          e.kind==='collapse'||e.kind==='breach'?.36:.16)});
    }
  }
  // Each flash belongs to a physical point on the building. The same
  // bounded particle pool handles the initial blast and delayed debris.
  burst(e,x,z,y,delay,radius,material){
    if(this.shocks.length>=24)this.shocks.shift();
    this.shocks.push({x,z,y,radius,born:this.time+delay});
    const source={...e,x,z,y,delay};
    this.eject(source,'spark',Math.ceil(radius*2),7);
    if(!material)return;
    this.eject(source,material,Math.ceil(radius*2.5),4+radius*.52);
    this.eject(source,'smoke',Math.ceil(radius),1.65);
  }
  collapse(e){
    const {x,z}=e,dir=e.team==='player'?1:-1;
    if(e.finale){
      // Strike the exposed corners, then drop the crown and kick dust
      // out from the foundations as the keep hits the ground.
      for(const d of [-1,1]){
        this.burst(e,x+dir*3.34,z+d*3.37,3.2,d<0?0:.15,5,'stone');
        this.burst(e,x-dir*3.34,z+d*3.37,2.3,d<0?.32:.42,4,'stone');
      }
      this.burst(e,x,z,7.9,.24,6,'timber');
      this.burst(e,x,z,.6,.57,12,'stone');
    }else if(e.wall){
      this.burst(e,x,z,1.4,0,5,'timber');
      this.burst(e,x,z-26/3,1.8,.1,4,'stone');
      this.burst(e,x,z+26/3,1.8,.19,4,'stone');
    }else{
      this.burst(e,x,z,2.81,0,4,'timber');
      this.burst(e,x,z,.4,.38,6,'stone');
    }
  }
  contact(e,reduced){
    const dead=e.kind==='death',ruin=e.kind==='collapse',type=e.surface;
    const t=this.time;
    if(e.kind==='breach'){
      this.scars.add('scorch',e.x,e.z,4.75,rand()*TAU,t+.31,70);
      if(!reduced){
        this.burst(e,e.x,e.z,e.y,0,3);
        this.eject(e,'smoke',7,2.2);
        this.eject(e,'stone',16,5.3);
      }
    }else if (e.kind==='impact'||ruin||dead&&type==='timber') {
      if(e.kind==='impact')this.scars.add('crater',e.x,e.z,Math.min(7.6,Math.max(3.6,(e.radius||2.6)*1.67)),rand()*.42-.21,t,61);
      else this.scars.add('scorch',e.x,e.z,ruin?10:4.8,rand()*TAU,t,ruin?135:34);
      if(ruin||dead)this.scars.add('wreck',e.x+(ruin?(e.team==='player'?2:-2):0),e.z,ruin?7:4.7,rand()*TAU,t+.47,ruin?125:39);
      if(!reduced&&ruin)this.collapse(e);
      else if(!reduced){
        if(type==='stone')this.burst(e,e.x,e.z,1.5,0,2.8);
        this.eject(e,'smoke',6,1.8);
        this.eject(e,type==='timber'?'timber':'stone',9,5);
        this.eject(e,'spark',12,7);
      }
    }else if(dead||e.kind==='wound'){
      if (liquid(type)) {
        if(!this.blood)return;
        const size=(dead?4.6:1.65)*(e.heavy?1.24:1)*(.85+rand()*.3);
        const drift=dead?.22:.94+rand()*.38, angle=e.angle+(rand()-.5)*.56;
        const x=e.x+Math.cos(angle)*drift,z=e.z+Math.sin(angle)*drift;
        if(dead)this.scars.add(type,x,z,size,angle,t+(e.air?.57:.24),31);
        this.scars.add(type==='blood'?'spray':'spatter',x+Math.cos(angle)*(dead?1.64:.24),
          z+Math.sin(angle)*(dead?1.64:.24),size*(dead?.88:1.36),angle,t+(e.air?.57:.29),dead?19:8);
        if(dead&&e.unitId)this.scars.add('fallen',e.landing?.x??x,e.landing?.z??z,0,angle+(rand()-.5)*1.5,t+.57,39,e);
        if (!reduced) {
          this.eject(e,type,dead?27:10,dead?7.3:5.4,dead?3.5:1.77);
          if(dead)this.eject(e,type,11,3.2);
        }
      }else if(type==='bone'||type==='spirit'){
        if(dead&&type==='bone')this.scars.add('bone',e.x,e.z,3.7,rand()*TAU,t+.34,18);
        if(!reduced)this.eject(e,type,dead?19:4,dead?5:3);
      }
    }else if(!reduced){
      this.eject(e,type==='blood'||type==='ichor'?'spark':type,e.heavy?7:4,4.5);
    }
  }
  // Ability marks fade within seconds and are the first to go when full.
  mark(marks){
    for(const m of marks)this.scars.add(m.type,m.x,m.z,m.size,m.type==='rune'||m.type==='holy'?0:rand()*TAU,this.time,m.life,null,m.tint);
  }
  advance(field,hits,dt){
    this.time+=dt;
    this.lean=field.quality==='low'||field.viewWidth/field.width<7;
    if(field.reducedMotion)this.particles.length=this.shocks.length=0;
    else if(this.lean&&this.particles.length>120)this.particles.length=120;
    this.particles=this.particles.filter(p=>this.time-p.born<p.life);
    if(this.shocks.length)this.shocks=this.shocks.filter(p=>this.time-p.born<.62);
    const dx=field.width*.5+9,dz=field.width*field.viewHeight/field.viewWidth*.8+14;
    for(const e of hits){
      // Leave persistent marks off camera, but don't fill the budget with
      // airborne fragments that cannot reach the current view.
      const hidden=Math.abs(e.x-field.center.x)>dx||Math.abs(e.z-field.center.z)>dz;
      // The camera cuts to a fallen castle just after its final blow.
      this.contact(e,field.reducedMotion||hidden&&!e.finale);
    }
    if(!field.fallback)this.scars.update(this.time,field);
  }
  draw(field){
    const c=field.ink,scale=field.viewWidth/field.width;
    c.save();c.lineCap='round';
    if(this.shocks.length){
      c.globalCompositeOperation='lighter';
      for(const {x,z,y,radius,born} of this.shocks){
        const age=(this.time-born)/.62;
        if(age<0)continue;
        const fade=(1-age)**2,r=radius*scale;
        field.glow(x,z,y,'#ff7419',r*(.75+.45*age),fade*.84);
        field.glow(x,z,y,'#ffe59f',r*.43,fade*fade);
        if(this.lean)continue;
        const p=field.project(x,z,.11),size=r*(1-.95*fade);
        c.globalAlpha=.55*fade;c.strokeStyle='#ffc36d';
        c.lineWidth=Math.max(1,scale*.15*fade);
        c.beginPath();c.ellipse(p.x,p.y,size,.72*size,0,0,TAU);c.stroke();
      }
      c.globalCompositeOperation='source-over';
    }
    for(const p of this.particles){
      if(this.time<p.born)continue;
      const t=this.time-p.born,k=t/p.life, x=p.x+p.dx*t, z=p.z+p.dz*t;
      const y=p.y+p.vy*t-(p.glow||p.smoke?0:12*t*t);
      const pt=field.project(x,z,y+bridgeHeight(x,z,FIELD.bridgeZ,FIELD.bridgeX));
      if(pt.x < -90 || pt.x>field.viewWidth+90 || pt.y < -90 || pt.y>field.viewHeight+90)continue;
      const radius=Math.max(.85,scale*p.size);
      c.fillStyle=c.strokeStyle=p.color;
      if(p.smoke){
        const r=radius*(.55+1.6*k);
        const plume=c.createRadialGradient(pt.x,pt.y,0,pt.x,pt.y,r);
        plume.addColorStop(0,p.color);plume.addColorStop(1,p.color+'00');
        c.globalAlpha=.46*Math.sin(Math.PI*Math.sqrt(k));c.fillStyle=plume;
        c.fillRect(pt.x-r,pt.y-r,2*r,2*r);
      }else if(p.wet||p.type==='spark'||p.glow){
        const tail=Math.min(p.wet?.065:.052,t), vy=p.vy-(p.glow?0:24*t);
        const back=field.project(x-p.dx*tail,z-p.dz*tail,y+bridgeHeight(x,z,FIELD.bridgeZ,FIELD.bridgeX)-vy*tail);
        c.globalAlpha=Math.min(1,(1-k)*(p.wet?5:1.7));
        if (p.wet) {
          const angle=Math.atan2(pt.y-back.y,pt.x-back.x);
          c.beginPath();c.moveTo(back.x,back.y);
          c.arc(pt.x,pt.y,radius,angle-Math.PI*.5,angle+Math.PI*.5);
          c.closePath();c.fill();
        } else {
          c.lineWidth=radius;c.beginPath();c.moveTo(back.x,back.y);c.lineTo(pt.x,pt.y);c.stroke();
        }
      }else{
        c.save();c.globalAlpha=Math.min(1,(1-k)*6);
        c.translate(pt.x,pt.y);c.rotate(t*p.dx*5);
        c.fillRect(-radius,-radius*.5,2.2*radius,radius);
        c.fillStyle='#211a1b70';c.fillRect(-radius,0,2.2*radius,radius*.53);c.restore();
      }
    }
    c.restore();
  }
}
