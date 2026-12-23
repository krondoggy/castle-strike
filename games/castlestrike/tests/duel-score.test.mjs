import test from 'node:test';
import assert from 'node:assert/strict';
import { DuelScore } from '../skirmish/duel-score.js';
import { SkirmishAudio } from '../skirmish/score.js';

function recording(){
  const ctx={currentTime:0,state:'running'},notes=[],effects=[];
  const audio=new SkirmishAudio({musicVolume:.7});
  audio.context=ctx;
  audio.unlocked=audio.enabled=true;
  const ensemble={ctx,note:(...note)=>notes.push(note),stops:0,stop(){this.stops++;},update(){this.marches++;},marches:0};
  audio.score=ensemble;
  audio.layer=name=>effects.push(name);
  audio.tone=()=>effects.push('tone');
  audio._sample=()=>effects.push('impact');
  const frame=(tick,winner=null)=>{
    ctx.currentTime=tick/10;
    audio.duel({tick,start:30,winner});
  };
  return {audio,ensemble,notes,effects,frame};
}

test('The duel counts off just once per second across repeated snapshots and restores the lane on close',()=>{
  const {audio,ensemble,notes,effects,frame}=recording();
  audio.setActivity({paused:true});
  audio.play('duel-warning');
  assert.ok(effects.includes('horn'));
  effects.length=0;
  for(const t of [0,1,10,19,20,29,30,35]){
    frame(t);
    const n=notes.length;
    frame(t);
    assert.equal(notes.length,n);
  }
  assert.equal(effects.filter(e=>e==='thud').length,4);
  assert.equal(effects.filter(e=>e==='impact').length,1);
  assert.equal(audio._musicLevel(),audio.settings.musicVolume);
  audio.setActivity({paused:false});
  audio.conduct([]);
  assert.equal(ensemble.marches,0);
  audio.duel(null);
  assert.equal(audio.duelScore,null);
  audio.conduct([]);
  assert.equal(ensemble.marches,1);
});

test('Music mute preserves count cues, hiding stops the score, and a late return skips the opening',()=>{
  const {audio,ensemble,notes,effects,frame}=recording();
  audio.configure({musicVolume:0});
  frame(0);
  assert.equal(notes.length,0);
  assert.ok(effects.includes('thud'));
  audio.configure({musicVolume:.7});
  frame(10);
  assert.ok(notes.length>0);
  audio.setActivity({hidden:true});
  const n=notes.length,stops=ensemble.stops;
  assert.equal(audio.duelScore,null);
  frame(20);
  assert.equal(notes.length,n);
  audio.setActivity({hidden:false});
  frame(245);
  assert.ok(notes.length>n);
  assert.ok(audio.duelScore.step>100);
  assert.ok(!effects.includes('impact'));
  audio.configure({sound:false});
  assert.ok(ensemble.stops>stops);
  assert.equal(audio.duelScore,null);
  const muted=notes.length;
  frame(260);
  assert.equal(notes.length,muted);
});

test('A complete bout has a continuous, bounded score and three different verdicts',()=>{
  const {notes,ensemble}=recording();
  const score=new DuelScore(ensemble);
  for(let tick=30;tick<425;tick++){
    ensemble.ctx.currentTime=tick/10;
    const from=notes.length;
    score.update({tick,start:30},'fight',false);
    assert.ok(notes.length-from<20);
  }
  assert.ok(score.step>=191);
  for(const [,key,time,length,level] of notes){
    assert.ok(Number.isFinite(key)&&Number.isFinite(time)&&length>0&&level>0);
  }
  const endings=new Set();
  for(const winner of ['player','enemy','draw']){
    const before=notes.length;
    score.update({winner},winner,true);
    const end=notes.length;
    assert.ok(end>before);
    endings.add(notes.slice(before).map(n=>n[1]).join(','));
    score.update({winner},winner,false);
    assert.equal(notes.length,end);
  }
  assert.equal(endings.size,3);
});
