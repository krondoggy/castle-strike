import * as THREE from '../vendor/three.module.js';
import { part as put } from './model-parts.js';
import { alliance } from './look-alliance.js';
import { horde } from './look-horde.js';
import { undead } from './look-undead.js';
import { grove } from './look-grove.js';
import { storm } from './look-storm.js';
import { oath } from './look-oath.js';
import { free } from './look-free.js';

const sculpts={alliance,horde,undead,grove,storm,oath,free};

const sides=[-1,1], dark='#1b1924', ivory='#eee1bd', brass='#d69a48', iron='#778598';
const {PI,sin,cos}=Math;

// A single draw per joint, including inlaid metal and luminous stones.
// The two channels are also read by the software renderer in the unit guide.
export function figureMaterial(){
  const material=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 finish; varying vec2 vFinish;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\n vFinish=finish;');
    shader.fragmentShader='varying vec2 vFinish;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=pow(1.0-clamp(normal.z,0.0,1.0),3.0);
      float glint=pow(max(0.0,dot(normal,normalize(vec3(-0.32,0.52,0.84)))),18.0);
      outgoingLight += vec3(.47,.69,1.)*edge*(.068+.19*vFinish.x);
      outgoingLight += mix(vec3(1.),diffuseColor.rgb,.48)*glint*.86*vFinish.x;
      outgoingLight += diffuseColor.rgb*vFinish.y;
      #include <opaque_fragment>`);
  };
  return material;
}

export function finishFor({plate,trim,glow,cloth}){
  const metals=new Set([trim,iron,brass,'#a8bed0','#df9d43','#ffcc57','#c1d5e0','#566780']);
  return ({kind,color})=>({
    metal:metals.has(color)||kind==='blade'||kind==='axe'?1:color===plate?.58:0,
    light:color===glow?.82:0,
    fabric:color===cloth||kind==='mantle'||kind==='sash',
  });
}

// Raised heraldry for the shield faces and the backs of cloaks. Local +Z
// is the front, so the painted relief on a cloak builds toward -Z.
function crest(parts,c,y,z,size,face=1){
  const {trim,glow,faction}=c;
  function mark(kind,color,x,h,w,l,rz=0,layer=0){
    put(parts,kind,color,x*size,y+h*size,z+face*layer*.022,w*size,l*size,.029,0,0,rz);
  }
  if(faction==='alliance'){
    for(let j=0;j<4;j++)mark('box',trim,0,0,.078,j%2?.68:.89,j*PI/4);
    mark('rock',dark,0,0,.52,.52,0,1);
    mark('rock',trim,0,0,.43,.43,0,2);
    mark('rock',ivory,0,.04,.22,.22,0,3);
  }else if(faction==='storm'){
    mark('bolt',glow,0,0,.86,.91,0,1);
    for(const d of sides)mark('box',trim,d*.36,-d*.16,.076,.42,-.46);
  }else if(faction==='oath'){
    mark('box',trim,0,.035,.12,.85);
    mark('box',trim,0,.13,.64,.122);
    mark('leaf',ivory,0,.12,.47,.38,0,1);
    mark('leaf',glow,0,.12,.24,.22,0,2);
  }else if(faction==='undead'){
    mark('leaf',trim,0,0,.91,.97);
    mark('leaf',dark,0,0,.6,.68,0,1);
    mark('leaf',glow,0,0,.32,.44,0,2);
  }else if(faction==='grove'){
    for(const d of sides)mark('leaf',trim,d*.21,-.04,.57,.68,-d*.83);
    mark('leaf',glow,0,.08,.63,.85,0,1);
  }else{
    for(let i=-1;i<=1;i++)mark('fang',i?ivory:trim,i*.24,.03,.37,i?.62:.89,-.17);
  }
}

