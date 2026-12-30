import { legacyCamp, migratedLeader } from './legacy-camp.mjs';
import { CAPACITY, RANKS } from '../skirmish/board.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, position, previewPosition, covered, earnings, bridgeState, timeToWave, timeToTurn, nextPair } from '../skirmish/lineup.js';
import { createGame, restoreGame } from '../src/engine.js';
import { FACTION, TROOPS, CARDS, profile, pack } from '../skirmish/armies.js';
import { createUnitModel } from '../src/unit-models.js';

const act = (g,type,args={}) => {
  const result=g.command({type,...args});
  assert.equal(result.ok,true,result.message);
};
const line = g => g.state.muster.leaders[0].slots;
test('All six armies have ten distinct profiles, silhouettes and named abilities',()=>{
  assert.equal(FACTION.length,6);
  for(const f of FACTION){
    assert.equal(TROOPS[f].length,10);
    assert.ok(TROOPS[f].every(d=>d.faction===f&&d.text&&d.counter&&d.cost>0));
    assert.equal(TROOPS[f].filter(d=>d.hero).length,1);
    assert.ok(TROOPS[f].some(d=>d.canHitAir&&d.cost<=150));
    for(const d of TROOPS[f]){
      const m=createUnitModel(d.model);
      if(d.role==='siege')assert.equal(m.userData.type,'siege');
      assert.ok(m.children.every(c=>c.geometry.attributes.position.array.every(Number.isFinite)));
    }
  }
  for(const key of ['id','name','model','ability'])assert.equal(new Set(Object.values(CARDS).map(d=>d[key])).size,102);
});
test('Each mixed commander fields their own faction, including custom picks and duplicate allies',()=>{
  for(const faction of FACTION){
    const g=teams({faction,seed:103}),s=g.state;
    const fs=s.muster.leaders.map(l=>l.faction);
    assert.deepEqual(new Set(fs),new Set(FACTION));
    assert.equal(g.command({type:'recruit',slot:4,id:TROOPS[fs[1]][0].id}).ok,false);
    act(g,'recruit',{id:TROOPS[faction][0].id,slot:4});act(g,'start');
    for(const step of [0,35,35]){
      g.update(step);
      assert.ok(s.units.every(u=>CARDS[u.unitId].faction===fs[u.commander]));
      assert.equal(resume(g.serialize()).serialize(),g.serialize());
    }
    const changed=JSON.parse(g.serialize());
    changed.units[0].unitId=TROOPS[FACTION.find(f=>f!==CARDS[changed.units[0].unitId].faction)][0].id;
    assert.throws(()=>resume(changed));
  }
  const g=teams({faction:'undead',allies:['undead','horde']});
  assert.deepEqual(resume(g.serialize()).state.muster.leaders.slice(0,3).map(l=>l.faction),['undead','undead','horde']);
});
test('Cinderclan flank pairs trade shielding for attack speed at deployment',()=>{
  const g=teams({faction:'horde'});
  act(g,'recruit',{id:'grunt',slot:4});
  act(g,'recruit',{id:'headhunter',slot:1});
  assert.ok(pack(line(g),1)&&pack(line(g),4));
  assert.equal(covered(line(g),1),false);
  act(g,'move',{slot:1,to:11});
  assert.equal(pack(line(g),4),false);
  act(g,'move',{slot:11,to:1});
  act(g,'start');
  for(const u of g.state.units.filter(u=>u.commander===0)){
    assert.equal(u.attackSpeed,CARDS[u.unitId].attackSpeed/1.15);
    assert.equal(u.shield,0);
  }
});
test('Veilbound summons inherit commander ownership and remain valid after losing their caster',()=>{
  const g=teams({faction:'undead'});
  act(g,'recruit',{id:'necromancer',slot:6});
  act(g,'recruit',{id:'skeleton',slot:9});
  act(g,'start');
  for(let i=0;i<35&&!g.state.units.some(u=>u.summonedBy);i++)g.update(1);
  const raised=g.state.units.filter(u=>u.summonedBy&&u.commander===0);
  assert.equal(raised.length,2);
  assert.ok(raised.every(u=>u.unitId==='skeleton'&&u.slot===6&&!u.formed));
  g.state.units=g.state.units.filter(u=>u.id!==raised[0].summonedBy);
  const copy=resume(g.serialize());
  copy.update(24);
  assert.ok(raised.every(u=>!copy.state.units.some(v=>u.id===v.id)));
});
test('A final Veilbound death heals nearby allies once. Summons and revivals give no heal',()=>{
  for(const kind of ['death','revival','summon']){
    const g=teams({faction:'undead'});
    act(g,'recruit',{id:'skeleton',slot:9});
    act(g,'recruit',{id:'ghoul',slot:8});act(g,'start');
    const [guard,ally]=g.state.units.filter(u=>u.commander===0);
    guard.hp=1;
    guard.resurrected=kind==='death';
    if(kind==='summon'){guard.summonedBy='caster';guard.lifespan=22;}
    guard.poisons=[{sourceId:null,unitId:'headhunter',team:'enemy',amount:100,expiresAt:1}];
    ally.hp=100;
    g.update(.1);
    assert.equal(Math.floor(ally.hp),kind==='death'?132:100);
    assert.equal(guard.hp>0,kind==='revival');
  }
});
test('Soulbell curses its target and nearby troops and has no permanent slow',()=>{
  const g=teams({faction:'undead'});
  g.state.muster.leaders[0].keep=2;
  act(g,'recruit',{id:'graveengine',slot:6});act(g,'start');
  const [engine,...targets]=g.state.units;
  engine.formed=false;engine.x=-5;
  for(const [i,t] of targets.entries()){t.formed=false;t.x=4;t.z=i;t.stunTime=6;}
  g.update(2);
  assert.ok(targets.every(u=>u.curseTime>0&&u.slowTime===0));
  engine.stunTime=5;
  g.update(4);
  assert.ok(targets.every(u=>u.curseTime===0));
});
test('Card and recruitment stats agree for every unit, including ranked heroes',()=>{
  for(const d of Object.values(TROOPS).flat()){
    const g=teams({faction:d.faction}),s=g.state;
    s.gold=s.muster.leaders[0].gold=3000;
    s.muster.leaders[0].keep=3;
    s.wave=6;
    act(g,'recruit',{id:d.id,slot:9});
    act(g,'upgrade',{slot:9});
    act(g,'start');
    const u=s.units.find(v=>v.commander===0);
    for(const [k,v] of Object.entries(profile(d.id,2,7)))assert.equal(u[k],v,d.id+' '+k);
  }
});
const guardSlot=49,archerSlot=42;
const recruits = g => {
  act(g,'recruit',{id:'footman',slot:guardSlot});
  act(g,'recruit',{id:'archer',slot:archerSlot});
};

