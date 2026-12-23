import test from 'node:test';
import assert from 'node:assert/strict';
import { resume, teams } from '../skirmish/lineup.js';
import { pointOf, assignedFlank } from '../skirmish/board.js';
import { TROOPS, CARDS, FACTION, covered } from '../skirmish/armies.js';
import { LEGEND } from '../src/legends.js';
import { AI_ORDERS, commandAI, commandStyle, personality, strategy } from '../skirmish/commanders.js';
import { AI_TIERS, GROWTH } from '../skirmish/ai-tiers.js';
import { WAVE } from '../skirmish/campaign.js';

test('Personality stays with a commander across marches and reloads and varies by seat and seed',()=>{
  const styles=new Set();
  for(const seed of [11,12,13,14]){
    const match=teams({frontier:true,seed,edge:3,difficulty:'hard'});
    const side=s=>[3,4,5].map(i=>personality(s,i));
    const stylesAtStart=side(match.state);
    assert.equal(new Set(stylesAtStart).size,3);
    styles.add(stylesAtStart[0]);
    assert.ok(commandStyle(match.state,3).description);
    match.update(120);
    const restored=resume(match.serialize());
    assert.deepEqual(side(restored.state),stylesAtStart);
    for(const run of [match,restored])run.update(40);
    assert.equal(match.serialize(),restored.serialize());
  }
  assert.deepEqual(styles,new Set(['aggressor','guardian','tactician','architect']));
});

// Let the real shop execute an isolated AI decision on an established base.
// All human seats prevent a second buyer from acting in the same test.
function camp({faction='alliance',seed=3,seat=3,tier=1,keep=2,gold=1500,army,evolution=true,lumber=500,cutters}={}){
  const {edge,difficulty}=AI_TIERS[tier];
  const g=teams({frontier:true,evolution,humans:[0,1,2,3,4,5],seed,edge,difficulty,
    allies:[faction],opponentFaction:faction});
  const s=g.state,m=s.muster,l=m.leaders[seat];
  // The sharp AI only trains troops once its crew is hired. Give it a full one.
  const plan=difficulty==='hard'&&seat>=3&&GROWTH[edge];
  l.gold=gold;l.lumber=lumber;l.houses=plan?6:4;l.keep=keep;
  l.industry={gold:keep,lumber:keep};
  const line=army||['footman','archer'];
  line.forEach((id,j)=>l.slots[j+34]={id,rank:1});
  cutters??=plan?(faction==='grove'?2:0):tier<=1&&line.length<4?1:3;
  l.peasants=Array.from({length:plan?plan.cap:18},(_,j)=>{
    const job=j<cutters?'lumber':'gold';
    return {site:job,job,distance:0,work:0};
  });
  function decide(remaining=200){
    const orders=[];
    commandAI(s,seat,(i,cmd)=>{
      assert.equal(i,seat);
      const result=g.command(cmd,i);
      assert.ok(result.ok,cmd.type+' '+result.message);
      orders.push(cmd);
      return result;
    },difficulty,remaining);
    return orders.at(-1);
  }
  return {s,l,decide};
}

function advanceWarning(side,opts={}){
  const result=camp({seed:1,...opts});
  const {s}=result;
  s.wave=9;
  s.muster.tick=10*WAVE-10;
  delete s.muster.heroDraft;
  s.muster.objective={kind:'shrine',wave:10,phase:'warning',side};
  return result;
}

test('Public objective warnings steer new recruits on either bank without reading an unsent army',()=>{
  for(const seat of [1,3])for(const side of ['north','south']){
    const {s,l,decide}=advanceWarning(side,{seat,seed:seat===1?2:1,tier:0});
    const foe=s.muster.leaders[seat===1?3:0];
    Object.defineProperty(foe,'slots',{get(){throw Error('Unseen formation');}});
    const order=decide();
    assert.equal(order.type,'recruit');
    assert.ok(assignedFlank(pointOf(order.slot,l.slots[order.slot]).z,s.muster.objective));
  }
});

test('The last adjustment moves an entire screen for free without uprooting siege or engineers',()=>{
  const {l,decide}=advanceWarning('north',{gold:0,army:[]});
  const guard=l.slots[38]={id:'footman',rank:2};
  const bow=l.slots[34]={id:'archer',rank:1};
  const kit=l.slots[50]={id:'ballista',rank:1,siegeKit:'trebuchet'};
  const crew=l.slots[54]={id:'ballista',rank:1,siegeKit:'crew'};
  decide(10);
  assert.equal(l.gold,0);
  assert.equal(l.slots[8],guard);
  assert.equal(l.slots[4],bow);
  assert.ok(covered(l.slots,4));
  assert.equal(l.slots[50],kit);
  assert.equal(l.slots[54],crew);
});

