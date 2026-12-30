import { heroesOf } from './hero-roster.js';
import { MERCS, CAMPS } from '../src/mercenaries.js';
import { CARDS, TROOPS, edge, cardsOf, troopsOf, unlock, HERO_OPTIONS, heroReady } from './armies.js';
import { pointOf, fits, RANKS, FILES, fileOf, gridSlot, assignedFlank } from './board.js';
import { forgeLevel, nextResearch, TECH, COSTS, forgeBlock } from './forge.js';
import { crewOrder, industryCost, HOUSE_COST, MAX_HOUSES, populationLimit, workers, lumberPrice, spendableGold, forecast } from './frontier.js';
import { GROWTH, DIRECT_PLAN, DIRECT_HEROES } from './ai-tiers.js';
import { mineCost, mineWait, heroCost, heroBlock, isDirect, crystalWait, hired } from './direct.js';
import { valueOf } from './ledger.js';
import { counterFor, summarizeMarch, threatOrder } from './matchups.js';
import { MAX_SKILL } from './specials.js';
import { LEGEND } from '../src/legends.js';
import { aiTradition, TRADITIONS } from './traditions.js';
import { WORKS } from './fortifications.js';
import { KITS, canRefit } from './siege-workshop.js';
import { AURAS } from './commander-auras.js';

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
  siege:{id:'siege',label:'Siege',detail:'I’ll bring siege engines to breach their defenses.'},
  economy:{id:'economy',label:'Building up',detail:'I’ll invest in gold mines and the Keep.'},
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
  if(level>=0&&s.muster.gates&&s.control*dir>.7&&s.muster.leaders[i].keep>=2&&
    s.structures.some(b=>b.team!==team&&b.kind==='gate'&&b.hp>0&&b.hp<b.maxHp)&&
    !s.muster.leaders[i].slots.some(p=>p&&CARDS[p.id].role==='siege'))return 'siege';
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

// A horn is simultaneous. Both commanders plan from the same battlefield
// before either side publishes this wave. Ignore even a premature report.
function scoutOrders(s,i,level,asked){
  const m=s.muster,team=friendly(i),dir=i<3?1:-1;
  let raiders=0,backline=0,siege=0,wounded=false,breach=false;
  function see(d,p){
    if(d.role==='cavalry'||d.targeting?.flanker||level>=2&&p.tactic==='flank')raiders++;
    if(d.role==='siege'&&p.siegeKit!=='crew')siege++;
    if(d.role!=='flying'&&(KITS[p.siegeKit]?.range??d.range)>4)backline++;
  }
  for(const u of s.units)if(u.hp>0&&u.team!==team){
    see(CARDS[u.unitId],u);
    if(u.hp<u.maxHp*.4)wounded=true;
    if(u.x*dir<-34)breach=true;
  }
  if(level>=1||asked==='counter'){
    const first=i<3?3:0;
    for(let j=first;j<first+m.teamSize;j++){
      if(j!==distant(i)&&level<3&&asked!=='counter')continue;
      const report=m.leaders[j].lastMarch;
      if(!report||report.wave>=s.wave)continue;
      for(const p of report.troops)see(CARDS[p.id],p);
    }
  }
  return {raiders,backline,siege,wounded,breach};
}

// The AI stands in for a player who has left an online team battle.
export const playerLeads=(m,i)=>m.humans.includes(i)&&!m.away?.includes(i);

