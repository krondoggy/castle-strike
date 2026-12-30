import { EXPANSION } from './recruits.js';
import { MERCS } from './mercenaries.js';
import { livery, sculpt } from './recruit-models.js';
import * as THREE from '../vendor/three.module.js';
import { part as put, bake } from './model-parts.js';
import { addMount, addFlyer, addCrawler, addSiege } from './unit-beasts.js';
import { customFocus, dressUnit, figureMaterial, finishFor } from './unit-finish.js';
import { heroLooks, heroFinish } from './hero-regalia.js';
import { championDesigns, dressChampion } from './champion-figures.js';
import { legendFigures, legendFinish } from './legend-figures.js';
import { fieldEngine } from './field-engines.js';

export { part, bake, bakedMesh, armyMaterial, geometry } from './model-parts.js';
export { animateUnit } from './unit-animation.js';

const templates = new Map();
const figures = figureMaterial();
const sides = [-1,1];
const bone = '#d9c7a2', coal = '#171522', steel = '#a8bed0', gold = '#df9d43';


function palette(id,team) {
  const veil=['ghoul','skeleton','cryptfiend','necromancer','banshee','abomination','graveengine','frostwyrm','deathknight'].includes(id);
  const clan=['grunt','headhunter','raider','shaman','ironmaw','tauren','blademaster','wyvern','demolisher'].includes(id);
  const trim=veil?'#b6a2cb':clan?'#cd733b':gold;
  const plate=veil?'#362f4e':clan?'#472731':'#364d70';
  const glow=veil?'#60f6d9':clan?'#ff9c35':'#77dfff';
  const cloth=team==='player'?'#246dce':'#db3345';
  const skin=({priest:'#a76240',spearman:'#a66139',tauren:'#753b22',ironmaw:'#8d9b42',headhunter:'#49888c',
    skeleton:bone,deathknight:bone,banshee:'#9cddeb',ghoul:'#a09093',abomination:'#958b64',necromancer:'#acb992'})[id]
    ||(clan?'#829c43':'#e4a476');
  const fabric=({archer:'#245649',priest:'#eddaae',necromancer:'#432760',shaman:'#753120',
    banshee:'#346481',ghoul:'#493650',abomination:'#693528',blademaster:'#952525'})[id]||plate;
  return {veil,clan,trim,plate,cloth,glow,skin,fabric,faction:veil?'undead':clan?'horde':'alliance'};
}

