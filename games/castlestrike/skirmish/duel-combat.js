import { HERO_OPTIONS } from './armies.js';
import { DUEL_RADIUS as RADIUS, GUARD, R_WARMUP, recoveryOf, WINDUP, RIPOSTE_WINDUP, GUARD_TICKS, EVADE_TICKS, STAGGER, RIPOSTE, RIPOSTE_POWER } from './duel-skills.js';
import { emptyBuild, fighterKit } from './evolution.js';
import { training, ULTIMATE_TIER } from './lane-training.js';
import { arenaBounds,pillars,PILLAR_HP,intercept,obstacle,outside,stopAtStone,waypoint,VENTS,untilFlare,WARNING } from './duel-terrain.js';
export { DUEL_SKILLS } from './duel-skills.js';

// Distances are in arena meters. All durations, including cooldowns and
// projectile travel, use the same 10 Hz clock as the match simulation.
const START=30,LIMIT=425,VERDICT=25;
const SPELLS=['q','w','e','r'],ACTIONS=[...SPELLS,'dash'];
const clamp=(v,limit)=>Math.max(-limit,Math.min(limit,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const team=i=>i<3?'player':'enemy';
const other=i=>i<3?i+3:i-3;

export function duelHero(l){
  const choices=HERO_OPTIONS[l.faction];
  return choices.find(h=>h.id===l.heroChoice)?.id||choices[0].id;
}
function fighter(m,seat,{spawn,spacing}){
  const l=m.leaders[seat],evolved=m.evolution===true,paced=evolved&&m.duelPacing===true,stance=paced&&m.swordplay===true;
  const identity={unitId:duelHero(l),...(paced?{paced}:{}),...(stance?{stance}:{}),...(evolved?{build:Array.isArray(l.build)?l.build.slice():emptyBuild()}:{})};
  const spec=fighterKit(identity),side=seat<3?1:-1;
  // Live duels keep the chosen ultimate. Practice and archived matches
  // have no lane XP and retain the original four-spell loadout.
  const locked=training(m)&&l.heroXp!==undefined&&!l.build?.[ULTIMATE_TIER];
  return {seat,team:team(seat),...identity,heroStage:Math.min(3,1+(l.heroMarches||0)),
    ...(evolved?{resolve:0,combo:0}:{}),
    ...(paced?{recovery:0}:{}),
    ...(stance?{swing:null,guard:0,evade:0,riposte:0}:{}),
    ...(locked?{ultimateLocked:true}:{}),
    x:-side*spawn,z:spacing*(seat%3-(m.teamSize-1)/2),heading:side*Math.PI/2,radius:RADIUS,
    hp:spec.maxHp,maxHp:spec.maxHp,shield:0,ward:0,goal:null,
    cd:{q:0,w:0,e:0,r:locked?0:spec.r.warmup,dash:0,basic:0,...(stance?{guard:0}:{})},
    stun:0,slow:0,root:0,haste:0,broken:0,curse:0,rally:0,burn:null,attack:0,damage:0,kills:0};
}
export function createDuel(s){
  const {teamSize}=s.muster,fighters=[];
  const stance=s.muster.swordplay===true&&s.muster.duelPacing===true&&s.muster.evolution===true;
  const version=stance?teamSize===1?4:5:s.muster.laneTraining?3:2,arena=arenaBounds(version);
  for(const start of [0,3])for(let i=start;i<start+teamSize;i++)
    fighters.push(fighter(s.muster,i,arena));
  return {kind:'duel',version,wave:s.wave,tick:0,start:START,end:LIMIT,duration:LIMIT+VERDICT,winner:null,
    difficulty:s.difficulty||'normal',fighters,shots:[],effects:[],zones:[],serial:0,
    ...(s.muster.evolution===true?{cover:pillars(version)}:{})};
}
const reflect=v=>v? -v:0;
function mirrored(item){
  const copy={...item,x:reflect(item.x),seat:other(item.seat),team:team(other(item.seat))};
  for(const key of ['tx','vx','heading'])if(key in item)copy[key]=reflect(item[key]);
  if(item.goal)copy.goal={...item.goal,x:reflect(item.goal.x)};
  if(item.cd)copy.cd={...item.cd};
  if(item.burn)copy.burn={...item.burn,seat:other(item.burn.seat)};
  if(item.swing)copy.swing={...item.swing,seat:other(item.swing.seat)};
  if(item.hits)copy.hits=item.hits.map(other);
  if(item.build)copy.build=item.build.slice();
  return copy;
}
export function mirrorDuel(d){
  if(!d)return d;
  return {...d,winner:d.winner==='player'?'enemy':d.winner==='enemy'?'player':d.winner,
    ...(d.cover?{cover:d.cover.map(p=>({...p,x:-p.x})).sort((a,b)=>a.x-b.x||a.z-b.z)}:{}),
    fighters:d.fighters.map(mirrored).sort((a,b)=>a.seat-b.seat),shots:d.shots.map(mirrored),
    effects:d.effects.map(mirrored),zones:d.zones.map(mirrored)};
}

const member=(d,i)=>d.fighters.find(f=>f.seat===i);
const alive=f=>f.hp>0;
const data=(d,p)=>fighterKit(member(d,p.seat))[p.action];
function point(d,x,z){
  const {X,Z}=arenaBounds(d.version);
  return {x:clamp(x,X),z:clamp(z,Z)};
}
function toward(d,from,to,length){
  const dx=to.x-from.x,dz=to.z-from.z,dist=Math.hypot(dx,dz),k=dist?Math.min(1,length/dist):0;
  return point(d,from.x+dx*k,from.z+dz*k);
}
function effect(d,f,kind,target,radius,color,from=target,life=5){
  if(d.effects.length>=72)d.effects.shift();
  d.effects.push({id:++d.serial,seat:f.seat,team:f.team,kind,x:from.x,z:from.z,tx:target.x,tz:target.z,
    radius,color,life,maxLife:life});
  return d.effects.at(-1);
}
function heal(d,f,n){
  if(!alive(f)||f.hp>=f.maxHp)return;
  if(f.hp<f.maxHp/2)n+=fighterKit(f).trait.deepHeal||0;
  f.hp=Math.min(f.maxHp,f.hp+n);
  effect(d,f,'heal',f,.86,'#86ffba');
}
function protect(d,f,n,stack=false){
  if(!alive(f)||!n)return;
  f.ward=35;f.shield=stack?Math.min(390,f.shield+n):Math.max(f.shield,n);
  effect(d,f,'ward',f,.85,'#abeaff');
}
const friends=(d,f,radius)=>d.fighters.filter(t=>alive(t)&&t.team===f.team&&(t===f||radius&&distance(t,f)<=radius));
const weakest=allies=>allies.reduce((a,b)=>a.hp/a.maxHp<=b.hp/b.maxHp?a:b);
function bless(d,f,spec){
  const trait=fighterKit(f).trait,ward=spec.kind==='ward';
  const allies=friends(d,f,ward?spec.radius:5);
  const rally=Math.max(spec.rally||0,ward?trait.rallyWard||0:0);
  const shield=(ward?spec.shield:spec.teamWard||0)+(trait.bulwark||0);
  for(const ally of spec.weakest?[weakest(allies)]:allies){
    if(spec.cleanse){ally.slow=0;ally.burn=null;}
    if(spec.purify){ally.curse=0;ally.root=0;}
    if(spec.repair)ally.broken=0;
    if(rally)ally.rally=Math.max(ally.rally,rally);
    if(spec.haste)ally.haste=Math.max(ally.haste,spec.haste);
    if(spec.heal)heal(d,ally,spec.heal+(spec.critical&&ally.hp<ally.maxHp*.4?spec.critical:0));
    if(spec.overflow&&ally.shield)heal(d,ally,spec.overflow);
    else protect(d,ally,shield);
  }
}
function cast(d,f,action,aim){
  const kit=fighterKit(f),spec=kit[action],trait=kit.trait;
  const pos=toward(d,f,aim,spec.range),angle=Math.atan2(aim.x-f.x,aim.z-f.z);
  f.cd[action]=spec.cooldown;
  if(spec.range)f.heading=angle;
  if(action==='guard'){
    f.guard=GUARD_TICKS;
    // Raising the weapon gives up a blow already on its way.
    if(f.swing){f.swing=null;f.cd.basic=Math.min(f.cd.basic,WINDUP);}
    effect(d,f,'guard',f,.9,spec.color,f,GUARD_TICKS);
    return;
  }
  if(f.stance)f.guard=0;
  if(action==='dash'){
    if(f.stance)f.evade=EVADE_TICKS;
    const endpoint=d.cover?stopAtStone(d.cover,f,pos,f.radius):pos;
    effect(d,f,'dash',endpoint,f.radius,spec.color,f,4);
    Object.assign(f,endpoint,{slow:0,goal:null});
    if(trait.blossom)for(const ally of friends(d,f,4))heal(d,ally,trait.blossom);
    if(trait.quick)f.cd.q=Math.max(0,f.cd.q-trait.quick);
    if(trait.aegis)protect(d,f,trait.aegis);
    return;
  }
  f.attack=4;
  if(f.paced)f.recovery=recoveryOf(f);
  if(spec.selfWard)protect(d,f,spec.selfWard);
  if(spec.selfHeal)heal(d,f,spec.selfHeal);
  if(spec.selfRally)f.rally=Math.max(f.rally,spec.selfRally);
  if(spec.teamWard||spec.rally||spec.kind==='ward')bless(d,f,spec);
  if(spec.kind==='ward'){
    effect(d,f,'ward',f,Math.max(.9,spec.radius),spec.color);
    return;
  }
  const base={id:++d.serial,seat:f.seat,team:f.team,action,color:spec.color,radius:spec.radius};
  if(spec.kind==='ring'){
    d.zones.push({...base,...pos,life:spec.delay,maxLife:spec.delay});
    return;
  }
  const shot={...base,x:f.x,z:f.z,vx:Math.sin(angle)*spec.speed,vz:Math.cos(angle)*spec.speed,
    left:spec.range,hits:[]};
  d.shots.push(shot);
  if(spec.twin)d.shots.push({...shot,id:++d.serial,hits:[],wait:2});
}
const no=message=>({ok:false,message});
export function duelOrder(d,seat,cmd){
  if(d?.kind!=='duel'||cmd?.type!=='duel'||d.winner)return no('Wait for a bridge duel.');
  const f=member(d,seat),{action,x,z}=cmd;
  if(!f||!alive(f))return no('Your hero has fallen.');
  if((x!==undefined||z!==undefined)&&(!Number.isFinite(x)||!Number.isFinite(z)))return no('Aim inside the arena.');
  if(action==='stop'){f.goal=null;return {ok:true,message:'Holding position.'};}
  if(action!=='move'&&!ACTIONS.includes(action)&&!(action==='guard'&&f.stance))return no('Unknown duel order.');
  if(action==='r'&&f.ultimateLocked)return no('Learn an ultimate in the lane first.');
  const skill=fighterKit(f)[action];
  const self=skill?.range===0&&x===undefined;
  if(!self&&x===undefined)return no('Aim inside the arena.');
  const aim=self?point(d,f.x,f.z):point(d,x,z);
  if(action==='move'){
    f.goal=aim;
    return {ok:true,message:'Moving.'};
  }
  if(d.tick<START)return no('Wait for the countdown.');
  if(f.stun)return no('Stunned.');
  if(action==='dash'&&f.root)return no('Rooted.');
  if(f.cd[action])return no(skill.name+' is recharging.');
  if(f.recovery&&action!=='dash'&&action!=='guard')return no('Recovering from your last spell.');
  if((skill.speed||action==='dash')&&distance(f,aim)<.001)return no('Aim away from your hero.');
  if(d.cover&&action==='dash'&&distance(f,stopAtStone(d.cover,f,toward(d,f,aim,skill.range),f.radius))<.05)
    return no('Pillar in the way.');
  cast(d,f,action,aim);
  return {ok:true,message:skill.name};
}

function walk(d,f){
  if(!f.goal||f.stun||f.root)return;
  const {cover}=d;
  const step=fighterKit(f).speed*(f.slow ? .5 : 1)*(f.haste?1.35:1)*(f.guard?.45:1)*(f.swing&&fighterKit(f).range>4?.85:1);
  const next=cover?waypoint(cover,f):f.goal;
  if(!f.attack&&distance(f,next)>.001)f.heading=Math.atan2(next.x-f.x,next.z-f.z);
  Object.assign(f,toward(d,f,next,step));
  if(cover)outside(cover,f,f.radius);
  if(distance(f,f.goal)<.001)f.goal=null;
}
function separate(d,fighters){
  for(let i=0;i<fighters.length;i++)for(let j=i+1;j<fighters.length;j++){
    const a=fighters[i],b=fighters[j],dist=distance(a,b),push=(a.radius+b.radius-dist)*.5;
    if(push<=0)continue;
    const dx=(dist?(b.x-a.x)/dist:1)*push,dz=(dist?(b.z-a.z)/dist:0)*push;
    Object.assign(a,point(d,a.x-dx,a.z-dz));
    Object.assign(b,point(d,b.x+dx,b.z+dz));
  }
}
const nearest=f=>(a,b)=>distance(f,a)-distance(f,b)||a.seat-b.seat;
function autoAttack(d,f,enemies,hits){
  if(f.stun||f.cd.basic||!enemies.length)return;
  const spec=fighterKit(f),{trait}=spec;
  const foe=d.cover?enemies.find(t=>!obstacle(d.cover,f,t)):enemies[0];
  if(!foe)return;
  const gap=distance(f,foe);
  if(gap>spec.range)return;
  const interval=spec.interval-(f.hp<f.maxHp/2?trait.frenzy||0:0);
  f.cd.basic=Math.round(interval/(f.rally?1.25:1));
  f.heading=Math.atan2(foe.x-f.x,foe.z-f.z);
  if(!f.stance){strike(d,f,foe,hits);return;}
  const left=f.riposte?RIPOSTE_WINDUP:WINDUP;
  f.swing={seat:foe.seat,left,from:left};
}
// Follow the target through the windup. A target that steps out of reach or
// behind stone before the blow lands is missed.
function swing(d,f,hits){
  if(f.stun){f.swing=null;return;}
  const {range}=fighterKit(f),foe=member(d,f.swing.seat);
  if(!alive(foe)){f.swing=null;f.cd.basic=0;return;}
  f.heading=Math.atan2(foe.x-f.x,foe.z-f.z);
  if(--f.swing.left>0)return;
  f.swing=null;
  if(distance(f,foe)>range+(range>4?1.2:.6)||obstacle(d.cover,f,foe)){
    f.attack=4;
    effect(d,f,'miss',foe,.5,'#d9e2ee',f,6);
    return;
  }
  strike(d,f,foe,hits);
}
function strike(d,f,foe,hits){
  const spec=fighterKit(f),trait=spec.trait,gap=distance(f,foe),wounded=f.hp<f.maxHp/2;
  f.attack=4;
  let damage=spec.attackDamage,leech=trait.drain;
  if(trait.distance&&gap>5)damage+=trait.distance;
  if(trait.sunder&&foe.broken)damage+=trait.sunder;
  if(trait.fresh&&foe.hp>foe.maxHp*.6)damage+=trait.fresh;
  if(trait.brittle&&(foe.stun||foe.slow))damage+=trait.brittle;
  if(trait.surge&&f.cd.dash)damage+=trait.surge;
  if(trait.duel&&friends(d,foe,4).length===1)damage+=trait.duel;
  if(trait.ember&&foe.burn)leech=trait.ember;
  if(trait.sap&&foe.root)leech=trait.sap;
  if(trait.feed&&foe.hp<foe.maxHp/2)leech=trait.feed;
  if(trait.prayer&&wounded)f.cd.e=Math.max(0,f.cd.e-trait.prayer);
  if(trait.bone&&!f.shield)protect(d,f,trait.bone);
  if(trait.mend)heal(d,weakest(friends(d,f,5)),trait.mend);
  const riposte=!!f.riposte;
  if(riposte){damage=Math.round(damage*RIPOSTE_POWER);f.riposte=0;}
  const slow=trait.chill||(foe.burn&&trait.venom);
  const extend=trait.eclipse&&foe.broken?Math.min(40,foe.broken+trait.eclipse):0;
  hits.push({f,foe,basic:true,...(riposte?{riposte}:{}),spec:{damage,color:'#ffe6b1',leech,slow,break:extend,curse:trait.hex,arc:trait.spark}});
  effect(d,f,'strike',foe,.18,'#ffe6b1',f,3);
}

// Find the first intersection along the entire projectile segment. Fast
// arrows can travel farther than a fighter's diameter between two ticks.
function travel(d,p,hits,blocks){
  if(p.wait){p.wait--;return true;}
  const spec=data(d,p),f=member(d,p.seat);
  const dx=p.vx/spec.speed,dz=p.vz/spec.speed,travel=Math.min(spec.speed,p.left);
  const wall=d.cover&&intercept(d.cover,p,dx,dz,travel,p.radius);
  const contacts=[];
  for(const foe of d.fighters){
    if(!alive(foe)||foe.team===p.team||p.hits.includes(foe.seat))continue;
    const x=foe.x-p.x,z=foe.z-p.z,dot=x*dx+z*dz;
    const disc=(p.radius+foe.radius)**2-(x*dz-z*dx)**2;
    if(disc<0)continue;
    const extent=Math.sqrt(disc);
    if(dot+extent>=0&&dot-extent<=travel)contacts.push({foe,t:Math.max(0,dot-extent)});
  }
  contacts.sort((a,b)=>a.t-b.t||a.foe.seat-b.foe.seat);
  for(const {foe,t} of contacts){
    if(wall&&wall.t<=t)break;
    // A dash slips through the whole shot, not only this step of its flight.
    if(foe.evade){
      p.hits.push(foe.seat);
      effect(d,foe,'miss',foe,.7,'#c9ecff',foe,7);
      continue;
    }
    hits.push({f,foe,spec,spell:true,shot:p.action!=='r'});
    if(!spec.pierce)return false;
    p.hits.push(foe.seat);
  }
  if(wall){
    blocks.push({f,stone:wall.stone,damage:spec.damage});
    return false;
  }
  p.x+=dx*travel;p.z+=dz*travel;p.left-=travel;
  const {X,Z}=arenaBounds(d.version);
  return p.left>1e-8&&Math.abs(p.x)<=X+p.radius&&Math.abs(p.z)<=Z+p.radius;
}
function detonate(d,p,hits,blocks){
  if(--p.life>0)return true;
  const f=member(d,p.seat),spec=data(d,p);
  effect(d,f,'ring',p,p.radius,p.color,p,6);
  const targets=d.fighters.filter(foe=>alive(foe)&&foe.team!==p.team&&distance(foe,p)<=p.radius+foe.radius);
  const core=spec.core&&targets.sort(nearest(p))[0];
  for(const foe of targets)hits.push({f,foe,spell:true,spec:foe===core?{...spec,damage:spec.damage+spec.core}:spec});
  if(d.cover)for(const stone of d.cover)if(stone.hp&&distance(p,stone)<=p.radius+stone.radius)
    blocks.push({f,stone,damage:Math.ceil(spec.damage*.6)});
  return false;
}
// Turn the blow away. Only an attacker within reach is thrown off balance.
function parry(d,f,foe,basic){
  effect(d,foe,'parry',foe,.95,'#fff0b0',f,9);
  Object.assign(foe,{guard:Math.min(foe.guard,1),riposte:RIPOSTE});
  foe.cd.basic=0;
  if(!basic||!alive(f)||distance(f,foe)>3.8)return;
  f.stun=Math.max(f.stun,Math.ceil(STAGGER*(f.resolve?.5:1)*(fighterKit(f).trait.tenacity||1)));
  f.swing=null;f.resolve=25;
}
function resolve(d,{f,foe,spec,spell,basic,shot,riposte}){
  if(!alive(foe))return;
  if(foe.evade&&(spell||basic)){
    effect(d,foe,'miss',foe,.7,'#c9ecff',foe,7);
    return;
  }
  if(foe.guard&&(basic||shot)){parry(d,f,foe,basic);return;}
  const guard=fighterKit(foe).trait;
  let amount=spec.damage;
  // A teammate can convert an opening too. The lockout is per victim,
  // shared by all attackers, so a volley cannot chain the bonus indefinitely.
  const combo=d.cover&&spell&&!foe.combo&&(foe.stun||foe.slow||foe.root);
  if(combo){amount*=1.12;foe.combo=18;}
  if(spec.finish&&foe.hp<foe.maxHp*.4)amount+=spec.finish;
  if(spec.ignite&&foe.burn)amount+=spec.ignite;
  if(spec.empower&&f.shield)amount+=spec.empower;
  if(spec.chill&&foe.slow)amount+=spec.chill;
  if(foe.broken)amount*=1.25;
  if(f.curse)amount*=.8;
  if(guard.shieldGuard&&foe.shield)amount*=guard.shieldGuard;
  if(guard.lastGuard&&foe.hp<foe.maxHp/2)amount*=guard.lastGuard;
  if(guard.rangedGuard&&distance(f,foe)>4)amount*=guard.rangedGuard;
  if(guard.meleeGuard&&distance(f,foe)<=3)amount*=guard.meleeGuard;
  amount=Math.round(amount);
  const blocked=Math.min(foe.shield,amount),dealt=Math.min(foe.hp,amount-blocked);
  foe.shield-=blocked;foe.hp-=dealt;f.damage+=dealt;
  const flash=effect(d,f,'hit',foe,.66,spec.color,foe,d.cover?6:3);
  if(d.cover){
    flash.value=dealt;
    if(combo)flash.combo=true;
    if(riposte)flash.riposte=true;
    if(blocked&&!dealt)flash.blocked=true;
  }
  if(spec.leech)heal(d,f,spec.leech);
  if(spec.absorb)protect(d,f,spec.absorb,true);
  if(spec.grace)for(const ally of friends(d,f,spec.graceRadius||4))heal(d,ally,spec.grace);
  if(spec.arc){
    const next=d.fighters.filter(t=>t.team===foe.team&&t!==foe&&alive(t)&&distance(t,foe)<=4).sort(nearest(foe))[0];
    if(next){
      effect(d,f,'strike',next,.36,spec.color,foe);
      resolve(d,{f,foe:next,spec:{damage:spec.arc,color:spec.color}});
    }
  }
  if(!alive(foe)){
    foe.burn=null;foe.goal=null;f.kills++;
    if(foe.stance)Object.assign(foe,{swing:null,guard:0,evade:0,riposte:0});
    if(d.cover)effect(d,f,'finish',foe,1.8,'#ffdda1',f,10);
    effect(d,foe,'death',foe,1.4,spec.color,foe,12);
    return;
  }
  if(spec.pull){
    const to=toward(d,foe,f,spec.pull);
    Object.assign(foe,d.cover?stopAtStone(d.cover,foe,to,foe.radius):to);
  }
  if(spec.burn)foe.burn={seat:f.seat,life:20,damage:spec.burn/4};
  if(spec.break)foe.broken=Math.max(foe.broken,spec.break);
  for(const k of ['slow','curse'])if(spec[k])foe[k]=Math.max(foe[k],spec[k]);
  const duration=(guard.tenacity||1)*(d.cover&&foe.resolve ? .5 : 1);
  for(const k of ['root','stun'])if(spec[k])foe[k]=Math.max(foe[k],Math.ceil(spec[k]*duration));
  if(d.cover&&(spec.root||spec.stun))foe.resolve=25;
}
function timers(d,f,hits){
  if(f.resolve)f.resolve--;
  if(f.combo)f.combo--;
  if(f.recovery)f.recovery--;
  for(const k of ['stun','slow','root','broken','haste','curse','rally','attack','guard','evade','riposte'])if(f[k])f[k]--;
  if(f.ward&&d.tick>START)f.ward--;
  for(const k of ['q','w','e','r','dash','basic','guard'])if(f.cd[k]&&(k!=='r'||d.tick>START))f.cd[k]--;
  if(!f.ward)f.shield=0;
  if(f.burn){
    if(--f.burn.life%5===0)hits.push({f:member(d,f.burn.seat),foe:f,spec:{damage:f.burn.damage,color:'#ff8b56'}});
    if(!f.burn.life)f.burn=null;
  }
}
function result(d){
  const health=side=>d.fighters.filter(f=>f.team===side).reduce((s,f)=>s+f.hp/f.maxHp,0);
  const west=health('player'),east=health('enemy');
  if(west&&east&&d.tick<LIMIT)return null;
  return Math.abs(west-east)<1e-8?'draw':west>east?'player':'enemy';
}
function verdict(d){
  d.winner=result(d);
  if(!d.winner)return;
  d.end=d.tick;d.duration=d.end+VERDICT;
  d.shots=[];d.zones=[];
  for(const f of d.fighters){
    f.goal=null;f.attack=0;
    if(f.stance)Object.assign(f,{swing:null,guard:0,evade:0});
  }
}

export function stepDuel(d,humans=[]){
  if(d.tick>=d.duration)return true;
  d.tick++;
  d.effects=d.effects.filter(e=>--e.life>0);
  if(d.tick<START||d.winner)return d.tick===d.duration;
  const live=d.fighters.filter(alive),hits=[],blocks=[];
  for(const f of live)timers(d,f,hits);
  // Everyone plans against the same snapshot. A bot acting later in the
  // seat order cannot dodge a bolt fired on this exact tick.
  const intents=[];
  for(const f of live)if(!humans.includes(f.seat))bot(d,f,live,intents);
  for(const intent of intents)duelOrder(d,intent.seat,intent);
  for(const f of live)walk(d,f);
  separate(d,live);
  if(d.cover)for(const f of live)outside(d.cover,f,f.radius);
  for(const f of live)if(f.swing)swing(d,f,hits);
  else if(!f.guard)autoAttack(d,f,live.filter(t=>t.team!==f.team).sort(nearest(f)),hits);
  d.shots=d.shots.filter(p=>travel(d,p,hits,blocks));
  d.zones=d.zones.filter(p=>detonate(d,p,hits,blocks));
  // Commit impacts after traversal. Simultaneous casts see the same wall,
  // even if the first projectile deals enough damage to destroy it.
  for(const {f,stone,damage} of blocks){
    if(!stone.hp)continue;
    stone.hp=Math.max(0,stone.hp-damage);
    effect(d,f,stone.hp?'chip':'shatter',stone,stone.radius,'#ffd893',stone,stone.hp?4:10);
  }
  if(d.cover&&untilFlare(d)===0)for(const vent of VENTS)for(const f of live)
    if(distance(f,vent)<=vent.radius+f.radius){
      f.slow=Math.max(f.slow,15);f.broken=Math.max(f.broken,15);
      effect(d,f,'ring',f,1.16,'#ff9545',f,6);
    }
  for(const hit of hits)resolve(d,hit);
  verdict(d);
  return d.tick===d.duration;
}

// Bots send exactly the same orders as a player. Look only at visible shots
// and movement. No extra health, damage or cooldown reduction on hard.
function danger(d,f){
  for(const a of d.zones)if(a.team!==f.team&&distance(a,f)<a.radius+f.radius)return a;
  if(d.cover&&untilFlare(d)<WARNING)for(const vent of VENTS)
    if(distance(vent,f)<vent.radius+f.radius)return vent;
  for(const p of d.shots){
    if(p.team===f.team||p.hits.includes(f.seat))continue;
    const speed=Math.hypot(p.vx,p.vz);
    const t=((f.x-p.x)*p.vx+(f.z-p.z)*p.vz)/(speed*speed);
    if(t<0||t>4||t*speed>p.left+.6)continue;
    if(Math.hypot(p.x+t*p.vx-f.x,p.z+t*p.vz-f.z)<p.radius+f.radius){
      if(d.cover&&intercept(d.cover,p,p.vx/speed,p.vz/speed,t*speed,p.radius))continue;
      return p;
    }
  }
}
// Compare actual endpoints against the entire incoming flight path, not
// just the current projectile position. Save dash when walking suffices.
function dodge(d,f,risk,kit,hard,order){
  const missile=risk.vx!==undefined;
  const speed=missile?Math.hypot(risk.vx,risk.vz):0;
  const eta=missile?distance(f,risk)/speed:risk.life??untilFlare(d);
  const angle=missile?Math.atan2(risk.vz,risk.vx)+Math.PI/2:Math.atan2(f.z-risk.z,f.x-risk.x);
  const reach=risk.radius+f.radius;
  const walk=kit.speed*(f.slow ? .5 : 1)*(f.haste?1.35:1);
  const horizon=Math.max(1,Math.floor(eta));
  const room=missile?reach:reach-distance(risk,f);
  const canStep=walk*horizon>room+.3;
  const dash=!f.cd.dash&&(!canStep||!hard);
  const length=dash?kit.dash.range:Math.max(1.5,room+.7);
  let goal,best=-Infinity;
  for(const a of [angle,angle+Math.PI,angle+.76,angle-.76,angle+Math.PI-.76,angle+Math.PI+.76]){
    const to=stopAtStone(d.cover,f,point(d,f.x+Math.cos(a)*length,f.z+Math.sin(a)*length),f.radius);
    if(distance(f,to)<.5)continue;
    const clear=missile?Math.abs((to.x-risk.x)*risk.vz-(to.z-risk.z)*risk.vx)/speed:distance(to,risk);
    let score=clear-reach;
    if(hard){
      for(const z of d.zones)if(z.team!==f.team&&distance(z,to)<z.radius+f.radius)score-=4;
      if(untilFlare(d)<WARNING&&VENTS.some(v=>distance(v,to)<v.radius+f.radius))score-=4;
      for(const t of d.fighters)if(alive(t)&&t.team!==f.team&&distance(to,t)<2)score-=1;
    }
    if(score>best){best=score;goal=to;}
  }
  if(!goal)return false;
  order(dash?'dash':'move',goal);
  return true;
}
// Raise the guard against a blow or a shot about to land. Harder bots read
// more of them. The roll comes from the duel itself, so every player and
// every replay sees the same choice.
const PARRY={easy:.06,normal:.28,hard:.55};
const roll=(d,f)=>(Math.imul(Math.imul(d.tick*31+f.seat*7+d.serial*131+d.wave,0x9e3779b1)^0x5bd1e995,0x85ebca6b)>>>0)/4294967296;
function reflex(d,f,level,intents){
  if(f.stun||f.guard||f.evade||f.cd.guard)return false;
  const blow=d.fighters.some(t=>alive(t)&&t.swing?.seat===f.seat&&t.swing.left===Math.min(3,t.swing.from));
  const shot=!blow&&d.shots.some(p=>{
    if(p.team===f.team||p.action==='r'||p.wait||p.hits.includes(f.seat))return false;
    const speed=Math.hypot(p.vx,p.vz),t=((f.x-p.x)*p.vx+(f.z-p.z)*p.vz)/(speed*speed);
    return t>1&&t<=2&&Math.hypot(p.x+t*p.vx-f.x,p.z+t*p.vz-f.z)<p.radius+f.radius&&
      !intercept(d.cover,p,p.vx/speed,p.vz/speed,t*speed,p.radius);
  });
  if(!blow&&!shot||roll(d,f)>=(PARRY[level]??PARRY.normal))return false;
  intents.push({type:'duel',seat:f.seat,action:'guard'});
  return true;
}
function bot(d,f,live,intents){
  const level=f.team==='enemy'?d.difficulty:'normal',hard=level==='hard',easy=level==='easy';
  if(f.stance&&reflex(d,f,level,intents))return;
  const every=easy?7:hard?2:4;
  if(f.stun||d.tick<START+every||(d.tick+f.seat%3)%every)return;
  const spec=fighterKit(f),ranged=spec.range>4;
  const allies=live.filter(t=>t.team===f.team&&t!==f);
  const plan=d.cover&&!easy;
  const score=t=>{
    let cost=distance(t,f)+(easy?0:t.hp/t.maxHp*(hard?4:2));
    if(plan){
      if(obstacle(d.cover,f,t,.3))cost+=4;
      if(!t.combo&&(t.root||t.slow||t.stun))cost-=hard?3:1;
      if(t.broken)cost-=2;
      if(hard){
        // Team focus is based on who is already in an ally's range.
        if(allies.some(a=>distance(a,t)<=fighterKit(a).range+1))cost-=3;
        if(t.hp<t.maxHp*.28)cost-=3;
        cost+=t.shield/110;
      }
    }
    return cost;
  };
  const foe=live.filter(t=>t.team!==f.team).sort((a,b)=>score(a)-score(b)||a.seat-b.seat)[0];
  if(!foe)return;
  const order=(action,aim)=>intents.push({type:'duel',seat:f.seat,action,x:aim.x,z:aim.z});
  const gap=distance(f,foe),angle=Math.atan2(foe.x-f.x,foe.z-f.z);
  const offset=(side,length)=>{
    const turn=angle+(f.team==='enemy'?-side:side);
    return point(d,f.x+Math.sin(turn)*length,f.z+Math.cos(turn)*length);
  };
  const risk=!easy&&!f.root&&(!f.cd.dash||d.cover)&&danger(d,f);
  if(risk&&d.cover&&dodge(d,f,risk,spec,hard,order))return;
  if(risk&&!d.cover){
    const options=[Math.PI/2,-Math.PI/2,ranged?Math.PI:0].map(a=>offset(a,spec.dash.range));
    const safety=p=>distance(p,risk)+distance(p,f)*(risk.vx===undefined?1:2);
    order('dash',options.sort((a,b)=>safety(b)-safety(a))[0]);
    return;
  }
  const retreat=plan&&!f.root&&gap<6&&f.hp<f.maxHp*.29&&foe.hp>f.hp&&
    (ranged||allies.length||f.cd.basic>5);
  const barrier=d.cover&&obstacle(d.cover,f,foe,.25);
  if(!retreat&&!f.cd.dash&&!f.root&&(!ranged&&!barrier&&gap>5&&gap<7||ranged&&gap<2.9&&!easy)){
    const to=offset(ranged?Math.PI:0,spec.dash.range);
    if(distance(f,to)>2&&(!d.cover||!obstacle(d.cover,f,to,f.radius))){order('dash',to);return;}
  }
  if(retreat){
    const options=[Math.PI,Math.PI+.85,Math.PI-.85].map(a=>offset(a,3.6));
    const safety=p=>distance(p,foe)+(obstacle(d.cover,p,foe)?2:0)+
      (allies.some(a=>distance(a,p)<4)?2:0);
    order('move',options.sort((a,b)=>safety(b)-safety(a))[0]);
  }else if(barrier)order('move',foe);
  else if(ranged&&gap<4.1&&!easy)order('move',offset(Math.PI,2.9));
  else if(gap>spec.range*.84)order('move',foe);
  else if(f.goal)order('stop',f);
  if(f.recovery||f.guard)return;
  // Space out casts so the opponent has a chance to react. Save healing
  // for wounded teammates and avoid replacing an active, stronger shield.
  const spells=f.ultimateLocked?['e','w','q']:['r','e','w','q'];
  if(plan){
    const opening=!foe.combo&&(foe.stun||foe.root||foe.slow);
    const priority=k=>{
      const a=spec[k];
      if(a.kind==='ward')return f.hp<f.maxHp*.55||allies.some(t=>t.hp<t.maxHp*.45)?5:0;
      if(k==='r'&&opening)return 5;
      if(k!=='r'&&!opening&&!foe.resolve&&(a.stun||a.root||a.break))return 3;
      return k==='r'?2:1;
    };
    spells.sort((a,b)=>priority(b)-priority(a));
  }
  for(const action of spells){
    if(f.cd[action])continue;
    const skill=spec[action];
    // A good duelist does not throw a shot into a raised guard.
    if(hard&&foe.guard&&skill.speed&&action!=='r')continue;
    if(skill.kind==='ward'){
      const help=friends(d,f,skill.radius).some(t=>
        (skill.heal||skill.overflow&&t.shield)&&t.hp/t.maxHp<(action==='r' ? .74 : .88)||
        skill.cleanse&&(t.burn||t.slow>5)||skill.purify&&(t.curse||t.root)||
        !skill.heal&&t.shield<skill.shield*.5&&gap<6);
      if(!help)continue;
      order(action,f);
    }else if(gap<=skill.range+(skill.kind==='ring'?skill.radius*.78:0)){
      const time=skill.delay||gap/skill.speed;
      const anticipate=foe.goal&&!foe.stun&&!foe.root&&!easy;
      const aim=anticipate?toward(d,foe,foe.goal,time*fighterKit(foe).speed*(hard ? .9 : .45)):foe;
      if(plan&&skill.speed&&(action==='r'||hard&&barrier?.stone.hp>skill.damage)&&
         obstacle(d.cover,f,aim,skill.radius))continue;
      order(action,aim);
    }else continue;
    return;
  }
}

const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const whole=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
const color=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
const timer=p=>whole(p.maxLife,12)&&p.life>0&&whole(p.life,p.maxLife);
const stanceOK=f=>f.cd&&whole(f.cd.guard,GUARD.cooldown)&&whole(f.guard,GUARD_TICKS)&&whole(f.evade,EVADE_TICKS)&&whole(f.riposte,RIPOSTE)&&
  (f.swing===null||[WINDUP,RIPOSTE_WINDUP].includes(f.swing?.from)&&whole(f.swing.left,f.swing.from)&&f.swing.left>0&&f.hp>0);
export function validateDuel(d,s){
  if(!d||d.kind!=='duel'||d.wave!==s.wave||d.start!==START||!whole(d.end,LIMIT)||d.end<START||
    d.duration!==d.end+VERDICT||!whole(d.tick,d.duration-1)||!whole(d.serial,100000)||
    (d.winner===null?d.end!==LIMIT||d.tick>=LIMIT:d.tick<d.end)||
    d.difficulty!==(s.difficulty||'normal')||!Array.isArray(d.fighters)||d.fighters.length!==s.muster.teamSize*2||
    !Array.isArray(d.effects)||d.effects.length>72||!Array.isArray(d.zones)||d.zones.length>18||
    !Array.isArray(d.shots)||d.shots.length>24||d.winner&&(d.shots.length||d.zones.length))return false;
  // The original Q/E duels stored no version. Only upgrade complete old
  // snapshots. Missing timers in a current snapshot indicate corruption.
  const elapsed=Math.max(0,(d.winner?d.end:d.tick)-START);
  if(d.version===undefined){
    const legacy=Object.values(HERO_OPTIONS).flatMap(choices=>choices.slice(0,3).map(c=>c.id));
    if(!d.fighters.every(f=>f?.cd&&legacy.includes(f.unitId)&&f.cd.w===undefined&&f.cd.r===undefined&&
      f.rally===undefined&&f.curse===undefined)||d.shots.some(p=>p?.action!=='q')||d.zones.some(p=>p?.action!=='e'))return false;
    const fighters=d.fighters.map(f=>({...f,rally:0,curse:0,cd:{...f.cd,w:0,r:Math.max(0,R_WARMUP-elapsed)}}));
    if(!validateDuel({...d,version:2,fighters},s))return false;
    d.version=2;d.fighters=fighters;return true;
  }
  const base=createDuel(s);
  if(d.version!==base.version)return false;
  const {X,Z}=arenaBounds(d.version);
  const position=(p,extra=0)=>p&&finite(p.x,-X-extra,X+extra)&&finite(p.z,-Z-extra,Z+extra);
  if(base.cover){
    if(!Array.isArray(d.cover)||d.cover.length!==base.cover.length||
       !base.cover.every((p,i)=>d.cover[i]?.x===p.x&&d.cover[i].z===p.z&&
         d.cover[i].radius===p.radius&&whole(d.cover[i].hp,PILLAR_HP)))return false;
  }else if(d.cover!==undefined)return false;
  for(const [i,f] of d.fighters.entries()){
    const initial=base.fighters[i],spec=fighterKit(initial);
    if(initial.build?!Array.isArray(f?.build)||f.build.length!==initial.build.length||
       !initial.build.every((n,j)=>n===f.build[j]):f?.build!==undefined)return false;
    if(d.cover?!whole(f?.resolve,25)||!whole(f?.combo,18):f?.resolve!==undefined||f?.combo!==undefined)return false;
    if(initial.stance?!stanceOK(f):['swing','guard','evade','riposte'].some(k=>f[k]!==undefined)||f.cd?.guard!==undefined)return false;
    if(initial.paced?!whole(f.recovery,recoveryOf(f)):f.recovery!==undefined)return false;
    if(!position(f)||['seat','team','unitId','heroStage','maxHp','radius','ultimateLocked','paced','stance'].some(k=>f[k]!==initial[k])||
      !finite(f.heading,-Math.PI,Math.PI)||!whole(f.hp,f.maxHp)||!whole(f.shield,390)||
      !whole(f.ward,35)||f.shield&&!f.ward||!whole(f.attack,4)||!whole(f.damage,100000)||
      !whole(f.kills,s.muster.teamSize)||!whole(f.root,d.cover?30:19)||!whole(f.stun,d.cover?24:13)||!whole(f.slow,d.cover?50:35)||
      !whole(f.curse,50)||!whole(f.rally,60)||
      !whole(f.haste,30)||!whole(f.broken,40)||f.goal!==null&&!position(f.goal)||!f.cd||
      !whole(f.cd.basic,spec.interval)||!ACTIONS.every(k=>whole(f.cd[k],spec[k].cooldown))||
      (f.ultimateLocked?f.cd.r!==0:f.cd.r<spec.r.warmup-elapsed||
        alive(f)&&elapsed<spec.r.warmup&&f.cd.r!==spec.r.warmup-elapsed))return false;
  }
  const against=(seat,side)=>member(d,seat)?.team===(side==='player'?'enemy':'player');
  for(const f of d.fighters)if(f.swing&&!against(f.swing.seat,f.team))return false;
  for(const f of d.fighters)if(f.burn!==null){
    const burn=f.burn;
    if(!burn||!against(burn.seat,f.team)||!whole(burn.life,20)||!burn.life||!alive(f))return false;
    const source=member(d,burn.seat),caster=fighterKit(source);
    if(!SPELLS.some(k=>(k!=='r'||!source.ultimateLocked)&&caster[k].burn/4===burn.damage))return false;
  }
  const ids=new Set();
  for(const p of [...d.shots,...d.zones,...d.effects]){
    const source=member(d,p?.seat);
    if(!p||!p.id||!whole(p.id,d.serial)||ids.has(p.id)||!source||team(p.seat)!==p.team||!color(p.color)||
       p.action==='r'&&(source.ultimateLocked||elapsed<R_WARMUP))return false;
    ids.add(p.id);
  }
  for(const p of d.shots){
    if(!SPELLS.includes(p.action)||!Array.isArray(p.hits)||p.hits.length>3||new Set(p.hits).size!==p.hits.length||
      !p.hits.every(i=>against(i,p.team)))return false;
    const spec=data(d,p);
    if(!spec.speed||!spec.pierce&&p.hits.length&&d.version<4||p.wait!==undefined&&(!spec.twin||!whole(p.wait,2))||
       p.radius!==spec.radius||p.color!==spec.color||!position(p,p.radius)||!finite(p.left,.00000001,spec.range)||
       !Number.isFinite(p.vx)||!Number.isFinite(p.vz)||Math.abs(Math.hypot(p.vx,p.vz)-spec.speed)>1e-6)return false;
  }
  for(const p of d.zones){
    if(!SPELLS.includes(p.action)||!timer(p)||!position(p))return false;
    const spec=data(d,p);
    if(spec.kind!=='ring'||spec.delay!==p.maxLife||p.radius!==spec.radius||p.color!==spec.color)return false;
  }
  for(const p of d.effects)if(!position(p)||!position({x:p.tx,z:p.tz})||!timer(p)||!finite(p.radius,0,6)||
    (!['ward','heal','hit','dash','ring','death','strike'].includes(p.kind)&&!(d.cover&&['chip','shatter','finish'].includes(p.kind))&&!(d.version>=4&&['guard','parry','miss'].includes(p.kind)))||
    p.value!==undefined&&(!d.cover||p.kind!=='hit'||!whole(p.value,10000))||
    ['blocked','combo','riposte'].some(k=>p[k]!==undefined&&(!d.cover||p.kind!=='hit'||p[k]!==true)))return false;
  return result(d)===d.winner;
}
