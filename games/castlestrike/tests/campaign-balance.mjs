// Timed full matches with real workers, paid upgrades and unassisted CPU captains.
import {autobattle} from '../skirmish/lineup.js';
import {FACTION,ARMIES,CARDS} from '../skirmish/armies.js';
import {AI_TIERS} from '../skirmish/ai-tiers.js';
import {challengeOptions,encounter} from '../skirmish/campaign.js';
import {writeFile} from 'node:fs/promises';
const args=process.argv.slice(2);
const opt=(key,defaultValue)=>args.includes(key)?args[args.indexOf(key)+1]:defaultValue;
const size=Number(opt('--size',1)),limit=Number(opt('--minutes',30))*60;
const encounters=args.includes('--encounters'),local=args.includes('--local')||encounters,ladder=local||args.includes('--ladder'),runs=[];
if(local&&(size!==1||args.includes('--seed')))throw Error('The local ladder uses its own 1v1 lineups and match seeds.');
const seed=local?null:Number(opt('--seed',187));
const parts=Number(opt('--parts',1)),part=Number(opt('--part',0));
if(!Number.isInteger(limit)||limit<1||!Number.isInteger(parts)||!Number.isInteger(part)||part<0||part>=parts)
  throw Error('Use a positive whole-second duration and a valid zero-based partition.');
const focus=opt('--focus','').split(',').filter(Boolean);
if(focus.some(f=>!FACTION.includes(f)))throw Error('Unknown focus faction.');
// --ladder mirrors each faction to isolate the challenger. --local keeps
// the original six opponents for comparison. --encounters visits every
// rival once, cycling the friendly faction so each faces all six enemies.
const fixtures=ladder?AI_TIERS.flatMap(({difficulty,edge,name},tier)=>FACTION.map((a,i)=>{
  const house=encounters?FACTION[(tier+i)%FACTION.length]:undefined;
  const rival=local?challengeOptions(a,tier,tier-1,house):{opponentFaction:a,seed:seed+i};
  return [a,rival.opponentFaction,rival.seed,difficulty,edge,name];
})):FACTION.flatMap((a,i)=>FACTION.slice(i+1).flatMap((b,j)=>[[a,b,seed+i*6+j],[b,a,seed+i*6+j]]));
for(const [index,[a,b,matchSeed,difficulty='normal',edge=0,name]] of fixtures.entries()){
  if(focus.length&&!focus.includes(a)&&!focus.includes(b))continue;
  if(index%parts!==part)continue;
  const g=autobattle({faction:a,opponentFaction:b,seed:matchSeed,teamSize:size,difficulty,edge});
  const s=g.state,first=[null,null],seen=new Set(),legend=id=>CARDS[id]?.legendary;
  const start=performance.now();
  let gold350=null;
  while(s.status==='playing'&&s.time<limit){
    g.update(Math.min(35,limit-s.time));
    if(s.time===350)gold350=s.enemy.goldEarned;
    for(const u of s.units)if(legend(u.unitId)){
      const i=u.commander<3?0:1;
      first[i]??=s.wave;
      seen.add(u.unitId);
    }
  }
  const spells=s.muster.ledger.rows.flatMap(row=>Object.entries(row.units)).filter(([id])=>legend(id))
    .reduce((n,[,r])=>n+(r.casts?.[0]||0),0);
  const team=i=>s.muster.leaders.slice(i,i+size).map(l=>l.faction);
  const r={a,b,west:team(0),east:team(3),seed:matchSeed,name,status:s.status,time:s.time,gold350,peak:s.stats.peakUnits,first,seen:[...seen],spells,
    ...(local?{rival:encounter(AI_TIERS.findIndex(t=>t.name===name),b).name}:{}),
    ms:Math.round(performance.now()-start),towers:s.structures.filter(t=>t.kind==='tower'&&!t.hp).length};
  console.log(JSON.stringify(r));runs.push(r);
}
const summary=(ladder?AI_TIERS.map(t=>t.name):FACTION).map(f=>{
  const list=runs.filter(r=>ladder?r.name===f:r.west.includes(f)||r.east.includes(f));
  const wins=list.filter(r=>r.status===(!ladder&&r.west.includes(f)?'victory':'defeat')).length;
  const ties=list.filter(r=>r.status==='playing').length;
  const average=key=>{
    const known=list.filter(r=>Number.isFinite(r[key]));
    return known.length?Math.round(known.reduce((n,r)=>n+r[key],0)/known.length):null;
  };
  return {name:ARMIES[f]?.name||f,games:list.length,wins,ties,
    score:list.length?Math.round(1000*(wins+ties/2)/list.length)/10:null,
    ...(ladder?{seconds:average('time'),gold350:average('gold350')}:{})};
});
console.table(summary);
if(args.includes('--out'))await writeFile(opt('--out'),JSON.stringify({size,limit,seed,local,summary,runs},null,2));
