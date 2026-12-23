import { part } from './model-parts.js';
import { ease } from './render-motion.js';

// The chassis faces local +Z. Each axle is a single moving part, with
// both wheels baked together. The remaining parts follow a common body.
const iron='#302638', oak='#95502b', honey='#df994d', steel='#a8bed0', dark='#4b2a29';
const sides=[-1,1], {PI,sin}=Math;
const badges={
  ballista:['#425887','#ffd36d','#fff0c0','rock'],
  demolisher:['#69392f','#f68b41','#ffdb73','fang'],
  graveengine:['#514070','#d6bc9b','#65ffcd','spire'],
  briarshot:['#27744c','#d89e48','#bafa67','leaf'],
  coil:['#255382','#a2d1ec','#72edff','bolt'],
  belfry:['#702138','#efba59','#fff3a2','shield'],
};
const box=(p,color,...args)=>part(p,'box',color,...args);

// Put the house device on both flanks so either bank sees its own colors.
function roundel(p,c,x,y,z,size){
  for(const d of sides){
    part(p,'cylinder',c.trim,d*x,y,z,size,.115,size,0,0,PI/2);
    part(p,'cylinder',c.cloth,d*(x+.068),y,z,size*.84,.088,size*.84,0,0,PI/2);
    part(p,c.device,c.glow,d*(x+.14),y,z,size*.5,size*.57,.095,0,d*PI/2);
  }
}

function chassis(add,c,long){
  const body=add('body',null,0,.578,0);
  const depth=long?2.79:2.24;
  box(body,dark,0,.09,0,1.72,.42,depth);
  for(const d of sides){
    box(body,honey,d*.75,.32,0,.24,.18,depth+.12);
    box(body,c.plate,0,.13,d*depth/2,1.8,.49,.16);
    const axle=add(d===1?'axleFront':'axleRear',null,0,.578,d*(long?.98:.77));
    part(axle,'cylinder',iron,0,0,0,.31,2.2,.31,0,0,PI/2);
    for(const side of sides){
      part(axle,'cylinder',iron,side*.96,0,0,1.16,.32,1.16,0,0,PI/2);
      part(axle,'cylinder',oak,side*1.12,0,0,.94,.09,.94,0,0,PI/2);
      for(let i=0;i<3;i++)box(axle,c.plate,side*1.17,0,0,.09,.99,.118,i*PI/3);
      part(axle,'rock',c.trim,side*1.23,0,0,.26,.43,.43);
    }
  }
  return body;
}

function ram(body,add,c){
  for(const d of sides){
    // A peaked hide canopy covers the suspended trunk. Brass strips
    // run across the planks at both ends and along the ridge.
    for(let j=-2;j<=2;j++){
      box(body,j===0?c.cloth:c.plate,d*.55,1.91,j*.51,1.35,.19,.49,0,0,-d*.54);
    }
    for(const end of sides){
      box(body,oak,d*.75,.98,end*.94,.29,1.51,.31,0,0,d*.116);
      box(body,c.trim,d*.55,1.985,end*1.21,1.44,.16,.16,0,0,-d*.54);
      box(body,steel,d*.83,.55,end*.94,.38,.18,.4);
    }
    box(body,c.trim,d*1.11,1.55,0,.14,.16,2.77);
    box(body,c.cloth,d*.82,1.27,0,.16,.62,1.9);
  }
  box(body,c.trim,0,2.23,0,.24,.22,2.93);
  roundel(body,c,1,1.17,0,.99);
  const beam=add('weapon','body',0,1.02,.09);
  part(beam,'cylinder',oak,0,0,0,.69,3.31,.69,PI/2);
  for(const d of sides){
    part(beam,'cylinder',iron,0,0,d*1.43,.79,.24,.79,PI/2);
    const sling=add(d===1?'frontChain':'rearChain','body',0,1.94,d*.83);
    for(const side of sides)box(sling,steel,side*.29,-.46,0,.084,.95,.113);
    part(beam,'cylinder',c.trim,0,0,d*.83,.77,.11,.77,PI/2);
    part(beam,'torus',c.trim,d*.38,.155,1.56,.69,.77,1.8,0,d*PI/2,0);
    part(beam,'rock',c.glow,d*.179,.074,1.93,.182,.17,.14);
  }
  part(beam,'armor',c.plate,0,.035,1.64,.75,.76,.78);
  box(beam,steel,0,-.14,1.98,.55,.41,.39);
  box(beam,c.trim,0,.24,1.86,.56,.21,.35);
  return 2.98;
}

