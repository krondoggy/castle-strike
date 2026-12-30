import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, autobattle } from '../skirmish/lineup.js';
import { playback, recording, validRecording } from '../skirmish/replay.js';
import { createReferee } from '../skirmish/friendly-match.js';
import { replica } from '../skirmish/online.js';

const settings={frontier:true,direct:true,teamSize:1,humans:[0,3],faction:'alliance',opponentFaction:'horde',seed:31};

test('only new direct games opt into the revised field',()=>{
  assert.equal(teams(settings).state.muster.fieldV2,true);
  assert.equal(autobattle(settings).state.muster.fieldV2,true);
  assert.equal(teams({...settings,direct:false}).state.muster.fieldV2,undefined);
  assert.equal(teams({...settings,frontier:false}).state.muster.fieldV2,undefined);
});

for(const fieldV2 of [false,true])test('resuming and seeking keep the '+(fieldV2?'revised':'original')+' direct field',()=>{
  const game=teams({...settings,fieldV2});
  const flag=fieldV2||undefined;
  assert.equal(game.command({type:'recruit',id:'footman',slot:49}).ok,true);
  assert.equal(game.command({type:'recruit',id:'grunt',slot:59},3).ok,true);
  game.update(40);
  const saved=game.serialize(),restored=resume(saved);
  assert.equal(restored.state.muster.fieldV2,flag);
  assert.ok(restored.state.muster.leaders.every(l=>l.fieldV2===flag));
  assert.equal(restored.serialize(),saved);
  const rec=recording(restored);
  assert.equal(rec.setup.fieldV2,flag);
  const play=playback(rec);
  for(const tick of [rec.ticks,310,rec.ticks]){
    const state=play.advance(tick);
    assert.equal(state.muster.fieldV2,flag);
    if(tick===rec.ticks)assert.deepEqual(state.units,restored.state.units);
  }
});

test('reject corrupt field flags and inconsistent commander versions',()=>{
  const g=teams(settings);
  g.update(1);
  const data=JSON.parse(g.serialize());
  delete data.muster.leaders[0].fieldV2;
  assert.throws(()=>resume(JSON.stringify(data)));
  const rec=recording(g);
  rec.setup.fieldV2='true';
  assert.equal(validRecording(rec),false);
  const old=teams({...settings,direct:false});
  old.update(1);
  const legacy=recording(old);
  assert.equal(validRecording(legacy),true);
  legacy.setup.fieldV2=true;
  assert.equal(validRecording(legacy),false);
});

test('friend clients follow the shared version, including hosts without the field flag',()=>{
  const options={...settings,id:'version',hostName:'Host',guestName:'Guest',now:()=>0};
  const host=createReferee(options),compat=createReferee({...options,fieldV2:false});
  for(const seat of [0,3]){
    const packet=host(seat,'sync');
    assert.equal(packet.fieldV2,true);
    assert.equal(replica(packet).state.muster.fieldV2,true);
    assert.equal(replica(compat(seat,'sync')).state.muster.fieldV2,undefined);
    delete packet.fieldV2;
    assert.equal(replica(packet).state.muster.fieldV2,undefined);
  }
});