function regalia(id,p,c,spec){
  const {trim,plate,cloth,fabric,faction,glow}=c;
  const hero=['paladin','blademaster','deathknight','tor','sylva','iselle'].includes(id);
  const h=p.head,b=p.body;
  const shield=p.handL.some(item=>item.kind==='shield');
  if(shield){
    // Chased rim, dark field and house device.
    const hand=p.handL;
    put(hand,'shield',trim,0,.023,.294,1.034,1.096,.084);
    put(hand,'shield',faction==='oath'?fabric:plate,0,.023,.347,.887,.938,.054);
    put(hand,'sash',cloth,0,-.018,.385,.54,.83,.021);
    for(const d of sides)for(const y of [-.18,.291])
      put(hand,'rock',ivory,d*(y<0?.363:.403),y,.392,.073,.073,.073);
    crest(hand,c,.006,.42,.77);
  }
  if(p.cape){
    const [base,lining]=p.cape;
    base.color=plate;
    lining.color=cloth;
    p.cape.length=2;
    put(p.cape,'mantle',fabric,0,-.031,-.115,base.sx*.48,base.sy*.81,.036);
    crest(p.cape,c,-.45,-.156,hero?.78:.58,-1);
  }
  if(p.plume){
    for(const [i,part] of p.plume.entries()){
      part.color=i<2?cloth:i===2?trim:ivory;
      if(faction==='storm'){part.sy*=.56;part.color=i%2?glow:plate;}
      if(faction==='oath'){part.color=i===1?trim:fabric;part.sy*=1.24;}
    }
  }
  // Overlapping shoulder plates, a team band visible overhead, and dark
  // boots keep the silhouette legible against the pale crossing stones.
  const bare=['monk','ghoul','spore','oak','golem','abomination'].includes(id);
  for(const d of sides){
    const s=d>0?'R':'L',arm=p['arm'+s],shin=p['shin'+s],boot=p['boot'+s];
    if(boot){
      boot[0].color='#3a2c2c';
      put(boot,'armor',bare?'#493535':plate,0,.053,.073,boot[0].sx*1.02,.164,boot[0].sz*.85);
    }
    if(shin&&!bare)put(shin,'shield',plate,0,-.14,.143,.274,.291,.09);
    if(bare){
      put(arm,'cylinder',cloth,0,-.263,0,.428,.146,.459);
      continue;
    }
    const w=spec.heavy?.84:hero||id==='templar'?.758:.591;
    put(arm,'armor',dark,0,-.112,0,w*1.06,.164,w*1.19,0,0,-d*.23);
    put(arm,'armor',trim,0,-.086,0,w*1.076,.098,w*1.215,0,0,-d*.23);
    put(arm,'armor',cloth,0,.18,0,w*.99,.231,w*1.09,0,0,-d*.24);
    put(arm,'armor',hero?trim:plate,0,.235,0,w*.86,.208,w*.93,0,0,-d*.24);
    put(arm,'rock',trim,d*w*.43,.11,.078,.16,.208,.211);
    if(hero||faction==='storm'||faction==='grove'){
      for(let i=0;i<3;i++){
        const fur=faction==='storm';
        put(arm,fur?'cone':'leaf',fur?(i===1?'#b4b6ad':ivory):i===1?trim:fabric,
          d*(.18+.106*i),.29-i*.055,.119-i*.104,.265,.56-i*.051,.202,0,0,-d*(.67+i*.24));
      }
    }
  }
  if(!bare){
    put(b,'armor',dark,0,.879,0,.99,.257,.951);
    put(b,'armor',faction==='horde'?'#a53027':fabric,0,.96,0,1.067,.196,1.027);
    put(b,'rock',trim,0,.887,.527,.284,.27,.119);
    put(b,'rock',ivory,0,.889,.59,.132,.143,.073);
  }
  if(spec.caster&&id!=='reaper'){
    for(const d of sides){
      put(b,'sash',trim,d*.249,-.271,.49,.071,.972,.064,0,0,d*-.092);
      put(b,'sash',plate,d*.43,-.225,.321,.29,.933,.095,0,d*.79,-d*.15);
    }
  }
  if(hero&&id!=='tor'&&id!=='blademaster'){
    for(const d of sides)for(let j=0;j<3;j++)
      put(h,'leaf',j===0?glow:trim,d*(.42+j*.113),.791-j*.124,-.083,.39,.87-j*.074,.132,-.38,0,-d*(.53+j*.193));
  }
}

