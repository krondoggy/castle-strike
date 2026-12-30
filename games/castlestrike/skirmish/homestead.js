import * as THREE from '../vendor/three.module.js';
import { part, bakedMesh } from '../src/model-parts.js';
import { syncInstances } from '../src/combat-effects.js';
import { estate, estates, direction, ESTATE_WIDTH, ESTATE_DEPTH, ESTATE_X } from './board.js';
import { MAX_CREW, workerPose, townCrew, townHouses, townIndustry } from './frontier.js';
import { teamSize } from './lineup.js';
import { lamps, stampTown } from './town-ground.js';
import { market, windmill, orchard, guildFrontage } from './town-props.js';
import { miniature } from '../src/figure-view.js';
import { settlement } from './settlement.js';
import { guilds, cottage, worker, tool, smithy, smith, anvil, strike, hammerAngle, forgeTime } from './town-craft.js';

const wood='#764024',bark='#553223',cut='#ecbb76',gold='#f5be45';
const noise=i=>{const n=Math.sin(i*72.11+33)*21475;return n-Math.floor(n);};
export const village={x:-173,z:-16};
// Extend the back row past the Keep, leaving the foreground clear of its spires.
export const plots=[
  [0,2.75,-.07],[-7,2.5,.15],[7,2.4,-.17],[.6,-3.1,.05],[-6.6,-3.4,.09],[7.5,-3.6,-.11],
  [-13.8,2.2,.08],[14.2,-4.48,-.1],[-13.5,-3.6,-.05],[20.9,-3.42,.09],
];

