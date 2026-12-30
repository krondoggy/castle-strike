// Direct Strike rules. Gold arrives on its own, gold mines and the crossing
// add to it, and every troop bought marches again and again. One tower and one
// castle guard each side. Matches without muster.direct keep the older rules
// with peasants, lumber, gates, flank objectives and bridge duels, so their
// saves and replays still work.
import { forgeLevel } from './forge.js';
import { heroesOf } from './hero-roster.js';
import { MERCS } from '../src/mercenaries.js';

export const START_GOLD=280;
export const MINE_COSTS=[150,200,250,300];
export const MAX_MINES=MINE_COSTS.length;
// Ticks are tenths of a second.
export const MINE_WAIT=900, KEEP_TICKS=450;
export const DIRECT_KEEP_COST=[0,250,400];
// Up to three different heroes. The second needs Keep II, the third Keep III.
export const HERO_COSTS=[500,450,400];
export const HERO_COST=HERO_COSTS[0], MAX_HEROES=HERO_COSTS.length;
export const heroCost=l=>HERO_COSTS[heroesOf(l).length]??null;
export function heroBlock(l){
  const n=heroesOf(l).length;
  if(n===MAX_HEROES)return 'You already lead '+MAX_HEROES+' heroes.';
  if(n+1>l.keep)return 'Your '+(n===1?'second':'third')+' hero needs Keep '+(n===1?'II':'III')+'.';
  return '';
}
// A new hero is summoned for 30 seconds, then joins its commander's next march.
export const SUMMON_TICKS=300;
export const summonWait=(h,tick)=>Math.max(0,(h.heroAt||0)-tick);
// Crystals pay for mercenaries. They start two minutes in, for everyone alike.
export const CRYSTAL_START=1200, CRYSTAL_GIFT=100, CRYSTAL_TICKS=6, TOWER_CRYSTALS=75, MAX_CRYSTALS=99999;
export const crystalWait=tick=>Math.max(0,CRYSTAL_START-tick);
export const crystalsAt=tick=>tick===CRYSTAL_START?CRYSTAL_GIFT:Number(tick>CRYSTAL_START&&(tick-CRYSTAL_START)%CRYSTAL_TICKS===0);
export const giveCrystals=(l,n)=>{l.crystals=Math.min(MAX_CRYSTALS,l.crystals+n);};
export const hired=(l,id)=>l.slots.filter(p=>p?.id===id).length;
export const crystalRefund=(p,full)=>Math.floor((MERCS[p.id]?.crystals||0)*(full?1:.75));
export function hireBlock(s,i,id){
  const m=s.muster,l=m.leaders[i],d=MERCS[id],wait=m.practice?0:crystalWait(m.tick);
  if(d.tier>l.keep)return 'Requires Keep '+['','I','II','III'][d.tier]+'.';
  if(wait)return 'Mercenaries arrive with the first crystals in '+Math.ceil(wait/10)+'s.';
  if(hired(l,id)>=d.limit)return 'Limit reached: '+d.limit+' per commander.';
  if(d.crystals>l.crystals)return 'Need '+(d.crystals-l.crystals)+' more crystals.';
  return '';
}
// Seconds a troop fights on after its march. Heroes stay until they fall.
export const TROOP_LIFE=130;
export const TOWER_BOUNTY=150;
// Gold per 10 seconds, the unit every income figure in the game uses.
// The simulation advances in tenths of a second. Mine and bridge payouts
// share a two-second clock independent of when each bonus starts.
const GOLD_TICKS=4, GOLD_PAYOUT=2, BONUS_TICKS=20;
export const BASE_INCOME=100/GOLD_TICKS*GOLD_PAYOUT, MINE_INCOME=100/BONUS_TICKS, CROSSING_INCOME=MINE_INCOME;

export const isDirect=l=>l?.goldMines!==undefined;
export function foundDirect(l){
  l.goldMines=0;
  l.crystals=0;
  l.lumber=0;
}
export const mineCost=l=>MINE_COSTS[l.goldMines]??null;
export const mineWait=(l,tick)=>Math.max(0,(l.mineAt||0)-tick);
export const upgradeWait=(l,tick)=>l.keepAt===undefined?0:Math.max(0,l.keepAt-tick);

