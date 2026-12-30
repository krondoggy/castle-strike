import assert from 'node:assert/strict';
import test from 'node:test';
import { teams, resume, KEEP_COST } from '../skirmish/lineup.js';
import { FACTION, TROOPS } from '../skirmish/armies.js';
import { LEGEND } from '../src/legends.js';
import { KEEP_WOOD, HOUSE_COST, PEASANT_COST } from '../skirmish/frontier.js';
import { CAPACITY, pointOf } from '../skirmish/board.js';
import {
  captureFormation, parseFormation, formationCost, savedFormations, storeFormation, deleteFormation,
  queueFormation, practiceBattle, MAX_CODE, MAX_PLANS, buildStatus, buildMessage,
} from '../skirmish/formation-library.js';

const plan=(troops,name='The vanguard',faction='alliance')=>({version:1,name,faction,troops});
const troop=(slot=18,id='footman')=>({slot,id,rank:1});
const first=()=>plan([troop(),troop(15,'archer')]);
const make=options=>teams({frontier:true,teamSize:1,...options});
const act=(g,cmd)=>assert.ok(g.command(cmd).ok,JSON.stringify(cmd));
test('Workshop kits survive export, practice and automatic formation refits',()=>{
  const g=make();
  give(g);
  act(g,{type:'keep'});
  act(g,{type:'recruit',slot:40,id:'ballista',siegeKit:'ram'});
  const leader=g.state.muster.leaders[0];
  const layout=parseFormation(JSON.stringify(captureFormation(leader,'First through the wall')));
  // Direct Strike battles field the engine without its workshop kit.
  const practice=practiceBattle(teams,'horde',layout),engine=practice.state.muster.leaders[3].slots[40];
  assert.equal(engine.id,'ballista');
  assert.equal(engine.siegeKit,undefined);
  act(g,{type:'refit',slot:40,id:'crew'});
  const wallet=leader.gold;
  queueFormation(g.state,layout);
  g.update(1);
  assert.equal(leader.slots[40].siegeKit,'ram');
  assert.equal(leader.gold,wallet);
  assert.throws(()=>queueFormation(make({strongholds:false}).state,layout),/new Frontier/);
  assert.throws(()=>parseFormation(JSON.stringify(plan([{...troop(),siegeKit:'ram'}]))),/loadout/);
});
function storage(){
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v)};
}
function give(g,gold=9999,lumber=9999){
  const l=g.state.muster.leaders[0];
  g.state.gold=l.gold=gold;l.lumber=lumber;
  return l;
}

test('Named formation files keep free positions, rank and path, exclude history and stay separate by faction',()=>{
  const db=storage();
  for(const faction of FACTION){
    const g=make({faction}),l=give(g),id=TROOPS[faction][0].id;
    const point={x:1.432,z:-2.384};
    act(g,{type:'recruit',id,slot:20,point});
    act(g,{type:'upgrade',slot:20});
    act(g,{type:'upgrade',slot:20,branch:2});
    g.update(35);
    assert.ok(l.slots[20].service);
    const p=captureFormation(l,' Arch ');
    assert.deepEqual(p,{version:1,name:'Arch',faction,troops:[{slot:20,id,rank:3,branch:2,point}]});
    assert.deepEqual(parseFormation(JSON.stringify(p)),p);
    assert.equal(storeFormation(p,false,db),true);
    assert.equal(storeFormation({...p,name:'arch'},false,db),false);
    assert.equal(storeFormation({...p,name:'arch'},true,db),true);
    assert.equal(storeFormation({...p,name:'Flank'},false,db),true);
  }
  for(const faction of FACTION){
    const [a,b]=savedFormations(faction,db);
    assert.equal(a.name,'arch');assert.equal(b.name,'Flank');
    assert.equal(a.faction,faction);
    deleteFormation(a,db);
    assert.deepEqual(savedFormations(faction,db),[b]);
  }
  for(let i=1;i<MAX_PLANS;i++)storeFormation({...first(),name:'A'+i},false,db);
  assert.throws(()=>storeFormation(first(),false,db));
  assert.equal(savedFormations('alliance',db).length,MAX_PLANS);
});
test('Import rejects corrupt or impossible plans and ignores unrelated save fields',()=>{
  for(const input of [null,[],{...first(),version:2},plan([]),plan([troop(0,'grunt')]),plan([troop(100)]),
    plan([troop(18),troop(18)]),plan([troop(1,'paladin'),troop(55,'paladin')]),
    plan([troop(1,'colossus'),troop(55,'colossus')]),plan([{...troop(1,'colossus'),rank:2}]),
    plan([{...troop(),rank:3,branch:4}]),plan([{...troop(),branch:1}]),
    plan([{...troop(),point:{x:100,z:0}}]),plan([{...troop(),point:null}]),
    plan([troop(16),{...troop(),point:pointOf(16)}]),plan([troop(0,'toString')]),
    plan([troop()],' '),plan([troop()],'A'.repeat(33)),plan([troop()],'Stored','__proto__')]){
    assert.throws(()=>parseFormation(JSON.stringify(input)));
  }
  assert.throws(()=>parseFormation('x'.repeat(MAX_CODE+1)));
  assert.throws(()=>parseFormation('{'));
  assert.deepEqual(parseFormation(JSON.stringify({...first(),gold:999})),first());
  assert.throws(()=>queueFormation(make({faction:'oath'}).state,first()));
  assert.throws(()=>queueFormation(make({humans:[0,3]}).state,first()));
  assert.throws(()=>queueFormation(make({frontier:false}).state,first()));
});

