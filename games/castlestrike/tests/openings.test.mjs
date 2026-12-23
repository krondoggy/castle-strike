import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTION, TROOPS, covered, pack, unlock } from '../skirmish/armies.js';
import { teams, resume, upgrade, WAVE, firstWave } from '../skirmish/lineup.js';
import { openingPlan } from '../skirmish/openings.js';
import { watchDefenses, defenseLabel } from '../skirmish/defenses.js';
import { population, recruitWait, recruitTicks, remaining, gather } from '../skirmish/frontier.js';

test('Every Vanguard can promote before the 1v1 remarch and recruit before the 2v2 and 3v3 remarch without bridge income',()=>{
  for(const faction of FACTION){
    const match=teams({frontier:true,faction});
    const l=match.state.muster.leaders[0];
    const {orders}=openingPlan(faction,'strike');
    for(const order of orders)assert.ok(match.command(order).ok);
    const times=TROOPS[faction].filter(d=>unlock(d)===1).map(d=>[d.id,recruitTicks(l,d.id,WAVE*3)]);
    const [id,due]=times.sort((a,b)=>a[1]-b[1])[0];
    assert.ok(due>=WAVE&&due<=800,faction+' funds a third troop in '+due/10+'s');
    assert.equal(recruitTicks(l,id,due),Infinity);
    // Advance the workers alone. No bridge gold, combat, sales or bonus resources.
    for(let t=1;t<=Math.max(due,2*WAVE-1);t++){
      l.gold+=gather(l,t);
      match.state.gold=l.gold;
      if(t===2*WAVE-1)assert.ok(l.gold>=upgrade(l.slots[orders[1].slot]),faction+' can promote its guard');
    }
    assert.ok(match.command({type:'recruit',id,slot:22}).ok);
    assert.equal(l.slots.filter(Boolean).length,3);
  }
});

test('Manual starts preserve the treasury, both paid openings deploy on time in every faction',()=>{
  for(const faction of FACTION)for(const choice of ['manual','settle','strike']){
    const {orders,gold,lumber}=openingPlan(faction,choice);
    const match=teams({frontier:true,teamSize:1,faction});
    const l=match.state.muster.leaders[0];
    const expected=choice==='manual'?0:choice==='settle'?1:2;
    for(const order of orders){
      const result=match.command(order);
      assert.ok(result.ok,faction+' '+choice+' '+result.message);
    }
    assert.equal(l.gold,300-gold);
    assert.equal(lumber,0);
    assert.equal(l.lumber,100);
    assert.equal(population(l),expected?3:0);
    assert.deepEqual(l.peasants.map(p=>p.job),!expected?[]:expected===1?['gold','lumber']:['gold']);
    assert.equal(l.slots.filter(Boolean).length,expected);
    assert.equal(match.state.muster.ledger.rows[0].spent,gold);
    assert.equal(match.state.muster.tick,0);
    if(choice==='strike'){
      const rear=orders.at(-1).slot;
      if(faction==='alliance')assert.ok(covered(l.slots,rear));
      if(faction==='horde')assert.ok(pack(l.slots,rear));
    }
    const next=resume(match.serialize());
    next.update(firstWave(next.state.muster)-.1);
    assert.equal(next.state.wave,0);
    next.update(.1);
    assert.equal(next.state.wave,1);
    assert.equal(next.state.muster.leaders[0].sent,expected);
  }
});

test('Custom drafts reserve rivals before Auto deals, permit mirrors and round-trip exact rematches',()=>{
  const draw=m=>m.leaders.map(l=>l.faction);
  for(const teamSize of [1,2,3])for(const seed of [17,38,91]){
    const options={frontier:true,teamSize,seed,faction:'oath',allies:['','grove'],rivals:['oath','','storm']};
    const match=teams(options);
    const {muster:m}=resume(match.serialize()).state;
    assert.equal(m.leaders[3].faction,'oath');
    assert.equal(m.rivals[2],teamSize===3?'storm':'');
    if(teamSize===3){
      assert.equal(m.leaders[5].faction,'storm');
      assert.equal(m.leaders[2].faction,'grove');
    }
    assert.equal(new Set(draw(m)).size,5);
    const rematch=teams({...options,allies:m.picks,rivals:m.rivals,seed:m.seed});
    assert.deepEqual(draw(rematch.state.muster),draw(m));
  }
});

