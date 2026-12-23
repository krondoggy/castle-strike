import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, bridgeState, WAVE } from '../skirmish/lineup.js';
import { FIELD } from '../skirmish/board.js';
import { TROOPS } from '../skirmish/armies.js';
import { UNIT_MAP } from '../src/data.js';

// Use real recruits, attack windups, projectiles and march orders. Keep the
// other seats human so no AI purchases can change the isolated assaults.
function battle(faction='alliance',options={}){
  return teams({frontier:true,teamSize:1,humans:[0,3],faction,opponentFaction:'alliance',...options});
}
function recruit(g,id,seat=0,slot=40){
  const l=g.state.muster.leaders[seat];
  l.gold=l.lumber=5000;l.keep=3;
  if(!seat)g.state.gold=l.gold;
  const result=g.command({type:'recruit',id,slot},seat);
  assert.ok(result.ok,result.message);
}
function gate(g,team='enemy',line='outer'){
  const b=g.state.structures.find(b=>b.id===team+'-gate-'+line);
  assert.equal(b?.kind,'gate',team+' '+line);
  return b;
}
function restore(g){
  const save=g.serialize(),copy=resume(save);
  assert.ok(copy.serialize()===save,'gate state must round-trip unchanged');
  return copy;
}

test('Each bank has two defended gates, and both new ends of the bridge count for control',()=>{
  const g=battle(),s=g.state;
  assert.equal(s.structures.filter(b=>b.kind==='gate').length,4);
  for(const team of ['player','enemy']){
    const towers=s.structures.filter(b=>b.team===team&&b.kind==='tower');
    assert.equal(towers.length,4);
    for(const row of ['outer','inner']){
      const b=gate(g,team,row);
      assert.equal(b.team,team);
      assert.equal(towers.filter(t=>t.x===b.x+(team==='player'?-3:3)).length,2);
      assert.ok(b.hp>0&&b.hp===b.maxHp&&b.open===0);
    }
  }
  assert.equal(FIELD.bridgeX,14);
  recruit(g,'footman');recruit(g,'footman',3);
  g.update(WAVE/10);
  const west=s.units.find(u=>u.team==='player'),east=s.units.find(u=>u.team==='enemy');
  west.x=-13.5;east.x=14.5;
  assert.ok(bridgeState(s).pressure>0);
  east.x=13.5;
  assert.deepEqual(bridgeState(s),{contested:true,pressure:0,owner:0});
  west.x=-14.5;
  assert.ok(bridgeState(s).pressure<0);
});

test('Gate saves reject invalid openings or missing walls and preserve older matches',()=>{
  const g=battle();
  gate(g).open=1.5;
  assert.throws(()=>resume(g.serialize()));
  g.state.structures.splice(g.state.structures.indexOf(gate(g)),1);
  assert.throws(()=>resume(g.serialize()));
  const older=restore(battle('alliance',{gates:false}));
  assert.ok(!older.state.structures.some(b=>b.kind==='gate'));
  assert.equal(older.state.structures.length,10);
});

test('Every faction can hit attackers in the center of both walls, on either bank',()=>{
  for(const faction of Object.keys(TROOPS))for(const team of ['player','enemy']){
    const west=team==='player';
    const g=battle(west?faction:'alliance',{opponentFaction:west?'alliance':faction});
    recruit(g,'archer',west?3:0);
    g.update(WAVE/10);
    for(const line of ['outer','inner']){
      const copy=restore(g),s=copy.state,[u]=s.units,b=gate(copy,team,line);
      if(line==='inner')for(const t of s.structures)if(t.team===team&&Math.abs(t.x)<Math.abs(b.x))t.hp=0;
      Object.assign(u,{x:b.x+(west?1:-1)*(u.range+1),z:0});
      copy.update(.1);
      const shots=s.pendingAttacks.filter(a=>a.targetId===u.id);
      assert.equal(shots.length,2,faction+' '+team+' '+line);
      assert.ok(shots.every(a=>a.sourceKind==='tower'&&a.sourceId.includes('inner')===(line==='inner')));
      const replay=restore(copy);
      copy.update(1.5);replay.update(1.5);
      assert.equal(s.telemetry.events.filter(e=>e.targetId===u.id&&e.kind==='damage').length,2);
      assert.ok(copy.serialize()===replay.serialize());
    }
  }
});

