import { fighterRecord } from './ledger.js';
import { veteran,veteranStats } from './veterans.js';
import { getUnitStats } from '../src/unit-stats.js';
import { CARDS, pack, profile } from './armies.js';
import { combatTradition, marchShield, rageBonus, tradition } from './traditions.js';
import { teamSize, turnsUntil } from './lineup.js';
import { heroStats, nextHeroStage, FORMS, HEROES, heroPath } from './heroes.js';

export const marchWave=(s,i=0)=>s.wave+turnsUntil(s,i)+1;

// A live fighter keeps its own rank and training even if its commander has
// since moved, promoted or dismissed the recruit in the original slot.
export function inspectUnit(s,target){
  if(target==null)return null;
  if(typeof target==='string'){
    const u=s.units.find(unit=>unit.id===target);
    if(!u||u.hp<=0||u.action==='dead')return null;
    const stats=getUnitStats(s,u.unitId,{team:u.team,live:u});
    if(u.tradition==='rage')stats.damage*=1+rageBonus(u.attacks||0);
    if(u.tradition)stats.statuses.push(tradition(CARDS[u.unitId].faction,u.tradition).name);
    if(u.heroStage){
      stats.statuses.push(FORMS[u.heroStage]);
      if(u.heroStage===3)stats.statuses.push(HEROES[u.unitId].name+' '+(u.ultimateUsed?'cast':Math.min(3,u.attacks)+'/3'));
      else if(u.heroTalents)stats.statuses.push(heroPath(u.unitId,u.heroTalents).name);
    }
    const lesson=u.specialReady>s.time?u.lesson:null;
    const seconds=Math.max(0,Math.ceil((lesson?.at??u.specialReady)-s.time));
    return {id:u.unitId,commander:u.commander,team:u.team,rank:u.rank,wave:s.wave,live:true,
      branch:u.branch,record:fighterRecord(s,u.id),key:u.id,tradition:u.tradition,
      ...(u.heroStage?{heroStage:u.heroStage,heroTalents:u.heroTalents,ultimateUsed:u.ultimateUsed}:{}),
      tier:u.summonedBy?null:u.specialLevel,nextLesson:lesson?.tier,stats,
      readiness:u.summonedBy?'Summoned':u.castAt?'Casting':seconds?seconds+'s':'Ready'};
  }
  // The map renders placeholder figures in friendly camps. Use
  // the same profile as deployment, never their placeholder health.
  const {commander,slot}=target;
  if(!Number.isInteger(commander)||commander<0||commander>=teamSize(s))return null;
  const leader=s.muster.leaders[commander],unit=leader.slots[slot];
  if(!unit)return null;
  const {id,rank}=unit,d=CARDS[id],wave=marchWave(s,commander);
  const paired=pack(leader.slots,slot),shield=marchShield(leader,slot);
  const perk=combatTradition(leader,slot),statuses=paired?['Pack hunt']:shield===70?['Sunwall']:[];
  if(perk)statuses.push(tradition(d.faction,perk).name);
  const stage=d.hero&&s.muster.frontier?nextHeroStage(leader):0;
  const p=heroStats(veteranStats(profile(id,rank,wave,paired,leader.forge),veteran(id,unit.branch)),id,stage,leader.heroTalents);
  if(stage){
    statuses.push(FORMS[stage]);
    if(stage>=2&&leader.heroTalents)statuses.push(heroPath(id,leader.heroTalents).name);
  }
  return {id,commander,team:'player',rank,wave,live:false,tier:leader.skills[id]||0,
    branch:unit.branch,record:unit.service,key:'plan-'+commander+'-'+slot,tradition:perk,
    ...(stage?{heroStage:stage,heroTalents:stage>=2?leader.heroTalents:undefined}:{}),
    stats:{
      health:p.maxHp,maxHp:p.maxHp,damage:p.damage,armor:p.armor,range:p.range,
      attackInterval:p.attackSpeed,attackType:d.attackType,armorType:d.armorType,
      level:d.hero?1+Math.floor((wave-1)/5):1,shield,
      statuses,
    }};
}
