import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, WAVE, PICK_TICKS } from '../skirmish/lineup.js';
import { HEROES } from '../skirmish/heroes.js';
import { CARDS } from '../skirmish/armies.js';
import { drainBattleCues } from '../skirmish/battle-cues.js';
import { DUEL_SKILLS } from '../skirmish/duel-skills.js';
import { activeBuild, fighterKit, laneUltimate, options, readyTier, TIERS } from '../skirmish/evolution.js';
import { REWARD_TICKS, REWARDS, pendingReward, rotationReward } from '../skirmish/duel-rewards.js';
import { inspectUnit } from '../skirmish/inspection.js';
import { serviceSheet } from '../skirmish/reports.js';
import { laneCooldown } from '../skirmish/lane-spells.js';
import { SPELL_TIER, XP_THRESHOLDS } from '../skirmish/lane-training.js';
// These checks count exact waves on the original clock, which older saves and
// replays still use. quick-start.test.mjs covers the 30-second first wave.

const learn=(tier,choice)=>({type:'learn',tier,choice});
const reward=id=>({type:'reward',id});
function order(g,cmd,i=0){
  const r=g.command(cmd,i);
  assert.ok(r.ok,r.message);
}
function tick(g,n){
  for(;n>0;n-=WAVE)g.update(Math.min(WAVE,n)/10);
}
function restore(g){
  const save=g.serialize(),copy=resume(save);
  assert.ok(copy.serialize()===save,'Expected a complete save round trip');
  return copy;
}
function invalid(g,edit){
  const save=JSON.parse(g.serialize());
  edit(save);
  assert.throws(()=>resume(JSON.stringify(save)));
}
function draft(size=1,ai=false,laneTraining=true){
  const humans=ai?[0]:size===1?[0,3]:[0,1,2,3,4,5];
  const g=teams({quickStart:false,frontier:true,faction:'alliance',opponentFaction:'alliance',teamSize:size,humans,seed:70,laneTraining});
  tick(g,WAVE*5);
  order(g,{type:'hero',id:'cassian'});
  if(!ai)order(g,{type:'hero',id:'paladin'},3);
  if(size>1)tick(g,PICK_TICKS);
  return g;
}
function won(size=1,side='player'){
  const g=draft(size),m=g.state.muster;
  tick(g,15*WAVE);
  const d=m.interlude;
  assert.equal(d.kind,'duel');
  assert.equal(g.command(reward('treasury')).ok,false);
  for(const f of d.fighters)if(f.team!==side)f.hp=0;
  for(let n=0;n<d.duration&&m.interlude;n++)g.update(.1);
  assert.equal(m.duels[0].winner,side);
  assert.equal(m.tick,WAVE*20);
  return restore(g);
}

test('All 30 heroes keep their own base spells and can switch to a distinct lane and duel ultimate',()=>{
  const names=new Set();
  for(const id of Object.keys(HEROES)){
    const k=DUEL_SKILLS[id],original=JSON.stringify(k);
    const build=[1,1,2,3,1],kit=fighterKit({unitId:id,build});
    assert.deepEqual(TIERS.map((_,i)=>options(id,i,build).length),[3,3,2,3,3]);
    assert.equal(laneUltimate(id,build).name,kit.r.name);
    assert.notEqual(kit.r.name,k.r.name);
    assert.ok(kit.r.cooldown<k.r.cooldown);
    assert.ok(kit.q.cooldown<k.q.cooldown);
    assert.ok(laneCooldown(kit.q,true)<laneCooldown(kit.q));
    assert.ok(kit.q.kind==='ward'||kit.q.radius>k.q.radius);
    assert.equal(JSON.stringify(k),original);
    names.add(kit.r.name);
  }
  assert.equal(names.size,30);
});

