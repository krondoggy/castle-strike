import {part as put} from './model-parts.js';

const sides=[-1,1],pi=Math.PI,ivory='#fff0bf',silver='#d4edf9',gold='#ffca54',ink='#1b1326';
const staff=(r,c)=>{put(r,'cylinder',c,0,.162,0,.148,2.548,.146);
  for(const y of [-.995,.748,1.318])put(r,'facet',gold,0,y,0,.21,.103,.21);};
function bloom(p,x,y,z,color,size=1){
  for(let j=0;j<5;j++){
    const a=j*2*pi/5;
    put(p,'rock',color,x+Math.sin(a)*.29*size,y+Math.cos(a)*.29*size,z,.361*size,.546*size,.222*size,0,0,-a);
  }
  put(p,'rock',gold,x,y,z+.102,.292*size,.352*size,.26*size);
}
function claws({head:h,armL,armR,handL,handR},{skin,hair,trim,glow,plate,cloth},wolf){
  h.length=0;
  put(h,'sphere',skin,0,.224,-.031,1.276,1.191,1.171);
  put(h,'taper',hair,0,.048,.511,.813,.768,.614,pi/2);
  put(h,'rock',ink,0,.183,.864,.401,.268,.275);
  put(h,'box',ink,0,-.083,.74,.627,.127,.243);
  for(const d of sides){
    const arm=d<0?armL:armR,hand=d<0?handL:handR;
    put(h,wolf?'pyramid':'sphere',plate,d*.451,.661,-.13,.519,wolf?.97:.536,.44,0,0,-d*.354);
    put(h,wolf?'pyramid':'rock',trim,d*.458,.705,.044,.27,wolf?.649:.314,.199,0,0,-d*.354);
    put(h,'rock',ink,d*.253,.277,.457,.428,.265,.264,0,d*.27,d*.361);
    put(h,'box',glow,d*.247,.269,.552,.277,.103,.126,0,d*.22,d*.234);
    put(h,'cone',ivory,d*.211,-.126,.843,.124,.311,.128,0,0,pi);
    for(let i=0;i<3;i++){
      put(h,'fang',hair,d*(.453+.097*i),.112-i*.141,.133-i*.119,.698,.833,.237,-.29,0,d*.333);
      put(arm,wolf?'bolt':'leaf',i===1?glow:trim,d*(.176+i*.133),.305-i*.112,.069-i*.087,.523,.746,.174,0,0,-d*(.79+i*.217));
      put(hand,'fang',wolf?glow:ivory,(i-1)*.188,-.011,.435,.301,wolf?.881:.749,.124,-1.539,-(i-1)*.129);
    }
    put(hand,'facet',plate,0,.015,.061,.733,.412,.704);
    put(hand,'drum',cloth,0,.095,.061,.799,.262,.79);
    put(arm,'armor',cloth,d*.155,.269,-.18,.817,.292,.719,0,0,-d*.32);
    if(!wolf)put(hand,'taper',trim,0,-.111,.036,.744,.145,.716);
  }
}

