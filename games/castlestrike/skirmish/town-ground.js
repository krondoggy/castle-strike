import { estate, ESTATE_DEPTH, ESTATE_WIDTH, ESTATE_X } from './board.js';

// One piece of painted ground is stamped onto the world map for every
// commander. Coordinates below are metres relative to the west home camp.
export const farm={x:-179,z:15.7};
export const well={x:-167.4,z:15.3};
export const stalls=[[-161,17.8],[-154.6,16.9]];
export const lamps=[[-191,-10.9],[-187,11.9],[-169,9.4],[-168,-8.5],[-151,-5],[-151,5],[-137,-4],[-137,4]];
const tau=Math.PI*2;
const left=ESTATE_X-ESTATE_WIDTH/2,top=-ESTATE_DEPTH/2;
// Both the dirt tracks and their later stone surfaces follow these curves.
// The north road serves the mine, cottages and Armory. The south road runs
// past the sawmill, farm and market to the Academy.
const lanes=[
  {curve:[-187,-10,-172,-9,-154,-10],width:2.1,rows:2,keep:2},
  {curve:[-154,-10,-151,-7,-145,-12],width:2.6,rows:3,keep:2},
  {curve:[farm.x,15,-172,11,-154,12],width:2.5,rows:3,keep:3},
  {curve:[-154,12,-148,11,-141,13],width:2.6,rows:3,keep:3},
  {curve:[-159,12,-157,6,-159,2],width:3,rows:3,keep:3},
  {curve:[-207,-10,-186,-6.6,-163,-2.5],width:6.5,rows:7,keep:2},
  {curve:[-207,13,-186,8.58,-163,2.5],width:6.5,rows:7,keep:3},
];
let tile;
export function stampTown(c,z,keep=1){
  if(!tile)tile=paintTown();
  c.drawImage(tile,left,top+z,ESTATE_WIDTH,ESTATE_DEPTH);
  if(keep>=2)c.drawImage(paving(keep),pavement.x,pavement.z+z,pavement.width,pavement.height);
}

// The painted town stays in the shared world texture. Lay just the paving
// over it on promotion, so a new road doesn't re-upload the entire valley.
export const pavement={x:-212,z:-16,width:72,height:36};
const courses=[];
export function paving(keep){
  if(courses[keep])return courses[keep];
  const {x,z,width,height}=pavement;
  const art=document.createElement('canvas');
  art.width=width*10;art.height=height*10;
  const c=art.getContext('2d');
  c.scale(10,10);c.translate(-x,-z);
  c.lineCap='round';
  let seed=915;
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const stones=['#948779','#a69886','#ac9d8b','#9d9081','#857b71'];
  function pave(x,z,cx,cz,ex,ez,rows){
    const wide=rows===7,breadth=rows*.84;
    c.beginPath();c.moveTo(x,z);c.quadraticCurveTo(cx,cz,ex,ez);
    c.strokeStyle='#514239';c.lineWidth=breadth+.23;c.stroke();
    const count=Math.round(Math.hypot(ex-x,ez-z)/1.19);
    for(let j=0;j<rows;j++){
      const curb=wide&&(j===0||j===rows-1);
      for(let k=0;k<count;k++){
        const f=(k+.25+(j%2)*.5)/count,u=1-f;
        const dx=u*(cx-x)+f*(ex-cx),dz=u*(cz-z)+f*(ez-cz);
        const w=Math.hypot(dx,dz)*2/count;
        c.save();
        c.translate(x*u*u+2*cx*u*f+ex*f*f,z*u*u+2*cz*u*f+ez*f*f);
        c.rotate(Math.atan2(dz,dx));
        c.translate(0,(j-(rows-1)*.5)*.84);
        c.rotate((random()-.5)*.076);
        const h=.75-random()*.08;
        c.fillStyle=curb?k%4?'#c4a781':'#86735b':stones[Math.floor(random()*stones.length)];
        c.beginPath();c.roundRect(-w*.47,-h*.5,w*.94,h,.12);c.fill();
        c.fillStyle='#fff2c584';c.fillRect(-w*.38,-h*.5,w*.76,.11);
        c.fillStyle='#3f342e91';c.fillRect(-w*.38,h*.5-.12,w*.76,.12);
        if(curb&&k%4===0){
          c.rotate(Math.PI/4);c.fillStyle='#f3cd70';c.fillRect(-.14,-.14,.28,.28);
        }
        c.restore();
      }
    }
  }
  // Paint the same northern courses in both tiers, down to the stone tint.
  for(let level=2;level<=keep;level++)for(const lane of lanes){
    if(lane.keep===level)pave(...lane.curve,lane.rows);
  }
  c.globalCompositeOperation='destination-out';c.fillStyle='#000';
  for(const [site,r] of [[estate.hall,8],[estate.armory,5.75],[estate.academy,5.75],[well,2.55]]){
    c.beginPath();c.arc(site.x,site.z,r,0,tau);c.fill();
  }
  return courses[keep]=art;
}

