import { FIELD_RULES, fieldSpeed, fieldRange } from '../src/field-rules.js';
import { FILES, ROW_SPACING, pointOf, position, isSlot } from './board.js';
// Stable unit IDs also identify saved formations, combat abilities and portraits.
// These profiles belong to the rotating 3v3 ruleset. Classic and Duel set their own stats.
import { multiplier } from './forge.js';
import { RECRUITS } from '../src/recruits.js';
import { LEGEND, LEGENDS } from '../src/legends.js';
import { CHAMPIONS } from '../src/champions.js';
import { UNIT_MAP } from '../src/data.js';
import { MERCS } from '../src/mercenaries.js';
import { ODDS } from './odds.js';
import { FIELD_ODDS } from './field-odds.js';
import { DIRECT_DAMAGE, DIRECT_UNITS, directCard } from '../src/direct-units.js';
import { unitType } from '../src/unit-types.js';

export const ARMIES = {
  alliance: {
    name:'Sunward', style:'Shield lines', trait:'Sunwall',
    effect:'Infantry shield archers, casters and siege directly behind them for 70 damage over 41s.',
    tip:'Place infantry to the right of your ranged troops.',
    counter:'Break the line with magic or go around it with riders.',
  },
  horde: {
    name:'Cinderclan', style:'Flank attacks', trait:'Pack hunt',
    effect:'Place two or more troops in the top or bottom row. Everyone in that row attacks 15% faster.',
    tip:'Pair troops in an outside row for faster attacks.',
    counter:'Use infantry against cavalry and spread out to avoid cleaves.',
  },
  undead: {
    name:'Veilbound', style:'Undead swarms', trait:'Soul harvest',
    effect:'When a troop falls for good, it heals allies within 6 meters for 32 HP. Summons give no healing.',
    tip:'Keep troops together to heal allies when they fall.',
    counter:'Spread out and use area damage to clear summons.',
  },
  grove: {
    name:'Briarwild', style:'Roots & healing', trait:'Wild bloom',
    effect:'Each opening special heals the most wounded ally within 6m for 30 HP.',
    tip:'Keep beasts close to druids and dryads for healing.',
    counter:'Burst down their healers or pin the beasts away from them.',
  },
  storm: {
    name:'Stormkin', style:'Chain lightning', trait:'Conduction',
    effect:'Offensive opening specials arc for 22 magic damage to one extra enemy within 4m.',
    tip:'Use shamans to punish tightly packed formations.',
    counter:'Spread your troops out to deny lightning arcs.',
  },
  oath: {
    name:'Oathbound', style:'Sacred wards', trait:'Last vow',
    effect:'Fallen troops give the two most wounded allies within 5m a 50 HP shield for 5s.',
    tip:'Keep paladins near the front to protect the next rank.',
    counter:'Separate the ranks or outlast their short shields.',
  },
};
export const FACTION = Object.keys(ARMIES);
export const SHIELD_SECONDS = 41;
export const PACK_SPEED = 1.15;
export const HARVEST = {radius:6,heal:32};
export const BLOOM = {radius:6,heal:30};
export const VOW = {radius:5,shield:50,seconds:5};
export const FEAST={radius:8,heal:50};
export const SANCTUARY={radius:7,shield:70,seconds:5};
const proximity = {undead:['harvest',HARVEST.radius],grove:['bloom',BLOOM.radius],oath:['vow',VOW.radius]};

// HP, hit damage, armor, attack interval and reach are applied at deployment.
// The same calculation drives the cards, including late-game hero growth.
// A counter is a unit ID. Its name, type and icon all come from that same card.
const unit = (id,name,cost,hp,damage,armor,attackSpeed,range,ability,text,counter) =>
  ({...UNIT_MAP[id],name,cost,hp,damage,armor,attackSpeed,range,ability,text,abilityDescription:text,counter});
