import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, HERO_OPTIONS } from '../skirmish/armies.js';
import { HEROES } from '../skirmish/heroes.js';
import { createDuel, validateDuel, duelOrder, stepDuel, mirrorDuel, DUEL_SKILLS } from '../skirmish/duel-combat.js';

const ids=Object.values(HERO_OPTIONS).flat().map(h=>h.id);
const seats=[0,1,2,3,4,5];
const leader=id=>({heroChoice:id,faction:CARDS[id].faction,heroMarches:2});
function arena(west='paladin',east='tor',teamSize=1,difficulty='normal',laneTraining=false){
  const leaders=[west,'faelan','cael',east,'sera','linnet'].map(leader);
  const s={wave:20,difficulty,muster:{teamSize,leaders,laneTraining}};
  return {s,d:createDuel(s)};
}
function run(d,n=1,humans=seats){
  for(let i=0;i<n;i++)if(stepDuel(d,humans))return true;
  return false;
}
const act=(d,i,action,x,z)=>duelOrder(d,i,{type:'duel',action,x,z});
const advance=d=>run(d,d.start);

const spells=['q','w','e','r'];
test('All 30 kits have unique traits and QWER actions, with the same ultimate on the road and bridge',()=>{
  assert.equal(ids.length,30);
  assert.deepEqual(Object.keys(DUEL_SKILLS).sort(),[...ids].sort());
  assert.equal(new Set(ids.flatMap(id=>spells.map(k=>DUEL_SKILLS[id][k].name.toLowerCase()))).size,120);
  assert.equal(new Set(ids.map(id=>DUEL_SKILLS[id].trait.name)).size,30);
  for(const id of ids){
    const kit=DUEL_SKILLS[id];
    assert.equal(kit.r.name,HEROES[id].name);
    assert.ok(kit.trait.text&&kit.r.warmup>0);
    for(const k of ['q','w','e'])assert.ok(kit[k].cooldown<kit.r.cooldown);
  }
});

test('Every spell hits a stationary target or protects its caster, has independent recharge and round-trips through saves',()=>{
  for(const id of ids)for(const key of spells){
    const {d,s}=arena(id),[hero,foe]=d.fighters,kit=DUEL_SKILLS[id],skill=kit[key],tag=id+' '+key;
    advance(d);
    assert.equal(hero.cd.r,kit.r.warmup);
    run(d,kit.r.warmup-1);
    assert.equal(act(d,0,'r',foe.x,0).ok,false,tag);
    run(d);
    Object.assign(hero,{x:-1.25,hp:hero.maxHp-350});foe.x=1.25;
    hero.cd.basic=foe.cd.basic=8;
    if(skill.speed)assert.equal(act(d,0,key,hero.x,0).ok,false,tag);
    const aim=skill.range?[foe.x,0]:[];
    assert.ok(act(d,0,key,...aim).ok,tag);
    assert.ok(!act(d,0,key,...aim).ok,tag);
    for(const k of spells)assert.equal(hero.cd[k],k===key?skill.cooldown:0,tag);
    assert.ok(validateDuel(d,s),tag);
    const saved=JSON.parse(JSON.stringify(d));
    assert.deepEqual(mirrorDuel(mirrorDuel(saved)),d,tag);
    run(d,6);run(saved,6);
    assert.deepEqual(saved,d,tag);
    if(skill.kind==='ward'){
      if(skill.heal)assert.ok(hero.hp>hero.maxHp-350,tag);
      if(skill.shield)assert.ok(hero.shield>=skill.shield,tag);
    }else assert.ok(foe.maxHp-foe.hp>=skill.damage*(skill.twin?2:1),tag);
    assert.equal(hero.cd[key],skill.cooldown-6);
    assert.ok(validateDuel(d,s),tag);
  }
});

