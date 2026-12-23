import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, WAVE } from '../skirmish/lineup.js';
import { WORKS } from '../skirmish/fortifications.js';
import { PEASANT_COST } from '../skirmish/frontier.js';
import { perspective } from '../skirmish/perspective.js';

function battle(options={}){
  const g=teams({frontier:true,teamSize:1,humans:[0,3],opponentFaction:'alliance',...options});
  const s=g.state;
  for(const i of s.muster.humans)s.muster.leaders[i].gold=s.muster.leaders[i].lumber=5000;
  s.gold=s.enemy.gold=5000;
  return g;
}
const building=(s,id)=>s.structures.find(b=>b.id===id);
const work=id=>({type:'fortify',id});
function order(g,cmd,seat=0){
  const result=g.command(cmd,seat);
  assert.ok(result.ok,result.message);
}
function keep(g,seat=0,tier=3){
  for(let i=g.state.muster.leaders[seat].keep;i<tier;i++)order(g,{type:'keep'},seat);
}
function rejected(g,id,seat=0){
  const before=g.serialize();
  assert.equal(g.command(work(id),seat).ok,false,String(id));
  assert.ok(g.serialize()===before,'failed defense order changed funds, buildings or command history');
}

test('The highest allied keep improves the shared castle once per tier without erasing damage',()=>{
  const g=battle({teamSize:3,humans:[0,1,2,3,4,5]}),s=g.state;
  const castle=building(s,'player-castle'),east=building(s,'enemy-castle');
  const base=castle.maxHp;
  castle.hp-=540;
  for(const [i,tier,expected] of [[2,2,2],[1,2,2],[1,3,3],[0,3,3],[2,3,3]]){
    keep(g,i,tier);
    assert.equal(castle.tier,expected);
    assert.equal(castle.maxHp,base+(expected-1)*1000);
    assert.equal(castle.hp,castle.maxHp-540);
    assert.equal(east.maxHp,base);
    assert.ok(s.structures.every(b=>b.tier===(b.team==='player'?expected:1)));
  }
  assert.ok(resume(g.serialize()).serialize()===g.serialize());
});

test('Every defense charges only its buyer, covers both lines, and mirrors for the eastern team',()=>{
  const g=battle({teamSize:3,humans:[0,1,2,3,4,5]}),s=g.state,m=s.muster;
  keep(g,4);keep(g,5);
  const purse=i=>[m.leaders[i].gold,m.leaders[i].lumber,m.ledger.rows[i].spent];
  const captain=purse(3),partner=purse(5);
  for(const [id,{kind,gold,lumber}] of Object.entries(WORKS)){
    const [coins,wood,spent]=purse(4);
    order(g,{...work(id),commander:0},4);
    assert.deepEqual(purse(4),[coins-gold,wood-lumber,spent+gold]);
    assert.deepEqual(purse(3),captain);
    assert.deepEqual(m.log.at(-1),{tick:0,type:'fortify',id,commander:4});
    rejected(g,id,5);
    assert.deepEqual(purse(5),partner);
    const view=perspective(s,3);
    assert.equal(view.muster.forts.player[id],true);
    assert.equal(view.muster.forts.enemy[id],undefined);
    for(const b of view.structures)assert.equal(b[id],b.kind===kind?b.team==='player':undefined);
  }
  assert.ok(resume(g.serialize()).serialize()===g.serialize());
});

test('Keep requirements, first peasant reserve and lumber shortages block purchases atomically',()=>{
  const g=battle(),s=g.state,l=s.muster.leaders[0];
  for(const id of Object.keys(WORKS))rejected(g,id);
  keep(g,0,2);
  for(const id of ['battery','specialized','constructor','unknown',null,['archers']])rejected(g,id);
  s.gold=l.gold=WORKS.archers.gold+PEASANT_COST-1;
  rejected(g,'archers');
  s.gold=++l.gold;
  l.lumber=WORKS.archers.lumber-1;
  rejected(g,'archers');
  l.lumber++;
  order(g,work('archers'));
  assert.equal(l.gold,PEASANT_COST);
  assert.equal(l.lumber,0);
});

