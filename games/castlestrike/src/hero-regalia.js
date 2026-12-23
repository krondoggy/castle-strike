import { part as put } from './model-parts.js';
import { championCrowns } from './champion-figures.js';

const gold='#ffca54',silver='#d4edf9',ivory='#fff0bf',dark='#272338';
const sun='#fff183',ember='#ff671f',mist='#62ffd2',bloom='#ffd0ed',lightning='#64edff',rose='#ff639b';
const gems=new Set([sun,ember,mist,bloom,lightning,rose]);
export function heroFinish(base){
  return p=>{
    const f=base(p);
    if(gems.has(p.color))f.light=.63;
    if(p.color===gold||p.color===silver)f.metal=1;
    return f;
  };
}
const sides=[-1,1],{sin,cos,PI}=Math;
// Inlaid swords are viewed from either side as the wielder swings.
function sword(hand,edge,core,broad){
  let first=true;
  for(const a of hand)if(a.kind==='blade'){
    a.color=first?edge:core;
    a.sx=broad*(first?1:.52);
    a.sy=first?2.16:1.87;
    a.sz=first?3.6:4.35;
    a.x=first?.079:.098;
    first=false;
  }
  put(hand,'rock',core,0,.253,0,.44,.53,.4);
}

// Aldric's winged diadem becomes a sunburst, echoed in the hammer head.
function aldric(joint,legend,compact){
  const h=joint('head'),r=joint('handR'),l=joint('handL');
  const white='#fff9e5',azure='#11449d';
  put(h,'drum',gold,0,.599,-.011,1.23,.23,1.128);
  put(h,'leaf',gold,0,.94,.467,.633,1.029,.171);
  put(h,'leaf',sun,0,.925,.565,.344,.74,.11);
  for(const s of sides){
    for(let j=0;j<3;j++){
      put(h,'leaf',j===1?white:gold,s*(.671+j*.061),.968-.163*j,.049,.607,1.09-.132*j,.223,-.3,s*.28,-s*(.52+j*.28));
    }
    put(l,'leaf',white,s*.51,.269,.263,.37,1.048,.171,.15,s*.2,-s*.507);
  }
  // A four-point sun sits on both striking faces.
  r.splice(2);
  put(r,'facet',legend?white:azure,0,1.075,0,.953,1.285,.986,PI/2);
  for(const s of sides){
    put(r,'facet',gold,0,1.075,s*.56,1.13,.222,1.146,PI/2);
    put(r,'facet',azure,0,1.075,s*.68,.866,.096,.868,PI/2);
    put(r,'leaf',sun,0,1.075,s*.741,.872,.766,.091);
    put(r,'leaf',sun,0,1.075,s*.741,.681,.71,.084,0,0,PI/2);
    put(r,'band',gold,s*.43,1.075,0,.744,.744,.718,0,PI/2);
    put(r,'rock',sun,s*.47,1.075,0,.29,.564,.57);
  }
  if(!legend)return;
  const cape=joint('cape');
  put(h,'torus',sun,0,.611,-.637,2.06,2.06,1.34);
  for(let j=-4;j<=4;j++){
    const a=j*.394;
    put(h,'pyramid',j%2?sun:gold,1.191*sin(a),.611+1.191*cos(a),-.639,.286,j%2?.44:.731,.264,0,0,-a);
  }
  for(const s of sides)for(let j=0;j<(compact?3:5);j++){
    const tilt=s*(.65+j*.219);
    put(cape,'leaf',j%2?ivory:white,s*(1.036-j*.018),.721-j*.226,-.149,.89,2.211-.138*j,.264,-.17,s*.48,-tilt);
    if(!compact)put(cape,'leaf',gold,s*(.936-j*.018),.622-j*.226,.011,.23,1.677-.126*j,.088,-.17,s*.48,-tilt);
  }
  put(r,'pyramid',gold,0,1.74,0,.532,.636,.476);
}

