// Frontier combat uses different costs, specials and march rules from Classic.
// Run this file directly to produce a deterministic round robin for all six.
// Default: two sets of nine armies per faction. --repeat evaluates static
// repeated waves by net building HP, not a win unless a castle actually falls.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { teams, KEEP_COST } from '../skirmish/lineup.js';
import { waveAt } from '../skirmish/campaign.js';
import { ARMIES, CARDS, FACTION, TROOPS, HERO_OPTIONS, unlock } from '../skirmish/armies.js';
import { TRADITIONS } from '../skirmish/traditions.js';
import { LEGEND } from '../src/legends.js';
import { HOUSE_COST, KEEP_WOOD, PEASANT_COST } from '../skirmish/frontier.js';
import { XP_THRESHOLDS, SPELL_TIER, ULTIMATE_TIER, ULTIMATE_LEVEL } from '../skirmish/lane-training.js';
import { canLearn } from '../skirmish/evolution.js';

const stages=[
  {tier:1,wave:1,budgets:[585,420,725],validation:[690,630,560]},
  {tier:2,wave:5,budgets:[990,1260,1610],validation:[1160,1400,1130]},
  {tier:3,wave:11,budgets:[1885,2290,2700],validation:[2180,2460,2040]},
];
const tactics=[
  {name:'line',rows:[4,5,3,6,2,7,1,8,0,9]},
  {name:'wings',rows:[0,9,1,8,2,7,3,6,4,5]},
  {name:'spread',rows:[3,6,1,8,4,5,0,9,2,7]},
];
const role=d=>d.range<4?'line':d.role==='siege'?'siege':'rear';
const canShoot=d=>d.role==='ranged';

// Build a diverse army under the gold cap. Start with a front line and a
// shooter, then prefer the desired roles and avoid duplicate specialists.
export function lineup(faction,stage,tactic){
  const {tier,gold}=stage,all=TROOPS[faction],pool=all.filter(d=>!d.hero&&unlock(d)<=tier);
  const guard=pool.find(d=>d.role==='frontline'),archer=pool.find(canShoot);
  const required=[guard,archer];
  if(tier===1)required.push(tactic.name==='wings'?guard:
    tactic.name==='line'?pool.find(d=>!canShoot(d)&&d.cost>=150):archer);
  if(tier===2)required.push(tactic.name==='line'?all[9]:tactic.name==='wings'?
    pool.find(d=>unlock(d)===2&&role(d)==='line'):pool.find(d=>d.role==='siege'));
  if(tier===3)required.push(...pool.filter(d=>d.role==='flying'||d.role==='siege'),all[9]);
  let best;
  function visit(team,cost,index,penalty){
    if(cost>gold)return;
    const miss=gold-cost;
    const score=Math.max(0,miss-gold*.025)*10+miss*.6+penalty;
    if(!best||score<best.score)best={team,cost,score};
    for(let j=index;j<pool.length;j++){
      const d=pool[j],n=team.filter(t=>t===d).length;
      if(n>=(d.hero?1:3))continue;
      const target=tactic.name==='spread'?role(d)==='rear':tactic.name==='wings'?role(d)==='line':d.role==='support'||d.role==='magic';
      visit([...team,d],cost+d.cost,j,penalty+n*30+(target?0:12));
    }
  }
  visit(required,required.reduce((n,d)=>n+d.cost,0),0,0);
  if(!best||best.cost<gold*.95)throw Error('Budget miss '+faction+' '+tier+' '+tactic.name+' '+best?.cost);
  if(tier===3){
    const choices=HERO_OPTIONS[faction],index=tactics.findIndex(t=>t.name===tactic.name);
    best.team.push(choices[(index+(stage.variant||0)*tactics.length)%choices.length]);
  }
  const counters={line:0,rear:0,siege:0};
  const slots=best.team.map(d=>{
    const r=role(d),i=counters[r]++;
    const column={line:9,rear:4,siege:0}[r];
    return {id:d.id,slot:tactic.rows[i%10]*10+column-Math.floor(i/10)};
  });
  return {faction,cost:best.cost,wood:0,slots};
}

