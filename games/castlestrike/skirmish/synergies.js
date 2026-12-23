import { UNIT_MAP } from '../src/data.js';
import { battleCue } from './battle-cues.js';

export const SYNERGIES={
  alliance:{name:'Shield wall',text:'Keep two Sunward infantry within 4m of a troop. They reduce incoming ranged attack damage by 10%.'},
  horde:{name:'Blood hunt',text:'Each kill powers up to three nearby Cinderclan fighters for 5s. Two quick kills raise the attack bonus from 6% to 12%.'},
  undead:{name:'Grave tide',text:'Each enemy slain by this commander grants their summons +15% attack damage for 12s. Stack up to three souls.'},
  grove:{name:'Living ground',text:'Hitting a troop grows a healing grove from 2m to 6m. It restores 5 HP to four wounded allies each second for 6s, once every 10s.'},
  storm:{name:'Chain lightning',text:'Two different Stormkin attackers hitting the same troop within 3s arc 30% of the second hit to a nearby foe.'},
  oath:{name:'Last testament',text:'A fallen Oathbound troop empowers the three closest allies within 5m. Their attacks deal 12% more damage for 6s.'},
};
const faction=u=>UNIT_MAP[u?.unitId]?.faction;
const within=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<=r*r;
const orderByDistance=u=>(a,b)=>(a.x-u.x)**2+(a.z-u.z)**2-(b.x-u.x)**2-(b.z-u.z)**2||a.id.localeCompare(b.id);
export function shieldWall(s,u){
  let n=0;
  for(const v of s.units){
    if(v.hp>0&&v.team===u.team&&faction(v)==='alliance'&&UNIT_MAP[v.unitId].role==='frontline'&&within(v,u,4)&&++n===2)return true;
  }
  return false;
}
export function synergyDeath(s,u,killer,nearby){
  const m=s.muster,l=m.leaders[killer],tick=m.tick;
  if(l?.faction==='horde'){
    const team=killer<3?'player':'enemy';
    const pack=nearby(u,team,7).filter(a=>faction(a)==='horde').sort(orderByDistance(u)).slice(0,3);
    for(const a of pack){
      a.hunt={until:tick+50,stacks:a.hunt?.until>tick?2:1};
    }
    if(pack.length)battleCue(s,'rage',pack[0],pack);
  }
  if(l?.faction==='undead'){
    const count=l.reaping?.until>tick?l.reaping.stacks:0;
    l.reaping={stacks:Math.min(3,count+1),until:tick+120};
    const minions=s.units.filter(a=>a.commander===killer&&a.summonedBy&&a.hp>0).slice(0,3);
    if(minions.length)battleCue(s,'feast',u,minions);
  }
  if(faction(u)==='oath'){
    const allies=nearby(u,u.team,5).sort(orderByDistance(u)).slice(0,3);
    for(const a of allies)a.testament=tick+60;
    if(allies.length)battleCue(s,'sanctuary',u,allies);
  }
}

