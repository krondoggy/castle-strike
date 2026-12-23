import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, TROOPS } from '../skirmish/lineup.js';
import { HOUSE_COST, HOUSE_SIZE, MAX_HOUSES, MAX_CREW, population, populationLimit,
  canDismissPeasant, workerPose, gather, tripTicks } from '../skirmish/frontier.js';

const create=()=>teams({frontier:true});
const leader=g=>g.state.muster.leaders[0];
function fund(g,gold=10000,lumber=10000){
  g.state.gold=leader(g).gold=gold;
  leader(g).lumber=lumber;
}
function order(g,type,params={}){
  const result=g.command({type,...params});
  assert.ok(result.ok,result.message);
}
function reject(g,type,params={}){
  const before=g.serialize();
  assert.equal(g.command({type,...params}).ok,false);
  assert.equal(g.serialize(),before);
}

test('One initial house per commander. Additional homes cost both resources and protect the first hire',()=>{
  const g=create(),l=leader(g);
  assert.deepEqual(HOUSE_COST,{gold:100,lumber:50});
  for(const owner of g.state.muster.leaders){
    assert.equal(owner.houses,1);
    assert.equal(population(owner),0);
    assert.equal(populationLimit(owner),10);
  }
  fund(g,175,49);reject(g,'house');
  fund(g,174,50);reject(g,'house');
  fund(g,175,50);order(g,'house');
  assert.deepEqual([l.houses,populationLimit(l),g.state.gold,l.gold,l.lumber],[2,20,75,75,0]);
  assert.equal(g.state.muster.ledger.rows[0].spent,100);
  assert.deepEqual(g.state.muster.log,[{type:'house',tick:0}]);
  for(const ai of g.state.muster.leaders.slice(1))assert.equal(ai.houses,1);
  order(g,'hire',{job:'gold'});
  g.update(19.9);
  assert.equal(g.state.gold,20);
  reject(teams(),'house');
});

test('The cap counts peasants and formation slots once through moves, promotions, waves and dismissals',()=>{
  const g=create(),l=leader(g);
  fund(g);
  for(let i=0;i<9;i++)order(g,'hire',{job:'gold'});
  order(g,'recruit',{id:'footman',slot:1});
  assert.equal(population(l),10);
  reject(g,'recruit',{id:'footman',slot:2});
  reject(g,'hire',{job:'lumber'});
  reject(g,'dismissPeasant');
  order(g,'move',{slot:1,to:2});
  order(g,'upgrade',{slot:2});
  order(g,'assign',{job:'lumber'});
  order(g,'refundPeasant');
  assert.equal(population(l),9);
  order(g,'recruit',{id:'footman',slot:1});
  g.update(35);
  assert.equal(l.sent,2);
  assert.equal(population(l),10);
  order(g,'sell',{slot:1});
  assert.equal(population(l),9);
  order(g,'hire',{job:'lumber'});
  order(g,'house');
  order(g,'recruit',{id:'footman',slot:3});
  assert.equal(population(l),11);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Old saves receive just enough houses. Explicit invalid capacity is rejected',()=>{
  const g=create();
  fund(g);
  for(let j=0;j<3;j++)order(g,'house');
  for(let slot=0;slot<11;slot++)order(g,'recruit',{id:'footman',slot});
  for(let i=0;i<10;i++)order(g,'hire',{job:'lumber'});
  const save=JSON.parse(g.serialize());
  for(const l of save.muster.leaders)delete l.houses;
  const restored=resume(save);
  assert.deepEqual(restored.state.muster.leaders.map(l=>l.houses),[3,1,1,1,1,1]);
  assert.equal(population(leader(restored)),21);
  assert.equal(restored.state.gold,g.state.gold);
  for(const value of [null,-1,0,2,3.5,MAX_HOUSES+1,'5']){
    const bad=JSON.parse(g.serialize());
    bad.muster.leaders[0].houses=value;
    assert.throws(()=>resume(bad));
  }
});

test('A full 60-person save can grow to 48 troops and 52 workers',()=>{
  const g=create();
  fund(g);
  while(leader(g).houses<6)order(g,'house');
  for(let slot=0;slot<48;slot++)order(g,'recruit',{id:'footman',slot});
  for(let i=0;i<12;i++)order(g,'hire',{job:'gold'});
  const restored=resume(g.serialize()),l=leader(restored);
  assert.equal(population(l),60);
  reject(restored,'hire',{job:'lumber'});
  for(let house=7;house<=10;house++){
    order(restored,'house');
    assert.equal(populationLimit(l),house*10);
    for(let i=0;i<10;i++)order(restored,'hire',{job:'lumber'});
  }
  assert.equal(population(l),100);
  reject(restored,'hire',{job:'gold'});
  restored.update(35);
  assert.equal(l.sent,48);
  assert.equal(population(l),100);
  assert.equal(resume(restored.serialize()).serialize(),restored.serialize());
});

