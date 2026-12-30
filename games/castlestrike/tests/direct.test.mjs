import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume,autobattle,refund,earnings,bridgeState} from '../skirmish/lineup.js';
import {recording,playback} from '../skirmish/replay.js';
import {perspective} from '../skirmish/perspective.js';
import {createReferee} from '../skirmish/friendly-match.js';
import {replica} from '../skirmish/online.js';
import {forecast,recruitWait,townCrew,workerPose} from '../skirmish/frontier.js';
import {MINE_COSTS,HERO_COSTS,TOWER_BOUNTY,TROOP_LIFE} from '../skirmish/direct.js';
import {awardExperience,heroLevel} from '../skirmish/lane-training.js';
import {TROOPS,HERO_OPTIONS,price} from '../skirmish/armies.js';
import {DIRECT_UNITS,damageRatio,upgradeRatio} from '../src/direct-units.js';
import {TECH} from '../skirmish/forge.js';
import {MERCS} from '../src/mercenaries.js';

const make=(options={})=>teams({frontier:true,direct:true,teamSize:1,...options});
const quiet=options=>make({humans:[0,3],...options});
const me=g=>g.state.muster.leaders[0];
const ok=(g,cmd,seat=0)=>{const r=g.command(cmd,seat);assert.ok(r.ok,JSON.stringify(cmd)+' '+r.message);return r;};
const rich=(g,gold=5000)=>{const s=g.state;s.gold=me(g).gold=gold;return me(g);};
const run=(g,seconds)=>{for(let t=0;t<seconds;t+=10)g.update(Math.min(10,seconds-t));};
const guard=TROOPS.alliance[0].id;

test('income is flat, and gold mines and the bridge add to it',()=>{
  const g=quiet(),l=me(g);
  assert.equal(l.gold,280);
  g.update(20);
  assert.equal(l.gold,380);
  assert.equal(earnings(g.state,0),50);
  ok(g,{type:'mine'});
  assert.equal(l.gold,380-MINE_COSTS[0]);
  g.update(10);
  assert.equal(l.gold,380-MINE_COSTS[0]+55);
  assert.equal(forecast(l,101).gold,55);
  assert.match(g.command({type:'mine'}).message,/built in 80s/);
  g.state.control=1;
  assert.equal(earnings(g.state,0),60);
  assert.equal(earnings(g.state,3),50);
});

test('four mines is the limit and each costs more than the last',()=>{
  const g=quiet(),l=rich(g);
  for(const [i,cost] of MINE_COSTS.entries()){
    const before=l.gold;
    ok(g,{type:'mine'});
    assert.equal(l.gold,before-cost);
    assert.equal(l.goldMines,i+1);
    run(g,90);
  }
  assert.match(g.command({type:'mine'}).message,/All 4/);
  resume(g.serialize());
});

test('there are no peasants, houses, lumber or population orders',()=>{
  const g=quiet(),l=rich(g);
  for(const cmd of [{type:'hire',job:'gold'},{type:'house'},{type:'industry',job:'gold'},{type:'assign',job:'gold'},{type:'fortify',id:'archers'}])
    assert.equal(g.command(cmd).ok,false);
  for(let slot=0;slot<15;slot++)ok(g,{type:'recruit',id:guard,slot});
  assert.equal(l.lumber,0);
});

test('the Keep takes 45 seconds to upgrade',()=>{
  const g=quiet(),l=rich(g);
  ok(g,{type:'keep'});
  assert.equal(l.gold,4750);
  assert.equal(l.keep,1);
  assert.equal(g.command({type:'keep'}).ok,false);
  run(g,44);
  assert.equal(resume(g.serialize()).state.muster.leaders[0].keep,1);
  assert.equal(l.keep,1);
  g.update(1);
  assert.equal(l.keep,2);
  ok(g,{type:'keep'});
  run(g,45);
  assert.equal(l.keep,3);
  resume(g.serialize());
});