function faces(id,p,c){
  const {glow,trim,plate,skin,cloth,fabric}=c,h=p.head;
  if(['footman','knight','vigil','crusader','templar','ram'].includes(id)){
    const visor=c.faction==='oath'?fabric:'#25364c';
    put(h,'armor',visor,0,.316,.055,1.108,.296,1.066);
    put(h,'brow',trim,0,.432,.57,.867,.23,.066);
    for(const d of sides){
      put(h,'box',dark,d*.216,.244,.558,.346,.14,.076,0,d*.19,d*.13);
      put(h,'box',glow,d*.181,.24,.601,.188,.038,.04,0,d*.19,d*.13);
      put(h,'shield',plate,d*.384,.019,.403,.315,.515,.155,0,d*.71,0);
      for(let j=0;j<3;j++)put(h,'box',dark,d*(.113+j*.081),-.004,.639-.025*j,.038,.22-j*.033,.047,0,d*.26,0);
    }
    put(h,'leaf',trim,0,.413,.635,.303,.571,.077);
    put(h,'box',trim,0,.772,-.037,.109,.077,.709);
    put(h,'box',trim,0,.663,.398,.116,.086,.399,.69);
    for(const d of sides)for(let j=0;j<3;j++)
      put(h,'rock',ivory,d*.545,.416,-.155+j*.151,.062,.064,.068);
  }
  if(id==='tor'){
    put(h,'armor',plate,0,.604,-.104,1.141,.347,1.061);
    put(h,'armor',trim,0,.493,-.06,1.204,.131,1.09);
    put(h,'bolt',glow,0,.627,.521,.264,.438,.086);
    for(const d of sides){
      put(h,'torus',brass,d*.59,.672,-.108,.92,.925,.96,0,d*1.37,-.36);
      for(let j=0;j<5;j++){
        const a=.18+j*.674;
        put(h,'rock',j===2?trim:iron,d*(.525+j*.06),.684+.311*sin(a),-.081-.349*cos(a),.305,.376,.337,a);
      }
      put(h,'cone',ivory,d*.84,.487,.436,.222,.604,.24,2.499,0,d*.24);
    }
    put(p.handR,'box',plate,0,1.06,0,.803,.779,.764);
    put(p.handR,'bolt',glow,0,1.065,.62,.427,.49,.043);
  }
  if(id==='blademaster'){
    put(h,'sash','#a2291a',0,.494,-.733,.289,1.45,.099,.86,0,.171);
    for(const d of sides)put(h,'cone',ivory,d*.274,.042,.549,.264,.798,.226,2.69,0,d*.301);
  }
  if(['engineer','tor','crag','druid','blademaster','paladin'].includes(id)){
    const hair=({engineer:'#be531e',tor:'#342b33',crag:'#c5c6bc',paladin:'#ab793d'})[id]||'#e0d6be';
    for(let j=-2;j<=2;j++){
      const len=1-.154*Math.abs(j);
      put(h,'cone',j%2?hair:id==='engineer'?'#973a12':id==='tor'?'#50454a':hair,j*.128,-.14,.445,.274,len,.303,2.92,0,j*.096);
      if(Math.abs(j)===1)put(h,'cylinder',trim,j*.126,-.243,.49,.203,.1,.199);
    }
  }
  if(id==='engineer'){
    put(h,'armor','#713d26',0,.626,-.01,1.074,.202,1.049);
    for(const d of sides){
      put(h,'torus',trim,d*.235,.29,.626,.428,.428,.34);
      put(h,'rock',ivory,d*.235-.04,.347,.766,.082,.079,.042);
      put(p.body,'cylinder',brass,d*.421,.951,-.513,.244,.893,.24);
      put(p.body,'cylinder',dark,d*.421,1.356,-.513,.259,.098,.262);
    }
  }
  if(id==='golem'||id==='oak'){
    const stone=id==='golem',b=p.body;
    put(b,'rock',dark,0,.664,.49,.769,.874,.321);
    put(b,stone?'bolt':'leaf',glow,0,.675,.666,.572,.659,.075);
    for(const d of sides){
      put(h,'brow',stone?iron:'#804120',d*.19,.391,.432,.61,.31,.153,0,d*.21,d*.136);
      for(let j=0;j<3;j++){
        const limb=p[d>0?'handR':'handL'];
        put(limb,'rock',stone?'#37445a':'#64371d',d*(j-1)*.184,.021,.444,.243,.592,.29,.27);
        put(b,stone?'bolt':'leaf',stone?glow:'#a9bf4a',d*(.654+j*.14),.867-j*.093,.569,.167,.35,.096,0,d*.53,-d*.51);
      }
    }
  }
  if(id==='monk'||id==='spore'){
    for(const s of ['L','R']){
      const hand=p['hand'+s];
      hand.length=0;
      put(hand,'armor',id==='monk'?fabric:skin,0,0,.06,.419,.456,.451);
      for(const y of [-.1,.064])put(hand,'cylinder',id==='monk'?'#b84139':trim,0,y,.061,.445,.063,.482);
    }
    if(id==='monk'){
      put(h,'leaf',ivory,0,.525,.425,.137,.263,.027);
      put(h,'box',ivory,0,.526,.433,.197,.034,.035);
    }
  }
  if(id==='censor'||id==='reaper'){
    put(h,'sphere',dark,0,.238,.33,.841,.831,.592);
    for(const d of sides)put(h,'leaf',glow,d*.176,.256,.619,.148,.211,.084,0,0,-d*.93);
    if(id==='censor')put(h,'cone',trim,0,.112,.677,.322,.629,.302,2.28);
  }
  if(['grunt','drummer','raider','headhunter','blademaster','ironmaw','tauren'].includes(id)){
    const hair=id==='headhunter'?'#295475':'#8d231d';
    put(h,'armor',id==='ironmaw'?iron:hair,0,.481,-.009,1.18,.158,1.072);
    for(const d of sides){
      put(h,'box','#922820',d*.302,.152,.491,.058,.271,.04,.13,0,-d*.342);
      put(h,'torus',trim,d*.603,.26,.057,.211,.225,.23);
    }
    if(id==='headhunter')for(let j=0;j<5;j++)put(h,'cone',j%2?hair:'#162d44',0,.9,.157-.184*j,.318,1.12,.45,-.6-.183*j);
  }
  if(id==='drummer')for(let j=0;j<7;j++){
    const a=2*PI*j/7;
    put(p.body,'box',brass,.631*cos(a),.266,.885+.618*sin(a),.047,.819,.06,.228,0,.22*cos(a));
  }
  if(id==='ghoul'||id==='abomination'){
    for(let j=-2;j<=2;j++)put(h,'cone',ivory,j*.092,.019,.676,.079,.158,.092,PI);
  }
  if(id==='skeleton'||id==='crag'){
    put(h,'armor',iron,0,.401,-.016,1.314,.113,1.181);
    put(h,'armor',plate,0,.55,-.04,1.1,.358,1.04);
    put(h,'box',trim,0,.531,.486,.12,.35,.056);
  }
  if(['archer','dryad','quarrel','rain','sylva','iselle','abbess'].includes(id)){
    for(const d of sides){
      put(h,'leaf',id==='dryad'||id==='sylva'?glow:trim,d*.426,.465,.324,.226,.566,.096,-.19,0,-d*.51);
      put(h,'rock',trim,d*.465,.066,.349,.097,.169,.115);
    }
  }
}

