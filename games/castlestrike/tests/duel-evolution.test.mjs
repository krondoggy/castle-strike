import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../skirmish/armies.js';
import { fighterKit } from '../skirmish/evolution.js';
import { PACE, RECOVERY } from '../skirmish/duel-skills.js';
import { createDuel, duelOrder, stepDuel, mirrorDuel, validateDuel, DUEL_SKILLS } from '../skirmish/duel-combat.js';
import { PILLAR_HP, VENTS, WARNING, untilFlare } from '../skirmish/duel-terrain.js';

const seats=[0,1,2,3,4,5];
function arena({west='aurelia',east='aurelia',build,teamSize=1,difficulty='normal',evolution=true,laneTraining=false,duelPacing}={}){
  const leaders=[west,'faelan','cael',east,'sera','linnet'].map(heroChoice=>({
    heroChoice,faction:CARDS[heroChoice].faction,heroMarches:3,...(build?{build:build.slice()}:{})
  }));
  const s={wave:30,difficulty,muster:{teamSize,leaders,evolution,laneTraining,...(duelPacing?{duelPacing}:{})}};
  const d=createDuel(s);
  return {s,d,a:d.fighters[0],b:d.fighters[teamSize]};
}
function run(d,n=1,humans=seats){
  for(let i=0;i<n;i++)if(stepDuel(d,humans))break;
}
const act=(d,action,{x,z},seat=0)=>duelOrder(d,seat,{type:'duel',action,x,z});
const place=(f,x,z)=>Object.assign(f,{x,z});

test('Classic duels stay flat. Evolved arenas mirror broken cover, isolate builds and reject altered saves',()=>{
  const legacy=arena({evolution:false});
  assert.equal(legacy.d.cover,undefined);
  assert.equal(legacy.a.build,undefined);
  assert.equal(fighterKit(legacy.a),DUEL_SKILLS.aurelia);
  assert.ok(validateDuel(legacy.d,legacy.s));
  const {s,d,a}=arena({build:[3,2,2,1,3]});
  assert.equal(d.cover.length,4);
  assert.notEqual(a.build,s.muster.leaders[0].build);
  assert.notEqual(fighterKit(a).r.name,DUEL_SKILLS.aurelia.r.name);
  assert.deepEqual(arena().a.build,[0,0,0,0,0]);
  d.cover[0].hp=0;
  const east=mirrorDuel(d);
  assert.equal(east.cover[2].hp,0);
  assert.deepEqual(mirrorDuel(east),d);
  east.cover[2].hp=3;east.fighters[1].build[0]=2;
  assert.equal(d.cover[0].hp,0);assert.equal(a.build[0],3);
  assert.ok(validateDuel(d,s));
  assert.ok(!validateDuel(d,legacy.s));
  assert.ok(!validateDuel(legacy.d,s));
  for(const edit of [
    v=>v.cover[0].x++,v=>v.cover[1].hp++,v=>v.cover.pop(),v=>delete v.cover,
    v=>v.fighters[0].build[0]++,v=>v.fighters[0].combo=19,v=>v.fighters[0].resolve=26
  ]){
    const copy=structuredClone(d);edit(copy);
    assert.equal(validateDuel(copy,s),false);
  }
});

test('The expanded bridge supports six fighters, mirrored cover and movement all the way to the new rim',()=>{
  const {s,d,a}=arena({teamSize:3,laneTraining:true});
  assert.equal(d.version,3);
  assert.equal(d.cover.length,8);
  assert.deepEqual(d.fighters.map(f=>[f.x,f.z]),[[-16,-7],[-16,0],[-16,7],[16,-7],[16,0],[16,7]]);
  d.cover[1].hp=0;
  assert.ok(validateDuel(d,s));
  assert.ok(!validateDuel({...d,version:2},s));
  run(d,d.start);
  assert.ok(act(d,'move',{x:-100,z:100}).ok);
  assert.deepEqual(a.goal,{x:-26,z:15});
  assert.deepEqual(mirrorDuel(mirrorDuel(d)),d);
  run(d,110);
  assert.equal(a.goal,null);
  assert.deepEqual([a.x,a.z],[-26,15]);
  assert.ok(validateDuel(d,s));
  a.x=-26.01;
  assert.ok(!validateDuel(d,s));
});

