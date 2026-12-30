import { LOOKS } from './ability-effects.js';
// Original one-shots. Bake each whole phrase into one voice so a volley of
// overlapping spells still leaves room for impact and casualty recordings.
const tracks={
  hatchet:({wind,metal})=>{for(let j=0;j<3;j++){wind(j*.07,.16,760,4100);metal(j*.07+.05,640+j*120,.42);}},
  filcher:({bell,wind})=>{wind(0,.4,5200,480);[988,740,554].forEach((f,i)=>bell(.07*i,f,.6));},
  nullmage:({growl,bell,wind})=>{wind(0,.36,3900,210);growl(.02,.4,240,72);bell(.09,415,.7);},
  powder:({hit,growl,wind})=>{growl(0,.24,132,58);wind(.02,.24,210,1300);hit(.13,71);},
  hurler:({hit,spray})=>{[0,.085,.16,.24].forEach((t,i)=>hit(t,104-i*11));spray(.03,30,.34,1180);},
  brute:({hit,growl,wind})=>{growl(0,.42,108,44);hit(.03,58);wind(.05,.52,1240,96);hit(.2,49);},
  mauler:({growl,hit})=>{growl(0,.46,176,82);hit(.06,148);hit(.14,131);},
  totem:({bell,hit,wind})=>{hit(0,138);[294,440,587].forEach((f,i)=>bell(.05+.08*i,f,.8));wind(.02,.4,900,3400);},
  gorger:({growl,hit,spray})=>{hit(0,112);spray(.01,17,.22,1480);growl(.08,.44,126,61);},
  flayer:({wind,metal,spray})=>{wind(0,.14,620,5600);metal(.04,1040,.5);spray(.07,14,.2,1700);},
  hexer:({growl,bell,spray})=>{growl(0,.3,410,205);bell(.06,622,.7);bell(.14,466,.7);spray(.05,16,.3,3000);},
  slayer:({wind,metal,hit})=>{wind(0,.26,480,5000);hit(.13,96);metal(.15,784,.7);},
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
  engineer:({spray,pluck,hit,metal})=>{spray(0,16,.2,6100);hit(.22,118);for(let i=0;i<4;i++)metal(.29+i*.085,760+i*131,.42);pluck(.62,466);},
  drummer:({hit})=>{for(const [t,f] of [[0,86],[.17,86],[.255,121],[.34,121],[.51,74],[.68,121],[.765,86]])hit(t,f);},
  reaper:({wind,chirp,growl})=>{wind(0,.62,900,7200);chirp(.13,.55,2350,1720,.3);wind(.25,.4,5200,330);growl(.3,.5,120,58);},

  colossus:({hit,rumble,wind,metal})=>{hit(0,54);wind(0,.3,5200,120);rumble(.02,1.05,64);metal(.03,233,.6);hit(.3,71);rumble(.45,.6,88);},
  mammoth:({horn,hit,rumble})=>{horn(0,.42,247,1.42);horn(.03,.4,331,1.38,.5);for(const t of [.38,.5,.66])hit(t,62);rumble(.4,.75,52);},
  titan:({rumble,hit,creak,bell})=>{hit(0,48);rumble(.01,.95,58);creak(.08,.5,190);for(let i=0;i<4;i++)hit(.2+i*.14,105-i*13);bell(.12,98,.6);},
  worldtree:({creak,wind,chirp,pluck})=>{creak(0,.75,92);wind(.05,.8,300,1800);for(let i=0;i<5;i++)chirp(.45+i*.11,.07,2600+i%3*420,3300,.3);pluck(.1,147);},
  leviathan:({crack,rumble,wind})=>{wind(0,.4,900,3100);crack(.07);crack(.31,.7);crack(.52,.55);rumble(.1,1.05,47);},
  archon:({choir,bell,wind})=>{[196,293.7,392,587.3].forEach((f,i)=>choir(i*.09,1-i*.09,f,.8));wind(0,.9,400,4200);bell(.52,783.9,.8);},

  aurelia:({pluck,bell,wind})=>{pluck(0,233);wind(.01,.25,6800,1500);bell(.05,1318.5);bell(.065,1975.5,.5);},
  cassian:({hit,bell,metal})=>{hit(0,88);metal(0,311,.7);bell(.01,155.6,1.2);bell(.012,233,.8);bell(.02,466,.4);},
  bryn:({flap,horn,metal})=>{flap(0,4,.055,1400);metal(.14,880,.7);horn(.2,.55,392);horn(.2,.55,587.3,1,.6);},
  lucan:({chirp,bell,choir})=>{chirp(0,.2,1568,784,.5);bell(.03,784,.6);chirp(.25,.26,784,1568,.45);bell(.47,1568,.8);choir(.4,.5,523,.5);},
  varka:({growl,hit,spray})=>{growl(0,.7,92,86);growl(.02,.68,138,130);hit(0,70);hit(.24,70);for(const t of [.4,.52,.67])spray(t,11,.12,2300);hit(.42,98);},
  drogan:({metal,hit})=>{[196,220,262].forEach((f,i)=>{metal(i*.13,f,.9);hit(i*.13,92+i*9);});metal(.44,784,.35);},
  razka:({flap,wind,metal})=>{for(let i=0;i<3;i++){flap(i*.14,4,.028,2600-i*350);wind(i*.14,.13,3900,900);metal(.13+i*.15,690-i*97,.55);}},
  mogran:({hit,rumble,spray,wind})=>{hit(0,58);rumble(0,.9,72);wind(.12,.6,240,2100);spray(.18,34,.55,900);hit(.33,83);},
  nyxara:({creak,spray,bell})=>{creak(0,.5,1450);spray(.12,30,.5,6200);[1865,1480,1109].forEach((f,i)=>bell(.18+i*.1,f,.5));},
  vargul:({wind,hit,growl})=>{wind(0,.2,420,5600);hit(.09,132);growl(.08,.3,180,70);for(const t of [.42,.53,.84,.95])hit(t,t%.42<.1?46:39);},
  vesper:({choir,wind})=>{[311,370,466].forEach((f,i)=>choir(i*.06,.95-i*.06,f,.9,.94));wind(.05,.8,2100,480);},
  ossian:({spray,wind,pluck,hit})=>{wind(0,.3,280,2600);[610,455,690,340,530].forEach((f,i)=>pluck(.06+i*.045,f));hit(.25,154);spray(.26,18,.26,1500);},
  faelan:({horn,hit,wind})=>{horn(0,.4,185,1.55);horn(.02,.38,277,1.5,.45);wind(.28,.2,700,4400);hit(.4,165);hit(.45,240);},
  linnet:({pluck,wind,creak})=>{pluck(0,520);wind(.05,.09,5200,700);wind(.17,.09,5900,800);wind(.29,.09,6600,900);creak(.32,.4,410);},
  mira:({flute,flap,bell})=>{[587,740,880].forEach((f,i)=>flute(i*.15,.32,f));flap(.1,7,.07,3600,.35);bell(.5,1174.7,.35);},
  rowth:({growl,spray,wind})=>{growl(0,.42,150,96);growl(.18,.3,235,102);for(let i=0;i<3;i++){wind(.15+i*.085,.12,2700,380);spray(.16+i*.085,8,.08,1100);}},
  astrid:({crack,chirp})=>{for(let i=0;i<4;i++){crack(i*.12,.55-i*.05);chirp(i*.12,.09,3100+i*380,700,.4);}},
  orrin:({bell,hit,wind})=>{hit(0,140);for(let i=0;i<4;i++)bell(i*.21,415.3,1-i*.24);wind(.02,.6,1300,260);},
  skadi:({spray,chirp,wind})=>{wind(0,.7,4600,2100);spray(0,46,.68,7400);for(let i=0;i<7;i++)chirp(.05+i*.085,.05,2500+i%4*390,1900,.28);},
  fenrik:({howl,crack,growl})=>{howl(0,.52,330,620);howl(.03,.5,247,470,.5);growl(.4,.2,190,90);crack(.47,.85);},
  sera:({metal,wind,bell})=>{wind(0,.08,1800,7000);metal(.03,1480,.5);wind(.14,.08,2200,7600);metal(.17,1760,.55);bell(.19,2217,.45);},
  cael:({glass,wind})=>{[659,988,1319,1661].forEach((f,i)=>glass(i*.11,.85-i*.1,f));wind(0,.7,3000,5200);},
  ilyra:({choir,chirp,wind})=>{choir(0,.6,98,1,1.02);choir(0,.6,146.8,.6);chirp(.27,.5,2650,2380,.45);wind(.27,.45,6900,3300);},
  garron:({metal,wind,gong})=>{for(let i=0;i<5;i++)metal(i*.055,1240-i*80,.22);wind(.06,.36,360,2400);gong(.33,174.6);},

  oak:({creak,hit,wind})=>{creak(0,.62,132);creak(.1,.5,88);hit(.02,96);wind(.2,.4,900,260);},
  dryad:({flute,pluck,wind})=>{wind(0,.1,1500,5100);flute(0,.09,1175,.6);pluck(.11,830);pluck(.17,622);},
  nightcat:({growl,wind,spray})=>{growl(0,.4,68,74);wind(.27,.38,7400,3900);growl(.3,.26,520,310);spray(.4,7,.08,2400);},
  druid:({water,wind,flute})=>{wind(0,.95,5200,4300,.4);water(0,26,.85);flute(.1,.4,659,.35);flute(.42,.45,880,.35);},
  briarhide:({growl,hit})=>{growl(0,.72,124,82);growl(.03,.66,187,110);growl(.05,.5,61,48);hit(.28,79);},
  moth:({flap,bell})=>{flap(0,13,.055,2300,.6);[1397,1760,1175].forEach((f,i)=>bell(.12+i*.17,f,.3));},
  briarshot:({pluck,spray,wind,hit})=>{pluck(0,262);hit(.06,150);wind(.1,.35,1500,5600);spray(.12,40,.42,3100);},
  owl:({howl,flap,wind})=>{howl(0,.24,1560,1040);howl(.05,.2,2080,1390,.5);flap(.2,4,.09,820);wind(.18,.45,3400,500);},
  sylva:({pluck,wind,bell})=>{[392,494,587,784,988].forEach((f,i)=>{pluck(i*.055,f);bell(i*.055,f,.28);});wind(.33,.12,5100,480);pluck(.36,196);},
  spore:({puff,water})=>{puff(0,.35,420);puff(.1,.5,250);for(let i=0;i<2;i++)water(.22+i*.24,8,.18,230);},
  crag:({hit,rumble,pluck})=>{hit(0,112);pluck(0,176);hit(.11,83);rumble(.1,.42,95);},
  harpoon:({flap,wind,metal,creak})=>{flap(0,9,.027,1700,.5);wind(0,.24,2500,900);metal(.25,554,.8);creak(.3,.34,270);},
  ram:({rumble,hit,wind})=>{rumble(0,1,110);for(let i=0;i<7;i++)hit(.03+i*.1+(i%2)*.03,150-i*11);wind(0,.85,2900,300);},
  stormseer:({crack,chirp,spray})=>{crack(0,1);for(let i=0;i<3;i++){chirp(.12+i*.1,.07,2700-i*500,420,.45);spray(.12+i*.1,8,.06,6400);}},
  golem:({creak,hit,rumble})=>{rumble(0,.6,82);creak(0,.55,64);for(let i=0;i<3;i++)hit(.18+i*.15,122-i*18);hit(.62,68);},
  rune:({glass,chirp,hit})=>{glass(0,.42,740);glass(0,.42,784);chirp(.06,.34,260,1650,.4);hit(.42,61);chirp(.43,.3,1500,90,.6);},
  coil:({chirp,hit,wind,crack})=>{chirp(0,.33,190,2900,.4);chirp(0,.33,285,4350,.2);crack(.34,.8);hit(.34,72);wind(.35,.5,7000,900);},
  roc:({howl,wind})=>{howl(0,.55,390,680,.45);howl(.4,.58,650,330,.45);wind(0,.95,700,2600);wind(.2,.7,3800,900);},
  tor:({crack,rumble,hit,bell})=>{crack(0,1.3);crack(.045,1);hit(0,44);rumble(.03,1.1,40);bell(.02,130.8,.45);},
  rain:({water,wind,choir})=>{wind(0,.42,420,2300);wind(.3,.6,2500,360);water(.12,20,.6,420);choir(.1,.6,349,.35);},
  vigil:({hit,metal,choir})=>{hit(0,68);metal(.01,165,.8);choir(.06,.5,262,.55);},
  quarrel:({pluck,metal,spray,wind})=>{pluck(0,175);metal(0,1046,.35);wind(.03,.12,6200,2000);wind(.14,.6,7600,5200,.6);spray(.16,30,.5,5400);},
  monk:({puff,hit,wind})=>{puff(0,.22,1250);wind(.17,.035,2600,6400);hit(.2,215);wind(.21,.2,3100,420);},
  templar:({organ,puff})=>{organ(0,.85,196);organ(0,.85,293.7,.7);organ(.05,.8,392,.5);puff(.08,.55,620);},
  abbess:({choir,flute})=>{[330,392,494].forEach((f,i)=>choir(i*.2,.62,f,.75));flute(.6,.4,659,.25);},
  crusader:({hit,metal,wind,horn})=>{for(const t of [0,.075,.15,.27,.33])hit(t,168);wind(.22,.18,900,5400);metal(.4,415,.9);horn(.4,.4,294,1,.4);},
  belfry:({bell,gong,hit,metal})=>{hit(0,57);bell(0,110,1.2);bell(0,116.8,1);gong(.01,82);metal(.02,489,.4);},
  seraph:({flap,choir})=>{flap(0,5,.13,950,.8);choir(.05,.9,784,.55,1.03);choir(.2,.75,1175,.35);},
  iselle:({horn,bell})=>{[[0,.13,392],[.14,.13,392],[.28,.6,587],[.28,.6,784]].forEach(([t,d,f])=>horn(t,d,f));bell(.3,1175,.5);},
  censor:({hit,wind,spray})=>{hit(0,93);wind(.03,.75,8200,3100,.9);spray(.05,38,.55,4300);wind(.03,.25,900,300);},
};