function paintTown(){
  const art=document.createElement('canvas');
  art.width=ESTATE_WIDTH*12;art.height=ESTATE_DEPTH*12;
  const c=art.getContext('2d',{willReadFrequently:true});
  c.scale(12,12);c.translate(-left,-top);
  let n=9513;
  const random=()=>(n=Math.imul(1664525,n)+1013904223>>>0)/4294967296;
  function dot(x,z,w,h,color,angle=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,z,w,h,angle,0,tau);c.fill();
  }
  function wash(x,z,w,h,color){
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(.7,color+'85');g.addColorStop(1,color+'00');
    c.save();c.translate(x,z);c.scale(w,h);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  // Blue-green shade at the treeline, warm light on the orchard and fields.
  c.fillStyle='#284d39';c.fillRect(left,top,ESTATE_WIDTH,ESTATE_DEPTH);
  wash(-170,0,54,29,'#7f994c');
  wash(-188,-12,30,16,'#94a94f');
  wash(-174,15,40,11,'#a1a74c');
  wash(-147,-9,23,17,'#749843');
  wash(-210,13,24,10,'#284635');
  wash(-208,-17,20,13,'#625142');
  for(let j=0;j<3500;j++)dot(left+random()*96,top+random()*60,random()*2.8,.1+random()*.87,
    ['#ffffb725','#1a432632','#24503636','#9ccc642c'][j%4],random()*tau);

  // Small roads meet the cart tracks without cutting across the cottage lots.
  c.lineJoin=c.lineCap='round';
  function road(x,z,cx,cz,ex,ez,width,paved=false){
    for(const [edge,color] of [[2,'#53412742'],[1,'#6445236b'],[.34,'#7f603d'],[0,paved?'#95866e':'#bc9058'],[-1,'#ffdf9548']]){
      c.strokeStyle=color;c.lineWidth=width+edge;
      c.beginPath();c.moveTo(x,z);c.quadraticCurveTo(cx,cz,ex,ez);c.stroke();
    }
    const length=Math.hypot(ex-x,ez-z);
    for(let j=0;j<length*5;j++){
      const f=random(),u=1-f;
      const a=Math.atan2(u*(cz-z)+f*(ez-cz),u*(cx-x)+f*(ex-cx)),d=(random()-.5)*(width+1.6);
      const px=x*u*u+2*cx*u*f+ex*f*f-d*Math.sin(a),pz=z*u*u+2*cz*u*f+ez*f*f+d*Math.cos(a);
      dot(px,pz,.15+random()*.65,.15+random()*.22,j%3?'#ffe7b544':'#623f3057',a);
    }
  }
  for(const {curve,width,rows} of lanes){
    road(...curve,width);
    if(rows!==7)continue;
    const [x,z,cx,cz,ex,ez]=curve;
    for(const offset of [-1.42,1.42])for(const [w,color,shift] of [[.36,'#70412568',0],[.14,'#ffda9fba',.24]]){
      c.beginPath();c.moveTo(x,z+offset+shift);c.quadraticCurveTo(cx,cz+offset+shift,ex,ez+offset+shift);
      c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
  }
  const {hall,armory,academy}=estate;
  road(hall.x,0,-147,0,-128,0,5.1,true);
  road(armory.x,armory.z,-144,0,academy.x,academy.z,3.6,true);
  // Staggered, chipped cobbles with a bright bevel on the sunny edge.
  for(let j=-8;j<=8;j++)for(let i=-166;i<-130;i++){
    const x=i+.5*(j&1),z=j*.91;
    const edge=Math.min(Math.abs(z)-2.35,Math.abs(x+142.4)-1.5,Math.hypot(x-hall.x,z)-8);
    if(edge>random()*.9)continue;
    c.fillStyle=['#b5a284','#c3af90','#ad987a','#9c8976'][Math.floor(random()*4)];
    c.beginPath();c.roundRect(x-.47,z-.42,.94,.83,.12);c.fill();
    c.fillStyle='#ffe3b691';c.fillRect(x-.39,z-.41,.78,.1);
    c.fillStyle='#523d3587';c.fillRect(x-.39,z+.31,.78,.12);
  }
  for(const [site,radius] of [[hall,8.15],[armory,5.9],[academy,5.9],[well,2.7]]){
    const {x,z}=site;
    dot(x,z,radius+.24,radius+.24,'#493b2e90');
    dot(x,z,radius-.4,radius-.4,'#99866a');
    // A concentric stone court ties the loading area into the gate steps.
    if(site===hall){
      dot(x,z,7.65,7.65,'#67534a');
      c.save();c.lineWidth=.79;c.lineCap='butt';
      const stone=['#b29a80','#ccb89b','#958579','#ac9380'];
      for(let row=0;row<4;row++){
        const r=4.15+.88*row,n=24+6*row;
        for(let j=0;j<n;j++){
          const a=(j+.5*(row%2))*tau/n;
          c.beginPath();
          c.arc(x,z,r,a+.008,a+tau/n-.008);
          c.strokeStyle=stone[(j+row)%4];c.stroke();
        }
      }
      c.restore();
    }
    const count=Math.floor(radius*6);
    for(let i=0;i<count;i++){
      const a=tau*i/count;
      c.save();c.translate(x+(radius-.31)*Math.cos(a),z+(radius-.31)*Math.sin(a));c.rotate(a);
      c.fillStyle=i%3?'#d6c29e':'#b79d7b';c.fillRect(-.43,-.46,.85,.91);
      c.fillStyle='#574935ab';c.fillRect(-.41,-.46,.12,.91);c.restore();
    }
    wash(x,z,radius,radius,'#312933');
  }
  // Golden furrows around the windmill. Short variations in each row keep
  // the field visible even on devices using the small ground texture.
  c.fillStyle='#78512e';c.fillRect(-189,12.7,15.5,8.6);
  for(let i=0;i<13;i++){
    const x=-188.8+i*1.18;
    c.fillStyle=i%3?'#ca8e2d':'#b87929';c.fillRect(x,12.9,1,8.1);
    for(let j=0;j<36;j++)dot(x+random()*.88,13+random()*8,.22,.46,j%3?'#feda5e9e':'#ffed9eb5',.4);
  }
  wash(farm.x,farm.z,4.4,3.9,'#85422a');
  for(const [x,z] of [...stalls,...lamps])wash(x,z,z>12?4:1.1,z>12?2.5:1,'#473521');
  for(let i=0;i<5800;i++)dot(-222+random()*92,-24+random()*48,random()*.38,.05+random()*.13,
    i%3?'#fff5bc3f':'#271e1e4e',random()*tau);

  // Spring in the fork of the haul roads.
  for(const [r,color] of [[1.19,'#3e652f'],[1.09,'#b8aa68'],[1,'#53a99a'],[.85,'#27868a'],[.62,'#166474']]){
    c.fillStyle=color;c.beginPath();
    for(let j=0;j<60;j++){
      const a=tau*j/60,f=r*(1+.1*Math.sin(a*3)+.05*Math.sin(a*7));
      c.lineTo(-197+f*6.6*Math.cos(a),.5+f*3.84*Math.sin(a));
    }
    c.closePath();c.fill();
  }
  for(let j=0;j<38;j++)dot(-201+random()*8,-1.5+random()*4,.14+random()*.57,.07,'#cafffa99');

  // The edges bleed into the forest and the road to the drill yard.
  c.globalCompositeOperation='destination-in';
  for(const vertical of [false,true]){
    const g=vertical?c.createLinearGradient(0,top,0,-top):c.createLinearGradient(left,0,left+ESTATE_WIDTH,0);
    for(const [k,color] of [[0,'#0000'],[.06,'#000'],[.96,'#000'],[1,'#0000']])g.addColorStop(k,color);
    c.fillStyle=g;c.fillRect(left,top,ESTATE_WIDTH,ESTATE_DEPTH);
  }
  return art;
}