test('Basic attacks trigger each hero’s conditional damage, recovery and control traits',()=>{
  for(const id of ['paladin','aurelia','cassian','blademaster','varka','razka','deathknight','nyxara',
      'vargul','vesper','ossian','sylva','linnet','tor','skadi','sera','cael','ilyra']){
    const {d}=arena(id),[hero,foe]=d.fighters,kit=DUEL_SKILLS[id],trait=kit.trait;
    advance(d);
    Object.assign(hero,{x:id==='aurelia'?-5:-1,hp:300});
    Object.assign(hero.cd,{e:20,dash:20});
    Object.assign(foe,{x:1,root:6,stun:5});
    if(id==='vargul')foe.hp=400;
    if(id==='cassian'||id==='ilyra')foe.broken=5;
    if(id==='varka'||id==='linnet')foe.burn={seat:0,life:20,damage:20};
    run(d);
    const bonus=trait.distance||trait.sunder||trait.fresh||trait.brittle||trait.surge||trait.duel||0;
    assert.equal(hero.damage,Math.round((kit.attackDamage+bonus)*(foe.broken?1.25:1)),id);
    assert.equal(hero.hp,300+(trait.mend||trait.ember||trait.drain||trait.feed||trait.sap||0),id);
    assert.equal(hero.cd.basic,kit.interval-(trait.frenzy||0),id);
    assert.equal(hero.cd.e,19-(trait.prayer||0),id);
    assert.equal(hero.shield,trait.bone||0,id);
    assert.equal(foe.slow,trait.venom||trait.chill||0,id);
    assert.equal(foe.curse,trait.hex||0,id);
    if(trait.eclipse)assert.equal(foe.broken,4+trait.eclipse,id);
  }
  const {d}=arena('astrid','tor',2);
  advance(d);
  const [hero,,foe,second]=d.fighters;
  hero.x=-4;foe.x=1;second.x=1;second.z=foe.z+3;
  run(d);
  assert.equal(second.maxHp-second.hp,DUEL_SKILLS.astrid.trait.spark);
});

test('Guard and tenacity traits mitigate incoming blows and control',()=>{
  for(const id of ['drogan','mogran','faelan','orrin']){
    const ranged=id==='drogan';
    const {d}=arena(id,ranged?'aurelia':'tor'),[hero,foe]=d.fighters;
    advance(d);
    Object.assign(hero,{x:ranged?-4:-1,hp:300});
    if(id==='orrin'){hero.shield=100;hero.ward=35;}
    hero.cd.basic=5;foe.x=1;
    const trait=DUEL_SKILLS[id].trait,guard=trait.rangedGuard||trait.meleeGuard||trait.lastGuard||trait.shieldGuard;
    run(d);
    const taken=300-hero.hp+(id==='orrin'?100-hero.shield:0);
    assert.equal(taken,Math.round(DUEL_SKILLS[foe.unitId].attackDamage*guard),id);
  }
  const {d}=arena('rowth','paladin'),[hero,foe]=d.fighters;
  advance(d);hero.x=-.75;foe.x=.75;
  act(d,3,'q',hero.x,0);run(d);
  assert.equal(hero.stun,Math.ceil(DUEL_SKILLS.paladin.q.stun*.5));
});

test('Wards and movement trigger rally, healing, shielding and dash traits',()=>{
  for(const id of ['bryn','lucan','garron','mira','fenrik','iselle']){
    const {d}=arena(id),hero=d.fighters[0],{trait,w}=DUEL_SKILLS[id];
    advance(d);hero.hp=300;
    if(['bryn','lucan','garron'].includes(id)){
      assert.ok(act(d,0,'w').ok);
      assert.equal(hero.shield,w.shield+(trait.bulwark||0),id);
      assert.equal(hero.hp,300+(w.heal||0)+(trait.deepHeal||0),id);
      assert.equal(hero.rally,trait.rallyWard||0,id);
    }else{
      hero.cd.q=21;
      assert.ok(act(d,0,'dash',4,0).ok);
      assert.equal(hero.hp,300+(trait.blossom||0),id);
      assert.equal(hero.cd.q,21-(trait.quick||0),id);
      assert.equal(hero.shield,trait.aegis||0,id);
    }
  }
});

test('Countdown permits movement orders only. Timers, destination clamping, stun and root are authoritative',()=>{
  const {d}=arena(),hero=d.fighters[0];
  const before=structuredClone(d);
  for(const cmd of [
    [0,'q',2,1],[0,'e',2,1],[0,'dash',3,2],[0,'move',NaN,0],[0,'move',4,Infinity],
    [0,'stop',3],[0,'bad',3,4],[1,'move',5,4],[3,'move',0,'0'],
  ])assert.equal(act(d,...cmd).ok,false);
  assert.deepEqual(d,before);
  assert.ok(act(d,0,'move',1e6,-1e6).ok);
  assert.deepEqual(hero.goal,{x:18,z:-11});
  run(d,d.start-1);assert.equal(hero.x,-13);run(d);
  assert.ok(hero.x>-13&&hero.z<0);
  assert.ok(act(d,0,'stop').ok);assert.equal(hero.goal,null);
  hero.stun=2;assert.equal(act(d,0,'q',2,1).ok,false);
  run(d,2);hero.root=2;
  assert.equal(act(d,0,'dash',12,0).ok,false);
  assert.ok(act(d,0,'e').ok);run(d,2);hero.slow=8;
  const from={x:hero.x,z:hero.z};
  assert.ok(act(d,0,'dash',12,0).ok);
  assert.ok(Math.abs(Math.hypot(hero.x-from.x,hero.z-from.z)-DUEL_SKILLS.paladin.dash.range)<1e-8);
  assert.equal(hero.slow,0);
  assert.equal(act(d,0,'dash',12,0).ok,false);
});