test('a troop refunds in full until it has marched',()=>{
  const g=quiet(),l=rich(g);
  ok(g,{type:'recruit',id:guard,slot:49});
  run(g,36);
  ok(g,{type:'recruit',id:guard,slot:48});
  const cost=price(guard,l);
  assert.equal(refund(g.state,l.slots[48]),cost);
  assert.equal(refund(g.state,l.slots[49]),Math.floor(cost*.75));
});

test('troops fight for a limited time and heroes stay',()=>{
  const g=quiet(),l=rich(g);
  ok(g,{type:'hero',id:HERO_OPTIONS.alliance[0].id});
  assert.equal(l.gold,5000-HERO_COSTS[0]);
  ok(g,{type:'recruit',id:guard,slot:0});
  run(g,36);
  const troop=g.state.units.find(u=>!u.hero),hero=g.state.units.find(u=>u.hero);
  assert.equal(troop.lifespan,TROOP_LIFE);
  assert.equal(hero.lifespan,null);
  run(g,TROOP_LIFE);
  assert.ok(!g.state.units.some(u=>u.id===troop.id&&u.hp>0));
});

test('up to three different heroes, each with its own price and Keep level',()=>{
  const g=quiet(),l=me(g),[a,b,c,d]=HERO_OPTIONS.alliance.map(h=>h.id);
  assert.match(g.command({type:'hero',id:a}).message,/Need 220 more gold/);
  rich(g,5000);
  const hire=(id,cost)=>{const before=l.gold;ok(g,{type:'hero',id});assert.equal(before-l.gold,cost);};
  hire(a,HERO_COSTS[0]);
  assert.match(g.command({type:'hero',id:b}).message,/second hero needs Keep II/);
  l.keep=2;
  assert.match(g.command({type:'hero',id:a}).message,/already fights/);
  hire(b,HERO_COSTS[1]);
  assert.match(g.command({type:'hero',id:c}).message,/third hero needs Keep III/);
  l.keep=3;
  hire(c,HERO_COSTS[2]);
  assert.match(g.command({type:'hero',id:d}).message,/already lead 3/);
  assert.equal(l.slots.filter(Boolean).length,3);
  assert.equal(g.command({type:'sell',slot:l.slots.findIndex(p=>p?.id===b)}).ok,false);
  // They march together, once each, and a fallen one returns alone.
  const mine=()=>g.state.units.filter(u=>u.hero&&u.commander===0&&u.hp>0).map(u=>u.unitId).sort();
  run(g,36);
  assert.deepEqual(mine(),[a,b,c].sort());
  run(g,36);
  assert.deepEqual(mine(),[a,b,c].sort());
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
  g.state.units.find(u=>u.unitId===b).hp=0;
  run(g,36);
  assert.deepEqual(mine(),[a,b,c].sort());
});

test('heroes level and learn on their own and split shared experience',()=>{
  const g=quiet(),l=rich(g),[a,b]=HERO_OPTIONS.alliance.map(h=>h.id);
  l.keep=2;
  ok(g,{type:'hero',id:a});ok(g,{type:'hero',id:b});
  ok(g,{type:'learn',tier:5,choice:1,id:b});
  assert.equal(l.spellRanks,undefined);
  assert.deepEqual(l.heroes[0].spellRanks,[1,0,0,0]);
  assert.equal(g.command({type:'learn',tier:5,choice:2,id:b}).ok,false);
  ok(g,{type:'learn',tier:5,choice:2});
  assert.deepEqual(l.spellRanks,[0,1,0,0]);
  assert.equal(g.command({type:'learn',tier:5,choice:1,id:HERO_OPTIONS.alliance[2].id}).ok,false);
  run(g,36);
  const [first,second]=[a,b].map(id=>g.state.units.find(u=>u.unitId===id));
  const fall=()=>awardExperience(g.state,{team:'enemy',unitId:TROOPS.horde[0].id,x:first.x,z:first.z});
  second.x=first.x;second.z=first.z;
  const xp=()=>[l.heroXp,l.heroes[0].heroXp],before=xp();
  fall();
  assert.deepEqual(xp(),before.map(n=>n+9));
  second.x=first.x+50;
  for(let i=0;i<4;i++)fall();
  assert.deepEqual(xp(),[before[0]+85,before[1]+9]);
  assert.equal(first.level,2);assert.equal(second.level,1);
  second.x=first.x;
  resume(g.serialize());
});

