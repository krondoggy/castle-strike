import { CARDS, bestAnswer, cardsOf, troopsOf, unlock } from './armies.js';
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
