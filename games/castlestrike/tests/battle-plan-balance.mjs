// Matched AI simulations. Each worker runs both rule sets on the same
// fixture. Alternate run order to share warm-up and host load fairly.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {autobattle,WAVE} from '../skirmish/lineup.js';
import {FACTION,ARMIES} from '../skirmish/armies.js';
import {challengeOptions} from '../skirmish/campaign.js';
import {AI_TIERS} from '../skirmish/ai-tiers.js';
import {OBJECTIVES} from '../skirmish/objectives.js';

const sizes=[1,2,3],cutoff=2400;
const reportUrl=new URL('BATTLE-PLAN-BALANCE.md',import.meta.url);
const pairings=FACTION.flatMap((a,i)=>FACTION.slice(i+1).map(b=>[a,b]));
const field=sizes.flatMap(teamSize=>pairings.flatMap(([a,b],i)=>
  [[a,b],[b,a]].map(([faction,opponentFaction])=>({faction,opponentFaction,teamSize,seed:2033+i*17}))));
const ladder=AI_TIERS.flatMap(({name},tier)=>FACTION.map((f,i)=>({
  ...challengeOptions(f,tier,tier-1,FACTION[(i+tier)%FACTION.length]),tier:name
})));
const tactics=['hold','flank','escort','aggressive','siege','standard'];

function simulate(fixture,battlePlans){
  const g=autobattle({...fixture,battlePlans}),s=g.state,m=s.muster;
  assert.equal(!!m.battlePlans,battlePlans);
  assert.ok(m.objectives&&m.evolution);
  const orders=Object.fromEntries(tactics.map(k=>[k,0]));
  const late=[],gates=s.structures.filter(b=>b.kind==='gate');
  let outer,inner;
  let iterations=0;
  while(s.time<cutoff&&s.status==='playing'){
    const before=m.tick,wave=s.wave,start=performance.now();
    g.update(Math.min(5,cutoff-s.time));
    const ms=performance.now()-start;
    if(inner===undefined)for(const b of gates)if(b.hp<=0){
      if(b.id.endsWith('outer'))outer??=s.time;
      if(b.id.endsWith('inner'))inner??=s.time;
    }
    if(before>=20*WAVE&&m.tick-before===50)late.push(ms/50);
    if(++iterations>cutoff/3)throw Error('Simulation stalled');
    if(s.wave>wave)for(const l of m.leaders)if(l.lastMarch?.wave===s.wave){
      for(const p of l.lastMarch.troops){
        const key=p.tactic||'standard';
        assert.ok(tactics.includes(key));
        if(!battlePlans)assert.equal(key,'standard');
        orders[key]++;
      }
    }
  }
  assert.ok(['victory','defeat','playing'].includes(s.status));
  return {winner:s.status==='victory'?'player':s.status==='defeat'?'enemy':null,
    seconds:s.time+(m.breakTicks||0)/10,wave:s.wave,peak:s.stats.peakUnits,outer,inner,
    objectives:m.objectiveHistory||[],duels:m.duels||[],orders,late};
}

async function run(list){
  const results=[];
  await Promise.all([0,1].map(index=>new Promise((resolve,reject)=>{
    const batch=list.flatMap((fixture,i)=>i%2===index?[{i,fixture}]:[]);
    const worker=new Worker(new URL(import.meta.url),{workerData:batch});
    worker.on('message',({i,result})=>{
      results.push({i,...result});
      if(results.length%10===0||results.length===list.length){
        const all=results.map(r=>r.current);
        console.error(results.length*2+'/'+list.length*2+' matches, '+all.filter(g=>g.winner).length+' completed with plans, peak '+Math.max(...all.map(g=>g.peak)));
      }
    });
    worker.on('error',reject);
    worker.on('exit',code=>code===0?resolve():reject(Error('Worker stopped '+code)));
  })));
  assert.equal(results.length,list.length);
  return results.sort((a,b)=>a.i-b.i);
}

if(!isMainThread){
  for(const {i,fixture} of workerData){
    const result={...fixture};
    for(const flag of i%4<2?[false,true]:[true,false])result[flag?'current':'prior']=simulate(fixture,flag);
    parentPort.postMessage({i,result});
  }
}

