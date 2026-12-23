import { CARDS, TROOPS, unlock } from './armies.js';
import { pointOf, fits, RANKS, FILES, fileOf, gridSlot } from './board.js';
import { forgeLevel, nextResearch } from './forge.js';
import { crewOrder, MAX_HOUSES, populationLimit, workers, lumberPrice, spendableGold, forecast } from './frontier.js';
import { counterFor, summarizeMarch, threatOrder } from './matchups.js';
import { MAX_SKILL } from './specials.js';
import { LEGEND } from '../src/legends.js';
import { aiTradition, TRADITIONS } from './traditions.js';

const styles=[
  {id:'aggressor',name:'Aggressor',description:'Presses the flanks with fast attackers.'},
  {id:'architect',name:'Architect',description:'Builds up the mines and races to siege weapons.'},
  {id:'tactician',name:'Tactician',description:'Trains counters to the troops it sees.'},
  {id:'guardian',name:'Guardian',description:'Puts a shield wall in front of healers and archers.'},
];
export const AI_ORDERS={
  attack:'Press the attack',guard:'Hold the line',counter:'Counter their army',siege:'Target the towers',
};
const intents={
  attack:{id:'attack',label:'Attacking',detail:'I’ll send attackers down the flanks.'},
  guard:{id:'guard',label:'Defending',detail:'I’ll reinforce the line with guards and support.'},
  counter:{id:'counter',label:'Countering',detail:'I’ll answer the troops we’ve spotted.'},
  siege:{id:'siege',label:'Siege',detail:'I’ll build toward a tower assault.'},
  economy:{id:'economy',label:'Building up',detail:'I’ll invest in workers and the Keep.'},
};
// The match seed is fixed; bot personalities survive saves and replays
// without consuming any of the shared simulation's random numbers.
export function commandStyle(s,i){
  const seed=s.muster.seed;
  return styles[((seed^(seed>>>10))+i%3+(i>=3?2:0))&3];
}
export const personality=(s,i)=>commandStyle(s,i).id;
const rankOfBot=(s,i,difficulty)=>difficulty==='easy'?-1:difficulty==='normal'?0:1+(i>=3?s.muster.edge||0:0);
const request=(s,i)=>{
  const order=s.muster.leaders[i].request;
  return order?.until>s.muster.tick&&Object.hasOwn(AI_ORDERS,order.id)?order.id:null;
};
const distant=i=>i<3?i+3:i-3;
const friendly=i=>i<3?'player':'enemy';
function objective(s,i,style,level){
  const order=request(s,i);
  if(order)return order;
  const team=friendly(i),dir=i<3?1:-1;
  if(level>=2&&s.units.some(u=>u.team!==team&&u.hp>0&&u.x*dir<-34))return 'guard';
  if(level>=3&&s.structures.some(b=>b.team!==team&&b.hp<b.maxHp*.55)&&s.control*dir>.6)return 'siege';
  if(style==='architect')return s.muster.leaders[i].keep===1?'economy':'siege';
  if(style==='tactician')return 'counter';
  if(style==='guardian')return 'guard';
  return 'attack';
}
export function strategy(s,i){
  const level=rankOfBot(s,i,i<3&&!s.muster.humans.some(j=>j>=3)?'normal':s.difficulty);
  return intents[objective(s,i,personality(s,i),level)];
}

// Reports are immutable after deployment. Weak keys let a new march or a
// rematch retire old summaries. Never read another commander's current slots.
const reports=new WeakMap();
function fieldReport(s,i,level,asked){
  const m=s.muster,l=m.leaders[i],team=friendly(i);
  let air=0,splash=0,mounted=0,ranged=0;
  for(const u of s.units)if(u.team!==team&&u.hp>0){
    const d=CARDS[u.unitId];
    if(d.role==='flying')air++;
    if(d.role==='siege'||d.targeting?.clusterHunter)splash++;
    if(d.role==='cavalry')mounted++;
    if(d.range>4)ranged++;
  }
  let response=null;
  if(level>=1||asked){
    const rival=distant(i);
    let score=0;
    for(let j=0;j<6;j++){
      if(j!==rival&&(!asked&&level<3||friendly(j)===team||j%3>=m.teamSize))continue;
      const {lastMarch:report,faction}=m.leaders[j];
      if(!report?.troops.length)continue;
      if(!reports.has(report))reports.set(report,summarizeMarch(report,faction));
      const groups=reports.get(report).groups;
      for(const g of groups)if(CARDS[g.id].role==='siege')splash+=g.count;
      const top=threatOrder(groups,l)[0],legend=groups.find(g=>CARDS[g.id].legendary);
      const group=level>=3&&legend?legend:top;
      const pressure=(j===rival?1.5:1)*(group.count+(group.tier||0)*.5+(group===legend?4:0));
      if(pressure>score){response=counterFor(group.id,l);score=pressure;}
    }
  }
  return {air,splash,mounted,ranged,response};
}