function prepare(g,i,army,stage,tactic){
  const l=g.state.muster.leaders[i];
  // Both teams receive the same building costs on top of the army budget.
  // The first-hire reserve cannot be spent on troops in a small formation.
  const upgrades=costs=>costs.slice(1,stage.tier).reduce((n,c)=>n+c,0);
  l.gold=stage.gold+HOUSE_COST.gold+upgrades(KEEP_COST)+PEASANT_COST;
  l.lumber=stage.lumber+HOUSE_COST.lumber+upgrades(KEEP_WOOD);
  function order(type,fields={}){
    const result=g.command({type,...fields},i);
    if(!result.ok)throw Error(type+' '+army.faction+' '+JSON.stringify(fields)+' '+result.message);
  }
  order('house');
  while(l.keep<stage.tier)order('keep');
  if(stage.tier>=2&&tactic.name!=='spread')order('tradition',{id:TRADITIONS[l.faction][0].id});
  const hero=army.slots.find(p=>CARDS[p.id].hero);
  if(hero){
    order('hero',{id:hero.id});
    const slot=l.slots.findIndex(p=>p?.id===hero.id);
    if(slot!==hero.slot)order('move',{slot,to:hero.slot});
  }
  for(const p of army.slots)if(p!==hero)order('recruit',p);
  if(stage.preset)order('formation',{id:'apply'});
  if(l.gold!==stage.gold+PEASANT_COST-army.cost||l.lumber!==stage.lumber-army.wood)throw Error('Budget mismatch');
  if(stage.tier===3){
    // Compare forms with identical prior XP on each side. Buy each spell
    // through the same commands as a player with that many points.
    const level=[1,3,ULTIMATE_LEVEL][stage.form-1];
    l.heroXp=XP_THRESHOLDS[level-1];
    for(const choice of [1,4,2,3].slice(0,level))order('learn',{tier:SPELL_TIER,choice});
    if(level>=ULTIMATE_LEVEL)order('learn',{tier:ULTIMATE_TIER,choice:1});
    if(canLearn(g.state.wave,0,l))order('learn',{tier:0,choice:stage.passive});
    // Simulate prior deployments only for fixed-stage comparisons.
    if(stage.form>1)l.sent=l.heroMarches=stage.form-1;
  }
}

export function battle(a,b,stage,tactic,seed,repeat=false){
  const g=teams({frontier:true,heroDraft:stage.tier===3,faction:a.faction,opponentFaction:b.faction,seed,teamSize:1,humans:[0,3]});
  const s=g.state,leaders=s.muster.leaders;
  if(stage.tier===3){s.wave=stage.wave-1;s.muster.tick=waveAt(s.muster,s.wave);s.time=s.muster.tick/10;}
  prepare(g,0,a,stage,tactic);prepare(g,3,b,stage,tactic);
  // Skip only the empty preparation clock. The production engine handles
  // deployment, movement, targeting, specials, healing, deaths and structures.
  s.wave=stage.wave-1;s.muster.tick=waveAt(s.muster,stage.wave)-1;s.time=s.muster.tick/10;
  g.update(.1);
  if(s.units.length!==a.slots.length+b.slots.length)throw Error('Deployment failed');
  if(stage.tier===3&&s.units.filter(u=>u.heroStage===stage.form).length!==2)throw Error('Wrong hero form');
  // Troops already on the road retain their complete deployed stats. Leave
  // the camps empty after this one deployment for an isolated wave.
  if(!repeat)for(const i of [0,3])leaders[i].slots.fill(null);
  const start=s.time;
  let west,east;
  do{
    g.update(1);
    west=s.units.filter(u=>u.team==='player'&&u.hp>0);
    east=s.units.filter(u=>u.team==='enemy'&&u.hp>0);
  }while(s.status==='playing'&&(repeat||west.length&&east.length)&&s.time-start<(repeat?175:90));
  const fort=team=>s.structures.filter(b=>b.team===team).reduce((sum,b)=>sum+b.hp,0);
  const pressure=fort('player')-fort('enemy');
  const victory=s.status==='victory'?1:s.status==='defeat'?-1:0;
  const [westUltimates,eastUltimates]=[0,3].map(i=>s.muster.ledger.rows[i].ultimates||0);
  const field=army=>army.reduce((n,u)=>n+(u.summonedBy?0:CARDS[u.unitId].cost*u.hp/u.maxHp),0);
  return {
    west:a.faction,east:b.faction,tier:stage.tier,tactic:tactic.name,seed,form:stage.form,
    result:victory||(repeat?Math.sign(pressure):Number(!!west.length)-Number(!!east.length)),
    victory,westUltimates,eastUltimates,
    seconds:Math.round(s.time-start),pressure,
    value:Math.round(field(west)-field(east)),
  };
}

