import { CARDS, cardsOf, FACTION, enlisted, unlock } from './armies.js';
import { CAPACITY, deploymentOrder, fits, isSlot, pointOf, canSwap } from './board.js';
import { giveCrystals, isDirect, MAX_HEROES } from './direct.js';
import { TRADITIONS } from './traditions.js';
import { heroesOf, heroBearer } from './hero-roster.js';
import { MAX_HOUSES, PEASANT_COST, lumberPrice, population, populationLimit } from './frontier.js';
import { valueOf } from './ledger.js';
import { validPath } from './veterans.js';
import { validKit } from './siege-workshop.js';
import { validTactic } from './battle-plans.js';
import { improveCastle } from './fortifications.js';

const KEY='frontier-formations-v1-';
export const MAX_PLANS=12, MAX_CODE=16000;
function requirePlan(ok,reason='Invalid formation.'){
  if(!ok)throw Error(reason);
}
function title(name){
  requirePlan(typeof name==='string'&&name.trim()&&name.length<=32&&!/[\u0000-\u001F\u007F]/.test(name),'Enter a name of 1–32 characters.');
  return name.trim();
}

// Only portable orders cross this boundary. Combat history, treasury,
// faction tech, hero progress and all unknown fields stay out of the plan.
function normalize(raw){
  requirePlan(raw?.version===1&&FACTION.includes(raw.faction),'Choose a Castle Strike formation.');
  const {faction}=raw,name=title(raw.name),slots=Array(CAPACITY).fill(null);
  requirePlan(Array.isArray(raw.troops)&&raw.troops.length>0&&raw.troops.length<=CAPACITY,'Place at least one troop first.');
  const heroes=new Set();
  let engine=false;
  for(const p of raw.troops){
    requirePlan(p&&isSlot(p.slot)&&!slots[p.slot],'Invalid or repeated troop slot.');
    const d=enlisted(faction,p.id)&&CARDS[p.id];
    requirePlan(d,'A troop belongs to another faction.');
    requirePlan(!d.hero||!heroes.has(d.id)&&heroes.size<MAX_HEROES,'Up to '+MAX_HEROES+' different heroes per formation.');
    requirePlan(!d.legendary||!engine,'One siege legend per formation.');
    requirePlan(!d.camp||p.rank===1&&slots.filter(u=>u?.id===d.id).length<d.limit,d.name+': '+d.limit+' at most, without ranks.');
    if(d.hero)heroes.add(d.id);
    engine||=!!d.legendary;
    const troop={id:p.id,slot:p.slot,rank:p.rank};
    requirePlan(validTactic(p.tactic),'Choose a valid battle order.');
    if(p.tactic)troop.tactic=p.tactic;
    requirePlan(validKit(p.id,p.siegeKit),'Choose a valid siege loadout.');
    if(p.siegeKit)troop.siegeKit=p.siegeKit;
    if(p.branch!==undefined)troop.branch=p.branch;
    requirePlan([1,2,3].includes(troop.rank)&&(!d.legendary||troop.rank===1)&&validPath(troop)&&
      (troop.rank!==3||troop.branch),'Choose a valid path for each Rank III troop.');
    if(p.point!==undefined){
      requirePlan(p.point&&typeof p.point==='object','Invalid troop position.');
      troop.point={x:p.point.x,z:p.point.z};
    }
    requirePlan(fits(slots,pointOf(troop.slot,troop),-1,troop.id),'Troops overlap or fall outside the formation.');
    slots[troop.slot]=troop;
  }
  const troops=deploymentOrder(slots).map(i=>slots[i]).filter(Boolean);
  troops.sort((a,b)=>unlock(CARDS[a.id])-unlock(CARDS[b.id]));
  return {version:1,faction,name,troops};
}
export function captureFormation(leader,name){
  return normalize({version:1,faction:leader.faction,name,
    troops:leader.slots.flatMap((u,slot)=>u?[{...u,slot}]:[])});
}
export function parseFormation(text){
  requirePlan(typeof text==='string'&&text.length<=MAX_CODE,'Formation code is too large.');
  let raw;
  try{raw=JSON.parse(text);}catch{throw Error('Paste the entire exported formation code.');}
  return normalize(raw);
}
export function savedFormations(faction,storage=localStorage){
  requirePlan(FACTION.includes(faction));
  const raw=storage.getItem(KEY+faction);
  if(raw===null)return [];
  const list=JSON.parse(raw);
  requirePlan(Array.isArray(list)&&list.length<=MAX_PLANS&&list.every(p=>p?.faction===faction));
  return list.map(normalize);
}
export function storeFormation(raw,replace=false,storage=localStorage){
  const plan=normalize(raw),list=savedFormations(plan.faction,storage);
  const index=list.findIndex(p=>p.name.toLowerCase()===plan.name.toLowerCase());
  if(index>=0&&!replace)return false;
  requirePlan(index>=0||list.length<MAX_PLANS,'All 12 spaces are occupied. Delete a formation or reuse a name.');
  list[index>=0?index:list.length]=plan;
  storage.setItem(KEY+plan.faction,JSON.stringify(list));
  return true;
}
export function deleteFormation(plan,storage=localStorage){
  const list=savedFormations(plan.faction,storage);
  const index=list.findIndex(p=>JSON.stringify(p)===JSON.stringify(plan));
  requirePlan(index>=0,'This formation changed. Reopen the library.');
  list.splice(index,1);
  storage.setItem(KEY+plan.faction,JSON.stringify(list));
}
export function formationCost(plan,muster){
  return plan.troops.reduce((c,p)=>({
    gold:c.gold+valueOf(p,muster)-(CARDS[p.id].hero?CARDS[p.id].cost:0),
    lumber:c.lumber+(CARDS[p.id].hero?0:lumberPrice(p.id,muster)),keep:Math.max(c.keep,CARDS[p.id].hero?1:unlock(cardsOf(muster)[p.id])),
  }),{gold:0,lumber:0,keep:1});
}