// Normal commanders learn the basic mining loop first. Stronger opponents
// use a third early miner and expand the crew ahead of expensive technology.
// Every decision, including a reassignment, goes through the normal shop.
function economy(l,n,level,style,goal){
  const size=l.peasants.length,wood=workers(l,'lumber');
  if(level<2&&n<4)return crewOrder(l,n,level<0,level>0);
  if(!size||wood===size)return size?{type:'assign',job:'gold'}:{type:'hire',job:'gold'};
  const room=populationLimit(l)-n-size;
  if(room===0&&l.houses<MAX_HOUSES){
    if(!wood&&size>1&&l.lumber<50)return {type:'assign',job:'lumber'};
    return {type:'house'};
  }
  const boom=style==='architect'&&goal!=='guard';
  const reserve=goal==='guard'||goal==='attack'?0:1;
  const initial=level>=2?3:2;
  const workerCap=level<0?8:Math.min(32,18+2*level+(boom?3:0));
  const extra=level>0?Math.ceil(level/2):0;
  const target=Math.min(workerCap,n===0?2:n===1?initial+(level>=2?1:0):
    level===0&&n===4?6:2+n+extra+(boom?2:0)+reserve);
  const demand=goal==='siege'||l.lumber<90||l.gold>350;
  const cutters=size<initial?0:l.lumber>450?Math.max(1,Math.floor(size/5)):
    Math.max(1,Math.round(size*(demand?.37:.27)));
  if(size<target&&room>0)return {type:'hire',job:wood<cutters?'lumber':'gold'};
  if(wood!==cutters)return {type:'assign',job:wood<cutters?'lumber':'gold'};
  // Reserve a combat force before upgrading industry. An Architect
  // breaks ground earlier and a Guardian stabilizes the front first.
  for(const job of ['gold','lumber']){
    const rank=l.industry[job],start=job==='gold'?3:5;
    if(rank>=l.keep||n<start+rank*4-(boom?1:0))continue;
    return {type:'industry',job};
  }
}
function countByRole(units){
  const roles={};
  for(const p of units){
    const role=CARDS[p.id].role;
    roles[role]=(roles[role]||0)+1;
  }
  return roles;
}
const plans={
  attack:['cavalry','ranged','frontline','siege','magic','cavalry','flying','support'],
  guard:['frontline','support','ranged','frontline','magic','siege','support','flying'],
  counter:['magic','frontline','ranged','cavalry','siege','support','flying','frontline'],
  siege:['siege','frontline','ranged','support','siege','magic','flying','frontline'],
};
const answers={
  alliance:'spearman',horde:'ironmaw',undead:'skeleton',grove:'oak',storm:'golem',oath:'templar',
};
function reinforcement(l,units,goal,level,field,asked){
  const roster=TROOPS[l.faction],n=units.length;
  const available=d=>d&&unlock(d)<=l.keep;
  const byRole=role=>roster.find(d=>d.role===role&&available(d));
  const guard=byRole('frontline'),bow=byRole('ranged');
  if(!n)return l.faction==='undead'?CARDS.skeleton:guard;
  if(n===1)return bow;
  const roles=countByRole(units);
  // A coordinated push commits the next available recruit to the request.
  // Cap support and siege so a long order still builds its own screen.
  if(asked==='attack'&&(roles.cavalry||0)<Math.ceil(n/3))return byRole('cavalry')||bow;
  if(asked==='guard'){
    if((roles.frontline||0)<Math.ceil(n*.45))return guard;
    if((roles.support||0)<Math.ceil(n/5))return byRole('support')||guard;
  }
  if(asked==='siege'&&l.keep>=2&&(roles.siege||0)<Math.ceil(n/4))return byRole('siege');
  if(level>=0&&field.air&&units.filter(p=>CARDS[p.id].canHitAir).length<=field.air)return bow;
  // Complete the second Pack Hunt pair before spreading out. A lone
  // rider on the opposite wing was charging an entire army unaided.
  if(!asked&&l.faction==='horde'&&n<4)return n===2?guard:bow;
  // Give Conduction an early caster against clustered ground troops.
  if(!asked&&l.faction==='storm'&&n===2&&!roles.magic)return byRole('magic');
  // A Firecaller gives the flankers haste once both packs are in place.
  if(!asked&&l.faction==='horde'&&l.keep===2&&n===4&&!roles.support)return CARDS.shaman;
  if((goal==='counter'||n%3===2||level>=4&&n%2===0)&&field.response){
    const answer=CARDS[field.response];
    if(available(answer)&&!answer.legendary&&units.filter(p=>p.id===answer.id).length<Math.ceil(n*.35))return answer;
  }
  if(level>=0&&field.mounted&&!units.some(p=>p.id===answers[l.faction])&&available(CARDS[answers[l.faction]]))return CARDS[answers[l.faction]];
  if(l.keep>1&&!roles.siege&&(goal==='siege'||n>=6))return byRole('siege');
  if(l.keep===3&&!roles.flying&&n>=10)return byRole('flying');
  if((roles.frontline||0)<n*(goal==='guard'?.35:.21)){
    return roster.filter(d=>d.role==='frontline'&&available(d)).at(-1);
  }
  if(goal==='counter'&&field.ranged>=2&&byRole('cavalry'))return byRole('cavalry');
  const plan=plans[goal]||plans.siege;
  for(let k=0;k<plan.length;k++){
    const role=plan[(n-2+k)%plan.length];
    const d=byRole(role);
    if(d&&(roles[role]||0)<Math.ceil(n*(role==='support'||role==='siege'?.2:.4)))return d;
  }
  return n%2?guard:bow;
}

