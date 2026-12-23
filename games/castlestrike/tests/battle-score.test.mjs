import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleScore, battlePressure } from '../skirmish/battle-score.js';
import { SkirmishAudio } from '../skirmish/score.js';

test('Percussion follows combat, decays in real time and ignores walking and menu sounds',()=>{
  assert.equal(battlePressure(0,0,[{kind:'select'},{kind:'steps'}]),0);
  const hits=Array.from({length:40},()=>({kind:'hit'}));
  assert.equal(battlePressure(0,0,hits),1);
  assert.equal(battlePressure(0,0,[{kind:'collapse'}]),1);
  const fading=battlePressure(1,2,[]);
  assert.ok(fading>0&&fading<1);
  assert.ok(Math.abs(battlePressure(fading,2,[])-battlePressure(1,4,[]))<1e-8);
  assert.ok(battlePressure(1,20,[])<.01);
});

test('The score adds drums and brass without restarting the tune or catching up missed bars',()=>{
  const clock={currentTime:0},notes=[];
  const score=Object.assign(Object.create(BattleScore.prototype),{
    ctx:clock,step:0,pressure:0,next:0,last:0,note:(instrument,key,at,length,level)=>{
      assert.ok(Number.isFinite(key)&&Number.isFinite(at)&&length>0);
      if(level>=.001)notes.push(instrument);
    },
  });
  score.update([]);
  assert.ok(notes.includes('bow')&&notes.includes('harp'));
  assert.ok(!notes.includes('drum'));
  const first=score.step;
  clock.currentTime=.46;
  score.update([{kind:'collapse'}]);
  assert.ok(notes.includes('drum')&&notes.includes('horn'));
  assert.ok(score.step>first);
  const playing=score.step;
  clock.currentTime=75;
  score.update([]);
  assert.ok(score.step-playing<=2);
  for(let i=0;i<400;i++)score.beat(i,76+i*.24);
  assert.ok(notes.includes('pipe'));
});

test('The score stops on mute, pause, end and tab hiding without changing the effects setting',()=>{
  const a=new SkirmishAudio();
  a.enabled=true;
  let stops=0,beats=0;
  a.score={stop:()=>stops++,update:()=>beats++};
  a.setActivity({paused:true});
  a.setActivity({paused:true});
  a.setActivity({paused:false,hidden:true});
  a.setActivity({hidden:false,ended:true});
  a.configure({musicVolume:0});
  a.conduct([]);
  assert.equal(stops,4);
  assert.equal(beats,0);
  assert.ok(a.settings.sound&&a.settings.effectsVolume>0);
});