// Korr's blade grows a serrated hot edge. His back carries a pair of
// captured war standards with a split, flame-shaped swallowtail.
function korr(joint,legend,compact){
  const h=joint('head'),r=joint('handR'),l=joint('handL');
  const red='#c62119',char='#26182a';
  sword(r,legend?ember:char,legend?red:ember,legend?3.41:2.78);
  for(const s of sides){
    put(h,'taper',char,s*.628,.624,.163,.328,.794,.411,0,0,-s*1.065);
    put(h,'cone',legend?ember:ivory,s*.991,1.064,.149,.357,.873,.346,-.288,0,-s*.284);
    put(h,'brow',char,s*.226,.493,.563,.64,.357,.135,0,s*.332,s*.19);
    put(r,'fang',gold,0,.399,s*.491,.45,.854,.17,0,PI/2,s*.81+PI);
    put(l,'rock',char,s*.183,0,0,.36,.683,.65);
    put(l,'cone',ember,s*.19,.147,.289,.18,.589,.22,.777);
  }
  for(let j=0;j<3;j++){
    put(r,'fang',legend?ember:char,0,.732+j*.442,.407,.549,.763,.172,0,PI/2,PI-.62);
  }
  put(h,'leaf',ember,0,.627,.57,.343,.574,.135);
  if(!legend)return;
  const b=joint('body');
  for(const s of sides){
    put(b,'facet',char,s*.982,1.494,-.664,.145,3.167,.148,-.091,0,-s*.422);
    put(b,'pyramid',ember,s*1.659,3.031,-.797,.41,.875,.425,-.096,0,-s*.422);
    put(b,'sash',gold,s*1.393,2.579,-.721,.801,1.348,.162,-.091,0,-s*.422);
    put(b,'sash',red,s*1.393,2.579,-.711,.722,1.171,.228,-.091,0,-s*.422);
    put(b,'fang',sun,s*1.362,2.445,-.572,.461,.792,.088,0,0,-s*.481);
    const a=joint(s<0?'armL':'armR');
    for(let j=0;j<(compact?2:3);j++){
      put(a,'cone',j===0?ember:char,s*.461,.323,.215-.23*j,.349,1.154-.145*j,.356,-j*.58,0,-s*1.345);
    }
  }
  // Darken the crest at the roots. Fire at the tips reads from above.
  for(const a of h)if(a.kind==='cone'&&a.z<-.61)a.color=ember;
  put(h,'cone',ember,0,1.354,-.543,.677,1.246,.645,-.761);
  put(h,'cone',sun,0,1.334,-.367,.419,.945,.427,-.501);
}

// The Veilbound's spectral horse inherits the rider's turquoise crown.
function specter(joint,legend,compact){
  const h=joint('head'),m=joint('beast'),r=joint('handR'),l=joint('handL');
  const ink='#18172e',verdigris='#1b8079';
  for(const parts of [m,h,l]){
    for(const p of parts)if(p.color==='#cb72ff')p.color=mist;
  }
  sword(r,silver,mist,2.934);
  for(const p of h)if(p.kind==='pyramid'){
    p.sy*=1.64;p.y+=.261;p.color=p.x>0?silver:ivory;
  }
  put(h,'leaf',mist,0,1.118,.514,.529,1.173,.214);
  put(m,'pyramid',mist,0,1.414,1.056,.31,1.347,.356,.499);
  put(m,'brow',ink,0,.948,.942,.883,.528,.248,-.146);
  for(const s of sides){
    put(h,'cone',mist,s*.656,.722,-.017,.304,1.383,.364,-.703,0,-s*.776);
    put(m,'fang',mist,s*.259,.729,1.156,.392,.542,.146,0,s*.58,-s*.34);
    put(l,'fang',silver,s*.447,.312,.219,.464,1.21,.188,0,s*.28,PI-s*.601);
  }
  if(!legend)return;
  const horse=joint('horse'),cape=joint('cape');
  for(const s of sides){
    // Three articulated-looking bone spurs frame a spectral membrane.
    put(horse,'web',verdigris,s*.414,1.467,-.385,1.75,1.662,.183,0,s*.969,s*.818);
    for(let j=0;j<3;j++){
      const y=2.027-.239*j;
      put(horse,'leaf',j===0?ivory:mist,s*(1.107+.072*j),y,-1.282,.637,2.734-.13*j,.209,-.925-.161*j,0,-s*.651);
      if(!compact)put(horse,'leaf',ink,s*(1.109+.07*j),y,-1.21,.238,2.38-.13*j,.191,-.925-.161*j,0,-s*.651);
    }
    for(let j=0;j<3;j++){
      put(cape,'fang',j%2?mist:verdigris,s*(.695+j*.17),-.192*j,-.34-j*.21,.681,2.52-j*.344,.231,.811,0,s*.259);
    }
    put(m,'cone',ivory,s*.609,1.212,.436,.313,1.333,.327,-.491,0,-s*.934);
  }
  for(const piece of joint('tail'))piece.color=mist;
  put(h,'torus',mist,0,.797,-.632,1.946,1.946,1.042);
}

