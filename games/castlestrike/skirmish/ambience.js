import { DAY, flashesBetween, weatherAt } from './daylight.js';
import { RECORDINGS } from '../src/audio.js';

// Match seconds after each new day begins (at 11 AM) when the rooster calls.
const CROW=276;
const RATE=24000;
const clamp=v=>Math.min(1,Math.max(0,v));

// How loud each part of the valley is at one moment of the battle clock. The
// same weather paints the sky, so light and sound can never drift apart.
const sky={};
export function soundscape(seconds,out={}){
  const v=weatherAt(seconds,false,sky),dry=clamp(1-1.7*v.rain);
  const dark=clamp(v.night+.55*v.dusk*(1-v.dawn));
  out.rain=v.rain**1.6;
  // Single drops arrive first and are the last to leave.
  out.drops=v.rain**.6*(1-.35*v.rain);
  out.wind=.34+.3*v.cloud+.2*v.rain+.12*v.night;
  out.crickets=dark**1.3*dry*(1-.6*v.dawn);
  out.birds=clamp(1-v.night-.62*v.dusk)*dry*(.55+.45*v.dawn);
  out.owls=v.night>.55?v.night*dry*(1-v.dawn):0;
  out.gust=v.gust;
  out.dawn=v.dawn;
  return out;
}

// Loops are baked once. The tail is folded over the head, so there is no seam.
function loop(context,seconds,paint){
  const length=Math.round(seconds*RATE),fold=Math.round(.35*RATE);
  const buffer=context.createBuffer(2,length,RATE);
  for(let side=0;side<2;side++){
    let seed=911+side*5077;
    const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
    const raw=paint(length+fold,random,side),out=buffer.getChannelData(side);
    let peak=.001;
    for(let i=0;i<length;i++){
      const k=i/fold;
      out[i]=k<1?raw[i]*Math.sqrt(k)+raw[length+i]*Math.sqrt(1-k):raw[i];
      peak=Math.max(peak,Math.abs(out[i]));
    }
    for(let i=0;i<length;i++)out[i]*=.9/peak;
  }
  return buffer;
}
function rainWash(n,random){
  const out=new Float32Array(n);
  let low=0,mid=0;
  for(let i=0;i<n;i++){
    const x=random()*2-1;
    low+=.52*(x-low);mid+=.06*(low-mid);
    out[i]=(low-mid)*(.9+.1*Math.sin(i/RATE*2.1));
  }
  return out;
}
function rainDrops(n,random){
  const out=new Float32Array(n);
  for(let d=0;d<n/RATE*34;d++){
    const start=Math.floor(random()*n),hz=900+random()**2*3600,level=.12+.88*random()**3;
    const size=Math.min(n-start,Math.floor((.008+random()*.022)*RATE));
    for(let i=0;i<size;i++){
      const p=i/size;
      out[start+i]+=level*(1-p)**4*Math.min(1,i/8)*(.6*Math.sin(i*hz*(1+.35*p)*2*Math.PI/RATE)+.4*(random()*2-1));
    }
  }
  return out;
}
function windBed(n,random){
  const out=new Float32Array(n);
  let a=0,b=0,c=0;
  for(let i=0;i<n;i++){
    a+=.045*(random()*2-1-a);b+=.045*(a-b);c+=.004*(b-c);
    out[i]=(b-c)*(1+.3*Math.sin(i/n*Math.PI*4)+.16*Math.sin(i/n*Math.PI*10));
  }
  return out;
}
function cricketBed(n,random,side){
  const out=new Float32Array(n);
  // Each insect keeps its own pitch, pace and distance.
  for(const [hz,pace,level,pan] of [[4350,.62,.8,.15],[4080,.83,.55,.9],[4720,.71,.4,.5],[3890,1.07,.3,.3]]){
    const near=level*(side?pan:1-pan);
    for(let at=random()*pace*RATE;at<n;at+=pace*RATE*(.93+random()*.16)){
      if(random()<.1)continue;
      for(let pulse=0;pulse<4;pulse++){
        const start=Math.floor(at+pulse*.034*RATE),size=Math.floor(.024*RATE);
        for(let i=0;i<size&&start+i<n;i++){
          out[start+i]+=near*(.55+.15*pulse)*Math.sin(Math.PI*i/size)**2*Math.sin(2*Math.PI*hz*i/RATE);
        }
      }
    }
  }
  return out;
}
// A far storm: slow, overlapping rolls with no crack at the front.
function thunder(context,seed){
  const n=Math.round(5.6*RATE),buffer=context.createBuffer(1,n,RATE),out=buffer.getChannelData(0);
  const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const rolls=Array.from({length:6},(_,i)=>({at:i*.55+random()*.5,length:1.4+random()*1.6,level:(1-i*.12)*(.5+random()*.5)}));
  let a=0,b=0,c=0,peak=.001;
  for(let i=0;i<n;i++){
    const t=i/RATE;
    let level=0;
    for(const r of rolls){
      const p=(t-r.at)/r.length;
      if(p>0&&p<1)level+=r.level*Math.min(1,p*6)*(1-p)**2;
    }
    a+=.05*(random()*2-1-a);b+=.05*(a-b);c+=.003*(b-c);
    out[i]=(b-c)*level;
    peak=Math.max(peak,Math.abs(out[i]));
  }
  for(let i=0;i<n;i++)out[i]*=.9/peak;
  return buffer;
}
export function* ambienceLayers(context){
  yield ['bed-rain',loop(context,5,rainWash)];
  yield ['bed-drops',loop(context,6,rainDrops)];
  yield ['bed-wind',loop(context,8,windBed)];
  yield ['bed-crickets',loop(context,7,cricketBed)];
  yield ['thunder0',thunder(context,421)];
  yield ['thunder1',thunder(context,1187)];
}