test('each side has one tower and one castle, and the tower pays the enemy',()=>{
  const g=quiet({teamSize:2,humans:[0,1,3,4]}),s=g.state,m=s.muster;
  assert.deepEqual(s.structures.map(b=>b.kind),['castle','tower','castle','tower']);
  for(const i of [0,1])m.leaders[i].gold=0;
  s.gold=0;
  rich(g);
  ok(g,{type:'recruit',id:guard,slot:49});
  run(g,36);
  const u=s.units[0],tower=s.structures[3];
  u.x=tower.x-3;u.z=0;tower.hp=1;
  const before=m.leaders.map(l=>l.gold);
  g.update(3);
  assert.equal(tower.hp,0);
  for(const i of [0,1])assert.ok(m.leaders[i].gold-before[i]>=TOWER_BOUNTY);
  for(const i of [3,4])assert.ok(m.leaders[i].gold-before[i]<TOWER_BOUNTY);
  assert.equal(s.status,'playing');
  resume(g.serialize());
});

test('the last uncontested crossing holds the bridge',()=>{
  const g=quiet(),s=g.state;
  rich(g);
  const foe=s.muster.leaders[3];
  foe.gold=s.enemy.gold=5000;
  ok(g,{type:'recruit',id:guard,slot:49});
  ok(g,{type:'recruit',id:TROOPS[s.enemyFaction][0].id,slot:49},3);
  run(g,36);
  const west=s.units.find(u=>u.team==='player'),east=s.units.find(u=>u.team==='enemy');
  west.x=0;g.update(.1);
  assert.equal(bridgeState(s).owner,1);
  east.x=-2;g.update(.1);
  assert.deepEqual([bridgeState(s).owner,bridgeState(s).contested],[1,true]);
  west.hp=0;g.update(.2);
  assert.equal(bridgeState(s).owner,-1);
  assert.equal(bridgeState(perspective(s,3)).owner,1);
});

test('marching files part around their own tower',()=>{
  const g=quiet(),s=g.state;
  rich(g,9000);
  for(let row=0;row<10;row++)ok(g,{type:'recruit',id:guard,slot:row*10+9});
  run(g,36);
  const post=s.structures.find(b=>b.team==='player'&&b.kind==='tower');
  let nearest=Infinity;
  for(let i=0;i<300;i++){
    g.update(.1);
    for(const u of s.units)nearest=Math.min(nearest,Math.hypot(u.x-post.x,u.z));
  }
  assert.ok(nearest>1.7,'A troop walked through the tower: '+nearest);
  assert.ok(s.units.every(u=>u.x>post.x+4));
});

test('waves never stop for a duel or a flank objective',()=>{
  const g=autobattle({direct:true,faction:'oath',opponentFaction:'grove',seed:1385,teamSize:3});
  const s=g.state;
  while(s.wave<22&&s.status==='playing'){
    g.update(5);
    assert.equal(s.muster.interlude,undefined);
    assert.equal(s.muster.objective,undefined);
  }
  assert.ok(s.wave>=10);
  assert.equal(s.muster.duels,undefined);
  assert.ok(s.muster.leaders.every(l=>l.goldMines>0&&l.heroChoice));
});

test('a battle against the AI saves, resumes and replays exactly',()=>{
  const g=make({difficulty:'hard',edge:4,seed:9,rivals:['storm','','']}),s=g.state;
  ok(g,{type:'mine'});
  ok(g,{type:'recruit',id:guard,slot:48});
  let h=g;
  for(let i=0;i<30&&h.state.status==='playing';i++){
    h.update(20);
    if(i%7===3)h.command({type:'mine'});
    if(i%3===0)h.command({type:'recruit',id:guard,slot:10+i});
    if(i%10===9)h=resume(h.serialize());
  }
  const r=recording({state:h.state});
  assert.equal(r.setup.direct,true);
  const p=playback(r),end=p.advance(r.ticks);
  assert.equal(end.muster.leaders[0].gold,h.state.muster.leaders[0].gold);
  assert.equal(end.units.length,h.state.units.length);
  assert.ok(s);
});