test('Three safe allied camps feed one mirrored lane with two tower lines per team',()=>{
  const s=teams().state;
  assert.equal(s.structures.length,10);
  for(const side of ['player','enemy']){
    const structures=s.structures.filter(b=>b.team===side);
    assert.equal(structures.filter(b=>b.kind==='castle').length,1);
    assert.equal(structures[0].x,side==='player'?-90:90);
    assert.deepEqual(structures.slice(1).map(b=>[Math.abs(b.x),b.z]),[[42,-13],[42,13],[76,-13],[76,13]]);
  }
  const cells=new Set();
  for(let i=0;i<3;i++)for(let j=0;j<CAPACITY;j++){
    const p=previewPosition(i,j);
    assert.ok(p.x<-90);
    cells.add(p.x+'/'+p.z);
    assert.deepEqual(position(i,j),position(0,j));
    assert.equal(position(i+3,j).x,-position(i,j).x);
    assert.equal(position(i+3,j).z,position(i,j).z);
  }
  assert.equal(cells.size,300);
});

test('Each commander pays independently and only the first pair marches at launch',()=>{
  const g=teams(),s=g.state;
  const leaders=s.muster.leaders;
  assert.equal(leaders.length,6);
  assert.equal(g.command({type:'start'}).ok,false);
  assert.equal(g.command({type:'recruit',id:'grunt',slot:0}).ok,false);
  assert.equal(g.command({type:'recruit',id:'gryphon',slot:0}).ok,false);
  assert.equal(g.command({type:'recruit',id:'footman',slot:CAPACITY}).ok,false);
  const others=structuredClone(leaders.slice(1));
  recruits(g);
  assert.equal(s.gold,90);
  assert.deepEqual(leaders.slice(1),others);
  assert.equal(covered(line(g),archerSlot),true);
  act(g,'move',{slot:archerSlot,to:guardSlot});
  assert.equal(covered(line(g),guardSlot),false);
  act(g,'move',{slot:archerSlot,to:guardSlot});
  act(g,'start');
  assert.equal(s.wave,1);
  assert.deepEqual(leaders.map(l=>l.sent),[2,0,0,2,0,0]);
  for (const u of s.units) {
    assert.equal(u.team,u.commander<3?'player':'enemy');
    assert.deepEqual({x:u.x,z:u.z},position(u.commander,u.slot));
    assert.equal(u.unitId,leaders[u.commander].slots[u.slot].id);
  }
  const [guard,ranger]=s.units.filter(u=>!u.commander);
  assert.equal(ranger.shield,70);
  assert.equal(ranger.escortUntil,41);
  const gap=guard.x-ranger.x;
  g.update(1);
  assert.ok(guard.x>position(0,guardSlot).x);
  assert.ok(Math.abs(guard.x-ranger.x-gap)<.001);
  assert.equal(guard.z,ranger.z);
});