function rates(runs,f){
  const games=runs.filter(g=>g.west===f||g.east===f);
  const total=key=>games.reduce((n,g)=>n+(g.west===f?1:-1)*g[key],0);
  return {score:+(50+50*total('result')/games.length).toFixed(1),
    value:Math.round(total('value')/games.length)||0,fort:Math.round(total('pressure')/games.length)||0};
}
export function scenarios({repeat=false,form,sets=[0,1],legends=false}={}){
  const armies=[];
  for(const variant of sets)for(const spec of stages)for(const [j,tactic] of tactics.entries()){
    if((form||legends)&&spec.tier!==3)continue;
    const gold=(variant?spec.validation:spec.budgets)[j];
    const stage={variant,tier:spec.tier,wave:spec.wave,gold,lumber:0};
    if(stage.tier===3){
      stage.form=form||(repeat?1:j+1);
      stage.passive=variant?2:1;
    }
    const rosters=FACTION.map(f=>lineup(f,stage,tactic));
    if(legends){
      // Both sides get the same additional budget. Keep the basic army,
      // passive, hero form and outside lanes identical to the control run.
      stage.gold+=LEGEND.alliance.cost;
      for(const r of rosters){
        const d=LEGEND[r.faction];
        r.slots.push({id:d.id,slot:tactic.rows[0]*10+(d.range<4?8:2)});
        r.cost+=d.cost;
      }
    }
    armies.push({stage,tactic,rosters});
  }
  return armies;
}
export function tournament({seeds=1,repeat=false,sets,form,preset=false,legends=false}={}){
  const armies=scenarios({repeat,form,sets,legends}),runs=[];
  for(const [fixture,{stage,tactic,rosters}] of armies.entries()){
    if(preset)stage.preset=true;
    for(const a of rosters)for(const b of rosters)if(a!==b)for(let k=0;k<seeds;k++){
      const seed=(0x6a09e667+Math.imul(k,0x9e3779b9))>>>0;
      runs.push({fixture,...battle(a,b,stage,tactic,seed,repeat)});
    }
  }
  const summary=FACTION.map(f=>({faction:ARMIES[f].name,
    ...Object.fromEntries(stages.filter(t=>!(form||legends)||t.tier===3).map(t=>['keep'+t.tier,rates(runs.filter(g=>t.tier===g.tier),f).score])),
    ...rates(runs,f),
  }));
  return {repeat,summary,armies,runs};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  const option=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
  const seeds=Number(option('--seeds',1));
  if(!Number.isInteger(seeds)||seeds<1||seeds>20)throw Error('Choose 1 to 20 seeds');
  const form=Number(option('--hero-stage',0));
  if(![0,1,2,3].includes(form))throw Error('Choose hero stage 1, 2 or 3');
  const set=option('--set','both');
  if(!['both','1','2'].includes(set))throw Error('Choose --set 1, 2 or both');
  // Isolated CLI process only. Restore the changed card fields while holding
  // the simulation, costs, formations and new hero abilities constant.
  const before=args.includes('--before');
  if(before){
    const baseline=JSON.parse(await readFile(new URL('./frontier-baseline.json',import.meta.url),'utf8'));
    for(const [id,fields] of Object.entries(baseline))Object.assign(CARDS[id],fields);
    console.log('Using the pre-tuning card statistics.');
  }
  const report=tournament({seeds,repeat:args.includes('--repeat'),sets:set==='both'?[0,1]:[Number(set)-1],form,preset:args.includes('--presets'),legends:args.includes('--legends')});
  report.before=before;
  console.table(report.summary);
  const victories=report.runs.filter(r=>r.victory).length;
  console.log(report.runs.length,'trials,',report.runs.filter(r=>r.result===0).length,'draws,',
    victories,'castle '+(victories===1?'victory.':'victories.'));
  console.log('Scores count ties as half. The field value and fort columns show the average surviving army value and building HP margins.');
  console.log('Controlled '+(report.repeat?'175-second building pressure':'single-wave combat')+' results only. These are not player win rates.');
  if(args.includes('--out'))await writeFile(option('--out'),JSON.stringify(report,null,2));
}
