import {part as put} from './model-parts.js';
import {arms,emblems} from './champion-arms.js';

const sides=[-1,1], PI=Math.PI;
const ink='#181424',bone='#fff0cb',silver='#d4edf9',gold='#ffca54',hide='#632e28';
// The rig describes the attack motion. Every head, weapon and mantle is
// sculpted in local joint space, including the ornaments earned on sorties.
const design=(faction,rig,plate,fabric,trim,glow,skin,hair,device,scale=1.13)=>({
  faction,rig,plate,fabric,trim,glow,skin,hair,device,scale,clan:faction==='horde',veil:faction==='undead',
});
export const championDesigns={
  aurelia:design('alliance','archer','#77421c','#aa2e22',gold,'#fff183','#e7a875','#ffd56b','leaf'),
  cassian:design('alliance','paladin','#2a445f','#24384e','#bed3e6','#fff183','#a56c41','#623520','shield',1.2),
  varka:design('horde','shaman','#612535','#b84824','#ff9932','#ff671f','#8eae5d','#ffe5b0','fang'),
  drogan:design('horde','paladin','#421e27','#97281e','#d7803d','#ffa329','#8c9d45','#2c171a','axe',1.22),
  nyxara:design('undead','mage','#352d6c','#35204f','#a3c5fb','#64edff','#6580ac','#bddffa','leaf'),
  vargul:design('undead','blademaster','#3c253e','#861939','#c09781','#ff2355','#d4c7be','#46223a','fang',1.18),
  faelan:design('grove','paladin','#4e3927','#28653a','#cda35c','#98ff8b','#b4814d','#85a541','leaf',1.2),
  linnet:design('grove','archer','#192e3d','#3a7356','#9fc069','#ccff4d','#b985ac','#892456','fang',1.1),
  astrid:design('storm','archer','#33466e','#244457','#e99a53','#64edff','#80a1d2','#fff6dc','bolt'),
  orrin:design('storm','paladin','#243752','#283149','#c88e56','#64edff','#6b8ab9','#d39261','bolt',1.19),
  sera:design('oath','blademaster','#862737','#bd4328',gold,'#ff639b','#b06841','#391a28','blade',1.12),
  cael:design('oath','priest','#d2b793','#951a39',gold,'#fff183','#804b33','#eadfc8','shield'),
  bryn:design('alliance','spearman','#456084','#15519a',gold,'#b4f5ff','#9f6245','#631c26','sail',1.13),
  lucan:design('alliance','priest','#ab5722','#e59927',bone,'#fff183','#633323','#e6bf90','leaf',1.1),
  razka:design('horde','headhunter','#502436','#a51827','#d38c3e','#ffb72e','#96ac4c','#ef6730','axe',1.12),
  mogran:design('horde','paladin','#292734','#44313c','#bc5235','#ff671f','#483e48','#191320','rock',1.24),
  vesper:design('undead','banshee','#312247','#4c2676','#cc80ff','#ec9cff','#946abe','#573479','fang',1.06),
  ossian:design('undead','blademaster','#43405d','#38234a',bone,'#62ffd2','#eaddbd','#81345b','blade',1.17),
  mira:design('grove','priest','#286347','#76b545','#ffc4df','#ffd0ed','#d7956b','#fff2db','leaf',1.06),
  rowth:design('grove','ironmaw','#49311e','#573526','#d29a59','#bcfd75','#894620','#572d1b','fang',1.18),
  skadi:design('storm','headhunter','#2d5272','#36618e',silver,'#64edff','#78a7c1','#111b44','leaf',1.12),
  fenrik:design('storm','ironmaw','#283247','#384570','#b1c3de','#64edff','#7a8196','#ddd7cd','bolt',1.12),
  ilyra:design('oath','mage','#4d145e','#642891',gold,'#f984ff','#a76342','#301336','leaf',1.1),
  garron:design('oath','paladin','#8596ad','#88142f',gold,'#fff183','#c99366','#673025','shield',1.15),
};

