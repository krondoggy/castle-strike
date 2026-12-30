import { legacyCamp, legacyPoint, legacySlot, migratedLeader } from './legacy-camp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { teams, resume } from '../skirmish/lineup.js';
import { CARDS } from '../skirmish/armies.js';
import { AREA, costOf, SPECIALS, LESSONS, LESSON_DELAY, skillText, takeCasts, castSpecial } from '../skirmish/specials.js';
import { signatureBuffer } from '../skirmish/signatures.js';
import { specialPose } from '../skirmish/gestures.js';
import { createUnitModel, animateUnit } from '../src/unit-models.js';

const all=Object.keys(CARDS).filter(id=>!CARDS[id].legendary);
// Mercenaries have a special but no Academy lessons. direct.test hires them.
const ids=all.filter(id=>!CARDS[id].camp);
const order=(g,id)=>g.command({type:'skill',id});
function encounter(id,level){
  const g=teams({faction:CARDS[id].faction,seed:2}),s=g.state,l=s.muster.leaders[0];
  // Include locked flyers and heroes in a controlled, one-on-one engagement.
  l.keep=3;
  l.slots[9]={id,rank:1};
  s.gold=l.gold=10000;
  for(let n=0;n<level;n++){
    const before=s.gold;
    assert.ok(order(g,id).ok);
    assert.equal(before-s.gold,costOf(id,n));
    assert.ok(n===0||costOf(id,n)>costOf(id,n-1));
  }
  if(level===3){
    const before=g.serialize();
    assert.equal(order(g,id).ok,false);
    assert.equal(g.serialize(),before);
  }
  assert.ok(g.command({type:'start'}).ok);
  const [u,v]=s.units;
  s.units=[u,v];u.x=-.76;u.z=0;v.x=.76;v.z=0;
  v.hp=v.maxHp=4500;v.damage=1;u.hp=u.maxHp*.45;
  // Keep the test opponent's own special from interrupting the windup.
  v.specialReady=10;
  assert.equal(u.specialLevel,level);
  let windup,cast;
  for(let i=0;i<60&&!cast;i++){
    g.update(.1);
    if(u.castAt&&!windup)windup=g.serialize();
    cast=takeCasts(s).find(f=>f.sourceId===u.id);
  }
  assert.ok(windup&&cast,id+' never cast');
  assert.equal(cast.tier,level);
  assert.equal(cast.unitId,id);
  assert.equal(cast.lesson,0);
  assert.equal(cast.name,SPECIALS[id].name);
  assert.ok(cast.targets.length||cast.allies.length);
  assert.equal(u.specialReady,cast.at+SPECIALS[id].seconds);
  assert.deepEqual(takeCasts(s),[]);
  const saved=resume(windup);
  while(saved.state.time<s.time)saved.update(.1);
  assert.equal(saved.serialize(),g.serialize());
  const sequence=[];
  let midway;
  for(let i=0;i<33;i++){
    if(i===10&&level>1)midway=resume(g.serialize());
    g.update(.1);
    midway?.update(.1);
    for(const cue of takeCasts(s).filter(f=>f.sourceId===u.id)){
      sequence.push(cue.lesson);
      const move=LESSONS[id][cue.lesson-1];
      assert.equal(cue.name,move.name);
      assert.equal(cue.style,move.style);
      assert.ok(cue.targets.length||cue.allies.length,move.name);
      assert.ok(cue.at>=cast.at+cue.lesson*LESSON_DELAY-.0001);
    }
  }
  assert.deepEqual(sequence,[1,2,3].slice(0,level),id+' training '+level);
  assert.deepEqual(l.slots[9].service.casts,[1,+(level>=1),+(level>=2),+(level>=3)]);
  assert.equal(u.specialReady,cast.at+SPECIALS[id].seconds);
  if(midway)assert.equal(midway.serialize(),g.serialize(),id+' mid-combo resume');
  assert.ok(resume(g.serialize()));
  return [v.hp,v.poison,v.armorBreak,v.slowAmount,v.curseTime,u.shield,u.hp,u.rallyTime,...s.units.slice(2).map(a=>a.hp)];
}

