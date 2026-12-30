import { cardsOf, enlisted } from './armies.js';
import { forgeLevel } from './forge.js';
import { veteran } from './veterans.js';
import { output } from './frontier.js';

const stats=()=>({damage:0,healing:0,taken:0,blocked:0,kills:0,losses:0});
export const impact=t=>t.damage+t.healing+(t.taken+t.blocked)*.5;
// Prices depend on the match rules, so pass its commander or muster.
export const valueOf=(p,rules)=>{
  const {cost}=cardsOf(rules)[p.id];
  return cost*(p.rank===3?2:1)+(p.rank>=2?Math.ceil(cost*.7):0);
};
export function armyInfo(l){
  return {value:l.slots.reduce((n,p)=>n+(p?valueOf(p,l):0),l.heroReserve?valueOf(l.heroReserve,l):0),
    ...(l.peasants?{lumber:output(l,'lumber')}:{}),
    keep:l.keep,armory:forgeLevel(l.forge),academy:Object.values(l.skills).reduce((n,v)=>n+v,0),
    veterans:l.slots.filter(p=>p?.branch).length};
}
const sourceId=id=>id?.replace(/-(special|ultimate|lesson[1-3]|lane[qwe])$/,'');
const own=(dict,id)=>Object.hasOwn(dict,id)?dict[id]:null;
export const fighterRecord=(s,id)=>own(s.muster.ledger.sources,id);

// One pair of cumulative samples per horn. Troops from several marches
// fight together, so the interval measures everything on the road.
export function waveTotals(s){
  const m=s.muster,pair=(s.wave-1+(m.turn||0))%m.teamSize;
  return [0,3].map(start=>{
    const total={damage:0,healing:0,absorbed:0,kills:0};
    for(let i=start;i<start+m.teamSize;i++){
      const r=m.ledger.rows[i];
      total.damage+=r.damage;total.healing+=r.healing;
      total.absorbed+=r.taken+r.blocked;total.kills+=r.kills;
    }
    const troops=m.leaders[start+pair]?.lastMarch?.troops||[];
    return {...total,sent:troops.length,value:troops.reduce((n,p)=>n+valueOf(p,m),0)};
  });
}

// The simulation's telemetry has a short rolling window. Keep exact cumulative
// totals here, but retain individual fighters only while they can still act.
export function createLedger(s){
  const m=s.muster;
  const ledger=m.ledger??={since:s.time,sources:{},timeline:[],rows:m.leaders.map(()=>({
    ...stats(),spent:0,earned:0,units:{},march:null,
  }))};
  const {sources,rows,timeline}=ledger;
  const recruits=new Map();
  for(const l of m.leaders)for(const p of [...l.slots,l.heroReserve])if(p?.service)recruits.set(p.service.tag,p.service);
  function deploy(u,p){
    if(p){
      if(m.frontier){
        const unit=rows[u.commander].units[u.unitId]??=stats();
        unit.deployed=(unit.deployed||0)+1;
      }
      p.service??={...stats(),tag:u.id,marches:0};
      p.service.marches++;
      recruits.set(p.service.tag,p.service);
    }
    sources[u.id]={...stats(),i:u.commander,unitId:u.unitId,branch:u.branch||0,tag:p?.service.tag||null};
    if(u.tradition==='rage')sources[u.id].rage=true;
  }
  // On an older save, give existing fighters their own history from now on.
  // Their original recruit could have moved or been sold before this update.
  for(const u of s.units)if(!own(sources,u.id))deploy(u);
  // Keep hero spells separate from the four Academy sequence counters.
  function cast(u,tier){
    const unit=own(sources,u.id);
    if(!unit)return;
    const row=rows[unit.i],kind=row.units[unit.unitId]??=stats();
    for(const record of [unit,kind,row,recruits.get(unit.tag)]){
      if(!record)continue;
      if(tier==='ultimate')record.ultimates=(record.ultimates||0)+1;
      else if(typeof tier==='string')(record.heroCasts??={q:0,w:0,e:0})[tier]++;
      else (record.casts??=[0,0,0,0])[tier]++;
    }
  }
  function credit(id,key,amount){
    const unit=own(sources,sourceId(id));
    if(!unit)return; // castle and tower attacks belong to no individual commander
    const row=rows[unit.i],kind=row.units[unit.unitId]??=stats();
    unit[key]+=amount;
    row[key]+=amount;
    kind[key]+=amount;
    const record=recruits.get(unit.tag);
    if(record)record[key]+=amount;
  }
  function record(kind,source,target,n){
    if(kind==='shielding')credit(target.id,'blocked',n);
    if(kind==='healing')credit(source.id,'healing',n);
    if(kind==='damage'){
      credit(source.id,'damage',n);
      if(!target.kind)credit(target.id,'taken',n);
      else if(target.hp===0)timeline.push({time:s.time,team:target.team,kind:target.kind,wave:s.wave});
    }
  }
  function death(target,source){
    credit(source?.id,'kills',1);
    credit(target.id,'losses',1);
    return own(sources,sourceId(source?.id))?.i;
  }
  function cleanup(){
    // Credit a projectile or damage-over-time effect even after its owner dies.
    const needed=new Set(s.units.map(u=>u.id));
      for(const p of m.thickets||[])if(m.tick-p.born<=60)needed.add(p.id);
    for(const a of s.projectiles)needed.add(a.sourceId);
    for(const u of s.units)for(const status of u.poisons)needed.add(sourceId(status.sourceId));
    for(const id in sources)if(!needed.has(id))delete sources[id];
  }
  function wave(){
    const sides=waveTotals(s);
    timeline.push({time:s.time,wave:s.wave,west:sides[0].damage,east:sides[1].damage,sides,
      ...(m.breakTicks?{replayTick:m.tick+m.breakTicks}:{})});
  }
  function invest(i,id,amount){
    if(!m.frontier)return;
    const paid=rows[i].investment??={};
    paid[id]=Math.max(0,(paid[id]||0)+amount);
  }
  return {record,death,deploy,cleanup,wave,rows,cast,invest,
    dismiss(p){if(p.service)recruits.delete(p.service.tag);}};
}