// Centre the focus on the animated spark joint shared by the caster rigs.
export function customFocus(id,right,{trim,plate,glow,fabric}){
  if(id==='engineer'){
    put(right,'cylinder',iron,0,1.415,0,.366,.343,.377);
    put(right,'torus',brass,0,1.72,0,.741,.741,.821);
    for(let j=0;j<8;j++){
      const a=j*PI/4;
      put(right,'box',brass,.391*cos(a),1.72+.391*sin(a),0,.172,.127,.15,0,0,a);
    }
    put(right,'rock',glow,0,1.72,0,.433,.467,.424);
  }else if(id==='censor'){
    put(right,'armor',glow,0,1.72,0,.437,.544,.422);
    for(const y of [1.43,1.985])put(right,'armor',trim,0,y,0,.598,.148,.599);
    for(const d of sides)put(right,'box',dark,d*.161,1.717,.145,.063,.593,.064);
    put(right,'cone',plate,0,2.115,0,.55,.24,.552);
  }else if(id==='necromancer'||id==='shaman'){
    put(right,'rock',ivory,0,1.699,0,.739,.735,.55);
    put(right,'armor',ivory,0,1.469,.084,.404,.263,.342);
    for(const d of sides){
      put(right,'rock',dark,d*.122,1.706,.229,.23,.19,.132);
      put(right,'rock',id==='shaman'?'#ff5419':glow,d*.122,1.705,.29,.115,.092,.059);
      put(right,'cone',id==='shaman'?ivory:plate,d*.351,1.94,0,.262,.711,.214,-.23,0,-d*.44);
    }
  }else if(id==='stormseer'||id==='rain'){
    put(right,id==='rain'?'leaf':'bolt',glow,0,1.75,0,.715,1.09,.228);
    for(const d of sides)put(right,'rock',trim,d*.209,1.444,0,.18,.565,.241,0,0,-d*.64);
  }else if(id==='druid'||id==='sylva'){
    for(const d of sides)for(let j=0;j<3;j++){
      put(right,'leaf',j===1?trim:fabric,d*(.179+j*.069),1.466+j*.171,0,.324,.667,.159,0,0,-d*(.94-j*.46));
    }
    put(right,'rock',glow,0,1.77,0,.381,.655,.398);
  }else return false;
  return true;
}