test('Iron plating preserves prior damage and ruins stay ruined through all further upgrades',()=>{
  const g=battle(),s=g.state;
  const outer=building(s,'player-gate-outer'),inner=building(s,'player-gate-inner');
  const base=inner.maxHp;
  outer.hp=0;outer.open=1;inner.hp-=425;
  keep(g,0,2);
  order(g,work('reinforced'));
  keep(g);
  order(g,work('archers'));
  assert.equal(outer.hp,0);
  assert.equal(inner.maxHp,Math.round(base*1.35));
  assert.equal(inner.hp,inner.maxHp-425);
  assert.ok(resume(g.serialize()).serialize()===g.serialize());
  const ruined=battle();
  keep(ruined);
  for(const b of ruined.state.structures)if(b.team==='player'&&b.kind!=='castle')b.hp=0;
  for(const id of Object.keys(WORKS))rejected(ruined,id);
});

test('Save validation rejects forged team upgrades and inconsistent structure stats',()=>{
  const g=battle();
  keep(g);
  order(g,work('reinforced'));
  const save=g.serialize();
  assert.ok(resume(save).serialize()===save);
  for(const change of [
    s=>delete s.muster.forts,
    s=>delete s.muster.strongholds,
    s=>s.muster.forts.player.unknown=true,
    s=>s.muster.forts.player.archers=1,
    s=>s.muster.forts.enemy.battery=true,
    s=>s.muster.leaders[0].keep=2,
    s=>building(s,'player-castle').tier=2,
    s=>building(s,'player-gate-inner').reinforced=false,
    s=>building(s,'player-gate-outer').maxHp++,
    s=>building(s,'player-tower--7').battery=true,
    s=>building(s,'enemy-castle').archers=true,
  ]){
    const copy=JSON.parse(save);
    change(copy);
    assert.throws(()=>resume(copy),String(change));
  }
});

function volley(){
  const g=battle(),s=g.state;
  keep(g,0,2);
  order(g,work('archers'));
  order(g,{type:'recruit',id:'footman',slot:40},3);
  g.update(35.9);
  Object.assign(s.units[0],{x:building(s,'player-gate-outer').x+8,z:4,hp:1});
  g.update(.1);
  return g;
}

test('Wall arrows in flight require an equipped gate, valid targets and the right damage',()=>{
  const g=volley();
  const save=g.serialize();
  assert.ok(resume(save).serialize()===save);
  for(const change of [
    p=>p.team='enemy',
    p=>p.sourceId='player-tower--7',
    p=>p.sourceKind='tower',
    p=>p.kind='bolt',
    p=>p.unitId='footman',
    p=>p.damage=99999,
    p=>p.range=18,
    p=>Object.assign(p,{damage:38,range:18}),
    p=>p.targetId='enemy-castle',
    p=>p.targetId=null,
    p=>p.attackType='siege',
    p=>p.charge=true,
    (p,s)=>s.pendingAttacks.push(...s.projectiles.splice(s.projectiles.indexOf(p),1)),
    (p,s)=>{
      delete s.muster.forts.player.archers;
      for(const b of s.structures)if(b.kind==='gate')b.archers=false;
    },
  ]){
    const copy=JSON.parse(save);
    const arrow=copy.projectiles.find(p=>p.sourceKind==='gate');
    assert.ok(arrow);
    change(arrow,copy);
    assert.throws(()=>resume(copy),String(change));
  }
});

test('Arrows left in flight after a kill expire harmlessly across save and resume',()=>{
  const g=volley(),s=g.state;
  const [target]=s.units;
  for(let i=0;i<10&&s.units.length;i++)g.update(.1);
  assert.equal(s.units.length,0);
  assert.ok(s.projectiles.some(p=>p.sourceKind==='gate'&&p.targetId===target.id));
  const copy=resume(g.serialize());
  g.update(2);copy.update(2);
  assert.ok(copy.serialize()===g.serialize());
  assert.equal(s.projectiles.length,0);
  assert.ok(s.structures.every(b=>b.hp===b.maxHp));
});

test('Older matches with and without gates preserve their castle and command rules after reload',()=>{
  for(const gates of [true,false]){
    const g=battle({strongholds:false,gates}),s=g.state;
    const castle=building(s,'player-castle'),base=castle.hp;
    keep(g);
    assert.equal(castle.hp,base);
    assert.equal(castle.tier,undefined);
    assert.equal(s.muster.forts,undefined);
    order(g,{type:'recruit',id:'footman',slot:30});
    g.update(WAVE/10);
    const copy=resume(g.serialize());
    rejected(copy,'archers');
    copy.update(3);g.update(3);
    assert.ok(copy.serialize()===g.serialize());
    const forged=JSON.parse(g.serialize());
    building(forged,'enemy-castle').tier=3;
    assert.throws(()=>resume(forged));
  }
});

