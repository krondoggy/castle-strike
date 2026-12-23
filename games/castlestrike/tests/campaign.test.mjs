import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume,WAVE} from '../skirmish/lineup.js';
import {LEGEND,LEGENDS} from '../src/legends.js';
import {CARDS,TROOPS} from '../skirmish/armies.js';
import {fallen} from '../skirmish/legendary-siege.js';
import {takeCasts} from '../skirmish/specials.js';
import {challengeOptions,localProgress,awardCrown,BRIDGE_GUNS,RIVALS} from '../skirmish/campaign.js';

test('Six crowns advance only in order, survive reload, and do not count defeats, custom wins or replays',()=>{
  let value;
  const db={getItem:()=>value,setItem:(_,v)=>{value=v;}};
  const custom=teams({frontier:true,teamSize:1}).state;
  custom.status='victory';
  assert.equal(awardCrown(custom,-1,db).top,-1);
  assert.equal(new Set(RIVALS).size,6);
  for(let tier=0;tier<6;tier++){
    const top=localProgress(db);
    assert.equal(top,tier-1);
    assert.throws(()=>challengeOptions('storm',tier+1,top));
    const g=teams(challengeOptions('storm',tier,top));
    g.state.muster.campaign=tier;
    const s=resume(g.serialize()).state;
    assert.equal(s.enemyFaction,RIVALS[tier]);
    assert.equal(s.muster.campaign,tier);
    g.state.muster.seed++;
    assert.throws(()=>resume(g.serialize()));
    s.status='defeat';
    assert.equal(awardCrown(s,top,db).top,top);
    s.status='victory';
    assert.equal(awardCrown(s,top,db).top,tier);
    assert.deepEqual(awardCrown(s,tier,db),{top:tier});
  }
  assert.equal(localProgress(db),5);
  value='99';
  assert.equal(localProgress(db),-1);
});

test('Requests expire after one team rotation, resume mid-order, and reject invalid seats and online play',()=>{
  const cmd={type:'request',seat:1,id:'siege'};
  for(const options of [{teamSize:1},{humans:[0,3]},{frontier:false}])
    assert.equal(teams({frontier:true,...options}).command(cmd).ok,false);
  for(const teamSize of [2,3]){
    const g=teams({frontier:true,teamSize});
    for(const invalid of [{seat:0},{seat:teamSize},{seat:3},{id:'constructor'}])
      assert.equal(g.command({...cmd,...invalid}).ok,false);
    assert.ok(g.command(cmd).ok);
    g.update(55);
    const saved=resume(g.serialize());
    saved.update(WAVE*teamSize/10-55.1);
    assert.equal(saved.state.muster.leaders[1].request.id,'siege');
    saved.update(.1);
    assert.equal(saved.state.muster.leaders[1].request,undefined);
  }
});

