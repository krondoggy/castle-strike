import {clamp01,ease,faceToward,lerp} from '../src/render-motion.js';
import {fighterKit} from './evolution.js';

const contact=['hit','parry','miss','chip','shatter'];
// Draw a shot between this step and the next. One that lands during the step
// stops at whatever it hits.
export function duelShot(shot,caster,partial,next) {
  if(shot.wait)return null;
  const range=fighterKit(caster)[shot.action].range,speed=Math.hypot(shot.vx,shot.vz);
  let travel=Math.min(speed*partial,shot.left);
  if(next&&!next.shots.some(s=>s.id===shot.id)){
    for(const e of next.effects)if(e.life===e.maxLife&&contact.includes(e.kind)){
      const dx=e.tx-shot.x,dz=e.tz-shot.z,along=(dx*shot.vx+dz*shot.vz)/speed;
      if(along>=0&&along<speed+2&&Math.abs(dx*shot.vz-dz*shot.vx)/speed<2)travel=Math.min(travel,Math.max(0,along-.4));
    }
  }
  return {x:shot.x+travel*shot.vx/speed,z:shot.z+travel*shot.vz/speed,trail:Math.max(0,range-shot.left)+travel};
}

// Draw each duelist on the way to the next step, so an order shows on the
// same frame. When an order or a remote rival changes that path, glide to the
// new one instead of jumping. The same glide carries a dash.
const GLIDE=17,FAST=1.3;
export function duelPose(actors,d,f,next,partial,dt,size,reduced=false){
  let p=actors.get(f.seat);
  if(!p){
    p={x:f.x,z:f.z,tick:d.tick,hp:f.hp,shield:f.shield,death:0,hit:0,swings:0,travel:0,ox:0,oz:0,vx:0,vz:0,dash:0};
    actors.set(f.seat,p);
  }
  const prevX=p.x,prevZ=p.z,to=f.hp&&next?.fighters.find(t=>t.seat===f.seat)||f;
  const tick=d.tick!==p.tick,jump=d.tick<p.tick-12||d.tick-p.tick>12;
  const x=lerp(f.x,to.x,partial),z=lerp(f.z,to.z,partial),snap=jump||reduced||p.rx===undefined;
  if(snap)p.ox=p.oz=0;
  else if(tick||next!==p.next||f.x!==p.fx||f.z!==p.fz){
    p.ox+=p.rx+p.vx*dt-x;p.oz+=p.rz+p.vz*dt-z;
  }
  const step=Math.hypot(to.x-f.x,to.z-f.z);
  if(dt>0){p.vx=(to.x-f.x)*10;p.vz=(to.z-f.z)*10;}
  p.rx=x;p.rz=z;p.fx=f.x;p.fz=f.z;p.next=next;p.tick=d.tick;
  const settle=Math.exp(-GLIDE*dt);
  p.ox*=settle;p.oz*=settle;
  p.dash=step>FAST||Math.hypot(p.ox,p.oz)>FAST?1:Math.max(0,p.dash-dt*7);
  p.x=x+p.ox;p.z=z+p.oz;
  const moved=Math.hypot(p.x-prevX,p.z-prevZ),distance=snap||p.dash===1?0:moved/size;
  p.travel+=distance;
  const turn=faceToward(p,to.heading,dt,f.attack||f.swing?54:38,snap);
  p.heading=p.facing;
  const loss=p.hp-f.hp,blocked=loss===0&&p.shield>f.shield;
  const flash=(loss>0||blocked)&&d.effects.find(e=>e.kind==='hit'&&e.life===e.maxLife&&
    (loss>0||e.blocked)&&Math.hypot(f.x-e.x,f.z-e.z)<f.radius+.2);
  if(loss>0||flash){
    const source=flash&&d.fighters.find(a=>a.seat===flash.seat);
    const angle=source?Math.atan2(source.x-f.x,source.z-f.z)-p.heading:0;
    p.hit=1;
    p.impact={front:Math.cos(angle),side:Math.sin(angle),blocked,
      force:.56+ease(loss/(f.maxHp*.16))};
  }else p.hit=Math.max(0,p.hit-4*dt);
  p.death=f.hp?0:Math.min(1,p.death+dt*(d.winner&&!reduced?.95:1.58));
  p.hp=f.hp;p.shield=f.shield;p.f=f;p.size=size;

  // A stance duel shows the real windup. In older recordings basic attacks
  // resolve instantly. Raise the weapon in range
  // during the last two cooldown ticks and meet the confirmed hit at .44.
  // An aimed cast uses a quick release, never a speculative attack.
  const kit=fighterKit(f);
  let nearest=Infinity;
  for(const foe of d.fighters)if(foe.team!==f.team&&foe.hp>0)
    nearest=Math.min(nearest,Math.hypot(foe.x-f.x,foe.z-f.z));
  const fighting=f.hp>0&&!f.stun&&!d.winner&&d.tick>=d.start;
  const ready=fighting&&(nearest<kit.range+1.5||f.attack);
  const fresh=f.attack&&(f.attack>p.lastAttack||p.lastAttack===undefined||
    !f.stance&&tick&&f.cd.basic>p.basic);
  if(fresh){
    p.swings++;
    p.strike=d.effects.some(e=>e.seat===f.seat&&(e.kind==='strike'||e.kind==='miss')&&e.life===e.maxLife);
  }
  let attack=Infinity;
  if(fighting&&f.swing){
    attack=.44*clamp01((f.swing.from-f.swing.left+partial)/f.swing.from);
  }else if(fighting&&f.attack){
    const t=clamp01((4-f.attack+partial)*.25);
    // Hold the moment of contact for an instant.
    attack=p.strike?.44+.56*clamp01((t-.14)/.86):t<.18?.44*t/.18:.44+.56*(t-.18)/.82;
  }else if(fighting&&!f.stance&&nearest<=kit.range&&f.cd.basic>0&&f.cd.basic<=2){
    attack=.44*clamp01((2-f.cd.basic+partial)/2);
  }
  p.basic=f.cd.basic;p.lastAttack=f.attack;
  p.motion={delta:dt,distance,travel:p.travel,speed:kit.speed*10/size,turn,
    walk:!snap&&!p.dash&&fighting?clamp01(step/kit.speed):0,
    ready:lerp(p.motion?.ready||0,ready?1:0,1-Math.exp(-dt*18)),
    tight:ease((2-nearest)/.9),attack,attackIndex:p.swings+Number(!f.attack),
    death:p.death,fall:p.death?p.impact:undefined,spawn:1,hit:p.hit,impact:p.hit?p.impact:undefined,guard:f.guard?1:f.shield?.789:0};
  return p;
}
