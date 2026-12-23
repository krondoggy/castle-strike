import * as THREE from '../vendor/three.module.js';
import { ease } from '../src/render-motion.js';

// One local day per six minutes of battle. Noon is 15 seconds after
// the match starts. Read the match time even when motion is reduced.
export const DAY=360;
const startHour=11;
const dawn=5*60,day=8*60,dusk=17*60,night=20*60;
export const minuteOfDay=seconds=>(startHour*60+Math.floor(Math.max(0,seconds)%DAY*1440/DAY))%1440;
export const skyPhase=minute=>minute<dawn||minute>=night?'Night':minute<day?'Dawn':minute<dusk?'Day':'Dusk';
// Distance along the current arc. The moon crosses midnight on its way to dawn.
export const skyProgress=minute=>minute>=dawn&&minute<night?
  (minute-dawn)/(night-dawn):(minute+1440-night)%1440/(1440-night+dawn);
const at=hour=>(hour+24-startHour)%24*DAY/24;
const arch=(t,a,b,c,d)=>ease((t-a)/(b-a))*ease((d-t)/(d-c));
export function weatherAt(seconds,still=false,out={}){
  const t=Math.max(0,seconds)%DAY;
  out.time=still?0:seconds;
  out.dusk=arch(t,at(15),at(18),at(19),at(21));
  out.night=arch(t,at(18),at(21.5),at(3),at(8));
  out.dawn=arch(t,at(4),at(6.5),at(7.5),at(10));
  out.rain=arch(t,163,183,219,240);
  out.cloud=arch(t,141,174,225,258);
  out.mist=arch(t,211,255,294,336);
  out.gust=still?0:(.37+.22*Math.sin(t*Math.PI/6)+.11*Math.cos(t*Math.PI/2))*(1+1.8*out.rain);
  // Distant sheet lightning brightens the cool rim of the clouds. No
  // full-screen white flashes, and no lightning at all on reduced motion.
  out.lightning=still?0:arch(t,183,183.31,183.38,184.65)+arch(t,213,213.48,213.6,215.1);
  out.lamps=Math.min(1,.55*out.dusk+out.night+.45*out.dawn+.2*out.cloud);
  return out;
}

const palette=hex=>hex.map(value=>new THREE.Color(value));
const sun=palette([0xffcf93,0xff953e,0x91b5ff,0xffcb92]);
const sky=palette([0xa7bfeb,0xc19ace,0x91a6e6,0xffc2cf]);
const earth=palette([0x344d3b,0x743e42,0x253061,0x644848]);
const air=palette([0x68717c,0xc3684f,0x1a305c,0xe2adb1]);
const ground=palette([0xdedbda,0xd7bdad,0x8298cb,0xdac8b6]);
const mist=new THREE.Color(0x93acb7);
const flash=new THREE.Color(0xbcd8ff);
const overcast=new THREE.Color(0x627da3);
const blend=(color,p,v)=>color.copy(p[0]).lerp(p[1],v.dusk).lerp(p[2],v.night).lerp(p[3],v.dawn);

// The sun keeps its direction so its cached shadow map is reusable. The
// original fill lights become moonlight. No extra real-time lights or passes.
export function valleyLights(field,rim){
  const {scene,world,sun:key}=field;
  const dome=scene.children.find(light=>light.isHemisphereLight);
  const fill=scene.children.find(light=>light.isDirectionalLight&&light!==key&&light!==rim);
  return v=>{
    blend(key.color,sun,v).lerp(overcast,v.cloud*.52);
    key.intensity=2.42+.27*v.dusk-.99*v.night-.23*v.cloud;
    blend(dome.color,sky,v).lerp(flash,.28*v.lightning);
    blend(dome.groundColor,earth,v);
    dome.intensity=1.5-.25*v.night+.36*v.lightning;
    fill.intensity=.6-.28*v.night;
    rim.intensity=.98+.24*v.night+.96*v.lightning;
    blend(scene.fog.color,air,v).lerp(mist,v.mist*.76).lerp(flash,.17*v.lightning);
    scene.background.copy(scene.fog.color);
    scene.fog.near=105-5*v.mist-4*v.cloud;
    scene.fog.far=185-51*v.mist-34*v.cloud;
    blend(world.ground.material.color,ground,v);
    world.ground.material.roughness=1-v.rain*.54;
    world.gravel.material.opacity=1-.68*v.night;
  };
}

// A siege starts independently on each bank. Both keeps may be exposed.
// Require evidence of lost towers so an incomplete snapshot cannot sound
// the alarm and extinguish the beacons when the castle itself is gone.
export function siegeMask(structures){
  let lost=0,standing=0,castles=0;
  for(const b of structures){
    const side=b.team==='player'?1:2;
    if(b.kind==='tower'){
      if(b.hp>0)standing|=side;
      else lost|=side;
    }else if(b.kind==='castle'&&b.hp>0)castles|=side;
  }
  return lost&~standing&castles;
}
