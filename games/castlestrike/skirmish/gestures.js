import { EXPANSION } from '../src/recruits.js';
import { MERCS } from '../src/mercenaries.js';
import { legendCast } from '../src/legend-motion.js';
import { championDesigns } from '../src/champion-figures.js';
// In seconds relative to the release tick. The pose sits on the existing
// articulated rig, so walking, recoil and turns keep their simulation clock.
const { PI, sin, max, min }=Math;
const ease=v=>{v=min(1,max(0,v));return v*v*(3-2*v);};

// A shared skeleton can carry a book, a staff or two drumsticks. Pose the
// equipment as well as the body, with every release still at t = 0.
function channel(l,id,w,k,a,spin){
  const b=l.body;
  switch(id){
    case 'druid': case 'sylva': case 'moth': {
      // Gather low, then open both hands in a rising arc.
      const reach=id==='moth'?1.28:id==='sylva'?.96:.71;
      b.position.y+=id==='moth'?.45*a:.23*k-.14*w;
      b.rotation.x+=.29*w-.19*k;
      l.armL.rotation.z-=reach*k;
      l.armR.rotation.z+=reach*k;
      l.armL.rotation.x-=.55*w+reach*k;
      l.armR.rotation.x-=.66*a;
      l.handR.rotation.x+=.78*a;
      l.head.rotation.x+=.21*w-.38*k;
      return;
    }
    case 'stormseer': case 'rune': case 'rain':
      // Draw a bolt overhead, then bring the focus down sharply.
      l.armR.rotation.x-=1.88*w+.42*k;
      l.armL.rotation.x-=1.07*k;
      l.armL.rotation.z-=(id==='rain'?1.06:.54)*a;
      l.handR.rotation.x+=1.28*w+.38*k;
      b.rotation.x+=(id==='rune'?.24:.43)*k-.28*w;
      b.rotation.y+=.44*w-.37*k;
      b.position.y+=id==='rune'?.36*w:-.14*k;
      return;
    case 'abbess': case 'censor':
      // Bow toward the book, then hold the blessing or point at the foe.
      l.head.rotation.x+=.55*w-.18*k;
      l.elbowL.rotation.x-=.68*w;
      l.handL.rotation.x+=.57*w;
      l.armL.rotation.x-=id==='abbess'?.48*a:1.35*k;
      l.armR.rotation.x-=1.03*a;
      l.handR.rotation.x+=.74*a;
      b.rotation.y-=id==='censor'?.48*k:.13*a;
      return;
    case 'drummer': {
      const roll=.64*sin(4*PI*spin)*a;
      l.armL.rotation.x-=.83*a+roll;
      l.armR.rotation.x-=.83*a-roll;
      l.handL.rotation.x+=1.14*a;
      l.handR.rotation.x+=1.14*a;
      b.rotation.y+=.26*roll;
    }
  }
}

