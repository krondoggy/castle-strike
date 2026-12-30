import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, TROOPS } from '../skirmish/lineup.js';
import { YIELD, forecast, loadSize, gather, tripTicks } from '../skirmish/frontier.js';
import { TRADITIONS, loadBonus, tradition } from '../skirmish/traditions.js';
import { inspectUnit } from '../skirmish/inspection.js';
import { ranges } from '../skirmish/ranges.js';
import { modifyHits } from '../skirmish/veterans.js';
import { fighterRecord } from '../skirmish/ledger.js';
import { castSpecial } from '../skirmish/specials.js';
import { createReferee } from '../skirmish/friendly-match.js';
import { replica } from '../skirmish/online.js';

const captain=g=>g.state.muster.leaders[0];
const create=(faction,opponentFaction='undead')=>{
  const g=teams({faction,frontier:true,teamSize:1,humans:[0,3],opponentFaction});
  g.state.gold=captain(g).gold=5000;
  captain(g).lumber=4000;
  return g;
};
function order(g,type,fields={}){
  const r=g.command({type,...fields});
  assert.equal(r.ok,true,r.message);
}
function choose(g,id){
  order(g,'keep');
  order(g,'tradition',{id});
}
function reject(g,id){
  const before=g.serialize();
  assert.equal(g.command({type:'tradition',id}).ok,false);
  assert.equal(g.serialize(),before);
}
const poison=(u,source)=>{u.hp=1;u.poisons.push({sourceId:source.id+'-special',unitId:source.unitId,
  team:source.team,amount:500,expiresAt:37});};

test('All twelve traditions require Keep II, cost no extra resources and are permanent per commander',()=>{
  const ids=Object.values(TRADITIONS).flat().map(t=>t.id);
  assert.equal(new Set(ids).size,12);
  for(const [faction,choices] of Object.entries(TRADITIONS))for(const {id} of choices){
    const g=create(faction),l=captain(g);
    reject(g,id);
    order(g,'keep');
    reject(g,ids.find(t=>!tradition(faction,t)));
    reject(g,'');
    const purse=[l.gold,l.lumber];
    order(g,'tradition',{id});
    assert.deepEqual([l.gold,l.lumber],purse);
    assert.equal(g.state.muster.leaders[3].tradition,undefined);
    for(const choice of choices)reject(g,choice.id);
    order(g,'keep');
    assert.equal(captain(resume(g.serialize())).tradition,id);
    const bad=JSON.parse(g.serialize());
    bad.muster.leaders[0].keep=1;
    assert.throws(()=>resume(JSON.stringify(bad)));
    if(id==='plunder'||id==='tithe'){
      bad.muster.leaders[0].keep=2;
      bad.muster.leaders[0][id==='plunder'?'plunder':'souls']=16;
      assert.throws(()=>resume(JSON.stringify(bad)));
    }
  }
  reject(teams(),'guild');
});

test('Sunward protects the screening infantry too and leaves the last sighted wave unchanged',()=>{
  const g=create('alliance'),s=g.state,l=captain(g);
  for(const [id,slot] of [['archer',21],['footman',23],['footman',4]])order(g,'recruit',{id,slot});
  g.update(35);
  const old=s.units.find(u=>u.slot===23);
  choose(g,'bastion');
  assert.equal(old.shield,0);
  assert.equal(old.tradition,undefined);
  assert.equal(l.lastMarch.tradition,undefined);
  for(const [slot,shield] of [[23,55],[21,70],[4,0]])assert.equal(inspectUnit(s,{commander:0,slot}).stats.shield,shield);
  const copy=resume(g.serialize());
  for(const x of [g,copy])x.update(35);
  assert.equal(g.serialize(),copy.serialize());
  assert.equal(l.lastMarch.tradition,'bastion');
  assert.equal(s.units.find(u=>u.tradition==='bastion').shield,55);
});

