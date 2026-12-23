import { ease } from '../src/render-motion.js';
import { takeBattleCues } from './perspective.js';
import { drawSignature } from './battle-signatures.js';
import { thicketRadius } from './synergies.js';

// Project both axes from the same world coordinates used for healing.
// A low, translucent canopy keeps melee silhouettes and health bars legible.
function paintThickets(field,m,small){
  const c=field.ink;
  for(const p of m.thickets){
    const age=m.tick-p.born;
    if(age>60||!field._effectInView(p))continue;
    const r=thicketRadius(m,p),y=field.groundHeight(p.x,p.z)+.08;
    const center=field.project(p.x,p.z,y);
    const w=Math.abs(field.project(p.x+r,p.z,y).x-center.x);
    const h=Math.abs(field.project(p.x,p.z+r,y).y-center.y);
    c.save();
    c.translate(center.x,center.y);
    c.globalAlpha=Math.min(1,(61-age)/9);
    c.beginPath();c.ellipse(0,0,w,h,0,0,2*Math.PI);
    c.fillStyle='#4dac5126';c.fill();
    c.lineWidth=1.5;c.strokeStyle=p.team==='player'?'#96ef99ac':'#ffc184ad';c.stroke();
    const count=small?7:14;
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count;
      c.fillStyle=i%2?'#bfe375c7':'#7bdd8fcc';
      c.beginPath();c.ellipse(Math.cos(a)*w,Math.sin(a)*h,Math.min(w*.16,5),1.65,a+.74,0,2*Math.PI);c.fill();
    }
    c.restore();
  }
}

const tau=Math.PI*2;
const co=Math.cos,si=Math.sin;
const close=(p,f,w)=>p.x>=-w&&p.x<=f.viewWidth+w&&p.y>=-w&&p.y<=f.viewHeight+w;
const ring=(c,x,y,r,depth=1)=>{
  c.beginPath();c.ellipse(x,y,r,r*depth,0,0,tau);c.stroke();
};

// Match the three-dimensional stone's ballistic trajectory, including the
// crown of the bridge. Canvas draws the same arc in its own projection.
export function siegePoint(f,e,t){
  const dx=e.tx-e.x,dz=e.tz-e.z;
  const x=e.x+t*dx,z=e.z+t*dz;
  if(f.fallback){
    const p=f.project(x,z);
    p.y-=(1.5+16*t*(1-t))*f.viewWidth/f.width;
    return p;
  }
  const a=(e.sourceY||1.5)+f.groundHeight(e.x,e.z),b=(e.targetY||1.5)+f.groundHeight(e.tx,e.tz);
  return f.project(x,z,a+(b-a)*t+16*t*(1-t));
}

function fireball(f,e,scale,compact){
  const c=f.ink,t=1-e.life/e.maxLife;
  const head=siegePoint(f,e,t);
  if(!close(head,f,scale*6))return;
  const arcane=e.unitId==='coil',blight=e.unitId==='graveengine';
  const flare=arcane?'#48dcff':blight?'#5fffbe':'#ff801c',coal=arcane?'#1556d4':blight?'#175062':'#9b270c';
  const n=f.reducedMotion?1:compact?4:8;
  const tail=Math.min(t,.19/Math.max(.1,e.maxLife));
  c.save();
  c.lineCap='round';
  if(n>1){
    let last=siegePoint(f,e,t-tail);
    for(let i=1;i<=n;i++){
      const a=i/n,next=i===n?head:siegePoint(f,e,t-tail*(1-a));
      c.globalAlpha=.15+.69*a;
      c.strokeStyle=a<.4?'#3a332f':a<.8?coal:flare;
      c.lineWidth=Math.max(1.4,scale*(.19+a*.43));
      c.beginPath();c.moveTo(last.x,last.y);c.lineTo(next.x,next.y);c.stroke();
      if(i%2&&n>4){
        c.fillStyle=flare;c.fillRect(last.x+si(i*17)*scale*.4,last.y+co(i*3)*scale*.53,2,2);
      }
      last=next;
    }
  }
  c.globalAlpha=.94;
  c.translate(head.x,head.y);
  const r=Math.max(2.3,scale*.39);
  if(!compact){
    const heat=c.createRadialGradient(0,0,r*.2,0,0,r*3);
    heat.addColorStop(0,flare);heat.addColorStop(1,flare+'00');
    c.fillStyle=heat;c.fillRect(-3*r,-3*r,6*r,6*r);
  }
  c.fillStyle='#ffefbd';c.strokeStyle=flare;c.lineWidth=r*.45;
  c.beginPath();c.arc(0,0,r*.86,0,tau);c.stroke();c.fill();
  c.restore();
}

