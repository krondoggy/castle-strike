import { EXPANSION } from '../src/recruits.js';
// Original one-shots. Bake each whole phrase into one voice so a volley of
// overlapping spells still leaves room for impact and casualty recordings.
const tracks={
  footman:({hit,metal})=>{hit(0,125);metal(.015,488);metal(.08,747,.4);},
  archer:({wind,pluck})=>{for(let j=0;j<3;j++){pluck(j*.079,405+j*94);wind(j*.079,.21,5300,870);}},
  spearman:({wind,metal,hit})=>{wind(0,.12,550,4300);metal(.057,936);hit(.09,177);},
  knight:({hit,pluck,wind})=>{for(const t of [0,.087,.23,.281])hit(t,142);pluck(.16,303);wind(.21,.32,1460,290);},
  priest:({bell,wind})=>{wind(0,.43,595,2880);[523,784,1046].forEach((f,i)=>bell(.092*i,f));},
  mage:({wind,hit,spray})=>{wind(0,.24,3700,152);hit(.065,98);spray(.086,28,.28,3220);},
  ballista:({pluck,hit,wind})=>{pluck(0,142);pluck(.033,249);wind(.022,.42,1630,144);hit(.17,82);},
  gryphon:({spray,wind,hit})=>{spray(0,32,.13,6700);wind(.026,.35,3280,110);hit(.06,74);hit(.2,55);},
  paladin:({bell,metal,hit})=>{metal(0,392);hit(.015,93);[262,392,523,659].forEach((f,i)=>bell(.058*i,f));},
  grunt:({growl,wind,hit})=>{growl(0,.38,153,68);wind(.034,.18,3200,270);hit(.12,122);},
  headhunter:({pluck,spray,wind})=>{pluck(0,618);wind(.015,.23,4100,620);spray(.087,17,.26,870);},
  raider:({growl,hit,spray})=>{growl(0,.22,204,101);hit(.103,174);spray(.11,9,.09,2700);growl(.154,.3,116,56);},
  shaman:({hit,bell,spray})=>{hit(0,165);hit(.18,118);hit(.255,144);bell(.15,330);spray(.08,27,.38,2600);},
  ironmaw:({metal,hit,spray})=>{metal(0,263);hit(.04,89);spray(.05,18,.19,1330);metal(.115,684,.52);},
  demolisher:({hit,spray,wind})=>{hit(0,66);wind(0,.67,1580,180);spray(0,48,.54,3680);hit(.26,106);},
  tauren:({hit,wind,spray})=>{for(let i=0;i<4;i++)hit(i*.092,97-i*13);wind(.02,.6,330,86);spray(.08,19,.4,780);},
  wyvern:({growl,wind,spray})=>{growl(0,.22,485,210);wind(.024,.38,5600,1340);spray(.11,24,.25,1920);},
  blademaster:({wind,metal})=>{for(let i=0;i<3;i++){wind(i*.123,.206,450,4500);metal(i*.123+.039,575+i*168,.46);}},
  ghoul:({growl,spray,hit})=>{growl(0,.2,298,67);spray(.049,16,.15,950);hit(.1,186);hit(.16,255);},
  skeleton:({pluck,spray,metal})=>{[530,324,440,287].forEach((f,i)=>pluck(.06*i,f));spray(0,21,.31,1760);metal(.19,505,.3);},
  cryptfiend:({pluck,wind})=>{for(let i=0;i<6;i++)pluck(i*.038,846-i*115);wind(0,.25,5690,2100);},
  necromancer:({growl,bell,wind})=>{growl(0,.53,87,217);bell(.015,233);bell(.16,349);wind(.035,.42,210,1270);},
  banshee:({growl,wind})=>{growl(0,.65,320,790);growl(.028,.68,329,744);wind(.09,.57,3160,1220);},
  abomination:({spray,hit,growl})=>{hit(0,92);spray(0,41,.44,740);growl(.069,.42,97,51);},
  graveengine:({bell,hit,metal})=>{hit(0,62);bell(.005,155);metal(.02,314);bell(.12,163);},
  frostwyrm:({wind,spray,bell})=>{wind(0,.58,320,4880);spray(.019,38,.42,3900);for(let i=0;i<5;i++)bell(.06*i,1680-i*225,.38);},
  deathknight:({growl,metal,bell,hit})=>{growl(0,.47,198,54);bell(.005,196);bell(.04,277);metal(.08,348);hit(.19,71);},
};

// One compact phrase per motif and lesson rank, shared across the six armies.
// Extra beats and harmonies cost no additional Web Audio voices in a crowd.
const motifs={
  strike:({wind,metal,hit},n)=>{
    wind(0,.12,490,4600);hit(.056,125);
    for(let i=0;i<n;i++)metal(.07+i*.073,573+i*152,.6);
  },
  volley:({pluck,wind},n)=>{
    for(let i=0;i<=n;i++){
      pluck(i*.062,656-i*104);wind(.017+i*.062,.16,4100,520);
    }
  },
  nova:({wind,hit,spray},n)=>{
    wind(0,.5,1750,93);hit(.013,76);spray(.045,6*n,.3,3700);
    for(let i=1;i<n;i++)hit(.11*i,117-i*25);
  },
  ward:({metal,bell},n)=>{
    metal(0,294,.7);
    for(let i=0;i<n;i++)bell(.06+i*.06,[294,440,588][i]);
  },
  heal:({pluck,bell,wind},n)=>{
    wind(0,.32,380,2900);pluck(0,523);
    for(let i=0;i<n;i++)bell(.055+i*.083,[659,784,1046][i]);
  },
  hex:({growl,wind,pluck},n)=>{
    growl(0,.49,271,64);wind(.015,.29,3520,312);
    for(let i=0;i<n;i++)pluck(.083*i,387-i*87);
  },
};

