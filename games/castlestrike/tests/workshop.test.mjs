import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume,WAVE} from '../skirmish/lineup.js';
import {TROOPS} from '../skirmish/armies.js';
import {ESCORTS} from '../skirmish/siege-workshop.js';
import {inspectUnit} from '../skirmish/inspection.js';
// These checks count exact waves on the original clock, which older saves and
// replays still use. quick-start.test.mjs covers the 30-second first wave.

function battle(faction='alliance'){
  const game=teams({quickStart:false,frontier:true,teamSize:1,humans:[0,3],faction,opponentFaction:'horde'});
  const s=game.state,l=s.muster.leaders[0];
  l.keep=2;
  l.gold=s.gold=5000;
  l.lumber=2500;
  return game;
}
function hire(game,slot,siegeKit){
  const id=TROOPS[game.state.faction].find(d=>d.role==='siege').id;
  const result=game.command({type:'recruit',id,slot,...(siegeKit?{siegeKit}:{})});
  assert.ok(result.ok,result.message);
}
const deploy=g=>g.update(WAVE/10);
const gate=g=>g.state.structures.find(b=>b.id==='enemy-gate-outer');
function restore(g){
  const save=g.serialize(),next=resume(save);
  assert.ok(save===next.serialize(),'save round trip');
  return next;
}

test('A refit only changes the next march; all four kits coexist in one formation',()=>{
  const g=battle(),s=g.state;
  [undefined,'ram','trebuchet','tower','crew'].forEach((kit,i)=>hire(g,20+i*10,kit));
  deploy(g);
  const [standard,ram,treb,tower,crew]=[20,30,40,50,60].map(n=>s.units.find(u=>u.slot===n));
  assert.ok(ram.maxHp>standard.maxHp&&ram.armor>standard.armor&&ram.range<3);
  assert.ok(treb.range===22&&treb.damage>standard.damage&&treb.maxHp<standard.maxHp);
  assert.ok(tower.range<3&&tower.maxHp>ram.maxHp);
  assert.ok(crew.damage<standard.damage&&crew.range===8);
  assert.ok(g.command({type:'refit',slot:30,id:'trebuchet'}).ok);
  assert.ok(g.command({type:'refit',slot:50,id:'standard'}).ok);
  assert.equal(ram.siegeKit,'ram');
  assert.equal(tower.siegeKit,'tower');
  const same=restore(g);
  for(const match of [g,same])deploy(match);
  assert.ok(g.serialize()===same.serialize());
  const next=s.units.filter(u=>u.age<1);
  assert.equal(next.find(u=>u.slot===30).range,treb.range);
  assert.equal(next.find(u=>u.slot===50).siegeKit,undefined);
  assert.ok(s.muster.leaders[0].lastMarch.troops.some(t=>t.id==='ballista'&&t.siegeKit==='crew'));
});

test('Only regular artillery can take valid fittings in new Frontier games',()=>{
  const g=battle();
  for(const [id,siegeKit] of [['footman','tower'],['ballista','unknown'],['ballista','constructor'],['ballista',false]]){
    assert.equal(g.command({type:'recruit',id,slot:10,siegeKit}).ok,false);
  }
  assert.ok(g.command({type:'recruit',slot:10,id:'footman'}).ok);
  assert.equal(g.command({type:'refit',slot:10,id:'ram'}).ok,false);
  hire(g,20,'ram');
  assert.equal(g.command({type:'refit',slot:20,id:'ram'}).ok,false);
  assert.equal(g.command({type:'refit',slot:20,id:'unknown'}).ok,false);
  deploy(g);
  const invalid=mutate=>{
    const copy=JSON.parse(g.serialize());
    mutate(copy);
    assert.throws(()=>resume(copy));
  };
  invalid(s=>s.muster.leaders[0].slots[10].siegeKit='tower');
  invalid(s=>s.units.find(u=>u.slot===20).repairAt=1);
  invalid(s=>s.units.find(u=>u.slot===20).unloaded=true);
});