export function thicketRadius(m,p){return Math.min(6,2+(m.tick-p.born)/12);}
function plant(s,u){
  const m=s.muster;
  if(m.thickets?.some(p=>p.commander===u.commander))return;
  (m.thickets??=[]).push({x:u.x,z:u.z,team:u.team,commander:u.commander,unitId:u.unitId,id:u.id,born:m.tick});
}
export function growThickets(s,healGroup){
  const m=s.muster;
  let healed;
  for(const p of m.thickets){
    const age=m.tick-p.born;
    if(age<1||age>60||age%10)continue;
    const r=thicketRadius(m,p);
    const targets=s.units.filter(a=>a.team===p.team&&a.hp>0&&a.hp<a.maxHp&&within(a,p,r)&&!healed?.has(a))
      .sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id)).slice(0,4);
    if(!targets.length)continue;
    healed??=new Set();
    for(const t of targets)healed.add(t);
    healGroup(p,targets,5);
    battleCue(s,'bloom',p,targets);
  }
  for(let i=m.thickets.length-1;i>=0;i--)if(m.tick-m.thickets[i].born>=100)m.thickets.splice(i,1);
  if(!m.thickets.length)delete m.thickets;
}
export function synergyHits(s,packets,nearby){
  const m=s.muster,tick=m.tick,n=packets.length;
  // Evaluate only primary attacks and their splash. No feedback loops from
  // lightning, healing, damage over time, structures or objective guardians.
  for(let i=0;i<n;i++){
    const p=packets[i],u=p.source,v=p.target;
    if(!p.attack?.unitId||!u||u.kind||!p.damage)continue;
    if(!v.kind&&u.range>3&&shieldWall(s,v))p.damage*=.9;
    if(u.hunt?.until>tick)p.damage*=1+.06*u.hunt.stacks;
    if(u.testament>tick)p.damage*=1.12;
    const souls=u.summonedBy&&m.leaders[u.commander]?.reaping;
    if(souls?.until>tick)p.damage*=1+.15*souls.stacks;
    if(!p.main||v.kind||!Number.isInteger(u.commander)||!u.hp)continue;
    if(faction(u)==='grove'&&!u.summonedBy)plant(s,u);
    if(faction(u)!=='storm'||u.summonedBy)continue;
    if(v.staticMark?.until>tick&&v.staticMark.id!==u.id){
      delete v.staticMark;
      const next=nearby(v,v.team,4).filter(a=>a!==v).sort(orderByDistance(v))[0];
      if(next){
        packets.push({source:u,target:next,type:'magic',damage:p.damage*.30,splash:true});
        battleCue(s,'tempest',v,[next]);
      }
    }else v.staticMark={id:u.id,until:tick+30};
  }
}

export function synergyStatus(s,u){
  const m=s.muster,t=m.tick,tags=[];
  if(!m.battlePlans)return tags;
  if(shieldWall(s,u))tags.push('Shield wall');
  if(u.hunt?.until>t)tags.push('Blood hunt ×'+u.hunt.stacks);
  if(u.testament>t)tags.push('Last testament');
  if(u.staticMark?.until>t)tags.push('Conductive');
  const souls=m.leaders[u.commander]?.reaping;
  if(u.summonedBy&&souls?.until>t)tags.push('Grave tide ×'+souls.stacks);
  if(m.thickets?.some(p=>p.team===u.team&&t-p.born<=60&&within(u,p,thicketRadius(m,p))))tags.push('Living ground');
  return tags;
}
export function validSynergies(s){
  const m=s.muster;
  const until=(t,max)=>m.battlePlans&&Number.isSafeInteger(t)&&t>=0&&t<=m.tick+max;
  const stacks=(v,limit)=>Number.isInteger(v?.stacks)&&v.stacks>=1&&v.stacks<=limit;
  for(const l of m.leaders)if(l.reaping!==undefined&&
    (l.faction!=='undead'||!stacks(l.reaping,3)||!until(l.reaping.until,120)))return false;
  for(const u of s.units){
    if(u.hunt!==undefined&&(faction(u)!=='horde'||!stacks(u.hunt,2)||!until(u.hunt.until,50)))return false;
    if(u.testament!==undefined&&!until(u.testament,60))return false;
    if(u.staticMark!==undefined&&(!until(u.staticMark?.until,30)||typeof u.staticMark.id!=='string'||!/^u\d+$/.test(u.staticMark.id)))return false;
  }
  if(m.thickets===undefined)return true;
  const seen=new Set();
  if(!m.battlePlans||!Array.isArray(m.thickets)||m.thickets.length>6)return false;
  for(const p of m.thickets){
    if(!p||!Number.isInteger(p.commander)||p.commander%3>=m.teamSize||seen.has(p.commander)||
       m.leaders[p.commander]?.faction!=='grove'||faction(p)!=='grove'||p.team!==(p.commander<3?'player':'enemy')||
       typeof p.id!=='string'||!/^u\d+$/.test(p.id)||!Number.isFinite(p.x)||!Number.isFinite(p.z)||
       Math.abs(p.x)>100||Math.abs(p.z)>32||!until(p.born,0)||m.tick-p.born>=100)return false;
    seen.add(p.commander);
  }
  return true;
}