// Bake the woodland edge, rock face, log stacks and fences once. All six
// districts reuse the geometry, with their own banners and working crews.
function terrain(){
  const p=[],near=[],far=[];
  function pine(x,z,h){
    part(near,'taper',bark,x,h*.24,z,.49,h*.53,.49);
    part(far,'box',bark,x,h*.24,z,.42,h*.53,.42);
    const shade=noise(x+z)>.44?['#16433c','#22684e','#5a9658']:['#254b37','#578740','#9faf48'];
    for(let j=0;j<3;j++){
      const w=h*(.69-.13*j);
      part(near,'cone',shade[j],x,h*(.45+.2*j),z,w,h*.58,w,0,x,.035);
      part(far,'pyramid',shade[j],x,h*(.45+.2*j),z,w*1.08,h*.58,w*1.08,0,x,.035);
    }
  }
  const mine=estate.mine0,grove=estate.mine1;
  // Leave the two dirt paths clear, including the front row of the forest.
  for(let i=0;i<138;i++){
    const x=-232+noise(i)*102;
    pine(x,(i%2?1:-1)*(24.6+noise(i+140)*5.2),2.7+noise(i+89)**2*5.2);
  }
  for(let j=0;j<96;j++)pine(-241+noise(j+112)*20,noise(j+92)*55-27,4+noise(j+62)*6);
  for(let n=0;n<65;n++){
    const x=grove.x-12+noise(n+35)*15,z=grove.z-8+noise(n+44)*17;
    if(x>grove.x-7.5&&z>grove.z-2.5)continue;
    pine(x,z,4+noise(n+67)*5.5);
  }
  for(let n=0;n<56;n++){
    const x=mine.x-13+noise(n+92)*22,z=mine.z-8+noise(n+81)*8;
    part(p,'rock',n%2?'#65717a':'#434852',x,.68,z,5.1,2.6+noise(n+91)*8,5.5,.12,n,.26);
    if(n%3===0)part(p,'rock',gold,x,2.4,z+1.4,2,2.6,1.65,.3,n,.92);
  }
  // The fork separates the mine and logging trails. Short trees and
  // boulders break up open ground without hiding workers or stockpiles.
  for(const [x,z,n] of [[-217,0,12],[-136,22,4]]){
    for(let k=0;k<n;k++){
      const px=x+(noise(k+x)-.5)*10,pz=z+(noise(k+z)-.5)*5;
      if(k%3)pine(px,pz,3+noise(k+z)*3.5);
      else part(p,'rock','#77796a',px,.35,pz,2.8,2.5,2.9,.2,k);
    }
  }
  function fence(start,z,n){
    for(let j=0;j<=n;j++){
      const x=start+2.6*j;
      part(p,'box',wood,x,.78,z,.38,1.7,.38);
      part(p,'pyramid','#c19959',x,1.77,z,.62,.48,.62,0,Math.PI/4);
    }
    for(const y of [.58,1.28])part(p,'box',wood,start+n*1.3,y,z,n*2.6,.21,.29);
  }
  for(const side of [-1,1]){
    fence(-173,side*22.7,15);
    fence(-203,side*22.7,9);
    for(let j=0;j<24;j++){
      const x=-205+noise(j+7)*70,z=side*(21+noise(900+j)*3);
      if(z<0&&Math.abs(x-village.x)<18)continue;
      // Leave the mill wheel clear of the boulders along the fence.
      if(z>0&&z<23&&Math.abs(x-(workshops[1].x-1.77))<3)continue;
      part(p,'rock',j%3?'#475637':'#6f7e3b',x,.48,z,2,1+noise(j),2,.11,j);
    }
  }
  timberShelter(p,near,grove.x-1.65,grove.z+4.1);
  function logPile(x,z){
    for(let j=0;j<7;j++){
      const px=x+(j%4)*.86+(j>=4?.43:0),y=.43+(j>=4?.76:0);
      part(p,'cylinder',wood,px,y,z,.86,4.8,.86,Math.PI/2);
      part(p,'cylinder',cut,px,y,z+2.42,.72,.09,.72,Math.PI/2);
    }
  }
  logPile(grove.x+8,grove.z+4.3);
  for(let j=0;j<8;j++){
    const x=grove.x+3+(j%2)*1.5,z=grove.z-5+j*1.42;
    part(p,'taper',bark,x,.49,z,1.32,1,1.32);
    part(p,'cylinder',cut,x,.99,z,.96,.06,.96);
  }
  function oreCart(x,z){
    for(const d of [-1,1]){
      part(p,'box',bark,x+d*.9,1,z,.19,1.58,2.65);
      part(p,'box',wood,x,.98,z+d*1.23,1.9,1.38,.19);
      for(const e of [-1,1])part(p,'cylinder','#36343a',x+d*1.05,.55,z+e*.94,1,.23,1,0,0,Math.PI/2);
    }
    for(let i=0;i<9;i++)part(p,'rock',i%2?gold:'#ffe999',x+(i%3-1)*.55,1.68,z+(Math.floor(i/3)-1)*.7,.94,1.03,.96,.4,i);
  }
  oreCart(mine.x+9,mine.z-1);
  market(p,near);
  for(const [x,z] of lamps){
    part(p,'taper',bark,x,1.28,z,.35,2.6,.35);
    part(p,'box','#472e1e',x,2.65,z,.9,.21,.9);
    part(p,'cylinder','#ffdc69',x,3.19,z,.65,.9,.65);
    part(p,'pyramid','#593a24',x,3.84,z,1.45,.53,1.45,0,.785);
  }
  for(let i=0;i<640;i++){
    const x=-213+noise(60+i)*78,z=(i%2?1:-1)*(1+noise(390+i)*24);
    if(Math.abs(z)<5||Math.abs(Math.abs(z)-(.2*(-x-164)+3))<4||
      x>-189&&x<-173&&z>12||Math.hypot(x+141,Math.abs(z)-13)<6)continue;
    part(near,'cone',i%4?'#779748':'#9eb259',x,.27,z,.42,1,.39,0,0,.3);
    if(i%3===0)part(near,'rock',i%2?'#feda7d':'#dba5ca',x-.1,.7,z,.37,.36,.39);
  }
  // A single bounding sphere for the 110m-wide strip reached well into
  // combat and both neighbouring camps. Separate the two tree lines, the
  // woodlands and the keep so a sliver of fence never draws a whole forest.
  const strips=Array.from({length:6},()=>[]);
  for(const tree of near)strips[(tree.x<-169?0:3)+(tree.z<-18?0:tree.z>18?2:1)].push(tree);
  const halves=parts=>[parts.filter(piece=>piece.x<-169),parts.filter(piece=>piece.x>=-169)];
  return [
    ...strips.map(parts=>({parts,distant:false})),
    ...halves(far).map(parts=>({parts,distant:true})),
    ...halves(p).map(parts=>({parts})),
  ].map(({parts,distant})=>{
    const mesh=bakedMesh(parts);
    mesh.geometry.computeBoundingBox();
    return {mesh,distant};
  });
}

// Cottages and unused orchard plots each take one draw per visible village.
function buildVillage(house,garden=false){
  const row=new THREE.InstancedMesh(house.geometry,house.material,plots.length);
  row.position.set(village.x,0,village.z);
  row.castShadow=row.receiveShadow=true;
  plots.forEach(([x,z,angle],j)=>{
    const matrix=new THREE.Matrix4().makeRotationY(angle);
    matrix.scale(new THREE.Vector3(1,1+.16*Math.sin(j*4.85),1));
    // As houses grow from the middle, trees disappear in reverse order.
    row.setMatrixAt(garden?plots.length-1-j:j,matrix.setPosition(x,0,z));
    if(!garden)row.setColorAt(j,new THREE.Color(['#ffffff','#ffd6b4','#f5dfec','#ffedbc'][j%4]));
  });
  // Bound every plot before reducing the count for a new game.
  row.computeBoundingSphere();
  row.count=garden?plots.length-1:1;
  return row;
}

