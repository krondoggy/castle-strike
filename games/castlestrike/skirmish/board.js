import { bodyRadius } from '../src/tactics.js';

// Row-major in the editor, tactical view and save file. Rank 0 is the rear.
// All files run west to east. The far side mirrors only the X axis.
export const RANKS=10, FILES=10, CAPACITY=RANKS*FILES;
export const TEAM_LIMIT=2*CAPACITY;
// Camera targets follow the defenses in the current match, including replays.
export const castleFocus=s=>s.muster?.fieldV2
  ? Math.abs(s.structures.find(b=>b.kind==='castle').x) : KEEP_X-5;
export const KEEP_X=90, OUTER_X=42, INNER_X=76;
// Make room behind the inner wall for the front rank of a full deployment.
export const WALLED_INNER_X=70;
export const CAMPS=[{x:-118,z:0},{x:-118,z:-34},{x:-118,z:34}];
// Half-widths in world meters. Every file clears the towers and the bridge
// at its actual camp spacing, including the two outermost siege engines.
export const TOWER_Z=13;
export const YARD_WIDTH=22.5,YARD_DEPTH=2*(TOWER_Z-1.22);
export const FILE_SPACING=YARD_WIDTH/RANKS, ROW_SPACING=YARD_DEPTH/FILES;
// The outer three rows on either edge are measured from actual camp points,
// including free placements that use an unrelated storage slot.
export const assignedFlank=(z,o)=>o.side==='north'?z<=-2*ROW_SPACING:z>=2*ROW_SPACING;
export const FIELD=Object.freeze({bridgeX:14,bridgeZ:15.3,battlefieldZ:16,rowSpacing:ROW_SPACING});
export const rankOf=slot=>slot%RANKS;
export const fileOf=slot=>Math.floor(slot/RANKS);
export const isSlot=slot=>Number.isInteger(slot)&&slot>=0&&slot<CAPACITY;
export const direction=i=>i<3?1:-1;
// Slots identify recruits for orders and saves. A point is a continuous
// offset from the center of camp, independent of its storage slot.
// Keep the original projection when changing the number of guide squares.
export const depthScale=.672;
// The camp is a projection of the lane. These are the same ground circles
// the simulation uses, stretched on the horizontal axis in the editor.
export const radius=id=>bodyRadius({unitId:id});
export const distance=(p,q)=>Math.hypot((q.x-p.x)*depthScale,q.z-p.z);
const maxX=id=>YARD_WIDTH/2-radius(id)/depthScale;
const maxZ=id=>YARD_DEPTH/2-radius(id);
const limit=(n,bound)=>Math.min(bound,Math.max(-bound,n));
export const centerOf=slot=>({
  x:(rankOf(slot)-(RANKS-1)/2)*FILE_SPACING,
  z:(fileOf(slot)-(FILES-1)/2)*ROW_SPACING,
});
export const validPoint=(p,id)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&
  Math.abs(p.x)<=maxX(id)&&Math.abs(p.z)<=maxZ(id);
export const pointOf=(slot,unit)=>unit?.point??centerOf(slot);
export const pointAt=(x,y,id)=>({
  x:limit(Math.round((x-.5)*YARD_WIDTH*1000)/1000,maxX(id)),
  z:limit(Math.round((y-.5)*YARD_DEPTH*1000)/1000,maxZ(id)),
});
export const gridSlot=p=>Math.floor((p.z/YARD_DEPTH+.5)*FILES)*RANKS+
  Math.floor((p.x+YARD_WIDTH/2)/FILE_SPACING);
export const previewPosition=(i,slot,unit)=>{
  const p=pointOf(slot,unit);
  return {x:CAMPS[i].x+p.x,z:CAMPS[i].z+p.z};
};
// Keep the original front-to-back depth and the full width of the camp.
export const position=(i,slot,unit)=>{
  const p=pointOf(slot,unit);
  return {x:direction(i)*(-KEEP_X+14.3+p.x*depthScale),z:p.z};
};
export function fits(slots,p,except=-1,id=slots[except]?.id,skip=-1){
  const r=radius(id);
  return validPoint(p,id)&&slots.every((u,j)=>!u||j===except||j===skip||
    distance(p,pointOf(j,u))+1e-8>=r+radius(u.id));
}
export function canSwap(slots,a,b){
  const first=slots[a],second=slots[b];
  return !!first&&!!second&&a!==b&&fits(slots,pointOf(b,second),a,first.id,b)&&
    fits(slots,pointOf(a,first),b,second.id,a);
}
// A free point may share a guide square with another recruit.
export function openSlot(slots,p,from=-1){
  const preferred=gridSlot(p);
  if(!slots[preferred])return preferred;
  if(from>=0)return from;
  return slots.findIndex(u=>!u);
}
export function setPoint(unit,point){
  if(point)unit.point={x:point.x,z:point.z};
  else delete unit.point;
}
export const advanceOrder=Array.from({length:CAPACITY},(_,n)=>
  (n%FILES)*RANKS+RANKS-1-Math.floor(n/FILES));

// Versions 7 and 8 used a 6x8 board. Earlier 5x3 saves migrate through it.
export const LEGACY_CAPACITY=48;
export const legacyCenterOf=slot=>({x:(slot%6-2.5)*3.75,z:(Math.floor(slot/6)-3.5)*3.12});
export function oldSlot(n){
  if(!Number.isInteger(n)||n<0||n>=15)throw Error('Invalid old formation square.');
  return [0,3,7][Math.floor(n/5)]*6+[0,1,2,4,5][n%5];
}
export const works={
  mine0:{x:-151,z:-7},mine1:{x:-151,z:7},
  hall:{x:-143,z:0},armory:{x:-135.5,z:-7},academy:{x:-135.5,z:7},
};
// Frontier estates fill the land behind each drill yard. The east bank
// mirrors X only, keeping both sides' mine entrances facing the camera.
export const estate={
  mine0:{x:-207,z:-14},mine1:{x:-211,z:13},
  hall:{x:-159,z:0},armory:{x:-141,z:-13},academy:{x:-141,z:13},
};
export const ESTATE_WIDTH=96, ESTATE_DEPTH=60, ESTATE_X=-178;
export const estates=[1,-1].flatMap(sign=>[0,-ESTATE_DEPTH,ESTATE_DEPTH].map(z=>({x:sign*ESTATE_X,z})));
export const MINES=[
  {name:'Gold mine',cost:120,bonus:7,...works.mine0},
  {name:'Deep mine',cost:155,bonus:13,...works.mine1},
];

export function deploymentOrder(slots){
  if(!slots.some(p=>p?.point))return advanceOrder;
  // Keep the same tiebreaker as old formations on a crowded battlefield.
  return advanceOrder.filter(j=>slots[j]).sort((a,b)=>pointOf(b,slots[b]).x-pointOf(a,slots[a]).x);
}