// All positions are local to the joint. Faces look along positive Z.
function sculptHead(id,p,{clan,skin,plate,trim,glow,fabric}) {
  const helm=id==='footman'||id==='knight';
  const skull=id==='skeleton'||id==='deathknight';
  const hood=['archer','headhunter','necromancer','priest'].includes(id);
  const bull=id==='tauren', ghoul=id==='ghoul', siren=id==='banshee';
  const savage=clan||ghoul||id==='abomination';
  const broad=savage?1.14:1;
  const hair=({archer:'#af4d28',mage:'#cdd5d8',paladin:'#b57b42',shaman:bone,banshee:'#84d3e0',necromancer:'#bcc0ae',engineer:'#bd521c',tor:'#312530'})[id]||'#331d26';
  put(p,'sphere',skin,0,.24,.035,.91*broad,.94,.88);
  if(helm){
    put(p,'armor',plate,0,.27,0,1.1,1.07,1.04);
    put(p,'armor',trim,0,.42,0,1.17,.15,1.12);
    put(p,'armor',coal,0,.24,.05,1.1,.24,1.05);
    put(p,'armor',steel,0,-.008,.12,1.05,.45,.96);
    put(p,'sash',trim,0,.19,.57,.154,1.04,.08);
    put(p,'armor',plate,0,-.034,.136,1.094,.402,.971);
    for(const d of sides){
      put(p,'box',glow,d*.18,.25,.546,.21,.044,.05,0,d*.24,d*.13);
      put(p,'box',coal,d*.21,.01,.564,.052,.16,.04,0,d*.27);
      put(p,'rock',trim,d*.48,.21,.13,.23,.68,.58);
      if(id==='knight')for(let j=0;j<3;j++)
        put(p,'cone',j===0?trim:bone,d*(.49+j*.05),.55-j*.095,-.18,.21,.94,.27,-.95-j*.22,0,-d*.47);
    }
  } else {
    if(hood){
      put(p,'sphere',fabric,0,.31,-.115,1.14,1.12,1.02);
      put(p,'cone',fabric,0,.66,-.29,1.04,.98,.96,-.57);
      for(const d of sides){
        put(p,'box',fabric,d*.409,.23,.14,.205,.93,.475,0,0,d*.17);
        put(p,'box',trim,d*.226,.578,.313,.59,.093,.16,.15,0,-d*.33);
      }
      put(p,'rock',glow,0,.66,.415,.141,.21,.102);
    } else if(skull||id==='spearman'){
      put(p,'armor',plate,0,.55,-.03,1.03,.5,1);
      put(p,'armor',trim,0,.412,0,1.11,.11,1.03);
      for(const d of sides) put(p,'sash',plate,d*.424,.14,.082,.19,.64,.54,0,0,d*.17);
    } else if(id!=='monk'&&id!=='spore'&&id!=='golem'){
      put(p,'sphere',hair,0,.459,-.152,1.03*broad,.709,.9);
      for(let i=-2;i<=2;i++)put(p,'cone',hair,i*.196,.487,-.32,.352,.88,.47,-1.83,0,-i*.21);
    }
    if(skull){
      put(p,'armor',bone,0,-.024,.227,.655,.33,.427);
      for(let i=-2;i<=2;i++)put(p,'box',coal,i*.088,-.019,.439,.027,.116,.08);
      put(p,'pyramid',coal,0,.124,.475,.123,.141,.12);
    } else if(savage){
      put(p,'armor',bull?'#be7741':skin,0,-.018,.369,.84,.427,.52);
      put(p,'armor',coal,0,bull?.088:.04,.436,bull?.57:.78,bull?.27:.104,.467);
      for(const d of sides){
        put(p,'cone',bone,d*.302,.071,.584,.158,ghoul?.29:.431,.13,.31,0,-d*.22);
        put(p,'cone',skin,d*.545,.349,-.045,.28,.657,.27,-.55,0,-d*1.08);
      }
      if(bull)put(p,'torus',gold,0,-.062,.708,.265,.25,.24);
      if(id==='ironmaw')put(p,'armor','#413a49',0,-.126,.319,1.04,.35,.753);
    } else {
      put(p,'rock',skin,0,.171,.458,.142,.175,.16);
      put(p,'box','#6f3835',0,.038,.398,.154,.037,.057);
    }
    for(const d of sides){
      const cx=d*(savage?.222:.18);
      put(p,'sphere',coal,cx,.268,.439,skull?.311:.202,skull?.228:.151,.098);
      put(p,'sphere',skull||siren?glow:savage?'#ffdf47':'#fff6d9',cx,.26,.488,.146,.114,.068);
      if(!savage&&!skull&&!siren)put(p,'box',coal,cx,.252,.521,.074,.09,.022);
      put(p,'box',skull?bone:savage?skin:hair,cx,.362,.465,savage?.378:.281,.094,.115,0,d*.13,d*(savage?.293:.184));
      if(['mage','paladin','shaman','necromancer','spearman','tauren','tor'].includes(id)){
        const length=id==='spearman'?.42:.778;
        put(p,'cone',hair,d*.133,.01-length*.268,.425,.408,length,.36,-.21,0,Math.PI+d*.2);
        put(p,'sphere',hair,d*.158,.074,.51,.41,.138,.229,0,0,-d*.251);
      }
      if(id==='archer'||siren||id==='priest'){
        for(let j=0;j<4;j++)put(p,'sphere',hair,d*(.375+.033*j),.321-j*.163,.3-j*.076,.213,.352,.245,-.26);
        if(siren)put(p,'cone',hair,d*.419,.246,-.67,.495,1.79,.56,-1.88,0,-d*.25);
      }
      if(bull||id==='shaman'){
        put(p,'taper',bone,d*.611,.674,-.036,.415,.715,.424,0,0,-d*1.24);
        put(p,'cone',bone,d*.952,.949,-.037,.303,.745,.33,0,0,-d*.41);
        put(p,'cylinder',id==='shaman'?gold:'#be3820',d*.713,.71,-.036,.372,.112,.363,0,0,-d*1.24);
      }
    }
    if(id==='grunt'||ghoul||id==='raider')for(let i=0;i<5;i++)
      put(p,'pyramid',ghoul?'#331745':id==='grunt'?'#f63e0c':coal,0,.774-i*.06,.244-i*.186,.369,.853-i*.075,.461,-.29-i*.21);
    if(id==='blademaster'){
      put(p,'sphere',coal,0,.971,-.337,.534,.648,.539,-.59);
      put(p,'cylinder','#fd4b0b',0,.747,-.164,.341,.176,.349,-.58);
    }
    if(['paladin','mage','deathknight','banshee'].includes(id)){
      put(p,'armor',trim,0,.578,0,1.13,.144,1.022);
      for(let j=-2;j<=2;j++)put(p,'rock',j===0?glow:trim,j*.221,.737,.455-.087*Math.abs(j),.279,
        (skull?.985:.69)-Math.abs(j)*.117,.235,0,0,-j*.31);
    }
    if(id==='priest')put(p,'torus',trim,0,.576,-.349,1.61,1.61,1.61,-.33);
  }
}