test('Cinderclan Bloodrage snapshots only a paired flank, keeps splash ratios and caps after five hits',()=>{
  const g=create('horde');
  choose(g,'rage');
  for(const slot of [0,2,32])order(g,'recruit',{slot,id:'headhunter'});
  g.update(35);
  const s=resume(g.serialize()).state;
  const u=s.units.find(t=>t.slot===0);
  assert.equal(u.tradition,'rage');
  assert.equal(s.units.find(t=>t.slot===32).tradition,undefined);
  for(const [attackNumber,expected] of [[1,100],[2,104],[6,120],[100,120]]){
    const hit={main:true,attack:{attackNumber,unitId:u.unitId},damage:100,target:{},source:{id:u.id}};
    const splash={...hit,damage:45,main:false};
    modifyHits([hit,splash],()=>[],id=>fighterRecord(s,id),{});
    assert.equal(hit.damage,expected);
    assert.ok(Math.abs(splash.damage-expected*.45)<.0001);
    u.attacks=attackNumber-1;
    assert.equal(Math.round(inspectUnit(s,u.id).stats.damage/u.damage*100),expected);
  }
});

test('War Spoils credits the poison owner for at most five kills per wave and Grave Tithe counts final losses',()=>{
  const g=create('horde'),s=g.state,[l,,,enemy]=s.muster.leaders;
  choose(g,'plunder');
  order(g,'recruit',{id:'grunt',slot:2});
  enemy.keep=2;
  assert.ok(g.command({type:'tradition',id:'tithe'},3).ok);
  for(let j=0;j<7;j++)enemy.slots[j]={id:'ghoul',rank:1};
  g.update(35);
  const source=s.units.find(u=>!u.commander),gold=l.gold,wood=l.lumber;
  for(const target of s.units.filter(u=>u.commander))poison(target,source);
  g.update(1);
  assert.deepEqual([l.plunder,l.gold-gold,l.lumber-wood],[5,30,15]);
  assert.equal(enemy.souls,7);
  assert.equal(loadSize(enemy,'gold'),YIELD.gold+2);
  const saved=resume(g.serialize());
  assert.equal(captain(saved).plunder,5);
  saved.update(34);
  assert.equal(captain(saved).plunder,0);
});

for(const [faction,id,unitId,radius] of [['oath','sanctuary','monk',7],['undead','feast','ghoul',8]]){
  test(id+' reaches allies beyond base range with matching inspection and combat effects',()=>{
    const g=create(faction,'horde'),s=g.state;
    choose(g,id);
    for(let slot=0;slot<5;slot++)order(g,'recruit',{slot,id:unitId});
    s.muster.leaders[3].slots[3]={id:'grunt',rank:1};
    g.update(35);
    const [victim,...friends]=s.units.filter(u=>!u.commander);
    const focus=inspectUnit(s,victim.id);
    assert.equal(ranges(unitId,focus.stats.range,focus.tradition).at(-1).radius,radius);
    for(const [j,u] of [victim,...friends].entries()){
      Object.assign(u,{x:0,z:j?radius-.5:0,hp:50+j,stunTime:3,stunUntil:38});
    }
    poison(victim,s.units.find(u=>u.commander===3));
    g.update(.2);
    assert.ok(victim.hp<=0);
    if(id==='sanctuary')assert.deepEqual(friends.map(u=>u.shield),[70,70,70,0]);
    else for(const u of friends)assert.ok(u.hp>=100);
  });
}

function cast(faction,id,unitId){
  const g=create(faction,'alliance');
  choose(g,id);
  captain(g).slots[0]={id:unitId,rank:1};
  g.update(35);
  const [u]=g.state.units;
  Object.assign(u,{attacks:1,castAt:35,x:0,z:0});
  const foe=(x)=>({x,z:0,hp:100,team:'enemy',unitId:'footman',id:'e'+x});
  const ally=(hp)=>({x:1,z:1,hp,maxHp:100,team:'player',id:'p'+hp});
  const enemies=[1,5.1,6.5,6.8].map(foe),friends=[70,35,15].map(ally),abilityHits=[];
  castSpecial(g.state,u,enemies[0],{abilityHits,applyStatus(){},heal(t,n){t.hp+=n;},
    nearby:(from,team,r)=>(team==='player'?friends:enemies).filter(t=>Math.hypot(t.x-from.x,t.z-from.z)<=r)});
  return {friends,abilityHits};
}
test('Twin Bloom heals the two most wounded, Forked Current arcs past the primary victim',()=>{
  assert.deepEqual(cast('grove','bloom','briarhide').friends.map(t=>t.hp),[70,65,45]);
  const {abilityHits}=cast('storm','tempest','crag');
  assert.deepEqual(abilityHits.map(p=>[p.target.x,p.damage]),[[1,47],[5.1,22],[6.5,22]]);
});

