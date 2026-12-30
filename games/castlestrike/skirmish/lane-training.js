import { DUEL_SKILLS } from './duel-skills.js';
import { CARDS,cardsOf,heroGrowth } from './armies.js';
import { SPECIALS } from './specials.js';
import { heroesOf, heroBearer } from './hero-roster.js';

export const training=m=>!!(m?.laneTraining&&m.evolution&&!m.practice);
export const XP_RADIUS=14, ULTIMATE_LEVEL=5;
export const XP_THRESHOLDS=[0,80,200,360,560,800,1080,1400,1760,2160,2600];
export const MAX_LEVEL=XP_THRESHOLDS.length;
const cap=XP_THRESHOLDS.at(-1);
// Direct Strike heroes stop at level 10. A stronger enemy teaches more: troops
// by their price, heroes by their level. Melee heroes learn 10% faster.
export const DIRECT_LEVELS=10;
const HERO_XP=[60,72,96,130,180,240,300,360,420,480];
const topLevel=l=>l.heroAt===undefined?MAX_LEVEL:DIRECT_LEVELS;
const capOf=l=>XP_THRESHOLDS[topLevel(l)-1];
export function fallenXp(m,u){
  const d=cardsOf(m)[u.unitId];
  if(!m.direct)return u.hero?60:d?.legendary?50:20;
  if(u.hero)return HERO_XP[Math.min(HERO_XP.length,u.level||1)-1];
  return d?.legendary?100:Math.round((d?.cost||150)/7.5);
}
export const heroLevel=l=>XP_THRESHOLDS.findLastIndex(x=>x<=(l.heroXp??0))+1;
export function xpProgress(l){
  const level=heroLevel(l),floor=XP_THRESHOLDS[level-1],max=level===topLevel(l);
  const earned=(l.heroXp??0)-floor,needed=max?0:XP_THRESHOLDS[level]-floor;
  return {level,earned,needed,progress:max?1:earned/needed};
}

// A kill belongs to every nearby enemy hero, regardless of last hit.
// In archived matches, surviving copies share one commander's XP pool.
// Heroes of the same commander split what they both witness.
export function awardExperience(s,fallen){
  const m=s.muster;
  if(!training(m)||fallen.summonedBy||fallen.kind)return 0;
  const xp=fallenXp(m,fallen);
  const near=new Map(),raised=new Set();
  let leveled=0;
  for(const u of s.units){
    if(!u.heroStage||u.hp<=0||u.team===fallen.team||u.summonedBy)continue;
    const h=heroBearer(m.leaders[u.commander],u.unitId);
    if(!h||h.heroXp>=capOf(h))continue;
    if((u.x-fallen.x)**2+(u.z-fallen.z)**2>XP_RADIUS**2)continue;
    if(!near.has(u.commander))near.set(u.commander,new Set());
    near.get(u.commander).add(h);
  }
  for(const [i,group] of near)for(const h of group){
    const level=heroLevel(h);
    const quick=m.direct&&CARDS[h.heroChoice].range<=4?1.1:1;
    h.heroXp=Math.min(capOf(h),h.heroXp+Math.round(xp*quick/group.size));
    if(heroLevel(h)>level){leveled|=1<<i;raised.add(h);}
  }
  // Keep every live copy in sync, preserving missing health and buffs.
  if(leveled)for(const u of s.units){
    if(!u.heroStage||u.hp<=0||u.summonedBy)continue;
    const h=heroBearer(m.leaders[u.commander],u.unitId);
    if(!raised.has(h))continue;
    const from=heroGrowth(u.level||1);
    u.level=heroLevel(h);
    const to=heroGrowth(u.level);
    const hp=Math.round(u.maxHp*(1+.12*to)/(1+.12*from));
    u.hp+=hp-u.maxHp;
    u.maxHp=hp;
    u.damage=Math.round(u.damage*(1+.1*to)/(1+.1*from));
  }
  return leveled;
}
export const SPELL_TIER=5,ULTIMATE_TIER=2;
export const BASICS=['q','w','e'];
export const ranks=l=>l.spellRanks??[0,0,0,0];
export const points=l=>heroLevel(l)-ranks(l).reduce((sum,r)=>sum+r,0)-Number(!!l.build?.[ULTIMATE_TIER]);
export const rankLimit=(level,index)=>index===3?1:Math.min(3,Math.ceil(level/2));

export function validTraining(s,l){
  const b=l.spellRanks;
  if(!training(s.muster)||!l.heroChoice)return b===undefined&&l.heroXp===undefined;
  if(!Number.isSafeInteger(l.heroXp)||l.heroXp<0||l.heroXp>capOf(l))return false;
  return (b===undefined||Array.isArray(b)&&b.length===4&&b.every((n,j)=>
    Number.isInteger(n)&&n>=0&&n<=rankLimit(heroLevel(l),j)))&&points(l)>=0;
}

// Reuse the learn order already accepted by ranked, friend and replay
// transports. The existing ultimate choice spends exactly one lane point.
export function study(s,l,choice){
  const index=choice-1,level=heroLevel(l);
  if(!Number.isInteger(choice)||choice<1||choice>4)return {ok:false,message:'Choose a lane spell.'};
  if(points(l)<1)return {ok:false,message:'No spell points left.'};
  if(ranks(l)[index]>=rankLimit(level,index))return {ok:false,message:'That rank is locked.'};
  const next=++(l.spellRanks??=[0,0,0,0])[index];
  const name=index===3?SPECIALS[l.heroChoice].name:DUEL_SKILLS[l.heroChoice][BASICS[index]].name;
  return {ok:true,message:name+' · Rank '+next};
}

// Default to diverse kits. Hard captains prioritize a helpful ward for
// fragile heroes and the signature that opens their Academy combo.
export function studyBot(s,i,difficulty){
  for(const h of heroesOf(s.muster.leaders[i]))studyHero(s,i,h,difficulty);
}
function studyHero(s,i,l,difficulty){
  const kit=DUEL_SKILLS[l.heroChoice];
  const offset=(s.muster.seed+7*i)%3;
  const order=[offset,(offset+1)%3,(offset+2)%3];
  if(difficulty==='hard'&&kit.maxHp<1150)order.sort((a,b)=>
    Number(kit[BASICS[b]].kind==='ward')-Number(kit[BASICS[a]].kind==='ward'));
  order.splice(difficulty==='easy'?3:1,0,3);
  for(let rank=1;rank<=3;rank++)for(const j of order){
    if(points(l)<=0)return;
    if(ranks(l)[j]===rank-1&&rank<=rankLimit(heroLevel(l),j))study(s,l,j+1);
  }
}

export const hasUltimate=(m,u)=>training(m)?!!u.build?.[ULTIMATE_TIER]:u.heroStage===3;