function visage(id,h,{faction,skin,trim,plate,hair,glow,fabric}){
  const orc=faction==='horde'&&id!=='mogran';
  const mask=['cassian','faelan','vargul','garron','ossian','mogran','rowth','fenrik'].includes(id);
  const width=orc?1.19:mask?1.08:.99;
  put(h,'sphere',mask?plate:skin,0,.24,.012,width,1,.96);
  put(h,'facet',mask?plate:skin,0,.056,.101,width*.8,.53,.76);
  if(!mask)put(h,'sphere',hair,0,.48,-.18,width*1.08,.77,.98);
  if(orc){
    put(h,'armor',skin,0,-.049,.342,.911,.41,.58);
    put(h,'box',ink,0,.03,.63,.68,.071,.045);
  }else if(mask){
    put(h,'drum',trim,0,.506,0,1.12,.12,1.048);
    put(h,'sash',trim,0,.21,.55,.155,.807,.097);
  }else{
    put(h,'rock',skin,0,.149,.485,.149,.19,.149);
    put(h,'box',hide,0,.013,.469,.173,.042,.048);
  }
  for(const d of sides){
    put(h,'rock',ink,d*.205,.254,.436,.402,.201,.177,0,d*.257,d*.232);
    put(h,'box',glow,d*.18,.25,.524,.211,.071,.057,0,d*.27,d*.173);
    put(h,'rock',mask?trim:hair,d*.222,.401,.415,.484,.161,.19,0,d*.227,d*.32);
    if(orc){
      put(h,'cone',bone,d*.331,.119,.607,.174,.496,.156,.25,0,-d*.171);
      put(h,'cone',skin,d*.632,.325,-.05,.28,.725,.24,-.53,0,-d*.949);
    }else if(mask){
      put(h,'shield',id==='vargul'?skin:trim,d*.364,.03,.345,.263,.56,.137,0,d*.69);
    }else{
      put(h,'sash',hair,d*.429,.159,.103,.266,1.048,.47,0,0,d*.127);
      put(h,'cone',hair,d*.399,-.18,-.229,.45,1.306,.48,.388,0,PI+d*.15);
    }
  }
  switch(id){
    case 'aurelia':
      put(h,'band',gold,0,.41,-.41,1.42,1.42,1);
      for(const d of sides)put(h,'leaf',bone,d*.438,.553,.217,.56,.971,.144,-.27,0,-d*.742);
      break;
    case 'cassian':
      put(h,'armor',plate,0,.579,0,1.036,.34,.985);
      for(let n=0;n<5;n++)put(h,'box',n%2?gold:'#cc361a',0,.886-n*.062,.173-n*.18,.274,.525,.22,-n*.23);
      for(let n=-2;n<=2;n++)put(h,'box',ink,n*.092,.027,.499,.039,.189,.126);
      break;
    case 'varka':
      for(const d of sides){
        put(h,'taper',bone,d*.624,.62,-.1,.331,.68,.34,0,0,-d*.992);
        put(h,'cone',glow,d*.91,.941,-.08,.242,.643,.253,0,0,-d*.22);
      }
      put(h,'leaf',fabric,0,.571,.43,.822,1.006,.206);
      break;
    case 'drogan':
      put(h,'drum',plate,0,.598,-.037,1.221,.518,1.115);
      put(h,'brow',trim,0,.518,.48,1.154,.369,.146);
      for(const d of sides)put(h,'pyramid',trim,d*.424,.89,0,.352,.583,.331,0,0,-d*.56);
      break;
    case 'nyxara':
      for(let i=-2;i<=2;i++)put(h,'leaf',i%2?trim:glow,i*.238,.883-.063*Math.abs(i),.093,.593,1.213-.115*Math.abs(i),.317,-.362,0,-i*.419);
      put(h,'brow',plate,0,.52,.473,.99,.277,.131);
      break;
    case 'vargul':
      put(h,'armor',skin,0,.019,.307,.722,.397,.411);
      for(const d of sides){
        put(h,'fang',bone,d*.172,-.068,.511,.304,.456,.134);
        put(h,'fang',glow,d*.463,.709,-.068,.641,1.015,.26,0,0,PI-d*.38);
      }
      break;
    case 'faelan':
      put(h,'sash',hair,0,-.111,.412,.55,.689,.267);
      for(const d of sides){
        put(h,'taper',trim,d*.671,.552,0,.293,1.005,.31,0,0,-d*.959);
        for(let n=0;n<3;n++)put(h,'cone',bone,d*(.676+.242*n),.933+n*.052,0,.19,.663-n*.051,.19,0,0,-d*(.069+.416*n));
      }
      break;
    case 'linnet':
      put(h,'cone',fabric,0,.698,-.31,1.124,1.012,.981,-.731);
      put(h,'sash',plate,0,.097,.493,.734,.57,.161);
      for(const d of sides)put(h,'leaf',skin,d*.493,.331,0,.41,.966,.148,-.18,0,-d*.938);
      break;
    case 'astrid':
      put(h,'drum',trim,0,.51,0,1.122,.143,1.09);
      for(const d of sides)put(h,'bolt',glow,d*.512,.659,.126,.659,.944,.154,0,0,-d*.62);
      for(let i=0;i<4;i++)put(h,'rock',hair,.298,.862-i*.227,-.292-i*.156,.53-i*.06,.61,.471);
      break;
    case 'orrin':
      put(h,'drum',plate,0,.626,0,1.155,.435,1.11);
      for(const d of sides){
        put(h,'band',trim,d*.546,.526,-.132,.717,.712,.717,0,d*.58);
        put(h,'taper',hair,d*.181,-.18,.461,.474,.617,.412,0,0,PI+d*.178);
        put(h,'cylinder',trim,d*.14,-.36,.463,.289,.112,.299);
      }
      break;
    case 'sera':
      put(h,'sphere',hair,0,.861,-.52,.627,.683,.66);
      for(const d of sides)for(let n=0;n<2;n++)put(h,'leaf',n?bone:gold,d*(.431+n*.151),.83-n*.156,.097,.438,.879,.148,-.27,0,-d*(.274+n*.45));
      break;
    case 'cael':
      put(h,'taper',bone,0,.772,0,1.003,.76,1.029);
      put(h,'drum',trim,0,.561,0,1.121,.134,1.115);
      put(h,'drum',fabric,0,.271,.006,1.066,.168,1.14);
      put(h,'leaf',gold,0,.896,.422,.519,.661,.1);
      break;
  }
  put(h,'rock',glow,0,.529,.532,.179,.279,.125);
}

