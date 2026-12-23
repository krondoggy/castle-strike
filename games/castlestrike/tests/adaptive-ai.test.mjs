import test from 'node:test';
import assert from 'node:assert/strict';
import {commandAI,planOrders} from '../skirmish/commanders.js';
import {pointOf} from '../skirmish/board.js';

function field(edge=0){
  const leaders=Array.from({length:6},()=>({slots:Array(100).fill(null),keep:3,gold:600,lumber:250}));
  const m={battlePlans:true,leaders,edge,seed:4,humans:[0],tick:3500,teamSize:3};
  const s={muster:m,wave:10,units:[],structures:[],control:0};
  const l=leaders[3];
  const place=(id,j,extra={})=>l.slots[j]={id,rank:1,...extra};
  function report(seat,...ids){
    leaders[seat].lastMarch={wave:7+seat%3,troops:ids.map(id=>({id,rank:1}))};
  }
  const run=(level='hard')=>planOrders(s,3,level);
  return {s,m,l,place,report,run};
}

test('Orders only use earlier public marches and live enemies, never the other camp or the simultaneous deployment',()=>{
  const {s,m,place,report,run}=field();
  const rider=place('knight',9);
  for(const l of m.leaders.slice(0,3)){
    Object.defineProperty(l,'slots',{get(){throw Error('Read a private formation');}});
  }
  report(0,'ballista');
  run('normal');
  assert.equal(rider.tactic,undefined);
  run();
  assert.equal(rider.tactic,'flank');
  m.leaders[0].lastMarch.wave=s.wave;
  run();
  assert.equal(rider.tactic,undefined);
  s.units.push({unitId:'demolisher',hp:80,maxHp:200,team:'player',x:0});
  run('normal');
  assert.equal(rider.tactic,'flank');
  s.units[0].hp=0;
  run('normal');
  assert.equal(rider.tactic,undefined);
});

test('A normal AI reacts to a breach and keeps its siege screen unless the player calls for an attack',()=>{
  const {s,l,m,place,run}=field();
  const rider=place('knight',8),archer=place('archer',4),engine=place('ballista',43);
  l.request={id:'siege',until:m.tick+1};
  run('normal');
  assert.equal(engine.tactic,'siege');
  assert.equal(archer.tactic,undefined);
  m.tick++;
  s.units.push({unitId:'raider',hp:120,maxHp:150,team:'player',x:36});
  run('normal');
  assert.equal(rider.tactic,'hold');
  assert.equal(engine.tactic,undefined);
  l.request={id:'attack',until:m.tick+1};
  run('normal');
  assert.equal(rider.tactic,'flank');
  assert.equal(archer.tactic,'aggressive');
});

test('Warlord reads flank orders, Tyrant scouts every wave and a breach recalls riders',()=>{
  const {s,m,place,report,run}=field();
  const rider=place('knight',8),guard=place('footman',58),engine=place('ballista',53);
  report(0,'grunt');
  m.leaders[0].lastMarch.troops[0].tactic='flank';
  run();assert.equal(guard.tactic,undefined);
  m.edge=1;run();assert.equal(guard.tactic,'escort');
  report(1,'ballista');
  run();assert.equal(rider.tactic,undefined);
  m.edge=2;run();
  assert.equal(rider.tactic,'flank');
  assert.equal(engine.tactic,'siege');
  s.units.push({unitId:'raider',hp:120,maxHp:150,team:'player',x:36});
  run();assert.equal(rider.tactic,'hold');
  assert.equal(engine.tactic,undefined);
});

test('Guards follow real troop positions, preserve the line and never send engineers to bombard',()=>{
  const {l,place,report,run}=field(3);
  const guard=place('footman',9,{point:pointOf(88)});
  const center=place('spearman',49),crew=place('ballista',64,{siegeKit:'crew'});
  const engine=place('ballista',82,{siegeKit:'trebuchet'});
  place('mage',44);
  report(0,'raider','raider');
  run();
  assert.equal(guard.tactic,'escort');
  assert.equal(center.tactic,'hold');
  assert.equal(crew.tactic,undefined);
  assert.equal(engine.tactic,'siege');
  assert.equal(l.gold,600);assert.equal(l.lumber,250);
  const planned=structuredClone(l);
  run();assert.deepEqual(l,planned);
});

test('AI protects an objective file and honors a timely attack request before resuming its own plan',()=>{
  const {m,l,place,report,run}=field(1);
  const north=place('knight',9),south=place('knight',99),mage=place('mage',13);
  report(0,'archer','priest');
  m.objective={phase:'warning',kind:'titan',side:'north',wave:11};
  run();
  assert.equal(north.tactic,'hold');assert.equal(south.tactic,'flank');
  assert.equal(mage.tactic,'aggressive');
  l.request={id:'attack',until:m.tick+1};
  run();assert.equal(north.tactic,'flank');
  m.tick++;run();assert.equal(north.tactic,'hold');
  m.objective.phase='won';run();assert.equal(north.tactic,'flank');
});

test('AI assigns hero orders without overriding a human, formation practice or a legacy game',()=>{
  const {m,l,place,run}=field();
  const hero=place('cassian',48,{tactic:'flank'});
  place('archer',44);
  m.humans.push(3);run();assert.equal(hero.tactic,'flank');
  m.humans.pop();m.practice=true;run();assert.equal(hero.tactic,'flank');
  delete m.practice;delete m.battlePlans;run();assert.equal(hero.tactic,'flank');
  m.battlePlans=true;run();assert.equal(hero.tactic,'hold');
  l.slots[48]=null;l.heroReserve=hero;
  run();assert.equal(hero.tactic,'hold');
});

test('Hard AI places a new archer near Aurelia’s shooter aura but ignores Cassian’s infantry-only aura',()=>{
  function recruit(id,active){
    const {s,l,m,place}=field();
    m.evolution=true;
    m.battlePlans=active;
    Object.assign(l,{heroChoice:id,faction:'alliance',keep:1,houses:1,industry:{gold:0,lumber:0},
      peasants:[{job:'gold'},{job:'gold'}]});
    place(id,3);
    let order;
    commandAI(s,3,(_,cmd)=>{order=cmd;return {ok:true};},'hard',10);
    assert.equal(order.id,'archer');
    return Math.abs(pointOf(order.slot,order).z-pointOf(3).z);
  }
  assert.ok(recruit('aurelia',true)<recruit('aurelia',false));
  assert.equal(recruit('cassian',true),recruit('cassian',false));
});
