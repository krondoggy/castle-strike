import { heroBearer } from './hero-roster.js';
import { CARDS, cardsOf } from './armies.js';
import { isDirect, guaranteedGold } from './direct.js';
import { loadBonus } from './traditions.js';
import { estate, CAPACITY } from './board.js';

export const FRONTIER_KEY='castle-strike-frontier-v1';
export const HOUSE_SIZE=10, MAX_HOUSES=CAPACITY/HOUSE_SIZE;
export const HOUSE_COST=Object.freeze({gold:100,lumber:50});
export const PEASANT_COST=75, STARTING_CREW=0, MAX_CREW=CAPACITY;
// Deployed troops, summons and promotions never consume a second slot.
export const population=l=>l.peasants.length+l.slots.reduce((n,p)=>p&&!heroBearer(l,p.id)?n+1:n,0);
// Direct Strike has no houses. Only the space on the board limits an army.
export const populationLimit=l=>isDirect(l)?CAPACITY:l.houses*HOUSE_SIZE;
export function populationMessage(l){
  if(isDirect(l))return 'Your formation is full. Sell a troop to make room.';
  if(l.houses<MAX_HOUSES)return 'Population full. Build a house for '+HOUSE_SIZE+' more places.';
  const resident=!l.peasants.length?'a troop':l.peasants.length===MAX_CREW?'a peasant':'a troop or peasant';
  return 'Population full. Dismiss '+resident+' to free a place.';
}
const LEGACY_CREW=4;
// Protect the first hire until a whole house of troops can fund it by sale.
// An army with no workers can then spend its last gold on the final slot.
export const spendableGold=l=>!isDirect(l)&&l.peasants?.length===0&&population(l)<HOUSE_SIZE
  ?Math.max(0,l.gold-PEASANT_COST):l.gold;
// Distance is in centimetres and time in tenths of a second.
const WALK=50, HAUL=44, WORK=30;
// A miner pays back the hire in four loads. An opening pair can add a
// third troop before the second 2v2 or 3v3 turn without holding the bridge.
export const YIELD={gold:20,lumber:12};
const jobs=['gold','lumber'];
export const KEEP_WOOD=[0,50,100];
export const INDUSTRY_BONUS=3;
const improvements={
  gold:[{gold:70,lumber:30},{gold:180,lumber:100},{gold:270,lumber:160}],
  lumber:[{gold:50,lumber:25},{gold:100,lumber:60},{gold:145,lumber:95}],
};
export const loadSize=(l,job)=>YIELD[job]+INDUSTRY_BONUS*(l.industry?.[job]??0)+loadBonus(l,job);
export const industryCost=(l,job)=>jobs.includes(job)?improvements[job][l.industry[job]]??null:null;

