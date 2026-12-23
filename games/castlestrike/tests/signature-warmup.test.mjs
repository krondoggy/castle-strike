import test from 'node:test';
import assert from 'node:assert/strict';
import { SkirmishAudio } from '../skirmish/score.js';
import { signatureBuffer } from '../skirmish/signatures.js';

function setup(t){
  const idle=[],original=globalThis.requestIdleCallback;
  globalThis.requestIdleCallback=callback=>idle.push(callback);
  t.after(()=>{
    if(original)globalThis.requestIdleCallback=original;
    else delete globalThis.requestIdleCallback;
  });
  const audio=new SkirmishAudio();
  audio.enabled=audio.unlocked=true;
  audio.context={state:'running',createBuffer(_,length){
    const samples=new Float32Array(length);
    return {getChannelData:()=>samples};
  }};
  const run=ms=>idle.shift()({timeRemaining:()=>ms});
  return {audio,idle,run};
}

test('the march warms only deployed phrases and their lessons, one per idle turn',t=>{
  const {audio,idle,run}=setup(t);
  const footman={unitId:'footman',specialLevel:1},archer={unitId:'archer',specialLevel:1};
  audio.warmSignatures([footman,footman,archer]);
  audio.warmSignatures([archer]);
  assert.equal(idle.length,1);
  assert.equal(audio.effectBuffers.size,0);
  run(1);
  assert.equal(audio.effectBuffers.size,0);
  for(let size=1;size<=4;size++){
    run(20);
    assert.equal(audio.effectBuffers.size,size);
  }
  assert.deepEqual([...audio.effectBuffers.keys()],['special-footman','lesson-footman-1','special-archer','lesson-archer-1']);
  audio.warmSignatures([footman,archer]);
  assert.equal(idle.length,0);
  assert.equal(audio.voices.size,0);
});

test('playback can win the race and an interrupted march drops pending work',t=>{
  const {audio,idle,run}=setup(t);
  const troops=[{unitId:'archer'},{unitId:'footman'}];
  audio.activity.paused=true;
  audio.warmSignatures(troops);
  assert.equal(idle.length,0);
  audio.activity.paused=false;
  audio.warmSignatures(troops);
  audio._sample=()=>{};
  audio._battleSound('impact',{signature:true,unitId:'archer'});
  const original=audio.effectBuffers.get('special-archer');
  run(20);
  assert.equal(audio.effectBuffers.get('special-archer'),original);
  assert.equal(audio.effectBuffers.size,2);
  assert.equal(idle.length,0);
  audio.warmSignatures([{unitId:'grunt'}]);
  audio.enabled=false;
  run(20);
  assert.equal(idle.length,0);
  assert.equal(audio.effectBuffers.size,2);
});

test('busy devices never force a bake or poll forever when idle time is scarce',t=>{
  const {audio,idle,run}=setup(t);
  const troops=[{unitId:'archer'}];
  audio.warmSignatures(troops);
  for(let i=0;i<30&&idle.length;i++)run(0);
  assert.equal(idle.length,0);
  assert.equal(audio.effectBuffers.size,0);
  delete globalThis.requestIdleCallback;
  audio.warmSignatures(troops);
  assert.equal(audio.effectBuffers.size,0);
});

test('a 240 Hz display bakes in small steps between frames and gets the same sound',t=>{
  const {audio,idle}=setup(t);
  audio.warmSignatures([{unitId:'mage'}]);
  let turns=0;
  while(idle.length){
    // Two steps fit in each idle gap.
    let asked=0;
    idle.shift()({timeRemaining:()=>asked++<3?2:0});
    assert.ok(++turns<2000);
  }
  assert.ok(turns>10,'the work is spread over many frames');
  const warmed=audio.effectBuffers.get('special-mage').getChannelData(0);
  const direct=signatureBuffer(audio.context,'mage').getChannelData(0);
  assert.deepEqual(warmed,direct);
});
