import { EDGE_THINK, EDGE_INCOME, DIRECT_BONUS } from './ai-tiers.js';
import { validHeroLeader, validHeroUnit, planHero, deployHero, castUltimate } from './heroes.js';
import { battleCue } from './battle-cues.js';
import { formUp, validLayout } from './field-orders.js';
import { advanceFormation, validLibrary } from './formation-library.js';
import { ROSTERS, HERO_OPTIONS, enlisted } from './armies.js';
import { MERCS } from '../src/mercenaries.js';
import { createDuel, stepDuel, duelOrder, validateDuel } from './duel-combat.js';
import { heroesOf, heroBearer, ownHero } from './hero-roster.js';
import { draftHero, seatHero, validDraft } from './hero-draft.js';
import { autoCast, castAlternate, validLaneSpells } from './lane-spells.js';
import { learn, trainBot, validBuild, activeBuild, trainHero, refreshHero } from './evolution.js';
import { training, validTraining, hasUltimate, awardExperience, heroLevel } from './lane-training.js';
import { chooseReward, rewardTick, rotationReward, validRewards } from './duel-rewards.js';
import { WAVE, waveAt, waveOf, ticksToWave, gunsAt, bombard, validChallenge, validRequest, requestAlly } from './campaign.js';
import { fallen as feedEngines, raise, validLegends } from './legendary-siege.js';
import { tradition, TRADITIONS, validTradition, combatTradition, marchShield, SANCTUARY, FEAST } from './traditions.js';
import { commandAI, heroFor, planOrders, playerLeads } from './commanders.js';
import { validTactic, setTactic } from './battle-plans.js';
import { applyAuras } from './commander-auras.js';
import { synergyHits, synergyDeath, growThickets, validSynergies } from './synergies.js';
import { veteran, validPath, veteranStats, modifyHits } from './veterans.js';
import { foundKeep, migrateCrew, validKeep, lumberPrice, lumberRefund, manageCrew, gather, output, beforeMarch, opening, KEEP_WOOD, industryCost, spendableGold, PEASANT_COST } from './frontier.js';
import { HOUSE_COST, MAX_HOUSES, population, populationLimit, populationMessage } from './frontier.js';
import { START_GOLD, DIRECT_KEEP_COST, KEEP_TICKS, heroCost, heroBlock, TROOP_LIFE, TOWER_BOUNTY, foundDirect, TOWER_CRYSTALS, crystalRefund, summonWait, hireBlock, crystalsAt, giveCrystals, hired, isDirect, directIncome, trickle, buildMine, validDirect } from './direct.js';
import { createLedger, validateLedger, fighterRecord, armyInfo, valueOf } from './ledger.js';
import { FIELD_RULES } from '../src/field-rules.js';
import { planMarch } from './march.js';
import { advanceGates, WALL_SETBACK } from '../src/gates.js';
import { newForts, fitDefenses, improveCastle, validForts, fortify } from './fortifications.js';
import { stepBastions } from './bastions.js';
import { scheduleObjective, resolveObjective, routeFlanks, shrineBoost, mineIncome, validObjectives } from './objectives.js';
import { fittedProfile, refit, validEquipment, validKit, workSiege } from './siege-workshop.js';
import { LESSONS, LESSON_DELAY, MAX_SKILL, costOf, castSpecial } from './specials.js';
import { createGame, restoreGame } from '../src/engine.js';
import { COSTS, TECH, newForge, forgeLevel, forgeBlock, nextResearch } from './forge.js';
import { UNIT_MAP } from '../src/data.js';
import { FACTION, TROOPS, SHIELD_SECONDS, cardsOf, front, price, unlock, covered, pack, profile, HARVEST, VOW } from './armies.js';
export { FACTION, TROOPS, SHIELD_SECONDS, front, price, unlock, covered } from './armies.js';

export const KEY = 'castle-strike-teams-v1';
export { WAVE };
export const matchTick=m=>m.tick+(m.breakTicks||0);
export const PICK_TICKS=200;
// The duelists a player controls. The AI plays every other hero.
export const duelists=m=>m.away?m.humans.filter(i=>playerLeads(m,i)):m.humans;
export const isDuelWave=n=>n>=20&&n%10===0;
// Whether this battle stops for a bridge duel at a wave.
export const duelAt=(m,wave)=>!!m.heroDraft&&!m.practice&&!m.direct&&isDuelWave(wave);
const MAX_COMMANDS = 25000;
import { FIELD, TOWER_Z, KEEP_X, OUTER_X, INNER_X, WALLED_INNER_X, MINES, position, CAPACITY, TEAM_LIMIT, RANKS, FILES, isSlot, direction, deploymentOrder, oldSlot, LEGACY_CAPACITY, legacyCenterOf, pointOf, setPoint, fits, validPoint, canSwap } from './board.js';
export { KEEP_X, OUTER_X, INNER_X, MINES, position, CAMPS, previewPosition, FILE_SPACING, ROW_SPACING, direction } from './board.js';
export const KEEP_COST=[0,320,540];
export const keepCost=l=>(isDirect(l)?DIRECT_KEEP_COST:KEEP_COST)[l.keep];
export const keepName=tier=>'Keep '+['','I','II','III'][tier];
export const SIDES = ['player','enemy'];
export const COLORS = ['#59c6ff','#81edc6','#c997ff','#ff6460','#ffaf59','#ff81ad'];
export const NAMES = ['You','Rowan','Vale','Magnus','Rook','Ash'];
// Rules are the commander or the muster, whichever is at hand.
export const upgrade = (p,rules) => Math.ceil(price(p.id,rules)*(p.rank===1?.7:1));
export const spent = valueOf;
// Under Direct Strike rules a troop that has never marched sells for its full price.
export const fullRefund = (s,p) => s.muster?.direct?!p.service:beforeMarch(s);
export const refund = (s,p) => Math.floor(spent(p,s.muster)*(fullRefund(s,p)?1:.75));
export const factionOf = (s,i) => s.muster.leaders[i].faction;
export const side = i => i<3?'player':'enemy';
// Keep seat IDs stable for formations, colors, combat records and old saves.
// In smaller games only the first N seats on each bank are in the rotation.
export const teamSize = s => s.muster?.teamSize ?? 3;
export const activeSeats = s => [0,1,2,3,4,5].filter(i=>i%3<teamSize(s));
const validSeats=(size,humans)=>[1,2,3].includes(size)&&Array.isArray(humans)&&humans.includes(0)&&
  humans.length===new Set(humans).size&&humans.every(i=>Number.isInteger(i)&&i>=0&&i<6&&i%3<size);
function layout(old=false,towerZ=TOWER_Z,gates=false,direct=false,fieldV2=false){
  return SIDES.flatMap((team,k)=>{
    const building=(kind,suffix,x,z,hp)=>({
      id:team+'-'+kind+suffix,team,kind,x:k?x:-x,z,hp,maxHp:hp,cooldown:0,nextAttackAt:0,attackPose:null,
    });
    // Keep the original IDs so in-flight attacks and saved targets stay valid.
    const towers=(suffix,x)=>[-7,7].map(id=>building('tower',suffix+id,x,Math.sign(id)*towerZ,2200));
    // Twice Direct Strike's 4000 and 1200, like the troops.
    if(fieldV2)return [building('castle','',FIELD_RULES.keep,0,8000),building('tower','',FIELD_RULES.tower,0,2400)];
    if(direct)return [building('castle','',KEEP_X,0,8000),building('tower','',OUTER_X,0,2400)];
    return [
      building('castle','',old?66:KEEP_X,0,9200),
      ...towers('-',old?31:OUTER_X),
      ...towers('-inner-',old?54:gates?WALLED_INNER_X:INNER_X),
      ...(gates?[
        {...building('gate','-outer',OUTER_X-WALL_SETBACK,0,2800),open:0},
        {...building('gate','-inner',WALLED_INNER_X-WALL_SETBACK,0,3400),open:0},
      ]:[]),
    ];
  });
}
export const timeToWave = s => ticksToWave(s.muster)/10;
export const firstWave = m => waveAt(m,1)/10;
// A teammate's view renumbers the seats so the local player is always first.
// turn is that view's offset into the marching order. A real match has none.
export const marchPair = (s,wave=s.wave) => (wave-1+teamSize(s)+(s.muster?.turn||0))%teamSize(s);
export const nextPair = s => marchPair(s,s.wave+1);
export function turnsUntil(s,i=0){
  const size=teamSize(s);
  return i%3<size?(i%3-nextPair(s)+size)%size:Infinity;
}
export const timeToTurn = (s,i=0) => (s.status==='preparation'?0:timeToWave(s))+turnsUntil(s,i)*WAVE/10;
export const timeToPay = s => (100-s.muster.tick%100)/10;
function crossingTeams(s){
  const here={player:false,enemy:false};
  // Crossing midfield establishes a claim until the last such fighter dies.
  // A front rank still on its own half cannot take the bridge at the bank.
  for(const u of s.units){
    if(u.hp<=0)continue;
    if(s.muster.fieldV2){
      if(u.crossed||u.x*(u.team==='player'?1:-1)>=0)here[u.team]=true;
    }else if(Math.abs(u.x)<8&&Math.abs(u.z)<FIELD.bridgeZ)here[u.team]=true;
  }
  return here;
}
// Use live positions for both the simulation and the UI. A summoned troop
// can contest the bridge, but only regular troops contribute capture strength.
export function bridgeState(s) {
  const edge=s.muster?.gates?FIELD.bridgeX:8;
  if(s.muster?.direct){
    // A contested crossing leaves the previous owner in control.
    const here=crossingTeams(s),dir=Number(here.player)-Number(here.enemy);
    return {contested:here.player&&here.enemy,pressure:dir===Math.sign(s.control)?0:dir,owner:Math.sign(s.control)};
  }
  let side=0,pressure=0;
  for(const u of s.units){
    if(u.hp<=0||Math.abs(u.x)>=edge||Math.abs(u.z)>=FIELD.bridgeZ)continue;
    const team=u.team==='player'?1:-1;
    if(side&&team!==side)return {contested:true,pressure:0,owner:0};
    side=team;
    if(!u.summonedBy)pressure+=team*UNIT_MAP[u.unitId].supply;
  }
  // Empty ground keeps its owner. A retreating team can't collect the
  // bonus while the opposition is taking back the crossing.
  const held=Math.abs(s.control)>.7?Math.sign(s.control):0;
  return {contested:false,pressure,owner:!side||side===held?held:0};
}
const isHero=id=>!!UNIT_MAP[id].hero;
export function earnings(s,i,owner=bridgeState(s).owner) {
  if(i%3>=teamSize(s))return 0;
  const l=s.muster.leaders[i];
  if(isDirect(l))return directIncome(l,owner===direction(i),isHero);
  const base=s.muster.frontier?output(l,'gold'):40+l.mines.reduce((n,lv,j)=>n+lv*MINES[j].bonus,0);
  return base+(owner===direction(i)?4:0)+mineIncome(s.muster,side(i));
}
export const minePrice=(s,i,site)=>MINES[site].cost+s.muster.leaders[i].mines[site]*65;
const success = message => ({ok:true,message});
const no = message => ({ok:false,message});