test('Tower support covers the near half of a wall and stops when it falls',()=>{
  for(const z of [-1,1])for(const breached of [false,true]){
    const g=battle();
    recruit(g,'footman');
    g.update(WAVE/10);
    const s=g.state,[u]=s.units,b=gate(g);
    Object.assign(u,{x:b.x-u.range-1,z:z*.25});
    if(breached)b.hp=0;
    g.update(.1);
    const shots=s.pendingAttacks.filter(a=>a.targetId===u.id);
    assert.equal(shots.length,breached?0:1);
    if(!breached)assert.equal(shots[0].sourceId,'enemy-tower-'+(z*7));
  }
});

test('The second commander marches through both friendly gates, even with a different faction',()=>{
  const g=battle('alliance',{teamSize:2,humans:[0,1,3,4],allies:['horde']});
  recruit(g,'grunt',1);
  g.update(WAVE/10);g.update(WAVE/10);
  const [u]=g.state.units;
  assert.equal(u.commander,1);
  let copy;
  for(const line of ['inner','outer']){
    const b=gate(g,'player',line);
    assert.ok(u.x<b.x);
    let opening=false;
    for(let n=0;n<200&&u.x<b.x;n++){
      g.update(.1);copy?.update(.1);
      if(b.open>0&&b.open<1){
        opening=true;
        copy??=restore(g);
      }
    }
    assert.ok(opening&&u.x>=b.x&&b.open===1,line+' should be raised for the march');
    g.update(5);copy.update(5);
    assert.equal(b.open,0,line+' closes behind the wave');
    assert.equal(b.hp,b.maxHp);
    assert.ok(copy.serialize()===g.serialize(),'opening animation advances identically after reload');
  }
});

test('An open friendly gate still holds mirror-faction attackers against the far edge of the wall',()=>{
  const g=battle();
  recruit(g,'footman');recruit(g,'gryphon',0,50);recruit(g,'footman',3);
  g.update(WAVE/10);
  const b=gate(g),s=g.state;
  const infantry=s.units.find(u=>u.unitId==='footman'&&u.commander===0);
  const flier=s.units.find(u=>u.unitId==='gryphon');
  const guard=s.units.find(u=>u.commander===3);
  Object.assign(guard,{x:b.x+2,z:-13,rootTime:5});
  Object.assign(infantry,{x:b.x-2.5,z:14.8});
  Object.assign(flier,{x:b.x-3,z:11});
  for(let i=0;i<30;i++){
    g.update(.1);
    assert.ok(infantry.x<b.x&&flier.x<b.x);
    assert.ok([...s.pendingAttacks,...s.projectiles].every(a=>a.sourceId!==b.id));
  }
  assert.equal(b.open,1);
  assert.ok(b.hp>0&&b.hp<b.maxHp);
  assert.ok(infantry.attacks>0&&flier.attacks>0);
  assert.ok(infantry.z>10,'outside files can strike locally without converging on the center');
  assert.ok(infantry.hp<infantry.maxHp||flier.hp<flier.maxHp,'the towers still fire');
  assert.ok(s.structures.every(t=>t===b||t.hp===t.maxHp),'gate shields the structures behind it');
});

test('Friendly files steer clear of gate piers and then return to their assigned rows',()=>{
  const g=battle();
  for(const slot of [30,60])recruit(g,'footman',0,slot);
  g.update(WAVE/10);
  const first=g.state.units.slice();
  for(const line of ['inner','outer']){
    const b=gate(g,'player',line);
    for(let n=0;n<240&&first.some(u=>u.x<b.x+6);n++){
      g.update(.1);
      for(const u of first)if(Math.abs(u.x-b.x)<1){
        assert.equal(b.open,1);
        assert.ok(Math.abs(u.z)<3,'clear the inner piers');
      }
    }
    for(const u of first){
      assert.ok(u.x>=b.x+6);
      assert.ok(Math.abs(u.z-u.rankZ)<.05);
    }
  }
});

