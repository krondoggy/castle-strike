import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume} from '../skirmish/lineup.js';
import {recording,playback,validRecording} from '../skirmish/replay.js';
import {createReferee} from '../skirmish/friendly-match.js';
import {replica} from '../skirmish/online.js';

const settings={frontier:true,direct:true,teamSize:1,humans:[0,3],faction:'alliance',opponentFaction:'horde',seed:31};

for(const current of [true,false]){
  const options=current?settings:{...settings,goldV2:false};
  const rules=current?'paired':'legacy';
  test(rules+' gold preserves affordable orders through a save and replay seek',()=>{
    const g=teams(options);
    const order=(id,slot)=>({type:'recruit',id,slot});
    for(const slot of [49,59])assert.ok(g.command(order('footman',slot)).ok);
    g.update(13);
    // 60 gold left after recruiting. Only the legacy clock pays coin 65 at 13.0s.
    assert.equal(g.state.gold,current?124:125);
    const saved=resume(g.serialize());
    assert.equal(saved.state.muster.goldV2,current||undefined);
    assert.ok(saved.state.muster.leaders.every(l=>l.goldV2===(current||undefined)));
    if(current){
      assert.equal(saved.command(order('spearman',39)).ok,false);
      saved.update(.2);
    }
    assert.ok(saved.command(order('spearman',39)).ok);
    saved.update(.4);
    const r=recording(saved),film=playback(r);
    assert.equal(r.setup.goldV2,current||undefined);
    for(const at of [r.ticks,2,130,r.ticks]){
      const s=film.advance(at);
      assert.equal(s.gold,at===2?(current?60:61):at===130?(current?124:0):saved.state.gold);
    }
  });

  test(rules+' friend matches pay both clients on the referee clock',()=>{
    let time=0;
    const host=createReferee({...options,id:'gold',hostName:'West',guestName:'East',now:()=>time});
    time=200;
    for(const seat of [0,3]){
      const packet=host(seat,'sync');
      assert.equal(packet.fieldV2,true);
      assert.equal(packet.goldV2,current);
      if(!current)delete packet.goldV2; // A host running the previous field version.
      const client=replica(packet);
      assert.equal(client.state.gold,current?280:281);
      assert.equal(client.state.muster.goldV2,current||undefined);
    }
    time=400;
    for(const seat of [0,3])assert.equal(replica(host(seat,'sync')).state.gold,282);
  });
}

test('reject invalid gold versions in saved battles and recordings',()=>{
  const g=teams(settings);
  g.update(1);
  const saved=JSON.parse(g.serialize());
  delete saved.muster.leaders[3].goldV2;
  assert.throws(()=>resume(JSON.stringify(saved)));
  const r=recording(g);
  r.setup.goldV2='yes';
  assert.equal(validRecording(r),false);
  r.setup.goldV2=true;
  delete r.setup.fieldV2;
  assert.equal(validRecording(r),false);
});