test('Every split from 100 peasants to 100 troops fits, including a final recruit with exact funds',()=>{
  const g=create(),l=leader(g);
  fund(g);
  while(l.houses<MAX_HOUSES)order(g,'house');
  reject(g,'house');
  assert.equal(populationLimit(l),100);
  for(let i=0;i<100;i++)order(g,'hire',{job:'gold'});
  reject(g,'hire',{job:'gold'});
  reject(g,'recruit',{id:'footman',slot:99});
  reject(g,'dismissPeasant');
  g.update(23);
  fund(g,9500);
  for(let slot=0;slot<100;slot++){
    assert.ok(canDismissPeasant(l,true));
    const before=l.gold;
    order(g,'dismissPeasant');
    assert.equal(l.gold,before);
    assert.equal(population(l),99);
    order(g,'recruit',{id:'footman',slot});
    assert.equal(population(l),100);
    assert.equal(l.peasants.length,99-slot);
  }
  assert.equal(l.gold,0);
  reject(g,'hire',{job:'gold'});
  reject(g,'dismissPeasant');
  g.update(12);
  assert.equal(l.sent,100);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
  order(g,'sell',{slot:99});
  order(g,'sell',{slot:98});
  order(g,'hire',{job:'gold'});
  assert.equal(population(l),99);
});

test('Survivors leave room for both commanders to send a second full army',()=>{
  const g=teams({frontier:true,teamSize:1,humans:[0,3],opponentFaction:'horde'});
  const {leaders}=g.state.muster;
  for(const i of [0,3]){
    const l=leaders[i];
    l.gold=l.lumber=20000;
    for(let n=1;n<MAX_HOUSES;n++)assert.ok(g.command({type:'house'},i).ok);
    for(let slot=0;slot<100;slot++){
      assert.ok(g.command({type:'recruit',slot,id:i?'grunt':'footman'},i).ok);
    }
  }
  g.update(35);
  assert.equal(g.state.units.length,200);
  g.update(35);
  assert.ok(g.state.units.length>200);
  for(const i of [0,3]){
    assert.equal(population(leaders[i]),100);
    assert.equal(leaders[i].sent,200);
    assert.equal(leaders[i].lastMarch.troops.length,100);
  }
  const save=g.serialize();
  assert.equal(resume(save).serialize(),save);
});

test('Bulk dismissal frees several places without a refund and preserves a path back to gathering',()=>{
  const g=create(),l=leader(g);
  for(let i=0;i<4;i++)order(g,'hire',{job:'lumber'});
  g.update(36);
  for(const count of [0,-1,1.5,'2',null,5,4])reject(g,'dismissPeasant',{count});
  const before=l.gold;
  order(g,'dismissPeasant',{count:3});
  assert.equal(l.peasants.length,1);
  assert.equal(l.gold,before);
  assert.deepEqual(g.state.muster.log.at(-1),{type:'dismissPeasant',tick:360,count:3});
  reject(g,'dismissPeasant');
  fund(g,99);
  order(g,'recruit',{id:'footman',slot:0});
  order(g,'dismissPeasant');
  assert.equal(l.peasants.length,0);
  order(g,'sell',{slot:0});
  assert.equal(l.gold,75);
  order(g,'hire',{job:'gold'});
  assert.equal(l.gold,0);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Legacy workers can leave without turning into refundable hires on reload',()=>{
  const original=create();
  original.update(.1);
  const raw=JSON.parse(original.serialize()),l=raw.muster.leaders[0];
  delete l.startingCrew;
  l.peasants=Array.from({length:4},()=>({site:'gold',job:'gold',distance:0,work:0}));
  l.delivery={tick:1,gold:104,lumber:0};
  const g=resume(raw);
  order(g,'dismissPeasant',{count:2});
  const restored=resume(g.serialize());
  reject(restored,'refundPeasant');
  order(restored,'dismissPeasant',{count:2});
  assert.equal(population(leader(restored)),0);
  assert.equal(leader(restored).gold,300);
  order(restored,'hire',{job:'gold'});
  order(restored,'refundPeasant');
  assert.equal(resume(restored.serialize()).serialize(),restored.serialize());
});

test('Additional worker groups have distinct stops and preserve the original pace',()=>{
  for(const job of ['gold','lumber']){
    const starts=new Set(),ends=new Set();
    for(let i=0;i<MAX_CREW;i++){
      const l={gold:0,lumber:0,peasants:Array.from({length:i+1},()=>({job,site:job,distance:0,work:0}))};
      const pose=()=>workerPose(l.peasants[i],i);
      const start=pose();
      starts.add(start.x+'/'+start.z);
      const duration=tripTicks(job,i);
      assert.ok(duration>=190&&duration<=230);
      for(let tick=1;tick<duration;tick++){
        gather(l,tick);
        if(pose().working)break;
      }
      const end=pose();
      assert.ok(end.working);
      ends.add(end.x+'/'+end.z);
    }
    assert.equal(starts.size,MAX_CREW);
    assert.equal(ends.size,MAX_CREW);
  }
});

test('AI commanders pay for housing when their shared population reaches the limit',()=>{
  const g=create();
  for(const l of g.state.muster.leaders.slice(1)){
    l.peasants=Array.from({length:6},(_,j)=>({site:j?'gold':'lumber',job:j?'gold':'lumber',distance:0,work:0}));
    for(let j=0;j<4;j++)l.slots[j]={id:TROOPS[l.faction][0].id,rank:1};
    assert.equal(population(l),HOUSE_SIZE);
  }
  g.update(.1);
  for(const [i,l] of g.state.muster.leaders.entries()){
    if(!i){assert.equal(l.houses,1);continue;}
    assert.deepEqual([l.houses,l.gold,l.lumber],[2,200,50]);
    assert.equal(g.state.muster.ledger.rows[i].spent,100);
  }
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});