test('Hard commanders press an open gate through the middle instead of chasing a shrine',()=>{
  for(const tier of [0,1]){
    const {s,l,decide}=advanceWarning('north',{tier,gold:0,army:[]});
    s.control=-1;
    s.structures.find(b=>b.team==='player'&&b.kind==='gate').hp=0;
    const guard=l.slots[88]={id:'footman',rank:1};
    l.slots[84]={id:'archer',rank:1};
    l.slots[77]={id:'ballista',rank:1};
    decide(10);
    assert.equal(l.slots[tier?48:8],guard);
  }
});

test('Ally orders override the flank and commanders skip marches that would arrive too late',()=>{
  for(const mode of ['active','request','late','won','expired','no event']){
    const {s,l,decide}=advanceWarning('south',{seat:1,seed:2,gold:0,army:['archer','footman']});
    l.slots[52]={id:'ballista',rank:1};
    const m=s.muster;
    if(mode==='request')l.request={id:'guard',until:m.tick+20};
    else if(mode==='no event')delete m.objective;
    else if(mode==='late'){m.objective.phase='active';s.wave=11;m.tick=12*WAVE-10;}
    else if(mode==='active'){m.objective.phase='active';s.wave=10;m.tick=11*WAVE-10;}
    else m.objective.phase=mode;
    const old=l.slots.slice();
    decide(10);
    if(mode==='active')assert.equal(l.slots[94],old[34]);
    else assert.deepEqual(l.slots,old);
  }
});

test('The four ally requests produce distinct paid reinforcements and lapse on schedule',()=>{
  const expected={attack:'knight',guard:'priest',siege:'ballista',counter:'spearman'};
  for(const id of Object.keys(AI_ORDERS)){
    const {s,l,decide}=camp({seat:1,tier:0,lumber:0,cutters:6});
    const initial=strategy(s,1);
    // The request can refer to the other captain's last wave.
    s.muster.leaders[3].lastMarch={wave:1,troops:[{id:'raider',rank:1}]};
    l.request={id,until:40};
    assert.equal(strategy(s,1).id,id);
    const next=decide();
    assert.equal(next.id,expected[id]);
    assert.equal(l.gold,1500-CARDS[next.id].cost);
    assert.equal(l.lumber,0);
    s.muster.tick=40;
    assert.deepEqual(strategy(s,1),initial);
  }
  const {l,decide}=camp({keep:1,seat:1,tier:0});
  l.request={id:'siege',until:40};
  assert.equal(decide().type,'keep');
  assert.equal(decide().id,'ballista');
});

test('The Warlord staggers fresh recruits when scouts report splash damage',()=>{
  function file(tier){
    const {s,l,decide}=camp({tier,faction:'grove',army:['oak','dryad','druid']});
    s.muster.leaders[0].lastMarch={wave:1,troops:[{id:'graveengine',rank:1}]};
    const order=decide();
    assert.equal(order.id,'briarshot');
    return Math.abs(pointOf(order.slot,l.slots[order.slot]).z);
  }
  assert.ok(file(2)>file(1));
});

test('The Tyrant can answer a teammate’s dangerous wave without peeking at camp',()=>{
  for(const tier of [2,3]){
    const {s,decide}=camp({tier});
    s.muster.leaders[1].lastMarch={wave:2,troops:[{id:'raider',rank:1}]};
    s.muster.leaders[1].slots[4]={id:'grunt',rank:1};
    assert.equal(decide().id,tier===2?'ballista':'spearman');
  }
});

test('The Conqueror budgets around cargo that will arrive before the march',()=>{
  for(const near of [true,false]){
    const {l,decide}=camp({tier:4,gold:100});
    if(near)for(const p of l.peasants)Object.assign(p,{distance:1,work:30});
    assert.equal(decide(100).type,'tradition');
    assert.equal(l.gold,100);
    assert.equal(decide(50)?.id,near?undefined:'footman');
  }
});

test('The Emperor aims the battery at the less defended side of a castle',()=>{
  for(const weak of [-1,1]){
    const {s,l,decide}=camp({tier:5});
    for(const b of s.structures)if(b.team==='player'&&b.kind==='tower'&&Math.sign(b.z)===weak)b.hp/=2;
    const order=decide();
    assert.equal(order.id,'ballista');
    assert.equal(Math.sign(pointOf(order.slot,l.slots[order.slot]).z),weak);
  }
});

test('Each legacy commander buys its own legendary engine and excludes it from Academy training',()=>{
  for(const faction of FACTION){
    const {l,decide}=camp({faction,evolution:false,keep:3,tier:0,army:TROOPS[faction].map(d=>d.id),lumber:0,cutters:7});
    const legend=LEGEND[faction],order=decide();
    assert.equal(order.id,legend.id);
    assert.equal(l.gold,1500-legend.cost);
    assert.equal(l.lumber,0);
    assert.ok(l.heroTalents);
    for(let j=0;j<5;j++){
      l.gold=2000;l.lumber=500;
      const next=decide();
      assert.notEqual(next?.id,legend.id);
      if(next?.type==='upgrade')assert.notEqual(next.slot,order.slot);
    }
    assert.equal(l.slots.filter(p=>p?.id===legend.id).length,1);
  }
});
