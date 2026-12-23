import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, flashesBetween, minuteOfDay, skyPhase, weatherAt } from '../skirmish/daylight.js';
import { Ambience, ambienceLayers, soundscape } from '../skirmish/ambience.js';
import { SkirmishAudio } from '../skirmish/score.js';
import { RECORDINGS } from '../src/audio.js';
import { replica } from '../skirmish/online.js';

// A small audio device that records what plays.
function device(){
  const param=()=>({value:0,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;},cancelScheduledValues(){},
    linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=extra=>({connect(to){this.to=to;return to;},disconnect(){this.off=true;},...extra});
  const context={currentTime:0,state:'running',sources:[],addEventListener(){},removeEventListener(){},
    createGain:()=>node({gain:param()}),
    createStereoPanner:()=>node({pan:param()}),
    createBiquadFilter:()=>node({frequency:param(),Q:param()}),
    createOscillator(){const o=node({frequency:param(),start(){},stop(){}});context.sources.push(o);return o;},
    createBufferSource(){const s=node({playbackRate:param(),start(){this.on=true;},stop(){this.on=false;}});context.sources.push(s);return s;},
    createBuffer(channels,length,rate){
      const data=Array.from({length:channels},()=>new Float32Array(length));
      return {duration:length/rate,length,sampleRate:rate,numberOfChannels:channels,getChannelData:i=>data[i]};
    }};
  return context;
}
const buffers=new Map([...Object.values(RECORDINGS).flat(),'bed-rain','bed-crickets','thunder0','thunder1']
  .map(key=>[key,{key,duration:2}]));
function listen(from,to,{speed=1,step=.1}={}){
  const context=device(),ambience=new Ambience(context,context.createGain(),buffers),heard=[];
  let most=0;
  for(let t=from;t<=to;t+=step){
    context.currentTime+=step/speed;
    const before=context.sources.length;
    ambience.update(t);
    most=Math.max(most,ambience.beds.size+ambience.calls.size);
    for(const s of context.sources.slice(before))if(!s.loop)heard.push({t,key:s.buffer.key});
    // One-shots last two seconds here.
    for(const call of [...ambience.calls]){
      call.end??=context.currentTime+2;
      if(call.end<context.currentTime)call.source.onended();
    }
  }
  return {ambience,context,heard,most};
}
const count=(heard,name)=>heard.filter(h=>h.key.includes(name)).length;

test('Three days bring an afternoon shower, a night storm and morning rain, with clear nights between',()=>{
  const wet=day=>{
    const phases=new Set();
    for(let t=0;t<DAY;t++)if(weatherAt(day*DAY+t).rain>.5)phases.add(skyPhase(minuteOfDay(t)));
    return [...phases];
  };
  assert.deepEqual(wet(0),['Day']);
  assert.deepEqual(wet(1),['Night']);
  assert.deepEqual(wet(2),['Dawn','Day']);
  assert.deepEqual(wet(3),wet(0));
  // Nothing jumps, including where one day hands over to the next.
  for(let t=0;t<3*DAY;t+=.5){
    const a={...weatherAt(t)},b=weatherAt(t+.5);
    for(const key of ['rain','cloud','night','dusk','dawn','mist'])assert.ok(Math.abs(a[key]-b[key])<.08,key+' at '+t);
  }
});

test('Birds, crickets and owls keep the hours on the clock and shelter from rain',()=>{
  const at=(day,hour)=>({...soundscape(day*DAY+(hour+24-11)%24*DAY/24)});
  const noon=at(0,12),midnight=at(0,0),storm=at(1,0),shower=at(0,15.6);
  assert.ok(noon.birds>.5&&noon.crickets===0&&noon.owls===0);
  assert.ok(midnight.crickets>.9&&midnight.owls>.9&&midnight.birds===0);
  assert.ok(storm.rain>.99&&storm.crickets===0&&storm.owls===0);
  assert.ok(shower.rain>.9&&shower.birds===0);
  assert.ok(at(0,7).birds>noon.birds);
});

test('The rooster crows once each morning, with an answer, and thunder follows each flash',()=>{
  const {heard}=listen(0,3*DAY-1);
  assert.equal(count(heard,'rooster'),6);
  assert.deepEqual(heard.filter(h=>h.key.includes('rooster')).map(h=>skyPhase(minuteOfDay(h.t))),Array(6).fill('Dawn'));
  assert.equal(count(heard,'thunder'),2);
  for(const h of heard.filter(h=>h.key.includes('owl')))assert.notEqual(skyPhase(minuteOfDay(h.t)),'Day');
  assert.ok(count(heard,'owl')>=6);
  assert.ok(count(heard,'bird')>60);
  assert.equal(count(listen(0,3*DAY-1,{speed:3}).heard,'rooster'),6,'Fast battles keep their mornings');
  assert.equal(flashesBetween(DAY,2*DAY-1).length,2);
  assert.equal(flashesBetween(0,DAY-1).length,0);
});

test('Rejoining a battle is silent about missed events, and the background stays within eight voices',()=>{
  const context=device(),ambience=new Ambience(context,context.createGain(),buffers);
  ambience.update(100);
  context.currentTime=1;
  ambience.update(290);
  assert.ok(!context.sources.some(s=>/rooster|thunder/.test(s.buffer.key)));
  assert.ok(listen(0,3*DAY-1).most<=8);
  ambience.stop();
  assert.equal(ambience.beds.size,0);
  assert.ok(context.sources.every(s=>!s.on));
});

test('Pausing holds animal calls and leaves the weather running',()=>{
  const context=device(),ambience=new Ambience(context,context.createGain(),buffers);
  for(let i=0;i<200;i++){context.currentTime+=.3;ambience.update(DAY+200,{paused:true});}
  assert.ok(ambience.beds.has('rain'));
  assert.equal(ambience.calls.size,0);
});

test('Baked loops are audible, finite and join without a click',()=>{
  for(const [name,buffer] of ambienceLayers(device())){
    for(let side=0;side<buffer.numberOfChannels;side++){
      const x=buffer.getChannelData(side);
      let peak=0,step=0;
      for(let i=0;i<x.length;i++){
        assert.ok(Number.isFinite(x[i]));
        peak=Math.max(peak,Math.abs(x[i]));
        if(i)step=Math.max(step,Math.abs(x[i]-x[i-1]));
      }
      assert.ok(peak>.5&&peak<=.91,name);
      if(name.startsWith('bed'))assert.ok(Math.abs(x[0]-x[x.length-1])<=step+1e-6,name);
    }
  }
});

test('No steady hiss: clear days are silent between calls, and loops leave gaps',()=>{
  const context=device(),ambience=new Ambience(context,context.createGain(),buffers);
  for(let i=0;i<40;i++){context.currentTime+=.3;ambience.update(DAY+20+i*.3);}
  assert.equal(ambience.beds.size,0);
  for(const [name,buffer] of ambienceLayers(device())){
    if(!name.startsWith('bed'))continue;
    const x=buffer.getChannelData(0),size=480,levels=[];
    for(let i=0;i+size<=x.length;i+=size)levels.push(Math.hypot(...x.subarray(i,i+size))/Math.sqrt(size));
    const loud=Math.max(...levels);
    assert.ok(levels.filter(l=>l<loud*.03).length>levels.length*.2,name);
  }
});

function mixer(){
  const audio=new SkirmishAudio();
  audio.context=device();
  audio.enabled=audio.unlocked=true;
  for(const bus of ['effectsGain','interfaceGain','ambienceGain','musicGain','masterGain'])audio[bus]=audio.context.createGain();
  audio._battleSound=()=>{const s=audio.context.createBufferSource();audio._envelope(s,.5,.1,0,true);};
  return audio;
}
test('At most six abilities sound together, and a hero takes the place of an ordinary one',()=>{
  const audio=mixer(),abilities=()=>[...audio.combatEvents].filter(e=>e.ability);
  for(const id of ['footman','archer','priest','mage','knight','spearman','grunt','shaman'])audio.signature(id);
  assert.equal(abilities().length,6);
  audio.signature('paladin');
  assert.equal(abilities().length,6);
  assert.equal(abilities().filter(e=>e.priority===1.5).length,1);
  audio.play('hit',{unitId:'footman'});
  assert.equal(audio.combatEvents.size,7,'Ordinary blows are still heard');
});

test('Buttons answer in the most crowded battle and ring on when the game pauses',()=>{
  const audio=mixer();
  for(let i=0;i<200;i++)audio._envelope(audio.context.createBufferSource(),.5,.1,0,true);
  const crowded=audio.voices.size;
  assert.ok(crowded<96);
  for(const kind of ['tap','confirm','tab','open','close','on','off','deny','select']){
    const before=audio.voices.size;
    if(before>92)for(const v of [...audio.voices].filter(v=>v.event))audio._releaseVoice(v);
    const n=audio.voices.size;
    audio.play(kind);
    assert.ok(audio.voices.size>n,kind);
  }
  audio.setActivity({paused:true});
  assert.ok(audio.voices.size>0&&[...audio.voices].every(v=>v.event?.interface));
});

test('Turning nature off or muting stops the loops; its volume is separate from music and effects',()=>{
  const audio=mixer();
  audio.effectBuffers=new Map(buffers);
  audio.weather(DAY+200);
  assert.ok(audio.ambience.beds.size>0);
  audio.configure({ambienceVolume:0});
  assert.equal(audio.ambience.beds.size,0);
  audio.context.currentTime=5;
  audio.weather(DAY+201);
  assert.equal(audio.ambience.beds.size,0);
  audio.configure({ambienceVolume:.5});
  audio.weather(DAY+202);
  assert.ok(audio.ambience.beds.size>0);
  audio.configure({sound:false});
  assert.equal(audio.ambience.beds.size,0);
});

test('Both players of an online match read the same hour and hear the same weather, also after rejoining',()=>{
  const start={teamSize:1,faction:'alliance',opponentFaction:'horde',allies:[],rivals:[],seed:7,after:0,orders:[],tick:0};
  const west=replica({...start,seat:0}),east=replica({...start,seat:3});
  for(const tick of [150,690])for(const side of [west,east])side.sync({after:0,orders:[],tick});
  const late=replica({...start,seat:3,tick:690});
  assert.equal(west.state.time,69);
  for(const {state} of [east,late]){
    assert.equal(minuteOfDay(state.time),minuteOfDay(west.state.time));
    assert.deepEqual({...soundscape(state.time)},{...soundscape(west.state.time)});
  }
  assert.ok(soundscape(west.state.time).rain>.9);
});