test('An aimed bolt hits the first hostile hitbox, a wave can pierce two, and a dash evades both shot and warning',()=>{
  for(const id of ['paladin','aurelia']){
    const {d}=arena(id,'tor',2);advance(d);
    const [hero,ally,a,b]=d.fighters;
    hero.x=-6;ally.x=-2;a.x=2;b.x=4;
    for(const f of d.fighters){f.z=0;f.cd.basic=30;}
    assert.ok(act(d,0,'q',8,0).ok);
    run(d,14);
    assert.equal(ally.hp,ally.maxHp);
    const damage=DUEL_SKILLS[id].q.damage;
    assert.equal(a.hp,a.maxHp-damage);
    assert.equal(b.hp,b.maxHp-(id==='aurelia'?damage:0));
  }
  const {d}=arena('aurelia');advance(d);
  const [hero,foe]=d.fighters;
  hero.x=-6;foe.x=6;
  assert.ok(act(d,0,'q',6,0).ok);assert.ok(act(d,0,'e',6,0).ok);
  assert.equal(d.zones.length,1);
  assert.ok(act(d,3,'dash',6,7).ok);
  run(d,18);
  assert.equal(foe.hp,foe.maxHp);
  assert.equal(d.zones.length,0);assert.equal(d.shots.length,0);
});

test('New and archived bridges keep their own dimensions and full damage from the first tick',()=>{
  for(const modern of [false,true])for(const size of [1,2,3]){
    const {d,s}=arena('garron','garron',size,'normal',modern),hero=d.fighters[0],foe=d.fighters[size];
    const [x,z,spawn,spacing]=modern?[26,15,16,7]:[18,11,13,6];
    advance(d);
    for(let i=0;i<size;i++){
      const a=d.fighters[i],b=d.fighters[size+i];
      assert.equal(a.x,-spawn);assert.equal(b.x,spawn);
      assert.equal(a.z,b.z);
      if(i)assert.equal(a.z-d.fighters[i-1].z,spacing);
    }
    for(const h of [hero,foe]){
      assert.equal(h.shield,0);
      h.x=Math.sign(h.x);
    }
    run(d);
    const hit=DUEL_SKILLS.garron.attackDamage;
    assert.equal(hero.maxHp-hero.hp,hit);
    assert.equal(foe.maxHp-foe.hp,hit);
    act(d,0,'move',-100,-100);act(d,3,'move',100,-100);
    const saved=JSON.parse(JSON.stringify(d));
    run(d,90);run(saved,90);
    assert.equal(hero.x,-x);assert.equal(hero.z,-z);
    assert.equal(foe.x,x);assert.equal(foe.z,-z);
    assert.ok(validateDuel(saved,s));
    assert.deepEqual(d,saved);
  }
});

test('Automatic hits resolve simultaneous deaths, respect surviving teammates and leave a short verdict',()=>{
  const {s,d}=arena('tor','tor');advance(d);
  for(const f of d.fighters){f.hp=10;f.x=Math.sign(f.x);}
  run(d);
  assert.equal(d.winner,'draw');assert.ok(d.fighters.every(f=>!f.hp&&f.kills===1));
  assert.ok(validateDuel(d,s));
  assert.equal(run(d,24),false);assert.equal(run(d),true);
  assert.equal(d.tick,d.duration);
  const {d:team}=arena('sera','tor',2);advance(team);
  const [west,,east,mate]=team.fighters;
  west.x=-1;east.x=1;east.hp=5;
  run(team);
  assert.equal(team.winner,null);assert.equal(east.hp,0);
  assert.equal(act(team,3,'move',1,1).ok,false);
  Object.assign(mate,{x:1,z:west.z,hp:10});west.cd.basic=0;
  run(team);assert.equal(team.winner,'player');
  assert.equal(mirrorDuel(team).winner,'enemy');
  assert.equal(act(team,0,'move',1,1).ok,false);
});