// Recruits use only gold. Old Frontier saves and their seed-based replays
// need the former prices so that past purchases and AI orders still match.
export function lumberPrice(id,muster){
  if(!muster?.frontier||muster.laneTraining)return 0;
  if(CARDS[id].legendary)return 130;
  const {role,cost}=CARDS[id];
  const share=role==='siege' ? .55 : role==='ranged' ? .4 : role==='frontline' ? .2 : .3;
  return Math.round(cost*share/5)*5;
}
export const opening=s=>s.muster?.timedStart===true&&s.wave===0;
export const beforeMarch=s=>s.status==='preparation'||opening(s);
export const lumberRefund=(s,p)=>Math.floor(lumberPrice(p.id,s.muster)*(beforeMarch(s)?1:.75));
export const workers=(leader,job)=>leader.peasants.filter(p=>p.job===job).length;
// Assign permanent tracks by crew index, so moving a worker to another job
// never slides everyone else sideways. Tracks end at the keep's loading apron.
function track(job,i){
  const mining=job==='gold',site=mining?estate.mine0:estate.mine1;
  const d=mining?-1:1, row=[0,-2,1,2,-1][i%5],rear=i>=5;
  let start,end;
  if(i<10){
    // Preserve the original routes, including partial loads in older saves.
    start={x:estate.hall.x-5-(rear?1.9:0),z:d*(3.1+row*1.15)};
    const stops=mining?[4.45,-3.1,3.1,-1.8,1.9,-3.6,2.6,-2.5,4,-4.2]
      :[4.8,4.8,6.5,5.8,5.7,5,6.6,5.4,6.9,6.1];
    end={x:site.x+stops[i],z:site.z+(mining?3.9:0)+d*row*1.35};
  }else{
    // Stagger additional crews in eight lanes behind the original apron.
    // Each worker gets a permanent stop on both roads, even after a transfer.
    const lane=(i-10)%8,bank=Math.floor((i-10)/8);
    start={x:estate.hall.x-8.3-1.18*bank,z:d*(.65+1.08*lane)};
    end={x:site.x+(mining?1.1:5.4)-1.4*bank-.12*lane,
      z:site.z+(mining?10.6:-6.5)+d*1.18*lane};
  }
  const length=Math.round(100*Math.hypot(end.x-start.x,end.z-start.z));
  const ticks=Math.ceil(length/WALK)+WORK+Math.ceil(length/HAUL);
  return {start,end,length,ticks};
}
const tracks=Object.fromEntries(jobs.map(job=>[job,Array.from({length:MAX_CREW},(_,i)=>track(job,i))]));
export const loaded=p=>p.work===WORK;
export const tripTicks=(job,i)=>tracks[job][i].ticks;
export function remaining(p,i){
  const {length}=tracks[p.site][i];
  return loaded(p)?Math.ceil(p.distance/HAUL):
    Math.ceil((length-p.distance)/WALK)+WORK-p.work+Math.ceil(length/HAUL);
}
function production(l,job,ticks){
  const amount=loadSize(l,job);
  return Math.round(l.peasants.reduce((sum,p,i)=>sum+(p.job===job?amount*ticks/tripTicks(job,i):0),0));
}
export const output=(l,job)=>production(l,job,100);
export const perMinute=(l,job)=>production(l,job,600);
// Orders made after the deployment tick can only affect the following march.
// Finish each current route before counting any trips to a newly assigned site.
export function forecast(l,ticks,now=0){
  // Flat income and mines are certain. The bridge can still change hands.
  if(isDirect(l)){
    const left=Math.max(0,Math.ceil(ticks)-1);
    return {gold:guaranteedGold(l,now,left),lumber:0};
  }
  const totals={gold:0,lumber:0};
  const loads={gold:loadSize(l,'gold'),lumber:loadSize(l,'lumber')};
  l.peasants.forEach((p,i)=>{
    const left=Math.ceil(ticks)-1-remaining(p,i);
    if(left<0)return;
    totals[p.site]+=loads[p.site];
    totals[p.job]+=Math.floor(left/tripTicks(p.job,i))*loads[p.job];
  });
  return totals;
}
// Count only guaranteed deliveries strictly before this commander's march.
// The first affordable tick is shared by the card countdown and tap hint.
export function recruitTicks(l,id,turnTicks,pending,muster){
  const gold=cardsOf(l)[id].cost-spendableGold(l),lumber=lumberPrice(id,muster)-l.lumber;
  if(gold<=0&&lumber<=0)return 0;
  pending??=forecast(l,turnTicks,muster?.tick);
  if(gold>pending.gold||lumber>pending.lumber)return Infinity;
  const enough=ticks=>{
    const stock=forecast(l,ticks,muster?.tick);
    return stock.gold>=gold&&stock.lumber>=lumber;
  };
  let lo=1,hi=turnTicks-1;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(enough(mid+1))hi=mid;
    else lo=mid+1;
  }
  return lo;
}
export function recruitWait(l,id,turnTicks,muster){
  const gold=cardsOf(l)[id].cost-spendableGold(l),lumber=lumberPrice(id,muster)-l.lumber;
  if(gold<=0&&lumber<=0)return '';
  const need='Need '+[gold>0&&gold+' gold',lumber>0&&lumber+' lumber'].filter(Boolean).join(' and ')+'. ';
  if(!l.peasants.length&&!isDirect(l))return need+'Hire a peasant at the keep.';
  const pending=forecast(l,turnTicks,muster?.tick),due=recruitTicks(l,id,turnTicks,pending,muster);
  if(Number.isFinite(due))return need+(isDirect(l)?'Income covers it in ':'Deliveries cover it in ')+Math.ceil(due/10)+'s.';
  if(isDirect(l))return need+'Income alone won’t cover it before this march.';
  // A worker re-assigned in transit will still bring home the old load.
  if(gold>pending.gold&&!workers(l,'gold'))return need+'Assign a miner.';
  if(lumber>pending.lumber&&!workers(l,'lumber'))return need+'Assign a woodcutter.';
  return need+'Deliveries alone won’t cover this march.';
}
export function workerPose(p,i,partial=0){
  const {start,end,length}=tracks[p.site][i];
  const returning=loaded(p),working=!returning&&p.distance===length;
  // A negative online presentation offset only applies on a moving leg.
  const f=working?1:Math.max(0,Math.min(1,(p.distance+partial*(returning?-HAUL:WALK))/length));
  const dx=end.x-start.x,dz=end.z-start.z;
  return {x:start.x+dx*f,z:start.z+dz*f,heading:Math.atan2(dx,dz)+(returning?Math.PI:0),
    returning,working,mining:p.site==='gold'};
}
// Under Direct Strike rules the miners are only scenery. Derive their steps
// from the clock so they never enter a save.
export function townCrew(l,tick){
  if(!isDirect(l))return l.peasants;
  return Array.from({length:l.goldMines*4},(_,i)=>{
    const {length,ticks}=tracks.gold[i],out=Math.ceil(length/WALK),t=(tick+i*53)%ticks;
    const home=t-out-WORK;
    return {job:'gold',site:'gold',work:Math.max(0,Math.min(WORK,t-out)),
      distance:home>0?Math.max(0,length-home*HAUL):Math.min(length,t*WALK)};
  });
}
// Buildings to draw in town. The village grows with the realm.
export const townHouses=l=>isDirect(l)?1+2*(l.keep-1)+l.goldMines:l.houses;
export const townIndustry=(l,job)=>isDirect(l)?(job==='gold'?Math.min(3,l.goldMines):0):l.industry?.[job];
const newWorker=job=>({job,site:job,distance:0,work:0});
export function foundKeep(leader){
  leader.houses=1;
  leader.lumber=100;
  leader.industry={gold:0,lumber:0};
  leader.startingCrew=STARTING_CREW;
  leader.peasants=[];
}
// Preserve fractional progress in saves from the original 10-second loop.
export function migrateCrew(l,tick){
  // Existing matches keep their four original workers. They were never
  // purchased, so undoing hires cannot turn them into gold.
  if(l.startingCrew===undefined)l.startingCrew=LEGACY_CREW;
  if(l.industry===undefined)l.industry={gold:0,lumber:0};
  if(!Array.isArray(l.peasants)||l.peasants.length>MAX_CREW)return;
  if(l.houses===undefined)l.houses=Math.max(1,Math.ceil(population(l)/HOUSE_SIZE));
  l.peasants.forEach((p,i)=>{
    if(!p||!jobs.includes(p.job)||p.site!==undefined||!Number.isInteger(p.since)||p.since<0||p.since>tick)return;
    const steps=Math.floor((tick-p.since)%100*tripTicks(p.job,i)/100);
    const worker=l.peasants[i]=newWorker(p.job);
    for(let j=0;j<steps;j++)advance(worker,i);
  });
}
// Staffing and formation changes can shrink a bonus after the last drop.
// Validate the deposit at its possible historical rate, not the next trip's.
function maxDeposit(l,j){
  const bonus=l.tradition==='pilgrims'?4:l.tradition==='roots'&&j==='gold'?2:loadBonus(l,j);
  const load=YIELD[j]+INDUSTRY_BONUS*l.industry[j]+bonus;
  const legacy=l.startingCrew?(j==='gold'?26:24)+6*l.industry[j]:0;
  return populationLimit(l)*Math.max(legacy,load);
}
export function validKeep(l,tick){
  const drop=l.delivery;
  return Number.isInteger(l.houses)&&l.houses>=1&&l.houses<=MAX_HOUSES&&
    Number.isInteger(l.lumber)&&l.lumber>=0&&l.lumber<=99999&&l.mines.every(n=>n===0)&&
    l.industry&&typeof l.industry==='object'&&!Array.isArray(l.industry)&&Object.keys(l.industry).length===jobs.length&&
    jobs.every(j=>Number.isInteger(l.industry[j])&&l.industry[j]>=0&&l.industry[j]<=l.keep)&&
    (drop===undefined||drop&&Number.isInteger(drop.tick)&&drop.tick>0&&drop.tick<=tick&&
      jobs.every(j=>Number.isInteger(drop[j])&&drop[j]>=0&&drop[j]<=maxDeposit(l,j)))&&
    Number.isInteger(l.startingCrew)&&l.startingCrew>=STARTING_CREW&&l.startingCrew<=LEGACY_CREW&&
    Array.isArray(l.peasants)&&l.peasants.length>=l.startingCrew&&population(l)<=populationLimit(l)&&
    l.peasants.every((p,i)=>{
      if(!p||!jobs.includes(p.job)||!jobs.includes(p.site)||p.since!==undefined||
        (p.delivered!==undefined&&p.delivered!==true))return false;
      const {length}=tracks[p.site][i];
      return Number.isInteger(p.distance)&&p.distance>=0&&p.distance<=length&&
        Number.isInteger(p.work)&&p.work>=0&&p.work<=WORK&&
        (!p.work||p.distance===length||loaded(p)&&p.distance>0)&&
        (tick>0||p.distance===0)&&(p.distance>0||p.job===p.site);
    });
}