test('Automatic turns rotate every 35s and purchases wait for the owner’s turn at 105s',()=>{
  const g=teams(),s=g.state;
  recruits(g);act(g,'start');
  const ranger=s.units.find(u=>!u.commander&&u.slot===archerSlot);
  act(g,'move',{slot:archerSlot,to:1});
  act(g,'upgrade',{slot:1});
  assert.equal(covered(line(g),1),false);
  assert.equal(ranger.rank,1);
  assert.equal(ranger.slot,archerSlot);
  assert.equal(ranger.shield,70);
  assert.equal(timeToTurn(s),105);
  assert.equal(nextPair(s),1);
  g.update(34.9);
  assert.equal(s.wave,1);
  assert.equal(timeToWave(s),.1);
  g.update(.1);
  assert.equal(s.wave,2);
  assert.equal(timeToWave(s),35);
  assert.equal(timeToTurn(s),70);
  assert.equal(nextPair(s),2);
  const sent=()=>s.muster.leaders.map(l=>l.sent);
  const second=sent();
  assert.ok(second[1]>0&&second[4]>0);
  assert.deepEqual([second[0],second[2],second[3],second[5]],[2,0,2,0]);
  g.update(35);
  assert.equal(nextPair(s),0);
  assert.ok(sent()[2]>0&&sent()[5]>0);
  assert.equal(sent()[1],second[1]);
  assert.equal(sent()[0],2);
  g.update(35);
  assert.equal(s.wave,4);
  const next=s.units.find(u=>!u.commander&&u.slot===1);
  assert.ok(next);
  assert.equal(next.rank,2);
  assert.equal(next.maxHp,Math.round(ranger.maxHp*1.32));
  assert.equal(next.shield,0);
  assert.equal(s.muster.leaders[0].sent,4);
  assert.ok(s.muster.leaders.some(l=>l.plan>2));
});

test('Personal mines refund before combat and continue paying during a push',()=>{
  const g=teams({faction:'horde'}),s=g.state;
  assert.equal(g.command({type:'mine',site:2}).ok,false);
  act(g,'mine',{site:0});
  act(g,'mine',{site:1});
  assert.equal(s.gold,25);
  act(g,'mine',{site:0});
  assert.equal(s.gold,145);
  act(g,'recruit',{id:'grunt',slot:8});act(g,'start');
  assert.equal(earnings(s,0),53);
  assert.equal(earnings(s,1),40);
  g.update(10);
  assert.equal(s.gold,103);
  const enemy=s.units.find(u=>u.team==='enemy');
  enemy.x=-20;enemy.z=5;
  assert.equal(earnings(s,0),53);
  enemy.z=-6;
  assert.equal(earnings(s,0),53);
  g.update(40);
  act(g,'mine',{site:1});
  assert.equal(s.muster.leaders[0].mines[1],2);
  assert.equal(g.command({type:'mine',site:1}).ok,false);
});

test('The bridge pays the whole team without damaging structures at wave launch',()=>{
  const g=teams(),s=g.state;
  recruits(g);act(g,'start');g.update(34.9);
  s.control=.96;
  assert.ok(bridgeState(s).contested);
  assert.deepEqual([0,1,2,3,4,5].map(i=>earnings(s,i)),[40,40,40,40,40,40]);
  for(const u of s.units)if(u.team==='enemy')u.x=14;
  assert.deepEqual([0,1,2,3,4,5].map(i=>earnings(s,i)),[44,44,44,40,40,40]);
  const hp=s.structures.map(b=>b.hp);
  g.togglePause();g.update(10);
  assert.equal(s.wave,1);
  g.togglePause();g.update(.1);
  assert.equal(s.wave,2);
  assert.equal(s.muster.pulse,undefined);
  assert.deepEqual(s.structures.map(b=>b.hp),hp);
});