const table=(columns,rows)=>[columns,columns.map((_,i)=>i?'---:':'---'),...rows]
  .map(cells=>'| '+cells.join(' | ')+' |').join('\n');
const fraction=(n,d)=>n+'/'+d;
const signed=(n)=>n>0?'+'+n:String(n);
const percent=(n,d)=>d?(100*n/d).toFixed(1)+'%':'–';
function clock(value){
  if(!Number.isFinite(value))return '–';
  const s=Math.round(value);
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
function median(values){
  if(!values.length)return NaN;
  const arr=[...values].sort((a,b)=>a-b);
  return (arr[Math.floor((arr.length-1)/2)]+arr[Math.floor(arr.length/2)])/2;
}
const p95=values=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];
const duration=values=>median(values.filter(g=>g.winner).map(g=>g.seconds));
const victories=(matches,team)=>matches.filter(g=>g.winner===team).length;
const pairComplete=g=>g.prior.winner&&g.current.winner;
const flipped=runs=>runs.filter(g=>pairComplete(g)&&g.prior.winner!==g.current.winner).length;
const changes=(a,b)=>a+' → '+b;
const planLabel={hold:'Hold the line',flank:'Flank',escort:'Escort',aggressive:'Aggressive',siege:'Siege focus',standard:'Standard'};

