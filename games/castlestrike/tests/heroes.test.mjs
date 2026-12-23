import test from 'node:test';
import assert from 'node:assert/strict';
import { teams,resume } from '../skirmish/lineup.js';
import { CARDS, TROOPS } from '../skirmish/armies.js';
import { HEROES, nextHeroStage, castUltimate, capstone } from '../skirmish/heroes.js';
import { drainBattleCues } from '../skirmish/battle-cues.js';
import { inspectUnit } from '../skirmish/inspection.js';
import { serviceSheet } from '../skirmish/reports.js';
import { createReferee } from '../skirmish/friendly-match.js';
import { replica } from '../skirmish/online.js';

function battle(id,teamSize=1){
  const g=teams({frontier:true,faction:CARDS[id].faction,opponentFaction:'alliance',teamSize,humans:[0,3]});
  const [l,,,enemy]=g.state.muster.leaders;
  l.gold=g.state.gold=5000;l.lumber=2000;
  for(let n=0;n<2;n++)order(g,{type:'keep'});
  enemy.slots[41]={id:'footman',rank:1};
  return g;
}
const recruit=id=>({type:'recruit',id,slot:47});
const talent=(id,branch=1,capstone=1)=>({type:'talent',id,branch,capstone});
function order(g,cmd){
  const r=g.command(cmd);
  assert.ok(r.ok,r.message);
}
function rejects(g,cmd){
  const before=g.serialize();
  assert.equal(g.command(cmd).ok,false);
  assert.equal(g.serialize(),before);
}
const leader=g=>g.state.muster.leaders[0];
const ownerHero=s=>s.units.find(u=>!u.commander&&u.hero);

test('Hero talents require the correct recruit and two valid choices, persist after dismissing and never charge the treasury',()=>{
  const g=battle('sylva'),l=leader(g);
  rejects(g,talent('sylva'));
  order(g,recruit('sylva'));
  rejects(g,talent('paladin'));rejects(g,talent('oak'));
  for(const bad of ['1',0,-1,3,{},null,true]){
    rejects(g,talent('sylva',bad));rejects(g,talent('sylva',1,bad));
  }
  const before=[l.gold,l.lumber];
  order(g,talent('sylva',2,1));
  assert.deepEqual([l.gold,l.lumber],before);
  rejects(g,talent('sylva',1,2));
  order(g,{type:'sell',slot:47});
  order(g,recruit('sylva'));
  rejects(g,talent('sylva',1,1));
  assert.deepEqual(leader(resume(g.serialize())).heroTalents,[2,1]);
  const bad=JSON.parse(g.serialize());
  bad.muster.leaders[0].heroTalents=[1,3];
  assert.throws(()=>resume(JSON.stringify(bad)));
  rejects(teams(),talent('paladin'));
});

test('In 3v3 a late hero earns one form per personal deployment and keeps it across moves and other commanders’ turns',()=>{
  const g=battle('tor',3),s=g.state,l=leader(g);
  g.update(35);g.update(35);g.update(35);
  order(g,recruit('tor'));
  assert.equal(nextHeroStage(l),1);
  g.update(35);
  const first=ownerHero(s);
  assert.equal(first.heroStage,1);
  order(g,talent('tor',1,2));
  order(g,{type:'move',slot:47,to:49});
  assert.equal(first.heroTalents,undefined);
  g.update(35);g.update(35);
  assert.equal(nextHeroStage(l),2);
  const predicted=inspectUnit(s,{commander:0,slot:49});
  g.update(35);
  const later=s.units.find(u=>u.heroStage===2&&u.commander===0);
  assert.equal(later.damage,predicted.stats.damage);
  assert.deepEqual(later.heroTalents,[1,2]);
  assert.equal(later.ultimateUsed,undefined);
  assert.equal(nextHeroStage(l),3);
  assert.equal(leader(resume(g.serialize())).heroMarches,2);
});