test('Archived wave talents are free and permanent. Lane snapshots wait for a march, the duel copies the latest build',()=>{
  const g=draft(1,false,false),s=g.state,m=s.muster,l=m.leaders[0];
  assert.equal(g.command({type:'talent',id:'cassian',branch:1,capstone:1}).ok,false);
  // This fixture gives only one side talents. Keep the castles alive long
  // enough to test the second duel regardless of when the gate is breached.
  function sustain(n){
    for(;n>0;n-=50){
      for(const b of s.structures)if(b.kind==='castle')b.hp=b.maxHp;
      tick(g,Math.min(n,50));
      assert.equal(s.status,'playing');
    }
  }
  for(const [i,w] of [7,12,17,25,29].entries()){
    sustain(w*WAVE-m.tick-1);
    assert.equal(g.command(learn(i,1)).ok,false);
    tick(g,1);
    assert.equal(readyTier(s.wave,l.build),i);
    const funds=[l.gold,l.lumber];
    for(const choice of [0,.5,'1',4,i===2?3:-1])assert.equal(g.command(learn(i,choice)).ok,false);
    order(g,learn(i,[2,1,2,3,1][i]));
    assert.equal(g.command(learn(i,1)).ok,false);
    assert.deepEqual([l.gold,l.lumber],funds);
    if(w===7){
      assert.equal(s.units.filter(u=>u.commander===0).at(-1).build,undefined);
      invalid(g,save=>save.muster.leaders[0].build[1]=2);
    }
    if(w===17){
      const slot=l.slots.findIndex(u=>u?.id==='cassian');
      const planned=inspectUnit(s,{commander:0,slot});
      assert.match(serviceSheet(planned),/Iron Citadel/);
      tick(g,WAVE);
      const unit=s.units.filter(u=>u.commander===0).at(-1);
      assert.deepEqual(unit.build,l.build);
      assert.equal(unit.damage,planned.stats.damage);
      assert.match(serviceSheet(inspectUnit(s,unit.id)),/Iron Citadel/);
      tick(g,WAVE*2);
      assert.deepEqual(m.interlude.fighters[0].build,l.build);
      assert.equal(g.command(learn(3,1)).ok,false);
      restore(g);
      tick(g,m.interlude.duration);
    }
    restore(g);
  }
  assert.equal(activeBuild(l,29)[4],0);
  assert.equal(activeBuild(l,30)[4],1);
  assert.equal(s.units.filter(u=>u.commander===0).at(-1).build[4],0);
  sustain(WAVE);
  assert.deepEqual(m.interlude.fighters[0].build,[2,1,2,3,1]);
  assert.equal(readyTier(30,l.build),-1);
  invalid(g,save=>save.muster.interlude.fighters[0].build[4]=2);
  restore(g);
});

test('Archived AI trains as wave tiers unlock without waiting for the next duel',()=>{
  const g=draft(1,true,false),m=g.state.muster;
  for(let i=6;i<=17;i++){
    for(const b of g.state.structures)if(b.hp>0)b.hp=b.maxHp;
    tick(g,WAVE);
  }
  assert.equal(g.state.wave,17);
  assert.ok(m.leaders[3].build.slice(0,3).every(Boolean));
});

test('The lane automatically casts the alternative ultimate without manual input',()=>{
  const g=draft();
  g.state.muster.leaders[0].heroXp=XP_THRESHOLDS[4];
  order(g,learn(SPELL_TIER,1));
  order(g,learn(2,2));
  tick(g,WAVE);
  const u=g.state.units.findLast(u=>u.commander===0&&u.hero);
  assert.equal(u.build[2],2);
  assert.equal(g.command({type:'duel',action:'r'}).ok,false);
  // Put both first-march heroes on the crossing.
  const enemy=g.state.units.findLast(u=>u.commander===3&&u.hero);
  for(const [actor,x] of [[u,-9],[enemy,-6]])Object.assign(actor,{x,z:0,formed:false});
  tick(g,100);
  assert.ok(u.ultimateUsed);
  assert.ok(u.laneSpells?.next>0);
  restore(g);
});

test('Every alternate ultimate casts from a live lane hero after two attacks with First strike',()=>{
  for(const id of Object.keys(HEROES)){
    const g=teams({quickStart:false,frontier:true,faction:CARDS[id].faction,opponentFaction:'alliance',teamSize:1,humans:[0,3]});
    const s=g.state,m=s.muster;
    tick(g,WAVE*5);
    order(g,{type:'hero',id});
    order(g,{type:'hero',id:'cassian'},3);
    // Isolate one fresh legendary deployment after the second duel.
    s.wave=s.stats.waves=30;
    m.tick=31*WAVE-1;s.time=m.tick/10;
    m.leaders[0].sent=m.leaders[0].heroMarches=2;
    m.leaders[0].heroXp=XP_THRESHOLDS[8];
    order(g,learn(2,2));order(g,learn(4,1));
    tick(g,1);
    const u=s.units.find(u=>u.commander===0),foe=s.units.find(u=>u.commander===3);
    Object.assign(u,{x:-1,z:0,formed:false,attacks:2});
    Object.assign(foe,{x:1,z:0,formed:false});
    for(let t=0;t<15&&!u.ultimateUsed;t++)tick(g,1);
    assert.equal(u.attacks,2,id);
    assert.equal(u.ultimateUsed,true,id);
    const cue=drainBattleCues(s).find(c=>c.id==='ultimate'&&c.source.id===u.id);
    assert.ok(cue?.alternate&&cue.targets.length,id);
    assert.equal(m.ledger.rows[0].ultimates,1,id);
    tick(g,30);
    assert.equal(m.ledger.rows[0].ultimates,1,id);
    assert.ok(s.units.every(actor=>Number.isFinite(actor.hp)),id);
  }
});