function duel(faction){
  const g=teams({frontier:true,faction,opponentFaction:'alliance',humans:[0,3],teamSize:1});
  const s=g.state,l=s.muster.leaders[0];
  s.gold=l.gold=6000;l.lumber=2000;
  const id=LEGEND[faction].id;
  const buy=(unit=id,slot=48)=>g.command({type:'recruit',id:unit,slot});
  assert.ok(g.command({type:'keep'}).ok);
  assert.equal(buy().ok,false);
  assert.ok(g.command({type:'keep'}).ok);
  assert.equal(buy(faction==='storm'?'titan':'leviathan').ok,false);
  l.lumber=129;
  assert.equal(buy().ok,false);
  l.lumber=1000;
  const gold=l.gold;
  assert.ok(buy().ok);
  assert.equal(gold-l.gold,720);
  assert.equal(l.lumber,870);
  assert.equal(buy(id,28).ok,false);
  assert.equal(g.command({type:'upgrade',slot:48}).ok,false);
  assert.equal(g.command({type:'skill',id}).ok,false);
  assert.ok(g.command({type:'recruit',slot:48,id:'footman'},3).ok);
  g.update(35);
  return g;
}
for(const {id,name,faction} of Object.values(LEGENDS)){
  test(name+' pays once, casts, restores in combat and never duplicates a survivor',()=>{
    const g=duel(faction),s=g.state,[u,v]=s.units;
    assert.equal(u.unitId,id);
    u.x=-1;v.x=1;u.z=v.z=0;v.hp=v.maxHp=25000;v.damage=1;v.specialReady=s.time+10;
    g.update(4);
    assert.ok(takeCasts(s).some(c=>c.unitId===id));
    assert.ok(v.hp<v.maxHp);
    const copy=resume(g.serialize());
    for(const match of [g,copy])match.update(31);
    assert.equal(g.serialize(),copy.serialize());
    assert.equal(s.units.filter(v=>v.unitId===id).length,1);
    assert.deepEqual(s.muster.leaders[0].lastMarch.troops,[]);
    s.muster.leaders[0].slots[28]={id,rank:1};
    assert.throws(()=>resume(g.serialize()));
  });
}
test('A destroyed engine returns with the next wave and has a fresh identity',()=>{
  const g=duel('undead'),s=g.state,[u]=s.units;
  u.hp=0;
  g.update(35);
  const next=s.units.filter(t=>t.unitId==='titan');
  assert.equal(next.length,1);
  assert.notEqual(next[0].id,u.id);
  assert.equal(next[0].devoured,undefined);
  assert.equal(s.muster.leaders[0].sent,2);
});
test('Archon recalls only three local regular troops at 40% health, once, for 20 seconds',()=>{
  const g=duel('oath'),s=g.state,[u,v]=s.units;
  const body={commander:0,x:u.x,z:u.z,unitId:'monk'};
  for(const changed of [{hero:true},{commander:1},{x:u.x+12},{summonedBy:u.id},{unitId:'archon'}])
    fallen(s.units,{...body,...changed});
  assert.equal(u.fallen,undefined);
  const ids=TROOPS.oath.filter(d=>!d.hero).slice(0,4).map(d=>d.id);
  for(const unitId of ids)fallen(s.units,{...body,unitId});
  assert.deepEqual(u.fallen,ids.slice(0,3));
  u.x=-1;v.x=1;u.z=v.z=0;v.hp=v.maxHp=25000;v.damage=1;v.specialReady=s.time+10;
  g.update(3);
  const copy=resume(g.serialize()),returned=copy.state.units.filter(t=>t.returned);
  assert.equal(returned.length,3);
  for(const t of returned){
    assert.equal(t.maxHp,Math.round(CARDS[t.unitId].hp*.4));
    assert.equal(t.summonedBy,u.id);
  }
  copy.update(21);
  assert.ok(copy.state.units.every(t=>!t.returned));
  u.fallen=['archon'];
  assert.throws(()=>resume(g.serialize()));
});
test('Grave Titan devours at most six bodies in range and saves the count',()=>{
  const g=duel('undead'),s=g.state,[u]=s.units;
  let health=0;
  const heal=(source,targets,amount)=>{assert.equal(targets[0],u);health+=amount;};
  const body={unitId:'footman',x:u.x,z:u.z};
  fallen(s.units,{...body,x:u.x+8},heal);
  fallen(s.units,{...body,summonedBy:'u1'},heal);
  assert.equal(health,0);
  for(let i=0;i<10;i++)fallen(s.units,body,heal);
  assert.equal(health,420);
  assert.equal(resume(g.serialize()).state.units[0].devoured,6);
  u.devoured=7;
  assert.throws(()=>resume(g.serialize()));
});

test('Bridge artillery waits for 20 minutes, respects contested ground, and hits gates, towers and castle in order',()=>{
  const g=duel('alliance'),s=g.state,[u,v]=s.units;
  const targets=s.structures.filter(t=>t.team==='enemy');
  const castle=targets.find(t=>t.kind==='castle');
  s.control=1;
  s.muster.tick=BRIDGE_GUNS-101;
  g.update(.1);
  assert.ok(targets.every(t=>t.hp===t.maxHp));
  u.z=v.z=0;u.x=-3;v.x=3;
  s.muster.tick=BRIDGE_GUNS-1;
  g.update(.1);
  assert.ok(targets.every(t=>t.hp===t.maxHp));
  s.units=[];
  g.update(10);
  const hit=targets.find(t=>t.hp<t.maxHp);
  assert.equal(hit.id,'enemy-gate-outer');
  assert.equal(hit.hp,hit.maxHp*.8);
  hit.hp=0;
  g.update(10);
  assert.ok(targets.some(t=>t.kind==='tower'&&t.hp===t.maxHp*.8));
  assert.ok(targets.filter(t=>t.id.includes('inner')).every(t=>t.hp===t.maxHp));
  for(const t of targets)if(t.kind!=='castle')t.hp=0;
  castle.hp=1;
  g.update(10);
  assert.equal(s.status,'victory');
});
