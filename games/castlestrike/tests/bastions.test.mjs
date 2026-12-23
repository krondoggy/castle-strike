import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume } from '../skirmish/lineup.js';
import { BASTIONS } from '../skirmish/bastions.js';
import { FACTION } from '../skirmish/armies.js';
import { perspective } from '../skirmish/perspective.js';

// The players buy everything through the real command path. Position the
// assault just before the next volley so it cannot be wiped out en route.
function prepare(faction,order='specialized',east=false){
  const seat=east?3:0,other=east?0:3,team=east?'enemy':'player';
  const g=teams({frontier:true,teamSize:1,humans:[0,3],
    faction:east?'alliance':faction,opponentFaction:east?faction:'alliance'});
  const s=g.state;
  for(const i of [0,3]){
    const l=s.muster.leaders[i];
    l.gold=l.lumber=6000;
    const keep=g.command({type:'keep'},i);
    assert.ok(keep.ok,keep.message);
  }
  if(order==='specialized'){
    const upgrade=g.command({type:'keep'},seat);
    assert.ok(upgrade.ok,upgrade.message);
  }
  const buy=g.command({type:'fortify',id:order},seat);
  assert.ok(buy.ok,buy.message);
  const recruit=(id,slot,i)=>{
    const result=g.command({type:'recruit',id,slot},i);
    assert.ok(result.ok,result.message);
  };
  if(faction==='alliance'&&order==='specialized')recruit('footman',20,seat);
  recruit('ballista',20,other);
  recruit('footman',30,other);
  g.update(order==='archers'?35.9:39.9);
  const get=id=>s.structures.find(b=>b.id===team+'-'+id);
  const gate=get('gate-outer'),tower=get('tower--7'),dir=east?-1:1;
  const [engine,soldier]=['ballista','footman'].map(id=>s.units.find(u=>u.team!==team&&u.unitId===id));
  Object.assign(engine,{x:gate.x+dir*6,z:-8});
  Object.assign(soldier,{x:gate.x+dir*5,z:-10});
  return {g,s,gate,tower,dir,engine,soldier};
}

function continueBoth(g,seconds){
  const copy=resume(g.serialize());
  g.update(seconds);
  copy.update(seconds);
  assert.ok(copy.serialize()===g.serialize(),'bastion effects and combat timers survived reload');
}

test('Wall archers extend their reach against siege, with real arrows still in flight after a breach',()=>{
  const {g,s,gate,engine,soldier}=prepare('alliance','archers');
  engine.x=soldier.x=gate.x+17;
  g.update(.1);
  const arrows=s.projectiles.filter(a=>a.sourceId===gate.id);
  assert.equal(arrows.length,4);
  assert.ok(arrows.every(a=>a.targetId===engine.id&&a.sourceKind==='gate'&&a.kind==='arrow'));
  assert.equal(new Set(arrows.map(a=>a.z)).size,4);
  assert.equal(engine.hp,engine.maxHp);
  gate.hp=0;
  gate.open=1;
  continueBoth(g,1.9);
  assert.ok(engine.hp<engine.maxHp);
  assert.equal(soldier.hp,soldier.maxHp);
  g.update(1.1);
  assert.ok(!s.projectiles.some(a=>a.sourceId===gate.id));
});

test('A mixed assault draws fire across the gate without duplicating a post or targeting distant units',()=>{
  const {g,s,gate,engine,soldier}=prepare('alliance','archers');
  const outOfReach=resume(g.serialize());
  for(const u of outOfReach.state.units)u.x=gate.x+21;
  outOfReach.update(.1);
  assert.ok(!outOfReach.state.projectiles.some(a=>a.sourceId===gate.id));
  engine.x=gate.x+16;
  g.update(.1);
  const shots=s.projectiles.filter(a=>a.sourceId===gate.id);
  assert.equal(shots.filter(a=>a.targetId===engine.id).length,2);
  assert.equal(shots.filter(a=>a.targetId===soldier.id).length,2);
  continueBoth(g,.3);
});