export const refundableHire=l=>l.peasants.length>l.startingCrew&&!l.peasants.at(-1).delivered;
export function dismissLimit(l,preparing,saleValue){
  const crew=l.peasants;
  if(!crew.length)return 0;
  // Never discard a refundable hire as part of a larger dismissal.
  if(preparing){
    for(let i=crew.length-1;i>=l.startingCrew;i--){
      if(!crew[i].delivered)return crew.length-1-i;
    }
  }
  // A commander without bridge income needs a way to restart production.
  let gold=l.gold;
  if(gold<PEASANT_COST&&saleValue){
    for(const p of l.slots)if(p){
      gold+=saleValue(p);
      if(gold>=PEASANT_COST)break;
    }
  }
  return gold>=PEASANT_COST?crew.length:crew.length-1;
}
export const canDismissPeasant=(l,preparing,saleValue)=>dismissLimit(l,preparing,saleValue)>0;
export function manageCrew(l,cmd,preparing,pay,saleValue){
  const {type,job}=cmd,crew=l.peasants;
  const fail=message=>({ok:false,message});
  if(type==='refundPeasant'){
    if(!preparing||!refundableHire(l))return fail('Refund a new hire before their first delivery and the first wave.');
    crew.pop();pay(-PEASANT_COST);
    return {ok:true,message:'Peasant refunded'};
  }
  if(type==='dismissPeasant'){
    const count=cmd.count===undefined?1:cmd.count;
    if(!Number.isInteger(count)||count<1||count>crew.length)return fail('Choose how many peasants to dismiss.');
    const limit=dismissLimit(l,preparing,saleValue);
    if(count>limit){
      if(preparing&&refundableHire(l))return fail('Undo your new hires for a refund first.');
      return fail(limit?'You can dismiss up to '+limit+' right now.':'Keep one peasant until you can afford to hire another.');
    }
    crew.splice(-count);
    // Old saves include up to four free workers. Only new hires are refundable.
    if(crew.length<l.startingCrew){
      l.startingCrew=crew.length;
      // Discard an obsolete, oversized delivery notification from the old economy.
      if(!l.startingCrew&&l.delivery&&jobs.some(j=>l.delivery[j]>maxDeposit(l,j)))delete l.delivery;
    }
    return {ok:true,message:count===1?'Peasant dismissed. One place freed.':count+' peasants dismissed. '+count+' places freed.'};
  }
  if(!jobs.includes(job))return fail('Choose a gold mine or forest.');
  if(type==='hire'){
    if(population(l)>=populationLimit(l))return fail(populationMessage(l));
    if(l.gold<PEASANT_COST)return fail('Need '+(PEASANT_COST-l.gold)+' more gold.');
    pay(PEASANT_COST);
    crew.push(newWorker(job));
  }else{
    if(!crew.length)return fail('Hire a peasant at the keep first.');
    // Prefer canceling an outstanding transfer, then a worker at the keep
    // or the one who will get home first. Never change cargo mid-trip.
    let p=null,best=Infinity;
    crew.forEach((worker,i)=>{
      if(worker.job===job)return;
      const wait=worker.site===job?-1:worker.distance===0?0:remaining(worker,i);
      if(wait<best){p=worker;best=wait;}
    });
    if(!p)return fail('Everyone is already working here.');
    p.job=job;
    if(!p.distance)p.site=job;
    if(p.site!==job)return {ok:true,message:'Switching to '+job+' after delivery'};
  }
  return {ok:true,message:(type==='hire'?'New peasant':'Peasant')+' sent to the '+(job==='gold'?'mines':'forest')};
}