// Outboard of the last worker track, between the lamps and the fence.
export const workshops=[
  {job:'gold',x:estate.mine0.x+13.7,z:estate.mine0.z-1.5},
  {job:'lumber',x:estate.mine1.x+17.7,z:estate.mine1.z+5.6},
];

const shingles=['#438982','#347372','#29605f','#214d50'];
// The shelter and the upgraded sawmill share a pitched, shingled roof.
// Local +Z faces the viewer on both banks.
function millRoof(p,x,y,z,depth,trim){
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      part(p,'box',shingles[i],x+side*(.45+.9*i),y-.28-.56*i,z,1.23,.24,depth,0,0,-side*.53);
    }
    part(p,'box',wood,x+side*1.8,y-1.17,z+depth*.5,4.4,.38,.37,0,0,-side*.56);
    part(p,'box',trim,x+side*1.8,y-1.1,z+depth*.5+.18,4.4,.14,.11,0,0,-side*.56);
  }
  part(p,'box',trim,x,y+.08,z,.4,.36,depth+.7);
  part(p,'box',bark,x,y-1.3,z+depth*.5,.34,2.32,.3);
  part(p,'box',trim,x,y-1.36,z+depth*.5+.21,.81,.81,.22,0,0,Math.PI/4);
}

// Open log store on the near side of the clearing, clear of the busiest
// worker lane. Its timbers stay visible on the map, the cut ends up close.
function timberShelter(p,near,x,z){
  millRoof(p,x,6.04,z,3.85,cut);
  part(p,'box','#3a2724',x,1.82,z-1.36,5.9,3.67,.33);
  for(const d of [-1,1]){
    part(p,'box',wood,x+d*2.73,2.03,z+1.19,.51,4.06,.54);
    part(p,'box','#9d7952',x+d*2.73,.46,z+1.19,.83,.94,.83);
    part(near,'box',cut,x+d*2.25,3.08,z+1.24,.28,1.55,.29,0,0,-d*.82);
    part(near,'box',bark,x+d*2.74,3.08,z+1.19,.64,.32,.62);
  }
  part(p,'box',wood,x,3.72,z+1.41,6.85,.45,.5);
  for(let row=0;row<3;row++){
    for(let i=0;i<4-row;i++){
      const px=x+(i-1.5+row*.5)*1.08,py=.56+row*.94;
      part(p,'facet',i%2?bark:wood,px,py,z,1.14,3.05,1.14,Math.PI/2);
      part(near,'facet',cut,px,py,z+1.55,.91,.07,.91,Math.PI/2);
    }
  }
}

function headframe(rank){
  const p=[],lift=[];
  part(p,'box','#544c49',0,.26,0,6,.52,3.9);
  part(p,'box','#291f21',0,.54,0,3.6,.1,2.5);
  for(const d of [-1,1]){
    for(const side of [-1,1]){
      part(p,'box',wood,d*2,3,side*1.35,.55,5.9,.55,0,0,d*.13);
      part(p,'box','#858280',d*2.32,.8,side*1.35,.88,.82,.88);
      part(p,'box','#47404a',d*2.22,1.39,side*1.35,.72,.32,.72);
      part(p,'box',cut,d*2,3,0,.28,4.7,.31,side*.59,0,d*.13);
    }
    part(p,'box',bark,0,5.85,d*1.35,4.8,.54,.6);
    part(p,'box','#bd7937',0,4.55,d*1.35,4.5,.3,.42);
    part(p,'box','#393840',d*1.63,5.85,0,.83,.62,3.46);
    part(p,'box',gold,d*1.63,5.86,1.75,.44,.44,.19,0,0,.785);
    part(lift,'box','#e0b46d',d*.45,1.96,0,.13,3.32,.13);
  }
  part(p,'cylinder','#49444a',0,5.86,0,1.52,3.95,1.52,Math.PI/2);
  for(const z of [-.63,0,.63])part(p,'drum','#c28c58',0,5.86,z,1.67,.52,1.67,Math.PI/2);
  part(p,'torus',gold,0,5.86,2.19,1.98,1.98,2.2);
  for(let i=0;i<3;i++)part(p,'box',cut,0,5.86,2.19,.22,1.99,.22,0,0,i*Math.PI/3);
  part(p,'cylinder',gold,0,5.86,2.26,.67,.49,.67,Math.PI/2);
  part(lift,'box',wood,0,0,0,2.46,1.14,1.94);
  for(const d of [-1,1]){
    part(lift,'box','#393840',0,d*.45,0,2.59,.2,2.05);
    part(lift,'box',cut,d*.95,0,1.01,.18,.97,.14);
  }
  for(let j=0;j<7;j++)part(lift,'rock',j%2?gold:'#fff09b',j%3*.72-.72,.66,j<6?(j<3?.45:-.45):0,.96,1.25,.96,.12,j);
  if(rank>=2){
    // Stone furnace and a banded flue beside the winding tower.
    part(p,'taper','#746f70',3.6,1.63,0,3,3.26,3);
    part(p,'arch',bark,3.6,1.15,1.24,1.62,2,.47);
    part(p,'arch','#ff9b27',3.6,.99,1.5,1.2,1.46,.12);
    part(p,'arch','#ffe276',3.6,.69,1.58,.73,.84,.09);
    part(p,'cylinder','#824933',3.6,4,0,1.52,2,1.52);
    for(const y of [3.3,4.9])part(p,'cylinder','#3e3b42',3.6,y,0,1.95,.41,1.95);
    part(p,'drum','#ff7024',3.6,5.1,0,1.49,.15,1.49);
    part(p,'drum','#ffdf6a',3.6,5.18,0,1.04,.05,1.04);
  }
  if(rank>=3){
    for(const d of [-1,1]){
      for(const side of [-1,1])part(p,'box',wood,side*1.63,6.66,d*1.35,.42,1.49,.42);
      for(let i=0;i<3;i++){
        part(p,'box',shingles[i],0,8.05-i*.47,d*(.37+.74*i),5.82,.27,1,d*.52);
      }
      part(p,'box',gold,0,6.82,d*2.14,5.95,.28,.28);
      part(p,'box',gold,d*2.82,8.46,0,.34,.48,.86,.39);
    }
    part(p,'box',gold,0,8.35,0,6,.38,.47);
  }
  const basket=bakedMesh(lift);
  basket.position.y=2.25;
  return [bakedMesh(p),basket];
}

