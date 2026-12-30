import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, WAVE } from '../skirmish/lineup.js';
import { captureFormation, parseFormation, practiceBattle, queueFormation } from '../skirmish/formation-library.js';
import { createReferee } from '../skirmish/friendly-match.js';
import { replica } from '../skirmish/online.js';
import { recording, playback } from '../skirmish/replay.js';
// These checks count exact waves on the original clock, which older saves and
// replays still use. quick-start.test.mjs covers the 30-second first wave.

const game=opts=>teams({quickStart:false,frontier:true,teamSize:1,faction:'alliance',seed:33,...opts});
const buy=(slot,id='footman')=>({type:'recruit',slot,id});
const plan=(slot,id,group)=>({type:'tactic',slot,id,...(group===undefined?{}:{group})});
function issue(g,cmd){
  const result=g.command(cmd);
  assert.ok(result.ok,result.message);
}
const tactic=(s,slot)=>s.muster.leaders[0].slots[slot]?.tactic;
const own=s=>s.units.filter(u=>u.team==='player');

test('One recruit or all troops of the same type can change tactics for free, including after swapping slots',()=>{
  const g=game(),s=g.state,l=s.muster.leaders[0];
  s.gold=l.gold=700;l.lumber=300;
  for(const cmd of [buy(10),buy(11),buy(12,'archer')])issue(g,cmd);
  const wallet=[l.gold,l.lumber];
  issue(g,plan(11,'hold'));
  assert.equal(tactic(s,10),undefined);
  issue(g,plan(10,'escort',1));
  assert.deepEqual([10,11,12].map(i=>tactic(s,i)),['escort','escort',undefined]);
  issue(g,plan(12,'aggressive'));
  issue(g,{type:'move',slot:10,to:12});
  assert.deepEqual([10,11,12].map(i=>tactic(s,i)),['aggressive','escort','escort']);
  issue(g,plan(12,'standard',1));
  assert.deepEqual([10,11,12].map(i=>tactic(s,i)),['aggressive',undefined,undefined]);
  assert.deepEqual([l.gold,l.lumber],wallet);
  const save=g.serialize();
  for(const cmd of [plan(10,'aggressive'),plan(12,'standard'),plan(11,'constructor'),plan(12,'__proto__'),
    plan(10,['hold']),plan('10','hold'),plan(1,'hold'),plan(11,'hold',true),plan(11,'hold',0)]){
    assert.equal(g.command(cmd).ok,false,JSON.stringify(cmd));
    assert.equal(g.serialize(),save);
  }
  assert.equal(resume(save).serialize(),save);
});

test('Changing an order on the horn leaves deployed units and scouting history intact through save and replay',()=>{
  const g=game(),s=g.state;
  issue(g,buy(19));
  g.update((WAVE-1)/10);
  issue(g,plan(19,'flank'));
  g.update(.1);
  issue(g,plan(19,'siege'));
  assert.equal(own(s)[0].tactic,'flank');
  assert.equal(s.muster.leaders[0].lastMarch.troops[0].tactic,'flank');
  const restored=resume(g.serialize());
  for(const h of [g,restored])h.update(WAVE/10);
  assert.equal(g.serialize(),restored.serialize());
  assert.equal(own(s).at(-1).tactic,'siege');
  const film=playback(recording(g));
  assert.equal(own(film.advance(WAVE*2)).at(-1).tactic,'siege');
  assert.equal(own(film.advance(WAVE))[0].tactic,'flank');
  assert.equal(tactic(film.advance(WAVE-1),19),'flank');
  for(const object of [s=>own(s).at(-1),s=>s.muster.leaders[0].slots[19],s=>s.muster.leaders[0].lastMarch.troops[0]]){
    const data=JSON.parse(g.serialize());
    object(data).tactic='invented';
    assert.throws(()=>resume(JSON.stringify(data)));
  }
});