// Prefer a particular file, but search every clear square if another unit
// occupies that space. Free placements in an old save keep their location.
function deployPoint(s,i,l,def,n,goal,level,field){
  const clan=l.faction==='horde';
  const flank=def.role==='cavalry'||goal==='attack'&&def.role==='flying';
  const spread=level>=2&&field.splash;
  const rowOrder=clan||flank?[0,9,1,8,2,7,3,6,4,5]:spread?[1,8,4,6,0,9,3,7,2,5]:
    goal==='guard'||l.faction==='oath'?[4,5,3,6,2,7,1,8,0,9]:[3,6,1,8,4,5,0,9,2,7];
  const start=clan&&n<12?Math.floor(n/2)%2:flank?n%2:Math.floor(n/2)%FILES;
  const rows=rowOrder.slice(start).concat(rowOrder.slice(0,start));
  if((s.muster.seed+i%3)&1)for(let j=0;j<rows.length;j++)rows[j]=FILES-1-rows[j];
  const close=def.range<4;
  if(l.faction==='alliance'&&!close&&def.role!=='flying'){
    const front=new Set();
    l.slots.forEach((p,j)=>{
      if(p&&CARDS[p.id].role==='frontline')front.add(fileOf(gridSlot(pointOf(j,p))));
    });
    rows.sort((a,b)=>Number(front.has(b))-Number(front.has(a)));
  }
  // Top tiers steer new siege engines toward the weaker tower line.
  if(level>=5&&def.role==='siege'&&!close){
    const health=[0,0];
    for(const b of s.structures)if(b.kind==='tower'&&b.team!==friendly(i))health[Number(b.z>0)]+=b.hp;
    if(health[0]!==health[1])rows.sort((a,b)=>health[0]<health[1]?a-b:b-a);
  }
  const ranks=close?[9,8,7,6,5,4,3,2,1,0]:def.range>13?[0,1,2,3,4,5,6,7,8,9]:
    def.role==='support'?[6,5,4,7,3,8,2,9,1,0]:[4,3,5,2,6,1,7,0,8,9];
  for(const col of ranks)for(const row of rows){
    const spot=row*RANKS+col;
    if(!fits(l.slots,pointOf(spot),-1,def.id))continue;
    return l.slots[spot]?{slot:l.slots.indexOf(null),point:pointOf(spot)}:{slot:spot};
  }
}
function train(l,units,level,full){
  if(l.keep<2)return;
  const n=units.length,ranks=units.reduce((v,p)=>v+p.rank-1,0);
  const regular=units.filter(p=>!CARDS[p.id].legendary);
  const finished=full&&ranks===regular.length*2;
  const goal=Math.floor(n/(level<0?7:4))+Math.floor(ranks/5);
  if(l.keep===3&&(finished||Object.values(l.skills).reduce((sum,n)=>sum+n,0)<goal)){
    const weights=new Map();
    for(const p of regular)if((l.skills[p.id]||0)<MAX_SKILL){
      weights.set(p.id,(weights.get(p.id)||0)+p.rank/(1+(l.skills[p.id]||0)));
    }
    const best=[...weights].sort((a,b)=>b[1]-a[1])[0];
    if(best)return {type:'skill',id:best[0]};
  }
  const tech=nextResearch(l),target=Math.floor(n/5)+Math.floor(ranks/3);
  if(tech&&(finished||forgeLevel(l.forge)<target&&(level>=0||full)))return {type:'forge',tech};
  if(!full&&(level<0||n<7||l.plan%4!==3))return;
  let slot=-1,best=-1;
  l.slots.forEach((p,j)=>{
    if(!p||p.rank===3||CARDS[p.id].legendary)return;
    const score=(3-p.rank)*4+Number(CARDS[p.id].role==='frontline')+2*Number(CARDS[p.id].hero);
    if(score>best){slot=j;best=score;}
  });
  if(slot>=0)return l.slots[slot].rank===1?{type:'upgrade',slot}:{type:'upgrade',slot,branch:1+((slot+l.plan)&1)};
}