export function validLibrary(m){
  try{
    if(m.practice!==undefined){
      requirePlan(m.frontier&&m.teamSize===1&&m.campaign===undefined&&m.humans.length===2&&
        m.humans.includes(3)&&title(m.practice)===m.practice);
    }
    if(m.blueprint!==undefined){
      requirePlan(m.frontier&&(m.humans.length===1||m.practice)&&typeof m.blueprint?.paused==='boolean');
      const plan=normalize(m.blueprint.plan);
      requirePlan(m.battlePlans||!plan.troops.some(p=>p.tactic));
      requirePlan(plan.faction===m.leaders[0].faction);
      m.blueprint={plan,paused:m.blueprint.paused};
    }
    return true;
  }catch{return false;}
}
export function queueFormation(s,raw){
  const m=s.muster,plan=normalize(raw);
  requirePlan(m.frontier&&s.status==='playing'&&(m.humans.length===1||m.practice),'Use a local battle to rebuild.');
  requirePlan(m.leaders[0].faction===plan.faction,'This army belongs to another faction.');
  requirePlan(m.battlePlans||!plan.troops.some(p=>p.tactic),'Start a new Frontier game to use battle orders.');
    requirePlan(m.strongholds||m.direct||!plan.troops.some(p=>p.siegeKit),'Start a new Frontier game to use siege equipment.');
  requirePlan(m.direct||!plan.troops.some(p=>CARDS[p.id].camp),'Mercenaries need a new battle.');
  m.blueprint={plan,paused:false};
}

