import { heroesOf, heroBearer } from './hero-roster.js';
import { UNIT_MAP } from '../src/data.js';
import { DIRECT_MAP } from '../src/direct-units.js';
import { position } from './board.js';

// Auras are checked at impact. They never change stored unit stats, projectile
// snapshots, formations or duels. A fallen hero stops projecting immediately.
const aura=(name,radius,roles,text,power)=>({name,radius,roles:roles?roles.split(' '):[],text,
  power:typeof power==='function'?power:()=>power});
const attack=(...args)=>({...aura(...args),guard:false});
const defend=(...args)=>({...aura(...args),guard:true});
const wounded=u=>u.hp<u.maxHp*.5;
const third=p=>p.attack?.attackNumber%3===0;
const role=u=>UNIT_MAP[u.unitId]?.role;
const file='frontline cavalry';
const volley='ranged flying';
const rear='ranged magic support';
const line='frontline siege';
const arcane='magic support flying';
export const AURAS={
  paladin:defend('Sunward Mantle',7,file,'Infantry and cavalry take 5% less damage, or 10% less while shielded.',
    p=>p.target.shield>0?10:5),
  aurelia:attack('First Light',8,'ranged magic','Shooters and mages deal 12% more damage to troops above half health.',
    p=>!p.target.kind&&p.target.hp>p.target.maxHp*.5?12:0),
  cassian:defend('Iron Ranks',7,'frontline','Infantry take 10% less physical damage.',p=>p.type==='magic'?0:10),
  bryn:attack('Lion Standard',8,'frontline cavalry ranged','Infantry, cavalry and shooters deal 5% more damage, or 12% more while rallied.',
    p=>p.source.rallyTime>0?12:5),
  lucan:defend('Amber Refuge',8,'support magic','Support troops and mages take 12% less damage.',12),

  blademaster:attack('Ash Blades',7,file,'Infantry and cavalry deal 8% more damage.',8),
  varka:attack('Ember Chorus',9,'support magic ranged','Support troops, mages and shooters deal 6% more damage, or 13% more to burning or poisoned foes.',
    p=>p.target.poisonTime>0?13:6),
  drogan:defend('Rampart',7,'frontline cavalry siege','Infantry, cavalry and siege engines take 10% less damage from ranged troops.',
    p=>!p.source.kind&&p.source.range>3?10:0),
  razka:attack('Red Moon',8,volley,'Shooters and flyers deal 7% more damage, or 14% more to troops below half health.',
    p=>!p.target.kind&&wounded(p.target)?14:7),
  mogran:attack('Molten Iron',10,line,'Infantry and siege engines deal 11% more damage to buildings and gates.',
    p=>p.target.kind?11:0),

  deathknight:attack('Grave Muster',8,'frontline support','Infantry and support troops deal 6% more damage. Summoned infantry deal 14% more.',
    p=>p.source.summonedBy&&role(p.source)==='frontline'?14:6),
  nyxara:attack('Brittle Ice',9,'ranged magic flying','Shooters, mages and flyers deal 5% more damage, or 14% more to slowed, rooted or stunned foes.',
    p=>p.target.slowTime>0||p.target.rootTime>0||p.target.stunTime>0?14:5),
  vargul:attack('Crimson Hunt',8,file,'Infantry and cavalry below half health deal 15% more damage.',p=>wounded(p.source)?15:0),
  vesper:defend('Veil of Dread',8,'','Troops take 5% less damage from enemy troops, or 13% less from cursed enemies.',
    p=>p.source.kind?0:p.source.curseTime>0?13:5),
  ossian:attack('Bone Splitter',8,line,'Infantry and siege engines deal 11% more damage to heavily armored troops.',
    (p,direct)=>(direct?DIRECT_MAP:UNIT_MAP)[p.target.unitId]?.armorType==='heavy'?11:0),

  sylva:defend('Heartwood',8,'','Troops below half health take 9% less damage.',p=>wounded(p.target)?9:0),
  faelan:defend('Briar Guard',7,file,'Infantry and cavalry take 10% less damage from melee troops.',
    p=>!p.source.kind&&p.source.range<=3?10:0),
  linnet:attack('Nightshade',9,volley,'Shooters and flyers deal 5% more damage, or 15% more to poisoned foes.',
    p=>p.target.poisonTime>0?15:5),
  mira:defend('Petal Screen',8,rear,'Shooters, mages and support troops take 13% less damage from melee troops.',
    p=>!p.source.kind&&p.source.range<=3?13:0),
  rowth:attack('Bear Rhythm',7,file,'Every third attack by infantry or cavalry deals 24% more damage.',p=>third(p)?24:0),

  tor:attack('Storm Charge',9,arcane,'Every third magic attack by a mage, support troop or flyer deals 24% more damage.',
    p=>p.type==='magic'&&third(p)?24:0),
  astrid:attack('Sky Hunt',9,'ranged flying magic','Shooters, flyers and mages deal 6% more damage, or 15% more to flyers.',
    p=>role(p.target)==='flying'?15:6),
  orrin:defend('Stone Runes',8,line,'Infantry and siege engines take 6% less damage, or 13% less with broken armor.',
    p=>p.target.armorBreak>0?13:6),
  skadi:attack('Long Winter',9,rear,'Shooters, mages and support troops deal 10% more damage from at least 6m away.',
    p=>(p.source.x-p.target.x)**2+(p.source.z-p.target.z)**2>=36?10:0),
  fenrik:attack('Wolf Run',8,file,'Infantry and cavalry deal 11% more damage at least 4m from the lane centerline.',
    p=>Math.abs(p.source.z)>=4?11:0),

  iselle:defend('Sacred Choir',8,'','Troops take 12% less magic damage.',p=>p.type==='magic'?12:0),
  sera:attack('Challenge',8,file,'Infantry and cavalry deal 14% more damage to heroes and cavalry.',
    p=>p.target.hero||role(p.target)==='cavalry'?14:0),
  cael:defend('Dawn Shelter',9,'','Troops take 14% less damage from splash hits and spells.',
    p=>p.splash||!p.attack?14:0),
  ilyra:attack('Eclipse',9,'ranged magic support','Shooters, mages and support troops deal 6% more damage, or 14% more to troops with broken armor.',
    p=>p.target.armorBreak>0?14:6),
  garron:defend('Sanctum',9,'frontline cavalry siege','Infantry, cavalry and siege engines take 15% less damage from towers and castles.',
    p=>p.source.kind==='tower'||p.source.kind==='castle'?15:0),
};
for(const [id,a] of Object.entries(AURAS))a.id=id;