test('Every recruit casts its own automatic special and training improves the actual result',()=>{
  assert.deepEqual(Object.keys(SPECIALS).sort(),Object.keys(CARDS).sort());
  assert.equal(new Set(ids.map(id=>SPECIALS[id].name)).size,ids.length);
  assert.deepEqual(Object.keys(LESSONS).sort(),[...ids].sort());
  const moves=[...Object.values(SPECIALS),...Object.values(LESSONS).flat()];
  assert.equal(new Set(moves.map(move=>move.name.toLowerCase())).size,moves.length);
  for(const id of ids){
    assert.equal(LESSONS[id].length,3);
    assert.equal(new Set([0,1,2,3].map(n=>skillText(id,n))).size,4);
    const [base,,,trained]=[0,1,2,3].map(tier=>encounter(id,tier));
    assert.notDeepEqual(trained,base,id);
  }
});

test('Siege casts reach the castle edge and only resume on a living target in range',()=>{
  for(const id of ids.filter(id=>CARDS[id].role==='siege')){
    const s={time:1},u={unitId:id,id:'unit',x:0,z:0,range:13,attacks:1,specialLevel:3,specialReady:0,castAt:0,
      hp:200,maxHp:300,team:'player',shield:0};
    const castle={id:'castle',kind:'castle',team:'enemy',x:15.7,z:0,hp:900,maxHp:1000};
    const tools={nearby:(_,team)=>team==='player'?[u]:[],abilityHits:[],heal:()=>{},applyStatus:()=>assert.fail('Building status')};
    const act=(time,foe=castle)=>{s.time=time;return castSpecial(s,u,foe,tools);};
    act(1);
    assert.equal(act(1.4),0,id);
    assert.equal(act(2.4,{...castle,hp:0}),undefined);
    assert.equal(act(3,{...castle,x:17}),undefined);
    assert.equal(act(3.2),1,id);
    assert.equal(act(3.3),undefined);
    assert.equal(act(4.1),2,id);
    assert.equal(act(5),3,id);
    assert.deepEqual(takeCasts(s).map(c=>c.lesson),[0,1,2,3]);
    assert.ok(tools.abilityHits.every(h=>h.target===castle&&h.damage>0));
  }
});

test('Training belongs to the commander, survives replay and affects all future copies',()=>{
  const g=teams({seed:2}),s=g.state,l=s.muster.leaders[0];
  l.keep=3;
  for(const id of ['grunt','footman','toString',undefined])assert.ok(!order(g,id).ok);
  for(const slot of [4,9])assert.ok(g.command({type:'recruit',slot,id:'footman'}).ok);
  assert.ok(g.command({type:'start'}).ok);
  assert.ok(order(g,'footman').ok);
  assert.equal(s.gold,10);
  assert.ok(!order(g,'footman').ok);
  assert.deepEqual(l.skills,{footman:1});
  assert.ok(s.muster.leaders.slice(1).every(a=>!Object.keys(a.skills).length));
  assert.deepEqual(s.units.filter(u=>!u.commander).map(u=>u.specialLevel),[0,0]);
  const replay=teams({seed:2});replay.state.muster.leaders[0].keep=3;
  for(const cmd of s.muster.log)assert.ok(replay.command(cmd).ok);
  for(const game of [g,replay]){game.update(60);game.update(45);}
  assert.equal(g.serialize(),replay.serialize());
  assert.deepEqual(s.units.filter(u=>!u.commander&&u.age<1).map(u=>u.specialLevel),[1,1]);
  assert.deepEqual(teams().state.muster.leaders[0].skills,{});
});

test('Army forge saves migrate with purchases intact and malformed skill data is rejected',()=>{
  const g=teams();
  g.state.muster.leaders[0].keep=2;
  g.command({type:'recruit',id:'footman',slot:49});
  g.command({type:'forge',tech:'health'});
  g.command({type:'start'});g.update(1);
  const old=legacyCamp(g,5);
  for(const l of old.muster.leaders)delete l.skills;
  for(const u of old.units){delete u.specialReady;delete u.specialLevel;delete u.castAt;}
  const current=resume(old);
  assert.deepEqual(current.state.muster.leaders[0],migratedLeader(g.state.muster.leaders[0]));
  assert.deepEqual(current.state.units,g.state.units.map(u=>{
    const slot=legacySlot(u.slot),point=legacyPoint(slot);
    return {...u,slot,point,rankZ:point.z};
  }));
  assert.equal(current.state.muster.leaders[0].forge.health,1);
  for(const corrupt of [
    s=>s.muster.leaders[0].skills={footman:4},
    s=>s.muster.leaders[0].skills={grunt:1},
    s=>s.muster.leaders[0].skills={footman:-1},
    s=>s.units[0].specialLevel=2,s=>s.units[0].specialReady=99,s=>s.units[0].castAt='a',
    s=>s.units[0].lesson={at:1,tier:1},s=>s.units[0].lesson={at:'1',tier:0},
    s=>s.muster.ledger.rows[0].casts=[1,2,3,-1],
  ]){
    const bad=JSON.parse(current.serialize());corrupt(bad);
    assert.throws(()=>resume(bad));
  }
});