test('Delivery bonuses follow actual houses, staffing, cross-site upgrades and elite troops',()=>{
  for(const [faction,id,gold,lumber] of [['alliance','guild',4,0],['grove','roots',2,4],['storm','runeworks',4,2],['oath','pilgrims',2,2]]){
    const g=create(faction),l=captain(g);
    choose(g,id);
    for(const job of ['gold','lumber'])order(g,'hire',{job});
    if(id==='guild')for(let j=0;j<4;j++)order(g,'house');
    if(id==='roots'){
      assert.equal(loadBonus(l,'gold'),0);
      order(g,'hire',{job:'lumber'});
    }
    if(id==='runeworks')for(const job of ['gold','lumber','lumber'])order(g,'industry',{job});
    if(id==='pilgrims'){
      order(g,'keep');
      for(let n=0;n<5;n++)g.update(35);
      order(g,'hero',{id:TROOPS[faction].find(t=>t.hero).id});
      assert.ok(g.command({type:'hero',id:'deathknight'},3).ok);
      order(g,'recruit',{slot:1,id:'monk'});
      order(g,'upgrade',{slot:1});order(g,'upgrade',{slot:1,branch:1});
    }
    assert.deepEqual([loadBonus(l,'gold'),loadBonus(l,'lumber')],[gold,lumber]);
    const ticks=1+Math.max(tripTicks('gold',0),tripTicks('lumber',1));
    const predicted=forecast(l,ticks),before=l.lumber;
    let earned=0;
    for(let tick=1;tick<ticks;tick++)earned+=gather(l,tick);
    assert.ok(earned>0&&l.lumber>before);
    assert.deepEqual(predicted,{gold:earned,lumber:l.lumber-before});
  }
});

test('A full Deep Roots delivery still loads after a reassignment reduces future earnings',()=>{
  const g=create('grove'),l=captain(g);
  choose(g,'roots');
  // Synchronize ten loads and queue two job changes for the next shift.
  let tick=0;
  const drop=1194;
  for(const [i,trips] of [6,5,5,4,4,3,3,2,2,1].entries()){
    const start=drop-trips*tripTicks('gold',i);
    g.update((start-tick)/10);
    tick=start;
    order(g,'hire',{job:'gold'});
  }
  g.update((drop-1-tick)/10);
  for(let i=0;i<2;i++)order(g,'assign',{job:'lumber'});
  g.update(.1);
  assert.equal(l.delivery.gold,220);
  order(g,'assign',{job:'gold'});
  assert.equal(loadSize(l,'gold'),20);
  assert.equal(captain(resume(g.serialize())).delivery.gold,220);
  l.delivery.gold++;
  assert.throws(()=>resume(g.serialize()));
});

test('AI chooses a legal tradition for every active faction and deterministic saves keep it',()=>{
  for(const faction of Object.keys(TRADITIONS)){
    const g=teams({frontier:true,teamSize:1,opponentFaction:faction});
    const [,reserve,,enemy]=g.state.muster.leaders;
    enemy.keep=2;
    g.update(8);
    assert.ok(tradition(faction,enemy.tradition));
    assert.equal(reserve.tradition,undefined);
    const copy=resume(g.serialize());
    for(const x of [g,copy])x.update(30);
    assert.equal(copy.serialize(),g.serialize());
  }
});

test('A friendly match accepts each commander’s own choice and mirrors it on both clients',()=>{
  let now=0;
  const host=createReferee({direct:false, teamSize:1,faction:'alliance',opponentFaction:'grove',seed:31,id:'kingdoms',
    hostName:'Atlas',guestName:'Bea',now:()=>now});
  const views=[0,3].map(i=>replica(host(i,'sync')));
  const send=(i,cmd)=>host(i,'order',{cmd});
  for(const i of [0,3])for(let j=0;j<3;j++)send(i,{type:'hire',job:'gold'});
  for(let t=1;t<=6;t++){
    now+=20000;
    for(const i of [0,3])host(i,'sync');
  }
  for(const [i,id] of [[0,'guild'],[3,'roots']]){
    send(i,{type:'keep'});
    send(i,{type:'tradition',id});
  }
  for(const [j,v] of views.entries()){
    v.sync(host(j*3,'sync',{after:v.offset}));
    assert.deepEqual([v.state.muster.leaders[0].tradition,v.state.muster.leaders[3].tradition],
      j?['roots','guild']:['guild','roots']);
  }
});