function sawmill(rank){
  const p=[],wheel=[];
  part(p,'box','#655956',0,.33,0,6.4,.66,4.3);
  part(p,'box','#dda15d',0,1.98,0,5.7,2.72,3.7);
  for(const x of [-2.85,0,2.85])part(p,'box',bark,x,1.96,1.91,.4,3.18,.42);
  part(p,'box','#352720',1.42,1.72,1.87,1.86,2.36,.12);
  part(p,'box',cut,1.42,1.05,2.24,2.42,.26,.82);
  for(const d of [-1,1])part(p,'box','#ffbe4b',1.42+d*.38,2.31,1.98,.62,.72,.11);
  millRoof(p,0,5.62,0,5.08,rank===3?gold:cut);
  part(p,'box',wood,0,3.2,1.89,6.7,.44,.42);
  for(let i=-3;i<=3;i++){
    const h=2.12-Math.abs(i)*.42;
    part(p,'box',i%2?'#a86034':'#b97439',i*.77,3.32+h/2,1.86,.75,h,.26);
  }
  for(const z of [-.35,.35])part(wheel,'torus',bark,0,0,z,3.21,3.21,3.21);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    part(wheel,'box',i%2?cut:'#c18345',1.78*Math.cos(a),1.78*Math.sin(a),0,.38,.57,1.12,0,0,a);
    if(i%3===0)part(wheel,'box','#de9959',0,0,.27,.23,3.3,.31,0,0,a/2);
  }
  part(wheel,'cylinder','#4b3935',0,0,0,1,1.29,1,Math.PI/2);
  part(wheel,'facet',gold,0,0,.68,.61,.23,.61,Math.PI/2);
  if(rank>=2){
    for(let j=0;j<6;j++)part(p,'box',j%2?cut:'#bd8249',4.41,.2+j*.39,0,2.11,.35,4.38);
    for(const z of [-1.3,1.3])part(p,'box',bark,4.41,1.22,z,2.23,2.32,.29);
  }
  if(rank>=3){
    part(p,'box','#e5b475',0,6.1,0,2.21,2.43,2.19);
    part(p,'arch',bark,0,6.34,1.13,1.19,1.59,.19);
    part(p,'arch','#ffcc54',0,6.34,1.24,.73,1.06,.1);
    part(p,'box',gold,0,7.11,0,3.13,.24,3.13);
    part(p,'pyramid','#30606b',0,8.02,0,4.3,1.83,4.3,0,Math.PI/4);
    part(p,'box',gold,0,9.19,0,.19,1.57,.19);
    part(p,'sail','#f5932d',0,9.58,0,1.54,1.14,.17);
  }
  const rotor=bakedMesh(wheel);
  rotor.position.set(-1.77,2.05,3.03);
  return [bakedMesh(p),rotor];
}

