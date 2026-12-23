import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume } from '../skirmish/lineup.js';
import { CAPACITY, FIELD, FILES, RANKS, ROW_SPACING, TOWER_Z, position, direction, fileOf, rankOf } from '../skirmish/board.js';
import { legacyPoint } from './legacy-camp.mjs';

function checkSpacing(troops, tolerance) {
  const progress = troops.map(u => {
    const slot = position(u.commander, u.slot, u);
    assert.ok(u.formed && Math.abs(slot.z - u.z) < tolerance, u.unitId + ' must return to its row');
    return (u.x - slot.x) * direction(u.commander);
  });
  assert.ok(Math.max(...progress) - Math.min(...progress) < tolerance, 'Rank spacing must be preserved');
}

test('Full mixed waves keep their shape past both friendly towers and across a clear bridge in both directions', () => {
  for (const commander of [0, 3]) {
    const g = teams({seed:103}), s = g.state;
    for (const i of [0, 3]) {
      const l = s.muster.leaders[i];
      l.keep = 3;
      const ids = i ? ['demolisher','wyvern','headhunter','shaman','raider','grunt']
        : ['ballista','gryphon','archer','priest','knight','footman'];
      l.slots = l.slots.map((_, j) => ({ id: ids[rankOf(j) % ids.length], rank: 1 }));
    }
    assert.ok(g.command({type:'start'}).ok);
    const wave = s.units = s.units.filter(u => u.commander === commander);
    // Editing the next army cannot redirect troops that already marched.
    s.muster.leaders[commander].slots.reverse();
    for (let i = 1; i <= 430; i++) {
      g.update(.1);
      assert.equal(wave.length, CAPACITY);
      checkSpacing(wave, .25);
      if (i > 230) checkSpacing(wave, .001);
      for (const u of wave.filter(u => ['demolisher','ballista'].includes(u.unitId))) {
        for (const t of s.structures.filter(b => b.team === u.team && b.kind === 'tower')) {
          assert.ok(Math.hypot(t.x-u.x, t.z-u.z) >= 1.85);
        }
      }
    }
    assert.ok(wave.every(u => u.x * direction(commander) > 8));
  }
});

test('Survivors pass one another and re-form after fighting, even on a resumed crossing', () => {
  for (const slots of [[49,48],[49,59]]) {
    const g = teams({seed:103}), s = g.state;
    for (const slot of slots) assert.ok(g.command({type:'recruit',slot,id:'footman'}).ok);
    g.command({type:'start'});
    s.units = s.units.filter(u => !u.commander);
    const [a,b] = s.units;
    for (const u of s.units) {
      Object.assign(u, position(0, u === a ? b.slot : a.slot));
      u.x += 55; u.formed = false; u.attacks = 2;
    }
    g.update(.6);
    const copy = resume(g.serialize());
    for (let i = 0; i < 80; i++) {
      g.update(.1); copy.update(.1);
      assert.ok(Math.hypot(a.x-b.x, a.z-b.z) > .89);
    }
    assert.equal(copy.serialize(), g.serialize());
    checkSpacing(s.units, .01);
    assert.ok(a.x > 0);
  }
});

test('Opposite flanks actually engage and the survivors rally when the lane clears', () => {
  const g = teams({seed:103}), s = g.state;
  g.command({type:'recruit',slot:9,id:'footman'});
  g.command({type:'recruit',slot:4,id:'archer'});
  const foe = s.muster.leaders[3];
  foe.slots.fill(null);
  foe.slots[99] = {id:'grunt',rank:1};
  g.command({type:'start'});
  const ours = s.units.filter(u=>!u.commander);
  g.update(30);
  checkSpacing(ours,.01);
  g.update(10);
  assert.ok(ours.some(u=>u.attacks>0));
  s.units = ours; s.projectiles = []; s.pendingAttacks = [];
  g.update(11);
  checkSpacing(ours, .02);
});