const profiles = [
  ...RECRUITS,
  unit('footman','Sun Guard',95,430,24,7,1.2,1.65,'Gilded guard','Takes 22% less damage from ranged attacks.','banshee'),
  unit('archer','Skylark',115,205,36,1,1.2,11,'High aim','Deals 35% extra damage to flyers.','raider'),
  unit('spearman','Pikeguard',90,330,29,4,1.25,2.7,'Hold the line','Hits cavalry 55% harder. Blocks head-on charge bonuses after standing still for 0.5s.','headhunter'),
  unit('knight','Dawnrider',205,585,47,6,1.2,2,'Sun charge','After running 4 meters, strikes for 190% damage and stuns for 1s.','skeleton'),
  unit('priest','Solace',150,245,18,1,1.5,9,'Daybreak','Restores 65 HP to a wounded ally every 4s.','raider'),
  unit('mage','Tempest',190,240,44,0,1.65,9.5,'Arc flash','Hits heavy armor 70% harder. Every third hit arcs to two more foes for 55% damage.','raider'),
  unit('ballista','Sunlance',235,405,101,2,3.6,16,'Sunburst','Long-range bolts splash 55% damage onto nearby ground troops.','wyvern'),
  unit('gryphon','Skycrest',290,495,60,3,1.7,8,'Thunderhead','Lightning splashes for 40% damage against air and ground.','cryptfiend'),
  unit('paladin','Aldric',425,1000,52,7,1.35,2,'Golden oath','Grants nearby allies 2 armor and heals the group for 55 every 7s.','banshee'),

  unit('grunt','Ashfang',95,440,34,3,1.25,1.7,'Red fever','Below half health, deals 35% more damage.','knight'),
  unit('headhunter','Dartling',105,230,31,1,1.15,10,'Viper dart','Poisons for 5 damage per second for 5s. Hits refresh the venom.','priest'),
  unit('raider','Wolfrider',145,380,37,2,1.15,2.4,'Snare','Pins a victim in place for 2s, up to once every 5s.','spearman'),
  unit('shaman','Firecaller',165,265,25,1,1.55,8.5,'War chant','Gives four allies 30% attack haste for 7s. Hits strip 3 armor from heavy units.','knight'),
  unit('ironmaw','Ironjaw',175,535,54,4,1.45,2,'Wide swing','Hits nearby ground troops for 45% of the main hit.','gryphon'),
  unit('demolisher','Cinderpot',215,365,89,1,3,15,'Fire pitch','Splashes 45% on the ground and burns the target for 6 per second for 5s.','knight'),
  unit('tauren','Quakehorn',260,940,70,6,1.9,2.2,'Stampede','Every 6s, stuns nearby ground troops for 1s and deals 55 damage.','archer'),
  unit('wyvern','Venomwing',265,430,65,2,1.45,8,'Fell sting','Poisons for 9 damage per second for 6s and reduces healing received by 35%.','cryptfiend'),
  unit('blademaster','Korr',415,835,72,5,1.1,2.2,'Fire dance','Every third hit deals 180% damage and cleaves nearby ground troops.','raider'),

  unit('ghoul','Gnawer',80,320,28,2,.95,1.6,'Ravenous','Heals for 24% of damage dealt to troops in melee.','footman'),
  unit('skeleton','Boneguard',105,320,24,5,1.35,1.8,'Reassemble','Blocks head-on charge bonuses after standing still for 0.5s. Revives once at 35% HP unless summoned.','mage'),
  unit('cryptfiend','Silkfang',125,295,35,2,1.4,10,'Graveweb','Hits air targets 30% harder and slows them by 60% for 3s.','footman'),
  unit('necromancer','Soulbinder',195,235,20,0,1.6,9,'Bone tide','Raises two skeletons every 12s in combat. Up to four last for 22s each.','ironmaw'),
  unit('banshee','Siren',175,255,47,1,1.45,11,'Lament','Reduces a victim’s damage by 22% for 6s. Target heavy hitters.','ghoul'),
  unit('abomination','Blightgut',235,870,51,4,1.85,2.1,'Miasma','Ground enemies within 3.5 meters take 8 magic damage each second.','gryphon'),
  unit('graveengine','Soulbell',225,455,97,2,3.3,15.5,'Death knell','Splashes 55% damage and curses ground troops hit for 3s, cutting damage by 22%.','wyvern'),
  unit('frostwyrm','Rimewing',310,585,68,3,1.9,8.5,'Deep freeze','Breath splashes 40% damage and slows enemies 35% for 3s.','archer'),
  unit('deathknight','Morvath',430,980,60,7,1.4,2.2,'Soul drain','Every 6s in combat, heals nearby allies for 40 and hits ground enemies for 35.','mage'),
].map(d=>({...d,job:unitType(d.role)}));
export const REGULAR_CARDS = Object.fromEntries(profiles.map(d=>[d.id,d]));
for(const d of Object.values(MERCS))d.job=unitType(d.role);
export const CARDS = {...REGULAR_CARDS,...CHAMPIONS,...LEGENDS,...MERCS};
// The same troops with their prices, stats and types under Direct Strike rules.
// How well a troop's attack and armor types suit a fight against another.
export function edge(a,b){
  if(b.role==='flying'&&!a.canHitAir)return 0;
  const back=a.role==='flying'&&!b.canHitAir?.5:DIRECT_DAMAGE[b.attackType][a.armorType];
  return DIRECT_DAMAGE[a.attackType][b.armorType]**2/back;
}
const worth=d=>d.damage/d.attackSpeed*d.hp/d.cost**2;
// How a troop fares against another at equal gold, from -1 to 1. Troops were
// measured in real fights. Mercenaries, heroes and engines have no record.
const columns=table=>new Map(Object.keys(table).map((id,i)=>[id,i]));
const oldColumns=columns(ODDS),fieldColumns=columns(FIELD_ODDS);
export function odds(a,b,fieldV2=true){
  const at=(fieldV2?fieldColumns:oldColumns).get(b),row=(fieldV2?FIELD_ODDS:ODDS)[a];
  if(!row||at===undefined)return undefined;
  // Only the original bots use the compact base-36 records.
  return fieldV2?row[at]:parseInt(row[at],36)/17.5-1;
}
export const CLEAR_EDGE=.15;
// The best answer to a troop from a list. Between troops that win about as
// clearly, the right attack and armor types decide.
export const bestAnswer=(d,list,fieldV2=true)=>list.reduce((best,t)=>{
  const suits=edge(t,d)*worth(t)**.25,record=odds(t.id,d.id,fieldV2);
  if(fieldV2&&!suits)return best;
  // A type bonus may break ties but must never promote a draw over a win.
  // Keep the original ordering for already-running battles and replays.
  const grade=fieldV2&&record!==undefined&&Math.abs(record)>CLEAR_EDGE?Math.sign(record):0;
  const score=record===undefined?suits:2+Math.min(record,.6)+Math.min(suits,4)*.08;
  return grade>best.grade||grade===best.grade&&score>best.score?{grade,score,id:t.id}:best;
},{grade:fieldV2?-1:0,score:0}).id;
export const DIRECT_CARDS=Object.fromEntries(Object.values(CARDS).map(d=>[d.id,directCard(d)]));
// Keep the stored card profiles immutable across live matches and replay seeks.
export const FIELD_CARDS=Object.fromEntries(Object.values(DIRECT_CARDS).map(d=>
  [d.id,{...d,fieldV2:true,speed:fieldSpeed(d),marchSpeed:FIELD_RULES.pace,range:fieldRange(d)}]));