test('friend matches use the new rules and both players stay in step',()=>{
  let time=0;
  const handle=createReferee({teamSize:1,faction:'alliance',opponentFaction:'oath',seed:5,id:'direct',hostName:'Host',guestName:'Guest',now:()=>time});
  const west=replica(handle(0,'sync')),east=replica(handle(3,'sync'));
  const order=(seat,cmd)=>handle(seat,'order',{cmd});
  order(0,{type:'mine'});order(3,{type:'mine'});
  for(let i=1;i<=60;i++){
    time+=1000;
    for(const [seat,view] of [[0,west],[3,east]])view.sync(handle(seat,'sync',{after:view.offset}));
  }
  assert.equal(west.state.muster.direct,true);
  for(const view of [west,east]){
    assert.equal(view.state.muster.leaders[0].goldMines,1);
    assert.equal(view.state.muster.leaders[3].goldMines,1);
  }
  assert.equal(west.state.gold,east.state.enemy.gold);
});

test('card countdowns name the income, and the town shows its miners',()=>{
  const g=quiet(),l=me(g);
  l.gold=g.state.gold=price(guard,l)-20;
  assert.match(recruitWait(l,guard,300,g.state.muster),/Income covers it in 4s/);
  assert.equal(townCrew(l,0).length,0);
  l.goldMines=4;
  for(const tick of [0,57,301,9999])townCrew(l,tick).forEach((p,i)=>{
    const pose=workerPose(p,i);
    assert.ok(Number.isFinite(pose.x)&&Number.isFinite(pose.z));
  });
});

test('attack types beat some armor types and struggle against others',()=>{
  assert.equal(damageRatio(true,'piercing','light'),2);
  assert.equal(damageRatio(true,'magic','heavy'),2);
  assert.equal(damageRatio(true,'normal','medium'),1.5);
  assert.equal(damageRatio(true,'siege','fortified'),1.5);
  assert.equal(damageRatio(true,'piercing','fortified'),.35);
  for(const [faction,troops] of Object.entries(TROOPS)){
    const rows=troops.map(t=>DIRECT_UNITS[t.id]).filter(Boolean);
    for(const type of ['normal','piercing','magic','siege'])
      assert.ok(rows.some(r=>r.attackType===type),faction+' has no '+type+' attack');
    assert.deepEqual([...new Set(rows.map(r=>r.tier))].sort(),[1,2,3],faction);
  }
});

test('stronger troops unlock with the Keep',()=>{
  const g=quiet(),l=rich(g);
  const [second,third]=[2,3].map(tier=>TROOPS.alliance.find(t=>DIRECT_UNITS[t.id]?.tier===tier).id);
  for(const id of [second,third])assert.equal(g.command({type:'recruit',id,slot:3}).ok,false);
  l.keep=2;
  ok(g,{type:'recruit',id:second,slot:3});
  assert.equal(g.command({type:'recruit',id:third,slot:4}).ok,false);
  l.keep=3;
  ok(g,{type:'recruit',id:third,slot:4});
});

test('each troop has one upgrade, bought once, and it survives a save',()=>{
  const g=quiet(),l=rich(g),{upgrade}=DIRECT_UNITS[guard];
  ok(g,{type:'recruit',id:guard,slot:4});
  const before=l.gold;
  ok(g,{type:'skill',id:guard});
  assert.equal(l.gold,before-upgrade.cost);
  assert.equal(g.command({type:'skill',id:guard}).ok,false);
  const later=TROOPS.alliance.find(t=>DIRECT_UNITS[t.id]?.upgrade.tier===3).id;
  assert.equal(g.command({type:'skill',id:later}).ok,false);
  run(g,40);
  const mine=s=>s.units.filter(u=>u.unitId===guard&&u.commander===0);
  assert.ok(mine(g.state).length&&mine(g.state).every(u=>u.upgraded));
  const back=resume(g.serialize());
  assert.equal(back.state.muster.leaders[0].skills[guard],1);
  run(g,20);run(back,20);
  assert.equal(back.serialize(),g.serialize());
});