function equipment(){
  const boot=[],arm=[],ore=[],logs=[];
  part(boot,'box','#473337',0,-.21,0,.27,.48,.28);
  part(boot,'box','#2c2125',0,-.45,.09,.31,.23,.49);
  part(arm,'box','#ffe5b1',0,-.17,0,.26,.4,.29);
  part(arm,'box','#cb8450',0,-.48,0,.23,.32,.25);
  part(arm,'box',bark,0,-.57,.02,.28,.24,.28);
  for(let i=-1;i<=1;i++){
    part(ore,'rock',i?gold:'#ffe999',i*.29,i?1.26:1.41,-.52,.5,.7,.52,.3,i,-i*.41);
    const y=i?1.21:1.51,z=-.59+i*.19;
    part(logs,'facet',i?wood:'#ac643a',0,y,z,.41,1.47,.41,0,0,Math.PI/2);
    for(const d of [-1,1])part(logs,'box',cut,d*.74,y,z,.04,.25,.25);
  }
  return [boot,arm,ore,logs].map(parts=>bakedMesh(parts));
}

function pose(p,i,s){
  const partial=s.status==='playing'&&!s.paused?Math.min(1,s.accumulator*10):0;
  return workerPose(p,i,partial);
}

// A handful of reusable batches per estate, independent of crew size.
// The two tool batches are submitted only during actual harvest strokes.
function workforce(base,tint,gear){
  const crew=new THREE.Group();
  base.add(crew);
  const basic=worker('alliance',tint),{pick,axe}=craft('alliance');
  const outfits=new Map([['alliance',basic.geometry]]);
  const [bodies,legs,arms,ore,logs,picks,axes]=[basic,...gear,pick,axe].map((part,i)=>{
    const batch=new THREE.InstancedMesh(part.geometry,part.material,MAX_CREW*(i===1||i===2?2:1));
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.receiveShadow=true;
    // We cull moving instances explicitly, so the first pose cannot freeze
    // the bounds. Workers never cast a silhouette on the cached ground.
    batch.frustumCulled=false;
    batch.count=0;
    crew.add(batch);
    return batch;
  });
  const root=new THREE.Object3D(),joint=new THREE.Matrix4();
  const cargo=new THREE.Matrix4().makeScale(1.32,1.32,1.32).setPosition(0,-.23,0);
  root.scale.setScalar(1.4);
  function limb(batch,x,y,angle){
    joint.makeRotationX(angle).setPosition(x,y,0).premultiply(root.matrix);
    batch.setMatrixAt(batch.count++,joint);
  }
  return (field,s,workers,scale,faction)=>{
    const x0=field.center.x*base.scale.x,z0=field.center.z-base.position.z;
    const dx=field.width*.5+3,dz=field.viewHeight/scale*.8+7;
    crew.visible=workers.length>0&&scale>2.7&&x0+dx>=ESTATE_X-ESTATE_WIDTH/2&&
      x0-dx<=estate.hall.x&&Math.abs(z0)<dz+22;
    if(!crew.visible)return;
    if(!outfits.has(faction))outfits.set(faction,worker(faction,tint).geometry);
    bodies.geometry=outfits.get(faction);
    const style=craft(faction);
    picks.geometry=style.pick.geometry;
    axes.geometry=style.axe.geometry;
    const pace=guilds[faction].pace,still=field.reducedMotion||s.status==='preparation';
    for(const batch of crew.children)batch.count=0;
    for(let j=0;j<workers.length;j++){
      const {x,z,mining,working,returning,heading}=pose(workers[j],j,s);
      if(Math.abs(x-x0)>dx||Math.abs(z-z0)>dz)continue;
      const step=still?0:Math.sin(s.time*pace*(returning?10:11.6)+j*1.65);
      const stride=working?0:step*(returning?.43:.55);
      const raise=working&&!still?strike(s.time*pace*(mining?1.42:1.12)+j*.357):0;
      root.position.set(x,working?.03:.1*Math.abs(step),z);
      root.rotation.set(working?.32-.34*raise:returning?.16:.055,heading,0,'YXZ');
      root.updateMatrix();
      bodies.setMatrixAt(bodies.count++,root.matrix);
      limb(legs,-.2,.58,stride);
      limb(legs,.2,.58,-stride);
      limb(arms,-.42,1.22,working?-.69-.46*raise:-stride);
      limb(arms,.45,1.22,working?-.99-1.74*raise:stride);
      if(working){
        const item=mining?picks:axes;
        item.setMatrixAt(item.count++,joint);
      }
      if(returning){
        const load=mining?ore:logs;
        load.setMatrixAt(load.count++,joint.multiplyMatrices(root.matrix,cargo));
      }
    }
    for(const batch of crew.children)syncInstances(batch);
  };
}

// Sample feet, cargo and machinery together. Pausing freezes this sample,
// including its fractional progress. Online routes are already at the latest
// confirmed tick, so use the offset back to the displayed battle instead.
function harvestFrame(field,s){
  const partial=s.status!=='playing'?0:s.syncInterval?field.time-s.time:Math.min(.1,s.accumulator);
  return {muster:s.muster,status:s.status,time:s.time+partial,accumulator:partial};
}