const BEDS={rain:.17,drops:.16,wind:.22,crickets:.16};
const MAX_CALLS=4;

// Four quiet loops and up to four animal calls, outside the combat voices.
export class Ambience{
  constructor(context,output,buffers){
    this.context=context;this.buffers=buffers;
    this.beds=new Map();this.calls=new Set();
    this.levels={};this.last=-1;this.time=null;this.waits={};
    this.duck=context.createGain();
    this.duck.connect(output);
  }
  bed(name,level){
    let bed=this.beds.get(name);
    const now=this.context.currentTime,gain=level*BEDS[name];
    if(!bed){
      const buffer=this.buffers.get('bed-'+name);
      if(level<.004||!buffer)return;
      const source=this.context.createBufferSource(),volume=this.context.createGain();
      source.buffer=buffer;source.loop=true;
      volume.gain.setValueAtTime(0,now);
      source.connect(volume).connect(this.duck);
      source.start(now,Math.random()*buffer.duration);
      this.beds.set(name,bed={source,volume});
    }
    bed.volume.gain.setTargetAtTime(gain,now,.9);
    if(level>=.004)bed.quiet=null;
    else{
      bed.quiet??=now;
      if(now-bed.quiet>6)this.release(name,bed);
    }
  }
  release(name,bed){
    try{bed.source.stop();}catch{/* Already finished. */}
    bed.source.disconnect();bed.volume.disconnect();
    this.beds.delete(name);
  }
  call(keys,volume,{pan=0,rate=1,delay=0,far=0}={}){
    const ready=keys.filter(key=>this.buffers.has(key));
    if(!ready.length||this.calls.size>=MAX_CALLS)return false;
    const c=this.context,source=c.createBufferSource(),gain=c.createGain();
    source.buffer=this.buffers.get(ready[Math.floor(Math.random()*ready.length)]);
    source.playbackRate.value=rate;
    gain.gain.value=volume;
    const nodes=[source,gain];
    // Air takes the edge off a distant call.
    const air=c.createBiquadFilter();
    air.type='lowpass';air.frequency.value=9000-7000*far;
    nodes.push(air);
    source.connect(air).connect(gain);
    let end=gain;
    if(c.createStereoPanner){
      end=c.createStereoPanner();end.pan.value=pan;
      gain.connect(end);nodes.push(end);
    }
    end.connect(this.duck);
    const call={source,nodes};
    this.calls.add(call);
    source.onended=()=>{for(const node of nodes)node.disconnect();this.calls.delete(call);};
    source.start(c.currentTime+delay);
    return true;
  }
  // Count real seconds to the next call. Louder hours have shorter gaps.
  due(name,level,from,to){
    const now=this.context.currentTime;
    if(level<.08){this.waits[name]=null;return false;}
    if(this.waits[name]==null){this.waits[name]=now+from*(.2+Math.random()*.5);return false;}
    if(now<this.waits[name])return false;
    this.waits[name]=now+(from+Math.random()*(to-from))/Math.max(.35,level);
    return true;
  }
  update(time,{paused=false,crowd=0}={}){
    const now=this.context.currentTime;
    // The clock is read four times a second. Gains glide between readings.
    if(now-this.last<.25&&this.last>=0)return;
    this.last=now;
    const before=this.time??time;
    this.time=time;
    const v=soundscape(time,this.levels);
    this.duck.gain.setTargetAtTime(1-.4*clamp(crowd/10),now,.6);
    this.bed('rain',v.rain);
    this.bed('drops',v.drops);
    this.bed('wind',v.wind*(.6+.8*v.gust));
    this.bed('crickets',v.crickets);
    if(paused)return;
    // After a reload, a replay or a long stall, rejoin the present instead
    // of calling out everything that was missed.
    const step=time-before,side=Math.random()<.5?-1:1;
    if(step>0&&step<4){
      const crow=Math.floor((time-CROW)/DAY)>Math.floor((before-CROW)/DAY);
      if(crow){
        const [near,far]=RECORDINGS.rooster;
        this.call([near],.5,{pan:side*.45,far:.15});
        this.call([far],.26,{pan:-side*.7,far:.75,delay:2.3,rate:.97});
        this.waits.birds=now+4.5;
      }
      if(flashesBetween(before,time).length){
        this.call(['thunder0','thunder1'],.62,{pan:side*.35,delay:1.1+Math.random()*.8,far:.5});
      }
    }
    if(this.due('birds',v.birds,1.6,6.5)){
      const far=Math.random();
      this.call(RECORDINGS.bird,.25*(1-.62*far)*(.6+.4*v.birds),{pan:Math.random()*1.7-.85,rate:.92+Math.random()*.16,far:.2+.6*far});
    }
    if(this.due('owls',v.owls,9,20)){
      const far=Math.random();
      this.call(RECORDINGS.owl,.38*(1-.5*far),{pan:Math.random()*1.5-.75,rate:.94+Math.random()*.09,far:.1+.7*far});
    }
  }
  stop(){
    for(const [name,bed] of this.beds)this.release(name,bed);
    for(const {source} of this.calls){try{source.stop();}catch{/* Already finished. */}}
    this.last=-1;this.time=null;this.waits={};
  }
}