test('an upgrade changes the hits it names and no others',()=>{
  const plain={unitId:'archer'},shield={unitId:'footman',upgraded:true};
  assert.equal(upgradeRatio(plain,shield,'piercing'),.65);
  assert.equal(upgradeRatio(plain,shield,'normal'),1);
  const pike={unitId:'spearman',upgraded:true};
  assert.equal(upgradeRatio(pike,{unitId:'archer'},'normal'),1.35);
  assert.equal(upgradeRatio(pike,{unitId:'grunt'},'normal'),1);
});

test('each Keep level opens two more Armory ranks per path',()=>{
  const g=quiet(),l=rich(g,20000),id=TECH[0].id;
  const forge=()=>{for(let n=0;n<9&&g.command({type:'forge',tech:id}).ok;n++);return l.forge[id];};
  assert.equal(forge(),2);l.keep=2;assert.equal(forge(),4);l.keep=3;assert.equal(forge(),6);
});

const allMercs=Object.values(MERCS);
const wealthy=(...args)=>{const g=quiet(...args),l=rich(g);l.keep=3;l.crystals=9000;return {g,s:g.state,l};};

test('crystals start at 2:00 and arrive at 100 a minute for everyone',()=>{
  const g=quiet({teamSize:3}),m=g.state.muster;
  assert.match(g.command({type:'recruit',id:'hatchet',slot:3}).message,/first crystals in 120s/);
  run(g,119.9);
  assert.deepEqual(m.leaders.map(l=>l.crystals),[0,0,0,0,0,0]);
  run(g,.1);
  assert.deepEqual(m.leaders.map(l=>l.crystals),Array(6).fill(100));
  run(g,60);
  assert.deepEqual(m.leaders.map(l=>l.crystals),Array(6).fill(200));
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('mercenaries cost gold and crystals, obey Keep and limit, and never rank up',()=>{
  const {g,l}=wealthy();
  run(g,121);
  l.keep=1;l.crystals=209;
  assert.match(g.command({type:'recruit',id:'filcher',slot:0}).message,/Keep II/);
  assert.match(g.command({type:'recruit',id:'hatchet',slot:0}).message,/1 more crystals/);
  l.keep=3;l.crystals=2000;
  const gold=l.gold;
  ok(g,{type:'recruit',id:'brute',slot:0});ok(g,{type:'recruit',id:'brute',slot:2});
  assert.deepEqual([gold-l.gold,l.crystals],[900,200]);
  l.crystals=2000;
  assert.match(g.command({type:'recruit',id:'brute',slot:4}).message,/Limit reached: 2/);
  assert.equal(g.command({type:'upgrade',slot:0}).ok,false);
  assert.equal(g.command({type:'skill',id:'brute'}).ok,false);
  // A full refund until it has marched, then 75%.
  ok(g,{type:'sell',slot:2});
  assert.equal(l.crystals,2900);
  run(g,36);
  assert.ok(g.state.units.some(u=>u.unitId==='brute'));
  const before=l.crystals;
  ok(g,{type:'sell',slot:0});
  assert.equal(l.crystals-before,675);
  const bad=JSON.parse(g.serialize());
  (bad.state||bad).muster.leaders[0].crystals=-1;
  assert.throws(()=>resume(JSON.stringify(bad)));
});

test('older battles have no crystals and refuse mercenaries',()=>{
  const g=teams({faction:'alliance',seed:3,frontier:true});
  assert.equal(g.state.muster.leaders[0].crystals,undefined);
  assert.equal(g.command({type:'recruit',id:'hatchet',slot:3}).ok,false);
});

test('all 12 mercenaries march, fight, cast and survive a save',()=>{
  const {g,s,l}=wealthy();
  run(g,121);l.gold=s.gold=9000;l.crystals=9000;
  allMercs.forEach((d,i)=>ok(g,{type:'recruit',id:d.id,slot:i*2+(i>5?20:0)}));
  run(g,36);
  assert.deepEqual([...new Set(s.units.filter(u=>MERCS[u.unitId]&&u.commander===0).map(u=>u.unitId))].sort(),Object.keys(MERCS).sort());
  for(let i=0;i<12;i++){
    run(g,5);
    const text=g.serialize(),copy=resume(text);
    assert.equal(copy.serialize(),text);
    copy.update(3);
    const again=resume(text);again.update(3);
    assert.equal(copy.serialize(),again.serialize());
  }
});

test('a powder ogre takes nearby ground enemies with it',()=>{
  const {g,s,l}=wealthy();
  run(g,121);l.gold=s.gold=9000;l.crystals=9000;
  ok(g,{type:'recruit',id:'powder',slot:0});ok(g,{type:'recruit',id:guard,slot:4});
  run(g,36);
  const ogre=s.units.find(u=>u.unitId==='powder'),foe=s.units.find(u=>u.unitId===guard&&u.commander===0);
  assert.ok(ogre&&foe);
  foe.team='enemy';foe.commander=3;foe.x=ogre.x+1;foe.z=ogre.z;foe.maxHp=foe.hp=330;foe.damage=9999;foe.armor=0;foe.shield=0;ogre.hp=1;ogre.shield=0;
  s.units=s.units.filter(u=>u===ogre||u===foe);
  for(let i=0;i<40&&ogre.hp>0;i++)g.update(.1);
  g.update(.2);
  assert.ok(ogre.hp<=0);
  assert.ok(foe.hp<=330-100,'hp '+foe.hp);
});

test('a hired hero is summoned for 30 seconds and stops at level 10',()=>{
  const g=quiet(),l=rich(g),[a]=HERO_OPTIONS.alliance.map(h=>h.id);
  run(g,20);
  ok(g,{type:'hero',id:a});
  run(g,15);
  assert.ok(!g.state.units.some(u=>u.unitId===a));
  run(g,35);
  const u=g.state.units.find(u=>u.unitId===a);
  assert.ok(u);
  const fall=(unitId,more)=>awardExperience(g.state,{team:'enemy',unitId,x:u.x,z:u.z,...more});
  let xp=l.heroXp;
  const gain=(...args)=>{fall(...args);const d=l.heroXp-xp;xp=l.heroXp;return d;};
  const [weak,strong]=[TROOPS.horde[0].id,'tauren'].map(id=>gain(id));
  assert.ok(strong>weak);
  assert.ok(gain(HERO_OPTIONS.horde[0].id,{hero:true,level:5})>gain(HERO_OPTIONS.horde[0].id,{hero:true,level:1}));
  for(let i=0;i<60;i++)fall(HERO_OPTIONS.horde[0].id,{hero:true,level:10});
  assert.equal(heroLevel(l),10);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('each hero casts from its own spell ranks, and the battle still saves',()=>{
  const g=quiet({opponentFaction:'horde'}),[a,b]=HERO_OPTIONS.alliance.map(h=>h.id),l=rich(g);
  l.keep=2;
  ok(g,{type:'hero',id:a});
  ok(g,{type:'hero',id:b});
  // Only the second hero learns a spell.
  ok(g,{type:'learn',tier:5,choice:1,id:b});
  g.state.enemy.gold=g.state.muster.leaders[3].gold=5000;
  for(let slot=0;slot<12;slot+=2)ok(g,{type:'recruit',id:TROOPS.horde[0].id,slot},3);
  const cast=new Set();
  for(let t=0;t<150;t++){
    g.update(1);
    for(const u of g.state.units)if(u.laneSpells?.q)cast.add(u.unitId);
    assert.equal(resume(g.serialize()).serialize(),g.serialize());
  }
  assert.deepEqual([...cast],[b]);
});