test('Inactive picks never change a smaller draw and online captains keep the assigned factions',()=>{
  for(const config of [{teamSize:1},{teamSize:2,humans:[0,3],opponentFaction:'grove'},{teamSize:3,edge:1}]){
    const options={frontier:true,...config};
    const expected=teams(options);
    const actual=teams({...options,rivals:['','oath','storm']});
    assert.equal(actual.serialize(),expected.serialize());
  }
  const match=teams({frontier:true,rivals:['storm','','']});
  const save=JSON.parse(match.serialize());
  save.muster.rivals[0]='undead';
  assert.throws(()=>resume(JSON.stringify(save)));
});

test('Defense warnings start with new hits, prioritize a castle, and expire by game time',()=>{
  const watch=watchDefenses();
  const structures=teams({frontier:true}).state.structures;
  const [castle,forward,,inner]=structures;
  const east=structures.find(b=>b.team==='enemy'&&b.kind==='castle');
  forward.hp=100;
  assert.deepEqual(watch(structures,10),{});
  forward.hp=80;
  east.hp--;
  assert.deepEqual(watch(structures,11),{player:forward,enemy:east});
  forward.hp=0;
  assert.equal(defenseLabel(watch(structures,12).player),'Forward tower destroyed');
  castle.hp--;
  assert.equal(defenseLabel(watch(structures,13).player),'Castle under attack');
  inner.hp--;
  assert.equal(watch(structures,14).player,castle);
  assert.equal(watch(structures,15).enemy,undefined);
  assert.equal(watch(structures,17).player,inner);
  assert.deepEqual(watch(structures,18),{});
  const gate=structures.find(b=>b.id==='enemy-gate-outer');
  gate.hp--;
  assert.equal(defenseLabel(watch(structures,19).enemy),'Outer gate under attack');
  gate.hp=0;
  assert.equal(defenseLabel(watch(structures,20).enemy),'Outer gate breached');
});

test('Recruit estimates respect a pending transfer and exclude the instant of deployment',()=>{
  const g=teams({frontier:true}),l=g.state.muster.leaders[0];
  assert.ok(g.command({type:'hire',job:'gold'}).ok);
  g.update(3);
  assert.ok(g.command({type:'assign',job:'lumber'}).ok);
  const due=remaining(l.peasants[0],0);
  g.state.gold=l.gold=75;
  assert.match(recruitWait(l,'footman',due+1),new RegExp('cover it in '+Math.ceil(due/10)+'s'));
  assert.doesNotMatch(recruitWait(l,'footman',due),/cover it in/);
  assert.match(recruitWait(l,'archer',due+1),/Assign a miner/);
  g.update(due/10);
  assert.equal(recruitWait(l,'footman',WAVE),'');
  l.lumber=10;
  assert.equal(recruitWait(l,'archer',WAVE),'Need 20 gold. Assign a miner.');
});

test('Hard AI remembers the opposing march after combat and cannot see a replacement in camp',()=>{
  for(const first of ['raider','grunt']){
    const game=teams({frontier:true,teamSize:1,difficulty:'hard',faction:'horde',opponentFaction:'alliance'});
    assert.ok(game.command({type:'recruit',id:first,slot:48}).ok);
    game.update(WAVE/10);
    assert.ok(game.command({type:'sell',slot:48}).ok);
    assert.ok(game.command({type:'recruit',id:first==='raider'?'grunt':'raider',slot:48}).ok);
    // Clear live targets and fund the next hire cycle. The two camps now
    // present opposite evidence to a bot looking at undeployed troops.
    const {state:s}=game,enemy=s.muster.leaders[3];
    s.units.length=0;
    s.enemy.gold=enemy.gold=500;
    enemy.lumber=500;
    game.update(4);
    const orders=enemy.slots.filter(Boolean).map(p=>p.id);
    assert.equal(orders.length,4);
    assert.ok(orders.includes(first==='raider'?'spearman':'priest'));
  }
});
