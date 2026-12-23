import {clamp01,ease,faceToward,lerp} from '../src/render-motion.js';
import {fighterKit} from './evolution.js';

// Fresh shots have not moved yet, including the second arrow of a twin
// volley. Keep both the head and the tail on the correct side of the bow.
export function duelShot(shot, caster, partial) {
  if(shot.wait)return null;
  const range=fighterKit(caster)[shot.action].range;
  const reach=Math.max(0,range-shot.left);
  const retreat=Math.min(1-partial,reach/Math.hypot(shot.vx,shot.vz));
  return {x:shot.x-retreat*shot.vx,z:shot.z-retreat*shot.vz,
    trail:Math.max(0,reach-retreat*Math.hypot(shot.vx,shot.vz))};
}

// A duelist advances one confirmed step every 100 ms. Interpolate across
// the whole step so that their speed does not surge on each new tick.
export function duelPose(actors,d,f,partial,dt,size,reduced=false,interval=0){
  let p=actors.get(f.seat);
  if(!p){
    p={x:f.x,z:f.z,tx:f.x,tz:f.z,tick:-1,hp:f.hp,shield:f.shield,death:0,hit:0,swings:0,travel:0};
    actors.set(f.seat,p);
  }
  const prevX=p.x,prevZ=p.z;
  const tick=d.tick!==p.tick;
  const change=f.x!==p.tx||f.z!==p.tz;
  const elapsedTicks=d.tick-p.tick;
  const jump=elapsedTicks<0||elapsedTicks>(interval?Math.ceil(interval*10)+1:1);
  const dash=change&&(!tick||Math.hypot(f.x-p.tx,f.z-p.tz)>Math.max(1.35,elapsedTicks*.85)||
    d.effects.some(e=>e.kind==='dash'&&e.seat===f.seat&&e.maxLife-e.life<Math.max(1,elapsedTicks)));
  const snap=jump||dash||reduced||!f.hp;
  if(tick||change){
    p.ax=snap?f.x:interval?p.x:p.tx;p.az=snap?f.z:interval?p.z:p.tz;
    p.tx=f.x;p.tz=f.z;p.tick=d.tick;
    p.blend=0;
  }
  // Remote batches can span three or four steps. Continue from the last
  // rendered position when a reply arrives early. Never predict past a wall.
  p.blend=interval?clamp01(p.blend+dt/interval):partial;
  p.x=lerp(p.ax,p.tx,p.blend);p.z=lerp(p.az,p.tz,p.blend);
  const distance=snap?0:Math.hypot(p.x-prevX,p.z-prevZ)/size;
  p.travel+=distance;
  const turn=faceToward(p,f.heading,dt,f.attack?54:38,snap);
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
  p.death=f.hp?0:Math.min(1,p.death+dt*1.58);
  p.hp=f.hp;p.shield=f.shield;p.f=f;p.size=size;

  // Basic attacks resolve instantly in a duel. Raise the weapon in range
  // during the last two cooldown ticks and meet the confirmed hit at .44.
  // An aimed cast uses a quick release, never a speculative attack.
  const kit=fighterKit(f);
  let nearest=Infinity;
  for(const foe of d.fighters)if(foe.team!==f.team&&foe.hp>0)
    nearest=Math.min(nearest,Math.hypot(foe.x-f.x,foe.z-f.z));
  const fighting=f.hp>0&&!f.stun&&!d.winner&&d.tick>=d.start;
  const ready=fighting&&(nearest<kit.range+1.5||f.attack);
  const fresh=f.attack&&(f.attack>p.lastAttack||p.lastAttack===undefined||
    tick&&f.cd.basic>p.basic);
  if(fresh){
    p.swings++;
    p.strike=d.effects.some(e=>e.seat===f.seat&&e.kind==='strike'&&e.life===e.maxLife);
  }
  let attack=Infinity;
  if(fighting&&f.attack){
    const t=clamp01((4-f.attack+partial)*.25);
    attack=p.strike?.44+.56*t:t<.18?.44*t/.18:.44+.56*(t-.18)/.82;
  }else if(fighting&&nearest<=kit.range&&f.cd.basic>0&&f.cd.basic<=2){
    attack=.44*clamp01((2-f.cd.basic+partial)/2);
  }
  p.basic=f.cd.basic;p.lastAttack=f.attack;
  p.motion={delta:dt,distance,travel:p.travel,speed:kit.speed*10/size,turn,
    walk:!snap&&fighting&&(!interval||distance>0)?clamp01(Math.hypot(p.tx-p.ax,p.tz-p.az)/kit.speed):0,
    ready:lerp(p.motion?.ready||0,ready?1:0,1-Math.exp(-dt*18)),
    tight:ease((2-nearest)/.9),attack,attackIndex:p.swings+Number(!f.attack),
    death:p.death,fall:p.death?p.impact:undefined,spawn:1,hit:p.hit,impact:p.hit?p.impact:undefined,guard:f.shield?.789:0};
  return p;
}
