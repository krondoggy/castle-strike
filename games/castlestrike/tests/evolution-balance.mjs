// Run explicitly, outside the normal unit tests. Rebuild the checked-in
// report with --report. --duels skips all lane matches, --smoke only
// checks a small number of fixtures. Two workers at most, with no network.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {autobattle, WAVE} from '../skirmish/lineup.js';
import {FACTION, ARMIES, HERO_OPTIONS, CARDS} from '../skirmish/armies.js';
import {challengeOptions} from '../skirmish/campaign.js';
import {AI_TIERS} from '../skirmish/ai-tiers.js';
import {createDuel, stepDuel} from '../skirmish/duel-combat.js';
import {TIERS,canLearn} from '../skirmish/evolution.js';

const rewards=['banner','treasury','reinforcements','fortification','arcane'];
const cutoff=2400;
const sizeList=[1,2,3];
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const percentile=(a,q)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*q)-1];
function median(a){
  const sorted=[...a].sort((x,y)=>x-y);
  return (sorted[Math.floor((a.length-1)/2)]+sorted[Math.floor(a.length/2)])/2;
}
const pct=x=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'–';
const clock=t=>Math.floor(Math.round(t)/60)+'m '+String(Math.round(t)%60).padStart(2,'0')+'s';
const score=()=>({games:0,points:0});
function count(s,points){
  s.games++;
  s.points+=points;
}
const rate=s=>s.points/s.games;
const pairings=FACTION.flatMap((f,i)=>FACTION.slice(i+1).map(g=>[f,g]));
const field=seed=>sizeList.flatMap(teamSize=>pairings.flatMap(([a,b],i)=>
  [[a,b],[b,a]].map(([faction,opponentFaction])=>({faction,opponentFaction,teamSize,seed:seed+17*i}))));
const normal=field(2033);
const controls=normal.filter(m=>m.teamSize===1).map(m=>({...m,objectives:false,control:true}));
const ladder=offset=>AI_TIERS.flatMap(({name},tier)=>FACTION.map((f,i)=>({
  ...challengeOptions(f,tier,tier-1,FACTION[(i+tier+offset)%FACTION.length]),tier:name
})));

function simulate(fixture){
  // Keep the earlier hero balance report reproducible. The battle-plan
  // comparisons measure the current rules against this exact baseline.
  const g=autobattle({...fixture,battlePlans:false}),s=g.state,m=s.muster;
  assert.equal(m.evolution,true,'Evolution must be active');
  assert.equal(!!m.objectives,fixture.objectives!==false,'Check objective switch');
  // Five-second chunks average out timer resolution. Exclude pauses for
  // drafts, duels and reward screens from the lane timing distribution.
  const late=[];
  let elapsed=0;
  while(s.time<cutoff&&s.status==='playing'){
    const before=m.tick;
    const start=performance.now();
    g.update(Math.min(5,cutoff-s.time));
    const ms=performance.now()-start;
    if(before>=20*WAVE&&m.tick-before===50)late.push(ms/50);
    if(++elapsed>cutoff/3)throw Error('The simulation failed to advance');
  }
  const commanders=m.leaders.filter((_,i)=>i%3<fixture.teamSize);
  const duels=m.duels||[];
  for(const l of commanders)if(s.wave>=5){
    assert.ok(l.heroChoice&&l.heroXp>=0,'Expected a drafted hero');
    for(const i of TIERS.keys())if(canLearn(s.wave,i,l)){
      assert.ok(l.build?.[i]>0&&l.build[i]<=(i===2?2:3),'Missing unlocked AI talent');
    }
  }
  for(const d of duels){
    assert.ok(d.winner==='draw'?!d.reward:rewards.includes(d.reward),'Unexpected duel reward');
  }
  assert.ok(['victory','defeat','playing'].includes(s.status));
  const winner=s.status==='victory'?'player':s.status==='defeat'?'enemy':null;
  return {...fixture, winner, wave:s.wave, seconds:s.time+(m.breakTicks||0)/10, peak:s.stats.peakUnits,
    late,duels,objectives:m.objectiveHistory||[]};
}

