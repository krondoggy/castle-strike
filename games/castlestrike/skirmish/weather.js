import { estate, estates, ESTATE_WIDTH, ESTATE_DEPTH } from './board.js';
import { lamps } from './town-ground.js';
import { guilds } from './town-craft.js';
import { townHouses } from './frontier.js';
import { village, plots } from './homestead.js';

const TAU=Math.PI*2;
const fract=n=>n-Math.floor(n);
const noise=n=>fract(Math.sin(12.79*n+11)*14772.907);
const motes=Array.from({length:240},(_,i)=>({
  x:noise(i),y:noise(i+313),speed:.8+.68*noise(i+783),phase:noise(i+117)*TAU,
}));

// Fog is one cached bank of soft lobes, advected at two speeds. Lanterns,
// embers and siege smoke reuse small sprites rather than creating hundreds
// of gradients in the foreground loop.
function canvas(w,h){
  const node=document.createElement('canvas');
  node.width=w;node.height=h;
  return node.getContext('2d');
}
let fog;
function fogBank(){
  if(fog)return fog;
  const c=canvas(256,96);
  for(let i=0;i<36;i++){
    const x=47+noise(i+159)*162,y=40+noise(i+210)*16,r=9+noise(i+220)*28;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#d5e3ed54');g.addColorStop(1,'#a8bec900');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  fog=c.canvas;
  return fog;
}
const emitters=new Map();
export function lamp(color){
  if(emitters.has(color))return emitters.get(color);
  const c=canvas(64,64),g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#fffad1');g.addColorStop(.16,color);g.addColorStop(.52,color+'59');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(0,0,64,64);
  emitters.set(color,c.canvas);
  return c.canvas;
}

// Warm pools lie on the road beneath each real town lamp. The rear camps
// and mirror side use the same offsets as the settlement meshes.
export function lightEstates(field,s,k){
  const {lamps:strength,time:t}=field.weather;
  if(strength<.02||k<1||Math.abs(field.center.x)+field.width*.5<130)return;
  const c=field.ink,lean=field.quality==='low'||field.budget?.tier===1||field.viewWidth<650||k<4;
  const depth=field.viewHeight/k*.8+ESTATE_DEPTH/2;
  for(let i=0;i<estates.length;i++){
    const {x,z}=estates[i],d=x<0?1:-1;
    if(i%3>=(s.muster.teamSize??3)||Math.abs(x-field.center.x)>field.width*.5+ESTATE_WIDTH/2||
      Math.abs(z-field.center.z)>depth)continue;
    const l=s.muster.leaders[i],color=guilds[l.faction].light;
    const pool=(a,b,r)=>{
      const p=field.project(a*d,b+z);
      c.globalAlpha=strength*.32;
      c.drawImage(lamp('#ff9227'),p.x-k*r,p.y-k*r*.69,2*k*r,1.38*k*r);
    };
    for(let j=0;j<lamps.length;j++){
      const [a,b]=lamps[j];
      if(!lean)pool(a,b,4.6);
      // The close view of the player's town already has detailed lamp cores.
      if(i!==0||!field.baseOnly||k<3)field.glow(a*d,b+z,3.2,color,k*2,strength*.72);
    }
    pool(estate.hall.x,6,6);
    if(l.keep>=2)pool(estate.armory.x,estate.armory.z+3,5);
    if(l.keep>=3)field.glow(estate.academy.x*d,estate.academy.z+z+2,2.4,'#559ffb',k*4,.4*strength);
    for(let j=0;j<Math.min(plots.length,townHouses(l));j++){
      const [a,b]=plots[j],px=village.x+a,pz=village.z+b+2;
      if(!lean)pool(px,pz,3.6);
      field.glow(px*d,pz+z,1.6,'#ff9128',k*1.7,strength*(.45+.06*Math.sin(3*t+a)));
    }
  }
}

function rainfall(c,w,h,v,lean,t){
  const tilt=.24+.24*v.gust;
  const count=lean?38:Math.min(240,Math.ceil(w*h/4800));
  c.lineWidth=lean?1:1.16;c.strokeStyle='#c6ddfe';
  c.globalAlpha=.34*v.rain;c.beginPath();
  for(let i=0;i<count;i++){
    const p=motes[i],fall=t*p.speed*.79;
    const y=fract(p.y+fall)*(h+50)-25;
    const x=fract(p.x+fall*.28*h/w+Math.sin(1.5*t+p.phase)*.03)*(w+36)-18;
    const len=6+p.speed*7;
    c.moveTo(x,y);c.lineTo(x+len*tilt,y+len);
  }
  c.stroke();
  if(lean)return;
  // Short ringlets where drops meet the wet road.
  c.lineWidth=.97;c.globalAlpha=.31*v.rain;c.beginPath();
  for(let i=0;i<19;i++){
    const p=motes[i],k=fract(t*1.58+p.phase);
    if(k>.71)continue;
    const x=p.x*w,y=p.y*h;
    c.moveTo(x+7*k,y);c.ellipse(x,y,7*k,3*k,0,0,TAU);
  }
  c.stroke();
}

export function paintWeather(field,k){
  const v=field.weather,c=field.ink,w=field.viewWidth,h=field.viewHeight;
  const lean=field.quality==='low'||field.budget?.tier===1||w<650||k<4,still=field.reducedMotion;
  const placing=field.editing&&!field.baseOnly;
  c.save();
  if(field.fallback){
    c.fillStyle='#0a1950';c.globalAlpha=(placing?.23:.42)*v.night+.07*v.cloud;c.fillRect(0,0,w,h);
    c.fillStyle='#ff8742';c.globalAlpha=.16*v.dusk+.09*v.dawn;c.fillRect(0,0,w,h);
  }
  // Light spills in from the eastern bank at dawn and the west at dusk.
  // Use one corner of a cached glow so the center of the lane stays clear.
  if(v.dusk+v.dawn>.01){
    const east=v.dawn>v.dusk;
    c.globalAlpha=(placing?.18:.37)*(v.dusk+v.dawn);
    c.drawImage(lamp(east?'#ffb88b':'#ff7329'),east?0:32,32,32,32,east?w*.36:0,0,w*.64,h*.85);
  }
  // Keep rain and fog off the interactive formation grid.
  if(placing){c.restore();return;}
  const fogLevel=v.mist+.4*v.cloud;
  if(fogLevel>.02&&!field.overview&&k>=3){
    const count=lean?3:7;
    for(let i=0;i<count;i++){
      const p=motes[i],x=fract(p.x+v.time*p.speed*.016);
      const y=i%2?p.y*.14+.02:.98-p.y*.19;
      const r=Math.min(w*.49,k*22,h*.82)*p.speed;
      const alpha=(field.baseOnly?.17:.31)*fogLevel*Math.sin(x*Math.PI);
      if(alpha<.012)continue;
      c.globalAlpha=alpha;
      c.drawImage(fogBank(),x*w-r,y*h-r*.25,2*r,r*.5);
    }
  }
  if(!field.overview){
    // Rain can be heard, so a light version stays visible on reduced motion.
    if(v.rain>.02)rainfall(c,w,h,v,lean||still||field.baseOnly,still?field.renderedState?.time||0:v.time);
    else if(!still&&!lean&&!field.baseOnly){
      // Leaf litter and fireflies pick up gusts along the trees, clear of
      // the bridge emblem, unit silhouettes and health bars.
      for(let i=0;i<13;i++){
        const p=motes[i],t=v.time,a=fract(p.x+t*.047*p.speed);
        const x=a*w,y=(i%2?h:0)+(i%2?-1:1)*(h*.21*p.y+Math.sin(t*2+p.phase)*7);
        const wave=Math.sin(a*Math.PI)*(1-v.cloud*.8);
        if(v.night>.58){
          c.globalAlpha=wave*(.5+.32*Math.sin(t*2+i));
          c.drawImage(lamp('#bbef56'),x-5,y-5,10,10);
        }else{
          c.globalAlpha=wave*(.25+.36*v.gust);c.fillStyle=i%3?'#cda139':'#f9ca71';
          c.beginPath();c.ellipse(x,y,3.8,1.5,.7*Math.sin(p.phase+t*3),0,TAU);c.fill();
        }
      }
    }
  }
  c.restore();
}