function bow(id,p,{trim,glow,plate}){
  // Match the animated drawstring tips at (+/-0.851, -0.315).
  for(const d of sides){
    put(p.handL,'box',trim,0,.34*d,.039,.144,.77,.172,-.354*d);
    put(p.handL,'box',plate,0,.727*d,-.198,.176,.399,.164,-.954*d);
    if(id==='astrid')put(p.handL,'bolt',glow,0,.618*d,.133,.508,.757,.136,0,PI/2,d*.31);
    else for(let j=0;j<2;j++)put(p.handL,id==='linnet'?'fang':'leaf',j?glow:trim,0,(.459+.238*j)*d,.16-j*.11,.43,.594,.13,0,PI/2,d*.754);
  }
  for(const name of ['arrow','upperString','lowerString'])for(const piece of p[name])piece.color=glow;
}

function focus(id,r,l,{plate,trim,glow}){
  put(r,'cylinder',plate,0,.266,0,.122,2.386,.127);
  for(const y of [-.799,.92,1.36])put(r,'drum',trim,0,y,0,.224,.152,.216);
  if(id==='varka'){
    put(r,'taper',trim,0,1.335,0,.722,.361,.706,0,0,PI);
    for(let n=-1;n<=1;n++)put(r,'cone',n?glow:'#ffcc46',n*.21,1.768,0,.345,n?.734:1.055,.338,0,0,-n*.327);
    put(l,'rock',glow,0,.424,.098,.486,.686,.486);
  }else if(id==='nyxara'){
    for(let n=0;n<6;n++){
      const a=n*PI/3;
      put(r,'leaf',n%2?glow:trim,.308*Math.sin(a),1.72+.308*Math.cos(a),0,.391,.689,.142,0,0,-a);
    }
    put(r,'rock',bone,0,1.72,0,.427,.475,.42);
    put(l,'leaf',glow,0,.47,0,.531,.843,.301);
  }else{
    put(r,'torus',gold,0,1.67,0,.971,.971,.971);
    put(r,'leaf',glow,0,1.67,0,.791,.848,.242);
    put(r,'leaf',plate,0,1.67,.149,.341,.436,.083,0,0,PI/2);
    put(l,'box','#85173a',0,.129,.113,.719,.236,.472,-.283);
    put(l,'box',bone,0,.192,.116,.678,.151,.482,-.283);
  }
}