// Reuse the battlefield's effects canvas. No extra lights, transparent
// meshes or moving shadow casters are needed for the lanterns and hearths.
export function lightTown(field,leader,scale){
  const c=field.ink,t=field.reducedMotion?0:field.clock;
  const still=field.reducedMotion||field.quality==='low'||scale<6;
  const {light}=guilds[leader.faction??'alliance'];
  function glow(x,z,y,size,color,alpha){
    field.glow(x,z,y,color,size*scale,alpha);
  }
  function smoke(x,z,y){
    if(still)return;
    c.fillStyle='#eadbcc';
    for(let i=0;i<6;i++){
      const a=(t*.34+x%1+i/6+1)%1;
      const p=field.project(x+a*a*2.4+Math.sin(t*2+a*5+x)*a*.34,z,y+4.4*a);
      c.globalAlpha=.25*(1-a);
      c.beginPath();c.arc(p.x,p.y,scale*(.32+.8*a),0,Math.PI*2);c.fill();
    }
  }
  for(const [x,z] of lamps){
    glow(x,z,3.2,1.95,light,.6+.09*Math.sin(4*t+x));
    if(!still)glow(x,z,0,3.1,'#fa8422',.2);
  }
  for(const d of [-1,1]){
    glow(estate.hall.x+d*2.22,5.4,3.95,1.72,light,still?.59:.59+.06*Math.sin(7*t+d));
    const x=estate.mine0.x+(d<0?-3.3:2.7),z=estate.mine0.z+3+(d<0?1.4:0);
    glow(x,z,1.48,1.84,'#ff7319',.31+.09*Math.sin(5*t));
    if(leader.keep>=2){
      const chimney=estate.armory.x+2.2*d;
      glow(chimney,-14.27,d<0?7.83:6.94,1.63,'#ff601d',.56);
      smoke(chimney,-14.27,d<0?7.83:6.94);
    }
  }
  for(let j=0;j<Math.min(3,townHouses(leader));j++){
    const [dx,dz]=plots[j],x=village.x+dx,z=village.z+dz;
    smoke(x+1.4,z-.9,5.51*(1+.16*Math.sin(j*4.85)));
    for(const d of [-1,1])glow(x+d*1.53,z+2,1.67,1.15,light,.45);
  }
  if(still)return;
  if(leader.keep>=2){
    const time=field.renderedState?harvestFrame(field,field.renderedState).time:t;
    const {x,y,z}=anvil,age=forgeTime(time)%1;
    glow(x,z,y,1.63,'#ff6b23',.19+.55*Math.exp(-age*12));
    if(age<.52){
      c.fillStyle='#ffbd57';
      c.globalAlpha=1-age/.52;
      for(let j=0;j<7;j++){
        const p=field.project(x+(noise(j+15)-.5)*age*8,z+(noise(j+38)-.5)*age*4,
          y+(4+noise(j)*6)*age-14*age*age);
        c.fillRect(p.x,p.y,scale*.15,scale*.1);
      }
    }
  }
  for(let j=0;j<9;j++){
    const a=(j*.37+t*.43)%1;
    const p=field.project(-200+noise(j)*7+a*.55,-1+noise(j+57)*3.2);
    c.globalAlpha=.62*Math.sin(a*Math.PI);
    c.fillStyle='#97fff1';c.fillRect(p.x,p.y,scale*.62,1);
  }
}

function addTunnels(base,mine){
  return [-3.3,2.7].map(dx=>{
    const model=mine.group.clone();
    model.position.set(estate.mine0.x+dx,0,estate.mine0.z+(dx>0?0:1.4));
    model.scale.setScalar(1.49);base.add(model);
    return model.children[2];
  });
}

// Cache each design once and switch geometry in place on a rematch.
const templates=new Map();
function craft(faction){
  if(!templates.has(faction))templates.set(faction,{
    house:cottage(faction),smallHouse:cottage(faction,true),smith:smithy(faction),
    pick:tool(faction,true),axe:tool(faction,false),frontage:guildFrontage(faction),
  });
  return templates.get(faction);
}