test('One team claim covers all three commanders and the losing team cannot claim it',()=>{
  const g=won(3,'enemy'),m=g.state.muster;
  const wallets=m.leaders.map(l=>[l.gold,l.lumber]);
  assert.equal(g.command(reward('treasury'),0).ok,false);
  assert.equal(g.command(reward('invalid'),3).ok,false);
  order(g,reward('treasury'),4);
  assert.equal(g.command(reward('banner'),3).ok,false);
  assert.deepEqual(m.leaders.map(l=>[l.gold,l.lumber]),wallets.map(([a,b],i)=>i<3?[a,b]:[a+50,b+20]));
  assert.equal(pendingReward(m),undefined);
  invalid(g,save=>save.muster.duels[0].reward='unlimited');
  restore(g);
});

test('Unclaimed reward falls back to War Banner and lasts exactly one team rotation',()=>{
  const g=won(3),s=g.state,m=s.muster;
  tick(g,REWARD_TICKS-1);
  assert.ok(pendingReward(m));
  restore(g);
  tick(g,1);
  assert.equal(g.command(reward('arcane')).ok,false);
  for(const wave of [21,22,23,24]){
    tick(g,wave*WAVE-m.tick);
    const u=s.units.findLast(u=>u.team==='player'&&u.hero);
    assert.equal(u.boon,wave===24?undefined:'banner');
    assert.equal(u.boon,rotationReward(m,'player',wave));
    assert.equal(rotationReward(m,'enemy',wave),undefined);
    restore(g);
  }
});

test('Repairs skip ruins and clamp standing buildings to their maximum',()=>{
  const g=won(),s=g.state;
  for(const b of s.structures)b.hp=b.maxHp;
  assert.equal(g.command(reward('fortification')).ok,false);
  const forts=s.structures.filter(b=>b.team==='player'&&b.kind!=='castle');
  const castle=s.structures.find(b=>b.team==='player'&&b.kind==='castle');
  forts[0].hp=0;forts[1].hp-=1;forts[2].hp=castle.hp=1;
  order(g,reward('fortification'));
  assert.equal(forts[0].hp,0);
  assert.equal(forts[1].hp,forts[1].maxHp);
  assert.equal(forts[2].hp,1+Math.round(.08*forts[2].maxHp));
  assert.equal(castle.hp,1+Math.round(.04*castle.maxHp));
});

test('Reinforcements resume exactly once, live for at most 70s and never consume slots',()=>{
  // A hero can take damage during the spawn delay. Compare the same tick
  // without the reward so the service record includes those hits too.
  const g=won(),control=restore(g);
  order(g,reward('reinforcements'));
  const copy=restore(g);
  tick(copy,5);tick(control,5);
  const guards=copy.state.units.filter(u=>u.retainer);
  assert.equal(guards.length,2);
  assert.deepEqual(copy.state.muster.leaders[0].slots,control.state.muster.leaders[0].slots);
  assert.ok(guards.every(u=>u.lifespan===70&&u.team==='player'));
  invalid(copy,save=>save.units.find(u=>u.retainer).damage++);
  const resumed=restore(copy);
  tick(resumed,1);
  assert.deepEqual(resumed.state.units.filter(u=>u.retainer).map(u=>u.id),guards.map(u=>u.id));
  tick(resumed,719);
  assert.equal(resumed.state.units.filter(u=>u.retainer&&u.hp>0).length,0);
  restore(resumed);
});

test('Arcane Blessing applies to the next hero and no other units',()=>{
  const g=won();
  order(g,reward('arcane'));
  tick(g,WAVE);
  const u=g.state.units.filter(u=>u.boon);
  assert.equal(u.length,1);
  assert.ok(u[0].hero);
  assert.equal(u[0].boon,'arcane');
  assert.ok(inspectUnit(g.state,u[0].id).stats.statuses.includes(REWARDS.arcane.name));
  restore(g);
});