export function factionsFor(faction,seed,allies=[],opponentFaction,rivals=[]){
  // A seeded draw without replacement for all auto slots. A manual ally
  // may duplicate another commander. Preserve captain order on rematches.
  const east=[opponentFaction||rivals[0],rivals[1],rivals[2]];
  const pool=FACTION.filter(f=>f!==faction&&!east.includes(f)&&!allies.slice(0,2).includes(f));
  let roll=seed>>>0;
  const pick=()=>{
    const index=roll%pool.length;
    // Use the next digit in the shrinking pool, so all 5! orders are possible.
    roll=Math.floor(roll/pool.length);
    return pool.splice(index,1)[0];
  };
  const friendly=[0,1].map(i=>FACTION.includes(allies[i])?allies[i]:pick());
  return [faction,...friendly,...east.map(f=>FACTION.includes(f)?f:pick())];
}
function setup(s,allies,frontier,size,humans,opponentFaction,edge,rivals,heroDraft=true,gates=true,strongholds=true,objectives=true,evolution=true,battlePlans=evolution,laneTraining=true,duelPacing=laneTraining,oneHero=laneTraining,noCamps=laneTraining,quickStart=laneTraining,swordplay=laneTraining,sharp=laneTraining,direct=false,fieldV2=true,goldV2=true) {
  if(direct&&frontier)gates=strongholds=objectives=false;
  else direct=false;
  if(!validSeats(size,humans))throw Error('Choose valid teams and human seats.');
  if(opponentFaction!==undefined&&!FACTION.includes(opponentFaction))throw Error('Choose an opposing faction.');
  if(!EDGE_THINK[edge])throw Error('Choose a valid AI tier.');
  const picks=[0,1].map(i=>i+1<size&&FACTION.includes(allies[i])?allies[i]:'');
  // Reserve every explicit pick before dealing the Auto seats. Online
  // captains and ranked AI keep their existing server-selected lineups.
  // In a friend lobby, every teammate brings their own faction.
  const custom=frontier&&!edge&&(humans.some(i=>i%3)||!opponentFaction&&humans.length===1);
  const foes=[0,1,2].map(i=>custom&&i<size&&FACTION.includes(rivals[i])&&!(i===0&&opponentFaction)?rivals[i]:'');
  const factions=factionsFor(s.faction,s.seed,picks,opponentFaction,foes);
  s.enemyFaction=factions[3];
  s.roster=[]; s.enemyRoster=[]; s.supply=0;
  const purse=direct?START_GOLD:300;
  s.gold=s.enemy.gold=purse;
  s.muster={version:9,teamSize:size,humans:[...humans],picks,seed:s.seed,tick:0,log:[],
    leaders:factions.map(faction=>({faction,gold:purse,keep:1,mines:[0,0],forge:newForge(),skills:{},slots:Array(CAPACITY).fill(null),sent:0,plan:0,aiAt:0}))};
  if(edge)s.muster.edge=edge;
  if(foes.some(Boolean))s.muster.rivals=foes;
  if(frontier){
    s.muster.frontier=true;
    if(laneTraining)s.muster.laneTraining=true;
    if(sharp)s.muster.sharp=true;
    if(duelPacing&&heroDraft&&evolution)s.muster.duelPacing=true;
    if(swordplay&&s.muster.duelPacing)s.muster.swordplay=true;
    if(gates)s.muster.gates=true;
    if(gates&&strongholds){
      s.muster.strongholds=true;
      s.muster.forts=newForts();
      if(objectives)s.muster.objectives=true;
      if(objectives&&noCamps)s.muster.noCamps=true;
    }
    if(heroDraft)s.muster.heroDraft=true;
    if(heroDraft&&oneHero)s.muster.oneHero=true;
    if(heroDraft&&evolution)s.muster.evolution=true;
    if(battlePlans)s.muster.battlePlans=true;
    // Before the first wave comes a live gathering and formation phase.
    s.muster.timedStart=true;
    if(quickStart&&!(direct&&fieldV2))s.muster.quickStart=true;
    s.status='playing';
    s.muster.leaders.forEach(foundKeep);
    if(direct){
      s.muster.direct=true;
      s.muster.leaders.forEach(foundDirect);
      // New battles opt in here. A missing flag in a save means the original
      // battlefield, including the matchup table used by each commander.
      if(fieldV2){
        s.muster.fieldV2=true;
        for(const l of s.muster.leaders)l.fieldV2=true;
        if(goldV2){
          s.muster.goldV2=true;
          for(const l of s.muster.leaders)l.goldV2=true;
        }
      }
    }
  }
  s.structures=fitDefenses(layout(false,TOWER_Z,s.muster.gates,s.muster.direct,s.muster.fieldV2),s.muster.forts);
}

function migrate(s,check){
  // The engine has verified the old map. Retain the current battle, funds,
  // deployed troops and damage. Start the rotation on the new clock.
  const m=s.muster;
  check(s.wave===(s.status==='preparation'?0:Math.floor(m.tick/240)+1));
  s.structures=layout(false,7).map(b=>{
    const old=s.structures.find(o=>o.id===b.id);
    if(old)Object.assign(b,{hp:b.maxHp*(old.hp/old.maxHp),cooldown:old.cooldown,nextAttackAt:old.nextAttackAt,attackPose:old.attackPose});
    return b;
  });
  for(const u of s.units){
    check(u.rankZ===([0,-6,6][u.commander%3]+(Math.floor(u.slot/5)-1)*2));
    u.rankZ=(Math.floor(u.slot/5)-1)*3;
    u.formed=false;
  }
  delete m.pulse;
  s.stats.waves=s.wave=s.status==='preparation'?0:Math.floor(m.tick/WAVE)+1;
  m.version=3;
}

// Keep the crossing and each siege in place relative to its landmarks.
function extendRoad(s){
  const stretch=x=>{
    const a=Math.abs(x);
    if(a<=10)return x;
    const beyond=a>=66?a+KEEP_X-66:a>=54?INNER_X+(a-54)*(KEEP_X-INNER_X)/12:
      a>=31?OUTER_X+(a-31)*(INNER_X-OUTER_X)/23:10+(a-10)*(OUTER_X-10)/21;
    return Math.sign(x)*beyond;
  };
  for(const u of s.units){
    u.x=stretch(u.x);
    if(u.escortUntil>s.time)u.escortUntil+=SHIELD_SECONDS-30;
  }
  for(const b of s.structures)b.x=stretch(b.x);
  for(const e of [...s.projectiles,...s.pendingAttacks,...s.effects]){
    e.x=stretch(e.x);e.tx=stretch(e.tx);
  }
}

// Old formations used 1.52 m between files. Reassign march destinations
// without teleporting fighters in combat. Only the towers change position.
const narrowZ=slot=>(Math.floor(slot/6)-3.5)*1.52;