function loadout(id,d,p,colors,mage) {
  const {plate,cloth,trim,glow,skin,clan}=colors;
  const main=d===1;
  put(p,'armor',clan?skin:plate,0,0,0,.36,.34,.37);
  if(id==='ghoul'||id==='banshee'||(id==='abomination'&&!main)){
    for(let j=-1;j<=1;j++)put(p,'cone',id==='banshee'?glow:bone,j*.122,-.11,.258,.13,.612,.124,2,0,-j*.19);
  }else if(id==='archer'){
    if(main)return;
    for(const s of sides){
      put(p,'box','#a85a27',0,.358*s,.033,.11,.818,.14,-.392*s);
      put(p,'box',trim,0,.737*s,-.184,.11,.354,.116,-.828*s);

    }
  }else if(mage){
    if(main){
      put(p,'cylinder','#703d28',0,.287,0,.123,2.35,.124);
      for(const y of [-.81,.74,1.226])put(p,'cylinder',trim,0,y,0,.204,.134,.202);
      if(customFocus(colors.model,p,colors))return;
      for(const side of sides)put(p,'cone',trim,side*.235,1.53,0,.208,.908,.194,-.095,0,-side*.452);
      put(p,'rock',clan?'#ff4912':glow,0,1.711,0,.507,.855,.536);
      put(p,'rock',bone,0,1.841,.133,.151,.32,.155);
      if(id==='priest')put(p,'torus',trim,0,1.706,0,.908,.91,.917);
    }else if(id==='priest'){
      put(p,'box','#693025',0,.221,.015,.633,.175,.486,-.32);
      put(p,'box',bone,0,.304,.015,.578,.081,.465,-.32);
    }
  }else if(!main&&['footman','spearman','knight','skeleton','deathknight','paladin'].includes(id)){
    put(p,'shield',coal,0,.023,.191,1.09,1.15,.21);
  }else if(main&&(id==='spearman'||id==='headhunter')){
    put(p,'cylinder','#6f3920',0,.352,0,.109,2.712,.11);
    put(p,'rock',steel,0,1.858,0,.324,.967,.205);
    put(p,'cylinder',trim,0,1.478,0,.186,.159,.18);
    put(p,'sash',cloth,0,1.278,-.245,.503,.299,.063,0,Math.PI/2);
  }else if(id==='paladin'||id==='tauren'&&main){
    put(p,'cylinder','#60372a',0,.35,0,.141,1.58,.14);
    put(p,'armor',id==='paladin'?steel:plate,0,1.061,0,.754,1.213,.757,Math.PI/2);
    for(const z of [-.448,.448])put(p,'armor',trim,0,1.061,z,.827,.214,.831,Math.PI/2);
    put(p,'rock',glow,.368,1.063,0,.178,.485,.367);
  }else if((main&&['raider','grunt','abomination'].includes(id))||id==='ironmaw'){
    put(p,'cylinder','#6c442d',0,.361,0,.142,1.573,.147);
    put(p,'axe',steel,0,.871,0,1.196,1.158,.165,0,-Math.PI/2);
    put(p,'axe',plate,0,.875,-.074,1.017,.916,.207,0,-Math.PI/2);
    put(p,'rock',trim,0,.894,0,.371,.504,.433);
  }else if(main){
    const length=id==='blademaster'||id==='deathknight'?1.848:1.206;
    put(p,'cylinder','#493323',0,.026,0,.131,.536,.13);
    put(p,'box',trim,0,.249,0,.191,.144,.706);
    put(p,'blade',steel,0,.27,0,1.69,length,2.2,0,-Math.PI/2);
    put(p,'blade',id==='deathknight'?glow:plate,.023,.269,0,.766,length*.81,2.6,0,-Math.PI/2);
    put(p,'rock',trim,0,-.18,0,.218,.264,.211);
  }
}