test('Queue waits for real deliveries, resumes mid-order and replays every purchase from the ordinary log',()=>{
  const g=make(),s=g.state,m=s.muster;
  for(const job of ['gold','lumber'])act(g,{type:'hire',job});
  queueFormation(s,first());
  g.update(1);
  assert.equal(m.leaders[0].slots.filter(Boolean).length,1);
  assert.equal(m.log.length,3);
  assert.match(buildMessage(m),/gold/);
  assert.ok(buildStatus(m));
  const saved=resume(g.serialize());
  for(const game of [g,saved])game.update(59);
  assert.equal(g.serialize(),saved.serialize());
  assert.equal(m.blueprint,undefined);
  assert.deepEqual(m.log.map(c=>c.type),['hire','hire','recruit','recruit']);
  const replay=make();
  for(const cmd of m.log){
    replay.update((cmd.tick-replay.state.muster.tick)/10);
    act(replay,cmd);
  }
  replay.update((m.tick-replay.state.muster.tick)/10);
  assert.equal(replay.serialize(),g.serialize());
});
test('Auto-build uses the shop for Keeps, housing, ranks and branches, including legends',()=>{
  const g=make(),s=g.state,l=give(g);
  const p=plan([...Array.from({length:9},(_,i)=>troop(i)),{...troop(60,'archer'),rank:3,branch:2},troop(90,'colossus')]);
  const {gold,lumber}=formationCost(p);
  assert.equal(lumber,0);
  queueFormation(s,p);
  g.update(1);
  assert.equal(s.muster.blueprint,undefined);
  assert.equal(l.gold,9999-gold-HOUSE_COST.gold-KEEP_COST[1]-KEEP_COST[2]);
  assert.equal(l.lumber,9999-lumber-HOUSE_COST.lumber-KEEP_WOOD[1]-KEEP_WOOD[2]);
  assert.equal(l.keep,3);assert.equal(l.houses,2);
  assert.equal(l.slots[60].branch,2);
  assert.equal(l.slots[90].id,'colossus');
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});
test('Queue reuses and swaps matching troops, pauses on manual edits and never sells blockers',()=>{
  const g=make(),s=g.state,m=s.muster,l=give(g);
  act(g,{type:'recruit',slot:18,id:'archer'});
  act(g,{type:'recruit',slot:15,id:'footman'});
  const gold=l.gold;
  queueFormation(s,first());g.update(.2);
  assert.equal(l.slots[18].id,'footman');
  assert.equal(l.slots[15].id,'archer');
  assert.equal(l.gold,gold);
  queueFormation(s,plan([troop(18,'spearman')]));
  g.update(1);
  assert.equal(m.blueprint.paused,true);
  assert.match(buildMessage(m),/blocking/);
  act(g,{type:'move',slot:18,to:28});
  m.blueprint.paused=false;g.update(1);
  assert.equal(l.slots[18].id,'spearman');
  assert.equal(l.slots[28].id,'footman');
  queueFormation(s,plan([troop(40)]));
  act(g,{type:'move',slot:28,to:27});g.update(1);
  assert.equal(m.blueprint.paused,true);
  assert.equal(l.slots[27].id,'footman');
  delete m.blueprint;g.update(1);
  assert.equal(l.slots[40],null);
  assert.ok(!m.log.some(c=>c.type==='sell'));
});
test('Practice deploys the saved faction against any selected faction and keeps the original enemy for every wave',()=>{
  for(const faction of FACTION){
    const id=TROOPS[faction][0].id;
    const p=plan([{...troop(18,id),rank:3,branch:1},troop(54,LEGEND[faction].id)],'Field drill',faction);
    const g=practiceBattle(teams,'storm',p),s=g.state,m=s.muster;
    assert.equal(s.enemyFaction,faction);assert.equal(s.faction,'storm');
    assert.equal(m.practice,'Field drill');assert.equal(m.campaign,undefined);
    assert.equal(s.gold,formationCost(p,m).gold+PEASANT_COST);
    assert.equal(m.leaders[0].keep,3);assert.equal(m.leaders[3].slots[18].branch,1);
    assert.equal(resume(g.serialize()).serialize(),g.serialize());
    g.update(35);
    assert.equal(s.units.filter(u=>u.team==='enemy').length,2);
    g.update(35);
    assert.deepEqual(captureFormation(m.leaders[3],p.name),p);
  }
});
test('A full plan is valid in practice and corrupt saved queue and practice flags are rejected',()=>{
  const p=plan(Array.from({length:CAPACITY},(_,i)=>troop(i)));
  const g=practiceBattle(teams,'alliance',p);
  assert.equal(g.state.muster.leaders[3].slots.filter(Boolean).length,100);
  queueFormation(g.state,p);
  g.update(3);
  assert.equal(g.state.muster.leaders[0].slots.filter(Boolean).length,100);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
  const fresh=make();queueFormation(fresh.state,first());
  const bad=JSON.parse(fresh.serialize());bad.muster.blueprint.plan.troops[0].slot=123;
  assert.throws(()=>resume(bad));
  const tampered=JSON.parse(fresh.serialize());tampered.muster.practice='Fake practice';
  assert.throws(()=>resume(tampered));
});