import { CHAMPIONS } from '../src/champions.js';
export function signatureBuffer(context,id,style,lesson=1){
  id=CHAMPIONS[id]?.baseHero||id;
  const rate=24000,buffer=context.createBuffer(1,style?16800:rate,rate),out=buffer.getChannelData(0);
  let seed=7193;
  const rand=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  function sound(at,duration,hz,end,volume,shape='tone',fade=.003){
    let phi=0,lo=0,dc=0;
    const offset=Math.floor(at*rate);
    for(let j=0;j<duration*rate&&j+offset<out.length;j++){
      const t=j/rate,u=t/duration,frequency=hz*Math.pow(end/hz,Math.sqrt(u));
      phi+=frequency*Math.PI*2/rate;
      let value;
      if(shape==='wind'){
        lo+=Math.min(.94,frequency*.00034)*(rand()*2-1-lo);
        dc+=Math.min(.7,frequency*.000082)*(lo-dc);
        value=3*(lo-dc);
      }else if(shape==='throat'){
        value=Math.tanh(1.6*Math.sin(phi+1.4*Math.sin(phi*2.012)+.38*Math.sin(phi*.18))+.32*(rand()-.5));
      }else value=Math.sin(phi);
      const envelope=Math.min(1,t/fade)*(1-u)**(shape==='throat'?1.6:3.4);
      out[offset+j]+=volume*value*envelope;
    }
  }
  const wind=(at,d,f,g)=>sound(at,d,f,g,.67,'wind',.017);
  const growl=(at,d,f,g)=>sound(at,d,f,g,.56,'throat',.045);
  const hit=(at,f)=>{sound(at,.39,f*1.8,f*.48,.94);sound(at,.17,1630,95,.85,'wind');};
  const bell=(at,f,k=1)=>{for(const [m,v] of [[1,.53],[2.013,.25],[2.72,.13],[4.16,.08]])sound(at,.69,f*m,f*m*.994,v*k,'tone',.017);};
  const metal=(at,f,k=1)=>{sound(at,.125,5500,840,.56*k,'wind');for(const m of [1,1.49,2.78,4.51])sound(at,.58/m,m*f,m*f*.97,.45*k/Math.sqrt(m));};
  const pluck=(at,f)=>{sound(at,.24,2.35*f,f*.84,.47);sound(at,.084,2100,690,.59,'wind');};
  const spray=(at,n,len,f)=>{for(let i=0;i<n;i++){
    const start=at+rand()**1.65*len,pitch=f*(.31+.78*rand());
    sound(start,.019+rand()*.09,pitch,pitch*.47,.18+rand()*.32,i%3?'wind':'tone');
  }};
  const d=EXPANSION[id];
  if(style)motifs[style]({wind,growl,hit,metal,pluck,bell,spray},lesson);
  else if(d){
    const n=d.index, pitch=196*2**((n%13)/12), beat=.055+(n%5)*.011;
    if(d.faction==='grove'){
      wind(0,.49,490,2460);pluck(.024,pitch);bell(beat*2,pitch*1.5,.6);
    }else if(d.faction==='storm'){
      spray(0,32,.26,4800);wind(.027,.45,5700,124);hit(.1,pitch*.32);
    }else if(d.faction==='oath'){
      bell(0,pitch);bell(beat,pitch*1.5);metal(beat*2,pitch*2,.5);
    }else if(id==='engineer'){metal(0,751);spray(.05,19,.17,5160);pluck(.23,466);}
    else if(id==='drummer'){for(let i=0;i<5;i++)hit(i*.09,i%3?110:78);}
    else{growl(0,.63,215,65);wind(.14,.22,470,3910);metal(.28,935);}
    if(d.role==='siege'){hit(0,63);hit(.19,90);wind(.08,.61,1950,103);}
    else if(d.role==='cavalry'||id==='briarhide')growl(.07,.39,pitch*.8,pitch*.33);
    else if(d.role==='frontline')hit(beat,pitch*.47);
    else if(d.role==='ranged')pluck(beat*3,pitch*2.1);
    else if(d.hero)for(let j=0;j<4;j++)bell(.12+j*beat,pitch*(1+j*.5));
    else if(d.role==='flying')wind(.09,.41,3510,720);
    else bell(.26,pitch*2.5);
  }else tracks[id]({wind,growl,hit,metal,pluck,bell,spray});
  // Two quiet early reflections, normalized with the direct sound.
  for(let j=out.length-1;j>=0;j--)out[j]+=(out[j-853]||0)*.15+(out[j-2139]||0)*.087;
  let peak=.001;
  for(const v of out)peak=Math.max(peak,Math.abs(v));
  for(let i=0;i<out.length;i++)out[i]*=.91/peak;
  return buffer;
}
