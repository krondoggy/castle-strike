import { CARDS, bestAnswer, cardsOf, odds, troopsOf, unlock } from './armies.js';
import { isDirect } from './direct.js';

// Both the scout and the AI can reason about public deployments only.
export function summarizeMarch(report,faction){
  const counts=new Map();
  for(const {id,rank,tier} of report.troops){
    const group=counts.get(id)||{id,count:0,ranks:[0,0,0]};
    // Only a deployed tier is public. Camp purchases belong to a future wave.
    if(tier)group.tier=Math.max(tier,group.tier||0);
    group.count++;group.ranks[rank-1]++;counts.set(id,group);
  }
  return {wave:report.wave,total:report.troops.length,faction,
    groups:[...counts.values()].sort((a,b)=>b.count-a.count)};
}

// Each lesson adds roughly half a recruit's weight per copy. Flyers still
// demand an immediate answer if no one in the player's formation can hit air.
export function threatOrder(groups,leader){
  const airCover=leader.slots?.some(p=>p&&CARDS[p.id].canHitAir);
  const priority=g=>!airCover&&CARDS[g.id].role==='flying'?1:0;
  const weight=g=>(g.count||1)*(1+(g.tier||0)*.5)+(g.ranks?.[1]||0)*.3+(g.ranks?.[2]||0)*.6;
  return [...groups].sort((a,b)=>priority(b)-priority(a)||weight(b)-weight(a)||(b.tier||0)-(a.tier||0));
}

// Use the named counter from the guide if this commander can field it.
// Otherwise choose a recruit with a suitable role from the local roster.
const answers={
  alliance:['archer','spearman','gryphon','knight','mage','footman','priest'],
  horde:['headhunter','raider','wyvern','raider','shaman','raider','shaman'],
  undead:['cryptfiend','skeleton','frostwyrm','ghoul','banshee','skeleton','necromancer'],
  grove:['dryad','oak','owl','nightcat','moth','nightcat','druid'],
  storm:['harpoon','golem','roc','ram','stormseer','crag','stormseer'],
  oath:['quarrel','iselle','seraph','crusader','censor','vigil','templar'],
};
const needs=[d=>d.role==='flying',d=>d.role==='cavalry',d=>d.role==='siege',
  d=>d.role==='support'||d.role==='magic',d=>d.armorType==='heavy',d=>d.range>4,()=>true];

export function counterFor(id,leader){
  if(isDirect(leader))return bestAnswer(cardsOf(leader)[id],troopsOf(leader).filter(d=>!d.hero&&d.tier<=leader.keep));
  const enemy=CARDS[id];
  const available=choice=>{
    const d=CARDS[choice];
    return d.faction===leader.faction&&unlock(d)<=leader.keep&&
      (!d.hero||!leader.slots?.some(p=>p&&CARDS[p.id].hero))&&
      (enemy.role!=='flying'||d.canHitAir);
  };
  if(available(enemy.counter))return enemy.counter;
  return answers[leader.faction].find((choice,i)=>needs[i](enemy)&&available(choice));
}

export function responseTo(report,leader){
  if(!report?.total)return null;
  const against=threatOrder(report.groups,leader)[0].id;
  return {id:counterFor(against,leader),against};
}

// The enemy army a commander faces: the last march of every rival, by troop.
export function enemyField(s,seat=0){
  const field=new Map(),{leaders,teamSize=1}=s.muster,start=seat<3?3:0;
  for(const l of leaders.slice(start,start+teamSize))for(const {id} of l.lastMarch?.troops||[]){
    const group=field.get(id)||{id,count:0,gold:0};
    group.count++;group.gold+=cardsOf(s.muster)[id].cost;field.set(id,group);
  }
  return [...field.values()].sort((a,b)=>b.gold-a.gold);
}
const CLEAR=.15;
export const beats=(a,b)=>odds(a,b)>CLEAR;
// How one of our troops fares against that army: the share of its gold in
// troops this one beats, less the share in troops that beat it. Null when
// there is nothing to go by, such as before the first march.
export function outlook(id,field){
  const met=field.filter(g=>odds(id,g.id)!==undefined);
  if(!met.length)return null;
  const wins=met.filter(g=>beats(id,g.id)),loses=met.filter(g=>beats(g.id,id));
  const gold=list=>list.reduce((n,g)=>n+g.gold,0),score=(gold(wins)-gold(loses))/gold(met);
  return {score,verdict:score>=.3?'good':score<=-.3?'bad':'even',wins:wins.map(g=>g.id),loses:loses.map(g=>g.id)};
}
// Whether the formation holds enough troops that beat an enemy group.
export function answered(group,leader){
  const cards=cardsOf(leader),worth=leader.slots.reduce((n,p)=>n+(p&&beats(p.id,group.id)?cards[p.id].cost:0),0);
  return worth>=group.count*cards[group.id].cost*.6;
}
// Names a troop's counter from the side that would face it: the player's own
// army for an enemy, and the enemy's army for the player's troops.
let facing=null;
export const showSides=muster=>{facing=muster?.direct?muster.leaders:null;};
export function namedCounter(d){
  if(!facing||!d.upgrade)return null;
  const own=d.faction===facing[0].faction,l=own?facing[3]:facing[0];
  return bestAnswer(d,troopsOf(l).filter(t=>!t.hero&&t.tier<=(own?Math.max(2,d.tier):Math.max(l.keep,d.tier))));
}