// One compact phrase per motif and lesson rank, played through the unit's own
// register and material below. Extra beats cost no additional mixer voices.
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

// What a follow-up is made of. It answers the phrase in the unit's material.
const accents={
  steel:({metal},f)=>metal(.03,f*4,.6),iron:({metal,hit},f)=>{metal(.03,f*1.5,.8);hit(.03,f*.5);},
  wood:({creak,pluck},f)=>{creak(.02,.3,f*.8);pluck(.1,f*1.5);},leaf:({spray,flute},f)=>{spray(0,16,.3,3600);flute(.08,.2,f*4,.3);},
  stone:({rumble,hit},f)=>{rumble(0,.42,f*.5);hit(.05,f*.6);},ice:({glass,spray},f)=>{glass(.04,.4,f*8,.6);spray(0,14,.25,6600);},
  volt:({crack},f)=>crack(.03,.45,f*.4),fire:({puff,spray},f)=>{puff(0,.4,f*3);spray(.04,18,.36,2500);},
  holy:({bell,choir},f)=>{bell(.06,f*4,.5);choir(.02,.5,f*2,.35);},bone:({pluck},f)=>{for(let i=0;i<4;i++)pluck(.03+i*.05,f*(2+i*37%5*.4));},
  blood:({hit,water},f)=>{hit(.03,f*.8);water(.05,6,.14,f);},feather:({flap},f)=>flap(0,5,.055,f*8),
  spirit:({choir},f)=>choir(0,.6,f*2.4,.7,.86),web:({glass,pluck},f)=>{glass(.03,.3,f*6,.4);pluck(.09,f*3);},
  water:({water},f)=>water(0,14,.4,f*3),venom:({water,spray},f)=>{water(.04,9,.3,f*1.2);spray(.02,14,.36,5600);},
  pollen:({bell,flap},f)=>{bell(.08,f*8,.25);flap(0,6,.05,f*12,.4);},brass:({metal,horn},f)=>{metal(.03,f*3,.4);horn(.07,.26,f*2,1,.3);},
};
const order=Object.keys(LOOKS);
export function signatureBuffer(...args){
  const steps=signatureSteps(...args);
  for(;;){const {done,value}=steps.next();if(done)return value;}
}
// The same work in pieces well under a millisecond long, so a fast display
// never waits for a sound. Returns the finished buffer.
const SLICE=3000;
export function* signatureSteps(context,id,style,lesson=1){
  const rate=24000,buffer=context.createBuffer(1,style?17600:Math.round(rate*1.2),rate),out=buffer.getChannelData(0);
  let seed=7193;
  const rand=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const score=[];
  const sound=(...part)=>{score.push(part);};
  function* render(at,duration,hz,end,volume,shape='tone',fade=.003,decay=shape==='throat'?1.6:3.4){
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
      const envelope=Math.min(1,t/fade)*(1-u)**decay;
      out[offset+j]+=volume*value*envelope;
      if(j%SLICE===SLICE-1)yield;
    }
  }
  const wind=(at,d,f,g,k=1)=>sound(at,d,f,g,.67*k,'wind',.017);
  const growl=(at,d,f,g)=>sound(at,d,f,g,.56,'throat',.045);
  const hit=(at,f)=>{sound(at,.39,f*1.8,f*.48,.94);sound(at,.17,1630,95,.85,'wind');};
  const bell=(at,f,k=1)=>{for(const [m,v] of [[1,.53],[2.013,.25],[2.72,.13],[4.16,.08]])sound(at,.69,f*m,f*m*.994,v*k,'tone',.017);};
  const metal=(at,f,k=1)=>{sound(at,.125,5500,840,.56*k,'wind');for(const m of [1,1.49,2.78,4.51])sound(at,.58/m,m*f,m*f*.97,.45*k/Math.sqrt(m));};
  const pluck=(at,f)=>{sound(at,.24,2.35*f,f*.84,.47);sound(at,.084,2100,690,.59,'wind');};
  const spray=(at,n,len,f)=>{for(let i=0;i<n;i++){
    const start=at+rand()**1.65*len,pitch=f*(.31+.78*rand());
    sound(start,.019+rand()*.09,pitch,pitch*.47,.18+rand()*.32,i%3?'wind':'tone');
  }};
  const crack=(at,k=1,low=70)=>{
    for(const [d,f,g] of [[0,8200,1900],[.013,5200,700],[.038,6900,1100],[.071,3100,240]])sound(at+d,.05+d*2.2,f,g,k,'wind',.001,2.4);
    sound(at,.5,low*1.7,low*.5,.7*k);sound(at+.03,.5,1100,110,.55*k,'wind',.004,2);
  };
  const rumble=(at,d,f)=>{sound(at,d,f*9,f*2.4,.8,'wind',.03,1.8);sound(at,d,f*1.3,f*.72,.5,'throat',.03,1.9);};
  const choir=(at,d,f,k=1,bend=1)=>{for(const [m,v] of [[1,.34],[1.006,.3],[.996,.3],[2.003,.13],[3.01,.05]])sound(at,d,f*m,f*m*bend,v*k,'tone',d*.28,1.1);};
  const organ=(at,d,f,k=1)=>{for(const [m,v] of [[.5,.28],[1,.34],[2,.2],[3,.11],[4,.07]])sound(at,d,f*m,f*m,v*k,'tone',.03,.8);};
  const horn=(at,d,f,bend=1,k=1)=>{for(const [m,v] of [[1,.34],[2,.27],[3,.19],[4,.11],[5,.06]])sound(at,d,f*m,f*m*bend,v*k,'tone',.028,.9);};
  const chirp=(at,d,f,g,k=.4)=>sound(at,d,f,g,k,'tone',.004,1.4);
  const flute=(at,d,f,k=1)=>{sound(at,d,f*.985,f,.42*k,'tone',.03,1);sound(at,d,f*2,f*2,.07*k,'tone',.03,1);sound(at,d,f*2.4,f*2.4,.12*k,'wind',.02,1.4);};
  const howl=(at,d,f,g,k=1)=>{sound(at,d,f,g,.44*k,'tone',.05,.9);sound(at,d,f*2.01,g*2.01,.17*k,'tone',.05,1);sound(at,d,f*.996,g*1.006,.22*k,'throat',.06,1);};
  const glass=(at,d,f,k=1)=>{for(const [m,v] of [[1,.36],[1.004,.28],[2.76,.1],[5.4,.04]])sound(at,d,f*m,f*m,v*k,'tone',.05,1.3);};
  const gong=(at,f)=>{for(const [m,v] of [[1,.5],[1.48,.3],[1.97,.24],[2.63,.17],[3.4,.11]])sound(at,.85,f*m*1.015,f*m,v,'tone',.012,1.6);};
  const puff=(at,d,f)=>sound(at,d,f*1.6,f*.7,1,'wind',d*.25,1.6);
  const flap=(at,n,gap,f,k=1)=>{for(let i=0;i<n;i++)sound(at+i*gap,gap*.92,f*(1+.18*(i%2)),f*.45,.8*k,'wind',gap*.2,1.6);};
  // Stick and slip: a run of short resonances that speeds up.
  const creak=(at,d,f)=>{let t=0,i=0;while(t<d){const p=f*(1+.5*t/d+.12*(i%3));sound(at+t,.07,p*1.12,p,.55,'throat',.002,2.2);sound(at+t,.03,p*7,p*4,.35,'wind',.001,2);t+=.052-.03*t/d+rand()*.012;i++;}};
  const water=(at,n,len,f=780)=>{for(let i=0;i<n;i++){const p=f*(.7+1.5*rand());sound(at+rand()*len,.045+rand()*.05,p,p*1.75,.16+.2*rand(),'tone',.004,1.8);}};
  const kit={wind,growl,hit,metal,pluck,bell,spray,crack,rumble,choir,organ,horn,chirp,flute,howl,glass,gong,puff,flap,creak,water};
  if(style){
    // Spread the armies over an octave and a half around a low A.
    const f=110*2**((order.indexOf(id)*13%29-14)/17+order.indexOf(id)*.0015),k=(f/110)**.5;
    motifs[style]({wind:(t,d,a,b)=>wind(t,d,a*k,b*k),growl:(t,d,a,b)=>growl(t,d,a*k,b*k),hit:(t,a)=>hit(t,a*k),
      metal:(t,a,v)=>metal(t,a*k,v),pluck:(t,a)=>pluck(t,a*k),bell:(t,a,v)=>bell(t,a*k,v),spray:(t,n,l,a)=>spray(t,n,l,a*k)},lesson);
    accents[LOOKS[id].m](kit,f);
  }else tracks[id](kit);
  for(const part of score){
    yield* render(...part);
    yield;
  }
  // Two quiet early reflections, normalized with the direct sound.
  for(let j=out.length-1;j>=0;j--)out[j]+=(out[j-853]||0)*.15+(out[j-2139]||0)*.087;
  let peak=.001;
  for(const v of out)peak=Math.max(peak,Math.abs(v));
  // Sustained choirs and horns carry far more energy than a clash at the same
  // peak. Bring them level, so no ability is louder than the rest.
  let power=0;
  for(const v of out)power+=v*v;
  const gain=Math.min(.91/peak,.14/Math.sqrt(power/out.length));
  for(let i=0;i<out.length;i++)out[i]*=gain;
  return buffer;
}
