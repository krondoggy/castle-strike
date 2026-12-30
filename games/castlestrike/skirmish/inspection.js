import { heroBearer } from './hero-roster.js';
import { fighterRecord } from './ledger.js';
import { veteran,veteranStats } from './veterans.js';
import { getUnitStats } from '../src/unit-stats.js';
import { CARDS, cardsOf, pack, profile } from './armies.js';
import { combatTradition, marchShield, rageBonus, tradition } from './traditions.js';
import { teamSize, turnsUntil } from './lineup.js';
import { heroStats, nextHeroStage, FORMS, heroPath } from './heroes.js';
import { activeBuild, trainHero, laneUltimate } from './evolution.js';
import { REWARDS, rotationReward } from './duel-rewards.js';
import { BASICS } from './lane-spells.js';
import { hasUltimate, heroLevel, ranks, training, xpProgress } from './lane-training.js';
import { fittedProfile } from './siege-workshop.js';
import { shrineBoost } from './objectives.js';
import { TACTICS } from './battle-plans.js';
import { AURAS, formationAura, nearbyAuras } from './commander-auras.js';
import { synergyStatus } from './synergies.js';

export const marchWave=(s,i=0)=>s.wave+turnsUntil(s,i)+1;

// A live fighter keeps its own rank and training even if its commander has
// since moved, promoted or dismissed the recruit in the original slot.
export function inspectUnit(s,target){
  if(target==null)return null;
  if(typeof target==='string'){
    const u=s.units.find(unit=>unit.id===target);
    if(!u||u.hp<=0||u.action==='dead')return null;
    const stats=getUnitStats(s,u.unitId,{team:u.team,live:u});
    if(u.siegeKit==='crew')stats.attackType='piercing';
    if(u.blessed)stats.statuses.push('Shrine +10%');
    if(u.boon)stats.statuses.push(REWARDS[u.boon].name);
    const aura=s.muster.battlePlans&&AURAS[u.unitId],benefits=nearbyAuras(s,u);
    if(u.tactic)stats.statuses.unshift(TACTICS[u.tactic].name);
    if(aura)stats.statuses.push(aura.name+' · '+aura.radius+'m');
    stats.statuses.push(...benefits.map(a=>a.name),...synergyStatus(s,u));
    if(u.retainer)stats.statuses.push('Elite guard · '+Math.ceil(u.lifespan-u.age)+'s left');
    if(u.prize)stats.statuses.push('Wave '+u.prizeWave+' · '+Math.ceil(u.lifespan-u.age)+'s left');
    if(u.tradition==='rage')stats.damage*=1+rageBonus(u.attacks||0);
    if(u.tradition)stats.statuses.push(tradition(s.muster.leaders[u.commander].faction,u.tradition).name);
    if(u.heroStage){
      stats.statuses.push(FORMS[u.heroStage]);
      const limit=u.build?.[4]===1?2:3;
      if(hasUltimate(s.muster,u))stats.statuses.push(laneUltimate(u.unitId,u.build).name+' '+(u.ultimateUsed?'cast':Math.min(limit,u.attacks)+'/'+limit));
      else if(u.heroTalents)stats.statuses.push(heroPath(u.unitId,u.heroTalents).name);
    }
    const lesson=u.specialReady>s.time?u.lesson:null;
    const seconds=Math.max(0,Math.ceil((lesson?.at??u.specialReady)-s.time));
    return {id:u.unitId,commander:u.commander,team:u.team,rank:u.rank,wave:s.wave,live:true,
      build:u.build,boon:u.boon,
      ...(u.heroStage&&training(s.muster)?trainingInfo(heroBearer(s.muster.leaders[u.commander],u.unitId)||s.muster.leaders[u.commander]):{}),
      tactic:u.tactic,aura,benefits,
      ...(u.prize?{prize:u.prize}:{}),
      ...(u.siegeKit?{siegeKit:u.siegeKit}:{}),
      branch:u.branch,record:fighterRecord(s,u.id),key:u.id,tradition:u.tradition,
      ...(u.heroStage?{heroStage:u.heroStage,heroTalents:u.heroTalents,ultimateUsed:u.ultimateUsed}:{}),
      ...(u.heroStage&&s.muster.heroDraft?{autoSpells:Object.fromEntries(BASICS.map(k=>
        [k,Math.max(0,(u.laneSpells?.[k]||0)-s.muster.tick)/10]))}:{}),
      tier:u.summonedBy?null:s.muster.direct?Number(!!u.upgraded):u.specialLevel,nextLesson:lesson?.tier,stats,
      readiness:u.summonedBy?'Summoned':u.castAt?'Casting':seconds?seconds+'s':'Ready'};
  }
  // The map renders placeholder figures in friendly camps. Use
  // the same profile as deployment, never their placeholder health.
  const {commander,slot}=target;
  if(!Number.isInteger(commander)||commander<0||commander>=teamSize(s))return null;
  const leader=s.muster.leaders[commander],unit=leader.slots[slot];
  if(!unit)return null;
  const {id,rank}=unit,d=cardsOf(leader)[id],wave=marchWave(s,commander);
  const paired=pack(leader.slots,slot),shield=marchShield(leader,slot);
  const perk=combatTradition(leader,slot),statuses=paired?['Pack hunt']:shield===70?['Sunwall']:[];
  const aura=s.muster.battlePlans&&AURAS[id],near=s.muster.battlePlans&&formationAura(leader,slot);
  if(unit.tactic)statuses.unshift(TACTICS[unit.tactic].name);
  if(aura)statuses.push(aura.name+' · '+aura.radius+'m');
  if(near)statuses.push(near.name);
  if(perk)statuses.push(tradition(leader.faction,perk).name);
  const h=heroBearer(leader,id)||leader;
  const stage=d.hero&&s.muster.frontier?nextHeroStage(h):0;
  const level=stage&&training(s.muster)?heroLevel(h):undefined;
  const p=fittedProfile(heroStats(veteranStats(profile(id,rank,wave,paired,leader.forge,level,leader),veteran(id,unit.branch)),id,stage,h.heroTalents),unit.siegeKit,leader.skills[id]);
  const build=stage?activeBuild(h,wave):undefined;
  trainHero(p,build);
  if(shrineBoost(s.muster,'player',wave)){
    p.damage=Math.round(p.damage*1.1);
    statuses.push('Shrine +10%');
  }
  const boon=rotationReward(s.muster,'player',wave);
  if(boon==='banner')p.damage=Math.round(p.damage*1.08);
  if(boon==='banner'||boon==='arcane'&&stage)statuses.push(REWARDS[boon].name);
  if(stage){
    statuses.push(FORMS[stage]);
    if(stage>=2&&h.heroTalents)statuses.push(heroPath(id,h.heroTalents).name);
  }
  return {id,commander,team:'player',rank,wave,live:false,tier:leader.skills[id]||0,
    build,boon,
    ...(level?trainingInfo(h):{}),
    tactic:unit.tactic,aura,benefits:near?[near]:[],
    ...(unit.siegeKit?{siegeKit:unit.siegeKit}:{}),
    branch:unit.branch,record:unit.service,key:'plan-'+commander+'-'+slot,tradition:perk,
    ...(stage?{heroStage:stage,heroTalents:stage>=2?h.heroTalents:undefined}:{}),
    ...(stage&&s.muster.heroDraft?{autoSpells:{}}:{}),
    stats:{
      health:p.maxHp,maxHp:p.maxHp,damage:p.damage,armor:p.armor,range:p.range,
      attackInterval:p.attackSpeed,attackType:unit.siegeKit==='crew'?'piercing':d.attackType,armorType:d.armorType,
      level:level??(d.hero?1+Math.floor((wave-1)/5):1),shield,
      statuses,
    }};
}
function trainingInfo(l){
  return {spellRanks:ranks(l),xp:xpProgress(l)};
}