function infantry(id,add,c) {
  const {trim,plate,skin,cloth,clan,veil,fabric,glow}=c;
  const mounted=['knight','raider','deathknight'].includes(id);
  const caster=['mage','priest','necromancer','shaman','banshee'].includes(id);
  const heavy=['tauren','ironmaw','abomination'].includes(id);
  const hero=c.champion||['paladin','deathknight','blademaster'].includes(id);
  const ghost=id==='banshee', ghoul=id==='ghoul', boneguard=id==='skeleton';
  const width=heavy?1.37:hero?1.12:clan?1.01:caster||ghoul?.76:.89;
  const y=mounted?1.47:ghoul?.741:.916;
  if(mounted)addMount(id,add,c);
  const chest=add('body',mounted?'horse':null,0,y,0);
  put(chest,'armor',ghoul||heavy?skin:fabric,0,.509,0,width*1.254,1.145,heavy?1.045:.842);
  put(chest,'armor',plate,0,.149,0,width*1.096,.378,.887);
  put(chest,'armor','#51303a',0,.2,0,width*1.16,.198,.916);
  put(chest,'box',trim,0,.214,.446,.285,.189,.105);
  if(boneguard||ghoul){
    for(let j=0;j<3;j++)put(chest,'armor',boneguard?bone:'#ac78cb',0,.47+.155*j,0,width*1.295,.108,.909);
  }else if(id==='abomination'){
    put(chest,'sphere',skin,0,.342,.306,1.591,1.353,1.098);
    put(chest,'box',coal,0,.435,.827,.088,.842,.067,0,0,-.41);
    for(let j=-2;j<=2;j++)put(chest,'box',bone,j*.072,.424+j*.165,.847-Math.abs(j)*.04,.211,.054,.065,0,0,.275);
  }else{
    put(chest,'sash',cloth,0,.626,.396,width*.515,.784,.092);
    for(const d of sides)put(chest,'box',trim,d*.229,.733,.388,.602,.124,.125,0,d*.34,d*.468);
    put(chest,'rock',glow,0,.68,.501,.242,.341,.163);
  }
  if(caster){
    put(chest,'taper',fabric,0,-.291,0,1.315,1.025,1.135);
    put(chest,'taper',trim,0,-.726,0,1.337,.111,1.152);
    put(chest,'sash',cloth,0,-.3,.499,.514,.97,.106,-.136);
  }
  if(c.champion||!ghoul&&!heavy&&!boneguard){
    const cloak=add('cape','body',0,.905,-.325);
    put(cloak,'mantle',plate,0,0,0,width*1.257,hero||caster?1.407:1.126,.138);
    put(cloak,'mantle',cloth,0,-.052,-.048,width*1.042,hero||caster?1.221:.987,.103);
    put(cloak,'rock',trim,0,-.35,-.121,.24,.381,.073);
  }
  if(id==='archer') {
    put(chest,'cylinder','#71351e',.4,.641,-.521,.318,1.036,.347,.13,0,-.25);
    for(let j=-1;j<=1;j++)put(chest,'box',bone,.537+j*.085,1.263,-.471,.051,.476,.128,0,0,-.27-j*.11);
  }
  const head=add('head','body',0,1.077,heavy||ghoul?.325:.073);
  if(!c.champion)sculptHead(c.face||id,head,c);
  if(id==='knight'||id==='footman'||id==='spearman'){
    const plume=add('plume','head',0,.732,-.012);
    for(let i=0;i<5;i++)put(plume,'sphere',id==='spearman'?cloth:bone,0,.113+Math.sin(.73*i)*.165,-i*.179,.257,.479,.518,-i*.261);
  }
  for(const d of sides){
    const s=d===1?'R':'L';
    const arm=add('arm'+s,'body',d*(width*.608+.056),.869,.007);
    const elbow=add('elbow'+s,'arm'+s,0,-.468,.026);
    const hand=add('hand'+s,'elbow'+s,0,-.341,.351);
    if(c.model==='bryn'&&d===1)add('pennant','handR',0,1.349,0);
    if(c.model==='garron'&&d===1)add('flail','handR',0,.898,0);
    const cap=heavy?.833:hero?.758:.578;
    put(arm,'cylinder',boneguard?bone:caster?fabric:skin,0,-.269,.012,cap*.537,.55,cap*.587);
    put(arm,'armor',trim,0,-.036,0,cap,.291,cap*1.12,0,0,-d*.25);
    put(arm,'armor',ghoul?skin:plate,0,.051,0,cap*1.028,.471,cap*1.135,0,0,-d*.25);
    if(clan||c.veil&&(id==='deathknight'||ghoul)){
      for(const z of [-.17,.131])put(arm,'cone',clan?bone:trim,d*.151,.321,z,.213,.51,.225,-.22,0,-d*.527);
    }else put(arm,'rock',trim,0,.077,cap*.543,.241,.233,.147);
    put(elbow,'armor',boneguard?bone:caster?fabric:plate,0,-.175,.173,cap*.675,.545,cap*.643,-.79);
    put(elbow,'armor',trim,0,-.274,.28,cap*.693,.101,cap*.709,-.79);
    if(id==='headhunter'&&d>0){
      const dart=add('dart','handR');
      loadout(id,d,dart,c,caster);
      hand.push(dart.shift()); // Only the projectile leaves the grip.
    }else if(c.champion)put(hand,'armor',plate,0,0,0,.36,.34,.37);
    else loadout(id,d,hand,c,caster);
    if(ghost){
      put(chest,'cone','#77e7ff',d*.371,-.859,-.223,.456,.981,.427,.421,0,Math.PI+d*.208);
      continue;
    }
    const leg=add('leg'+s,mounted?'body':null,d*(mounted?.481:heavy?.375:.247),mounted?.039:y,0);
    const shin=add('shin'+s,'leg'+s,0,-.419,.049);
    const boot=heavy?.506:.391;
    put(leg,'armor',boneguard?bone:plate,0,-.209,.021,boneguard?.176:boot,.545,boot*.96);
    put(shin,'armor',boneguard?bone:'#503034',0,-.181,-.024,boot*.91,.476,boot*.906);
    // Riders keep their feet in the stirrups. Walkers articulate the ankle
    // separately so the sole can stay flat while the knee bends.
    const foot=mounted?shin:add('boot'+s,'shin'+s,0,-.356,.069);
    put(foot,'armor',plate,0,mounted?-.356:0,mounted?.069:0,boot*1.109,.289,boot*1.652);
    put(shin,'armor',trim,0,-.087,0,boot*1.065,.101,boot*1.1);
  }
  if(id==='archer'){
    for(const d of sides){
      const cord=add(d===1?'upperString':'lowerString','handL',0,d*.851,-.315);
      put(cord,'box',bone,0,-d*.425,0,.023,.851,.021);
    }
    // Its tail sits on the string, leaving the head clear of the bow hand.
    const arrow=add('arrow','handL',0,0,.449);
    put(arrow,'cylinder',bone,0,0,0,.062,1.528,.062,Math.PI/2);
    put(arrow,'cone',steel,0,0,.817,.2,.32,.2,Math.PI/2);
    put(arrow,'pyramid',cloth,0,0,-.62,.2,.32,.2,Math.PI/2);
  }
  if(caster){
    const orb=add('spark',ghost?'handL':'handR',0,ghost?.33:1.724,.033);
    for(let j=0;j<4;j++)put(orb,'rock',j%2?glow:bone,Math.cos(j*1.571)*.421,0,Math.sin(j*1.571)*.421,.129,.342,.132);
  }
  const scale=heavy?1.221:hero?1.157:ghoul?.938:1.043;
  return {scale,height:mounted?4.19:ghoul?2.48:3.19*scale,type:mounted?'mounted':ghost?'ghost':'humanoid',heavy,caster};
}