const stormHammers='Magic attacks hit one target. Learn Storm hammers to splash 35% damage within 3m.';
Object.assign(FIELD_CARDS.gryphon,{text:stormHammers,abilityDescription:stormHammers});
for(const cards of [DIRECT_CARDS,FIELD_CARDS]){
  const recruits=profiles.filter(t=>!t.hero).map(t=>cards[t.id]);
  for(const d of Object.values(cards))if(!d.hero&&!d.legendary)
    d.counter=bestAnswer(d,recruits.filter(t=>t.tier<=Math.max(2,d.tier)),cards===FIELD_CARDS);
}
for(const id of Object.keys(MERCS))CARDS[id].counter=DIRECT_CARDS[id].counter;
// Takes a commander or a whole match (state.muster).
export const cardsOf=l=>l?.fieldV2?FIELD_CARDS:l?.goldMines===undefined&&!l?.direct?CARDS:DIRECT_CARDS;
export const troopsOf=l=>TROOPS[l.faction].map(d=>cardsOf(l)[d.id]);
// The interface shows one match at a time. It sets the rules when the match
// changes and reads its cards here. The simulation always asks cardsOf.
export let SHOWN=CARDS;
export const showRules=muster=>{SHOWN=cardsOf(muster);};
// Stands in for a commander where the interface shows a troop without one.
export const noCommander=()=>({direct:SHOWN!==CARDS,fieldV2:SHOWN===FIELD_CARDS,skills:{}});
export const TROOPS = Object.fromEntries(FACTION.map(f=>[f,profiles.filter(u=>u.faction===f).sort((a,b)=>Number(!!a.rig)-Number(!!b.rig))]));
// Keep the hotkeys, original portrait tiles and legacy roster order stable.
export const HERO_OPTIONS=Object.fromEntries(FACTION.map(f=>[f,[TROOPS[f].find(d=>d.hero),
  ...Object.values(CHAMPIONS).filter(d=>d.faction===f)]]));