function advance(p,i){
  const {length}=tracks[p.site][i];
  if(loaded(p)){
    p.distance=Math.max(0,p.distance-HAUL);
    if(p.distance===0){
      const delivered=p.site;
      p.work=0;p.site=p.job;
      return delivered;
    }
  }else if(p.distance<length){
    p.distance=Math.min(length,p.distance+WALK);
  }else p.work++;
}

export function gather(l,tick){
  let gold=0,lumber=0;
  for(let i=0;i<l.peasants.length;i++){
    const resource=advance(l.peasants[i],i);
    if(resource)l.peasants[i].delivered=true;
    if(resource==='gold')gold++;
    if(resource==='lumber')lumber++;
  }
  if(gold||lumber){
    gold=Math.min(99999-l.gold,gold*loadSize(l,'gold'));
    lumber=Math.min(99999-l.lumber,lumber*loadSize(l,'lumber'));
    l.lumber+=lumber;
    l.delivery={tick,gold,lumber};
  }
  return gold;
}

// Buy two miners, field a first troop, then alternate hires with recruits.
// The first woodcutter can wait until the commander has a source of gold.
export function crewOrder(l,count,easy,hard){
  const size=l.peasants.length;
  const target=Math.min(easy?8:Math.floor(MAX_CREW/2),2+count+(count&&hard?1:0));
  const wood=workers(l,'lumber');
  const need=!count||size<2?0:l.lumber<65?Math.ceil(size/3):l.lumber>200?1:Math.max(1,Math.floor(size/3));
  if(size&&wood===size)return {type:'assign',job:'gold'};
  if(size+count>=populationLimit(l)&&l.houses<MAX_HOUSES){
    if(size>1&&!wood&&l.lumber<HOUSE_COST.lumber)return {type:'assign',job:'lumber'};
    return {type:'house'};
  }
  if(size<target&&size+count<populationLimit(l))return {type:'hire',job:wood<need?'lumber':'gold'};
  if(wood!==need)return {type:'assign',job:wood<need?'lumber':'gold'};

  // Get a fighting line out before improving the supply chain. Alternate
  // investments with recruits and let the keep gate each successive rank.
  for(const job of jobs){
    const rank=l.industry[job];
    if(rank>=l.keep||count<(job==='gold'?3:5)+rank*3)continue;
    return {type:'industry',job};
  }
}