// Preserve every joint, weapon, team color and animation. Small silhouettes
// don't need the extra bevels, rivets and curved surfaces of the unit guide.
const simpleShapes={armor:'facet',sphere:'rock',torus:'band',cylinder:'facet',drum:'facet'};
function compactParts(parts,distant){
  // At map scale keep the moving pieces and long silhouettes. Skip thin
  // trim, layered cuffs and studs which cover less than a pixel or two.
  return parts.filter(({sx,sy,sz},i)=>{
    const longest=Math.max(sx,sy,sz);
    if(i===0||longest>=.8)return true;
    return distant?longest>=.44&&Math.min(sx,sy,sz)>=.13:longest>=.25;
  })
    .map(p=>simpleShapes[p.kind]?{...p,kind:simpleShapes[p.kind]}:p);
}

function buildTemplate(model,team,compact,stage,siegeKit) {
  const recruit=EXPANSION[model]||MERCS[model];
  const champion=championDesigns[model];
  const rig=champion?.rig||recruit?.rig||model;
  const chunks=[],colors=palette(rig,team);
  colors.model=model;
  if(recruit)livery(recruit,colors);
  if(champion)Object.assign(colors,champion,{champion:true});
  function add(name,parent,x=0,y=0,z=0,parts=[]){
    chunks.push({name,parent,parts,offset:[x,y,z]});
    return parts;
  }
  let spec=siegeKit&&fieldEngine(siegeKit,model,add,colors);
  const specialized=!!spec;
  if(spec){
    spec.siegeKit=siegeKit;
  }else if(Object.hasOwn(legendFigures,model)){
    spec={type:model==='leviathan'?'flying':'siege',legendary:true,heavy:true,
      ...legendFigures[model](add,colors.cloth,compact)};
  }else if(model==='nightcat'||model==='briarhide'){
    addMount(rig,add,colors);
    spec={type:'beast',scale:model==='nightcat'?.96:1.22,height:2.75};
  }else if(['gryphon','frostwyrm','wyvern'].includes(rig))spec=addFlyer(rig,add,colors);
  else if(['ballista','demolisher','graveengine','catapult'].includes(rig))spec=addSiege(rig,add,colors);
  else if(rig==='cryptfiend')spec=addCrawler(add,colors);
  else spec=infantry(rig,add,colors);
  if(recruit&&!specialized)sculpt(recruit,chunks,colors,spec);
  if(champion)dressChampion(model,chunks,colors,spec);
  // Faction dressing may replace the shield mesh with a round buckler or
  // a rectangular wall. Record its function before the silhouette changes.
  spec.hasShield=spec.hasShield||chunks.some(c=>c.name==='handL'&&c.parts.some(p=>p.kind==='shield'));
  if(!spec.legendary&&!champion&&!specialized)dressUnit(model,chunks,colors,spec);
  // Keep the base silhouette and its exact rig. A new crown, weapon or
  // mantle follows its existing joint and never adds a separate draw call.
  const evolved=stage>1?heroLooks[model]:null;
  let original,changed;
  if(evolved){
    original=template(model,team,compact);
    const pieces=Object.fromEntries(chunks.map(c=>[c.name,c.parts]));
    changed=new Set();
    const joint=name=>{changed.add(name);return pieces[name];};
    evolved(joint,stage===3,compact);
    spec.height+=stage===3?.78:.38;
  }
  const plain=spec.legendary?legendFinish:finishFor(colors),finish=evolved?heroFinish(plain):plain;
  // Repeated boots, hocks and thighs have separate pivots but just one
  // geometry each, allowing a single instance draw per group of joints.
  const shared=spec.legendary?new Map():null;
  return {...spec,rig,chunks:chunks.map(({parts,...chunk},i)=>{
    if(original&&!changed.has(chunk.name))return original.chunks[i];
    const geometry=shared?.get(parts)??bake(compact?compactParts(parts,compact==='distant'):parts,finish);
    shared?.set(parts,geometry);
    return {...chunk,geometry};
  })};
}