// Signature shapes replace the stock equipment before joint meshes are
// baked. The throwing axe and ice lance use a separate release pivot.
export const arms={
  bryn({head:h,handR:r,handL:l,plume,pennant},{cloth,plate,trim,glow}){
    put(h,'drum',plate,0,.546,-.084,1.13,.418,1.113);
    put(h,'brow',trim,0,.484,.49,1.011,.413,.081);
    for(const d of sides){
      put(h,'shield',trim,d*.472,.233,.173,.473,.682,.167,0,d*1.147);
      for(let n=0;n<3;n++)put(h,'rock','#9c3f26',d*.438,-.047-.196*n,.124,.328,.403,.309);
    }
    plume.forEach((v,i)=>{v.color=i===0?trim:cloth;v.sy*=1.21;});
    staff(r,'#4a2d1e');
    put(r,'leaf',silver,0,1.687,0,.83,.965,.197);
    put(r,'leaf',glow,0,1.691,.092,.376,.753,.055);
    put(pennant,'sail',gold,0,0,0,1.417,1.183,.093);
    put(pennant,'sail',cloth,0,.012,0,1.397,.913,.139);
    put(pennant,'leaf',ivory,.454,-.124,.08,.566,.517,.041);
    put(l,'shield',trim,0,.079,.211,.864,1.135,.173);
    put(l,'shield',plate,0,.079,.299,.71,.891,.085);
    put(l,'sash',gold,0,.081,.342,.201,.875,.094);
  },
  lucan({head:h,handR:r,handL:l},{plate,fabric,glow}){
    put(h,'cone',fabric,0,.738,-.196,1.271,1.173,1.213,-.461);
    for(const d of sides){
      put(h,'sash',fabric,d*.46,.238,.243,.305,1.047,.553,0,0,d*.173);
      put(h,'box',ivory,d*.213,.616,.401,.681,.134,.241,.166,0,-d*.426);
      put(h,'cone','#f2dfb5',d*.108,-.256,.421,.381,.87,.31,-.197,0,pi+d*.073);
    }
    staff(r,plate);
    put(r,'torus',gold,.27,1.77,0,1.016,1.171,.851);
    put(r,'rock',glow,.288,1.77,.014,.451,.581,.346);
    put(r,'cone',ivory,.704,1.316,0,.219,.706,.253,0,0,pi+.257);
    put(l,'band',gold,0,.409,.128,.566,.593,.477);
    put(l,'rock',glow,0,.409,.133,.351,.396,.362);
  },
  razka({head:h,dart,handL:l},{hair,trim,glow}){
    for(let i=0;i<4;i++)put(h,'pyramid',i%2?hair:'#be1b12',0,.843-i*.094,.221-i*.222,.33,.861,.506,-.43-i*.292);
    put(h,'drum','#a32312',0,.501,0,1.244,.192,1.077);
    for(const d of sides){
      put(h,'band',trim,d*.626,.131,.048,.331,.513,.359,0,d*.278);
      put(h,'cone',ivory,d*.312,.134,.693,.133,.572,.102,.25,0,-d*.216);
    }
    dart.length=0;
    for(const hand of [dart,l]){
      const side=hand===dart?1:-1,yaw=side>0?-.189:pi+.189;
      put(hand,'cylinder','#573126',0,.238,0,.138,1.264,.141);
      put(hand,'axe',silver,0,.796,0,1.247,1.276,.152,0,yaw);
      put(hand,'axe','#591d25',0,.798,0,.973,.843,.193,0,yaw);
      put(hand,'fang',glow,side*.541,.587,.11,.492,1.023,.227,0,yaw,-side*.189);
      put(hand,'rock',trim,0,.821,.019,.379,.381,.285);
    }
  },
  mogran({head:h,body,armL,armR,handL,handR},{plate,skin,glow},spec){
    spec.heavy=true;
    h.length=0;
    put(h,'rock',skin,0,.342,.012,1.51,1.359,1.286);
    put(h,'facet',plate,0,.008,.206,1.189,.591,.983);
    put(h,'bolt',glow,0,.616,.511,.554,.737,.218);
    for(const d of sides){
      put(h,'rock',plate,d*.429,.502,.354,.803,.542,.659,0,d*.22,d*.288);
      put(h,'rock',glow,d*.255,.259,.619,.418,.191,.177,0,d*.127,d*.288);
      put(h,'taper',plate,d*.652,.856,-.194,.452,.827,.452,0,0,-d*.49);
      put(h,'cone',glow,d*.871,1.233,-.185,.314,.461,.314,0,0,-d*.49);
      put(body,'bolt',glow,d*.337,.633,.463,.511,.841,.113,0,0,-d*.273);
      const fist=d<0?handL:handR,arm=d<0?armL:armR;
      put(fist,'rock',skin,0,0,.112,.993,1.136,1.073);
      put(fist,'facet',glow,0,.095,.105,1.031,.137,1.073);
      put(arm,'rock',plate,d*.281,.062,-.037,.771,.761,.862);
    }
  },
  vesper({head:h,body,handR:r,handL:l},{fabric,glow,hair}){
    put(h,'rock',ink,0,.053,.44,.223,.337,.106);
    put(h,'rock',glow,0,.041,.494,.127,.227,.047);
    for(const d of sides){
      const hand=d<0?l:r;
      for(let i=0;i<3;i++){
        put(h,'cone',i===2?glow:hair,d*(.369+i*.146),.475+i*.139,-.501,.416,1.481,.424,-1.25+i*.281,0,-d*.586);
        put(hand,'cone',glow,(i-1)*.121,.074,.34,.112,.579,.101,1.276,0,(i-1)*.271);
      }
      put(body,'fang',fabric,d*.432,-.608,.251,.722,1.528,.175,.413,0,d*.206);
    }
    put(l,'rock',glow,0,.509,.305,.36,.48,.397);
  },
  ossian({head:h,handR:r,handL:l},{plate,glow}){
    put(h,'armor',ivory,0,.119,.282,.932,.722,.706);
    for(const d of sides){
      put(h,'rock',ink,d*.213,.257,.591,.427,.333,.123,0,0,d*.314);
      put(h,'rock',glow,d*.203,.251,.652,.209,.131,.11);
      put(h,'cone',ivory,d*.541,.621,-.096,.302,.927,.307,-.517,0,-d*.853);
      put(l,'fang',ivory,d*.176,.097,.262,.482,.977,.237);
    }
    for(let i=-2;i<=2;i++)put(h,'box',ink,i*.103,-.061,.619,.036,.184,.038);
    put(r,'facet',plate,0,.186,0,.146,.939,.174);
    put(r,'box',ivory,0,.409,.048,.264,.238,1.006);
    put(r,'axe',ivory,0,1.276,.023,1.19,1.919,.239,0,-pi/2);
    put(r,'axe',plate,0,1.276,-.052,.91,1.722,.276,0,-pi/2);
    for(let i=0;i<3;i++)put(r,'fang',glow,0,.805+.383*i,.199,.337,.483,.328,0,pi/2);
  },
  mira({head:h,handR:r,handL:l,cape},{skin,hair,trim}){
    for(const d of sides){
      put(h,'leaf',skin,d*.571,.356,.077,.454,.89,.118,-.36,0,-d*1.138);
      put(h,'rock',hair,d*.353,.549,-.144,.616,.798,.573);
      put(cape,'leaf','#d6f493',d*.94,.221,-.111,1.237,2.079,.106,-.281,0,-d*.721);
      put(cape,'leaf',trim,d*1.036,-.478,-.155,1.128,1.324,.133,0,0,-d*1.857);
    }
    bloom(h,-.377,.697,.273,'#ef77c5',.803);
    staff(r,'#568529');bloom(r,0,1.612,0,trim);
    put(l,'leaf','#bef572',0,.289,.128,.827,.713,.123,0,0,.425);
  },
  rowth(p,c,spec){claws(p,c,false);spec.heavy=true;},
  skadi({head:h,dart,handL:l},{hair,plate,glow}){
    put(h,'drum',plate,0,.523,-.042,1.11,.211,1.114);
    for(let i=0;i<5;i++)put(h,'rock',i===1?gold:hair,.185+i*.055,.932-i*.098,-.292-i*.176,.527-i*.045,.649-i*.038,.529);
    dart.length=0;
    put(dart,'facet',plate,0,.363,0,.139,2.334,.139);
    put(dart,'leaf',silver,0,1.563,0,.895,1.212,.216);
    put(dart,'leaf',glow,0,1.603,.097,.347,.941,.085);
    for(const d of sides){
      put(dart,'leaf',glow,d*.227,1.313,.052,.331,.612,.171,0,0,-d*.644);
      put(h,'leaf',silver,d*.424,.536,.322,.337,.652,.139,0,0,-d*1.214);
    }
    put(l,'drum',silver,0,.015,.132,.795,.174,.799,pi/2);
    put(l,'rock',glow,0,.028,.274,.581,.582,.299);
  },
  fenrik(p,c,spec){claws(p,c,true);spec.heavy=true;},
  ilyra({head:h,handR:r,handL:l,spark},{plate,trim,fabric,glow}){
    put(h,'sphere',fabric,0,.511,-.176,1.276,.913,1.146);
    put(h,'sash',plate,0,.069,.547,.769,.691,.176);
    for(const d of sides){
      put(h,'sash',fabric,d*.478,-.091,.174,.309,1.693,.387,0,0,d*.219);
      put(h,'band',trim,d*.436,.223,.291,.214,.514,.206);
    }
    put(h,'band',trim,0,.873,-.411,1.061,1.061,1.061);
    put(h,'facet',ink,0,.873,-.412,.929,.133,.935,pi/2);
    put(r,'band',gold,0,.602,0,1.016,1.016,1.016,0,0,.481);
    put(r,'sphere',glow,0,.607,0,.717,.717,.717);
    put(r,'rock',ink,0,.608,.18,.64,.64,.526);
    put(l,'leaf',gold,0,.339,.084,.392,.627,.236);
    for(const mote of spark)mote.y-=.898;
  },
  garron({head:h,handR:r,handL:l,flail},{plate,trim,fabric}){
    put(h,'drum',silver,0,.199,0,1.164,.915,1.131);
    put(h,'brow',ink,0,.299,.536,.976,.391,.18);
    put(h,'sash',gold,0,.39,.647,.228,1.18,.136);
    for(const d of sides){
      put(h,'leaf',trim,d*.497,.586,.135,.727,.928,.197,0,0,-d*.73);
      put(h,'rock',ivory,d*.221,.327,.625,.296,.104,.084,0,0,d*.31);
    }
    put(l,'shield',trim,0,.152,.241,1.196,1.442,.181);
    put(l,'shield',plate,0,.152,.363,1.01,1.256,.126);
    put(l,'sash',fabric,0,.151,.457,.289,1.272,.065);
    put(l,'box',ivory,0,.419,.481,.756,.166,.076);
    put(r,'cylinder',trim,0,.262,0,.194,1.322,.189);
    for(let i=0;i<3;i++)put(flail,'band',silver,0,-.146-i*.227,0,.213,.34,.261,0,i*1.346);
    put(flail,'rock',gold,0,-.797,0,.572,.571,.572);
    for(const d of sides){
      put(flail,'pyramid',silver,d*.273,-.803,0,.224,.387,.224,0,0,-d*pi/2);
      put(flail,'pyramid',silver,0,-.803,.273*d,.224,.387,.224,d*pi/2);
    }
  },
};