test('Live ultimates require training even after warmup, including for bots, mirrored views and restored saves',()=>{
  const {s,d:practice}=arena({laneTraining:true});
  assert.equal(practice.fighters[0].ultimateLocked,undefined);
  s.muster.leaders[0].heroXp=0;
  const drill=createDuel({...s,muster:{...s.muster,practice:true}});
  assert.equal(drill.fighters[0].ultimateLocked,undefined);
  Object.assign(s.muster.leaders[3],{heroXp:560,build:[0,0,1,0,0]});
  const d=createDuel(s),[a,b]=d.fighters;
  assert.equal(a.ultimateLocked,true);
  assert.equal(b.ultimateLocked,undefined);
  assert.equal(mirrorDuel(d).fighters[1].ultimateLocked,true);
  run(d,d.start+b.cd.r);
  assert.equal(act(d,'r',b).ok,false);
  assert.ok(act(d,'q',b).ok);
  assert.ok(act(d,'r',a,3).ok);
  assert.ok(validateDuel(JSON.parse(JSON.stringify(d)),s));
  for(const edit of [
    copy=>delete copy.fighters[0].ultimateLocked,
    copy=>copy.fighters[0].cd.r=20,
    copy=>Object.assign(copy.zones[0],{seat:0,team:'player'}),
  ]){
    const copy=structuredClone(d);edit(copy);
    assert.equal(validateDuel(copy,s),false);
  }
  delete s.muster.leaders[3].build;
  const bots=createDuel(s);
  let basic=false;
  while(!stepDuel(bots)){
    for(const f of bots.fighters){
      assert.equal(f.cd.r,0);
      if(f.cd.q||f.cd.w||f.cd.e)basic=true;
    }
  }
  assert.ok(basic);
});

test('New duels stretch every recharge and allow one spell per recovery, with dash and basic attacks free',()=>{
  const {s,d,a,b}=arena({laneTraining:true,duelPacing:true,build:[1,1,1,3,1]});
  const kit=fighterKit(a),old=fighterKit({unitId:a.unitId,build:a.build});
  for(const [k,pace] of Object.entries(PACE))assert.equal(kit[k].cooldown,k==='r'?Math.round(DUEL_SKILLS.aurelia.r.cooldown*.4)*pace:Math.round(old[k].cooldown*pace),k);
  assert.equal(kit.interval,old.interval);
  run(d,d.start+kit.r.warmup);
  place(a,-3,0);place(b,3,0);a.cd.basic=1;
  assert.ok(act(d,'q',b).ok);
  assert.equal(a.recovery,RECOVERY);
  for(const k of ['q','w','e','r'])assert.equal(act(d,k,b).ok,false,k);
  assert.deepEqual([a.cd.w,a.cd.e,a.cd.r],[0,0,0],'A refused cast spends nothing');
  assert.ok(validateDuel(JSON.parse(JSON.stringify(d)),s));
  assert.deepEqual(mirrorDuel(mirrorDuel(d)),d);
  run(d);
  assert.ok(a.cd.basic>0,'Basic attack fires during recovery');
  assert.ok(act(d,'dash',{x:-3,z:6}).ok);
  run(d,RECOVERY-2);
  assert.equal(act(d,'w',b).ok,false);
  run(d);
  assert.ok(act(d,'w',b).ok);
  assert.equal(act(d,'e',b).ok,false);
  for(const edit of [f=>delete f.paced,f=>delete f.recovery,f=>f.recovery=RECOVERY+1,f=>f.cd.q=kit.q.cooldown+1]){
    const copy=structuredClone(d);edit(copy.fighters[0]);
    assert.equal(validateDuel(copy,s),false);
  }
  const archived=arena({laneTraining:true,build:[1,1,1,3,1]});
  assert.ok(!validateDuel(d,archived.s));
  assert.equal(fighterKit(archived.a),old);
  run(archived.d,archived.d.start);
  assert.ok(act(archived.d,'q',archived.b).ok);assert.ok(act(archived.d,'w',archived.b).ok);
});

test('Holding down every key lands at most one spell per second, and bots obey the same limit',()=>{
  for(const mash of [true,false]){
    const {d,a}=arena({laneTraining:true,duelPacing:true}),casts=[];
    let done=false;
    while(!done){
      if(mash)for(const k of ['q','w','e','r'])if(act(d,k,d.fighters[1]).ok)casts.push(d.tick);
      const before={...a.cd};
      done=stepDuel(d,mash?[0]:[]);
      if(!mash)for(const k of ['q','w','e','r'])if(a.cd[k]>before[k])casts.push(d.tick);
    }
    assert.ok(casts.length>3);
    assert.ok(casts.every((t,i)=>!i||t-casts[i-1]>=RECOVERY),casts.join());
  }
});

test('A dash stops at stone, a blocked dash spends nothing, walking detours around the same pillar',()=>{
  const {s,d,a}=arena();
  run(d,d.start);
  const post=d.cover[0],goal={x:1,z:post.z};
  place(a,-10,post.z);
  assert.ok(act(d,'dash',goal).ok);
  assert.ok(Math.abs(post.x-a.x-post.radius-a.radius)<.01);
  a.cd.dash=0;
  assert.equal(act(d,'dash',goal).ok,false);
  assert.equal(a.cd.dash,0);
  assert.ok(act(d,'move',goal).ok);
  for(let i=0;i<40;i++){
    run(d);
    assert.ok(Math.hypot(a.x-post.x,a.z-post.z)>=a.radius+post.radius-1e-6);
  }
  assert.equal(a.goal,null);
  assert.equal(a.x,goal.x);assert.equal(a.z,goal.z);
  assert.ok(validateDuel(d,s));
});