// Sylva blooms in layers. The outer leaves open into a butterfly mantle.
function sylva(joint,legend,compact){
  const h=joint('head'),r=joint('handR'),l=joint('handL');
  const jade='#048671',lime='#95e545',orchid='#e74c92';
  for(const p of h)if(p.kind==='torus')p.color=lime;
  for(const p of r){
    if(p.kind==='leaf'){p.color=orchid;p.sx*=1.24;p.sy*=1.45;}
    if(p.kind==='rock')p.color=bloom;
  }
  for(let j=-2;j<=2;j++){
    const a=j*.519;
    put(h,'leaf',j%2?lime:jade,.826*sin(a),.602+.624*cos(a),.225,.753,1.017,.237,-.172,0,-a);
  }
  for(const s of sides){
    put(h,'leaf',lime,s*1.216,.977,-.078,.642,.929,.187,.033,0,-s*1.218);
    put(h,'rock',orchid,s*1.47,1.335,-.052,.523,.516,.434);
    put(h,'rock',bloom,s*1.47,1.335,.104,.287,.286,.28);
    put(l,'leaf',jade,s*.213,.258,0,.416,.709,.145,0,0,-s*.667);
  }
  put(h,'leaf',bloom,0,.851,.47,.466,.77,.124);
  if(!legend)return;
  const cape=joint('cape');
  for(const s of sides){
    for(let j=0;j<3;j++){
      const x=s*(1.262-.075*j),y=.536-.72*j,a=-s*(.709+j*.647);
      put(cape,'leaf','#053d4a',x,y,-.473,1.922-j*.21,2.957-j*.413,.245,-.174,s*.406,a);
      put(cape,'leaf',j===1?lime:jade,x,y,-.434,1.677-j*.21,2.693-j*.419,.333,-.174,s*.406,a);
      if(!compact){
        put(cape,'leaf',gold,x,y,-.349,.233,2.271-j*.423,.323,-.174,s*.406,a);
        put(cape,'rock',bloom,x*1.35,y*1.43,-.454,.332,.329,.29);
      }
    }
    put(h,'leaf',gold,s*.475,1.528,0,.341,1.273,.199,0,0,-s*.43);
    put(h,'rock',bloom,s*.727,2.021,0,.33,.327,.321);
  }
  put(r,'torus',bloom,0,1.719,0,1.593,1.593,.571);
}

