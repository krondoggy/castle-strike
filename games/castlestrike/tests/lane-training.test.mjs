import test from 'node:test';
import assert from 'node:assert/strict';
import {ABILITY_RULES,UNIT_MAP} from '../src/data.js';
import {teams,resume,WAVE} from '../skirmish/lineup.js';
import {drainBattleCues} from '../skirmish/battle-cues.js';
import {laneCooldown} from '../skirmish/lane-spells.js';
import {createDuel,duelOrder,DUEL_SKILLS} from '../skirmish/duel-combat.js';
import {readyTier,trainBot} from '../skirmish/evolution.js';
import {awardExperience,heroLevel,xpProgress,points,ranks,training,MAX_LEVEL,
  SPELL_TIER,ULTIMATE_TIER,XP_RADIUS,XP_THRESHOLDS} from '../skirmish/lane-training.js';

const spell=choice=>({type:'learn',tier:SPELL_TIER,choice});
const talent=(tier,choice=1)=>({type:'learn',tier,choice});
const footman={team:'enemy',unitId:'footman',hp:0,x:0,z:0};
function order(g,cmd,i=0){
  const r=g.command(cmd,i);
  assert.ok(r.ok,r.message);
}
function draft(options={},hero='cassian'){
  const g=teams({frontier:true,faction:'alliance',opponentFaction:'alliance',teamSize:1,
    humans:[0,3],seed:70,...options});
  for(let i=0;i<5;i++)g.update(WAVE/10);
  order(g,{type:'hero',id:hero});
  if(g.state.muster.humans.includes(3))order(g,{type:'hero',id:'paladin'},3);
  return g;
}
function march(g){
  g.update(WAVE/10);
  const s=g.state,u=s.units.find(t=>t.commander===0&&t.hero),foe=s.units.find(t=>t.commander===3&&t.hero);
  s.units=[u,foe];
  Object.assign(u,{x:-1,z:0,formed:false});
  Object.assign(foe,{x:1,z:0,formed:false,hp:9000,maxHp:9000,damage:1});
  return {s,m:s.muster,l:s.muster.leaders[0],u,foe};
}
function invalid(g,edit){
  const save=JSON.parse(g.serialize());
  edit(save.muster.leaders[0],save.units.find(u=>u.commander===0),save.muster);
  assert.throws(()=>resume(JSON.stringify(save)));
}

test('Each nearby living commander earns XP once, including allies and heroes right at the radius',()=>{
  const leaders=Array.from({length:5},()=>({heroChoice:'cassian',heroXp:60}));
  const hero=(commander,x=0,z=0)=>({commander,x,z,unitId:'cassian',heroStage:1,level:1,
    team:'player',maxHp:100,hp:75,damage:20,shield:5});
  const dead={...hero(2),hp:0},distant=hero(2,XP_RADIUS,.1);
  const copies=[hero(0,40),hero(0),hero(0,1)];
  const s={muster:{laneTraining:true,evolution:true,leaders},units:[
    ...copies,hero(1,0,-XP_RADIUS),dead,distant,{...hero(3),team:'enemy'},
    {...hero(4),summonedBy:'gate'},{...hero(4),heroStage:undefined}]};
  assert.equal(awardExperience(s,footman),0b11);
  assert.deepEqual(leaders.map(l=>l.heroXp),[80,80,60,60,60]);
  for(const u of copies){
    assert.equal(u.level,2);
    assert.deepEqual([u.maxHp,u.hp,u.damage,u.shield],[106,81,21,5]);
  }
  assert.deepEqual([dead.level,dead.hp,distant.level],[1,0,1]);
  assert.deepEqual(xpProgress(leaders[0]),{level:2,earned:0,needed:120,progress:0});
  awardExperience(s,{...footman,hero:true,unitId:'paladin'});
  assert.deepEqual(xpProgress(leaders[0]),{level:2,earned:60,needed:120,progress:.5});
  awardExperience(s,{...footman,unitId:'colossus'});
  assert.equal(leaders[0].heroXp,190);
  for(const fallen of [{...footman,kind:'tower'},{...footman,summonedBy:'mage'}])
    assert.equal(awardExperience(s,fallen),0);
  assert.equal(leaders[0].heroXp,190);
  leaders[0].heroXp=XP_THRESHOLDS.at(-1)-10;
  awardExperience(s,footman);
  awardExperience(s,footman);
  assert.deepEqual(xpProgress(leaders[0]),{level:MAX_LEVEL,earned:0,needed:0,progress:1});
  assert.equal(points(leaders[0]),MAX_LEVEL);
});