function tack(id,p,c){
  const {trim,plate,cloth,glow,fabric}=c;
  const animal=id==='nightcat'||id==='briarhide';
  const ram=id==='ram';
  for(const d of sides){
    put(p.horse,'sash',trim,d*.623,1.034,-.287,1.031,.81,.072,0,d*PI/2);
    put(p.horse,'sash',cloth,d*.666,1.055,-.287,.895,.708,.058,0,d*PI/2);
    put(p.horse,'leaf',plate,d*.707,1.014,-.287,.748,.612,.056,0,d*PI/2);
    put(p.horse,'leaf',trim,d*.743,1.014,-.287,.348,.36,.038,0,d*PI/2);
    if(animal){
      for(let i=0;i<3;i++)put(p.beast,'fang',id==='nightcat'?'#4f9b8f':'#c48746',
        d*.328,.35-i*.079,.372+i*.197,.27,.468,.075,0,d*1.11,-d*.47);
      put(p.beast,'rock',glow,d*.347,.395,.904,.15,.077,.102);
    }else{
      put(p.beast,'box',plate,d*.317,.651,.632,.135,.159,.78,-.43,d*.117,0);
      put(p.beast,'box',trim,d*.286,.635,1.055,.143,.223,.127);
      if(ram)for(let j=0;j<6;j++){
        const t=j*PI/3;
        put(p.beast,'rock',j%2?ivory:'#b9a186',d*.568,.78+.311*cos(t),.56+.323*sin(t),.311,.357,.365);
      }
    }
  }
  if(!animal){
    const y=id==='raider'?.55:1.082;
    put(p.beast,'brow',fabric,0,y,.809,.781,.48,.175);
    put(p.beast,'leaf',trim,0,y,.923,.296,.549,.146);
    put(p.beast,'rock',glow,0,y,.999,.111,.169,.085);
  }
}

