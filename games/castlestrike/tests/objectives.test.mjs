import assert from 'node:assert/strict';
import test from 'node:test';
import { assignedFlank, shrineBoost, resolveObjective, mineIncome } from '../skirmish/objectives.js';
import { pointOf, ROW_SPACING } from '../skirmish/board.js';
import { inspectUnit } from '../skirmish/inspection.js';
import {teams,resume,WAVE} from '../skirmish/lineup.js';
// These checks count exact waves on the original clock, which older saves and
// replays still use. quick-start.test.mjs covers the 30-second first wave.
const game=(teamSize=1,opts={})=>teams({quickStart:false,frontier:true,teamSize,humans:[0,1,2,3,4,5].filter(i=>i%3<teamSize),opponentFaction:'alliance',heroDraft:false,...opts});
function place(g,slots,i=0){
  const s=g.state,l=s.muster.leaders[i];
  l.gold=5000;l.lumber=2000;s.gold=s.muster.leaders[0].gold;s.enemy.gold=s.muster.leaders[3].gold;
  for(const p of slots){
    const result=g.command({type:'recruit',id:'footman',...(typeof p==='number'?{slot:p}:p)},i);
    if(!result.ok)throw Error(result.message);
  }
}
function horn(g,wave){
  const s=g.state,m=s.muster;
  m.tick=wave*WAVE-1;
  s.time=m.tick/10;s.wave=s.stats.waves=wave-1;
  g.update(.1);
}

test('At least a rotation of warning in every format. Objectives alternate banks and skip duel waves',()=>{
  for(const size of [1,2,3]){
    const g=game(size),s=g.state,m=s.muster;
    for(const [wave,kind,side] of [[10,'shrine','north'],[15,'mine','south'],[25,'outpost','north'],[35,'titan','south'],[45,'shrine','north'],[55,'mine','south']]){
      const lead=Math.max(2,size);
      horn(g,wave-lead);
      const o=m.objective;
      assert.deepEqual([o.wave,o.kind,o.side,o.ends-m.tick,o.phase],[wave,kind,side,lead*WAVE,'warning']);
      for(let i=0;i<lead;i++)g.update(WAVE/10);
      assert.equal(o.phase,'active');
      assert.equal(o.progress,0);
      g.update(60);g.update(5);
      assert.equal(o.phase,'expired');
      assert.equal(m.objectiveHistory.at(-1).winner,'draw');
      assert.deepEqual(resume(g.serialize()).state.muster.objective,o);
    }
  }
});

test('The deployment point determines assignment even after the commander moves a future slot',()=>{
  const north={side:'north'},south={side:'south'};
  for(let slot=0;slot<100;slot++){
    assert.equal(assignedFlank(pointOf(slot).z,north),slot<30);
    assert.equal(assignedFlank(pointOf(slot).z,south),slot>=70);
  }
  assert.ok(assignedFlank(-2*ROW_SPACING,north));
  assert.ok(!assignedFlank(-2*ROW_SPACING+.001,north));
  const g=game(),s=g.state,m=s.muster;
  horn(g,8);
  assert.equal(m.objective.side,'north');
  place(g,[{slot:96,point:{x:8,z:-9}},47,78]);
  g.update(35);
  assert.ok(g.command({type:'move',slot:96,to:95}).ok);
  g.update(38);
  const arrived=slot=>s.units.find(u=>u.slot===slot&&u.age>34);
  assert.ok(Math.abs(arrived(96).z+11)<3&&m.objective.progress>0);
  assert.ok(arrived(47).x>1&&arrived(78).x>1,'center and opposite flank keep advancing');
  g.update(12);
  assert.equal(m.objectiveHistory[0].winner,'player');
  assert.ok(arrived(96).x>5,'the capturing unit rejoins the advance');
  assert.ok(shrineBoost(m,'player',11));
  assert.ok(shrineBoost(m,'player',13));
  assert.ok(!shrineBoost(m,'player',10)&&!shrineBoost(m,'player',14)&&!shrineBoost(m,'enemy',11));
  const preview=inspectUnit(s,{commander:0,slot:47});
  g.update(20);
  const next=s.units.find(u=>u.blessed===11&&u.slot===47);
  assert.equal(next.damage,preview.stats.damage);
  assert.ok(next.damage>s.units.find(u=>u.slot===47&&u.age>30).damage);
});

test('Opposing bodies freeze the meter, it reverses when cleared, and temporary units cannot claim',()=>{
  const g=game(),s=g.state,m=s.muster;
  horn(g,8);
  place(g,[8]);place(g,[8],3);
  g.update(35);g.update(35);
  const a=s.units.find(u=>u.team==='player'),b=s.units.find(u=>u.team==='enemy');
  for(const u of s.units){u.x=25;u.z=0;}
  Object.assign(a,{x:-1,z:-10});
  const score=()=>resolveObjective(s,{effect(){}});
  score();score();const progress=m.objective.progress;
  assert.ok(progress>0);
  Object.assign(b,{x:1,z:-10});
  for(let i=0;i<10;i++)score();
  assert.equal(m.objective.contested,true);
  assert.equal(m.objective.progress,progress);
  a.x=-20;b.summonedBy='guard';
  score();
  assert.equal(m.objective.progress,progress);
  b.summonedBy=null;
  score();score();score();
  assert.ok(m.objective.progress<0);
});