// Legendary accents follow the same moving joints as the base equipment.
export const emblems={
  bryn(j,{trim}){for(const s of sides)put(j('pennant'),'pinion',trim,0,s*.269,0,1.965,.626,.067);},
  lucan(j,{glow}){put(j('head'),'band',glow,0,.592,-.421,1.897,1.973,1);},
  razka(j,{glow}){for(const s of sides)put(j('head'),'fang',glow,s*.723,.574,-.044,.814,1.231,.159,0,0,pi-s*.648);},
  mogran(j,{glow}){for(const s of sides)put(j(s<0?'armL':'armR'),'cone',glow,s*.391,.498,-.174,.593,1.292,.525,-.412,0,-s*.494);},
  vesper(j,{glow}){for(const s of sides)put(j('head'),'leaf',glow,s*.819,1.026,-.36,.626,1.593,.146,-.777,0,-s*.459);},
  ossian(j,{glow}){for(const s of sides)put(j('handR'),'fang',glow,0,1.793,s*.381,.776,1.058,.179,0,pi/2,s*.371);},
  mira(j,{glow}){for(const s of sides)put(j('head'),'leaf',glow,s*.468,1.208,-.023,.811,1.172,.133,0,0,-s*.51);},
  rowth(j,{glow}){for(const s of sides)put(j('head'),'leaf',glow,s*.692,.969,.023,.948,1.126,.146,0,0,-s*.859);},
  skadi(j,{glow}){for(const s of sides)put(j('dart'),'bolt',glow,s*.369,1.537,0,.628,.968,.127,0,0,-s*.551);},
  fenrik(j,{glow}){for(const s of sides)put(j('head'),'bolt',glow,s*.761,.909,-.147,.877,1.472,.139,0,0,-s*.746);},
  ilyra(j,{glow}){put(j('head'),'band',glow,0,.893,-.436,1.784,1.784,1.047);},
  garron(j,{glow}){put(j('flail'),'band',glow,0,-.787,0,.878,.878,.878,0,0,.712);},
};