test('Timeout uses remaining team health fractions, including a draw for two idle teams',()=>{
  for(const damaged of [false,true]){
    const {s,d}=arena('linnet','drogan',3);
    if(damaged)d.fighters[1].hp--;
    run(d,d.end);
    assert.equal(d.winner,damaged?'enemy':'draw');
    assert.ok(validateDuel(d,s));
    assert.equal(run(d,25),true);
  }
});

test('Eastern view mirrors aim and ownership without mutating the match or aliasing nested data',()=>{
  const {d}=arena('varka','aurelia');advance(d);
  act(d,3,'move',5,3);act(d,3,'q',-7,1);act(d,3,'e',-7,1);
  const view=mirrorDuel(d);
  assert.deepEqual(mirrorDuel(view),d);
  assert.equal(view.fighters[0].unitId,'aurelia');
  assert.equal(view.fighters[0].goal.x,-5);assert.equal(view.fighters[0].goal.z,3);
  assert.equal(view.shots[0].seat,0);assert.equal(view.shots[0].vx,-d.shots[0].vx);
  assert.equal(view.zones[0].x,-d.zones[0].x);
  view.fighters[0].cd.q=0;view.shots[0].hits.push(0);
  assert.ok(d.fighters[1].cd.q);assert.deepEqual(d.shots[0].hits,[]);
});

test('Malformed saves reject bad seats, kits, clocks, statuses, projectiles and effects without throwing',()=>{
  const {s,d}=arena('aurelia');advance(d);
  act(d,0,'q',10,0);act(d,0,'e',10,0);act(d,0,'dash',10,0);
  assert.ok(validateDuel(d,s));
  for(const corrupt of [
    a=>a.fighters[1].seat=0,a=>a.fighters[0].unitId='cael',a=>a.fighters[0].hp=9000,
    a=>a.fighters[0].goal={x:100,z:0},a=>a.fighters[0].cd.e=-1,a=>a.fighters[0].burn={seat:0,life:20,damage:50},
    a=>a.shots[0].hits=[0],a=>a.shots[0].vx=NaN,a=>a.shots[0].action='dash',
    a=>a.zones[0].life=999,a=>a.effects[0].color='bad',a=>a.effects.push(null),a=>a.duration++,
    a=>a.winner='enemy',a=>a.end=100,a=>a.wave=30,a=>a.version=3,
    a=>delete a.fighters[0].cd.w,a=>a.fighters[0].cd.r=0,a=>a.fighters[0].cd.w=1000,
    a=>a.fighters[0].curse=-1,a=>a.fighters[0].rally=1000,a=>a.shots[0].wait=1,
  ]){
    const bad=structuredClone(d);corrupt(bad);
    assert.equal(validateDuel(bad,s),false,String(corrupt));
  }
});

test('Only intact older Q/E snapshots are upgraded, preserving in-flight shots and the remaining warmup',()=>{
  const {s,d}=arena('aurelia');
  run(d,d.start+10);
  d.fighters[0].x=-8;d.fighters[1].x=8;
  act(d,0,'q',8,0);
  const old=structuredClone(d);
  delete old.version;
  for(const f of old.fighters) {
    delete f.cd.w;delete f.cd.r;delete f.rally;delete f.curse;
  }
  const bad=structuredClone(old);bad.fighters[1].cd.w=5;
  assert.equal(validateDuel(bad,s),false);
  assert.ok(validateDuel(old,s));
  assert.deepEqual(old,d);
  run(d,15);run(old,15);
  assert.deepEqual(old,d);
});

test('AI duels stay deterministic through serialization, use QWER and finish at all team sizes',()=>{
  const used=new Set();
  for(const size of [1,2,3])for(const level of ['easy','normal','hard']){
    const {s,d}=arena('cassian','nyxara',size,level);
    run(d,41,[]);
    const copy=JSON.parse(JSON.stringify(d));
    do{
      assert.ok(validateDuel(d,s),size+'v'+size+' '+level+' tick '+d.tick);
      for(const f of d.fighters)for(const key of [...spells,'dash'])
        if(f.cd[key]&&(key!=='r'||f.cd.r>DUEL_SKILLS[f.unitId].r.warmup))used.add(key);
      stepDuel(copy,[]);
    }while(!stepDuel(d,[]));
    assert.deepEqual(copy,d);
    assert.ok(d.winner&&d.tick<=450&&d.fighters.some(f=>f.damage>0));
  }
  assert.deepEqual(used,new Set([...spells,'dash']));
});