function trebuchet(body,add,c){
  for(const d of sides){
    for(const end of sides){
      box(body,oak,d*.6,1.16,end*.57,.25,2.39,.28,-end*.556);
      box(body,c.trim,d*.61,.56,end*.936,.32,.23,.35,-end*.556);
    }
    box(body,c.plate,d*.63,1.43,0,.24,.24,1.41);
    box(body,c.cloth,d*.72,1.84,0,.14,.77,.57);
    part(body,'rock',iron,d*.42,.56,-.93,.68,.64,.71);
  }
  part(body,'cylinder',iron,0,2.09,0,.46,1.83,.46,0,0,PI/2);
  roundel(body,c,.91,2.09,0,.85);
  // The counterweight hangs straight down even as the beam pivots.
  const arm=add('weapon','body',0,2.09,0);
  box(arm,honey,0,0,-.57,.27,.32,3.28);
  for(const z of [-2.1,-1.6,-.7,.4,.96])box(arm,c.plate,0,0,z,.34,.39,.15);
  const weight=add('counterweight','weapon',0,0,.98);
  box(weight,iron,0,-.12,0,.18,.29,.22);
  box(weight,c.plate,0,-.41,0,.95,.58,.92);
  for(const y of [-.18,-.65])box(weight,c.trim,0,y,0,1.02,.12,.99);
  box(weight,c.cloth,0,-.41,0,.97,.37,.42);
  const sling=add('sling','weapon',0,0,-2.16);
  for(const d of sides)box(sling,honey,d*.195,-.35,0,.084,.87,.1,0,0,d*.45);
  part(sling,'armor',dark,0,-.87,0,1.06,.39,.93);
  const ammo=add('ammo','sling',0,-.62,0);
  part(ammo,'rock',iron,0,0,0,.92,.94,.89);
  part(ammo,'torus',c.glow,0,0,0,.77,.76,.9,.6,.7);
  return 4.05;
}

function tower(body,add,c){
  box(body,oak,0,1.68,0,1.68,2.94,1.86);
  for(let j=0;j<6;j++)box(body,j%2?oak:honey,0,.53+j*.45,0,1.75,.415,1.98);
  for(const d of sides){
    for(const end of sides){
      box(body,dark,d*.8,1.79,end*.93,.28,3.31,.32);
      box(body,c.plate,d*.88,3.8,end*.97,.46,.52,.48);
      box(body,c.trim,d*.88,4.08,end*.97,.51,.12,.51);
      box(body,dark,d*.92,1.71,end*.012,.11,2.68,.19,end*.62);
    }
    box(body,c.cloth,d*.95,2.44,0,.13,1.46,.93);
    box(body,c.plate,d*.92,3.74,0,.37,.43,.52);
    box(body,c.trim,d*.92,3.98,0,.43,.1,.59);
    box(body,steel,d*.53,1.66,-1.12,.14,2.81,.14);
  }
  for(let j=0;j<7;j++)box(body,honey,0,.45+j*.4,-1.13,1.22,.145,.14);
  for(const y of [.45,2.97])box(body,c.plate,0,y,0,2.12,.29,2.35);
  box(body,c.cloth,0,3.33,0,2.19,.51,2.37);
  box(body,c.trim,0,3.55,0,2.27,.12,2.46);
  box(body,iron,0,3.64,0,1.55,.12,1.52);
  roundel(body,c,1.01,2.13,0,1.08);
  // The little archer rides in the rear of the fighting platform.
  part(body,'armor',steel,0,3.96,-.34,.82,.77,.75);
  box(body,iron,0,3.96,-.015,.56,.17,.25);
  part(body,'taper',c.cloth,0,4.25,-.34,.86,.25,.84);
  part(body,'rock',c.glow,0,4.45,-.34,.25,.34,.26);
  const ramp=add('weapon','body',0,3.02,1.17);
  for(const d of sides)box(ramp,steel,d*.55,0,.86,.19,.22,1.91);
  for(let j=0;j<5;j++)box(ramp,j===4?c.trim:oak,0,0,.2+j*.37,1.19,.147,.315);
  for(const face of sides){
    box(ramp,c.plate,0,face*.096,.93,.82,.089,1.37);
    part(ramp,c.device,c.glow,0,face*.17,.96,.55,.77,.12,PI/2);
  }
  return 5.43;
}