// Set orders only for the next march. Existing soldiers retain the order
// copied at deployment. No random draws, purchases or formation edits.
export function planOrders(s,i,difficulty){
  const m=s.muster;
  if(!m.battlePlans||m.practice||playerLeads(m,i))return;
  const l=m.leaders[i],level=rankOfBot(s,i,difficulty);
  const asked=request(s,i),goal=objective(s,i,personality(s,i),level);
  const seen=scoutOrders(s,i,level,asked);
  // Even a normal commander sees a raid at home. A siege push needs
  // its screen intact, so pursuing wounded troops is a separate choice.
  const guard=goal==='guard'||!asked&&seen.breach;
  const press=asked==='attack'||goal==='attack'&&level>=1;
  const o=m.objective;
  const contest=!asked&&o&&(o.phase==='warning'||o.phase==='active')&&Math.abs(s.wave-o.wave)<=1;
  const army=[];
  function include(p,j){
    delete p.tactic;
    const d=CARDS[p.id],z=pointOf(j,p).z;
    const engine=(d.role==='siege'||d.legendary)&&p.siegeKit!=='crew';
    const melee=d.range<4&&!engine;
    const mobile=d.role==='cavalry'||d.targeting?.flanker;
    army.push({p,d,z,engine,melee,mobile,site:contest&&assignedFlank(z,o)});
  }
  l.slots.forEach((p,j)=>{if(p)include(p,j);});
  if(l.heroReserve)include(l.heroReserve,40);
  if(level<0)return;

  // Pick guards by lateral distance, including off-grid placements.
  // Always leave at least one infantryman in the fighting line.
  const guards=army.filter(a=>a.melee&&!a.d.hero&&!a.site);
  const cargo=army.filter(a=>a.engine||a.d.role==='support');
  const cover=goal==='siege'||guard||seen.raiders||level>=3;
  if(cover&&guards.length>1&&cargo.length){
    const share=level>=2&&seen.raiders ? .4 : .25;
    const quota=Math.min(guards.length-1,Math.ceil(guards.length*share));
    cargo.sort((a,b)=>Number(b.engine)-Number(a.engine));
    let assigned=0;
    for(const target of cargo){
      let closest,dist=Infinity;
      for(const g of guards)if(!g.p.tactic){
        const score=Math.abs(g.z-target.z)+(g.mobile?1:0);
        if(score<dist){closest=g;dist=score;}
      }
      if(closest&&dist<7){
        closest.p.tactic='escort';
        if(++assigned>=quota)break;
      }
    }
  }
  const rear=army.some(a=>!a.melee&&!a.engine&&a.d.role!=='flying');
  const push=goal==='siege'||level>=4&&s.control*(i<3?1:-1)>.6&&
    s.structures.some(b=>b.team!==friendly(i)&&b.kind==='gate'&&b.hp>0&&b.hp<b.maxHp*.35);
  for(const a of army){
    const {p,d,engine,melee,mobile,site}=a;
    if(p.tactic||p.siegeKit==='crew'||d.role==='support')continue;
    if(engine){
      if(!guard||p.siegeKit==='ram'||p.siegeKit==='tower')p.tactic='siege';
    }else if(site){
      // Keep the public objective's file together instead of riding past.
      if(melee)p.tactic='hold';
      else if(o.kind==='titan'||o.kind==='camp')p.tactic='aggressive';
    }else if(melee){
      if(guard||!mobile&&rear&&(seen.raiders||d.hero||seen.siege))p.tactic='hold';
      else if(mobile&&(goal==='attack'||seen.siege||seen.backline>=2))p.tactic='flank';
      else if(press||seen.wounded||d.targeting?.heroHunter)p.tactic='aggressive';
    }else if(!guard&&push&&level>=2&&d.targeting?.antiArmor&&!d.hero)p.tactic='siege';
    else if(press||seen.wounded||d.targeting?.heroHunter||level>=1&&seen.siege)p.tactic='aggressive';
  }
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

// The sharp AI hires on a schedule instead of waiting for its army to grow,
// and only stops for an army when the scouted enemy has pulled ahead. It uses
// the same shop, prices and public reports as a player.
function grow(s,i,l,n,level){
  const m=s.muster,plan=GROWTH[level-1],dir=i<3?1:-1,team=friendly(i);
  const size=l.peasants.length,wood=workers(l,'lumber');
  if(!size)return {type:'hire',job:'gold'};
  // Keep only as many woodcutters as the next house, Keep or wall needs.
  const roots=l.tradition==='roots'?2:0;
  const cutters=size<4?0:Math.max(roots,l.lumber<70?Math.ceil(size/4):l.lumber<200?Math.ceil(size/9):0);
  if(wood!==cutters)return {type:'assign',job:wood<cutters?'lumber':'gold'};
  if(n+size>=populationLimit(l)-1&&l.houses<MAX_HOUSES&&l.lumber>=HOUSE_COST.lumber)return {type:'house'};
  const army=l.slots.reduce((sum,p)=>sum+(p?valueOf(p,l):0),0);
  const report=m.leaders[distant(i)].lastMarch;
  const rival=report?report.troops.reduce((sum,p)=>sum+valueOf(p,m),0):0;
  const siege=s.units.some(u=>u.hp>0&&u.team!==team&&u.x*dir<-34);
  if(n<(size<3?0:1)+Math.floor(s.wave*.3)||army<rival*plan.guard||siege&&army<rival)return;
  const target=Math.min(plan.cap,Math.round(3+plan.hire*s.wave));
  if(size<target)return n+size<populationLimit(l)?{type:'hire',job:'gold'}:undefined;
  for(const job of ['gold','lumber']){
    const cost=industryCost(l,job);
    if(!cost||l.industry[job]>=l.keep||l.lumber<cost.lumber)continue;
    // A bigger load pays off once enough miners carry it. Sawmill ranks
    // only matter when they raise the miners' loads.
    if(job==='gold'?size*11>=cost.gold:l.tradition==='runeworks')return {type:'industry',job};
  }
}
// Direct Strike rules: build gold mines behind a growing army, then save for
// the hero. Returns an order to carry out, or 'save' to keep the gold.
function develop(s,i,l,n,level,goal){
  const m=s.muster,dir=i<3?1:-1,team=friendly(i);
  const plan=level<0?DIRECT_PLAN.easy:level===0?DIRECT_PLAN.normal:DIRECT_PLAN.hard[Math.min(level,DIRECT_PLAN.hard.length)-1];
  const siege=s.units.some(u=>u.hp>0&&u.team!==team&&u.x*dir<-34);
  if(siege&&level>=1)return;
  const cost=mineCost(l);
  if(cost&&l.goldMines<plan.mines&&!mineWait(l,m.tick)&&n>=Math.floor(plan.army*l.goldMines)+(plan.army>1?1:0))
    return l.gold>=cost?{type:'mine'}:'save';
  // A hero costs as much as four troops, and is worth it once a line can
  // stand in front of it.
  const led=heroesOf(l).length,most=level<0?DIRECT_HEROES.easy:level===0?DIRECT_HEROES.normal:DIRECT_HEROES.hard[Math.min(level,DIRECT_HEROES.hard.length)-1];
  if(led<most&&heroReady(s)&&!heroBlock(l)&&l.keep>=2&&!l.heroReserve&&l.slots.includes(null)&&
    n>=(level<0?12:goal==='attack'?6:7)+6*led)
    return l.gold>=heroCost(l)?{type:'hero',id:heroFor(s,i,level<0?'easy':level===0?'normal':'hard').id}:'save';
}
function countByRole(units){
  const roles={};
  for(const p of units){
    const role=CARDS[p.id].role;
    roles[role]=(roles[role]||0)+1;
  }
  return roles;
}

// Rotate the bill between bot seats. One buyer can save for a project while
// the other armies keep marching. Only use shared defenses and visible foes.
function defenseOrder(s,i,paid,level,style,full){
  const m=s.muster,l=m.leaders[i],team=friendly(i),fort=m.forts[team];
  if(l.keep<2||paid<4||!s.wave)return;
  const built=Object.keys(WORKS).filter(id=>fort[id]).length;
  if(built===4)return;
  const base=i<3?0:3,buyers=[];
  for(let j=base;j<base+m.teamSize;j++)if(j===i||!playerLeads(m,j))buyers.push(j);
  if(buyers[built%buyers.length]!==i)return;
  const intact=kind=>s.structures.some(b=>b.team===team&&b.kind===kind&&b.hp>0);
  const breached=s.structures.some(b=>b.team===team&&b.kind==='gate'&&b.hp<b.maxHp);
  const siege=s.units.some(u=>u.hp>0&&u.team!==team&&CARDS[u.unitId].role==='siege'&&u.siegeKit!=='crew');
  const urgent=breached||level>=1&&siege;
  const start=[6,9,12,16][built]+(level<0?3:style==='guardian'||level>=3?-1:0);
  if(!full&&paid<start-(urgent?2:0))return;
  const priorities=siege?['battery','reinforced','archers','specialized']:
    breached?['reinforced','specialized','archers','battery']:['archers','reinforced','specialized','battery'];
  const id=priorities.find(id=>!fort[id]&&l.keep>=WORKS[id].tier&&intact(WORKS[id].kind));
  if(!id)return;
  const work=WORKS[id];
  if(spendableGold(l)>=work.gold&&l.lumber>=work.lumber)return {type:'fortify',id};
  // An unaffordable project can wait. Only reserve resources when the
  // treasury is already close, with haulers working both routes.
  if((full||urgent||paid>start)&&l.gold>=work.gold*.6&&l.lumber>=work.lumber*.6&&
    workers(l,'gold')&&workers(l,'lumber'))return 'save';
}

function siegeEquipment(s,i,units,style,level,field){
  const foe=i<3?'enemy':'player',fort=s.muster.forts[foe];
  const engines=units.filter(p=>CARDS[p.id].role==='siege');
  const has=kit=>engines.some(p=>!CARDS[p.id].legendary&&p.siegeKit===kit);
  const walls=s.structures.some(b=>b.team===foe&&b.kind==='gate'&&b.hp>0);
  // One repair cart supports several engines. Never open with a crew.
  if(engines.length>=2&&!has('crew')&&level>=0)return 'crew';
  if(!walls)return;
  if(level>0&&fort.battery&&!has('trebuchet'))return 'trebuchet';
  if(!engines.length){
    if(level<0||style==='guardian')return;
    if(level>0&&field.mounted&&style==='architect')return 'ram';
    return {architect:'trebuchet',aggressor:'ram',tactician:'tower'}[style];
  }
  if(!has('ram')&&(fort.reinforced||level<0||field.mounted))return 'ram';
  if(!has('trebuchet')&&(fort.archers||style==='architect'))return 'trebuchet';
  if(!has('tower')&&level>=0)return 'tower';
  if(!has('ram'))return 'ram';
  if(!has('trebuchet'))return 'trebuchet';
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
  const roster=troopsOf(l),cards=cardsOf(l),n=units.length;
  const available=d=>d&&!d.hero&&unlock(d)<=l.keep;
  const byRole=role=>roster.find(d=>d.role===role&&available(d));
  const guard=byRole('frontline'),bow=byRole('ranged');
  if(!n)return l.faction==='undead'?cards.skeleton:guard;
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
  if(!asked&&l.faction==='horde'&&l.keep===2&&n===4&&!roles.support)return cards.shaman;
  if((goal==='counter'||n%3===2||level>=4&&n%2===0)&&field.response){
    const answer=cards[field.response];
    if(available(answer)&&!answer.legendary&&units.filter(p=>p.id===answer.id).length<Math.ceil(n*.35))return answer;
  }
  if(level>=0&&field.mounted&&!units.some(p=>p.id===answers[l.faction])&&available(cards[answers[l.faction]]))return cards[answers[l.faction]];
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

const objectiveRows=Object.fromEntries(['north','south'].map(side=>{
  const files=Array.from({length:FILES},(_,j)=>j);
  const rows=files.filter(j=>assignedFlank(pointOf(j*RANKS).z,{side}));
  return [side,side==='north'?rows:rows.reverse()];
}));
// Respond only to a public signal and the visible state of the two walls.
// A commander who marches after the event cannot reach it in time.
function objectiveFiles(s,i,level,asked,n){
  const m=s.muster,o=m.objective;
  if(level<0||asked||!o||!['warning','active'].includes(o.phase))return;
  const next=s.wave+1+(i%3-s.wave%m.teamSize+m.teamSize)%m.teamSize;
  if(next<o.wave-1||next>o.wave+1)return;
  const pressure=s.control*(i<3?1:-1);
  const threatened=pressure<0?friendly(i):friendly(distant(i));
  const push=level>=1&&Math.abs(pressure)>.6&&s.structures.some(b=>
    b.kind==='gate'&&b.team===threatened&&b.hp<b.maxHp*.35);
  if(push)return {rows:[4,5,3,6],quota:Math.ceil(n*.55)};
  const share=level===0?.25:level<3?.35:o.kind==='titan'?.5:.42;
  return {rows:objectiveRows[o.side],quota:Math.ceil(n*share)};
}

// Shift a whole file near the horn. This keeps archers behind their guard,
// leaves repair crews with their machines and respects free placements.
function rallyFile(l,i,act,plan,n){
  if(n<3||l.heroReserve||l.previousLayout||l.slots.some(p=>p?.point))return;
  const files=Array.from({length:FILES},()=>[]);
  l.slots.forEach((p,j)=>{if(p)files[fileOf(j)].push(j);});
  const target=plan.rows.find(row=>!files[row].length);
  const committed=plan.rows.reduce((sum,row)=>sum+files[row].length,0);
  if(target===undefined||committed>=plan.quota)return;
  const options=files.filter((file,row)=>file.length&&!plan.rows.includes(row)&&
    file.length+committed<=Math.ceil(n*.6)&&
    file.every(j=>CARDS[l.slots[j].id].role!=='siege'));
  const score=file=>file.length+RANKS*Number(file.some(j=>['cavalry','frontline'].includes(CARDS[l.slots[j].id].role)));
  const group=options.sort((a,b)=>score(b)-score(a))[0];
  if(group)for(const slot of group)act(i,{type:'move',slot,to:target*RANKS+slot%RANKS});
}

// Prefer a particular file, but search every clear square if another unit
// occupies that space. Free placements in an old save keep their location.
function deployPoint(s,i,l,def,n,goal,level,field,kit,plan){
  const clan=l.faction==='horde';
  const flank=def.role==='cavalry'||goal==='attack'&&def.role==='flying';
  const spread=level>=2&&field.splash;
  const rowOrder=clan||flank?[0,9,1,8,2,7,3,6,4,5]:spread?[1,8,4,6,0,9,3,7,2,5]:
    goal==='guard'||l.faction==='oath'?[4,5,3,6,2,7,1,8,0,9]:[3,6,1,8,4,5,0,9,2,7];
  const start=clan&&n<12?Math.floor(n/2)%2:flank?n%2:Math.floor(n/2)%FILES;
  const rows=rowOrder.slice(start).concat(rowOrder.slice(0,start));
  if((s.muster.seed+i%3)&1)for(let j=0;j<rows.length;j++)rows[j]=FILES-1-rows[j];
  // Prefer files inside our own commander's aura. Leave the assigned
  // ranks, screens, pack pairs, splash spacing and objective orders intact.
  const aura=s.muster.battlePlans&&level>=1&&!spread&&!clan&&!flank&&AURAS[l.heroChoice];
  if(aura&&(!aura.roles.length||aura.roles.includes(def.role))){
    const hero=l.slots.findIndex(p=>p?.id===l.heroChoice);
    if(hero>=0){
      const z=pointOf(hero,l.slots[hero]).z;
      const near=row=>Number(Math.abs(pointOf(row*RANKS).z-z)<=aura.radius*.8);
      rows.sort((a,b)=>near(b)-near(a));
    }
  }
  const range=KITS[kit]?.range??def.range,close=range<4;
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
  if(kit==='crew'){
    const files=[];
    l.slots.forEach((p,j)=>{
      if(p&&CARDS[p.id].role==='siege')files.push(fileOf(gridSlot(pointOf(j,p))));
    });
    const distance=row=>Math.min(...files.map(f=>Math.abs(f-row)));
    rows.sort((a,b)=>distance(a)-distance(b));
  }
  if(plan&&def.role!=='siege'){
    const sent=l.slots.reduce((count,p,j)=>count+Number(!!p&&plan.rows.includes(fileOf(gridSlot(pointOf(j,p))))),0);
    if(sent<plan.quota)rows.sort((a,b)=>Number(plan.rows.includes(b))-Number(plan.rows.includes(a)));
  }
  const ranks=close?[9,8,7,6,5,4,3,2,1,0]:range>13?[0,1,2,3,4,5,6,7,8,9]:
    def.role==='support'?[6,5,4,7,3,8,2,9,1,0]:[4,3,5,2,6,1,7,0,8,9];
  for(const col of ranks)for(const row of rows){
    const spot=row*RANKS+col;
    if(!fits(l.slots,pointOf(spot),-1,def.id))continue;
    return l.slots[spot]?{slot:l.slots.indexOf(null),point:pointOf(spot)}:{slot:spot};
  }
}
// An Armory rank strengthens the whole army by a few percent. The strongest
// tiers buy it once that is worth more than spending the same on troops.
function worthForging(l,units,tech){
  const army=units.reduce((sum,p)=>sum+valueOf(p,l),0);
  return COSTS[l.forge[tech]]<=army*TECH.find(t=>t.id===tech).bonus/100;
}
// An upgrade reaches every copy of its troop, so buy it once enough of the
// army carries it. It is worth about a sixth of their price.
function lessonFor(l,units,level){
  const cards=cardsOf(l),spent=new Map();
  for(const p of units)if(!l.skills[p.id]&&cards[p.id].upgrade?.tier<=l.keep)
    spent.set(p.id,(spent.get(p.id)||0)+valueOf(p,l));
  let best=null,top=level<0?.6:1;
  for(const [id,gold] of spent){
    const worth=gold*.17/cards[id].upgrade.cost;
    if(worth>=top){best=id;top=worth;}
  }
  return best;
}
function train(l,units,level,full,thrifty){
  const direct=isDirect(l);
  if(l.keep<2&&!direct)return;
  if(direct){
    const id=lessonFor(l,units,level);
    if(id)return {type:'skill',id};
  }
  const n=units.length,ranks=units.reduce((v,p)=>v+p.rank-1,0);
  // Earlier recordings counted unpromotable mercenaries as rank candidates.
  const promotable=p=>!CARDS[p.id].legendary&&!(l.fieldV2&&CARDS[p.id].camp);
  const regular=units.filter(promotable);
  const finished=full&&ranks===regular.length*2;
  const goal=Math.floor(n/(level<0?7:4))+Math.floor(ranks/5);
  if(!direct&&l.keep===3&&(finished||Object.values(l.skills).reduce((sum,n)=>sum+n,0)<goal)){
    const weights=new Map();
    for(const p of regular)if((l.skills[p.id]||0)<MAX_SKILL){
      weights.set(p.id,(weights.get(p.id)||0)+p.rank/(1+(l.skills[p.id]||0)));
    }
    const best=[...weights].sort((a,b)=>b[1]-a[1])[0];
    if(best)return {type:'skill',id:best[0]};
  }
  const tech=nextResearch(l),target=Math.floor(n/5)+Math.floor(ranks/3);
  if(tech&&!forgeBlock(l,tech)&&(finished||(thrifty?worthForging(l,units,tech):forgeLevel(l.forge)<target&&(level>=0||full))))return {type:'forge',tech};
  if(!full&&(level<0||n<7||l.plan%4!==3))return;
  let slot=-1,best=-1;
  l.slots.forEach((p,j)=>{
    if(!p||p.rank===3||!promotable(p))return;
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

// Use only public units on the road and this commander's own formation.
// Seeded preferences break ties, so rivals keep their picks on replay.
export function heroFor(s,i,difficulty){
  const l=s.muster.leaders[i],level=rankOfBot(s,i,difficulty);
  const style=personality(s,i),goal=objective(s,i,style,level);
  const led=heroesOf(l),pool=HERO_OPTIONS[l.faction].filter(d=>!led.some(h=>h.heroChoice===d.id)),seed=(s.muster.seed+i*17)>>>0;
  if(level<0)return pool[seed%pool.length];
  const seen=fieldReport(s,i,level,false);
  if(level>0&&seen.air)return pool.find(d=>d.canHitAir&&d.range>4)||pool[0];
  if(goal==='guard'||style==='guardian')return pool.reduce((a,b)=>a.hp+a.armor*45>=b.hp+b.armor*45?a:b);
  if(level>0&&seen.mounted){
    const counter=pool.find(d=>d.targeting?.antiArmor||d.id==='nyxara'||d.id==='faelan');
    if(counter)return counter;
  }
  if(style==='aggressor')return pool.reduce((a,b)=>a.damage/a.attackSpeed>=b.damage/b.attackSpeed?a:b);
  if(style==='architect')return pool.find(d=>d.id==='cael'||d.range>4)||pool[0];
  return pool[seed%pool.length];
}

// Crystals only buy mercenaries, so spend them as they come in. Each captain
// favors one camp, unless another answers the enemy's troops much better.
function hireling(s,i,l,level){
  if(s.muster.practice||crystalWait(s.muster.tick))return null;
  // What the rival last sent is public. Squires don't look.
  const foes=level<0?[]:s.muster.leaders[distant(i)].lastMarch?.troops||[],home=Object.keys(CAMPS)[(s.muster.seed+i*3)%4];
  let best=null,top=0;
  for(const d of Object.values(MERCS)){
    if(d.tier>l.keep||hired(l,d.id)>=d.limit)continue;
    let score=(d.camp===home?1.25:1)*(1+.5*d.tier)/(1+.4*hired(l,d.id));
    if(foes.length)score*=Math.sqrt(foes.reduce((n,p)=>n+edge(d,cardsOf(l)[p.id]),0)/foes.length);
    if(score>top){top=score;best=d;}
  }
  return best&&l.crystals>=best.crystals?best:null;
}

export function commandAI(s,i,act,difficulty,ticksToMarch){
  const m=s.muster,l=m.leaders[i],level=rankOfBot(s,i,difficulty);
  const style=personality(s,i),goal=objective(s,i,style,level),asked=request(s,i);
  if(heroReady(s)&&!l.heroChoice&&!(m.direct&&!m.practice))act(i,{type:'hero',id:heroFor(s,i,difficulty).id});
  const units=l.slots.filter(Boolean),n=units.length;
  const plan=objectiveFiles(s,i,level,asked,n+1);
  if(plan&&ticksToMarch<=20)rallyFile(l,i,act,plan,n);
  if(!m.goldV2&&l.keep>=2&&!l.tradition){
    const [war,town]=TRADITIONS[l.faction];
    const id=style==='architect'?town.id:goal==='guard'||goal==='attack'?war.id:aiTradition(l,m.seed+i);
    act(i,{type:'tradition',id});
  }
  const hasHero=l.heroReserve||units.find(p=>CARDS[p.id].hero);
  if(hasHero&&!m.evolution&&!l.heroTalents)act(i,planTalents(hasHero,goal,level,m.seed+i));
  const paid=n-heroesOf(l).length+Number(!!l.heroReserve);
  // In a Hard team battle the player's allies grow like the Knight, too.
  const pace=!m.sharp?0:i<3&&s.difficulty==='hard'?Math.max(level,1):level;
  const sharp=pace>=1;
  const labor=m.direct?develop(s,i,l,paid,level,goal):sharp?grow(s,i,l,paid,pace):economy(l,paid,level,style,goal);
  if(labor){if(labor!=='save')act(i,labor);return;}
  if(l.gold<50)return;
  const early=goal==='siege'||style==='architect';
  const keep2=asked==='siege'?2:early&&level>=1?3:4,keep3=early||level>=3?7:8;
  const crew=l.peasants.length/(sharp?GROWTH[pace-1].cap:1);
  if(m.direct){
    // Tier II costs little more than two troops here. Tier III follows a hero.
    if(l.keepAt===undefined&&(l.keep===1&&n>=(asked==='siege'?2:keep2)||l.keep===2&&n>=keep3+1)){act(i,{type:'keep'});return;}
  }else if(sharp?l.keep===1&&(n>=3&&crew>=.5||asked==='siege'&&n>=2)||l.keep===2&&n>=5&&crew>=.8:
    l.keep===1&&n>=keep2||l.keep===2&&n>=keep3){act(i,{type:'keep'});return;}
  const full=paid+l.peasants.length>=populationLimit(l)||!l.slots.includes(null);
  // Commit to one hero and one engine before repeated training purchases.
  // Expensive units are paid in full and take up a real formation slot.
  let priority=null;
  if(!full&&l.keep===3){
    const legend=LEGEND[l.faction];
    if(!m.heroDraft&&!hasHero)priority=TROOPS[l.faction].find(d=>d.hero);
    else if(!(m.direct&&crystalWait(m.tick)===0&&l.crystals>=900)&&n>=(early||level>=4?8:10)&&!units.some(p=>p.id===legend.id))priority=legend;
  }
  if(m.direct&&!priority&&!full&&n>=3)priority=hireling(s,i,l,level);
  if(!priority){
    if(m.strongholds&&!asked){
      const defense=defenseOrder(s,i,paid,level,style,full);
      if(defense==='save')return;
      if(defense&&act(i,defense).ok)return;
    }
    const order=train(l,units,level,full,sharp&&level>=3);
    if(order){
      const ok=act(i,order).ok;
      if(ok&&order.type==='upgrade')l.plan++;
      if(ok||full||order.type!=='upgrade')return;
    }
  }
  if(full)return;
  const field=fieldReport(s,i,level,asked==='counter');
  let choice=priority||reinforcement(l,units,goal,level,field,asked);
  if(m.strongholds&&!asked&&!priority&&level>=0&&l.keep>=2&&n>=10&&
    units.filter(p=>canRefit(p.id)).length<Math.floor(n/5)&&
    units.some(p=>CARDS[p.id].role==='frontline')&&field.air<2){
    choice=TROOPS[l.faction].find(d=>canRefit(d.id));
  }
  const budget=spendableGold(l),affords=d=>budget>=d.cost&&l.lumber>=lumberPrice(d.id,m);
  if(!affords(choice)){
    // In the last seven seconds, check loads already in transit. Buy a
    // reserve if no delivery will cover the planned troop before the horn.
    if(level<4||priority||ticksToMarch>70||n<2)return;
    const loads=forecast(l,ticksToMarch,m.tick);
    if(budget+loads.gold>=choice.cost&&l.lumber+loads.lumber>=lumberPrice(choice.id,m))return;
    choice=troopsOf(l).find(d=>unlock(d)===1&&affords(d));
    if(!choice)return;
  }
  const kit=m.strongholds&&canRefit(choice.id)?siegeEquipment(s,i,units,style,level,field):undefined;
  const position=deployPoint(s,i,l,choice,n,goal,level,field,kit,plan);
  if(position&&act(i,{type:'recruit',id:choice.id,...position,...(kit?{siegeKit:kit}:{})}).ok)l.plan++;
}