const troop=u=>u.hp>0&&!u.kind&&!u.hero&&!!UNIT_MAP[u.unitId]&&!UNIT_MAP[u.unitId].hero;
export function formationAura(l,slot){
  if(!l.heroChoice||!l.slots[slot])return;
  const p=l.slots[slot],u={...position(0,slot,p),unitId:p.id};
  if(heroBearer(l,p.id))return;
  for(const {heroChoice} of heroesOf(l)){
    const j=l.slots.findIndex(q=>q?.id===heroChoice),a=AURAS[heroChoice];
    if(j>=0&&a&&reaches(position(0,j,l.slots[j]),u,a))return a;
  }
}
function reaches(h,u,a){
  return h.team===u.team&&(h.x-u.x)**2+(h.z-u.z)**2<=a.radius*a.radius&&
    (!a.roles.length||a.roles.includes(role(u)));
}
export function nearbyAuras(s,u){
  const list=[];
  if(!s.muster?.battlePlans||!troop(u))return list;
  for(const h of s.units){
    if(!h.hero||h.hp<=0)continue;
    const a=AURAS[h.unitId];
    if(a&&!list.includes(a)&&reaches(h,u,a))list.push(a);
  }
  return list;
}

export function applyAuras(s,packets){
  if(!s.muster?.battlePlans||!packets.length)return;
  // Build a small local list once per impact batch. Multiple deployments
  // can cover a troop, but only the strongest effect in each direction wins.
  const heroes=[],direct=!!s.muster.direct;
  for(const h of s.units)if(h.hero&&h.hp>0&&AURAS[h.unitId])heroes.push(h);
  if(!heroes.length)return;
  for(const p of packets){
    if(!(p.damage>0))continue;
    const attacks=troop(p.source),guards=troop(p.target);
    let power=0,guard=0;
    for(const h of heroes){
      const a=AURAS[h.unitId];
      if(a.guard){
        if(guards&&reaches(h,p.target,a))guard=Math.max(guard,a.power(p,direct));
      }else if(attacks&&reaches(h,p.source,a))power=Math.max(power,a.power(p,direct));
    }
    p.damage*=(1+power/100)*(1-guard/100);
  }
}