test('A castle can be reached beyond the old boundary. Only its destruction ends a long game',()=>{
  const g=teams(),s=g.state;
  recruits(g);act(g,'start');
  s.time=999;s.muster.tick=9990;s.wave=29;s.stats.waves=29;s.control=-1;
  const castle=s.structures.find(b=>b.id==='enemy-castle');
  for(const b of s.structures)if(b.kind==='tower')b.hp=0;
  const guard=s.units[0];s.units=[guard];
  guard.x=82;guard.z=0;guard.formed=false;
  g.update(1);
  assert.equal(castle.hp,castle.maxHp);
  assert.equal(s.structures[0].hp,9200);
  assert.equal(s.status,'playing');
  assert.ok(guard.x>83);
  g.update(1);
  assert.ok(guard.x>84);
  const saved=resume(g.serialize());
  const target=saved.state.structures.find(b=>b.id==='enemy-castle');
  target.hp=1;
  saved.update(4);
  assert.equal(saved.state.status,'victory');
  assert.equal(target.hp,0);
});

test('Old simultaneous wave saves keep their purchases, troops and existing damage',()=>{
  const g=teams();
  recruits(g);act(g,'start');g.update(1);
  const s=legacyCamp(g,2);
  // Legacy saves assigned all three armies the same faction on each side.
  for(const [i,l] of s.muster.leaders.entries()){
    delete l.faction;
    if(i%3)l.slots.fill(null);
  }
  delete s.muster.picks;
  s.structures=s.structures.filter(b=>!b.id.includes('inner'));
  for(const b of s.structures){
    b.x=Math.sign(b.x)*(b.kind==='castle'?44:35);
    if(b.kind==='tower'){b.maxHp=3250;b.hp=1625;}
  }
  for(const u of s.units){
    u.rankZ=(Math.floor(u.slot/5)-1)*2;
    u.x=Math.sign(u.x)*(36-u.slot%5*3.15);
  }
  const migrated=resume(s);
  assert.equal(migrated.state.structures.length,10);
  assert.equal(migrated.state.structures[1].hp,1100);
  assert.deepEqual(migrated.state.muster.leaders[0],migratedLeader(g.state.muster.leaders[0]));
  assert.deepEqual(migrated.state.muster.leaders.map(l=>l.faction),Array(3).fill(s.faction).concat(Array(3).fill(s.enemyFaction)));
  assert.equal(migrated.state.units.length,s.units.length);
  assert.equal(resume(migrated.serialize()).serialize(),migrated.serialize());
});

test('Save, resume and replay preserve future decisions and reject malformed or unrelated saves',()=>{
  const g=teams({difficulty:'hard',seed:321});
  recruits(g);
  act(g,'start');g.update(10);
  act(g,'mine',{site:0});
  const save=g.serialize(),restored=resume(save);
  g.update(36);restored.update(36);
  assert.equal(restored.serialize(),g.serialize());
  assert.throws(()=>restoreGame(save));
  assert.throws(()=>resume(createGame().serialize()));
  for (const corrupt of [
    s=>s.muster.leaders.pop(),s=>s.muster.leaders[0].slots[archerSlot].rank=5,
    s=>s.units[0].commander=9,s=>s.muster.leaders[0].mines[0]=3,s=>s.muster.tick++,
    s=>s.structures.pop(),s=>s.structures[3].x++,s=>s.structures[0].team='enemy',
  ]) {
    const state=JSON.parse(save);corrupt(state);
    assert.throws(()=>resume(JSON.stringify(state)));
  }
  const replay=teams({difficulty:'hard',seed:321});
  for(const entry of g.state.muster.log){
    replay.update((entry.tick-replay.state.muster.tick)/10);
    assert.ok(replay.command(entry).ok);
  }
  replay.update(36);
  assert.equal(replay.serialize(),g.serialize());
});

