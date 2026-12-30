import { DUEL_SKILLS } from './duel-skills.js';
import { battleCue } from './battle-cues.js';
import { fighterKit } from './evolution.js';
import { lanePower } from './alternate-ultimates.js';

// Bridge spells use the duel's short, isolated health pools. On the road
// heroes also have basic attacks, their innate ability and Academy combos.
// Share the spell definitions and targeting shapes, scale the lane impact.
import { training, hasUltimate, BASICS, ranks } from './lane-training.js';
import { ownHero } from './hero-roster.js';
export { BASICS };
const duration=skill=>Math.ceil(skill.cooldown*1.45);
const recharge=(skill,arcane,rank)=>Math.ceil(duration(skill)*(arcane?.75:1)*(1-.12*(rank-1)));
export const laneCooldown=(skill,arcane=false,rank=1)=>recharge(skill,arcane,rank)/10;
const strength=.28;
const scale=n=>Math.round((n||0)*strength);
export {scale as laneAmount};
export function laneEffect(spell){
  const tags=[({ring:'Area',ward:'Ward',wave:'Wave',bolt:spell.pierce?'Pierce':'Shot'})[spell.kind]];
  for(const [k,label] of Object.entries({damage:'dmg',heal:'heal',shield:'shield',arc:'chain',grace:'heal',absorb:'shield'})){
    if(spell[k])tags.push(scale(spell[k])+' '+label);
  }
  for(const [k,label] of Object.entries({cleanse:'Cleanse',stun:'Stun',root:'Root',slow:'Slow',burn:'Burn',leech:'Drain',haste:'Haste',pull:'Snare',break:'Shred'})){
    if(spell[k])tags.push(label);
  }
  return tags.filter(Boolean).join(' · ');
}
const weakest=(a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id);
const byRange=(p,tools)=>(a,b)=>tools.distance(p,a)-tools.distance(p,b)||a.id.localeCompare(b.id);

export function validLaneSpells(m,u){
  const timers=u.laneSpells;
  if(timers===undefined)return true;
  if(!m.heroDraft||!u.heroStage||!timers||typeof timers!=='object'||Array.isArray(timers))return false;
  const kit=DUEL_SKILLS[u.unitId];
  return !!kit&&['next',...BASICS].every(k=>Number.isSafeInteger(timers[k])&&timers[k]>=0&&
    (!training(m)||!timers[k]||k==='next'||ranks(ownHero(m,u))[BASICS.indexOf(k)]>0)&&
    timers[k]<=m.tick+(k==='next'?10:duration(kit[k])));
}

// Wards wait for an actual threat, an injury or a removable debuff.
// A self-only ward never becomes a team buff just because units overlap.
function protect(u,skill,tools,threat){
  const friends=skill.radius?tools.nearby(u,u.team,skill.radius).sort(weakest).slice(0,4):[u];
  const shield=scale(skill.shield),heal=scale(skill.heal),touched=[];
  for(const ally of friends){
    let useful=false;
    if(skill.cleanse&&(ally.poisonTime||ally.slowTime||ally.armorBreak)){
      for(const field of ['poisons','slows','armorBreaks'])tools.cleanse(ally,field);
      useful=true;
    }
    if(heal&&ally.hp<ally.maxHp-4){
      tools.heal(ally,heal,u);
      useful=true;
    }
    if(shield&&(threat||useful)&&ally.shield<shield*.6)useful=tools.ward(u,ally,shield,3.5)||useful;
    if(skill.haste&&threat){
      ally.hasteTime=Math.max(ally.hasteTime,skill.haste/10);
      useful=true;
    }
    if(useful)touched.push(ally);
  }
  return touched;
}

function aim(u,target,skill,tools){
  const distance=tools.distance(u,target),air=tools.def(u).canHitAir;
  if(skill.kind==='ring'){
    // Place a circle on the densest reachable cluster. Self circles stay
    // attached to the caster. Do not spend a cooldown on an empty cast.
    const reach=skill.range+skill.radius;
    if(distance>reach)return [];
    const foes=tools.nearby(u,target.team,reach,air);
    let group=[];
    for(const center of skill.range?[target,...foes.slice(0,5)]:[u]){
      const d=tools.distance(u,center);
      const p=d<=skill.range?center:{x:u.x+(center.x-u.x)*skill.range/d,z:u.z+(center.z-u.z)*skill.range/d};
      const inside=foes.filter(t=>tools.distance(p,t)<=skill.radius);
      if(inside.length>group.length)group=inside;
      if(group.length>=3)break;
    }
    return group.sort(weakest).slice(0,3);
  }
  if(distance>skill.range)return [];
  const dx=target.x-u.x,dz=target.z-u.z;
  if(distance<.01)return [target];
  // Stop a bolt at the first body in the line. Piercing shots continue.
  const line=tools.nearby(u,target.team,skill.range,air).filter(t=>{
    const x=t.x-u.x,z=t.z-u.z;
    return x*dx+z*dz>0&&Math.abs(x*dz-z*dx)<=distance*(skill.radius+.56);
  });
  return line.sort(byRange(u,tools)).slice(0,skill.pierce?3:1);
}