function clash(files,legacy=false) {
  // Keep the fixture independent of AI purchases in the other four camps.
  const g=teams({seed:7,humans:[0,1,2,3,4,5]});
  const ranks=legacy?6:RANKS, width=legacy?8:FILES;
  for (const i of [0,3]) {
    const {slots}=g.state.muster.leaders[i];
    slots.fill(null);
    for (const file of i ? files : Array.from({length:width},(_,j)=>j)) {
      const guard=(file+1)*ranks-1,archer=guard-(legacy?3:5);
      slots[guard]={id:i?'grunt':'footman',rank:i?3:1};
      slots[archer]={id:i?'headhunter':'archer',rank:i?3:1};
      if(legacy)for(const slot of [guard,archer])slots[slot].point=legacyPoint(slot);
    }
  }
  assert.ok(g.command({type:'start'}).ok);
  return g;
}

test('All ten files can fight across the bridge with archers behind their own guards',()=>{
  const g=clash([0,1,2,3,4,5,6,7,8,9]);
  const wave=g.state.units.slice();
  assert.equal(wave.length,40);
  assert.equal(position(0,99).z-position(0,9).z,(FILES-1)*ROW_SPACING);
  assert.ok((FILES-1)*ROW_SPACING>20);
  g.update(34);
  for(const u of wave){
    assert.ok(u.attacks>0);
    assert.ok(Math.abs(u.z-u.rankZ)<.3);
    assert.ok(Math.abs(u.z)<FIELD.bridgeZ-.46);
    const target=wave.find(v=>v.id===u.targetId);
    assert.equal(fileOf(target.slot),fileOf(u.slot));
    if(rankOf(u.slot)===4){
      const guard=wave.find(v=>v.commander===u.commander&&v.slot===u.slot+5);
      assert.ok((guard.x-u.x)*direction(u.commander)>4);
    }
  }
});

test('Open wings approach from the sides while troops facing the center fight immediately',()=>{
  const g=clash([4,5]);
  const guards=g.state.units.filter(u=>u.unitId==='footman');
  g.update(33);
  for(const u of [guards[0],guards[9]])assert.ok(Math.abs(u.z)>8 && u.x>-2);
  for(const u of [guards[4],guards[5]])assert.ok(u.attacks>0);
  g.update(3);
  for(const u of guards){
    const crowd=guards.filter(v=>Math.hypot(u.x-v.x,u.z-v.z)<3);
    assert.ok(crowd.length<=guards.length/2,'Both wings should not pile onto one defender');
    const target=g.state.units.find(v=>v.id===u.targetId);
    assert.equal(Math.sign(target.rankZ),Math.sign(u.rankZ));
  }
  g.update(4);
  assert.ok(guards.filter(u=>u.attacks>0).length>=8);
});

test('Both outside files contribute to bridge control and keep their positions across a save',()=>{
  const g=teams({seed:7});
  for(const slot of [9,99])g.command({type:'recruit',id:'footman',slot});
  g.command({type:'start'});
  const s=g.state;
  s.units=s.units.filter(u=>!u.commander);
  g.update(32);
  assert.ok(s.units.every(u=>Math.abs(u.x)<2&&Math.abs(u.z)>10));
  assert.ok(s.control>0);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Narrow-road saves keep tower damage and active troops, then reform at full width',()=>{
  const g=clash([0,7],true);
  g.update(5);
  const old=JSON.parse(g.serialize());
  old.muster.version=7;
  const tower=old.structures[1];
  tower.hp=777;
  for(const b of old.structures)if(b.kind==='tower')b.z=Math.sign(b.z)*7;
  for(const l of old.muster.leaders){
    l.slots.length=48;
    for(const p of l.slots)if(p)delete p.point;
  }
  for(const u of old.units){
    delete u.point;
    u.z=u.rankZ=(Math.floor(u.slot/6)-3.5)*1.52;
  }
  const invalid=structuredClone(old);
  invalid.units[0].rankZ++;
  assert.throws(()=>resume(invalid));
  const next=resume(JSON.stringify(old));
  assert.equal(next.state.structures[1].hp,777);
  assert.equal(next.state.structures[1].z,-TOWER_Z);
  assert.deepEqual(next.state.units.map(u=>u.z),old.units.map(u=>u.z));
  assert.deepEqual(next.state.muster.leaders,g.state.muster.leaders);
  next.update(10);
  checkSpacing(next.state.units.filter(u=>!u.commander),.05);
  assert.equal(resume(next.serialize()).serialize(),next.serialize());
});