test('Long formation edits stay resumable after command history rolls over',()=>{
  const g=teams({frontier:true}),m=g.state.muster;
  act(g,'recruit',{slot:0,id:'footman'});
  for(let i=0;i<24999;i++)act(g,'move',{slot:i%2,to:1-i%2});
  assert.equal(m.log.length,25000);
  assert.equal(m.logTruncated,undefined);
  assert.equal(g.command({type:'move',slot:0,to:1}).ok,false);
  assert.equal(m.log.length,25000);
  const previous=JSON.parse(g.serialize());
  previous.muster.log.push(...previous.muster.log.slice(-2));
  const recovered=resume(JSON.stringify(previous)).state.muster;
  assert.equal(recovered.logTruncated,true);
  assert.ok(recovered.log.length<25000);
  assert.deepEqual(recovered.leaders,m.leaders);
  act(g,'move',{slot:1,to:2});
  assert.equal(m.logTruncated,true);
  assert.ok(m.log.length<25000);
  assert.deepEqual(m.log.at(-1),{tick:0,type:'move',slot:1,to:2});
  const save=g.serialize(),restored=resume(save);
  assert.equal(restored.serialize(),save);
  for(const game of [g,restored]){
    act(game,'move',{slot:2,to:3});
    game.update(36);
  }
  assert.equal(restored.serialize(),g.serialize());
});

test('A longer opening march still reaches combat before the second wave',()=>{
  const g=teams({seed:2}),s=g.state;
  recruits(g);act(g,'start');
  const guard=s.units.find(u=>u.unitId==='footman');
  g.update(30);
  assert.ok(guard.x>-9 && guard.x<0);
  assert.ok(s.units.every(u=>u.hp===u.maxHp));
  g.update(4);
  assert.ok(s.units.some(u=>u.hp<u.maxHp));
  assert.equal(s.wave,1);
  g.update(1);
  assert.equal(s.wave,2);
});

test('Forge purchases charge one commander and affect only new deployments, including after a save',()=>{
  const g=teams({seed:2}),s=g.state;
  s.muster.leaders[0].keep=2;
  act(g,'recruit',{id:'footman',slot:guardSlot});
  act(g,'start');
  const others=structuredClone(s.muster.leaders.slice(1));
  act(g,'forge',{tech:'health'});
  assert.equal(s.gold,25);
  assert.equal(s.muster.leaders[0].gold,25);
  assert.deepEqual(s.muster.leaders.slice(1),others);
  assert.equal(s.units.find(u=>u.commander===0).maxHp,430);
  const save=g.serialize(),restored=resume(save),replay=teams({seed:2});
  replay.state.muster.leaders[0].keep=2;
  for(const entry of s.muster.log)assert.ok(replay.command(entry).ok);
  for(const tech of ['health','haste','invalid',undefined])assert.ok(!g.command({type:'forge',tech}).ok);
  assert.equal(g.serialize(),save);
  for(const game of [g,restored,replay]){game.update(60);game.update(45);}
  assert.equal(g.serialize(),restored.serialize());
  assert.equal(g.serialize(),replay.serialize());
  assert.equal(s.wave,4);
  assert.equal(s.units.find(u=>u.commander===0).maxHp,460);
  for(const value of [7,-1,0.1,'1',null]){
    const invalid=JSON.parse(save);
    invalid.muster.leaders[0].forge.health=value;
    assert.throws(()=>resume(invalid));
  }
});

test('All 18 forge levels stack with rank, respect the cap and reset next match',()=>{
  const g=teams(),s=g.state,l=s.muster.leaders[0];
  s.gold=l.gold=11000;l.keep=2;
  for(const tech of ['health','power','haste']){
    for(const cost of [180,280,420,600,820,1080]){
      const gold=s.gold;
      act(g,'forge',{tech});
      assert.equal(s.gold,gold-cost);
    }
    assert.equal(g.command({type:'forge',tech}).ok,false);
  }
  assert.equal(s.gold,860);
  act(g,'recruit',{id:'footman',slot:4});
  act(g,'upgrade',{slot:4});
  act(g,'start');
  const u=s.units.find(u=>u.commander===0);
  const base=CARDS.footman;
  assert.equal(u.maxHp,Math.round(base.hp*1.32*1.42));
  assert.equal(u.damage,Math.round(base.damage*1.32*1.36));
  assert.equal(u.attackSpeed,base.attackSpeed/1.24);
  assert.deepEqual(teams().state.muster.leaders[0].forge,{health:0,power:0,haste:0});
});