// Reuse existing recruits and service records. A free placement can be
// stored in any slot, so match on actual position before planning moves.
const same=(a,b)=>Math.abs(a.x-b.x)<1e-7&&Math.abs(a.z-b.z)<1e-7;
function nextOrder(l,plan,draft){
  const slots=l.slots,remaining=new Set(slots.flatMap((p,j)=>p?[j]:[]));
  const targets=plan.troops.map(p=>({p,point:pointOf(p.slot,p)}));
  for(const exact of [true,false])for(const t of targets){
    if(t.slot!==undefined)continue;
    for(const j of remaining){
      const u=slots[j];
      if(u.id!==t.p.id||u.branch&&t.p.branch&&u.branch!==t.p.branch)continue;
      if(exact&&!same(pointOf(j,u),t.point))continue;
      t.slot=j;remaining.delete(j);break;
    }
  }
  const moves=targets.filter(t=>t.slot!==undefined&&!same(pointOf(t.slot,slots[t.slot]),t.point));
  for(const {slot,p,point} of moves){
    if(fits(slots,point,slot,p.id))return {type:'move',slot,to:slot,point};
    const swap=moves.find(t=>same(pointOf(t.slot,slots[t.slot]),point));
    if(swap&&canSwap(slots,slot,swap.slot))return {type:'move',slot,to:swap.slot};
  }
  const missing=targets.filter(t=>t.slot===undefined);
  // A formation code must never lock in a permanent choice on the player's behalf.
  const heroes=draft?missing.filter(t=>CARDS[t.p.id].hero):[],hero=heroes[0];
  if(heroes.some(t=>heroBearer(l,t.p.id)))return {blocked:'Clear a space for your hero.'};
  if(heroesOf(l).length+heroes.length>(isDirect(l)?MAX_HEROES:1))return {blocked:'This army uses a different hero.'};
  if(hero&&missing.length===heroes.length)return {blocked:'Choose '+CARDS[hero.p.id].name+' from the hero card, then resume.'};
  if(moves.length||missing.some(t=>!fits(slots,t.point,-1,t.p.id)))return {blocked:'Move the blocking troop, then resume.'};
  if(missing.length){
    const cards=cardsOf(l),wanted=missing.filter(t=>!heroes.includes(t));
    // Fill what this Keep allows before waiting for the next one.
    const {p,point}=isDirect(l)&&wanted.find(t=>unlock(cards[t.p.id])<=l.keep)||wanted[0];
    if(population(l)>=populationLimit(l)){
      if(l.houses>=MAX_HOUSES)return {blocked:'Population full. Free a place, then resume.'};
      return {type:'house'};
    }
    if(unlock(cards[p.id])>l.keep)return {type:'keep'};
    const slot=slots[p.slot]?slots.indexOf(null):p.slot;
    const cmd={type:'recruit',id:p.id,slot};
    if(p.siegeKit&&!isDirect(l))cmd.siegeKit=p.siegeKit;
    if(p.point||slot!==p.slot)cmd.point=point;
    return cmd;
  }
  for(const {p,slot} of targets){
    const u=slots[slot];
    if(u.tactic!==p.tactic)return {type:'tactic',slot,id:p.tactic||'standard'};
    if(u.siegeKit!==p.siegeKit)return {type:'refit',slot,id:p.siegeKit||'standard'};
    if(u.rank<p.rank||p.branch&&!u.branch){
      return {type:'upgrade',slot,...(u.rank>=2?{branch:p.branch}:{})};
    }
  }
  return null;
}
const waiting=new WeakMap();
export function buildStatus(m){
  const q=m.blueprint;
  if(!q)return '';
  if(q.paused)return 'Paused';
  const cmd=waiting.get(q)?.command;
  if(!cmd)return 'Building';
  if(cmd.type==='recruit')return CARDS[cmd.id].name;
  return {upgrade:'Promotion',house:'House',keep:'Keep upgrade',move:'Repositioning',refit:'Siege refit',tactic:'Battle order'}[cmd.type];
}

// The tick boundary is shared with manual orders. Only the successful
// ordinary commands enter replay, never a local plan or a storage key.
export function advanceFormation(m,issue){
  const q=m.blueprint;
  if(!q||q.paused)return;
  for(let i=0;i<8;i++){
    const prior=waiting.get(q),last=m.log.at(-1);
    if(prior&&prior.last===last&&prior.gold===m.leaders[0].gold&&prior.lumber===m.leaders[0].lumber)return;
    const command=prior?.command&&prior.last===last?prior.command:nextOrder(m.leaders[0],q.plan,m.heroDraft);
    if(!command){delete m.blueprint;return;}
    if(command.blocked){
      q.paused=true;
      waiting.set(q,{message:command.blocked});
      return;
    }
    const result=issue(command);
    waiting.delete(q);
    if(!result.ok){
      const {gold,lumber}=m.leaders[0];
      waiting.set(q,{command,last,gold,lumber,message:result.message});
      return;
    }
  }
}
export const buildMessage=m=>waiting.get(m.blueprint)?.message||'';

export function practiceBattle(teams,faction,raw){
  const plan=normalize(raw);
  const g=teams({faction,frontier:true,direct:true,teamSize:1,opponentFaction:plan.faction,humans:[0,3],evolution:false,battlePlans:true});
  const s=g.state,m=s.muster,{gold,lumber}=formationCost(plan,m);
  m.practice=plan.name;
  for(const seat of [0,3]){
    const l=m.leaders[seat];
    if(!m.direct)l.houses=MAX_HOUSES;
    else giveCrystals(l,plan.troops.reduce((n,p)=>n+(CARDS[p.id].crystals||0),1000));
    l.keep=3;
    if(l.goldV2)l.tradition=TRADITIONS[l.faction][0].id;
    improveCastle(s,seat?'enemy':'player',3);
    l.gold=Math.max(gold+PEASANT_COST,300);
    if(!m.direct)l.lumber=Math.max(lumber,100);
  }
  s.gold=s.enemy.gold=m.leaders[0].gold;
  const buy=cmd=>{
    const result=g.command(cmd,3);
    requirePlan(result.ok,result.message);
  };
  for(const p of plan.troops){
    buy({type:CARDS[p.id].hero?'hero':'recruit',slot:p.slot,id:p.id,point:p.point,...(p.siegeKit&&!m.direct?{siegeKit:p.siegeKit}:{})});
    if(p.tactic)buy({type:'tactic',slot:p.slot,id:p.tactic});
    if(p.rank>1)buy({type:'upgrade',slot:p.slot});
    if(p.rank>2)buy({type:'upgrade',slot:p.slot,branch:p.branch});
  }
  return g;
}