function melee(id,r,l,{trim,plate,glow,cloth},spec){
  put(r,'cylinder',hide,0,.247,0,.141,1.343,.147);
  put(r,'rock',trim,0,-.302,0,.23,.402,.247);
  if(id==='sera'){
    for(const [hand,n] of [[r,1],[l,.654]]){
      put(hand,'box',gold,0,.219,0,.243,.112,.846);
      put(hand,'blade',bone,0,.261,0,1.354,1.994*n,3.05,0,-PI/2);
      put(hand,'blade',glow,.025,.261,0,.487,1.726*n,3.635,0,-PI/2);
      put(hand,'band',gold,0,.044,.089,.542,.528,.476,0,PI/2);
    }
    return;
  }
  if(id==='vargul'||id==='drogan'){
    for(const d of id==='drogan'?[1]:sides){
      put(r,'axe',id==='drogan'?silver:glow,0,.975,d*.215,1.254,1.298,.175,0,-d*PI/2);
      put(r,'axe',plate,0,.975,d*.154,1.015,1.064,.22,0,-d*PI/2);
      if(id==='vargul')put(l,'fang',bone,d*.134,.013,.38,.24,.712,.126,-1.391);
    }
    put(r,'rock',trim,0,.969,0,.369,.537,.467);
    if(id==='vargul')return;
    put(l,'box',plate,0,.1,.272,1.074,1.73,.297);
    for(const d of sides){
      put(l,'box',trim,d*.505,.1,.353,.133,1.743,.253);
      put(l,'fang',bone,d*.279,.53,.484,.328,.691,.195,0,0,PI);
    }
    put(l,'brow',cloth,0,.151,.441,.985,.631,.131);
    put(l,'sash',trim,0,-.261,.44,.277,.892,.125);
    spec.hasShield=true;
  }else if(id==='faelan'){
    for(const d of sides){
      put(r,'leaf',d>0?trim:glow,0,1.187,.279*d,.934,1.284,.253,0,PI/2,d*.381);
      put(l,'leaf',d>0?trim:plate,d*.234,.171,.228,.968,1.559,.137,0,0,-d*.251);
    }
    put(r,'rock',plate,0,1.123,0,.438,.731,.43);
    put(l,'leaf',glow,0,.183,.291,.921,1.193,.133);
    spec.hasShield=true;
  }else{
    if(id==='cassian'){
      put(r,'facet',trim,0,.997,0,.637,.771,.669);
      for(let j=0;j<6;j++){
        const a=j*PI/3;
        put(r,'pyramid',plate,.341*Math.sin(a),.997,.341*Math.cos(a),.342,.43,.445,PI/2,a);
      }
      put(r,'cone',gold,0,1.507,0,.417,.691,.437);
      put(l,'drum',trim,0,0,.229,.876,.17,.876,PI/2);
    }else{
      put(r,'box',plate,0,1.075,0,.761,.727,1.386);
      for(const d of sides){
        put(r,'box',trim,0,1.075,d*.551,.821,.792,.177);
        put(r,'bolt',glow,d*.396,1.07,0,.716,.561,.094,0,PI/2);
      }
      put(l,'shield',trim,0,.089,.27,1.12,1.338,.212);
      put(l,'shield',plate,0,.089,.39,.961,1.11,.146);
      put(l,'bolt',glow,0,.089,.493,.822,.967,.087);
    }
    spec.hasShield=true;
  }
}

export function dressChampion(id,chunks,c,spec){
  const p=Object.fromEntries(chunks.map(chunk=>[chunk.name,chunk.parts]));
  const {glow,trim,cloth,plate,fabric,device,scale}=c;
  visage(id,p.head,c);
  spec.scale=scale;
  spec.height=(id==='nyxara'||id==='faelan'?3.55:3.29)*scale;
  if(arms[id])arms[id](p,c,spec);
  else if(c.rig==='archer'){spec.championBow=true;bow(id,p,c);}
  else if(spec.caster)focus(id,p.handR,p.handL,c);
  else melee(id,p.handR,p.handL,c,spec);
  // Keep the player dye visible from overhead, even behind a tower shield.
  for(const d of sides){
    const arm=d<0?p.armL:p.armR;
    put(arm,'armor',cloth,0,.197,0,.791,.261,.846,0,0,-d*.219);
    put(arm,'rock',trim,0,.258,.12,.391,.367,.518);
    if(c.faction==='horde'||c.faction==='undead')put(arm,'cone',bone,d*.238,.244,.134,.235,.64,.231,0,0,-d*.717);
    put(p.cape,'sash',trim,d*.506,-.61,-.103,.133,1.227,.066,0,0,d*.063);
    put(p.body,'box',plate,d*.31,.501,.414,.133,.64,.077,0,0,d*.244);
  }
  put(p.cape,'mantle',fabric,0,-.087,-.117,.584,1.045,.072);
  put(p.cape,device,glow,0,-.469,-.19,.83,.643,.091);
}