const validNumber=v=>Number.isFinite(v)&&v>=0&&v<1e13;
const validStats=r=>r&&Object.keys(stats()).every(k=>validNumber(r[k]))&&
  (r.ultimates===undefined||Number.isInteger(r.ultimates)&&validNumber(r.ultimates))&&
  (r.heroCasts===undefined||r.heroCasts&&['q','w','e'].every(k=>Number.isInteger(r.heroCasts[k])&&validNumber(r.heroCasts[k])))&&
  (r.casts===undefined||Array.isArray(r.casts)&&r.casts.length===4&&r.casts.every(n=>Number.isInteger(n)&&validNumber(n)));
export function validateLedger(s,check){
  const {leaders,ledger}=s.muster;
  if(ledger===undefined)return;
  check(ledger&&validNumber(ledger.since)&&ledger.since<=s.time&&Array.isArray(ledger.rows)&&ledger.rows.length===6);
  const owns=(i,id)=>enlisted(leaders[i]?.faction,id,s.muster.direct);
  for(const [i,r] of ledger.rows.entries()){
    check(validStats(r)&&validNumber(r.earned)&&validNumber(r.spent)&&r.units&&typeof r.units==='object');
    for(const [id,v] of Object.entries(r.units))check(owns(i,id)&&validStats(v)&&
      (v.deployed===undefined||Number.isSafeInteger(v.deployed)&&v.deployed>=0));
    if(r.investment!==undefined)check(r.investment&&typeof r.investment==='object'&&!Array.isArray(r.investment)&&
      Object.entries(r.investment).every(([id,n])=>owns(i,id)&&validNumber(n)));
    check(r.march===null||r.march&&['keep','value','armory','academy','veterans','income'].every(k=>validNumber(r.march[k])));
    if(s.muster.frontier&&r.march)check(validNumber(r.march.lumber));
    for(const p of [...leaders[i].slots,leaders[i].heroReserve])if(p?.service)check(validStats(p.service)&&typeof p.service.tag==='string'&&validNumber(p.service.marches));
  }
  check(ledger.sources&&typeof ledger.sources==='object'&&Object.keys(ledger.sources).length<5000);
  for(const u of Object.values(ledger.sources)){
    check(validStats(u)&&Number.isInteger(u.i)&&owns(u.i,u.unitId)&&(!u.branch||veteran(u.unitId,u.branch)));
    check(u.rage===undefined||u.rage===true&&leaders[u.i].tradition==='rage');
  }
  check(Array.isArray(ledger.timeline)&&ledger.timeline.length<=s.wave+s.structures.length);
  for(const e of ledger.timeline)check(e&&validNumber(e.time)&&validNumber(e.wave)&&
    (e.replayTick===undefined||Number.isSafeInteger(e.replayTick)&&validNumber(e.replayTick))&&
    (e.sides===undefined||Array.isArray(e.sides)&&e.sides.length===2&&e.sides.every(row=>
      row&&['damage','healing','absorbed','kills','sent','value'].every(k=>validNumber(row[k]))))&&
    (e.kind?['tower','castle','gate'].includes(e.kind)&&['player','enemy'].includes(e.team):validNumber(e.west)&&validNumber(e.east)));
}