test('Iron plating reduces damage from a real siege hit by 15 percent',()=>{
  const g=battle();
  keep(g,0,2);keep(g,3,2);
  order(g,{type:'recruit',slot:40,id:'ballista'},3);
  g.update(WAVE/10);
  const [engine]=g.state.units;
  engine.x=building(g.state,'player-gate-outer').x+engine.range;
  engine.specialReady=g.state.time+10;
  function firstHit(plated){
    const copy=resume(g.serialize());
    if(plated)order(copy,work('reinforced'));
    const gate=building(copy.state,'player-gate-outer');
    for(let i=0;i<50&&gate.hp===gate.maxHp;i++)copy.update(.1);
    assert.ok(gate.hp<gate.maxHp);
    return gate.maxHp-gate.hp;
  }
  assert.ok(Math.abs(firstHit(true)-firstHit(false)*.85)<1e-6);
});

test('The castle gains eight damage per keep upgrade and never inherits tower counterbattery',()=>{
  for(const tier of [1,2,3]){
    const g=battle(),s=g.state;
    keep(g,0,tier);keep(g,3,2);
    if(tier===3)order(g,work('battery'));
    order(g,{type:'recruit',slot:40,id:'ballista'},3);
    g.update(WAVE/10);
    const castle=building(s,'player-castle');
    for(const b of s.structures)if(b.team==='player'&&b!==castle)b.hp=0;
    Object.assign(s.units[0],{x:castle.x+10,z:castle.z});
    g.update(.1);
    const shot=s.pendingAttacks.find(a=>a.sourceId===castle.id);
    assert.equal(shot.targetId,s.units[0].id);
    assert.equal(shot.range,15);
    assert.equal(shot.damage,74+8*(tier-1));
  }
});

test('Counterbattery selects the nearest engine over closer infantry and repair crews',()=>{
  const g=battle();
  keep(g);keep(g,3,2);
  for(const [slot,id,siegeKit] of [[20,'ballista','crew'],[30,'footman'],[40,'ballista'],[50,'ballista','ram']]){
    order(g,{type:'recruit',slot,id,siegeKit},3);
  }
  g.update(WAVE/10);
  const tower=building(g.state,'player-tower--7');
  const unit=slot=>g.state.units.find(u=>u.slot===slot);
  for(const [slot,d] of [[20,6],[30,9],[40,16],[50,18]]){
    Object.assign(unit(slot),{x:tower.x+d,z:tower.z,rootTime:4});
  }
  function shoot(upgrade,outOfRange=false){
    const copy=resume(g.serialize());
    if(upgrade)order(copy,work('battery'));
    if(outOfRange)for(const u of copy.state.units)if(u.slot>=40)u.x+=5;
    copy.update(.1);
    const shot=copy.state.pendingAttacks.find(a=>a.sourceId===tower.id);
    const replay=resume(copy.serialize());
    copy.update(1.1);replay.update(1.1);
    assert.ok(copy.serialize()===replay.serialize());
    assert.ok(copy.state.units.some(u=>u.id===shot.targetId&&u.hp<u.maxHp));
    return shot;
  }
  const normal=shoot(false),counter=shoot(true),fallback=shoot(true,true);
  assert.equal(normal.targetId,unit(20).id);
  assert.equal(counter.targetId,unit(40).id);
  assert.equal(counter.range,19);
  assert.equal(counter.damage,normal.damage*1.6);
  assert.equal(fallback.targetId,normal.targetId);
  assert.equal(fallback.range,normal.range);
  assert.equal(fallback.damage,normal.damage);
});

test('Counterbattery answers siege fire down the center of the wall but cannot reach trebuchets',()=>{
  for(const [upgrade,siegeKit] of [[false,undefined],[true,undefined],[true,'trebuchet']]){
    const g=battle(),s=g.state;
    keep(g);keep(g,3,2);
    if(upgrade)order(g,work('battery'));
    order(g,{type:'recruit',slot:40,id:'ballista',siegeKit},3);
    g.update(WAVE/10);
    const [engine]=s.units,gate=building(s,'player-gate-outer');
    Object.assign(engine,{x:gate.x+engine.range,z:0});
    g.update(1.8);
    assert.equal(engine.targetId,gate.id);
    assert.equal(engine.hp<engine.maxHp,upgrade&&!siegeKit);
  }
});