function template(model,team,compact,stage=1,siegeKit){
  const key=model+':'+team+':'+compact+':'+stage+(siegeKit?':'+siegeKit:'');
  if(!templates.has(key))templates.set(key,buildTemplate(model,team,compact,stage,siegeKit));
  return templates.get(key);
}

// All detail levels use exactly the same joints. Swap only the shared
// geometry when zooming, preserving gait, pose and raycast identity.
function refit(root,compact,stage){
  const d=root.userData;
  const design=template(d.model,d.team,compact,stage,d.siegeKit);
  for(const {name,geometry} of design.chunks){
    const limb=d.limbs[name];
    limb.geometry=geometry;
    limb.userData.plain=geometry;
  }
  d.compact=compact;
  d.heroStage=stage;
  d.height=design.height;
  d.gear=undefined; // refit any promotions to the new base geometry
}
export function setUnitDetail(root,compact){
  const d=root.userData;
  if(d.compact!==compact)refit(root,compact,d.heroStage);
}
export function setHeroStage(root,stage=1){
  const d=root.userData;
  if(d.heroStage===stage)return;
  if((stage!==2&&stage!==3)||!Object.hasOwn(heroLooks,d.model))stage=1;
  if(d.heroStage!==stage)refit(root,d.compact,stage);
}

