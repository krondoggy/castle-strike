import { DUEL_X, DUEL_Z, DUEL_SPAWN } from './duel-skills.js';

// Old saves and command replays keep their original map. Movement, spawn
// marks, cursor projection and damage checks share the same bounds in metres.
const classic={X:18,Z:11,spawn:13,spacing:6};
const wide={X:DUEL_X,Z:DUEL_Z,spawn:DUEL_SPAWN,spacing:7};
// One-on-one duels with a stance use a tighter ring, so the fight starts in
// seconds. Team duels (version 5) keep the wide bridge.
const close={X:14,Z:10,spawn:8,spacing:0};
export const arenaBounds=version=>version===4?close:version===2?classic:wide;
export const PILLAR_HP=260;
// A pair of posts behind each outside flank creates a sheltered route back
// to the fight. Order by x, then z, to match the mirrored network snapshot.
export function pillars(version){
  const columns=[[-5.75,4.8],[5.75,4.8]];
  if(version===3||version===5){
    columns.unshift([-18,10.75]);
    columns.push([18,10.75]);
  }
  return columns.flatMap(([x,offset])=>[-offset,offset].map(z=>({x,z,radius:1.14,hp:PILLAR_HP})));
}
export const VENTS=[-1,1].map(i=>({x:0,z:i*7.85,radius:2.05}));
export const WARNING=16;
export const untilFlare=d=>(d.start+640+42-d.tick)%64;

// The return value is the distance along a *unit* ray to the entry point.
// Swept circles prevent a dash or a fast projectile from skipping an obstacle.
export function intercept(cover,from,dx,dz,limit,radius){
  let best;
  for(const stone of cover){
    if(!stone.hp)continue;
    const x=stone.x-from.x,z=stone.z-from.z,dot=x*dx+z*dz;
    if(dot<=0)continue;
    const disc=(radius+stone.radius)**2-(x*dz-z*dx)**2;
    if(disc<=1e-8)continue;
    const t=Math.max(0,dot-Math.sqrt(disc));
    if(t<=limit&&(!best||t<best.t))best={stone,t};
  }
  return best;
}
export function obstacle(cover,a,b,radius=0){
  const x=b.x-a.x,z=b.z-a.z,len=Math.hypot(x,z);
  if(len>1e-6)return intercept(cover,a,x/len,z/len,len,radius);
}
export function stopAtStone(cover,a,b,radius){
  const hit=obstacle(cover,a,b,radius);
  if(!hit)return b;
  const r=Math.max(0,hit.t-.001)/Math.hypot(b.x-a.x,b.z-a.z);
  return {x:a.x+(b.x-a.x)*r,z:a.z+(b.z-a.z)*r};
}

// After separating two heroes or receiving a pull, the nearest surface
// takes precedence over the movement goal.
export function outside(cover,p,radius){
  for(const stone of cover){
    if(!stone.hp)continue;
    const dx=p.x-stone.x,dz=p.z-stone.z,dist=Math.hypot(dx,dz);
    if(dist>=radius+stone.radius)continue;
    const r=radius+stone.radius+.002;
    p.x=stone.x+(dist?dx/dist:0)*r;
    p.z=stone.z+(dist?dz/dist:1)*r;
  }
  return p;
}

// Pass around a post on the side closest to the straight line. Walking into
// cover is legal: the goal snaps to its face, leaving the player in shelter.
export function waypoint(cover,f){
  const goal=f.goal;
  const hit=obstacle(cover,f,goal,f.radius);
  if(!hit)return goal;
  const {stone}=hit,r=stone.radius+f.radius;
  if(Math.hypot(stone.x-goal.x,stone.z-goal.z)<r){
    f.goal=stopAtStone(cover,f,goal,f.radius);
    return f.goal;
  }
  const dx=goal.x-f.x,dz=goal.z-f.z,len=Math.hypot(dx,dz);
  const side=Math.sign((stone.x-f.x)*dz-(stone.z-f.z)*dx)||
    Math.sign(-stone.z*dx)||Math.sign(stone.x*dz)||1;
  const scale=(r+.52)*side/len;
  return {x:stone.x-dz*scale,z:stone.z+dx*scale};
}