test('Saved orders survive export, import, practice and automatic recruitment, including restoring standard tactics',()=>{
  const g=game();
  issue(g,buy(11));issue(g,plan(11,'escort'));
  const original=captureFormation(g.state.muster.leaders[0],'Crimson Guard');
  const copy=parseFormation(JSON.stringify(original));
  assert.equal(copy.troops[0].tactic,'escort');
  const practice=practiceBattle(teams,'storm',copy);
  practice.update(WAVE/10);
  assert.equal(practice.state.units.find(u=>u.team==='enemy').tactic,'escort');
  assert.equal(resume(practice.serialize()).serialize(),practice.serialize());
  const h=game(),s=h.state;
  queueFormation(s,copy);
  h.update(.5);
  assert.ok(!s.muster.blueprint);
  assert.equal(tactic(s,11),'escort');
  const wallet=s.gold;
  issue(h,plan(11,'flank'));
  queueFormation(s,copy);
  h.update(.5);
  assert.equal(tactic(s,11),'escort');
  delete copy.troops[0].tactic;
  queueFormation(s,copy);
  h.update(.5);
  assert.equal(tactic(s,11),undefined);
  assert.equal(s.gold,wallet);
  for(const bad of ['standard','move',0,null,{}]){
    copy.troops[0].tactic=bad;
    assert.throws(()=>parseFormation(JSON.stringify(copy)));
  }
});

test('Legacy games never acquire new orders on resume, formation import or replay',()=>{
  const g=game({battlePlans:false});
  issue(g,buy(12));
  assert.equal(g.command(plan(12,'hold')).ok,false);
  const layout=captureFormation(g.state.muster.leaders[0],'Classic');
  layout.troops[0].tactic='hold';
  assert.throws(()=>queueFormation(g.state,layout));
  g.update(WAVE/10);
  const tape=recording(g);
  assert.equal(tape.setup.battlePlans,undefined);
  assert.equal(playback(tape).advance(WAVE).muster.battlePlans,undefined);
  assert.equal(resume(g.serialize()).state.muster.battlePlans,undefined);
  const data=JSON.parse(g.serialize());
  data.muster.leaders[0].slots[12].tactic='hold';
  assert.throws(()=>resume(JSON.stringify(data)));
});

test('Both online seats preview their own orders and recover the same deployed tactics after reconnect and replay seeks',()=>{
  let now=0;
  const ref=createReferee({direct:false, teamSize:1,faction:'alliance',opponentFaction:'alliance',seed:44,
    hostName:'Host',guestName:'Guest',id:'tactical-orders',now:()=>now});
  const poll=(seat,after=0)=>JSON.parse(JSON.stringify(ref(seat,'sync',{after})));
  const seats=[0,3],orders=['escort','aggressive'];
  const clients=seats.map(seat=>replica(poll(seat)));
  for(const [i,seat] of seats.entries()){
    const client=clients[i];
    for(const cmd of [buy(15),buy(16),plan(15,orders[i],1)]){
      const result=client.preview(cmd);
      assert.ok(result.ok,result.message);
      ref(seat,'order',{cmd});
    }
    assert.equal(tactic(client.state,16),orders[i]);
    assert.throws(()=>ref(seat,'order',{cmd:{...plan(15,'flank'),commander:3-seat}}));
    assert.throws(()=>ref(seat,'order',{cmd:plan(15,'flank',2)}));
  }
  now=WAVE*100+500;
  for(const [i,seat] of seats.entries()){
    const client=clients[i];
    client.sync(poll(seat,client.offset));
    const fresh=replica(poll(seat));
    const tape=recording({online:true,seat,state:fresh.state});
    const film=playback(tape);
    for(const s of [client.state,fresh.state,film.advance(tape.ticks),film.advance(WAVE)]){
      assert.equal(tactic(s,15),orders[i]);
      assert.deepEqual(own(s).map(u=>u.tactic),[orders[i],orders[i]]);
      assert.deepEqual(s.units.filter(u=>u.team==='enemy').map(u=>u.tactic),[orders[1-i],orders[1-i]]);
    }
  }
});