function report(data){
  const normal=data.filter(g=>!g.tier),challenges=data.filter(g=>g.tier);
  assert.equal(normal.length,90);
  assert.equal(challenges.length,36);
  const complete=data.filter(pairComplete);
  const all=data.flatMap(g=>[g.prior,g.current]);
  const pairs=normal.filter(pairComplete);
  const timeDelta=median(pairs.map(g=>g.current.seconds-g.prior.seconds));
  const formats=sizes.map(n=>normal.filter(g=>g.teamSize===n));
  const current=normal.map(g=>g.current),prior=normal.map(g=>g.prior);
  const count=key=>current.reduce((sum,r)=>sum+r.orders[key],0);
  const total=tactics.reduce((sum,k)=>sum+count(k),0);
  const assigned=total-count('standard');
  const summary=formats.map((group,j)=>{
    const before=group.map(g=>g.prior),after=group.map(g=>g.current);
    assert.equal(group.length,30);
    const outcomes=games=>fraction(victories(games,'player'),games.filter(g=>g.winner).length);
    const reach=games=>games.filter(g=>g.duels.length).length;
    const wave=games=>median(games.filter(g=>g.winner).map(g=>g.wave));
    return [(j+1)+'v'+(j+1),changes(outcomes(before),outcomes(after)),fraction(flipped(group),group.filter(pairComplete).length),
      changes(wave(before),wave(after)),changes(clock(duration(before)),clock(duration(after))),
      changes(reach(before),reach(after))];
  });
  const breaches=formats.map((group,j)=>{
    const times=(v,k)=>group.map(g=>g[v][k]).filter(Number.isFinite);
    const first=k=>changes(...['prior','current'].map(v=>clock(median(times(v,k)))));
    const early=k=>changes(...['prior','current'].map(v=>times(v,k).filter(t=>t<20*WAVE/10).length));
    return [(j+1)+'v'+(j+1),first('outer'),first('inner'),early('outer'),early('inner')];
  });
  const factionScores=FACTION.map(f=>{
    function score(group,k){
      const played=group.filter(g=>(g.faction===f||g.opponentFaction===f)&&g[k].winner);
      return [played.filter(g=>(g[k].winner==='player'?g.faction:g.opponentFaction)===f).length,played.length];
    }
    const before=score(normal,'prior'),after=score(normal,'current');
    const diff=100*(after[0]/after[1]-before[0]/before[1]);
    return {name:ARMIES[f].name,diff,row:[ARMIES[f].name,
      ...formats.map(group=>changes(fraction(...score(group,'prior')),fraction(...score(group,'current')))),
      changes(percent(...before),percent(...after)),signed(+diff.toFixed(1))]};
  });
  const swings=[...factionScores].sort((a,b)=>b.diff-a.diff);
  const mover=g=>g.name+' ('+signed(+g.diff.toFixed(1))+' percentage points)';
  const reaches=games=>games.filter(g=>g.duels.length).length;
  const ranks=AI_TIERS.map(({name})=>{
    const group=challenges.filter(g=>g.tier===name);
    assert.equal(group.length,6);
    const before=group.map(g=>g.prior),after=group.map(g=>g.current);
    const wins=games=>fraction(victories(games,'enemy'),games.filter(g=>g.winner).length);
    return [name,changes(wins(before),wins(after)),flipped(group),
      changes(clock(duration(before)),clock(duration(after))),
      changes(before.filter(g=>g.duels.length).length,after.filter(g=>g.duels.length).length)];
  });
  const performanceRows=formats.map((group,j)=>{
    const before=group.map(g=>g.prior),after=group.map(g=>g.current);
    const peak=games=>Math.max(...games.map(g=>g.peak));
    const a=before.flatMap(g=>g.late),b=after.flatMap(g=>g.late);
    const time=fn=>changes(fn(a)?.toFixed(3)??'–',fn(b)?.toFixed(3)??'–');
    const delta=100*(p95(b)/p95(a)-1);
    return [(j+1)+'v'+(j+1),changes(peak(before),peak(after)),changes(a.length,b.length),
      time(median),time(p95),Number.isFinite(delta)?signed(+delta.toFixed(1))+'%':'–'];
  });
  const events=(games,id)=>games.flatMap(g=>g.objectives.filter(e=>e.kind===id));
  const claims=Object.entries(OBJECTIVES).map(([id,def])=>{
    const a=events(prior,id),b=events(current,id);
    const tally=team=>changes(victories(a,team),victories(b,team));
    return [def.name,changes(a.length,b.length),tally('player'),tally('enemy'),tally('draw')];
  });
  const winners=all.filter(g=>g.winner).length;
  const largest=normal.reduce((a,b)=>a.current.peak>=b.current.peak?a:b);
  const fixture=ARMIES[largest.faction].name+' vs '+ARMIES[largest.opponentFaction].name+
    ' ('+largest.teamSize+'v'+largest.teamSize+', seed '+largest.seed+')';
  const duelCount=games=>games.reduce((sum,g)=>sum+g.duels.length,0);
  const objectiveTotal=games=>games.reduce((sum,g)=>sum+g.objectives.length,0);
  const countWest=games=>games.filter(g=>g.winner==='player').length;
  return [
    '# Frontier tactics and faction balance',
    'Run `node games/castlestrike/tests/battle-plan-balance.mjs --report` from the project root to refresh these results. Use `--smoke` for eight test games or `--ladder` for the fixed ladder comparison.',
    '**'+winners+' of '+all.length+' battles** ended in a castle fall within 40 minutes of lane time. Both versions finished '+complete.length+' of '+data.length+' paired fixtures. The tables show **baseline → battle plans**. Each pair used the same seed, starting factions, team size, difficulty and normal economy. The baseline switched off the new tactics, auras, synergies and associated AI planning. Both versions used hero talents, duels and objectives.',
    '## Match length and outcomes',
    'Normal difficulty covered all 15 captain matchups on both sides of the lane in every format. Seeds began at 2033 and increased by 17 per matchup. Team games included the normal allied draft. Duration includes interludes. Median time is shown in minutes and seconds. Winner and duration comparisons exclude unfinished games.',
    table(['Format','West wins','Winner changed','Median wave','Median duration','Games reaching a duel'],summary),
    'The winner changed in '+flipped(normal)+' of '+pairs.length+' completed regular pairs. The median change in matched duration was '+signed(Math.round(timeDelta))+' seconds. The share of troops with a specific order was '+percent(assigned,total)+' across '+total.toLocaleString('en-US')+' regular deployments with battle plans.',
    table(['Order','Troop deployments','Share'],tactics.map(k=>[planLabel[k],count(k),percent(count(k),total)])),
    '## Siege pacing',
    'Automatic damage scaling against structures started at 475 seconds in the baseline. New matches start scaling after the wave 20 duel ('+20*WAVE/10+' seconds of lane time). Gate health is unchanged. The table shows median time to the first breach on either side, sampled every five seconds of lane time. The last two columns count matches out of 30 with a breach before wave 20.',
    table(['Format','Outer breach','Inner breach','Early outer breach','Early inner breach'],breaches),
    '## Captain faction results',
    'Each faction led ten games per format under each rule set. These results include the contribution of allies in 2v2 and 3v3. The final column gives the overall shift in percentage points.',
    table(['Faction','1v1 wins','2v2 wins','3v3 wins','Win rate','Change (pp)'],factionScores.map(f=>f.row)),
    '## Battlefield objectives',
    'The '+normal.length+' regular pairings produced '+changes(objectiveTotal(prior),objectiveTotal(current))+
      ' completed objectives and '+changes(duelCount(prior),duelCount(current))+
      ' duels. West won '+changes(countWest(prior),countWest(current))+
      ' matches. Longer battles can create additional opportunities.',
    table(['Objective','Events','West captures','East captures','Unclaimed'],claims),
    '## AI ladder',
    'Each rank faced one normal captain from each faction in 1v1. Opposing factions rotate with rank and use the matching campaign seed. Each control uses the same opponent and rank bonuses.',
    table(['Opponent','Opponent wins','Winner changed','Median duration','Games reaching a duel'],ranks),
    '## Fixed ladder comparison',
    'These 72 additional games use the new rules. Each opponent plays the same twelve 1v1 fixtures against a normal AI captain. Each captain faction faces two rivals. The matchups, seeds and AI personalities stay fixed while the opponent rank changes. Twelve games per rank give a first comparison.',
    fixedLadder(),
    '## Simulation cost',
    'Two Node '+process.version+' workers on '+process.platform+' '+process.arch+' ran both versions of each fixture, alternating the order between fixtures. Each timing sample covers 50 uninterrupted lane ticks after wave 20. Values are wall-clock milliseconds per tick averaged over that batch. Each game runs at 10 simulation ticks per second. Rendering and input latency require separate device checks. Host load and differences in match length or army size affect these measurements.',
    table(['Format','Peak units','Late batches','p50 ms','p95 ms','p95 change'],performanceRows),
    '## Follow-up checks',
    '- Check early siege pushes across additional seeds. Games with a duel changed from '+reaches(prior)+' to '+reaches(current)+' of '+pairs.length+'.\n'+
    '- Replay '+mover(swings[0])+' and '+mover(swings.at(-1))+' across more seeds. Ten games per format make individual matchups especially influential.\n'+
    '- Compare neighboring ranks across more matchups to separate the effects of scouting and gold bonuses.\n'+
    '- Profile '+fixture+' on physical phones and laptops. This matchup reached '+largest.current.peak+' units with battle plans. The simulation timings cover combat and AI only.'
  ].join('\n\n')+'\n';
}