export function homesteads(scene,shaft,colors){
  const scenery=terrain(),mine=shaft(),gear=equipment();
  const initial=craft('alliance');
  const garden=orchard(),mill=windmill();
  const frustum=new THREE.Frustum(),clip=new THREE.Matrix4();
  // Bake a rank only on first sight. Each visible site draws its stationary
  // frame and a single moving assembly, sharing geometry across all camps.
  const variants={gold:[],lumber:[]};
  const districts=estates.map((camp,i)=>{
    const base=new THREE.Group();
    base.position.z=camp.z;base.scale.x=direction(i);scene.add(base);
    const artisan=initial.smith.clone(),frontage=initial.frontage.clone();
    artisan.position.set(smith.x,0,smith.z);
    const houses=buildVillage(initial.house),trees=buildVillage(garden,true),sails=mill.clone();
    base.updateMatrix();
    const tiles=scenery.map(({mesh,distant})=>{
      const tile=mesh.clone();
      base.add(tile);
      const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(base.matrix);
      // Include shadows projected by the fixed sun onto the ground.
      bounds.max.x+=bounds.max.y*122/136;
      bounds.min.z-=bounds.max.y*76/136;
      return {tile,bounds,distant};
    });
    base.add(houses,trees,sails,artisan,frontage);
    const wheels=addTunnels(base,mine);
    const sites=workshops.map(({job,x,z})=>{
      const root=new THREE.Group();
      root.position.set(x,0,z);base.add(root);
      return {root,job,rank:0};
    });
    return {base,tiles,houses,trees,sails,artisan,frontage,wheels,sites,crew:workforce(base,colors[i],gear)};
  });
  return (field,s)=>{
    s=harvestFrame(field,s);
    const scale=field.viewWidth/field.width,camera=field.camera;
    if(camera)frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const [i,{base,tiles,houses,trees,sails,artisan,frontage,crew,wheels,sites}] of districts.entries()){
      const visible=i%3<teamSize(s)&&Math.abs(field.center.x-direction(i)*ESTATE_X)<field.width*.53+66 &&
        Math.abs(field.center.z-base.position.z)<field.viewHeight/scale*.8+ESTATE_DEPTH/2+12;
      if(visible!==base.visible)field.sun.shadow.needsUpdate=true;
      base.visible=visible;
      if(!base.visible)continue;
      // At this scale grass tufts are under two pixels. Keep every pine and
      // all three layers of its canopy, with fewer sides on distant branches.
      for(const {tile,bounds,distant} of tiles){
        const shown=(distant===undefined||distant===(scale<4.75))&&(!camera||frustum.intersectsBox(bounds));
        if(shown&&!tile.visible)field.sun.shadow.needsUpdate=true;
        tile.visible=shown;
      }
      const l=s.muster.leaders[i];
      const faction=l.faction??'alliance',style=craft(faction);
      frontage.geometry=style.frontage.geometry;
      const {house,smallHouse}=style;
      const count=l.houses===undefined?1:townHouses(l),folk=l.peasants?townCrew(l,s.muster.tick):[];
      const model=scale<3.2||field.overview&&scale<4.75?smallHouse:house;
      if(houses.count!==count||houses.geometry!==model.geometry){
        houses.geometry=model.geometry;
        houses.count=count;
        trees.count=plots.length-count;
        field.sun.shadow.needsUpdate=true;
      }
      const time=field.reducedMotion||s.status==='preparation'?0:s.time;
      artisan.visible=l.keep>=2&&scale>3.2;
      if(artisan.visible){
        artisan.geometry=style.smith.geometry;
        for(let j=0;j<2;j++)artisan.children[j].geometry=style.smith.children[j].geometry;
        artisan.children[1].rotation.x=hammerAngle(time);
      }
      sails.rotation.z=.71-time*.48;
      const moving=s.status!=='preparation'&&folk.some(p=>p.site==='gold');
      for(const wheel of wheels)wheel.rotation.z=moving?time*1.4:0;
      for(const site of sites){
        const {job,root}=site,rank=townIndustry(l,job);
        const shown=Number.isInteger(rank)&&rank>0&&rank<=3&&
          Math.abs(field.center.x-base.scale.x*root.position.x)<field.width*.5+7&&
          Math.abs(field.center.z-base.position.z-root.position.z)<field.viewHeight/scale*.75+10;
        if(shown!==root.visible||shown&&rank!==site.rank)field.sun.shadow.needsUpdate=true;
        root.visible=shown;
        if(!shown)continue;
        if(rank!==site.rank){
          const pieces=variants[job][rank]??=(job==='gold'?headframe:sawmill)(rank);
          root.clear().add(...pieces.map(mesh=>mesh.clone()));
          site.rank=rank;
        }
        const mechanism=root.children[1];
        if(job==='gold')mechanism.position.y=2.25+(moving ? .42*Math.sin(time*1.7) : 0);
        else mechanism.rotation.z=s.status!=='preparation'&&folk.some(p=>p.site===job)?time*.83:0;
      }
      crew(field,s,folk,scale,faction);
    }
  };
}