// Tor's storm crown and rune hammer become a hovering stone arch.
function tor(joint,legend,compact){
  const h=joint('head'),r=joint('handR'),l=joint('handL');
  const deep='#164878',ice='#9ad7fa';
  put(h,'facet',silver,0,.694,-.149,1.394,.228,1.383);
  for(let j=-2;j<=2;j++){
    put(h,'rock',j%2?lightning:ice,j*.328,1.057-.071*Math.abs(j),-.062,.412,1.632-.278*Math.abs(j),.538,-.27,0,-j*.383);
  }
  put(h,'bolt',lightning,0,.896,.581,.446,.847,.146);
  r.splice(2);
  put(r,'box',deep,0,1.091,0,.903,.948,1.512);
  for(const s of sides){
    put(r,'box',silver,0,1.091,s*.606,1.019,1.064,.223);
    put(r,'box',deep,0,1.091,s*.757,.773,.783,.112);
    put(r,'bolt',lightning,0,1.091,s*.819,.689,.719,.107);
    put(r,'bolt',lightning,s*.487,1.077,0,.767,.842,.155,0,s*PI/2);
    put(l,'pyramid',ice,s*.281,.14,.23,.302,.823,.309,.219,0,-s*.766);
  }
  if(!legend)return;
  const b=joint('body');
  for(const s of sides){
    for(let j=0;j<3;j++){
      const x=s*(1.039+.54*j),y=2.691-.431*j;
      put(b,'rock',deep,x,y,-.538,.961,1.324-j*.161,.725,-.246,0,-s*(.416+j*.487));
      put(b,'bolt',lightning,x,y,-.246,.619,.826,.179,0,0,-s*(.416+j*.487));
      put(b,'bolt',lightning,x-s*.279,y+.133,-.523,.413,1.288,.237,0,0,-s*.943);
    }
    if(!compact)for(const y of [.72,1.462])put(r,'pyramid',ice,0,y,s*.861,.244,.383,.24,s*PI/2);
  }
  put(b,'rock',lightning,0,3.095,-.835,.931,.931,.714);
}

// Iselle's rose window is repeated on a pair of red glass wings.
function iselle(joint,legend,compact){
  const h=joint('head'),m=joint('beast'),r=joint('handR'),l=joint('handL');
  const ruby='#c32555',wine='#700931',pearl='#fff4de';
  sword(r,legend?rose:gold,legend?sun:rose,2.731);
  for(let j=-2;j<=2;j++){
    const a=j*.361;
    put(h,'leaf',gold,1.21*sin(a),.519+1.108*cos(a),-.59,.689,1.047,.236,0,0,-a);
    put(h,'leaf',j%2?ruby:rose,1.21*sin(a),.519+1.108*cos(a),-.531,.375,.713,.236,0,0,-a);
  }
  put(m,'brow',gold,0,.909,.964,.904,.76,.253,-.285);
  put(m,'leaf',ruby,0,.962,1.125,.456,.689,.145,-.285);
  for(const s of sides){
    put(m,'leaf',pearl,s*.397,1.141,.482,.583,.981,.206,-.617,0,-s*.892);
    put(l,'leaf',gold,s*.461,.311,.248,.448,.953,.147,.147,0,-s*.694);
  }
  if(!legend)return;
  const b=joint('body');
  for(const s of sides){
    for(let j=0;j<(compact?3:4);j++){
      const x=s*(1.217-.061*j),y=1.884-j*.473,z=-.673+j*.066,a=-s*(.661+.377*j);
      put(b,'leaf',gold,x,y,z,1.232,2.931-.23*j,.218,-.186,s*.487,a);
      put(b,'leaf',j%2?wine:ruby,x,y,z+.036,.961,2.69-.239*j,.28,-.186,s*.487,a);
      put(b,'leaf',j%2?pearl:rose,x,y,z+.079,.469,1.976-j*.193,.291,-.186,s*.487,a);
    }
  }
  for(const a of joint('horse'))if(a.kind==='sphere')a.color=pearl;
  for(const a of m)if(a.kind==='sphere'&&a.y<.9&&a.z<.891)a.color=pearl;
  put(h,'torus',rose,0,.493,-.723,2.53,2.53,.687);
}
export const heroLooks={paladin:aldric,blademaster:korr,deathknight:specter,sylva,tor,iselle,...championCrowns};