test('New lane heroes attack normally until taught. Only learned spells cast, using the current rank on recharge',()=>{
  const g=draft(),{s,m,l,u,foe}=march(g);
  assert.ok(training(m));
  assert.deepEqual([heroLevel(l),u.level,l.heroXp,points(l)],[1,1,0,1]);
  assert.deepEqual(ranks(l),[0,0,0,0]);
  g.update(8);
  assert.ok(u.attacks>=3);
  assert.ok(foe.armorBreak>0,'Cassian keeps the Dent plate basic attack trait');
  assert.equal(u.laneSpells,undefined);
  assert.equal(u.specialReady,0);
  assert.equal(u.ultimateUsed,undefined);
  for(const n of [0,5,1.1,'1'])assert.equal(g.command(spell(n)).ok,false);
  order(g,spell(1));
  assert.equal(g.command(spell(2)).ok,false);
  assert.equal(points(l),0);
  g.update(.1);
  const first=u.laneSpells.q;
  assert.equal(first-m.tick,laneCooldown(DUEL_SKILLS.cassian.q)*10);
  assert.equal(u.specialReady,0);
  for(let n=0;n<4;n++)awardExperience(s,footman);
  assert.equal(points(l),1);
  assert.equal(g.command(spell(1)).ok,false,'Rank 2 needs level 3');
  order(g,spell(4));
  g.update(1);
  assert.ok(u.specialReady>s.time);
  for(let n=0;n<6;n++)awardExperience(s,footman);
  assert.equal(g.command(spell(4)).ok,false,'The signature has a single rank');
  order(g,spell(1));
  assert.equal(u.laneSpells.q,first,'Training does not reset an active cooldown');
  const clone=resume(g.serialize());
  const time=(first-m.tick)/10;
  g.update(time);clone.update(time);
  assert.deepEqual(JSON.parse(clone.serialize()),JSON.parse(g.serialize()));
  const second=u.laneSpells.q-first;
  assert.equal(second,laneCooldown(DUEL_SKILLS.cassian.q,false,2)*10);
  assert.ok(second<laneCooldown(DUEL_SKILLS.cassian.q)*10);
  assert.deepEqual([u.laneSpells.w,u.laneSpells.e],[0,0]);
  assert.deepEqual(drainBattleCues(s).filter(e=>e.source.id===u.id&&['q','w','e'].includes(e.id)).map(e=>e.id),['q','q']);
  assert.deepEqual(ranks(l),[2,0,0,1]);
});

test('The signature point unlocks active innate spells and the Academy special across all six factions',()=>{
  for(const id of ['paladin','bryn','mogran','deathknight','faelan','mira','orrin','cael']){
    const {faction,abilityId}=UNIT_MAP[id];
    const g=draft({faction},id),{s,u}=march(g);
    u.hp=u.maxHp*.5;
    g.update(4);
    assert.ok(u.attacks>0,id);
    assert.equal(u.abilityCooldown,0,id);
    assert.equal(u.specialReady,0,id);
    order(g,spell(4));
    g.update(.1);
    assert.equal(u.abilityCooldown,ABILITY_RULES[abilityId].cooldown,id);
    g.update(2);
    assert.ok(u.specialReady>s.time,id);
    assert.equal(u.laneSpells,undefined,id);
    assert.equal(resume(g.serialize()).serialize(),g.serialize(),id);
  }
});

