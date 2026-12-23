// Original score in D minor, 6/8. All layers share one transport, so a
// clash can bring in drums and brass without restarting the melody.
const eighth=.24;
const chords={
  D:[38,45,53,57,62], B:[34,41,50,53,58], F:[41,48,53,57,60],
  C:[36,43,52,55,60], G:[31,43,50,55,58], A:[33,40,49,52,57],
};
// Entries are the bass harmony and the pipe line. Pairs are pitch and
// length in eighths. A zero pitch is a breath.
const bars=[
  ['D',0,3,69,2,72,1],['B',74,4,72,1,69,1],['F',65,3,69,3],['C',67,4,64,2],
  ['G',62,3,65,2,67,1],['B',69,3,65,3],['C',64,3,60,2,62,1],['D',62,5,0,1],
  ['D',69,3,72,2,74,1],['F',77,4,76,1,72,1],['C',67,2,69,1,72,3],['G',70,5,0,1],
  ['B',65,3,67,1,69,2],['G',70,2,69,1,67,2,65,1],['A',64,3,61,3],['D',62,6],
  ['F',0,2,65,1,69,3],['C',72,3,76,2,74,1],['B',70,3,65,2,62,1],['G',67,4,69,2],
  ['D',69,2,65,1,62,3],['C',64,3,67,3],['B',65,4,62,2],['A',61,5,0,1],
  ['G',62,2,67,1,70,3],['B',74,3,77,2,74,1],['D',69,4,65,2],['C',67,3,64,2,60,1],
  ['B',62,3,65,3],['G',67,2,65,1,62,3],['A',64,4,61,2],['D',62,5,0,1],
];
const timbres={
  bow:[1,.54,.37,.31,.17,.11,.12,.065,.05,.04,.023,.02],
  pipe:[1,.14,.075,.03,.012],
  horn:[.75,1,.86,.51,.24,.13,.07,.04,.02],
  harp:[1,.5,.26,.085,.11,.045,.05,.018],
};

export function battlePressure(previous,elapsed,cues){
  let level=previous*Math.exp(-elapsed/3.6);
  for(const c of cues){
    if(c.kind==='collapse')return 1;
    if(c.kind==='impact'||c.kind==='siege'||c.kind==='death')level+=.16;
    else if(c.kind==='hit'||c.kind==='arrowHit'||c.kind==='magic')level+=.045;
    if(level>=1)return 1;
  }
  return level;
}