function validate(s) {
  const m=s.muster;
  const check=v=>{if(!v)throw Error('Invalid team save.');};
  const oldRoad=m?.version===3||m?.version===4;
  const int=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
  if(m?.version===2)migrate(s,check);
  if(m?.version===3 && Array.isArray(m.leaders)){
    for(const [i,l] of m.leaders.entries())l.faction=i<3?s.faction:s.enemyFaction;
    m.picks=['',''];
    m.version=4;
  }
  if(m?.version===4 && Array.isArray(m.leaders)){
    if(oldRoad)extendRoad(s);
    for(const l of m.leaders)l.forge=newForge();
    m.version=5;
  }
  if(m?.version===5 && Array.isArray(m.leaders)){
    for(const l of m.leaders)l.skills={};
    for(const u of s.units)Object.assign(u,{specialLevel:0,specialReady:0,castAt:0});
    m.version=6;
  }
  if(m?.version===6){
    // The old 5x3 camps had two team mine sites owned by the captains.
    // Preserve paid training and place each commander at the tier it needs.
    for(const team of SIDES)check(Array.isArray(m.mines?.[team])&&m.mines[team].length===2&&m.mines[team].every(v=>int(v,2)));
    for(const [i,l] of m.leaders.entries()){
      check(Array.isArray(l.slots)&&l.slots.length===15);
      const expanded=Array(LEGACY_CAPACITY).fill(null);
      l.slots.forEach((p,j)=>expanded[oldSlot(j)]=p);
      l.slots=expanded;
      l.mines=i%3===0?[...m.mines[side(i)]]:[0,0];
      const owned=l.slots.filter(Boolean).map(p=>unlock(UNIT_MAP[p.id]));
      l.keep=Math.max(1,...owned,forgeLevel(l.forge)?2:1,Object.keys(l.skills).length?3:1);
    }
    for(const u of s.units){
      check(u.rankZ===(Math.floor(u.slot/5)-1)*3);
      u.slot=oldSlot(u.slot);u.rankZ=narrowZ(u.slot);
    }
    for(const entry of m.log){
      if('slot' in entry)entry.slot=oldSlot(entry.slot);
      if('to' in entry)entry.to=oldSlot(entry.to);
    }
    delete m.mines;m.version=7;
  }
  if(m?.version===7){
    for(const b of s.structures)if(b.kind==='tower')b.z=Math.sign(b.z)*TOWER_Z;
    for(const u of s.units){
      check(u.rankZ===narrowZ(u.slot));
      u.rankZ=legacyCenterOf(u.slot).z;
    }
    m.version=8;
  }
  if(m?.version===8){
    // Keep slot identities for orders and records, but pin old default
    // positions so widening the guide never moves a saved army.
    for(const l of m.leaders){
      check(Array.isArray(l.slots)&&l.slots.length===LEGACY_CAPACITY);
      for(const [j,p] of l.slots.entries())if(p&&p.point===undefined)p.point=legacyCenterOf(j);
      l.slots.push(...Array(CAPACITY-LEGACY_CAPACITY).fill(null));
    }
    for(const u of s.units){
      check(int(u.slot,LEGACY_CAPACITY-1));
      if(u.point===undefined)u.point=legacyCenterOf(u.slot);
    }
    m.version=9;
  }
  check(m?.version===9 && int(m.seed,0xffffffff) && int(m.tick,1000000) && m.tick/10===s.time);
  check(m.gates===undefined||m.gates===true&&m.frontier===true);
  for(const b of s.structures)if(b.kind==='gate')check(Number.isFinite(b.open)&&b.open>=0&&b.open<=1&&
    b.cooldown===0&&b.nextAttackAt===0&&b.attackPose===null);
  if(m.teamSize===undefined)m.teamSize=3;
  if(m.humans===undefined)m.humans=[0];
  check(validSeats(m.teamSize,m.humans));
  check(m.away===undefined||Array.isArray(m.away)&&m.away.length>0&&new Set(m.away).size===m.away.length&&
    m.humans.length>1&&m.away.every(i=>m.humans.includes(i)));
  check(validChallenge(s));
  check(m.edge===undefined||Number.isInteger(m.edge)&&m.edge>0&&m.edge<EDGE_THINK.length);
  check(m.frontier===undefined||m.frontier===true);
  check(m.direct===undefined||m.direct===true&&m.frontier&&!m.gates&&!m.objectives&&!m.duels&&!m.interlude);
  check(m.fieldV2===undefined||m.fieldV2===true&&m.direct);
  check(m.goldV2===undefined||m.goldV2===true&&m.fieldV2);
  check(m.timedStart===undefined||m.frontier&&m.timedStart===true);
  check(m.quickStart===undefined||m.quickStart===true&&m.timedStart);
  // Old saves waiting for a manual start enter the new opening. Matches
  // already in progress keep the original wave 1 at t=0 and its rotation.
  if(m.frontier&&s.status==='preparation'){
    check(m.tick===0&&m.timedStart===undefined);
    m.timedStart=true;s.status='playing';s.paused=false;
  }
  check(FACTION.includes(s.faction)&&FACTION.includes(s.enemyFaction)&&!s.roster.length&&!s.enemyRoster.length);
  check(s.wave===(s.status==='preparation'?0:waveOf(m)+(m.timedStart?0:1)));
  if(opening(s))check(s.status==='playing'&&!s.paused&&!s.units.length);
  check(Array.isArray(m.leaders)&&m.leaders.length===6&&Array.isArray(m.log));
  check(m.leaders.every(l=>l?.fieldV2===m.fieldV2&&l?.goldV2===m.goldV2));
  check(validForts(s));
  check(validObjectives(s));
  for(const a of [...s.pendingAttacks,...s.projectiles])if(a.siegeKit!==undefined)check(m.strongholds&&validKit(a.unitId,a.siegeKit));
  check(validLibrary(m));
  check(m.heroDraft===undefined||m.frontier&&m.heroDraft===true);
  check(m.oneHero===undefined||m.oneHero===true&&m.heroDraft);
  if(m.oneHero){
    const heroes=s.units.filter(u=>u.hero&&!u.summonedBy&&u.hp>0).map(u=>u.commander+(m.direct?u.unitId:''));
    check(new Set(heroes).size===heroes.length);
  }
  check(m.evolution===undefined||m.evolution===true&&m.heroDraft);
  check(m.battlePlans===undefined||m.battlePlans===true&&m.frontier);
  check(m.laneTraining===undefined||m.laneTraining===true&&m.frontier);
  check(m.sharp===undefined||m.sharp===true&&m.frontier);
  check(m.swordplay===undefined||m.swordplay===true&&m.duelPacing);
  check(m.duelPacing===undefined||m.duelPacing===true&&m.evolution);
  const orderOK=p=>p?.tactic===undefined||m.battlePlans&&validTactic(p.tactic);
  check(s.units.every(u=>orderOK(u)&&(!u.summonedBy||!u.tactic)));
  check(validSynergies(s));
  for(const l of m.leaders){
    check(l.slots.every(orderOK)&&orderOK(l.heroReserve)&&(!l.lastMarch||l.lastMarch.troops.every(orderOK)));
    for(const h of [l,...(Array.isArray(l.heroes)?l.heroes:[])]){
      check(h.build===undefined||m.evolution&&h.heroChoice&&validBuild(h.build,s.wave,h));
      check(validTraining(s,h));
      if(m.evolution&&!m.practice)check(h.heroTalents===undefined);
    }
  }
  for(const u of s.units)if(u.build!==undefined){
    const h=heroBearer(m.leaders[u.commander],u.unitId),b=h?.build;
    check(m.evolution&&u.heroStage&&b&&validBuild(u.build,s.wave,h)&&u.build.every((n,j)=>!n||n===b[j]));
  }
  if(m.breakTicks!==undefined)check(m.heroDraft&&int(m.breakTicks,1000000)&&s.wave>=5);
  if(m.interlude!==undefined){
    const d=m.interlude;
    check(d&&m.heroDraft&&!m.practice&&m.tick===waveAt(m,s.wave)&&d.wave===s.wave);
    if(d.kind==='pick')check(s.wave===5&&int(d.tick,PICK_TICKS-1)&&d.duration===PICK_TICKS);
    else check(d.kind==='duel'&&isDuelWave(s.wave)&&validateDuel(d,s));
  }
  if(m.duels!==undefined)check(m.heroDraft&&Array.isArray(m.duels)&&m.duels.length<=Math.floor(s.wave/10)&&
    m.duels.every((d,index)=>d&&d.wave===20+index*10&&d.wave<=s.wave&&['player','enemy','draw'].includes(d.winner)));
  check(m.logTruncated===undefined||m.logTruncated===true);
  check(validRewards(s));
  // Previous builds could write more history than they could read back.
  // Recover the current army from its snapshot and keep recent orders.
  if(m.log.length>MAX_COMMANDS){
    m.log=m.log.slice(-MAX_COMMANDS/2);
    m.logTruncated=true;
  }
  check(Array.isArray(m.picks)&&m.picks.length===2&&m.picks.every(f=>f===''||FACTION.includes(f)));
  if(m.rivals!==undefined)check(Array.isArray(m.rivals)&&m.rivals.length===3&&
    m.rivals.every((f,i)=>f===''||i<m.teamSize&&FACTION.includes(f)&&m.leaders[3+i].faction===f));
  for(const [i,l] of m.leaders.entries()){
    check(FACTION.includes(l.faction) && (i%3!==0||l.faction===(i===0?s.faction:s.enemyFaction)));
    check(int(l.keep,3)&&l.keep>=1&&Array.isArray(l.mines)&&l.mines.length===2&&l.mines.every(v=>int(v,2)));
    check(Array.isArray(l.slots)&&l.slots.length===CAPACITY);
    if(i%3>=m.teamSize)check(!l.slots.some(Boolean)&&!l.peasants?.length&&l.sent===0&&l.aiAt===0);
    if(m.frontier)migrateCrew(l,m.tick);
    check(validTradition(l,m.frontier&&i%3<m.teamSize));
    check(validHeroLeader(l,m.frontier&&i%3<m.teamSize));
    check(validDraft(s,l,i));
    for(const h of l.heroes||[])check(validHeroLeader({...h,keep:l.keep,sent:l.sent},true));
    check(m.frontier?validKeep(l,m.tick):l.peasants===undefined&&l.lumber===undefined&&l.industry===undefined&&l.houses===undefined);
    if(m.direct)l.crystals??=0;
    check(validDirect(m,l));
    check(l.skills && typeof l.skills==='object' && !Array.isArray(l.skills));
    for(const [id,tier] of Object.entries(l.skills))check(ROSTERS[l.faction].some(t=>t.id===id&&!t.legendary&&
      (m.direct?!t.hero&&cardsOf(m)[id].upgrade.tier<=l.keep:!t.hero||!m.heroDraft||!!heroBearer(l,id)))&&int(tier,m.direct?1:MAX_SKILL));
    check(l.forge && !Array.isArray(l.forge) && TECH.every(t=>int(l.forge[t.id],COSTS.length)));
    const marchLimit=CAPACITY+Number(!!l.heroChoice);
    check(int(l.gold,99999)&&int(l.sent,s.wave*marchLimit)&&int(l.plan,10000)&&int(l.aiAt,m.tick+100));
    check(m.direct?TECH.every(t=>l.forge[t.id]<=2*l.keep):
      (l.keep>=2||!forgeLevel(l.forge))&&(l.keep>=3||!Object.keys(l.skills).length));
    if(l.lastMarch!==undefined){
      const report=l.lastMarch;
      check(report?.tradition===undefined||report.tradition===l.tradition);
      check(report&&int(report.wave,s.wave)&&report.wave>0&&(report.wave-1)%m.teamSize===i%3);
      check(Array.isArray(report.troops)&&report.troops.length<=marchLimit&&report.troops.length<=l.sent);
      for(const p of report.troops)check(p&&int(p.rank,3)&&p.rank>0&&enlisted(l.faction,p.id,m.direct)&&
        (p.tier===undefined||int(p.tier,l.skills[p.id]||0)));
    }
    check(l.slots.filter(p=>p&&UNIT_MAP[p.id]?.hero).length<=Math.max(1,heroesOf(l).length));
    for(const p of l.slots)if(p!==null)check(p&&typeof p.id==='string'&&enlisted(l.faction,p.id,m.direct)&&int(p.rank,3)&&p.rank>0&&
      (!!heroBearer(l,p.id)||unlock(cardsOf(m)[p.id])<=l.keep)&&validPath(p));
    check(validLegends(s,i));
    for(const p of [...l.slots,...(l.lastMarch?.troops||[])])if(p?.siegeKit!==undefined)check(m.strongholds&&validKit(p.id,p.siegeKit));
    check(validRequest(m,i));
    if(l.slots.some(p=>p?.point!==undefined)){
      for(const [j,p] of l.slots.entries())if(p){
        check((p.point===undefined||validPoint(p.point,p.id))&&fits(l.slots,pointOf(j,p),j));
      }
    }
    if(l.previousLayout!==undefined)check(m.frontier&&i%3<m.teamSize&&validLayout(l));
  }
  check(s.gold===m.leaders[0].gold&&s.enemy.gold===m.leaders[3].gold);
  validateLedger(s,check);
  for(const u of s.units)check(validPath(u)&&int(u.commander,5)&&u.commander%3<m.teamSize&&int(u.specialLevel,MAX_SKILL)&&
    validHeroUnit(u,heroBearer(m.leaders[u.commander],u.unitId)||m.leaders[u.commander],m)&&validLaneSpells(m,u)&&
    (!m.heroDraft||!u.hero||!!heroBearer(m.leaders[u.commander],u.unitId))&&
    u.specialLevel<=(m.direct?0:m.leaders[u.commander].skills[u.unitId]||0)&&
    (u.upgraded===undefined||u.upgraded===true&&m.direct&&!!m.leaders[u.commander].skills[u.unitId])&&(!u.summonedBy||!u.specialLevel)&&
    (u.tradition===undefined||!u.summonedBy&&u.tradition===m.leaders[u.commander].tradition&&
      u.tradition===TRADITIONS[m.leaders[u.commander].faction][0].id)&&
    Number.isFinite(u.specialReady)&&u.specialReady>=0&&u.specialReady<=s.time+12&&
    (u.lesson==null||!u.castAt&&int(u.lesson.tier,u.specialLevel)&&u.lesson.tier>0&&
      Number.isFinite(u.lesson.at)&&u.lesson.at>=0&&u.lesson.at<=s.time+LESSON_DELAY+.001&&u.lesson.at<u.specialReady)&&
    Number.isFinite(u.castAt)&&u.castAt>=0&&u.castAt<=s.time+.41&&side(u.commander)===u.team&&isSlot(u.slot)&&validEquipment(s,u)&&int(u.rank,3)&&u.rank>0&&
    (u.crossed===undefined||m.fieldV2&&u.crossed===true)&&
    (u.point===undefined||validPoint(u.point,u.unitId))&&u.rankZ===position(u.commander,u.slot,u).z&&typeof u.formed==='boolean'&&(!u.escortUntil||Number.isFinite(u.escortUntil)&&u.escortUntil<=s.time+SHIELD_SECONDS));
}

