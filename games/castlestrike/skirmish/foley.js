// Bake short, original mono layers once at unlock. A handful of irregular
// impacts can then share a single mixer voice, even when several units fall.
const lengths = {cut:.35, crack:.43, rubble:1.22, thud:.4, frost:.62, cinders:.6, haunt:.8, steps:1.48, horn:2.12, tabor:.56, fanfare:2.6};
const single=['horn','fanfare'];

function bake(context, name, seed) {
  const rate = 24000, buffer = context.createBuffer(1,Math.ceil(rate*lengths[name]),rate);
  const samples = buffer.getChannelData(0);
  const random = () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;

  // A decaying resonance with an optional pitch drop and a filtered noisy
  // excitation. Vary each contact separately to avoid a machine-gun cadence.
  function grain(at,length,hz,end,level,noise=0,attack=.001) {
    const start = Math.floor(at*rate), size = Math.min(samples.length-start,Math.ceil(length*rate));
    let phase = 0, low = 0, high = 0;
    for (let i=0;i<size;i++) {
      const t=i/rate, p=t/length, freq=end+(hz-end)*Math.exp(-p*6);
      phase += 2*Math.PI*freq/rate;
      low += Math.min(.95,freq*.00035)*(random()*2-1-low);
      high += Math.min(.7,freq*.000085)*(low-high);
      const envelope = Math.min(t/attack,1)*Math.exp(-5*p)*(1-p);
      samples[start+i] += level*envelope*((1-noise)*Math.sin(phase)+noise*(low-high)*3);
    }
  }
  if (name === 'cut') {
    grain(0,.11,5400,700,.51,1);
    grain(.008,.18,600,110,.87,.84);
    for (let i=0;i<22;i++) {
      const t=random()**2;
      grain(.012+t*.215,.022+random()*.055,420+random()*1800,180+random()*480,(1-t*.76)*.43,.65);
    }
  } else if (name === 'crack') {
    for (const t of [0,.019,.057,.118,.19,.28]) {
      const f=480+random()*540, level=.75/(1+t*15);
      grain(t,.086,f*4,f*1.3,level,.88);
      grain(t,.09,f,f*.85,level*.85,.39);
      grain(t,.075,f*2.63,f*2.54,level*.44,.22);
    }
  } else if (name === 'thud') {
    grain(0,.26,335,57,.86,.21);
    grain(.006,.3,1080,210,.82,1);
    grain(.04,.32,200,85,.5,.82);
  } else if (name === 'tabor') {
    // A wooden stick, two head resonances and the buzz of a gut snare.
    grain(0,.062,5400,1600,.46,.96);
    grain(.002,.52,233,166,.88,.06);
    grain(.002,.32,361,272,.43,.19);
    grain(.005,.43,3410,1480,.48,1);
    grain(.04,.35,1980,820,.23,1);
  } else if (name === 'rubble') {
    grain(0,.9,1600,90,.61,1);
    grain(.015,1.16,228,52,.89,.92,.024);
    for (let i=0;i<48;i++) {
      const t=random()**1.8;
      grain(.04+t*.93,.08+random()*.23,300+random()*3600,65+random()*300,.45*(1-t*.9),.82);
    }
  } else if (name === 'frost') {
    grain(0,.35,4800,1800,.26,1);
    for (const f of [1180,1811,3100,3770,843]) {
      grain(random()*.085,.51,f,f*.97,.22,.12);
    }
  } else if (name === 'cinders') {
    grain(0,.59,2000,340,.88,1,.014);
    for (let i=0;i<21;i++) grain(random()*.41,.04,4100,700,.26,.93);
  } else if (name === 'haunt') {
    for (const f of [284,292,422,570]) grain(0,.8,f,f*.36,.48,.22,.065);
    grain(0,.54,3200,1090,.3,1,.045);
  } else if (name === 'steps') {
    for (let j=0;j<3;j++) {
      const t=j*.41+random()*.055;
      for (const offset of [0,.037+random()*.13]) {
        const level=offset?.45:.85;
        grain(t+offset,.32,196,66,level,.55);
        grain(t+offset+.014,.23,1740,480,level*.58,1,.007);
        for(let i=0;i<8;i++)grain(t+offset+.03+random()*.11,.055,2800,620,level*.15,1);
      }
      if (j%2===0)grain(t+.065,.19,1690,1615,.056,.44);
    }
  } else if (single.includes(name)) {
    // The war horn sounds two low notes. The herald answers higher, with a
    // second trumpet a third below on the held call.
    const calls=name==='horn'?[[.03,.59,98],[.52,1.27,146.83]]:
      [[.02,.2,196],[.21,.2,196],[.4,.44,261.63],[.8,.24,329.63],[1.02,1.3,392],[1.03,1.28,329.63]];
    for (const [start,duration,hz] of calls) {
      let phase=0, air=0, distant=0;
      for (let i=0;i<rate*duration;i++) {
        const t=i/rate;
        const bend=1-.093*Math.exp(-t*19)+.006*Math.sin(28*t)-.034*(t/duration)**5;
        phase+=2*Math.PI*hz/rate*bend;
        distant+=2*Math.PI*hz/rate*(bend*.988+.005*Math.sin(19*t));
        const env=(1-Math.exp(-t*15))*Math.min(1,(duration-t)/(.61*duration))**2;
        air+=.21*(random()*2-1-air);
        const brass=Math.sin(phase)+.59*Math.sin(phase*2)+.28*Math.sin(phase*3)+.13*Math.sin(phase*5);
        const n=Math.floor(start*rate)+i;
        samples[n]+=env*(.48*brass+.24*Math.sin(distant)+.19*Math.sin(distant*2)+air*.15);
        if(t>.086)samples[n]+=samples[n-2064]*.23;
        if(t>.151)samples[n]+=samples[n-3624]*.15;
      }
    }
  }
  if(single.includes(name)){
    // A short, diffuse outdoor tail, baked into the call without a live reverb.
    for (let i=samples.length-1;i>=0;i--) {
      for (const delay of [2333,2617,4393,5879,7621]) {
        if(i>=delay)samples[i]+=samples[i-delay]*.092;
      }
    }
  }
  let peak=.001;
  for (const x of samples) peak=Math.max(peak,Math.abs(x));
  for (let i=0;i<samples.length;i++) samples[i]*=.94/peak;
  return buffer;
}

export function* foleyLayers(context) {
  for (const name of Object.keys(lengths)) {
    for (let i=0;i<(single.includes(name)?1:3);i++) yield [name+i,bake(context,name,301+37*i)];
  }
}

export function makeFoley(context) {
  return new Map(foleyLayers(context));
}
