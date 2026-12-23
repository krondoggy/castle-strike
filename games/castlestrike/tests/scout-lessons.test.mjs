import test from 'node:test';
import assert from 'node:assert/strict';
import {sightings,responseTo,offerBlocker} from '../skirmish/scout.js';
import {PEASANT_COST,populationMessage} from '../skirmish/frontier.js';
import {CARDS} from '../skirmish/armies.js';

test('Academy scouting uses only the last march, including legacy untrained records',()=>{
  const enemy={faction:'horde',skills:{grunt:2,shaman:3}};
  const state={muster:{leaders:[null,null,null,enemy]}};
  assert.equal(sightings(state,3),null);
  enemy.lastMarch={wave:4,troops:[
    {id:'grunt',rank:1},{id:'grunt',rank:2},{id:'shaman',rank:1,tier:1},
  ]};
  const report=sightings(state,3);
  assert.deepEqual(report.groups,[
    {id:'grunt',count:2,ranks:[1,1,0]},
    {id:'shaman',count:1,ranks:[1,0,0],tier:1},
  ]);
  enemy.skills.grunt=3;
  assert.deepEqual(sightings(state,3),report);
  enemy.lastMarch={wave:7,troops:[{id:'grunt',rank:1,tier:3}]};
  assert.equal(sightings(state,3).groups[0].tier,3);
});

test('A trained threat gets priority after immediate anti-air needs are met',()=>{
  const groups=[{id:'grunt',count:2},{id:'shaman',count:1,tier:3},{id:'wyvern',count:1}];
  const report={total:4,groups};
  const leader={faction:'alliance',keep:3,slots:[null,null]};
  assert.deepEqual(responseTo(report,leader),{id:'archer',against:'wyvern'});
  leader.slots[0]={id:'archer'};
  assert.deepEqual(responseTo(report,leader),{id:'knight',against:'shaman'});
  assert.equal(groups[0].id,'grunt','Advice must not reorder the displayed scouting report');
  const oath={faction:'oath',keep:3,slots:[{id:'iselle'},null]};
  const answer=responseTo({total:1,groups:[{id:'raider',tier:3}]},oath);
  assert.ok(!CARDS[answer.id].hero,'The scout cannot recommend a second hero');
});

test('Scout offers account for housing, the peasant reserve, legacy lumber costs and formation space',()=>{
  const leader={slots:[null,{id:'footman'}],peasants:Array(9).fill({}),houses:1,gold:900,lumber:900};
  const blocker=()=>offerBlocker(leader,'archer',true);
  assert.equal(blocker(),populationMessage(leader));
  leader.houses++;
  assert.equal(blocker(),'');
  leader.peasants=[];
  leader.gold=CARDS.archer.cost+PEASANT_COST-5;
  leader.lumber=0;
  assert.equal(blocker(),'Need 5 gold.');
  leader.gold+=5;
  assert.equal(blocker(),'');
  assert.equal(offerBlocker(leader,'archer',true,{frontier:true}),'Need 45 lumber.');
  leader.slots[0]={id:'archer'};
  assert.match(blocker(),/Formation full/);
});