function attach({state:s,spawn,teamLimit}) {
  const m=s.muster, leaders=m.leaders;
  const active=activeSeats(s),unled=()=>active.filter(i=>!playerLeads(m,i));
  let bots=unled();
  const opposingHuman=m.humans.some(i=>i>=3);
  const botDifficulty=i=>i<3&&!opposingHuman?'normal':s.difficulty;
  const ledger=createLedger(s);
  // Only two engines react to casualties. Rebuild this tiny index on
  // resume and keep it current as engines march and die.
  const eatsFallen=u=>u.unitId==='archon'||u.unitId==='gorger'||u.unitId==='titan';
  const watchers=new Set(s.units.filter(eatsFallen));
  const updateFunds=()=>{s.gold=leaders[0].gold;s.enemy.gold=leaders[3].gold;};
  function act(i,cmd){
    if(!['playing','preparation'].includes(s.status))return no('This match is over.');
    const leader=leaders[i],slots=leader.slots, {type,slot}=cmd;
    if(m.interlude?.kind==='duel'){
      if(type!=='duel')return no('Finish the hero duel first.');
      return duelOrder(m.interlude,i,cmd);
    }
    if(type==='duel')return no('Wait for a bridge duel.');
    if(m.interlude&&type!=='hero')return no('Wait for hero selection to finish.');
    const pay=cost=>{
      leader.gold=Math.min(99999,leader.gold-cost);
      ledger.rows[i].spent=Math.max(0,ledger.rows[i].spent+cost);
      updateFunds();
    };
    const budget=spendableGold(leader);
    const shortfall=cost=>no(cost<=leader.gold?'Keep '+PEASANT_COST+' gold for your first peasant.':
      'Need '+(cost-budget)+' more gold.');
    if(type==='hero'&&m.heroDraft){
      const cost=m.direct&&!m.practice?heroCost(leader):0;
      if(m.direct&&leader.heroChoice){
        const block=heroBlock(leader);
        if(block)return no(block);
      }
      if(cost>budget)return shortfall(cost);
      const result=draftHero(s,i,cmd);
      if(result.ok&&cost){pay(cost);ledger.invest(i,cmd.id,cost);}
      if(result.ok&&m.interlude&&active.every(j=>leaders[j].heroChoice))delete m.interlude;
      return result;
    }
    if(type==='learn')return learn(s,i,cmd);
    if(type==='reward')return chooseReward(s,i,cmd.id,creditGold,updateFunds);
    if(type==='talent'&&m.frontier&&(!m.evolution||m.practice))return planHero(leader,cmd);
    if(type==='fortify'&&m.strongholds)return fortify(s,i,cmd.id,pay,budget);
    if(type==='formation'&&m.frontier)return formUp(leader,cmd.id);
    if(type==='request'&&m.frontier)return requestAlly(s,i,cmd);
    if(type==='tradition'&&m.frontier){
      if(m.goldV2)return no('Your battle tradition activates automatically at Keep II.');
      if(leader.keep<2)return no('Upgrade to Keep II first.');
      if(leader.tradition)return no('Your kingdom has already chosen a tradition.');
      const choice=tradition(leader.faction,cmd.id);
      if(!choice)return no('Choose a tradition from your own faction.');
      leader.tradition=choice.id;
      if(choice.id==='plunder')leader.plunder=0;
      if(choice.id==='tithe')leader.souls=0;
      return success(choice.name+' adopted');
    }
    if(m.direct){
      if(type==='mine')return buildMine(leader,m.tick,pay);
      if(['house','industry','hire','assign','refundPeasant','dismissPeasant'].includes(type))return no('Gold arrives on its own. Build gold mines for more.');
    }
    if(type==='house'&&m.frontier){
      if(leader.houses>=MAX_HOUSES)return no('All houses built.');
      if(HOUSE_COST.gold>budget)return shortfall(HOUSE_COST.gold);
      if(HOUSE_COST.lumber>leader.lumber)return no('Need '+(HOUSE_COST.lumber-leader.lumber)+' more lumber.');
      leader.lumber-=HOUSE_COST.lumber;
      pay(HOUSE_COST.gold);
      leader.houses++;
      return success('House built. Population limit '+populationLimit(leader)+'.');
    }
    if(type==='industry'&&m.frontier){
      const {job}=cmd,cost=industryCost(leader,job);
      if(!cost)return no('Choose a mine or sawmill with upgrades available.');
      const rank=leader.industry[job]+1;
      if(rank>leader.keep)return no('Requires '+keepName(rank)+'.');
      if(cost.gold>budget)return shortfall(cost.gold);
      if(cost.lumber>leader.lumber)return no('Need '+(cost.lumber-leader.lumber)+' more lumber.');
      leader.lumber-=cost.lumber;
      pay(cost.gold);leader.industry[job]=rank;
      return success((job==='gold'?'Mine':'Sawmill')+' upgraded to rank '+rank);
    }
    if(type==='keep'){
      const cost=keepCost(leader);
      if(!cost)return no('Keep already at maximum tier.');
      if(leader.keepAt!==undefined)return no(keepName(leader.keep+1)+' is already being built.');
      if(cost>budget)return shortfall(cost);
      if(m.direct){
        pay(cost);leader.keepAt=m.tick+KEEP_TICKS;
        return success(keepName(leader.keep+1)+' ready in '+KEEP_TICKS/10+'s');
      }
      if(m.frontier){
        const wood=KEEP_WOOD[leader.keep];
        if(wood>leader.lumber)return no('Need '+(wood-leader.lumber)+' more lumber.');
        leader.lumber-=wood;
      }
      pay(cost);leader.keep++;
      improveCastle(s,side(i),leader.keep);
      return success(keepName(leader.keep)+' complete · '+(leader.keep===2?'Armory':'Academy')+' opened');
    }
    if(type==='skill'&&m.direct){
      const {id}=cmd,card=typeof id==='string'?cardsOf(m)[id]:null,lesson=card?.upgrade;
      if(!lesson||card.faction!==leader.faction)return no('This troop has no upgrade.');
      if(leader.skills[id])return no(lesson.name+' is already learned.');
      if(leader.keep<lesson.tier)return no(lesson.name+' requires '+keepName(lesson.tier)+'.');
      if(!slots.some(p=>p?.id===id))return no('Recruit this troop first.');
      if(lesson.cost>budget)return shortfall(lesson.cost);
      pay(lesson.cost);ledger.invest(i,id,lesson.cost);leader.skills[id]=1;
      return success(lesson.name+' ready for your next march');
    }
    if(type==='skill'){
      if(leader.keep<3)return no('Upgrade to Keep III to open the Academy.');
      const id=cmd.id;
      if(typeof id!=='string'||(!slots.some(p=>p&&p.id===id)&&leader.heroReserve?.id!==id))return no('Recruit this troop first.');
      const tier=leader.skills[id]||0,cost=costOf(id,tier);
      if(!cost)return no('Already at maximum level.');
      if(cost>budget)return shortfall(cost);
      pay(cost);ledger.invest(i,id,cost);leader.skills[id]=tier+1;
      return success(LESSONS[id][tier].name+' learned for your next march');
    }
    if(type==='forge'){
      if(leader.keep<2&&!m.direct)return no('Upgrade to Keep II to open the Armory.');
      const tech=TECH.find(t=>t.id===cmd.tech);
      if(!tech)return no('Choose an upgrade.');
      const tier=leader.forge[tech.id],cost=COSTS[tier];
      if(cost===undefined)return no('Already at maximum level.');
      if(forgeBlock(leader,tech.id))return no('Requires '+keepName(leader.keep+1)+'.');
      if(cost>budget)return shortfall(cost);
      pay(cost);
      leader.forge[tech.id]++;
      return success(tech.name+' '+(tier+1)+' ready for your next wave');
    }
    if(m.frontier&&['hire','assign','refundPeasant','dismissPeasant'].includes(type)){
      return manageCrew(leader,cmd,opening(s),pay,p=>refund(s,p));
    }
    if(type==='mine'){
      if(m.frontier)return no('Assign a peasant to gather gold.');
      if(![0,1].includes(cmd.site))return no('Choose a mine site.');
      const level=leader.mines[cmd.site],cost=minePrice(s,i,cmd.site);
      if(s.status==='preparation'&&level){
        leader.mines[cmd.site]=0; pay(-MINES[cmd.site].cost);
        return success(MINES[cmd.site].name+' refunded');
      }
      if(level>=2)return no('Mine at maximum level.');
      if(cost>budget)return shortfall(cost);
      pay(cost);leader.mines[cmd.site]++;
      return success(MINES[cmd.site].name+(level?' upgraded':' built'));
    }
    if(!isSlot(slot))return no('Select a spot in your formation.');
    const unit=slots[slot];
    if(type==='recruit'){
      const known=typeof cmd.id==='string'&&(m.frontier?enlisted(factionOf(s,i),cmd.id,m.direct):TROOPS[factionOf(s,i)].some(u=>u.id===cmd.id)),def=known&&cardsOf(m)[cmd.id];
      if(!def||unit)return no('Choose an open spot.');
      if(cmd.siegeKit!==undefined&&(!m.strongholds||!validKit(def.id,cmd.siegeKit)))return no('Choose siege equipment.');
      if(def.hero&&(m.heroDraft||def.baseHero))return no(m.direct?'Choose your hero from its card.':'Choose your free hero after wave 5.');
      if(unlock(def)>leader.keep)return no('Requires '+keepName(unlock(def))+'.');
      if(def.hero&&slots.some(p=>p&&UNIT_MAP[p.id].hero))return no('One hero per commander.');
      if(def.legendary&&slots.some(p=>p?.id===def.id))return no('One legendary engine per commander.');
      if(m.frontier&&population(leader)>=populationLimit(leader))return no(populationMessage(leader));
      const cost=price(def.id,m);
      if(def.camp){
        const block=hireBlock(s,i,def.id);
        if(block)return no(block);
      }
      if(cost>budget)return shortfall(cost);
      const wood=lumberPrice(def.id,m);
      if(wood>leader.lumber)return no('Need '+(wood-leader.lumber)+' more lumber.');
      if(!fits(slots,cmd.point===undefined?pointOf(slot):cmd.point,-1,def.id))return no('Troop footprints must not overlap.');
      if(wood)leader.lumber-=wood;
      if(def.camp)leader.crystals-=def.crystals;
      pay(cost);ledger.invest(i,def.id,cost);slots[slot]={id:def.id,rank:1};
      if(cmd.siegeKit)slots[slot].siegeKit=cmd.siegeKit;
      setPoint(slots[slot],cmd.point);
      return success(def.name+' recruited');
    }
    if(!unit)return no('Choose a troop first.');
    if(type==='tactic'&&m.battlePlans)return setTactic(leader,cmd);
    if(type==='refit'&&m.strongholds)return refit(unit,cmd.id);
    if(type==='move'&&isSlot(cmd.to)&&(cmd.to!==slot||cmd.point!==undefined)){
      const other=cmd.to===slot?null:slots[cmd.to];
      if(other){
        if(cmd.point!==undefined)return no('Choose a clear spot or swap troops.');
        if(!canSwap(slots,slot,cmd.to))return no('No room to swap these troops.');
        // Swap places. Service records, rank and path stay with the recruit.
        const from=unit.point;
        setPoint(unit,other.point);setPoint(other,from);
      }else{
        const point=cmd.point===undefined?pointOf(cmd.to):cmd.point;
        if(!fits(slots,point,slot))return no('Troop footprints must not overlap.');
        setPoint(unit,cmd.point);
      }
      slots[slot]=other;slots[cmd.to]=unit;
      if(leader.heroReserve)seatHero(leader,leader.heroReserve);
      return success('Formation updated');
    }
    if(type==='sell'){
      if(heroBearer(leader,unit.id))return no('Your chosen hero stays for the battle.');
      const amount=refund(s,unit),crystals=crystalRefund(unit,fullRefund(s,unit));ledger.dismiss(unit);slots[slot]=null;pay(-amount);
      if(leader.heroReserve)seatHero(leader,leader.heroReserve);
      ledger.invest(i,unit.id,-amount);
      const wood=lumberRefund(s,unit);
      if(wood)leader.lumber=Math.min(99999,leader.lumber+wood);
      if(crystals)giveCrystals(leader,crystals);
      return success('Dismissed for '+amount+' gold'+(crystals?' and '+crystals+' crystals':'')+(wood?' and '+wood+' lumber':''));
    }
    if(type==='upgrade'){
      if(UNIT_MAP[unit.id].camp)return no('Mercenaries do not rank up. The Armory makes them stronger.');
      if(UNIT_MAP[unit.id].legendary)return no('Legendary engines benefit from the Armory.');
      if(unit.branch)return no('This veteran already chose a path.');
      if(unit.rank===1&&cmd.branch!==undefined)return no('Promote to Rank II first.');
      if(unit.rank>=2&&!veteran(unit.id,cmd.branch))return no('Choose a veteran path.');
      // Rank III recruits from older saves already paid for this promotion.
      const cost=unit.rank===3?0:upgrade(unit,m);
      if(cost>budget)return shortfall(cost);
      pay(cost);ledger.invest(i,unit.id,cost);
      unit.rank=Math.min(3,unit.rank+1);
      if(unit.rank===3)unit.branch=cmd.branch;
      return success(veteran(unit.id,unit.branch)?.name||'Promoted to rank II');
    }
    return no('Unknown command.');
  }
  // Each commander owns a wallet and a formation. Opponents can see only
  // previously sent troops when deciding which counter to train.
  function think(i){
    const l=leaders[i], f=factionOf(s,i), difficulty=botDifficulty(i);
    if(m.frontier)return commandAI(s,i,act,difficulty,timeToTurn(s,i)*10);
    const hard=difficulty==='hard',easy=difficulty==='easy';
    const north=i%3===1, shift=(m.seed+i*5)%3;
    const troops=TROOPS[f],count=l.slots.filter(Boolean).length;
    // Every commander builds on the same budget. Stagger investment so the
    // three armies do not skip recruitment on the same rotations.
    const first=3+i%3;
    if(!easy&&count>=first&&l.mines[0]===0){act(i,{type:'mine',site:0});return;}
    if(l.keep<2&&count>=first+1){act(i,{type:'keep'});return;}
    if(count>=first+2&&l.mines[1]===0){act(i,{type:'mine',site:1});return;}
    if(l.keep<3&&count>=first+5){act(i,{type:'keep'});return;}
    if(count>=12&&!easy&&l.mines[1]<2){act(i,{type:'mine',site:1});return;}
    if(count>=(hard?13:16)&&l.mines[0]<2){act(i,{type:'mine',site:0});return;}
    // Prioritize groups of veterans. Put some of the treasury aside
    // between recruits and promotions to train their specialties.
    const ranks=l.slots.reduce((n,p)=>n+(p?.rank||1)-1,0);
    const learned=Object.values(l.skills).reduce((n,v)=>n+v,0);
    const goal=Math.floor(count/(easy?7:4))+Math.floor(ranks/5);
    const full=count===CAPACITY,finished=full&&ranks===count*2;
    if(l.keep===3&&(learned<goal||finished)){
      const weights=new Map();
      for(const p of l.slots)if(p&&(l.skills[p.id]||0)<MAX_SKILL){
        weights.set(p.id,(weights.get(p.id)||0)+p.rank/(1+(l.skills[p.id]||0)));
      }
      const first=[...weights].sort((a,b)=>b[1]-a[1])[0];
      if(first){act(i,{type:'skill',id:first[0]});return;}
    }
    const level=forgeLevel(l.forge);
    const target=count<5?0:count<9?1:count<12?2:count<15?3:3+Math.floor(ranks/3);
    const research=nextResearch(l);
    if(l.keep>=2&&research && (level<target && (!easy||full) || finished)){
      act(i,{type:'forge',tech:research});
      return;
    }
    const promote=()=>{
      const options=l.slots.map((p,slot)=>p&&p.rank<3?{p,slot}:null).filter(Boolean)
        .sort((a,b)=>a.p.rank-b.p.rank||Number(front(UNIT_MAP[b.p.id]))-Number(front(UNIT_MAP[a.p.id]))||a.slot-b.slot);
      if(!options.length)return false;
      const {slot,p}=options[0];
      const branch=p.rank===2?1+((slot+i+l.plan)%2):undefined;
      return act(i,{type:'upgrade',slot,branch}).ok;
    };
    if(full || count>=7 && l.plan%4===3 && !easy){
      if(promote()){l.plan++;return;}
      if(full)return;
    }
    // Preserve a slot for the Keep II specialist before buying flyers
    // and heroes. Even the last commander reaches Keep III by troop 11.
    const plans={
      alliance:[0,1,north?2:3,4,6,0,9,5,2,6,8,7,0,4,3],
      horde:[0,1,north?4:2,3,5,0,4,9,6,5,8,7,0,3,2],
      undead:[1,2,0,3,6,4,9,5,1,6,8,7,3,2,0],
      grove:[0,1,3,2,4,5,6,9,4,3,8,7,2,5,1],
      storm:[0,1,3,2,5,4,6,9,0,3,8,7,1,5,2],
      oath:[0,1,3,2,4,5,9,6,0,3,8,7,1,4,2],
    };
    const plan=plans[f];
    let def=troops[plan[count%plan.length]];
    if(!easy&&count>=2&&count%3===2&&def.role!=='flying'){
      const opposing=s.units.filter(u=>u.team!==side(i)&&u.hp>0);
      if(opposing.some(u=>UNIT_MAP[u.unitId].role==='flying'))def=troops[f==='undead'?2:1];
      else if(opposing.some(u=>UNIT_MAP[u.unitId].role==='cavalry'))def=troops[f==='alliance'?2:f==='horde'?4:f==='grove'?0:f==='storm'?3:f==='oath'?3:1];
      else if(opposing.filter(u=>u.range>4).length>=2)def=troops[f==='alliance'?3:f==='horde'||f==='grove'||f==='storm'?2:5];
    }
    if(unlock(def)>l.keep||(def.hero&&l.slots.some(p=>p&&UNIT_MAP[p.id].hero)))def=troops[count%2];
    // Skip the board search while saving for the next recruit.
    if(spendableGold(l)<def.cost)return;
    // Stagger the three commanders' openings. A frontliner and its
    // support start together, with the next pair covering another file.
    const rows=f==='horde'?[0,9,1,8,2,7,3,6,4,5]:
      [[4,5,2,7,3,6,0,9,1,8],[1,4,0,6,3,8,5,9,2,7],[8,5,9,3,6,1,4,0,7,2]][i%3];
    const start=f==='horde'&&count<8?(shift+Math.floor(count/2))%2:Math.floor(count/2);
    const cols=front(def)?[9,8,7,6,5,4,3,2,1,0]:def.role==='cavalry'||def.hero?[8,9,7,6,5,4,3,2,1,0]:def.role==='siege'?[0,1,2,3,4,5,6,7,8,9]:[3,2,1,0,4,5,6,7,8,9];
    // In a restored camp a slot can hold a troop at a different point.
    const spot=cols.flatMap(col=>rows.map((_,r)=>rows[(start+r)%FILES]*RANKS+col))
      .find(j=>fits(l.slots,pointOf(j),-1,def.id));
    if(spot===undefined)return;
    const slot=l.slots[spot]?l.slots.indexOf(null):spot;
    if(act(i,{type:'recruit',id:def.id,slot,point:spot===slot?undefined:pointOf(spot)}).ok)l.plan++;
  }

  function deploy(){
    const pair=nextPair(s);
    s.wave++;s.stats.waves=s.wave;
    if(m.evolution)for(const i of bots)trainBot(s,i,botDifficulty(i));
    if(m.battlePlans)for(const i of [pair,pair+3])if(bots.includes(i))planOrders(s,i,botDifficulty(i));
    if(!m.goldV2)for(const l of leaders)if(l.tradition==='plunder')l.plunder=0;
    for(const i of [pair,pair+3]){
      const l=leaders[i],team=side(i);
      ledger.rows[i].march={...armyInfo(l),income:earnings(s,i)};
      // Record only troops that actually made it onto the lane. A commander
      // can immediately change their next formation without revealing it.
      const troops=[];
      l.lastMarch={wave:s.wave,troops};
      if(l.tradition)l.lastMarch.tradition=l.tradition;
      let remaining=teamLimit,deployed=false;
      const champions=new Map();
      for(const u of s.units)if(u.team===team&&u.hp>0){
        remaining--;
        if(u.commander===i&&UNIT_MAP[u.unitId].legendary)deployed=true;
        if(m.oneHero&&u.commander===i&&u.hero&&!u.summonedBy)champions.set(m.direct?u.unitId:'',u);
      }
      // A hero still on the road stays the only one. It picks up new talents
      // and readies its ultimate when its wave marches.
      for(const u of champions.values()){
        const h=heroBearer(l,u.unitId)||l;
        refreshHero(u,h,m.evolution?activeBuild(h,s.wave):undefined);
      }
      // Fill front ranks first if survivors leave only part of a wave free.
      const order=deploymentOrder(l.slots);
      for(const index of l.heroReserve?[-1,...order]:order){
        if(!remaining)break;
        const reserve=index===-1,slot=reserve?40:index;
        const p=reserve?l.heroReserve:l.slots[slot];
        if(!p||deployed&&UNIT_MAP[p.id].legendary||UNIT_MAP[p.id].hero&&champions.has(m.direct?p.id:''))continue;
        const h=heroBearer(l,p.id)||l;
        if(m.direct&&UNIT_MAP[p.id].hero&&summonWait(h,m.tick))continue;
        const {x,z}=position(i,slot,p),u=spawn(p.id,team,x-(reserve?direction(i)*2:0),z);
        if(!u)continue;
        remaining--;l.sent++;
        troops.push({id:p.id,rank:p.rank,...(p.siegeKit?{siegeKit:p.siegeKit}:{}),...(l.skills[p.id]?{tier:l.skills[p.id]}:{})});
        if(p.tactic&&m.battlePlans)u.tactic=troops.at(-1).tactic=p.tactic;
        Object.assign(u,{commander:i,slot,rank:p.rank,rankZ:z,formed:true,
          specialLevel:m.direct?0:l.skills[p.id]||0,specialReady:0,castAt:0});
        if(m.direct&&l.skills[p.id])u.upgraded=true;
        setPoint(u,p.point);
        if(p.branch)u.branch=p.branch;
        const perk=!reserve&&combatTradition(l,slot);
        if(perk)u.tradition=perk;
        const level=u.hero&&training(m)?heroLevel(h):undefined;
        if(level)u.level=level;
        const stats=veteranStats(profile(p.id,p.rank,s.wave,pack(l.slots,slot),l.forge,level,l),veteran(p.id,p.branch));
        Object.assign(u,fittedProfile(stats,p.siegeKit,u.specialLevel));
        if(p.siegeKit)u.siegeKit=p.siegeKit;
        if(m.frontier&&u.hero)deployHero(u,h);
        if(u.hero&&h.build){
          u.build=activeBuild(h,s.wave);
          trainHero(u,u.build);
        }
        if(shrineBoost(m,team,s.wave)){
          u.blessed=s.wave;
          u.damage=Math.round(u.damage*1.1);
        }
        const boon=rotationReward(m,team,s.wave);
        if(boon==='banner'){u.boon=boon;u.damage=Math.round(u.damage*1.08);}
        if(boon==='arcane'&&u.hero)u.boon=boon;
        if(eatsFallen(u))watchers.add(u);
        if(m.direct&&!u.hero)u.lifespan=TROOP_LIFE;
        ledger.deploy(u,p);
        u.hp=u.maxHp;
        const shield=!reserve&&marchShield(l,slot);
        if(shield){u.shield=shield;u.escortUntil=s.time+SHIELD_SECONDS;}
        if(perk==='bastion')battleCue(s,perk,u);
      }
    }
    ledger.wave();
    if(m.heroDraft&&!m.practice&&!m.direct){
      if(s.wave===5){
        for(const i of bots){
          draftHero(s,i,{id:heroFor(s,i,botDifficulty(i)).id});
          if(training(m))trainBot(s,i,botDifficulty(i));
        }
        if(active.some(j=>!leaders[j].heroChoice))m.interlude={kind:'pick',wave:5,tick:0,duration:PICK_TICKS};
      }else if(isDuelWave(s.wave))m.interlude=createDuel(s);
    }
  }
  function interlude(){
    const d=m.interlude;
    if(!d)return false;
    m.breakTicks=(m.breakTicks||0)+1;
    if(d.kind==='pick'){
      if(++d.tick>=d.duration){
        for(const j of active)if(!leaders[j].heroChoice)draftHero(s,j,{id:HERO_OPTIONS[leaders[j].faction][0].id});
        delete m.interlude;
      }
    }else if(stepDuel(d,duelists(m))){
      (m.duels??=[]).push({wave:s.wave,winner:d.winner});
      delete m.interlude;
    }
    return true;
  }
  // The arena hands an absent player's army to the AI and gives it back when
  // they return. It is logged like an order, so replays switch on the same tick.
  // Players can't send it: it is not in ONLINE_ORDERS.
  function deputize(i,on){
    if(m.humans.length<2||typeof on!=='boolean'||on===!playerLeads(m,i))return no('Nothing to hand over.');
    const away=(m.away||[]).filter(j=>j!==i);
    if(on)away.push(i);
    if(away.length)m.away=away;
    else delete m.away;
    bots=unled();
    return success('Command changed hands.');
  }
  function command(cmd,commander=0,automatic=false){
    // Only the caller assigns seats. A command payload cannot select a wallet.
    if(!m.humans.includes(commander))return no('That seat is not controlled by a player.');
    if(!cmd||typeof cmd.type!=='string')return no('Choose an order.');
    let result;
    if(cmd.type==='start'){
      if(m.frontier)return no('Waves march automatically.');
      if(s.status!=='preparation'||!leaders[0].slots.some(Boolean))return no('Place a troop before starting.');
      s.status='playing'; deploy();result=success('The battle begins');
    }else if(cmd.type==='deputy'){
      result=deputize(commander,cmd.on);
    }else result=act(commander,cmd);
    if(result.ok){
      if(!automatic&&commander===0&&m.blueprint&&['move','sell','recruit','upgrade','formation','refit','tactic'].includes(cmd.type))
        m.blueprint.paused=true;
      if(['move','sell','recruit'].includes(cmd.type))delete leaders[commander].previousLayout;
      const entry={tick:matchTick(m),type:cmd.type};
      if(m.humans.length>1)entry.commander=commander;
      const fields={keep:[],house:[],industry:['job'],hire:['job'],assign:['job'],refundPeasant:[],dismissPeasant:['count'],skill:['id'],forge:['tech'],mine:['site'],move:['slot','to'],recruit:['slot','id'],sell:['slot'],upgrade:['slot'],start:[],tradition:['id'],talent:['id','branch','capstone'],formation:['id']};
      fields.request=['seat','id'];
      fields.deputy=['on'];
      fields.learn=['tier','choice','id'];
      fields.reward=['id'];
      fields.refit=['slot','id'];
      fields.tactic=['slot','id','group'];
      fields.fortify=['id'];
      fields.recruit.push('siegeKit');
      fields.hero=['id'];
      fields.duel=['action','x','z'];
      for(const key of fields[cmd.type])if(cmd[key]!==undefined)entry[key]=cmd[key];
      if(cmd.type==='upgrade'&&cmd.branch)entry.branch=cmd.branch;
      if(cmd.type==='move'||cmd.type==='recruit')setPoint(entry,cmd.point);
      // Resume uses the match snapshot. Only a full replay needs every order.
      // Drop the oldest half in one batch before exceeding the save limit.
      if(m.log.length===MAX_COMMANDS){
        m.log.splice(0,MAX_COMMANDS/2);
        m.logTruncated=true;
      }
      m.log.push(entry);
    }
    return result;
  }
  function creditGold(i,income){
    const gain=Math.min(99999-leaders[i].gold,income);leaders[i].gold+=gain;
    ledger.rows[i].earned+=gain;
    if(i===0)s.stats.goldEarned+=gain;
    if(i===3)s.enemy.goldEarned+=gain;
  }
  function advanceTown(){
    for(const i of active){
      const l=leaders[i];
      if(l.keepAt===undefined||m.tick<l.keepAt)continue;
      delete l.keepAt;
      l.keep++;
      if(m.goldV2&&l.keep===2)l.tradition=TRADITIONS[l.faction][0].id;
    }
    if(m.fieldV2)for(const u of s.units){
      if(u.hp>0&&!u.crossed&&u.x*(u.team==='player'?1:-1)>=0)u.crossed=true;
    }
    const here=crossingTeams(s);
    if(here.player!==here.enemy)s.control=here.player?1:-1;
  }
  // A fallen tower pays every enemy commander.
  function record(kind,source,target,n){
    ledger.record(kind,source,target,n);
    if(!m.direct||kind!=='damage'||target.kind!=='tower'||target.hp>0)return;
    for(const i of active)if(side(i)!==target.team){creditGold(i,TOWER_BOUNTY);giveCrystals(leaders[i],TOWER_CRYSTALS);}
    updateFunds();
  }
  const buildOrder=cmd=>command(cmd,0,true);
  function tick(hurt,effect,healGroup){
    if(m.blueprint)advanceFormation(m,buildOrder);
    m.tick++;
    if(m.direct){
      advanceTown();
      const crystals=crystalsAt(m.tick);
      if(crystals)for(const i of active)giveCrystals(leaders[i],crystals);
    }
    if(m.thickets)growThickets(s,healGroup);
    if(m.evolution&&m.duels)rewardTick(s,spawn,creditGold,updateFunds);
    if(m.objectives&&!m.practice)scheduleObjective(s);
    for(let i=1;i<m.teamSize;i++)if(leaders[i].request?.until<=m.tick)delete leaders[i].request;
    if(m.tick%10===0)ledger.cleanup();
    const payday=m.tick%100===0;
    if(m.frontier||payday){
      const owner=payday?bridgeState(s).owner:0;
      const holder=m.direct?Math.sign(s.control):0;
      if(m.frontier&&payday&&m.tick>=gunsAt(m))bombard(s,owner,hurt,effect);
      for(const i of active){
        let income=m.direct?trickle(leaders[i],m.tick,holder===direction(i),isHero):m.frontier?gather(leaders[i],m.tick)+(owner===direction(i)?4:0):earnings(s,i,owner);
        // Higher ranked vs AI tiers gave the opposing bots a gold edge before
        // the sharp AI, which earns everything it spends.
        if(m.direct){if(s.difficulty==='hard'&&payday&&i>=3&&!playerLeads(m,i))income+=Math.round(earnings(s,i,holder)*DIRECT_BONUS[m.edge||0]);}
        else if(m.edge&&!m.sharp&&i>=3&&!playerLeads(m,i))income=Math.round(income*(1+EDGE_INCOME[m.edge]));
        if(payday&&m.objectives)income+=mineIncome(m,side(i));
        creditGold(i,income);
      }
      updateFunds();
    }
    for(const i of bots)if(m.tick>=leaders[i].aiAt){
      think(i);
      const level=botDifficulty(i);
      leaders[i].aiAt=m.tick+(level==='hard'&&i>=3?EDGE_THINK[m.edge||0]:{easy:64,normal:20,hard:8}[level]);
    }
    if(ticksToWave(m)===WAVE)deploy();
    if(m.gates)advanceGates(s);
  }
  // Frontier commanders make their first paid hire on the simulation clock.
  if(!m.frontier&&beforeMarch(s)&&m.tick===0){
    for(const i of bots)if(!leaders[i].slots.some(Boolean)){think(i);think(i);}
  }
  function onSummon(u,caster){
    // A raised guard may outlive its caster. Persist ownership on the guard.
    if(caster.kind==='tower'||caster.kind==='castle'){
      const commander=caster.team==='player'?0:3,slot=caster.kind==='castle'?(u.z<0?0:90):caster.z<0?40:50;
      caster={commander,slot,rankZ:position(commander,slot).z};
    }
    const {commander,slot,rankZ}=caster;
    setPoint(u,caster.point);
    Object.assign(u,{commander,slot,rankZ,formed:false,rank:1,specialLevel:0,specialReady:0,castAt:0});
    ledger.deploy(u);
  }
  function onDeath(u,nearby,healGroup,source){
    if(watchers.size){
      watchers.delete(u);
      feedEngines(watchers,u,healGroup);
    }
    const killer=ledger.death(u,source);
    const leveled=awardExperience(s,u);
    if(leveled)for(const i of bots)if(leveled&(1<<i))trainBot(s,i,botDifficulty(i));
    if(m.battlePlans)synergyDeath(s,u,killer,nearby);
    const victor=leaders[killer],fallen=leaders[u.commander];
    if(!m.goldV2&&victor?.tradition==='plunder'&&victor.plunder<5){
      victor.plunder++;
      creditGold(killer,6);
      if(!m.direct)victor.lumber=Math.min(99999,victor.lumber+3);
      updateFunds();
    }
    if(!m.goldV2&&fallen?.tradition==='tithe'&&fallen.souls<15)fallen.souls++;
    if(UNIT_MAP[u.unitId].faction==='oath'){
      const vow=u.tradition==='sanctuary'?SANCTUARY:VOW;
      const allies=nearby(u,u.team,vow.radius)
        .filter(t=>vow===VOW||t.hp<t.maxHp&&(t.shield<vow.shield||t.shield===vow.shield&&t.escortUntil<s.time+vow.seconds))
        .sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id));
      const recipients=allies.slice(0,vow===VOW?2:3);
      if(vow===SANCTUARY&&recipients.length)battleCue(s,'sanctuary',u,recipients);
      for(const ally of recipients){
        if(ally.shield>vow.shield)continue;
        ally.shield=vow.shield;ally.escortUntil=s.time+vow.seconds;
        ally.shieldSource={id:u.id,team:u.team};
      }
    }
    if(UNIT_MAP[u.unitId].faction==='undead'){
      const harvest=u.tradition==='feast'?FEAST:HARVEST;
      const recipients=nearby(u,u.team,harvest.radius).filter(t=>t.hp<t.maxHp);
      if(harvest===FEAST&&recipients.length)battleCue(s,'feast',u,recipients);
      healGroup(u,recipients,harvest.heal);
    }
  }
  const raiseFallen=(source,percent,receive)=>raise(spawn,source,percent,receive,m.direct?cardsOf(m):undefined);
  // The signature point unlocks both the active innate and its Academy chain.
  const canActivate=u=>!u.heroStage||!training(m)||!!ownHero(m,u).spellRanks?.[3];
  function cast(u,target,tools){
    // A ram, troop carrier or repair crew has no artillery to fire.
    if(u.siegeKit&&u.siegeKit!=='trebuchet'){
      if(u.siegeKit!=='ram')workSiege(s,u,tools);
      return;
    }
    if(u.heroStage&&hasUltimate(m,u)&&(u.build?.[2]===2?castAlternate:castUltimate)(s,u,target,tools)){
      if(u.build?.[4]===2)tools.heal(u,65,u);
      if(u.build?.[4]===3)u.rallyTime=Math.max(u.rallyTime,4);
      ledger.cast(u,'ultimate');
    }
    else if(m.heroDraft&&u.heroStage){
      const key=autoCast(s,u,target,tools);
      if(key)ledger.cast(u,key);
    }
    if(!canActivate(u))return;
    const lesson=castSpecial(s,u,target,tools,raiseFallen);
    if(lesson!==undefined)ledger.cast(u,lesson);
  }
  function hits(packets,nearby){
    modifyHits(packets,nearby,id=>fighterRecord(s,id),UNIT_MAP);
    if(m.battlePlans){
      applyAuras(s,packets);
      synergyHits(s,packets,nearby);
    }
  }
  function march(context,targets){
    planMarch(context,targets,m.fieldV2);
    if(m.objective)routeFlanks(context,targets,m.objective);
  }
  return {command,tick,interlude,planMarch:march,cast,canActivate,onSummon,onDeath,record,modifyHits:hits,structureDamage:1,towerPower:()=>.85,fortressVictoryOnly:true,
    // Focused siege brings down exposed defenses sooner. Wait for the
    // first bridge duel before accelerating damage to fortifications.
    escalationAt:m.battlePlans&&m.heroDraft&&!m.practice?waveAt(m,20)/10:undefined,
    objectives:m.objectives?tools=>resolveObjective(s,tools):undefined,
    bastions:m.strongholds?tools=>stepBastions(s,tools):undefined,
    capturePressure:()=>m.direct?0:bridgeState(s).pressure,enemyControlMessage:'The enemy secured the bridge.',
    controlMessage:'Bridge secured · +4 gold per commander every 10s.'};
}