test('Field engineers repair the weakest nearby engine, skip healthy troops and respect saved cooldowns',()=>{
  // Use Cinderclan to measure base repairs without Sunward's healing bonus.
  const g=battle('horde');
  hire(g,40,'crew');hire(g,50,'ram');hire(g,60,'trebuchet');
  deploy(g);
  const [crew,ram,treb]=['crew','ram','trebuchet'].map(kit=>g.state.units.find(u=>u.siegeKit===kit));
  assert.equal(crew.repairAt,undefined);
  ram.hp-=100;treb.hp-=160;
  g.update(.5);
  assert.equal(treb.hp,treb.maxHp-75);
  assert.ok(treb.hasteTime>0);
  assert.equal(ram.hp,ram.maxHp-100);
  const next=restore(g);
  for(const match of [g,next])match.update(2.9);
  assert.equal(treb.hp,treb.maxHp-75);
  assert.equal(treb.hasteTime,0);
  for(const match of [g,next])match.update(.1);
  assert.equal(treb.hp,treb.maxHp);
  assert.ok(next.serialize()===g.serialize());
});

test('Each faction unloads exactly two temporary infantry on a breach, never across a standing wall',()=>{
  for(const [faction,escort] of Object.entries(ESCORTS)){
    const g=battle(faction);
    hire(g,40,'tower');
    deploy(g);
    const [tower]=g.state.units,b=gate(g);
    tower.x=b.x-3;
    g.update(.5);
    assert.equal(g.state.units.length,1);
    b.hp=0;
    g.update(.1);
    const soldiers=g.state.units.filter(u=>u.assault);
    assert.equal(soldiers.length,2,faction);
    assert.ok(soldiers.every(u=>u.summonedBy===tower.id&&u.unitId===escort&&u.x>b.x&&u.lifespan===18));
    const copy=restore(g);
    for(const match of [g,copy])match.update(1);
    assert.ok(copy.serialize()===g.serialize(),faction);
    assert.equal(g.state.units.filter(u=>u.assault).length,2);
    g.update(18);
    assert.equal(g.state.units.filter(u=>u.assault).length,0);
  }
});

test('Artillery training improves repairs and close attacks without firing a ranged spell',()=>{
  const g=battle('horde'),s=g.state,leader=s.muster.leaders[0];
  const id=TROOPS.horde.find(d=>d.role==='siege').id;
  hire(g,40,'crew');hire(g,50,'ram');
  const plan=()=>inspectUnit(s,{commander:0,slot:50}).stats;
  const baseline=plan().damage;
  assert.ok(g.command({type:'keep'}).ok);
  assert.ok(g.command({type:'skill',id}).ok);
  assert.ok(plan().damage>baseline);
  deploy(g);
  const ram=s.units.find(u=>u.siegeKit==='ram'),crew=s.units.find(u=>u.siegeKit==='crew');
  assert.equal(ram.damage,plan().damage);
  ram.hp-=200;
  g.update(.5);
  assert.equal(ram.maxHp-ram.hp,100);
  const b=gate(g);
  crew.x=b.x-7;ram.x=b.x-2;
  g.update(4);
  for(const u of [ram,crew]){
    assert.ok(u.attacks>0);
    assert.equal(u.specialReady,0);
  }
  restore(g);
});

test('A trebuchet can bombard a defended wall from beyond regular artillery range',()=>{
  const g=battle();
  hire(g,40,'trebuchet');deploy(g);
  const [engine]=g.state.units,b=gate(g);
  engine.x=b.x-22;
  engine.specialReady=g.state.time+10;
  g.update(4);
  assert.ok(b.hp<b.maxHp);
  assert.ok(b.x-engine.x>21);
  assert.equal(engine.hp,engine.maxHp);
});

test('Rams double siege damage per attack point, while crews only inflict ordinary damage',()=>{
  for(const [kit,power] of [['ram',6.4],['crew',.14],[undefined,3.2]]){
    const g=battle();
    hire(g,40,kit);
    deploy(g);
    const [engine]=g.state.units,b=gate(g);
    engine.x=b.x-engine.range;
    // Isolate the ordinary attack. Sunlance's separate Gate Spike can
    // otherwise arrive before the slower projectile reaches the gate.
    engine.specialReady=g.state.time+10;
    for(let n=0;n<50&&b.hp===b.maxHp;n++)g.update(.1);
    assert.ok(Math.abs(b.maxHp-b.hp-engine.damage*power)<1e-6,String(kit));
  }
});