function strike(u,targets,skill,key,tools,scalePower=scale){
  const source={id:u.id+'-lane'+key,unitId:u.unitId,team:u.team};
  for(const t of targets){
    let power=skill.damage;
    if(t.poisonTime&&skill.ignite)power+=skill.ignite;
    if(u.shield&&skill.empower)power+=skill.empower;
    if(t.hp<t.maxHp*.4&&skill.finish)power+=skill.finish;
    const control=skill.stun?'stun':skill.root||skill.pull?'root':null;
    const duration=skill.pull ? .65 : Math.max(.3,(skill.stun||skill.root||0)*.06);
    tools.abilityHits.push({source:u,target:t,type:'magic',damage:scalePower(power),...(control?{control,duration}:{})});
    if(skill.burn)tools.applyStatus(t,'poisons',scalePower(skill.burn)/2,2,source);
    if(skill.slow)tools.applyStatus(t,'slows',.3,skill.slow/10,source);
    if(skill.break)tools.applyStatus(t,'armorBreaks',2,skill.break/10,source);
    if(skill.leech)tools.heal(u,scalePower(skill.leech),u);
    if(key==='r'&&skill.curse)t.curseTime=Math.max(t.curseTime,skill.curse/10);
  }
  if(skill.absorb)tools.ward(u,u,scalePower(skill.absorb)*targets.length,3.5);
  if(skill.grace)tools.healGroup(u,tools.nearby(u,u.team,5).sort(weakest).slice(0,3),scalePower(skill.grace)*(key==='r'?targets.length:1));
  if(skill.arc){
    const first=targets[0],second=tools.nearby(first,first.team,4,tools.def(u).canHitAir)
      .filter(t=>!targets.includes(t)).sort(byRange(first,tools))[0];
    if(second){
      targets.push(second);
      tools.abilityHits.push({source:u,target:second,type:'magic',damage:scalePower(skill.arc)});
    }
  }
}

// Called by the simulation, never by a player order. All timers belong to
// this deployment and use the lane clock, which stops for drafts and duels.
export function autoCast(s,u,target,tools){
  const learned=training(s.muster)?ranks(ownHero(s.muster,u)):null;
  if(learned&&!learned[0]&&!learned[1]&&!learned[2])return;
  const tick=s.muster.tick,kit=fighterKit(u);
  if(!kit||u.hp<=0||u.stunTime>0||u.castAt||u.laneSpells?.next>tick)return;
  const enemy=target&&!target.kind&&target.hp>0&&target.team!==u.team&&
    (tools.def(u).canHitAir||tools.def(target).role!=='flying');
  const threat=enemy&&tools.distance(u,target)<=Math.max(8,u.range+2);
  // A healer can save a wounded ally between skirmishes. Check idle
  // formations only twice a second, offset by seat to spread out work.
  if(!threat&&(tick+u.commander)%5)return;
  const timers=u.laneSpells??={q:0,w:0,e:0,next:0};
  const urgent=u.hp<u.maxHp*.5||u.poisonTime||u.slowTime;
  const keys=urgent?['w','e','q']:BASICS;
  for(const k of keys){
    const rank=learned?learned[BASICS.indexOf(k)]:1;
    if(!rank||timers[k]>tick)continue;
    const spell=kit[k];
    let recipients;
    if(spell.kind==='ward'){
      if(!threat&&!spell.cleanse&&!spell.heal)continue;
      recipients=protect(u,spell,tools,threat);
    }else{
      if(!enemy)continue;
      recipients=aim(u,target,spell,tools);
      if(recipients.length)strike(u,recipients,spell,k,tools);
    }
    if(!recipients.length)continue;
    timers[k]=tick+recharge(spell,u.boon==='arcane',rank);
    timers.next=tick+10;
    battleCue(s,k,u,recipients);
    return k;
  }
}

export function castAlternate(s,u,target,tools){
  if(!hasUltimate(s.muster,u)||u.ultimateUsed||u.attacks<(u.build[4]===1?2:3)||!target||target.kind||target.hp<=0)return false;
  const r=fighterKit(u).r;
  let touched;
  if(r.kind==='ward'){
    if(tools.distance(u,target)>u.range+2)return false;
    touched=tools.nearby(u,u.team,r.radius).sort(weakest).slice(0,4);
    for(const ally of touched){
      if(r.shield)tools.ward(u,ally,lanePower(r.shield),5);
      if(r.heal)tools.heal(ally,lanePower(r.heal),u);
      if(r.cleanse)for(const k of ['poisons','slows'])tools.cleanse(ally,k);
      if(r.repair)tools.cleanse(ally,'armorBreaks');
      if(r.purify){ally.curseTime=0;ally.rootTime=0;ally.rootUntil=s.time;}
    }
  }else{
    touched=aim(u,target,r,tools);
    if(touched.length)strike(u,touched,r,'r',tools,lanePower);
  }
  if(!touched.length)return false;
  u.ultimateUsed=true;
  battleCue(s,'ultimate',u,touched);
  return true;
}