export class BattleScore {
  constructor(context,output){
    this.ctx=context;
    this.voices=new Set();
    this.step=0;
    this.pressure=0;
    this.next=this.last=context.currentTime;
    this.waves={};
    for(const [name,partials] of Object.entries(timbres)){
      const sine=Float32Array.of(0,...partials);
      this.waves[name]=context.createPeriodicWave(new Float32Array(sine.length),sine);
    }
    this.bus=context.createGain();
    this.bus.connect(output);
    // Two quiet reflections give the ensemble space, with no feedback loop.
    for(const [time,weight] of [[.091,.16],[.36,.095]]){
      const tap=context.createDelay(),gain=context.createGain();
      tap.delayTime.value=time;
      gain.gain.value=weight;
      this.bus.connect(tap).connect(gain).connect(output);
    }
  }
  stop(reset=false){
    for(const voice of this.voices)voice.stop();
    this.voices.clear();
    if(reset)this.step=0;
    this.next=this.last=this.ctx.currentTime;
    this.pressure=0;
  }
  preview(){
    this.stop();
    this.pressure=.8;
    for(let i=0;i<12;i++)this.beat(6+i,this.ctx.currentTime+.02+i*eighth);
  }
  voice(source,amp,at,end){
    source.connect(amp).connect(this.bus);
    this.voices.add(source);
    source.onended=()=>{
      this.voices.delete(source);
      source.disconnect();
      amp.disconnect();
    };
    source.start(at);
    source.stop(end+.01);
  }
  // The duel percussion uses the baked impact textures but routes them
  // through the music bus so the whole composition shares one volume.
  strike(buffer,at,level,rate){
    if(this.voices.size>=40)return;
    const source=this.ctx.createBufferSource(),amp=this.ctx.createGain();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    amp.gain.value=level;
    this.voice(source,amp,at,at+buffer.duration/rate);
  }
  note(instrument,key,at,length,level,detune=0,pulse=eighth){
    if(level<.001||this.voices.size>=40)return;
    const osc=this.ctx.createOscillator(),amp=this.ctx.createGain();
    const drum=instrument==='drum',pluck=instrument==='harp';
    const hz=440*2**((key-69)/12);
    const end=at+length*pulse;
    // The bridge ostinato uses short, bouncing bow strokes. Long notes
    // keep the slower attack and overlapping tails of the marching theme.
    const short=instrument==='bow'&&length*pulse<.35;
    const attack=drum?.005:pluck?.009:short?.023:instrument==='bow'?.26:.083;
    if(drum){
      osc.frequency.setValueAtTime(hz*2.9,at);
      osc.frequency.exponentialRampToValueAtTime(hz,at+.064);
      osc.frequency.linearRampToValueAtTime(hz*.8,end);
    }else{
      osc.setPeriodicWave(this.waves[instrument]);
      osc.frequency.value=hz;
      osc.detune.setValueAtTime(detune-(pluck?0:12),at);
      osc.detune.linearRampToValueAtTime(detune,at+attack);
      // Stagger the vibrato across the two bows.
      if(!pluck)for(let t=at+attack+.12,n=0;t<end;t+=.11,n++)
        osc.detune.linearRampToValueAtTime(detune+(n%2?4:-4),t);
    }
    amp.gain.setValueAtTime(0,at);
    amp.gain.linearRampToValueAtTime(level,at+attack);
    if(!drum&&!pluck)amp.gain.linearRampToValueAtTime(level*.82,end-.08);
    const release=drum||pluck?0:short?.072:instrument==='bow'?.47:.24;
    amp.gain.exponentialRampToValueAtTime(.00005,end+release);
    this.voice(osc,amp,at,end+release);
  }
  beat(step,at){
    const bar=Math.floor(step/6)%bars.length,i=step%6;
    const phrase=bars[bar],chord=chords[phrase[0]];
    const p=this.pressure,heavy=Math.max(0,(p-.32)/.68);
    const variation=Math.floor(step/(bars.length*6))%2;
    if(!i){
      this.note('bow',chord[0],at,6,.167,-5);
      this.note('bow',chord[1],at+.029,6,.092,5);
      this.note('horn',chord[2],at,4,.116*heavy);
    }
    for(let k=1,start=0;k<phrase.length;start+=phrase[k+1],k+=2){
      if(i!==start||!phrase[k])continue;
      const horn=(bar>=16)!==!!variation;
      this.note(horn?'horn':'pipe',phrase[k]-(horn?12:0),at+.032,phrase[k+1],horn?.117:.071);
    }
    const pattern=variation?[1,3,2,4,3,2]:[1,2,3,4,2,3];
    if(i!==5||bar%2)this.note('harp',chord[pattern[i]],at,2.65,(i%3?.057:.087)*(1-.44*p));
    if(i===0||i===3||i===5&&bar%2){
      this.note('drum',i===0?34:38,at,1.72,(i===0?.27:.17)*p);
      this.note('drum',i===0?46:50,at+.013,.6,.09*p);
    }
    if(i===2||i===3||i===5)this.note('horn',chord[i===3?1:0],at,.94,.1*heavy);
  }
  update(cues){
    const now=this.ctx.currentTime;
    this.pressure=battlePressure(this.pressure,now-this.last,cues);
    this.last=now;
    // Avoid a burst of overdue notes after an interrupted frame.
    if(this.next<now)this.next=now+.02;
    while(this.next<now+.45){
      this.beat(this.step++,this.next);
      this.next+=eighth;
    }
  }
}