function crew(body,add,c){
  // A travelling forge with spare wheels, a tool rack and a smith
  // leaning over an anvil. The same hammer swing signals a repair.
  box(body,c.cloth,0,.52,.56,1.81,.62,1.08);
  box(body,c.trim,0,.845,.56,1.93,.14,1.19);
  for(const d of sides){
    box(body,steel,d*.93,.53,.28,.15,.8,.15);
    box(body,dark,d*.8,.51,-.51,.21,.5,1.1);
    box(body,c.trim,d*.8,.84,-.51,.25,.14,1.21);
  }
  roundel(body,c,.96,.66,.69,.72);
  part(body,'taper',iron,0,1.13,.66,.71,.65,.71);
  box(body,steel,0,1.45,.66,1.17,.29,.65);
  part(body,'cone',steel,.72,1.46,.66,.44,.62,.47,0,0,-PI/2);
  box(body,'#ff963a',0,1.61,.66,.64,.13,.22);
  part(body,'armor',c.cloth,0,.99,-.48,1.23,1.29,1.11);
  box(body,dark,0,.89,-.14,1.15,.25,.67);
  box(body,c.trim,0,.89,.21,.31,.22,.13);
  const head=add('smith','body',0,1.81,-.44);
  part(head,'armor','#c17843',0,0,0,.83,.81,.88);
  part(head,'taper',c.plate,0,.28,0,1.04,.56,1.09);
  part(head,'cylinder',c.trim,0,.132,0,1.21,.14,1.21);
  part(head,'rock',dark,0,-.28,.22,.88,.78,.68);
  for(const d of sides){
    part(head,'cylinder',iron,d*.21,-.014,.428,.39,.16,.39,PI/2);
    part(head,'cylinder',c.glow,d*.21,-.014,.52,.25,.06,.25,PI/2);
    part(body,'armor',c.plate,d*.58,1.39,-.46,.53,.66,.77);
  }
  box(body,steel,-.62,1.26,-.09,.4,.51,.62);
  part(body,'rock',dark,-.59,1.43,.31,.5,.54,.56);
  const hammer=add('weapon','body',.66,1.35,-.37);
  box(hammer,oak,0,0,.62,.19,.21,1.56);
  part(hammer,'armor',dark,0,0,.47,.47,.47,.51);
  box(hammer,steel,0,0,1.22,.56,.76,.53);
  box(hammer,c.trim,0,0,1.22,.64,.22,.6);
  const sparks=add('sparks','body',.38,1.65,.66);
  for(let j=0;j<5;j++)part(sparks,'rock',j%2?'#ff7e1a':'#ffe285',.53*sin(j*4),.45+j*.084,.5*sin(j*2),.136,.35,.15,j,.2,j-1);
  return 3.39;
}

const kits={ram,trebuchet,tower,crew};
export function fieldEngine(kit,model,add,colors){
  if(!Object.hasOwn(kits,kit)||!Object.hasOwn(badges,model))return null;
  [colors.plate,colors.trim,colors.glow,colors.device]=badges[model];
  const body=chassis(add,colors,kit==='trebuchet'||kit==='ram');
  const height=kits[kit](body,add,colors);
  return {type:'siege',heavy:true,scale:1,height};
}

export function engineMotion(data,walk,idle,progress,{windup,strike,follow},down){
  const {limbs:l,wheelAngle:a,siegeKit}=data;
  l.axleFront.rotation.x=l.axleRear.rotation.x=a;
  l.body.rotation.x=.022*walk*sin(a*4)+.039*follow;
  l.body.position.y-=.19*down+.053*follow;
  l.body.position.z-=.15*follow;
  if(siegeKit==='ram'){
    const swing=.048*idle-.53*windup+.75*strike;
    l.frontChain.rotation.x=l.rearChain.rotation.x=-swing;
    l.weapon.position.z+=.92*sin(swing);
    l.weapon.position.y+=.92*(1-Math.cos(swing));
  }else if(siegeKit==='trebuchet'){
    const angle=.39+.019*idle-.67*windup+1.52*strike+.19*follow;
    data.height=Math.max(4.05,2.95+2.17*sin(angle));
    l.weapon.rotation.x=angle;
    l.counterweight.rotation.x=-angle;
    l.sling.rotation.x=-angle+.04*idle+.47*windup-.9*strike;
    l.ammo.visible=progress<.44||progress>.83;
    l.ammo.scale.setScalar(progress>.83?ease((progress-.83)/.17):1);
  }else if(siegeKit==='tower'){
    l.weapon.rotation.x=-1.36-.15*windup+1.51*strike+.024*idle;
  }else{
    l.smith.rotation.x=.17+.05*idle-.21*windup+.26*strike;
    l.weapon.rotation.order='YXZ';
    l.weapon.rotation.y=-.27;
    l.weapon.rotation.x=-.99+.044*idle-.87*windup+.4*strike;
    const flash=progress>.44&&progress<.73?sin((progress-.44)*PI/.29):0;
    l.sparks.visible=flash>0;
    l.sparks.scale.setScalar(flash);
  }
}