// Two upgrades, reusing the original leg, torso and weapon joints. The
// motif reappears in the shoulder plates, then becomes a radiant backpiece.
function crown(id,joint,legend){
  const {trim,glow,device,faction,rig}=championDesigns[id];
  const head=joint('head'),cape=joint('cape'),hand=joint(rig==='archer'?'handL':'handR');
  const metal=legend?faction==='undead'||faction==='storm'?silver:gold:silver;
  put(head,'drum',metal,0,.467,0,1.278,.136,1.237);
  put(head,'leaf',glow,0,.659,.543,.626,.724,.14);
  for(const d of sides){
    const arm=joint(d===1?'armR':'armL');
    put(arm,'brow',metal,0,.027,.401,.773,.49,.112,0,d*.28,-d*.21);
    put(arm,'rock',glow,d*.189,.292,.281,.336,.388,.291);
    put(head,device,metal,d*.509,.741,.271,device==='blade'?1.03:.628,.837,.169,0,0,-d*.531);
    put(cape,'sash',metal,d*.341,-.759,-.183,.148,1.448,.093);
    if(legend){
      for(let n=0;n<3;n++){
        const kind=faction==='storm'?'bolt':faction==='undead'||faction==='horde'?'fang':'leaf';
        put(cape,kind,n===1?glow:metal,d*(.703+.177*n),.359-n*.191,-.422,
          .679,1.45,.211,-.441,0,-d*(.611+n*.32));
      }
      put(head,'rock',glow,d*.443,.826,.433,.341,.507,.182,0,0,-d*.271);
    }
  }
  const focus=rig==='archer'?.363:['mage','shaman','priest'].includes(rig)?1.126:.769;
  put(hand,'band',metal,0,focus,0,.627,.604,.525,0,PI/2);
  if(legend){
    if(emblems[id])emblems[id](joint,championDesigns[id]);
    if(id==='aurelia'||id==='cael'){
      put(head,'band',trim,0,.657,-.473,1.968,1.968,1.311,-.299);
      put(head,'leaf',glow,0,1.47,-.631,.694,.833,.192,-.299);
    }
    for(const d of sides){
      switch(id){
        case 'cassian':
          put(head,'axe',gold,d*.608,1.11,-.08,.78,.811,.249,-.12,d<0?PI:0,-d*.416);
          put(hand,'rock',glow,d*.334,1,.06,.329,.534,.312);
          break;
        case 'varka':
          for(let j=0;j<3;j++)put(head,'cone',j===1?gold:glow,d*(.158+j*.257),1.19-.084*j,-.224,.538,1.118,.405,-.416,0,-d*(.161+.24*j));
          break;
        case 'drogan':
          put(head,'cone',bone,d*.826,.894,-.199,.581,1.284,.517,-.447,0,-d*.486);
          put(joint('handL'),'fang',gold,d*.417,.782,.353,.763,1.09,.27,0,0,PI-d*.192);
          break;
        case 'nyxara':
          put(head,'leaf',silver,d*.738,1.204,-.062,.692,1.231,.261,-.199,0,-d*.678);
          put(head,'rock',glow,d*.313,1.536,-.258,.29,.503,.249);
          break;
        case 'vargul':
          put(head,'taper',trim,d*.713,.837,-.268,.473,.869,.47,-.255,0,-d*.925);
          put(head,'cone',glow,d*1.065,1.371,-.259,.415,.987,.293,0,0,-d*.064);
          break;
        case 'faelan':
          put(head,'taper',gold,d*1.126,1.23,.033,.338,.879,.369,-.22,0,d*.318);
          put(head,'leaf',glow,d*.892,1.41,.094,.677,.877,.19,0,0,d*.751);
          break;
        case 'linnet':
          put(head,'leaf',trim,d*.518,1.052,-.193,1.129,1.453,.162,-.388,0,-d*.864);
          put(head,'leaf',glow,d*.767,1.161,-.035,.473,.936,.119,-.381,0,-d*.862);
          break;
        case 'astrid':
          put(head,'bolt',glow,d*.881,.875,-.193,1.172,1.397,.184,0,0,-d*.353);
          put(hand,'bolt',silver,d*.083,.816*d,-.123,.496,.53,.114,0,PI/2);
          break;
        case 'orrin':
          put(head,'band',trim,d*.783,.852,-.183,1.178,1.291,1.334,0,d*.36);
          put(head,'bolt',glow,d*.747,1.106,-.106,.583,.88,.162);
          break;
        case 'sera':
          put(head,'blade',bone,d*.553,.591,-.136,1.126,1.232,3.657,0,0,-d*.377);
          put(head,'leaf',glow,d*.776,1.157,-.023,.368,.98,.162,0,0,-d*.379);
          break;
      }
    }
  }
}
export const championCrowns=Object.fromEntries(Object.keys(championDesigns).map(id=>
  [id,(joint,legend)=>crown(id,joint,legend)]));