export const ROSTERS=Object.fromEntries(FACTION.map(f=>[f,[...TROOPS[f],LEGEND[f],...HERO_OPTIONS[f].slice(1)]]));
// A commander fields their own army and, under Direct Strike rules, mercenaries.
export const enlisted=(faction,id,direct=true)=>ROSTERS[faction]?.some(d=>d.id===id)||direct&&Object.hasOwn(MERCS,id);
export const heroReady=s=>!!s.muster.heroDraft&&(s.wave>=5||!!s.muster.direct||!!s.muster.practice);
export const armyDeck=l=>l.heroChoice?TROOPS[l.faction].map(d=>d.hero?CARDS[l.heroChoice]:d):TROOPS[l.faction];
export const price = (id,l) => cardsOf(l)[id].cost;
const advanced=new Set(['knight','mage','ballista','ironmaw','tauren','demolisher','banshee','abomination','graveengine']);
export const unlock=def=>def.camp||def.direct&&DIRECT_UNITS[def.id]?def.tier:def.rig||def.legendary?def.tier:def.hero||def.role==='flying'?3:advanced.has(def.id)?2:1;
export const front = def => def.role==='frontline';

const outerWing=(p)=>Math.abs(p.z)>=(FILES/2-1)*ROW_SPACING?Math.sign(p.z):0;
export function screens(slots,k,slot){
  const other=slots[k];
  if(!other||!front(CARDS[other.id]))return false;
  const p=pointOf(slot,slots[slot]),q=pointOf(k,other);
  return q.x>p.x&&Math.abs(q.z-p.z)<=ROW_SPACING/2;
}
export function covered(slots,slot) {
  const unit=slots[slot],def=CARDS[unit?.id];
  if(!def || def.faction!=='alliance' || !['ranged','magic','support','siege'].includes(def.role))return false;
  return slots.some((other,k)=>screens(slots,k,slot));
}
export function pack(slots,slot){
  if(CARDS[slots[slot]?.id]?.faction!=='horde')return false;
  const wing=outerWing(pointOf(slot,slots[slot]));
  return !!wing&&slots.some((u,k)=>u&&k!==slot&&outerWing(pointOf(k,u))===wing);
}
// Preview the same formation effects used by deployment, without issuing orders.
export function placementHint(slots,slot,id,point,tradition){
  const d=CARDS[id];
  if(!d||!isSlot(slot)||slots[slot])return '';
  if(proximity[d.faction]){
    const [hint,base]=proximity[d.faction],a=position(0,slot,{point});
    const radius=tradition==='feast'?FEAST.radius:tradition==='sanctuary'?SANCTUARY.radius:base;
    return slots.some((u,j)=>{
      if(!u)return false;
      const b=position(0,j,u);
      return Math.hypot(a.x-b.x,a.z-b.z)<=radius;
    })?hint:'';
  }
  const plan=slots.slice();plan[slot]={id,point};
  if(pack(plan,slot))return 'pack';
  if(covered(plan,slot))return 'guard';
  if(front(d)&&slots.some((u,j)=>u&&covered(plan,j)&&!covered(slots,j)))return 'guard';
  return '';
}
// New heroes gain half an old growth step per XP level.
export const heroGrowth=level=>(level-1)/2;
// l is the commander, whose match rules and upgrades count.
export function profile(id,rank=1,wave=1,paired=false,forge,level,l){
  const d=cardsOf(l)[id],lesson=(d.direct&&l.skills?.[id]&&d.upgrade)||{},growth=d.hero?(level?heroGrowth(level):Math.floor((Math.max(1,wave)-1)/5)):0;
  const factor=1+(rank-1)*.32;
  return {
    maxHp:Math.round(d.hp*factor*(1+growth*.12)*multiplier(forge,1)*(1+(lesson.health||0)/100)),
    damage:Math.round(d.damage*factor*(1+growth*.1)*multiplier(forge,0)*(1+(lesson.power||0)/100)),
    armor:d.armor+(lesson.armor||0),range:d.range+(lesson.reach||0),
    attackSpeed:d.attackSpeed/(paired?PACK_SPEED:1)/multiplier(forge,2)/(1+(lesson.haste||0)/100),
  };
}