test('Neutral claims use total damage, resolve simultaneous blows together, and grant no prize on a tie',()=>{
  for(const [west,east,winner] of [[290,210,'player'],[250,250,'draw']]){
    // Only older battles still meet the camp.
    const g=game(1,{noCamps:false}),s=g.state,m=s.muster;
    horn(g,13);place(g,[98]);place(g,[98],3);g.update(35);g.update(35);
    const o=m.objective;
    for(const u of s.units){u.x=25;u.z=0;}
    const a=s.units.find(u=>u.team==='player'),b=s.units.find(u=>u.team==='enemy');
    Object.assign(o,{playerDamage:west,enemyDamage:east,hp:1-(west+east)/620});
    for(const u of [a,b])Object.assign(u,{x:u===a?-1:1,z:11,nextAttackAt:0,damage:70,castAt:0,stunTime:0});
    resolveObjective(s,{id:()=>String(1),period:()=>1,spawn:()=>null,effect(){}});
    assert.equal(o.winner,winner);
    assert.equal(o.hp,0);
    assert.equal(m.objectiveHistory[0].remaining,winner==='draw'?undefined:2);
  }
});

test('Mirrored unopposed armies get identical completion times and each reward once',()=>{
  for(const [wave,prize,count] of [[10,null,0],[15,null,0],[25,'outpost',1],[35,'titan',1]]){
    const times=[];
    for(const side of [0,3]){
      const g=game(),s=g.state,m=s.muster,team=side===0?'player':'enemy';
      const offset=wave===15||wave===35?70:0;
      horn(g,wave-2);
      place(g,[9,18,28,6,16,26].map(i=>i+offset),side);
      g.update(35);
      g.update(37);
      const copy=resume(g.serialize());
      for(const match of [g,copy])match.update(22);
      const event=m.objectiveHistory[0];
      assert.equal(event.winner,team);
      assert.deepEqual(copy.state.muster.objectiveHistory,m.objectiveHistory);
      times.push(event.at);
      const prizes=s.units.filter(u=>u.prize);
      assert.equal(prizes.length,count);
      assert.ok(prizes.every(u=>u.prize===prize&&u.team===team&&u.prizeWave===wave));
      assert.deepEqual(resume(g.serialize()).state.units,s.units);
      if(prize){
        const fake=structuredClone(s);
        fake.units.find(u=>u.prize).maxHp++;
        assert.throws(()=>resume(JSON.stringify(fake)));
      }
      if(wave===15){
        assert.equal(mineIncome(m,team),6);
        assert.equal(mineIncome(m,team==='player'?'enemy':'player'),0);
        g.update(45);
        assert.equal(mineIncome(m,team),0);
      }
    }
    assert.equal(times[0],times[1],'arrival and combat timings for wave '+wave);
  }
});

test('The mine pays each winning commander exactly six times despite a save, with no bonus for the other team',()=>{
  const g=game(3,{allies:['alliance']}),s=g.state,m=s.muster;
  horn(g,12);
  place(g,[79,88,98],1);
  g.update(35);g.update(35);g.update(35);
  for(let n=0;n<100&&!m.objectiveHistory?.length;n++)g.update(.1);
  assert.equal(m.objectiveHistory[0].winner,'player');
  // Clear the crossing to isolate the mine against zero worker and bridge income.
  s.units=[];s.control=0;
  for(const leader of m.leaders)leader.slots.fill(null);
  const baseline=m.leaders.map(l=>l.gold);
  g.update(30);
  const copy=resume(g.serialize());
  copy.update(60);
  assert.deepEqual(copy.state.muster.leaders.map((l,i)=>l.gold-baseline[i]),[36,36,36,0,0,0]);
});

test('Malformed locations, progress, phases and unearned rewards cannot be restored',()=>{
  const g=game();
  horn(g,8);g.update(35);g.update(35);
  for(const patch of [{z:0},{progress:1.1},{phase:'won',winner:'enemy'},{ends:1},{wave:20},{kind:'titan'}]){
    const copy=JSON.parse(g.serialize());
    Object.assign(copy.muster.objective,patch);
    assert.throws(()=>resume(JSON.stringify(copy)));
  }
});

test('New battles never open a mercenary camp, while an older battle keeps its original cycle',()=>{
  const cycle=opts=>{
    const g=game(1,opts),kinds=[];
    for(const wave of [10,15,25,35,45,55,65]){horn(g,wave-2);kinds.push(g.state.muster.objective.kind);}
    return {g,kinds};
  };
  assert.deepEqual(cycle().kinds,['shrine','mine','outpost','titan','shrine','mine','outpost']);
  const old=cycle({noCamps:false});
  assert.deepEqual(old.kinds,['shrine','camp','outpost','titan','mine','shrine','camp']);
  // An older save has no flag. It resumes and keeps the announced site.
  assert.equal(old.g.state.muster.noCamps,undefined);
  const copy=resume(old.g.serialize());
  assert.equal(copy.state.muster.objective.kind,'camp');
  // A camp cannot be written into a new battle.
  const forged=JSON.parse(old.g.serialize());
  forged.muster.noCamps=true;
  assert.throws(()=>resume(JSON.stringify(forged)));
});