test('Pre-forge saves retain funds, damage, shields and progress along the old road',()=>{
  const g=teams();
  recruits(g);act(g,'start');g.update(1);
  const s=legacyCamp(g,4);
  for(const l of s.muster.leaders)delete l.forge;
  for(const b of s.structures)b.x=Math.sign(b.x)*(b.kind==='castle'?66:b.id.includes('inner')?54:31);
  s.structures[1].hp=768;
  for(const u of s.units){
    u.x=u.team==='player'?-31:54;
    if(u.escortUntil)u.escortUntil=30;
  }
  const migrated=resume(s),next=migrated.state;
  assert.equal(next.muster.version,9);
  assert.equal(next.gold,90);
  assert.equal(next.structures[1].hp,768);
  assert.equal(next.structures[1].x,-42);
  assert.ok(next.units.every(u=>u.x===(u.team==='player'?-42:76)));
  assert.equal(next.units.find(u=>u.unitId==='archer').escortUntil,41);
  assert.ok(next.muster.leaders.every(l=>l.forge.health===0));
  assert.equal(resume(migrated.serialize()).serialize(),migrated.serialize());
});

function crossingFight(allies=3,enemies=1){
  const g=teams({seed:103}),s=g.state;
  for(let j=0;j<allies;j++)act(g,'recruit',{slot:(j+1)*RANKS-1,id:'footman'});
  const foe=s.muster.leaders[3];
  foe.slots.fill(null);
  for(let j=0;j<enemies;j++)foe.slots[(j+1)*RANKS-1]={id:TROOPS[foe.faction][0].id,rank:1};
  act(g,'start');
  s.units.forEach((u,j)=>{
    u.x=u.team==='player'?-3:3;
    u.z=(j-1)*2;
    u.formed=false;
    u.stunTime=25;
  });
  return g;
}

test('A single defender freezes a larger wave on either side, including through a save and a payday',()=>{
  for(const [a,b,progress] of [[3,1,.695],[1,3,-.695],[3,1,-.93],[1,3,.93],[2,2,0]]){
    const g=crossingFight(a,b),s=g.state;
    s.control=progress;
    s.muster.leaders[0].mines[0]=1;
    const income=s.muster.leaders.map((l,i)=>40+l.mines[0]*7+l.mines[1]*13);
    g.update(1);
    assert.equal(s.control,progress);
    assert.deepEqual(bridgeState(s),{contested:true,pressure:0,owner:0});
    const copy=resume(g.serialize());
    g.update(9);copy.update(9);
    assert.equal(s.control,progress);
    assert.deepEqual(s.muster.ledger.rows.map(l=>l.earned),income);
    assert.equal(copy.serialize(),g.serialize());
  }
});

test('Capture resumes from the frozen value for whichever side clears the full width of the crossing',()=>{
  for(const side of [1,-1]){
    const g=crossingFight(1,1),s=g.state;
    const winner=s.units.find(u=>u.team===(side===1?'player':'enemy'));
    const loser=s.units.find(u=>u!==winner);
    winner.z=11;loser.z=-11;
    s.control=-.95*side;
    g.update(.5);
    assert.equal(s.control,-.95*side);
    loser.x=18*side;
    assert.equal(bridgeState(s).owner,0,'The displaced team cannot collect while the winner recaptures');
    g.update(.1);
    assert.ok(s.control*side>-.95&&s.control*side<-.85);
    s.control=.699*side;
    g.update(.1);
    assert.equal(bridgeState(s).owner,side);
    assert.equal(earnings(s,0),side===1?44:40);
    winner.x=18*side;
    const held=s.control;
    g.update(.1);
    assert.equal(s.control,held);
    assert.equal(bridgeState(s).owner,side);
  }
});

test('Living summons contest but do not capture, and dead or out-of-zone troops cannot stall capture',()=>{
  const s=crossingFight(1,1).state;
  const guard=s.units.find(u=>u.team==='player'),foe=s.units.find(u=>u.team==='enemy');
  foe.summonedBy='caster';
  assert.equal(bridgeState(s).contested,true);
  guard.hp=0;
  assert.deepEqual(bridgeState(s),{contested:false,pressure:0,owner:0});
  guard.hp=1;foe.hp=0;
  assert.ok(bridgeState(s).pressure>0);
  foe.hp=1;foe.x=8;
  assert.ok(bridgeState(s).pressure>0);
  foe.x=0;foe.z=-16;
  assert.ok(bridgeState(s).pressure>0);
});