test('Dawn Chapel heals and wards a defender, with no effects from destroyed towers',()=>{
  const {g,s,tower}=prepare('alliance');
  const defender=s.units.find(u=>u.team==='player');
  Object.assign(defender,{x:tower.x+1,z:-7,hp:100,shield:0});
  const ruined=resume(g.serialize());
  ruined.state.structures.find(b=>b.id===tower.id).hp=0;
  ruined.update(.1);
  assert.equal(ruined.state.units.find(u=>u.id===defender.id).hp,100);
  g.update(.1);
  assert.ok(defender.hp>=175);
  assert.equal(defender.shield,80);
  assert.equal(defender.shieldSource.id,tower.id);
  continueBoth(g,1);
});

test('Pitch Cauldron burns a compact ground group, then expires',()=>{
  const {g,tower,engine,soldier}=prepare('horde');
  g.update(.1);
  for(const u of [engine,soldier]){
    assert.ok(u.hp<u.maxHp);
    assert.equal(u.poisons[0].sourceId,tower.id);
    assert.equal(u.poison,10);
  }
  continueBoth(g,3.1);
  assert.equal(engine.poison,0);
});

test('Thornheart roots two ground troops and only regrows a standing gate',()=>{
  const {g,gate,tower,engine,soldier}=prepare('grove');
  gate.hp-=70;
  const copy=resume(g.serialize());
  const breached=copy.state.structures.find(b=>b.id===gate.id);
  breached.hp=0;
  breached.open=1;
  copy.update(.1);
  assert.equal(breached.hp,0);
  g.update(.1);
  assert.equal(gate.hp,gate.maxHp-20);
  assert.equal(engine.rootTime,1.5);
  assert.equal(soldier.rootTime,1.5);
  assert.ok(g.state.effects.some(e=>e.semanticKind==='heal'&&e.sourceId===tower.id&&e.targetId===gate.id));
  continueBoth(g,.6);
});

test('Thunder Spire jumps to the siege engine first and slows both targets',()=>{
  const {g,s,tower,engine,soldier}=prepare('storm');
  g.update(.1);
  const links=s.effects.filter(e=>e.semanticKind==='chain'&&e.sourceId===tower.id);
  assert.deepEqual(links.map(e=>e.targetId),[engine.id,soldier.id]);
  for(const u of [engine,soldier]){
    assert.ok(u.hp<u.maxHp);
    assert.equal(u.slowAmount,.35);
  }
  continueBoth(g,2.1);
  assert.equal(engine.slowAmount,0);
});

for(const [faction,id] of [['undead','skeleton'],['oath','vigil']]){
  test(BASTIONS[faction].name+' raises one temporary guard per tower under attack',()=>{
    const {g,s,gate,tower,engine}=prepare(faction,'specialized',true);
    g.update(.1);
    const guards=()=>s.units.filter(u=>u.summonedBy===tower.id);
    const [guard]=guards();
    assert.equal(guards().length,1);
    assert.equal(guard.unitId,id);
    assert.equal(guard.commander,3);
    assert.equal(guard.team,tower.team);
    assert.ok(guard.x<gate.x);
    assert.equal(guard.lifespan,12);
    assert.equal(guard.targetId,engine.id);
    if(id==='vigil')assert.equal(guard.shield,95);
    const view=perspective(s,3);
    assert.equal(view.units.find(u=>u.id===guard.id).summonedBy,'player-tower--7');
    const forged=JSON.parse(g.serialize());
    forged.units.find(u=>u.id===guard.id).summonedBy='player-tower--7';
    assert.throws(()=>resume(forged));
    continueBoth(g,1);
    // Keep a target at the gate until the next cast. A living guard cannot
    // be duplicated even when the original cooldown elapses.
    for(const u of s.units)if(u.team!==tower.team){
      u.hp=u.maxHp=9000;
      u.damage=1;
      u.rootTime=10;
    }
    continueBoth(g,7.1);
    assert.equal(guards().length,1);
    assert.equal(guards()[0].id,guard.id);
    g.update(4);
    assert.equal(guards().length,0);
  });
}

test('Every kingdom has a unique tower description',()=>{
  assert.deepEqual(Object.keys(BASTIONS).sort(),[...FACTION].sort());
  for(const field of ['name','text'])assert.equal(new Set(Object.values(BASTIONS).map(x=>x[field])).size,6);
});