function ownsUnit(s,team,faction,commander){
  if(![4,5,6,7,8,9].includes(s.muster?.version))return faction===(team==='player'?s.faction:s.enemyFaction);
  const leaders=s.muster.leaders;
  if(!Array.isArray(leaders))return false;
  // Projectiles can outlive their caster. Validate against the team's factions.
  if(faction==='free')return !!s.muster.direct&&(commander===undefined||side(commander)===team);
  if(commander===undefined)return leaders.some((l,i)=>side(i)===team&&l?.faction===faction);
  return side(commander)===team&&leaders[commander]?.faction===faction;
}
const rules={factions:FACTION,units:UNIT_MAP,allowMirrorFactions:true,ownsUnit,attach,validate,limitX:KEEP_X+5,field:FIELD,teamLimit:TEAM_LIMIT,
  layout:s=>s.muster?.version===2?null:fitDefenses(layout(s.muster?.version<5,s.muster?.version<8?7:TOWER_Z,s.muster?.gates,s.muster?.direct,s.muster?.fieldV2),s.muster?.forts)};
function wrap(game){
  const {state,command,update,serialize,setSpeed,drainAudioEvents}=game;
  const togglePause=()=>opening(state)?no('The first wave is on a fixed timer.'):game.togglePause();
  return {state,command,update,serialize,togglePause,setSpeed,drainAudioEvents};
}
export function teams({faction='alliance',difficulty='normal',seed=42,allies=[],frontier=false,
  teamSize=3,humans=[0],opponentFaction,edge=0,rivals=[],heroDraft=true,gates=true,strongholds=true,objectives=true,evolution=true,battlePlans=evolution,laneTraining=true,duelPacing=laneTraining,oneHero=laneTraining,noCamps=laneTraining,quickStart=laneTraining,swordplay=laneTraining,sharp=laneTraining,direct=false,fieldV2=true,goldV2=true}={}){
  return wrap(createGame({faction,difficulty,seed},{...rules,setup:s=>setup(s,allies,frontier,teamSize,humans,opponentFaction,edge,rivals,heroDraft,gates,strongholds,objectives,evolution,battlePlans,laneTraining,duelPacing,oneHero,noCamps,quickStart,swordplay,sharp,direct,fieldV2,goldV2)}));
}
export function resume(json){return wrap(restoreGame(json,rules));}

// Offline tournament runner. Use the same wallets, workers, choices and
// combat clock as a normal match. No player orders can be injected.
export function autobattle({faction,opponentFaction,difficulty='normal',seed=42,edge=0,teamSize=1,objectives=true,evolution=true,battlePlans=evolution,laneTraining=true,duelPacing=laneTraining,oneHero=laneTraining,noCamps=laneTraining,quickStart=laneTraining,swordplay=laneTraining,sharp=laneTraining,direct=false,fieldV2=true,goldV2=true}){
  return wrap(createGame({faction,difficulty,seed},{...rules,setup:s=>{
    setup(s,[],true,teamSize,[0],opponentFaction,edge,[],true,true,true,objectives,evolution,battlePlans,laneTraining,duelPacing,oneHero,noCamps,quickStart,swordplay,sharp,direct,fieldV2,goldV2);
    s.muster.humans=[];
  }}));
}