test('Raising skeletons beside the enemy wall cannot spawn them inside the defenses',()=>{
  const g=battle('undead');
  recruit(g,'necromancer');g.update(WAVE/10);
  const [caster]=g.state.units,b=gate(g);
  Object.assign(caster,{x:b.x-1.5,z:0,abilityCooldown:0});
  g.update(.1);
  assert.ok(g.state.units.some(u=>u.summonedBy===caster.id));
  for(let i=0;i<20;i++){
    assert.ok(g.state.units.every(u=>u.x<b.x));
    g.update(.1);
  }
});

test('The west bank still has its second wall after the outer defenses fall',()=>{
  const g=battle();
  recruit(g,'ballista',3);g.update(WAVE/10);
  const s=g.state,[engine]=s.units,inner=gate(g,'player','inner');
  for(const b of s.structures)if(b.team==='player'&&b.x>inner.x)b.hp=0;
  Object.assign(engine,{x:inner.x+engine.range,z:12});
  g.update(5);
  assert.ok(inner.hp>0&&inner.hp<inner.maxHp);
  assert.equal(inner.open,0);
  assert.ok(s.structures.filter(b=>b.x<inner.x).every(b=>b.hp===b.maxHp));
  restore(g);
});

test('Siege still breaches early, but bonus damage in new matches starts after the first duel',()=>{
  function firstStrike(at,battlePlans=true){
    const g=battle('alliance',{battlePlans});
    recruit(g,'ballista');g.update(WAVE/10);
    const s=g.state,[u]=s.units,b=gate(g);
    s.time=at;s.muster.tick=at*10;s.wave=s.stats.waves=Math.floor(s.muster.tick/WAVE);
    Object.assign(u,{x:b.x-u.range,z:0});
    for(let n=0;n<50&&b.hp===b.maxHp;n++)g.update(.1);
    assert.ok(b.hp>0&&b.hp<b.maxHp);
    return (b.maxHp-b.hp)/u.damage;
  }
  const early=firstStrike(200);
  assert.equal(firstStrike(650),early);
  assert.ok(firstStrike(650,false)>early*1.9);
  assert.ok(firstStrike(820)>early*1.9);
});

test('Every faction can bring a siege engine to break gates much faster than infantry',()=>{
  function firstHit(faction,id){
    const g=battle(faction);
    recruit(g,id);g.update(WAVE/10);
    const [u]=g.state.units,b=gate(g);
    Object.assign(u,{x:b.x-u.range,z:0});
    for(let n=0;n<50&&b.hp===b.maxHp;n++)g.update(.1);
    assert.ok(b.hp>0&&b.hp<b.maxHp,id+' must land a hit');
    assert.equal(b.open,0);
    return (b.maxHp-b.hp)/u.damage;
  }
  const ordinary=firstHit('alliance','footman');
  for(const [faction,army] of Object.entries(TROOPS)){
    const engine=army.find(d=>UNIT_MAP[d.id].role==='siege');
    assert.ok(firstHit(faction,engine.id)>ordinary*4,faction+' siege bonus per point of attack');
  }
});

test('Siege breaches an intact wall, the front line goes through, and the breach survives reload',()=>{
  const g=battle();
  recruit(g,'footman');
  for(const slot of [20,30,50,60])recruit(g,'ballista',0,slot);
  g.update(WAVE/10);
  const s=g.state,b=gate(g),u=s.units.find(u=>u.unitId==='footman');
  for(const t of s.units)t.x=b.x-t.range;
  u.z=0;
  let copy;
  for(let n=0;n<300&&b.hp>0;n++){
    assert.ok(s.units.every(t=>t.x<b.x));
    g.update(.1);copy?.update(.1);
    if(!copy&&s.projectiles.some(p=>p.targetId===b.id))copy=restore(g);
  }
  assert.equal(b.hp,0);
  assert.ok(copy,'a siege projectile was saved in flight');
  assert.ok(g.serialize()===copy.serialize(),'restored shots must breach on the same tick');
  const breached=restore(g);
  for(let n=0;n<60&&u.x<=b.x;n++){g.update(.1);breached.update(.1);}
  assert.ok(u.hp>0&&u.x>b.x);
  assert.ok(breached.serialize()===g.serialize(),'both copies advance past the same ruins');
  assert.equal(gate(g,'enemy','inner').hp,gate(g,'enemy','inner').maxHp);
});