async function simulateAll(list){
  const completed=[];
  await Promise.all([0,1].map(index=>new Promise((resolve,reject)=>{
    const batch=list.flatMap((fixture,i)=>i%2===index?[{i,fixture}]:[]);
    const worker=new Worker(new URL(import.meta.url),{workerData:{batch}});
    worker.on('message',({i,result})=>{
      completed.push([i,result]);
      if(completed.length%12===0)console.error('Finished '+completed.length+'/'+list.length+' matches');
    });
    worker.on('error',reject);
    worker.on('exit',code=>code===0?resolve():reject(Error('Worker stopped '+code)));
  })));
  assert.equal(completed.length,list.length);
  return completed.sort(([a],[b])=>a-b).map(([,result])=>result);
}

const heroes=FACTION.flatMap(faction=>HERO_OPTIONS[faction].map(h=>({
  faction, heroChoice:h.id, heroMarches:3
})));
assert.equal(new Set(heroes.map(h=>h.heroChoice)).size,30);

// L9 orthogonal array. Every pair of three-choice talents appears in
// all nine combinations for each hero and opponent. Vary both heroes'
// ultimate choices independently, then repeat the fixture from the east.
function build(n,r,wave){
  if(!wave)return [0,0,0,0,0];
  const a=n%3,b=Math.floor(n/3);
  return [a+1,b+1,r,wave>=25?(a+b)%3+1:0,wave>=30?(a+2*b)%3+1:0];
}
function tournament(wave,smoke){
  const stats=heroes.map(score);
  const talents=TIERS.map((_,i)=>Array.from({length:i===2?2:3},score));
  const ult=heroes.map(()=>[score(),score()]);
  let games=0,draws=0,timeouts=0,westWins=0;
  function fight(i,j,left,right){
    const leaders=[{...heroes[i],build:left},null,null,{...heroes[j],build:right}];
    const d=createDuel({wave:wave||30,difficulty:'normal',muster:{evolution:true,laneTraining:true,duelPacing:true,swordplay:true,teamSize:1,leaders}});
    assert.ok(d.cover?.length,'Expected bridge cover');
    assert.deepEqual(d.fighters[0].build,left);
    assert.deepEqual(d.fighters[1].build,right);
    while(!stepDuel(d))assert.ok(d.tick<1000,'Duel did not return');
    assert.ok(['draw','player','enemy'].includes(d.winner));
    for(const f of d.fighters)assert.ok(Number.isFinite(f.hp+f.x+f.z),'Nonfinite fighter');
    const win=d.winner==='draw'?.5:Number(d.winner==='player');
    count(stats[i],win);
    count(stats[j],1-win);
    for(const [tier,pick] of left.entries())if(pick)count(talents[tier][pick-1],win);
    for(const [tier,pick] of right.entries())if(pick)count(talents[tier][pick-1],1-win);
    if(wave){
      count(ult[i][left[2]-1],win);
      count(ult[j][right[2]-1],1-win);
    }
    if(d.fighters.every(f=>f.hp>0))timeouts++;
    if(win===.5)draws++;
    westWins+=win;
    games++;
  }
  for(let i=0;i<heroes.length;i++)for(let j=i+1;j<heroes.length;j++){
    if(smoke&&j!==i+1)continue;
    for(let n=0;n<(wave?9:1);n++){
      for(const a of wave?[1,2]:[0])for(const b of wave?[1,2]:[0]){
        const x=build(n,a,wave),y=build((n*2+i*5+j)%9,b,wave);
        fight(i,j,x,y);
        fight(j,i,y,x);
      }
    }
  }
  return {stats,talents,ult,games,draws,timeouts,westWins};
}