let gearForCanvas;
// Rasterize each static layer just once with the same software painter as
// the combat units. A purchase only replaces its own layer in the drawing.
export function paintHomesteads(field,s,colors,shaft){
  s=harvestFrame(field,s);
  const c=field.ctx,k=field.viewWidth/field.width;
  const sprites=field.townSprites??=new Map();
  const rosters=field.townRosters??=[];
  function draw(key,x,z,w,h,model,cache=sprites){
    if(!cache.has(key)){
      const art=document.createElement('canvas');
      art.width=w*10;art.height=h*10;
      miniature(art)(model(),Math.asin(.75),10,art.height/2);
      cache.set(key,art);
    }
    c.drawImage(cache.get(key),x-w/2,z-h/1.5,w,h/.75);
  }
  for(const [i,camp] of estates.entries()){
    if(i%3>=teamSize(s)||Math.abs(field.center.x-camp.x)>field.width*.5+ESTATE_WIDTH/2+6||
        Math.abs(field.center.z-camp.z)>field.viewHeight/k*.75+ESTATE_DEPTH/2+8)continue;
    const l=s.muster.leaders[i],origin=field.project(0,camp.z);
    const faction=l.faction??'alliance';
    // A new commander replaces the previous seat's tinted keep and poses.
    if(rosters[i]?.faction!==faction)rosters[i]={faction,art:new Map()};
    const {art}=rosters[i];
    c.save();c.translate(origin.x,origin.y);c.scale(k*direction(i),k*.75);
    stampTown(c,0,l.keep);
    draw('terrain',-186,0,116,64,()=>{
      const group=new THREE.Group();
      group.position.x=186;
      for(const {mesh,distant} of terrain())if(!distant)group.add(mesh);
      const sails=windmill();sails.rotation.z=.71;group.add(sails);
      addTunnels(group,shaft());
      return group;
    });
    draw('frontage-'+faction,-186,0,70,52,()=>{
      const group=new THREE.Group().add(craft(faction).frontage.clone());
      group.position.x=186;
      return group;
    });
    for(const {job,x,z} of workshops){
      const rank=townIndustry(l,job);
      if(!Number.isInteger(rank)||rank<1||rank>3)continue;
      draw(job+rank,x,z,12,16,()=>new THREE.Group().add(...(job==='gold'?headframe:sawmill)(rank)));
    }
    for(let j=plots.length-1;j>=0;j--){
      const x=village.x+plots[j][0],z=village.z+plots[j][1];
      if(j<townHouses(l))draw('house-'+faction,x,z,7,14,()=>craft(faction).house);
      else draw('orchard',x,z,7,12,orchard);
    }
    // Paint the standard in front of the last row of cottages at Keep III.
    draw('keep'+l.keep,estate.hall.x+7,0,36,42,()=>{
      const group=new THREE.Group();
      group.position.x=-estate.hall.x-7;
      group.scale.x=direction(i);
      settlement(group,{x:camp.x,z:0},colors[i],estate)(l.keep,0,faction);
      return group;
    },art);
    if(k>3.2&&l.keep>=2){
      const angle=Math.round(hammerAngle(field.reducedMotion?0:s.time)*5)/5;
      draw('smith-'+faction+angle,smith.x,smith.z,8,9,()=>{
        const artisan=craft(faction).smith.clone();
        artisan.children[1].rotation.x=angle;
        return artisan;
      });
    }
    // Reuse a few rasterized poses of the same rig instead of rebuilding
    // each of the hundred workers on every Canvas frame.
    if(k>2.7)townCrew(l,s.muster.tick).forEach((p,j)=>{
      const {x,z,mining,working,returning}=pose(p,j,s);
      const job=mining?'gold':'lumber',pace=guilds[faction].pace;
      const phase=field.reducedMotion?0:working?Math.round(4*strike(s.time*pace*(mining?1.42:1.12)+j*.357)):
        Math.round(2*Math.sin(s.time*pace*(returning?10:11.6)+j*1.65));
      const action=working?'work':returning?'haul':'walk';
      draw((action==='walk'?'':job)+action+phase,x,z,7,9,()=>{
        const [boot,arm,ore,logs]=gearForCanvas??=equipment();
        const rig=worker(faction,colors[i]);
        rig.scale.setScalar(1.4);
        const raise=working?phase/4:0,stride=working?0:phase*.25;
        rig.rotation.set(working?.32-.34*raise:returning?.16:.055,returning?1.3:-1.3,0,'YXZ');
        for(const d of [-1,1]){
          const foot=boot.clone(),hand=arm.clone();
          foot.position.set(.2*d,.58,0);
          foot.rotation.x=-stride*d;
          hand.position.set(d*.43,1.22,0);
          hand.rotation.x=working?(d<0?-.69-.46*raise:-.99-1.74*raise):stride*d;
          if(working&&d>0)hand.add((mining?craft(faction).pick:craft(faction).axe).clone());
          rig.add(foot,hand);
        }
        if(returning){
          const load=(mining?ore:logs).clone();
          load.position.y=-.23;load.scale.setScalar(1.32);rig.add(load);
        }
        return rig;
      },art);
    });
    c.restore();
  }
}