function planTalents(hero,goal,level,seed){
  const guard=goal==='guard'||goal==='economy';
  const tough=['paladin','blademaster','iselle'].includes(hero.id)?1:2;
  const branch=level>=1?(guard?tough:3-tough):1+(seed&1);
  return {type:'talent',id:hero.id,branch,capstone:1+((seed>>>1)&1)};
}

export function commandAI(s,i,act,difficulty,ticksToMarch){
  const m=s.muster,l=m.leaders[i],level=rankOfBot(s,i,difficulty);
  const style=personality(s,i),goal=objective(s,i,style,level),asked=request(s,i);
  const units=l.slots.filter(Boolean),n=units.length;
  if(l.keep>=2&&!l.tradition){
    const [war,town]=TRADITIONS[l.faction];
    const id=style==='architect'?town.id:goal==='guard'||goal==='attack'?war.id:aiTradition(l,m.seed+i);
    act(i,{type:'tradition',id});
  }
  const hasHero=units.find(p=>CARDS[p.id].hero);
  if(hasHero&&!l.heroTalents)act(i,planTalents(hasHero,goal,level,m.seed+i));
  const labor=economy(l,n,level,style,goal);
  if(labor){act(i,labor);return;}
  if(l.gold<50)return;
  const early=goal==='siege'||style==='architect';
  const keep2=asked==='siege'?2:early&&level>=1?3:4,keep3=early||level>=3?7:8;
  if(l.keep===1&&n>=keep2||l.keep===2&&n>=keep3){act(i,{type:'keep'});return;}
  const full=n+l.peasants.length===populationLimit(l);
  // Commit to one hero and one engine before repeated training purchases.
  // Expensive units are paid in full and take up a real formation slot.
  let priority=null;
  if(!full&&l.keep===3){
    const legend=LEGEND[l.faction];
    if(!hasHero)priority=TROOPS[l.faction].find(d=>d.hero);
    else if(n>=(early||level>=4?8:10)&&!units.some(p=>p.id===legend.id))priority=legend;
  }
  if(!priority){
    const order=train(l,units,level,full);
    if(order){
      const ok=act(i,order).ok;
      if(ok&&order.type==='upgrade')l.plan++;
      if(ok||full||order.type!=='upgrade')return;
    }
  }
  if(full)return;
  const field=fieldReport(s,i,level,asked==='counter');
  let choice=priority||reinforcement(l,units,goal,level,field,asked);
  const budget=spendableGold(l),affords=d=>budget>=d.cost&&l.lumber>=lumberPrice(d.id);
  if(!affords(choice)){
    // In the last seven seconds, check loads already in transit. Buy a
    // reserve if no delivery will cover the planned troop before the horn.
    if(level<4||priority||ticksToMarch>70||n<2)return;
    const loads=forecast(l,ticksToMarch);
    if(budget+loads.gold>=choice.cost&&l.lumber+loads.lumber>=lumberPrice(choice.id))return;
    choice=TROOPS[l.faction].find(d=>unlock(d)===1&&affords(d));
    if(!choice)return;
  }
  const position=deployPoint(s,i,l,choice,n,goal,level,field);
  if(position&&act(i,{type:'recruit',id:choice.id,...position}).ok)l.plan++;
}