// Keep both the factions and the bot personalities fixed as difficulty
// changes. The regular campaign fixtures deliberately vary both with rank.
function fixedLadder(){
  const fixtures=FACTION.flatMap((faction,i)=>[1,FACTION.length-1].map(j=>({
    faction,opponentFaction:FACTION[(i+j)%FACTION.length],teamSize:1,seed:4103+17*i+j,
  })));
  const rows=AI_TIERS.map(({name,difficulty,edge})=>{
    const games=fixtures.map(f=>simulate({...f,difficulty,edge},true));
    assert.ok(games.every(g=>g.winner),'Unfinished ladder battle at '+name);
    return [name,fraction(victories(games,'enemy'),games.length),
      games.filter(g=>g.duels.length).length,median(games.map(g=>g.wave))];
  });
  return table(['Opponent','Opponent wins','Games reaching a duel','Median wave'],rows);
}

async function main(){
  const smoke=process.argv.includes('--smoke'),write=process.argv.includes('--report');
  const fixed=process.argv.includes('--ladder');
  if((smoke||fixed)&&write)throw Error('Only a full run can update the report.');
  if(fixed)return console.log(fixedLadder());
  const results=await run(smoke?[field[0],field[30],field[60],ladder.at(-1)]:[...field,...ladder]);
  if(smoke){
    for(const g of results)console.log(g.tier||g.teamSize+'v'+g.teamSize,g.prior.winner,g.current.winner,g.current.wave);
    return;
  }
  const text=report(results);
  if(write)await writeFile(reportUrl,text);
  console.log(text);
}
if(isMainThread)await main();