function strike(f,e,k,scale,compact){
  const p=f.project(e.x,e.z,f.groundHeight(e.x,e.z)+(e.air?5.5:1.5));
  if(!close(p,f,scale*5))return;
  const fatal=e.kind==='death',c=f.ink,r=scale*(e.powerful?1.42:.94)*(fatal?1.25:1);
  const a=e.angle;
  // The bright point breaks on contact. Only the fine sparks keep flying
  // as the weapon recovers. Scatter them along the incoming direction.
  const t=f.reducedMotion?.22:1-(1-k)**2;
  c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(si(a)*.77,co(a)));
  c.globalAlpha=.85*(1-k);c.fillStyle=fatal?'#ff951e':'#ffdf9e';
  const n=f.reducedMotion?0:compact?3:e.powerful?6:4;
  const spin=e.x*11+e.z*7;
  c.beginPath();
  for(let j=0;j<n;j++){
    const phi=(j-(n-1)*.5)*2.6/n+.16*si(j*43+spin);
    const d=r*(.31+t*(.82+.42*co(j*13+spin)));
    const tail=d-r*(.24+.23*(1-t)),x=co(phi),y=si(phi),b=r*.064*(1-k);
    c.moveTo(x*d,y*d);c.lineTo(x*tail-y*b,y*tail+x*b);c.lineTo(x*tail+y*b,y*tail-x*b);
  }
  c.fill();
  c.globalAlpha=f.reducedMotion?.44*(1-k):.97*(1-t)**2;
  c.fillStyle='#fff8d4';c.scale(r*(1-.65*t),r*(1-.65*t));
  c.beginPath();c.moveTo(-.32,0);c.lineTo(0,-.12);c.lineTo(.15,-.67);
  c.lineTo(.17,-.09);c.lineTo(.79,0);c.lineTo(.13,.08);
  c.lineTo(-.07,.61);c.lineTo(-.05,.07);c.fill();
  c.restore();
}

// The same roof section that falls away from a breached tower scatters
// slate and dressed masonry. A collapse throws heavier blocks and leaves
// a slow dust front behind the flame, distinct from a siege shot.
function wreckage(f,e,k,scale,compact){
  const wall=e.kind==='collapse'||e.kind==='breach',collapse=e.kind==='collapse';
  const c=f.ink,t=f.reducedMotion?.25:k;
  const r=(collapse?(e.finale?7:4.6):wall?2.85:e.radius||2.4);
  const p=f.project(e.x,e.z,(e.y||.4)+f.groundHeight(e.x,e.z));
  if(!close(p,f,scale*12))return;
  c.save();c.lineWidth=Math.max(.7,scale*.19*(1-k));c.strokeStyle='#ffd393';
  c.globalAlpha=.6*(1-k)**2;
  ring(c,p.x,p.y,scale*r*(.5+1.5*ease(t*1.5)),.66);
  const blastScale=Math.max(3,r*scale*(.27+.58*ease(t*3)));
  const flash=c.createRadialGradient(p.x,p.y,0,p.x,p.y,blastScale);
  flash.addColorStop(0,'#fff5b0');flash.addColorStop(.43,'#ff9a3a');flash.addColorStop(1,'#f14d0600');
  c.fillStyle=flash;c.globalAlpha=Math.max(0,1-k*2.1);
  c.fillRect(p.x-blastScale,p.y-blastScale,blastScale*2,blastScale*2);
  if(wall&&!f.reducedMotion){
    const n=compact?4:collapse?12:7;
    for(let j=0;j<n;j++){
      const theta=2.4*j+e.z,front=1-(1-k)**2,d=(.72+.53*si(j*41))*r*front;
      const x=e.x+co(theta)*d,z=e.z+si(theta)*d;
      const h=(e.y||(e.finale?6:3.75))*(1-k)+4*k*(1-k)*(1.4+co(31*j))-3.5*k*k;
      const b=f.project(x,z,Math.max(.09,h));
      const size=scale*(.2+j%4*.06)*(collapse?1.4:.85);
      c.globalAlpha=Math.min(1,(1-k)*5);c.save();c.translate(b.x,b.y);c.rotate((front*6+j)*Math.sign(co(theta)));
      c.fillStyle='#332c2b';c.fillRect(-size,-size*.83,size*2,size*1.59);
      c.fillStyle=j%4===0?(e.team==='enemy'?'#8a2e22':'#29527f'):'#968574';
      c.fillRect(-size,-size*.84,size*1.76,size*1.21);
      c.fillStyle='#dfbd91';c.fillRect(-size,-size*.84,size*1.76,size*.21);c.restore();
      if(k<.17)continue;
      const dust=f.project(x,z,.35+front);
      c.globalAlpha=(1-k)*.41;c.fillStyle=j%2?'#ad8868':'#745537';
      c.beginPath();c.arc(dust.x,dust.y,scale*(.4+front*1.23),0,tau);c.fill();
    }
  }
  c.restore();
}

