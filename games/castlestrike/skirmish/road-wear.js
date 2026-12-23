import { damageStage } from '../src/castle-model.js';

const TAU=Math.PI*2;
const noise=n=>{const k=Math.sin(n*78.234)*72345.24;return k-Math.floor(k);};
const dir=team=>team==='player'?-1:1;
const losses=(rows,i)=>Math.min(8,Math.floor(((rows?.[i]?.losses||0)+
  (rows?.[i+1]?.losses||0)+(rows?.[i+2]?.losses||0))/5));

// Fold the public casualty totals and the buildings' damage states into
// a compact cache key. Reconstruct the wear on load without saving decals.
export function wearKey(state){
  const rows=state.muster?.ledger?.rows;
  let key=losses(rows,0)*9+losses(rows,3);
  for(const b of state.structures)key=key*4+damageStage(b);
  return key;
}
// At most 16 weapons/track marks and two patches per damaged keep or tower.
export const WEAR_LIMIT=36;
// A gate can leave rubble across three bays and a crater at the center.
export const WALL_WEAR_LIMIT=4*4;
export function roadWear(state){
  const patches=[];
  const drop=(type,x,z,size,angle,stretch,alpha)=>patches.push({type,x,z,size,angle,stretch,alpha});
  for(const side of [-1,1]){
    const n=losses(state.muster?.ledger?.rows,side<0?0:3);
    for(let i=0;i<n;i++){
      const j=i+side*29,x=side*(10.7+5.2*i+noise(j)*2.4);
      const z=(2+noise(j+19)*9.6)*(i%2===0?side:-side);
      if(i%3===2)drop('ruts',x,z,10,noise(j+1)*.27-.135,.52,.88);
      else drop(side<0?'westArms':'eastArms',x,z,3.3+noise(j+7)*1.2,noise(j+2)*TAU,.9,.77);
    }
  }
  for(const b of state.structures){
    const stage=damageStage(b);
    if(!stage)continue;
    const fort=b.kind==='castle',d=dir(b.team);
    if(b.kind==='gate'){
      for(let i=0;i<stage;i++){
        drop('rubble',b.x-d*.9,b.z+(i-1)*26/3,5.3+stage*.93,d*(i-.5)*.58,1.13,.5+.15*stage);
      }
      if(stage>=2)drop('crater',b.x-d*2.8,b.z,5.2,d*.35,.92,.77);
      continue;
    }
    const x=b.x-d*(fort?4.8:1.3),z=b.z+(fort?3.6:-1.2*Math.sign(b.z));
    drop('rubble',x,z,(fort?7:4.5)+stage*1.45,d*.27,.9,.49+.16*stage);
    if(stage>=2)drop('crater',x-d*(fort?4.3:3),z-(fort?7:Math.sign(b.z)*.7),fort?7:4,d*.26,.81,.67);
  }
  return patches;
}

// These four tiles share the existing scar atlas and draw call.
export function drawWearTile(c,key,r){
  const block=(x,y,w,h,angle,color)=>{
    c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.fillRect(-w/2,-h/2,w,h);c.restore();
  };
  if(key==='ruts'){
    for(const d of [-1,1]){
      for(let i=0;i<70;i++){
        const x=r()*144-72,y=d*32+(r()-.5)*8;
        block(x,y,6+r()*18,1+r()*6,r()*.22-.11,i%4?'#37232046':'#56392e59');
        if(i%5===0)block(x,y+7,8+r()*7,1+r()*2,.05,'#edb57754');
      }
    }
    return;
  }
  const soot=c.createRadialGradient(0,0,0,0,0,87);
  soot.addColorStop(0,'#1b1115ee');soot.addColorStop(.53,'#241413b8');soot.addColorStop(1,'#2a191500');
  c.fillStyle=soot;c.fillRect(-88,-88,176,176);
  if(key==='rubble'){
    for(let i=0;i<85;i++){
      const a=r()*TAU,k=77*r(),x=k*Math.cos(a),y=k*Math.sin(a);
      const w=4+r()*17*(1-k*.009);
      block(x,y+2,w+1,w*.78,a,'#1b1421db');
      block(x,y,w,w*.68,a,i%2?'#746662':'#544956');
      block(x,y-1,w*.73,w*.43,a,i%2?'#ad9073':'#766c70');
      if(i%6===0)block(x+4,y+2,5,1.55,a,'#f68833');
    }
    return;
  }
  // Broken spear and a studded shield in the fallen side's colours.
  block(-12,-12,133,8,-.88,'#160d14');
  block(-12,-14,133,5,-.88,'#c58f58');
  block(31,-67,19,10,-.88,'#d2c8af');
  block(21,29,58,8,-.59,'#3b2320');
  block(21,27,58,4,-.59,'#e7cb9b');
  for(const [radius,color] of [[33,'#211925'],[30,'#c7a057'],[26,key==='westArms'?'#215579':'#902a24'],[11,'#362731'],[8,'#d3b06c']]){
    c.fillStyle=color;c.beginPath();c.arc(-22,11,radius,0,TAU);c.fill();
  }
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    block(-22+19*Math.cos(a),11+19*Math.sin(a),5,3,a,'#efce99');
  }
  for(let i=0;i<28;i++){
    const a=TAU*r(),k=34+38*r();
    block(-12+Math.cos(a)*k,Math.sin(a)*k,3+8*r(),2+4*r(),a,i%3?'#291a1aae':'#876348df');
  }
  block(-14,-11,28,5,-1.24,'#120b12');
  block(-17,4,8,4,.6,'#120b12');
  block(-26,-8,12,2,.5,'#f8e3c7');
  block(-23,24,15,2,-.33,'#fff4ce');
}