// Hired casters borrow the gesture that suits their focus.
const hired={filcher:'rune',nullmage:'stormseer',totem:'druid',hexer:'abbess'};
export function specialPose(model,t){
  if(t<-.4||t>.64)return;
  const {limbs:l,model:unit}=model.userData;
  const id=championDesigns[unit]?.rig||unit;
  const release=ease((t+.16)/.16);
  const w=ease((t+.4)/.24)*(1-release);
  const k=release*(1-ease((t-.04)/.52));
  const a=sin(PI*(t+.4)/1.04)**2,spin=ease((t+.22)/.56);
  const b=l.body||l.horse;
  if(model.userData.legendary)return legendCast(l,id,w,k,a,spin);
  // The glow and cloth outlast the drive, then fade into the underlying pose.
  if(l.spark){
    const glow=a+.82*w+k;
    l.spark.visible=l.spark.visible||glow>.001;
    l.spark.scale.setScalar(max(l.spark.scale.x,glow));
  }
  if(l.cape)l.cape.rotation.x+=.28*ease((t+.04)/.2)*(1-ease((t-.16)/.48));
  const d=EXPANSION[id]||MERCS[id];
  if(d){
    const power=d.hero?1.38:1, swing=(d.index%5-2)*.14, lift=.18+.016*d.index;
    b.rotation.z+=swing*a;
    if(l.wingL){
      const beat=sin(PI*spin);
      l.wingL.rotation.z-=beat*.86;l.wingR.rotation.z+=beat*.86;
      b.position.y+=power*w-k*lift;b.rotation.x+=k*.62;
    }else if(l.weapon){
      l.weapon.position.y+=w*lift;l.weapon.rotation.x-=k*(id==='belfry'?.51:.93);
      b.position.z-=k*lift;
    }else if(l.horse&&!l.armR){
      l.horse.rotation.x-=w*lift;l.horse.position.y+=a*lift;
      l.beast.position.z+=k*.59;l.beast.rotation.x+=k*.44;
    }else if(d.role==='support'||d.role==='magic'||id==='sylva'){
      channel(l,hired[id]||id,w,k,a,spin);
    }else{
      b.rotation.y+=power*(w*.64-k*.71);b.position.z+=power*k*lift;
      l.armR.rotation.x+=w*.68-k*(1+lift);l.armL.rotation.x-=a*lift;
      if(l.horse)l.horse.rotation.x-=.37*w;
    }
    return;
  }
  switch(id){
    case 'footman': // Brace, then lead with the shield shoulder.
      b.rotation.y+=.63*w-.9*k;b.position.z+=k*.51;
      l.armL.rotation.x-=a*1.09;l.elbowL.rotation.x+=k*.52;break;
    case 'archer':
      b.rotation.y+=.63*a;l.armR.rotation.y+=1.05*w;l.elbowR.rotation.x-=.89*w;
      l.armL.rotation.x-=.33*a;b.position.z-=.16*k;break;
    case 'spearman':
      b.position.y-=.18*a;b.position.z+=k*.62;b.rotation.x+=.37*k;
      l.armR.rotation.x+=.62*w-1.31*k;l.elbowR.rotation.x-=.44*w;break;
    case 'knight':
      l.horse.rotation.x-=.44*w-.16*k;l.beast.rotation.x-=.39*w;
      l.horse.position.z+=k*.73;l.armR.rotation.x-=w*1.89+k*.46;b.rotation.x+=.37*k;break;
    case 'priest':
      l.armL.rotation.x-=1.76*a;l.armR.rotation.x-=1.19*a;
      l.head.rotation.x-=.42*w;b.position.y+=.24*k;break;
    case 'mage':
      l.armR.rotation.x-=w*1.63;l.armL.rotation.z-=.98*w;
      b.rotation.x+=.48*k-.32*w;l.cape.rotation.x+=.65*k;break;
    case 'ballista':
      l.weapon.rotation.x-=.23*w;l.weapon.position.z-=.64*k;
      b.position.z+=.22*w-.4*k;b.rotation.x-=.11*k;break;
    case 'gryphon':
      l.wingL.rotation.z-=.52*w-.64*k;l.wingR.rotation.z+=.52*w-.64*k;
      b.rotation.x+=.53*k;b.position.y+=w*.65-k*.68;l.head.rotation.x-=.36*k;break;
    case 'paladin':
      l.armR.rotation.x-=1.8*a;l.armL.rotation.z-=.74*a;
      b.rotation.y+=.64*w-.36*k;l.head.rotation.x-=.31*a;l.cape.rotation.x+=.49*k;break;
    case 'grunt':
      b.rotation.y+=1.02*w-1.34*k;l.armR.rotation.z+=w*.77;
      l.armR.rotation.x-=1.14*a;b.rotation.x+=.46*k;break;
    case 'headhunter':
      b.rotation.z+=.39*w-.21*k;l.armR.rotation.x-=1.77*w;
      b.position.z+=.4*k;l.elbowR.rotation.x+=.55*k;break;
    case 'raider':
      l.beast.position.z+=.72*k;l.beast.rotation.x-=.45*w-.41*k;
      l.horse.position.y+=.25*a;l.tail.rotation.y+=.92*a;b.rotation.z-=.38*k;break;
    case 'shaman':
      b.rotation.y+=.74*sin(2*PI*spin);l.armR.rotation.x-=1.38*a;
      l.armL.rotation.x-=1.14*a;l.armL.rotation.z-=.79*k;l.head.rotation.x+=.27*k;break;
    case 'ironmaw':
      l.armR.rotation.x-=1.85*w;l.armL.rotation.x-=1.51*w;
      b.rotation.x+=.67*k-.34*w;b.position.y+=.18*w-.31*k;break;
    case 'demolisher':
      l.weapon.rotation.x+=2.24*k-.53*w;b.rotation.x+=.18*k;
      b.position.z-=.36*k;
      if(t>=0){l.ammo.visible=l.ammo.visible&&t>.42;l.ammo.scale.multiplyScalar(ease((t-.42)/.21));}
      break;
    case 'tauren':
      b.position.y+=.47*w-.37*k;l.legL.rotation.x-=.94*w;
      l.armL.rotation.z-=.71*w;l.armR.rotation.x-=1.43*w;b.rotation.x+=.63*k;break;
    case 'wyvern':
      b.rotation.z+=.67*a;l.tail.rotation.y+=.97*a;
      l.head.position.z+=.83*k;l.head.rotation.x+=.42*k-.32*w;break;
    case 'blademaster':
      b.rotation.y+=2*PI*spin;l.armR.rotation.z+=1.14*a;
      b.position.y-=.21*a;l.cape.rotation.x+=.77*a;break;
    case 'ghoul':
      b.position.z+=.73*k-.29*w;b.rotation.x+=.24*w-.54*k;
      l.head.rotation.x+=.73*k;l.armL.rotation.z-=.96*a;l.armR.rotation.z+=.88*a;break;
    case 'skeleton':
      b.position.y-=.28*a;b.rotation.y-=.42*w-.58*k;
      l.armL.rotation.x-=1.27*w;l.armR.rotation.x-=1.35*k;l.head.rotation.z+=.32*a;break;
    case 'cryptfiend':
      l.legL0.rotation.z+=1.1*w;l.legR0.rotation.z-=1.1*w;
      b.rotation.x+=.27*k-.59*w;l.head.position.z+=.66*k;break;
    case 'necromancer':
      l.armL.rotation.x-=1.52*w+.62*k;l.elbowL.rotation.x-=1.16*k;
      l.armR.rotation.z+=.47*a;b.rotation.x+=.36*w-.27*k;break;
    case 'banshee':
      b.position.y+=.55*a;b.rotation.x+=.41*k-.44*w;
      l.head.rotation.x-=.58*a;l.armR.rotation.z+=1.28*a;l.armL.rotation.z-=1.28*a;break;
    case 'abomination':
      b.rotation.z+=.36*sin(PI*2*spin);b.rotation.x+=.84*k-.39*w;
      l.armR.rotation.z+=.62*k;l.armL.rotation.z-=.6*k;l.head.rotation.x-=.38*k;break;
    case 'graveengine':
      l.weapon.rotation.y+=PI*2*spin;l.weapon.position.y+=.77*a;
      l.weapon.scale.multiplyScalar(1+.33*w);b.rotation.z+=.11*sin(PI*4*spin);break;
    case 'frostwyrm':
      b.rotation.x-=.29*w;l.head.rotation.y+=.75*sin(PI*2*spin);
      l.head.rotation.x+=.49*k;l.tail.rotation.y-=.55*a;
      l.wingL.rotation.z-=.34*a;l.wingR.rotation.z+=.34*a;break;
    case 'deathknight':
      l.horse.rotation.x-=.31*a;l.beast.rotation.x+=.39*k;
      b.rotation.y+=1.17*w-1.14*k;l.armR.rotation.x-=1.79*w+.87*k;
      l.cape.rotation.x+=.79*a;break;
  }
}