for(const [id,h] of Object.entries(HEROES))test(CARDS[id].name+' earns '+h.name+' once per legendary deployment, including save and resume',()=>{
  const g=battle(id),s=g.state;
  order(g,recruit(id));order(g,talent(id,2,2));
  for(let stage=1;stage<=3;stage++){
    const focus=inspectUnit(s,{commander:0,slot:47});
    assert.equal(focus.heroStage,stage);
    g.update(35);
    const hero=ownerHero(s);
    assert.equal(hero.heroStage,stage);
    for(const prop of ['damage','maxHp','range','armor'])assert.equal(hero[prop],focus.stats[prop]);
    assert.equal(hero.attackSpeed,focus.stats.attackInterval);
    if(stage<3)s.units.length=0;
  }
  const u=ownerHero(s),target=s.units.find(v=>v.commander===3);
  Object.assign(u,{x:-.8,z:0,attacks:2,specialReady:s.time+8,formed:false,hp:u.maxHp*.6});
  Object.assign(target,{x:.8,z:0,hp:8000,maxHp:8000,formed:false,specialReady:s.time+8});
  g.update(.1);
  assert.equal(u.ultimateUsed,undefined);
  const before=resume(g.serialize());
  for(const game of [g,before])game.update(2.7);
  assert.equal(u.ultimateUsed,true);
  assert.equal(before.serialize(),g.serialize());
  const cues=drainBattleCues(s).filter(e=>e.id==='ultimate');
  assert.equal(cues.length,1);
  assert.equal(cues[0].source.unitId,id);
  assert.ok(cues[0].targets.length);
  const inspected=inspectUnit(s,u.id);
  assert.equal(inspected.record.ultimates,1);
  assert.ok(serviceSheet(inspected).includes(h.name));
  const saved=resume(g.serialize());
  saved.update(5);
  assert.equal(drainBattleCues(saved.state).filter(e=>e.id==='ultimate').length,0);
  assert.equal(leader(saved).slots[47].service.ultimates,1);
  const bad=JSON.parse(g.serialize());
  ownerHero(bad).heroStage=2;
  assert.throws(()=>resume(JSON.stringify(bad)));
});

function exercise(id,a,b){
  const s={time:50};
  const unit=(team,i)=>({id:team+i,unitId:team==='player'?id:'footman',x:i/2,z:0,hp:500,maxHp:1000,team,shield:0,rallyTime:0});
  const allies=Array.from({length:8},(_,i)=>unit('player',i));
  const foes=Array.from({length:8},(_,i)=>unit('enemy',i));
  const u=allies[0];
  Object.assign(u,{attacks:3,range:8,heroStage:3,heroTalents:[a,b]});
  const tools={
    abilityHits:[],distance:(p,q)=>Math.abs(p.x-q.x),nearby:(_,team)=>team==='player'?allies:foes,
    ward:(_,t,n)=>t.shield=n,heal:(t,n)=>t.hp+=n,cleanse:(t,k)=>t[k]=[],
    applyStatus:(t,k,n)=>t[k]=n,applyControl:(t,k,n)=>t[k]=n,
  };
  assert.equal(castUltimate(s,u,{...foes[0],kind:'castle'},tools),false);
  assert.equal(castUltimate(s,u,foes[0],tools),true);
  assert.equal(castUltimate(s,u,foes[0],tools),false);
  return JSON.stringify({allies:allies.map(({hp,shield,rallyTime})=>[hp,shield,rallyTime]),foes,
    hits:tools.abilityHits.map(({damage,duration})=>[damage,duration])});
}
test('Each hero has four mechanically distinct legendary paths and a free base ultimate',()=>{
  assert.equal(Object.values(TROOPS).flat().filter(u=>u.hero).length,6);
  for(const id of Object.keys(HEROES)){
    const results=new Set();
    for(const branch of [1,2])for(const leaf of [1,2]){
      assert.ok(capstone(id,[branch,leaf]).name);
      results.add(exercise(id,branch,leaf));
    }
    assert.equal(results.size,4,id);
    const g=battle(id);
    order(g,recruit(id));
    const l=leader(g);
    l.heroMarches=2;l.sent=2;
    g.update(35);
    const u=ownerHero(g.state);
    assert.equal(u.heroStage,3);
    assert.equal(u.heroTalents,undefined);
  }
});

test('A legal east-side talent order is replayed by the host, guest and reconnecting client',()=>{
  let now=0;
  const referee=createReferee({teamSize:1,faction:'alliance',opponentFaction:'storm',seed:87,id:'heroes',
    hostName:'Ada',guestName:'Jax',now:()=>now});
  const west=replica(referee(0,'sync')),east=replica(referee(3,'sync'));
  const send=cmd=>referee(3,'order',{cmd});
  for(const job of ['gold','gold','gold','lumber'])send({type:'hire',job});
  for(let t=0;t<13;t++){
    now+=45000;
    for(const i of [0,3])referee(i,'sync');
  }
  send({type:'keep'});send({type:'keep'});send(recruit('tor'));
  assert.throws(()=>send({...talent('tor'),seat:0}));
  send(talent('tor',2,1));
  now+=35000;
  west.sync(referee(0,'sync',{after:west.offset}));east.sync(referee(3,'sync',{after:east.offset}));
  const fresh=replica(referee(3,'sync'));
  assert.deepEqual(east.state.muster.leaders[0].heroTalents,[2,1]);
  assert.deepEqual(east.state.muster.leaders[0],west.state.muster.leaders[3]);
  assert.deepEqual(fresh.state.muster.leaders[0],east.state.muster.leaders[0]);
  assert.equal(ownerHero(east.state).heroStage,1);
});