// Economic traditions are only available in earlier matches.
export const TOWN_BONUS={
  guild:'Each gold mine brings 2 extra gold every 10s.',
  plunder:'Your first 5 troop kills each wave earn 6 gold each. Summoned victims do not count.',
  tithe:'Every 2 of your troops lost from now on add 1 gold every 10s, up to 7. Summons do not count.',
  roots:'Holding the bridge brings 10 extra gold every 10s.',
  runeworks:'Each Armory rank adds 1 gold every 10s, up to 8.',
  pilgrims:'Each hero or Rank III troop in formation adds 2 gold every 10s, up to 8.',
};
export function townBonus(l,holding,isHero){
  if(l.goldV2)return 0;
  switch(l.tradition){
    case 'guild':return 2*l.goldMines;
    case 'tithe':return Math.min(7,Math.floor(l.souls/2));
    case 'roots':return holding?10:0;
    case 'runeworks':return Math.min(8,forgeLevel(l.forge));
    case 'pilgrims':return Math.min(8,2*l.slots.filter(p=>p&&(p.rank===3||isHero(p.id))).length);
    default:return 0;
  }
}
export const directIncome=(l,holding,isHero)=>
  BASE_INCOME+MINE_INCOME*l.goldMines+(holding?CROSSING_INCOME:0)+townBonus(l,holding,isHero);
export function trickle(l,tick,holding,isHero){
  const bonus=tick%BONUS_TICKS===0?l.goldMines+Number(holding):0;
  if(l.goldV2)return (tick%GOLD_TICKS===0?GOLD_PAYOUT:0)+bonus;
  // Saved games and recordings keep their original purchasing power.
  return Number(tick%2===0)+bonus+(tick%100===0?townBonus(l,holding,isHero):0);
}

// Count payouts after the current tick up to and including the last usable
// tick. The forecast intentionally excludes contested income and new orders.
export function guaranteedGold(l,now,remaining){
  if(!l.goldV2)return Math.floor(remaining/2)+l.goldMines*Math.floor(remaining/BONUS_TICKS);
  const payouts=period=>Math.floor((now%period+remaining)/period);
  return GOLD_PAYOUT*payouts(GOLD_TICKS)+l.goldMines*payouts(BONUS_TICKS);
}

export function buildMine(l,tick,pay){
  const cost=mineCost(l),wait=mineWait(l,tick);
  const no=message=>({ok:false,message});
  if(!cost)return no('All '+MAX_MINES+' gold mines are built.');
  if(wait)return no('The next gold mine can be built in '+Math.ceil(wait/10)+'s.');
  if(cost>l.gold)return no('Need '+(cost-l.gold)+' more gold.');
  pay(cost);
  l.goldMines++;
  l.mineAt=tick+MINE_WAIT;
  return {ok:true,message:'Gold mine built · +'+MINE_INCOME+' gold every 10s'};
}

export function validDirect(m,l){
  if(!m.direct)return l.goldMines===undefined&&l.crystals===undefined&&l.mineAt===undefined&&l.keepAt===undefined;
  const at=(value,length)=>value===undefined||Number.isInteger(value)&&value>0&&value<=m.tick+length;
  return Number.isInteger(l.crystals)&&l.crystals>=0&&l.crystals<=MAX_CRYSTALS&&
    l.slots.every(p=>!MERCS[p?.id]||p.rank===1&&!p.branch&&!p.siegeKit&&hired(l,p.id)<=MERCS[p.id].limit)&&
    Number.isInteger(l.goldMines)&&l.goldMines>=0&&l.goldMines<=MAX_MINES&&
    (l.goldMines>0)===(l.mineAt!==undefined)&&at(l.mineAt,MINE_WAIT)&&
    at(l.keepAt,KEEP_TICKS)&&(l.keepAt===undefined||l.keep<3&&l.keepAt>m.tick)&&
    l.lumber===0&&!l.peasants.length&&!l.industry.gold&&!l.industry.lumber;
}