test('Every ability has its own sound phrase and individual articulated special poses',()=>{
  const pcm=new Set(),poses=new Set();
  const ctx={createBuffer:(_,n)=>{const a=new Float32Array(n);return {getChannelData:()=>a};}};
  for(const id of all){
    const buf=signatureBuffer(ctx,id).getChannelData(0);
    assert.ok(buf.every(v=>Number.isFinite(v)&&Math.abs(v)<.93));
    assert.ok(buf.some(v=>Math.abs(v)>.4));
    pcm.add(createHash('sha256').update(buf).digest('hex'));
    const root=createUnitModel(id,'player'),joints=root.userData.joints;
    const values=()=>joints.flatMap(j=>[...j.position,j.rotation.x,j.rotation.y,j.rotation.z]);
    const data=[];
    for(const t of [-.13,.15]){
      animateUnit(root,{action:'idle'},1);
      const before=values();specialPose(root,t);
      data.push(values().map((v,i)=>Math.round((v-before[i])*1000)));
    }
    assert.ok(data.flat().every(Number.isFinite));
    assert.ok(data.flat().some(v=>v!==0),id);
    poses.add(JSON.stringify(data));
  }
  assert.equal(pcm.size,all.length);
  assert.ok(poses.size>=60);
});

test('Area abilities reach the whole crowd for half, control only the listed targets and spare anyone outside',()=>{
  const factions={};
  for(const [id,area] of Object.entries(AREA)){
    const {faction}=CARDS[id];
    factions[faction]=(factions[faction]||0)+1;
    const s={time:1},u={unitId:id,id:'caster',x:0,z:0,range:20,attacks:1,specialLevel:0,specialReady:0,castAt:0,hp:200,maxHp:300,team:'player',shield:0};
    // A tight column in front, and one straggler past every area.
    const crowd=Array.from({length:14},(_,i)=>({unitId:'footman',id:'e'+String(i).padStart(2,'0'),team:'enemy',x:1.5+(i%7)*.45,z:(i>6?.5:-.5),hp:400,maxHp:400}));
    const far={...crowd[0],id:'far',x:0,z:18};
    const all=[...crowd,far],hits=[],status=[];
    const tools={abilityHits:hits,heal(){},applyStatus:(t,key,n)=>status.push([t.id,key,n]),
      nearby:(from,team,r)=>team==='player'?[u]:all.filter(t=>Math.hypot(t.x-from.x,t.z-from.z)<=r)};
    castSpecial(s,u,crowd[0],tools);s.time=1.4;
    assert.equal(castSpecial(s,u,crowd[0],tools),0,id);
    const [cast]=takeCasts(s);
    assert.ok(cast.zone,id);
    assert.ok(cast.splash.length>3,id);
    const {base}=SPECIALS[id],reached=area.type==='poison'?status.filter(e=>e[1]==='poisons').map(e=>[e[0],e[2]]):hits.map(h=>[h.target.id,h.damage]);
    assert.equal(new Set(reached.map(e=>e[0])).size,14,id+' misses part of the crowd');
    assert.ok(!reached.some(e=>e[0]==='far'),id);
    const half=reached.filter(e=>e[1]===base/2);
    assert.equal(half.length,cast.splash.length,id);
    for(const h of hits)if(h.damage===base/2)assert.equal(h.duration,undefined,id+' controls the crowd');
    assert.match(skillText(id),/take half the/);
  }
  assert.deepEqual(Object.values(factions),[2,2,2,2,2,2]);
});