function wings(id,p,c){
  const colors={
    gryphon:['#683726','#a86431','#efe0bb'],owl:['#836345','#c69c62','#f2e8cb'],
    roc:['#182b4a','#275480','#7cdcff'],seraph:['#9b5730','#e3ba6d','#fff6da'],
    wyvern:['#3d1f24','#892e22','#c58836'],frostwyrm:['#233557','#477299','#a6edff'],
  }[id];
  const dragon=id==='wyvern'||id==='frostwyrm';
  for(const d of sides){
    const s=d>0?'R':'L',wing=p['wing'+s],fan=p['fan'+s];
    let j=0;
    for(const part of fan)if(part.kind==='pinion'){
      part.color=colors[j%2?1:2];
      part.sx*=1-.054*j++;
      part.rz-=.083*j;
    }
    for(const part of wing)if(part.kind==='pinion')part.color=colors[1];
    for(let i=0;i<4;i++){
      put(fan,'pinion',colors[0],0,.126-i*.036,.283-i*.155,1.156-i*.115,.82,.088,PI/2,0,-i*.16);
      put(wing,'pinion',i===0?c.cloth:colors[i%2],.016,.104-i*.035,.426-i*.148,1.43,.952,.088,PI/2,0,-i*.13);
    }
    if(dragon)for(let i=0;i<3;i++)
      put(p.head,'cone',ivory,d*.391,.52-i*.135,-.26,.185,1.32-i*.16,.21,-1.073-i*.24,0,-d*.34);
    if(id==='seraph'){
      put(p.head,'leaf',c.trim,d*.431,.698,-.532,.361,.89,.12,0,0,-d*.61);
      put(p.head,'box',dark,d*.18,.604,-.386,.166,.061,.041,0,0,d*.13);
    }
  }
}

function siege(id,p,c){
  for(const d of sides){
    const s=d>0?'R':'L';
    for(const axle of ['F','B']){
      const wheel=p['wheel'+s+axle];
      put(wheel,'cylinder',c.trim,d*.198,0,0,.624,.061,.624,0,0,PI/2);
      put(wheel,'cylinder',dark,d*.239,0,0,.457,.059,.457,0,0,PI/2);
      put(wheel,'rock',c.glow,d*.303,0,0,.145,.237,.237);
    }
    put(p.body,'sash',c.cloth,d*.96,.437,0,.843,.861,.091,0,d*PI/2);
    put(p.body,'leaf',c.trim,d*1.03,.427,0,.652,.533,.062,0,d*PI/2);
    if(id==='briarshot')for(let j=0;j<5;j++)
      put(p.body,'leaf',j%2?c.fabric:c.trim,d*.81,.844,-.85+j*.4,.48,.84,.137,-.65,0,-d*.44);
    if(id==='belfry')put(p.body,'sash',c.fabric,d*.813,1.97,.318,.547,1.21,.085);
    if(id==='graveengine')for(let j=0;j<3;j++)
      put(p.body,'fang',ivory,d*.91,.816,-.64+j*.62,.47,.99,.134,0,d*PI/2);
  }
  crest(p.body,c,.485,1.53,.663);
}

export function dressUnit(id,chunks,colors,spec){
  const p=Object.fromEntries(chunks.map(chunk=>[chunk.name,chunk.parts]));
  if(p.horse)tack(id,p,colors);
  if(p.wingL)wings(id,p,colors);
  if(p.weapon)siege(id,p,colors);
  if(p.armR){
    regalia(id,p,colors,spec);
    faces(id,p,colors);
  }
  if(spec.type==='spider'){
    for(const d of sides)for(let j=0;j<4;j++){
      const leg=p['leg'+(d>0?'R':'L')+j];
      put(leg,'cone',colors.trim,d*.89,.659,0,.184,.57,.223,0,0,-d*.47);
      put(leg,'rock',colors.glow,d*.939,.519,.116,.157,.136,.124);
    }
    put(p.body,'armor',colors.cloth,0,.624,-.587,1.562,.331,1.751);
  }
  // Shape each recruit once, before the full and distant meshes are baked.
  sculpts[colors.faction](id,p,colors,spec);
}