test('Pillars block even piercing shots and simultaneous salvos. Ground spells pass over, shattering opens the line',()=>{
  const {d,a,b,s}=arena();
  run(d,d.start);
  const post=d.cover[0];
  place(a,-11.3,post.z);place(b,-1,post.z);
  const kit=fighterKit(a);
  assert.ok(act(d,'e',b).ok);
  run(d,kit.e.delay);
  assert.equal(b.hp,b.maxHp-kit.e.damage);assert.equal(post.hp,PILLAR_HP);
  assert.ok(act(d,'q',b).ok);
  run(d,5);
  assert.equal(post.hp,PILLAR_HP-kit.q.damage);
  assert.ok(d.effects.some(e=>e.kind==='chip'));
  assert.equal(b.hp,b.maxHp-kit.e.damage);
  // A pair of lethal impacts in the same tick cannot spill through.
  a.cd.q=0;
  assert.ok(act(d,'q',b).ok);assert.ok(act(d,'w',b).ok);
  run(d,4);
  assert.equal(post.hp,0);
  assert.ok(d.effects.some(e=>e.kind==='shatter'));
  assert.equal(d.shots.length,0);
  assert.equal(b.hp,b.maxHp-kit.e.damage);
  assert.ok(validateDuel(d,s));
  a.cd.q=0;
  assert.ok(act(d,'q',b).ok);
  run(d,9);
  assert.ok(b.hp<b.maxHp-kit.e.damage);
});

test('Warning grates interrupt on the flare tick only. Walking clear avoids the debuffs',()=>{
  const {d,a,b}=arena();
  run(d,d.start+42-WARNING);
  assert.equal(untilFlare(d),WARNING);
  place(a,0,VENTS[0].z);place(b,0,VENTS[1].z);
  act(d,'move',{x:9,z:b.z},b.seat);
  run(d,WARNING-1);
  assert.equal(a.slow,0);
  run(d);
  assert.equal(a.slow,15);assert.equal(a.broken,15);
  assert.equal(b.slow,0);assert.equal(b.broken,0);
  run(d,15);
  assert.equal(a.slow,0);assert.equal(a.broken,0);
});

test('Repeated controls shorten, a combo has a target lockout, and the finishing blow leaves a verdict',()=>{
  const {s,d,a,b}=arena();
  run(d,d.start);
  place(a,-5,0);place(b,5,0);
  const kit=fighterKit(a);
  act(d,'w',b);run(d,8);
  assert.equal(b.root,kit.w.root);
  assert.equal(b.resolve,25);
  act(d,'q',b);run(d,8);
  assert.equal(b.maxHp-b.hp,kit.w.damage+Math.round(kit.q.damage*1.12));
  assert.equal(b.combo,18);
  assert.ok(d.effects.some(e=>e.combo));
  a.cd.w=0;
  act(d,'w',b);run(d,8);
  assert.equal(b.root,Math.ceil(kit.w.root/2));
  const hp=b.hp;
  act(d,'e',b);run(d,kit.e.delay);
  assert.equal(hp-b.hp,kit.e.damage);
  b.hp=1;a.cd.q=0;act(d,'q',b);run(d,8);
  assert.equal(d.winner,'player');
  assert.ok(d.effects.some(e=>e.kind==='finish')&&d.effects.some(e=>e.kind==='death'));
  assert.ok(validateDuel(d,s));
});

test('Hard bots dodge exposed missiles and save the dash behind cover. Easy bots give a wider opening',()=>{
  for(const [difficulty,covered,evade] of [['hard',false,true],['hard',true,false],['easy',false,false]]){
    const {d,a,b}=arena({difficulty});
    run(d,d.start+1);
    const z=covered?d.cover[0].z:0;
    place(a,-7.55,z);place(b,-3.95,z);
    act(d,'w',b);
    run(d,1,[0]);
    assert.equal(b.cd.dash>0,evade);
    run(d,4,[0]);
    assert.equal(!!b.root,!covered&&!evade);
  }
});

test('Every evolved hero and alternative ultimate survives save validation and deterministic restoration in team duels',()=>{
  const heroes=Object.keys(DUEL_SKILLS);
  for(const [i,west] of heroes.entries()){
    for(const [j,build] of [[1,1,1,1,1],[2,2,2,2,2],[3,3,2,3,3]].entries()){
      const {s,d}=arena({west,east:heroes[(i+7)%heroes.length],build,
        teamSize:j+1,laneTraining:true,duelPacing:true,difficulty:['easy','normal','hard'][(i+j)%3]});
      run(d,d.start+14,[]);
      const restored=JSON.parse(JSON.stringify(d));
      while(d.tick<d.duration){
        if(d.tick%5===0||d.winner&&d.tick===d.end)
          assert.ok(validateDuel(d,s),west+' build '+build+' at '+d.tick);
        stepDuel(d,[]);
      }
      run(restored,500,[]);
      assert.ok(d.winner);assert.deepEqual(restored,d);
    }
  }
});