function table(heading,rows){
  return [heading,heading.map((_h,i)=>i?'---:':'---'),...rows]
    .map(row=>'| '+row.join(' | ')+' |').join('\n');
}
function heroResults([base,first,full]){
  const total=base.games+first.games+full.games;
  const rows=heroes.map((h,i)=>[
    CARDS[h.heroChoice].name,pct(rate(base.stats[i])),pct(rate(first.stats[i])),
    pct(rate(full.stats[i])),...full.ult[i].map(s=>pct(rate(s)))
  ]);
  const strongest=full.stats.map(rate).map((r,i)=>({r,name:rows[i][0]})).sort((a,b)=>b.r-a.r);
  return [
    '## Controlled hero duels',
    total.toLocaleString('en-US')+' normal 1v1 duels cover all 30 heroes against all 29 other heroes, both sides. '+
      'Every fight uses bridge cover and fire vents. Baseline uses no talents. At waves 20 and 30 each hero fights '+full.stats[0].games.toLocaleString('en-US')+
      ' times using nine balanced talent patterns with every combination of the two ultimates. Draws score half.',
    table(['Setup','Duels','West score','Draws','Both alive at time'],
      [base,first,full].map((t,i)=>[['Baseline','Wave 20','Wave 30'][i],t.games,pct(t.westWins/t.games),t.draws,t.timeouts])),
    '### Score by talent position at wave 30',
    table(['Tier','First','Second','Third'],TIERS.map(({name},i)=>
      [name,...full.talents[i].map(s=>pct(rate(s))),...(i===2?['–']:[])])),
    'Choices share a slot across different hero kits. Overall scores can hide a strong individual match-up. '+
      'The last two columns below split the wave 30 score by ultimate. '+
      'The first head-to-head checks for human play are '+strongest[0].name+' and '+strongest.at(-1).name+
      ', the extremes in this bot sample.',
    table(['Hero','Baseline','Wave 20','Wave 30','First ult','Second ult'],rows)
  ].join('\n\n');
}
function matchResults(all,repeat){
  const games=all.filter(r=>!r.tier&&!r.control);
  const sample=games.filter(g=>g.teamSize===1),paired=all.filter(r=>r.control);
  assert.equal(games.length,90);
  assert.equal(paired.length,sample.length);
  const closed=games.filter(g=>g.winner);
  const results=games.flatMap(g=>g.duels.map(d=>({...d,champion:g.winner})));
  const deciders=results.filter(d=>d.winner!=='draw'&&d.champion);
  const victories=list=>list.filter(r=>r.winner==='player').length;
  const timing=sizeList.map(n=>{
    const group=games.filter(g=>g.teamSize===n),done=group.filter(g=>g.winner),late=group.flatMap(g=>g.late);
    return [n+'v'+n,done.length+'/'+group.length,victories(done),median(done.map(g=>g.wave)),
      clock(median(done.map(g=>g.seconds))),group.filter(g=>g.duels.length).length,
      Math.max(...group.map(g=>g.peak)),late.length,median(late).toFixed(3),percentile(late,.95).toFixed(3)];
  });
  const objectives=games.flatMap(g=>g.objectives);
  const pairs=paired.map((other,i)=>{
    const game=sample[i];
    for(const field of ['faction','opponentFaction','seed'])assert.equal(game[field],other[field]);
    return {game,other};
  }).filter(({game,other})=>game.winner&&other.winner);
  const seconds=mean(pairs.map(({game,other})=>game.seconds-other.seconds));
  const houseRow=faction=>[ARMIES[faction].name,...sizeList.map(size=>{
    const group=closed.filter(g=>g.teamSize===size&&(g.faction===faction||g.opponentFaction===faction));
    const wins=group.filter(g=>faction===(g.winner==='player'?g.faction:g.opponentFaction));
    return wins.length+'/'+group.length;
  })];
  const rankRow=t=>{
    const group=all.filter(g=>g.tier===t.name);
    return [t.name,group.filter(r=>r.winner==='enemy').length,group.filter(r=>!r.winner).length,median(group.map(g=>g.wave))];
  };
  const checkRow=runs=>{
    const field=runs.filter(g=>!g.tier&&!g.control),claims=field.flatMap(g=>g.objectives);
    return [field[0].seed,victories(field)+'/'+field.length,victories(claims)+'/'+claims.length,
      ...AI_TIERS.map(t=>runs.filter(g=>g.tier===t.name&&g.winner==='enemy').length)];
  };
  return [
    '# Frontier balance pass',
    'Reproduce with `node games/castlestrike/tests/evolution-balance.mjs --report`. The simulator uses fixed seeds and two workers. Timings vary by host. Run `--duels` for the hero tables alone.',
    '## Castle battles',
    all.filter(g=>g.winner).length+' of '+all.length+' battles ended in a castle fall within 40 minutes of lane time. '+
      'The normal sample includes all 15 faction pairs on both sides in all three formats. Seeds start at 2033 and advance by 17 per pair. Team games use the normal allied draft. Times include interludes. Cutoffs are excluded from victory and duration summaries.',
    table(['Format','Finished','West wins','Median wave','Median time','Reached duel','Peak units','Late batches','p50 ms','p95 ms'],timing),
    'Timings measure Node '+process.version+' on '+process.platform+' '+process.arch+
      '. Each batch measures five simulated seconds of lane play after wave 20, divided by 50 ticks. '+
      'The percentiles exclude interlude batches. Rendering, input latency and mobile frame rates need separate browser checks.',
    table(['Captain faction','1v1 wins','2v2 wins','3v3 wins'],FACTION.map(houseRow)),
    'Each ladder opponent faced a normal captain six times, cycling all six local challenges and rotating the friendly faction per rank. Small samples can reverse neighboring ranks.',
    table(['Opponent','Wins in 6','Cutoffs','Median wave'],AI_TIERS.map(rankRow)),
    '## Duels and objectives in normal battles',
    results.length+' duels finished. The teams drew in '+results.filter(d=>d.winner==='draw').length+' of them. The team that won a decisive duel also won the match in '+
      deciders.filter(d=>d.winner===d.champion).length+' of '+deciders.length+
      ' cases. Several duels can come from one match. Stronger teams may win both contests.',
    table(['Reward','Picks'],rewards.map(k=>[k,results.filter(d=>d.reward===k).length])),
    'In '+pairs.length+' matched 1v1 runs with and without objectives, '+pairs.filter(({game,other})=>game.winner!==other.winner).length+
      ' changed winner. Objectives changed mean play time by '+(seconds>0?'+':'')+seconds.toFixed(1)+' seconds. The change includes how commanders respond to a warning.',
    table(['Objective','West claims','East claims','Unclaimed'],['shrine','mine','outpost','titan'].map(k=>
      [k,...['player','enemy','draw'].map(w=>objectives.filter(e=>e.kind===k&&e.winner===w).length)])),
    '### Sensitivity to the seed and opponent',
    'An additional 90 normal matches start at seed 3571 with the same increments. Another 36 ladder games shift the opponent by two factions while keeping each challenge’s own seed. The last six columns count wins by each ladder opponent in six games.',
    table(['Field seed','West wins','West claims',...AI_TIERS.map(t=>t.name)],[checkRow(all),checkRow(repeat)]),
    'These are reproducible AI outcomes under the sampled conditions. Human win rates, mixed team synergies and the best build for an individual hero need separate testing.'
  ].join('\n\n');
}

async function main(){
  const flags=process.argv.slice(2);
  const smoke=flags.includes('--smoke'),duelsOnly=flags.includes('--duels'),report=flags.includes('--report');
  if(report&&(duelsOnly||smoke))throw Error('Only a complete run can replace the report.');
  const primary=[...normal,...controls,...ladder(0)];
  const fixtures=smoke?[normal[0],normal[30],normal[60],primary.at(-1)]:
    [...primary,...field(3571),...ladder(2)];
  const matches=duelsOnly?null:await simulateAll(fixtures);
  const duels=[0,20,30].map(wave=>tournament(wave,smoke));
  if(smoke){
    console.log(matches?.map(g=>[g.teamSize,g.wave,g.winner,g.duels.length]));
    console.log(duels.map(d=>d.games));
    return;
  }
  const reportMatches=matches&&matchResults(matches.slice(0,primary.length),matches.slice(primary.length));
  const output=[reportMatches,heroResults(duels)].filter(Boolean).join('\n\n')+'\n';
  if(report)await writeFile(new URL('EVOLUTION-BALANCE.md',import.meta.url),output);
  console.log(output);
}
if(isMainThread)await main();
else for(const {i,fixture} of workerData.batch)parentPort.postMessage({i,result:simulate(fixture)});
