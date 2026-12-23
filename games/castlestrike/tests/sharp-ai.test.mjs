import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,autobattle,resume} from '../skirmish/lineup.js';
import {recording,validRecording,playback} from '../skirmish/replay.js';
import {commandAI} from '../skirmish/commanders.js';
import {GROWTH,EDGE_THINK} from '../skirmish/ai-tiers.js';

const run=(g,seconds)=>{for(let t=0;t<seconds;t+=5)g.update(5);return g;};
const crew=(g,i=3)=>g.state.muster.leaders[i].peasants.length;

test('Each tier grows faster than the one below',()=>{
  assert.equal(GROWTH.length,EDGE_THINK.length);
  const crews=GROWTH.map((_,edge)=>{
    const g=run(autobattle({faction:'alliance',opponentFaction:'horde',difficulty:'hard',edge,seed:12}),385);
    return crew(g);
  });
  for(let i=1;i<crews.length;i++)assert.ok(crews[i]>crews[i-1],crews.join(' '));
  const before=run(autobattle({faction:'alliance',opponentFaction:'horde',difficulty:'hard',edge:4,seed:12,sharp:false}),385);
  assert.ok(crews.at(-1)>crew(before)*1.5);
});

test('No tier gets free gold',()=>{
  for(const edge of GROWTH.keys())for(const sharp of [true,false]){
    const g=teams({frontier:true,teamSize:1,difficulty:'hard',edge,seed:4,sharp}),l=g.state.muster.leaders[3];
    // Every coin the AI earns before a bridge or mine bonus came from a worker.
    let mined=0;
    for(let t=0;t<600;t++){
      const last=l.delivery?.tick;
      g.update(.1);
      if(l.delivery&&l.delivery.tick!==last)mined+=l.delivery.gold;
    }
    const extra=g.state.muster.ledger.rows[3].earned-mined;
    assert.equal(extra>0,!sharp&&edge>0,edge+' '+extra);
  }
});

test('The Squire plays exactly as before',()=>{
  const [now,before]=[true,false].map(sharp=>run(teams({frontier:true,teamSize:1,opponentFaction:'horde',seed:5,sharp}),240).state.muster.leaders[3]);
  assert.deepEqual(now,before);
});

test('Growth pauses for troops when the scouted army is ahead, without reading the camp',()=>{
  function decide(troops){
    const g=teams({frontier:true,teamSize:1,humans:[0,3],difficulty:'hard',edge:2,opponentFaction:'alliance',seed:3});
    const s=g.state,[foe,,,l]=s.muster.leaders;
    s.wave=4;
    Object.assign(l,{gold:500,lumber:210,peasants:Array.from({length:6},()=>({job:'gold',site:'gold',distance:0,work:0}))});
    l.slots[49]={id:'footman',rank:1};l.slots[44]={id:'archer',rank:1};
    foe.lastMarch={wave:3,troops:Array.from({length:troops},()=>({id:'grunt',rank:1}))};
    Object.defineProperty(foe,'slots',{get(){throw Error('Unseen formation');}});
    let order;
    commandAI(s,3,(_,cmd)=>{order=cmd;return {ok:true};},'hard',200);
    return order.type;
  }
  assert.equal(decide(2),'hire');
  assert.equal(decide(9),'recruit');
});

test('Allies in a Hard team battle grow with the opponents',()=>{
  const size=sharp=>crew(run(teams({frontier:true,teamSize:2,difficulty:'hard',seed:8,sharp}),385),1);
  assert.ok(size(true)>size(false));
});

test('Replays and saves keep the AI they started with',()=>{
  for(const sharp of [true,false]){
    const g=teams({frontier:true,teamSize:1,difficulty:'hard',seed:31,sharp});
    g.command({type:'hire',job:'gold'});
    run(g,250);
    const tape=JSON.parse(JSON.stringify(recording(g)));
    assert.equal(tape.setup.sharp,sharp||undefined);
    assert.ok(validRecording(tape));
    assert.equal(validRecording({...tape,setup:{...tape.setup,sharp:'yes'}}),false);
    playback(tape).advance(tape.ticks);
    const saved=resume(g.serialize());
    assert.equal(saved.state.muster.sharp,sharp||undefined);
    for(const match of [g,saved])run(match,40);
    assert.equal(saved.serialize(),g.serialize());
  }
});