// A pose turns each joint many times before it is drawn. Work out the final
// rotation once, when the joint's matrix is built.
function settle(){
  if(this.userData.turned){
    this.quaternion.setFromEuler(this.rotation,false);
    this.userData.turned=false;
  }
  THREE.Object3D.prototype.updateMatrix.call(this);
}

export function createUnitModel(model,team='player',compact=false,siegeKit){
  const {chunks,scale,...spec}=template(model,team,compact,1,siegeKit),root=new THREE.Group(),limbs={};
  for(const {name,parent,geometry,offset} of chunks){
    const mesh=new THREE.Mesh(geometry,figures);
    mesh.name=name;
    if(name==='wingL')mesh.scale.x=-1;
    mesh.position.fromArray(offset);
    mesh.userData.restPosition=mesh.position.clone();
    mesh.rotation._onChange(()=>{mesh.userData.turned=true;});
    mesh.updateMatrix=settle;
    mesh.castShadow=mesh.receiveShadow=true;
    (parent?limbs[parent]:root).add(mesh);
    limbs[name]=mesh;
  }
  root.scale.setScalar(scale);
  root.userData={...spec,model,team,compact,heroStage:1,baseScale:scale,limbs,joints:Object.values(limbs),phase:Math.random()*Math.PI*2};
  return root;
}