export class Clashes{
  constructor(){
    this.cues=[];this.impacts=[];this.impulses=new Map();
  }
  reset(){
    this.cues.length=0;this.impacts.length=0;this.impulses.clear();
  }
  advance(field,frame,hits){
    const {time,units}=frame;
    if(frame.reset)this.reset();
    this.cues=this.cues.filter(e=>time-e.at<(e.id==='ultimate'?1.24:.72));
    this.impacts=this.impacts.filter(e=>time<e.at+e.life);
    for(const e of takeBattleCues(field.lastState))this.cues.push(e);
    for(const e of field.contacts.rage)this.cues.push(e);
    if(field.reducedMotion)this.impulses.clear();
    for(const [id,kick] of this.impulses)if(time-kick.at>=kick.duration)this.impulses.delete(id);
    for(const e of hits){
      const fall=e.kind==='death',damaged=fall||e.kind==='wound';
      if(e.kind==='collapse'||e.kind==='breach'||e.kind==='impact'||e.melee&&damaged){
        const life=damaged?(fall?.31:.2):e.kind==='impact'?.42:e.kind==='breach'?.75:1;
        this.impacts.push({...e,at:time,life});
      }
      if(!damaged||!e.targetId||(!e.blast&&!e.melee)||field.reducedMotion)continue;
      const strength=(e.blast?1.5:e.powerful?1.2:.75)*(e.heavy?.72:1);
      const distance=(fall?1.12:.18)*strength;
      const dx=co(e.angle)*distance,dz=si(e.angle)*distance;
      if(fall)e.landing={x:e.x+dx,z:e.z+dz};
      this.impulses.set(e.targetId,{at:time,dx,dz,fall,strength,duration:fall?.88:.22});
    }
    if(this.impacts.length>80)this.impacts.splice(0,this.impacts.length-80);
    if(this.cues.length>112){
      this.cues.sort((a,b)=>Number(b.id==='ultimate')-Number(a.id==='ultimate')||b.at-a.at);
      this.cues.length=112;
    }
    if(!this.impulses.size)return;
    for(let i=0;i<units.length;i++){
      const u=units[i],kick=this.impulses.get(u.id);
      if(!kick)continue;
      const k=Math.min(1,(time-kick.at)/(kick.fall?.47:kick.duration));
      // A short compression and longer release avoids hanging at the
      // end of the shove. The fatal arc still ends at the stored landing.
      const offset=kick.fall?k*(2-k):k<.18?ease(k/.18):ease((1-k)/.82);
      // Move a displayed copy only. Contacts retains the true damage point
      // for next frame, and pathing never sees a phantom displacement.
      units[i]={...u,x:u.x+offset*kick.dx,z:u.z+offset*kick.dz,
        motion:{...u.motion,lift:kick.fall?2.3*k*(1-k)*kick.strength:0}};
    }
  }
  paint(field){
    const scale=field.viewWidth/field.width;
    if(scale<3.5)return;
    const small=field.quality==='low'||scale<7;
    if(field.lastState?.muster?.thickets)paintThickets(field,field.lastState.muster,small);
    let shots=small?6:16,blows=small?8:21;
    for(const e of field.renderedState.effects){
      if(e.phase!=='release'||e.semanticKind!=='siege'||!field._effectInView(e))continue;
      fireball(field,e,scale,small);
      if(!--shots)break;
    }
    for(let i=this.impacts.length-1;i>=0&&blows;i--){
      const e=this.impacts[i],k=(field.time-e.at)/e.life;
      if(!field._effectInView(e))continue;
      if(e.kind==='wound'||e.kind==='death')strike(field,e,k,scale,small);
      else wreckage(field,e,k,scale,small);
      blows--;
    }
    if(!this.cues.length)return;
    // Reserve the last layer for visible legendary heroes so a crowd of
    // basic traditions can never exhaust their budget or paint over them.
    const heroes=[];
    const visible=e=>field.time>=e.at&&field._effectInView(e.source);
    for(const e of this.cues)if(e.id==='ultimate'&&visible(e))heroes.push(e);
    let left=(small?6:16)-heroes.length;
    for(let i=this.cues.length-1;i>=0&&left>0;i--){
      const e=this.cues[i];
      if(e.id==='ultimate'||!visible(e))continue;
      drawSignature(field,e,(field.time-e.at)/.72,scale,small);
      left--;
    }
    for(const e of heroes.slice(-6))drawSignature(field,e,(field.time-e.at)/1.24,scale,small);
  }
}