test('Talents follow XP even on wave 5. Only the level 5 ultimate spends a point',()=>{
  const g=draft(),s=g.state,l=s.muster.leaders[0];
  const funds=[l.gold,l.lumber];
  for(const [tier,level] of [2,3,5,7,9].entries()){
    l.heroXp=XP_THRESHOLDS[level-1]-1;
    assert.equal(readyTier(30,l.build,l),-1);
    assert.equal(g.command(talent(tier)).ok,false);
    l.heroXp++;
    assert.equal(readyTier(s.wave,l.build,l),tier);
    const before=points(l);
    order(g,talent(tier));
    assert.equal(points(l),before-Number(tier===ULTIMATE_TIER));
    assert.equal(g.command(talent(tier,2)).ok,false);
  }
  assert.deepEqual([l.gold,l.lumber],funds);
  const {u}=march(g);
  assert.equal(u.level,9);
  assert.deepEqual(u.build,[1,1,1,1,1]);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('A spent point delays the ultimate. Learning it updates a living hero and the next duel',()=>{
  const g=draft(),l=g.state.muster.leaders[0];
  l.heroXp=XP_THRESHOLDS[4];
  for(const n of [1,1,1,2,3])order(g,spell(n));
  assert.equal(points(l),0);
  assert.equal(g.command(talent(ULTIMATE_TIER)).ok,false);
  const {s,u}=march(g);
  const d=createDuel(s),r={type:'duel',action:'r',x:0,z:0};
  d.tick=d.start+1;
  assert.ok(d.fighters[0].ultimateLocked);
  assert.equal(duelOrder(d,0,r).ok,false);
  assert.equal(duelOrder(d,0,{...r,action:'q'}).ok,true);
  l.heroXp=XP_THRESHOLDS[5]-20;
  awardExperience(s,footman);
  assert.equal(g.command(spell(1)).ok,false,'Rank 3 is the cap');
  order(g,talent(0));
  const hp=u.maxHp;
  order(g,talent(ULTIMATE_TIER,2));
  assert.equal(points(l),0);
  assert.equal(u.maxHp,hp);
  assert.deepEqual(u.build,[0,0,2,0,0]);
  assert.equal(u.heroStage,1);
  invalid(g,(l,u)=>u.build[ULTIMATE_TIER]=0);
  invalid(g,l=>l.spellRanks[3]=1); // Six ranks plus the ultimate would spend seven points.
  const unlocked=createDuel(s);
  assert.deepEqual(unlocked.fighters[0].build,l.build);
  assert.ok(unlocked.fighters[0].cd.r>0);
  assert.ok(unlocked.fighters[1].ultimateLocked);
  u.attacks=3;
  g.update(1);
  assert.ok(u.ultimateUsed);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Restore rejects impossible XP, mismatched hero levels, unearned ranks, talents and casts',()=>{
  const g=draft(),l=g.state.muster.leaders[0];
  l.heroXp=XP_THRESHOLDS[1];
  order(g,spell(1));
  order(g,talent(0));
  march(g);
  g.update(.2);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
  for(const n of [undefined,-1,1.5,'100',XP_THRESHOLDS.at(-1)+1])invalid(g,l=>l.heroXp=n);
  for(const n of [undefined,-1,1,3,100])invalid(g,(l,u)=>u.level=n);
  for(const b of [null,1,{},[],[1,0,0],[1,0,0,0,0],[1,0,0,'1'],[1,-1,0,0],
    [1,.1,0,0],[1,1,1,0],[2,0,0,0],[0,0,0,2]])invalid(g,l=>l.spellRanks=b);
  invalid(g,l=>l.build[1]=1);
  invalid(g,l=>l.build[ULTIMATE_TIER]=1);
  invalid(g,(l,u)=>u.laneSpells.w=1);
  invalid(g,(l,u)=>Object.assign(u,{attacks:3,ultimateUsed:true}));
  invalid(g,(l,u,m)=>m.leaders[1].heroXp=0);
  invalid(g,(l,u,m)=>delete m.laneTraining);
});

test('AI learns from actual nearby kills immediately and spends exactly the available points through max level',()=>{
  for(const difficulty of ['easy','normal','hard']){
    const g=draft({humans:[0],difficulty}),l=g.state.muster.leaders[3];
    assert.equal(points(l),0);
    assert.equal(heroLevel(l),1);
    l.heroXp=XP_THRESHOLDS[4]-60;
    const {s,u,foe}=march(g);
    assert.deepEqual(ranks(l),[1,1,1,1]);
    assert.equal(foe.build[ULTIMATE_TIER],0);
    u.hp=1;
    for(let i=0;i<35&&u.hp>0;i++)g.update(.1);
    assert.equal(u.hp,0);
    assert.equal(foe.level,5);
    assert.equal(points(l),0);
    assert.ok(foe.build[ULTIMATE_TIER]);
    assert.equal(foe.build[ULTIMATE_TIER],l.build[ULTIMATE_TIER]);
    assert.equal(resume(g.serialize()).serialize(),g.serialize());
    for(let level=6;level<=MAX_LEVEL;level++){
      l.heroXp=XP_THRESHOLDS[level-1];
      trainBot(s,3,difficulty);
      assert.equal(points(l),0);
    }
    assert.deepEqual(ranks(l),[3,3,3,1]);
    assert.ok(l.build.every(Boolean));
  }
});

test('Archived games keep automatic spells and cannot accrue XP or spend lane points',()=>{
  const g=draft({laneTraining:false}),{s,m,l,u}=march(g);
  assert.ok(!training(m));
  assert.equal(g.command(spell(1)).ok,false);
  awardExperience(s,footman);
  g.update(8);
  assert.equal(l.heroXp,undefined);
  assert.equal(u.level,2,'A wave 6 deployment uses the archived wave growth');
  assert.ok(u.laneSpells.q>0);
  assert.ok(u.specialReady>0);
  assert.ok(!createDuel(s).fighters[0].ultimateLocked);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
  invalid(g,l=>l.spellRanks=[1,0,0,0]);
});
