import { part as addPart } from './model-parts.js';

// Every surface is attached to a joint and baked once, just like an ordinary
// recruit. Bright accents share the two-channel metallic and emissive shader.
const gold='#ffc34b',bronze='#bd6e31',iron='#7894b0',silver='#e1f5ff',dark='#19182a',ivory='#ffebbd';
const sun='#ffef73',ember='#ff6833',soul='#4affdf',leaf='#c5f963',arc='#51e3ff',grace='#ffb5b3';
const metals=new Set([gold,bronze,iron,silver]),gems=new Set([sun,ember,soul,leaf,arc,grace]);
const sides=[-1,1],side=d=>d<0?'L':'R',{PI,sin,cos}=Math,half=PI/2;
export const legendFinish=({kind,color})=>({
  metal:metals.has(color)?1:kind==='armor'?.45:0,light:gems.has(color)?.83:0,
  fabric:kind==='sash'||kind==='mantle',
});

// Fit a tapered section between local axes. The smaller end points to b.
function bone(p,color,[x,y,z],[u,v,w],width,tip=false){
  const dx=u-x,dy=v-y,dz=w-z,len=Math.hypot(dx,dy,dz);
  addPart(p,tip?'cone':'taper',color,x+dx/2,y+dy/2,z+dz/2,width,len*1.06,width,
    Math.atan2(dz,dy),0,-Math.asin(dx/len));
}
function legs(add,x,y,z,family){
  const tree=family==='worldtree',ogre=family==='titan',mammoth=family==='mammoth';
  const plate=tree?'#66341c':ogre?'#473569':mammoth?'#522526':'#253c60';
  const trim=tree?'#b4772e':ogre?'#baa9d1':mammoth?bronze:gold;
  const w=mammoth?.69:tree?.92:.84;
  const thigh=[],knee=[],foot=[];
  for(const d of sides)for(const f of z?sides:[0]){
    const suffix=side(d)+(f?f<0?'B':'F':'');
    add((z?'hoof':'leg')+suffix,null,x*d,y,z*f,thigh);
    add((z?'hock':'shin')+suffix,(z?'hoof':'leg')+suffix,0,-y*.494,.19,knee);
    add((z?'foot':'boot')+suffix,(z?'hock':'shin')+suffix,0,-y*.46,-.19,foot);
    if(thigh.length)continue;
    addPart(thigh,'taper',plate,0,-y*.23,.089,w*.96,y*.65,w*.89,-.23);
    addPart(knee,'armor',plate,0,-y*.198,-.07,w,y*.64,w,.24);
    addPart(knee,'drum',trim,0,-.22,0,w*1.03,.129,w,.24);
    addPart(knee,'shield',tree?'#82b645':mammoth?bronze:trim,0,-.116,w*.455,w*.79,.74,.18,.15);
    addPart(foot,'armor',plate,0,.09,.12,w*1.02,.458,w*1.395);
    for(let j=-1;j<=1;j++){
      if(tree)bone(foot,'#94512b',[.11*j,.15,.21],[j*.559,-.057,1.02-.33*Math.abs(j)],.34,true);
      else addPart(foot,'rock',ogre||mammoth?ivory:iron,.245*j,.003,.539-.085*Math.abs(j),.24,.24,.309);
    }
  }
}

// Walking citadel. The left arm braces the rampart and the other carries
// a rifled cannon on its own recoil slide, independent of the shoulder.
function colossus(add,cloth,compact){
  const plate='#203961';
  legs(add,.545,1.61,0,'colossus');
  const b=add('body',null,0,1.61,0);
  addPart(b,'armor',dark,0,.152,0,1.93,1.029,1.44);
  addPart(b,'taper',bronze,0,.342,0,2.14,1.17,1.536,PI);
  addPart(b,'armor',plate,0,.849,0,2.429,1.35,1.665);
  addPart(b,'sash',cloth,0,.026,.767,.683,1.512,.118);
  addPart(b,'shield',gold,0,.806,.811,1.498,1.125,.199);
  addPart(b,'shield',cloth,0,.83,.904,1.193,.84,.124);
  addPart(b,'rock',sun,0,.82,1.014,.413,.41,.225);
  for(const d of sides){
    const p=add('arm'+side(d),'body',1.19*d,1.17,0);
    addPart(p,'armor',bronze,0,0,0,1.142,1.197,1.326);
    addPart(p,'armor',gold,0,.147,0,1.239,.679,1.45);
    addPart(p,'armor',cloth,0,.295,0,1.179,.619,1.362);
    addPart(p,'drum',gold,d*.539,.18,0,.81,.167,.818,0,0,half);
    addPart(p,'drum',plate,d*.635,.18,0,.616,.066,.619,0,0,half);
    addPart(p,'rock',sun,d*.692,.18,0,.174,.436,.44);
    addPart(p,'cylinder',iron,0,-.563,.08,.754,.96,.79);
    for(let i=-1;i<=1;i++)addPart(p,'box',gold,d*.28,.637,.452*i,.27,.267,.327);
    addPart(b,'cylinder',dark,d*.697,1.41,-.686,.487,1.581,.486);
    for(const y of [1.72,2.117])addPart(b,'drum',gold,d*.697,y,-.686,.58,.166,.58);
    addPart(b,'rock',ember,d*.697,2.185,-.686,.369,.082,.371);
  }
  const h=add('head','body',0,1.656,.295);
  addPart(h,'armor',gold,0,0,0,1.248,1.215,1.158);
  addPart(h,'armor',plate,0,.139,0,1.27,.775,1.185);
  addPart(h,'drum',dark,0,.002,.176,1.23,.309,1.14);
  for(const d of sides){
    addPart(h,'box',sun,d*.259,.046,.697,.386,.102,.106,0,d*.29,d*.19);
    addPart(h,'box',gold,d*.254,.199,.61,.604,.119,.181,0,d*.29,d*.208);
    addPart(h,'leaf',gold,d*.691,.318,0,.462,1.03,.235,-.44,0,-d*.483);
    addPart(h,'leaf',silver,d*.86,.198,-.046,.382,.926,.202,-.454,0,-d*.91);
  }
  for(let i=-2;i<=2;i++)addPart(h,'box',plate,i*.121,-.29,.532,.064,.327,.144);
  addPart(h,'blade',gold,0,-.155,.789,1.008,.958,2.5);
  addPart(h,'leaf',sun,0,.537,.68,.305,.401,.242);
  const barrel=add('weapon','armR',.07,-.868,.25);
  addPart(barrel,'armor',plate,0,0,.61,1.013,2.729,1.06,half);
  for(const [z,size,c,len] of [[-.417,1.07,bronze,.326],[.22,1.166,gold,.393],[.581,1.071,cloth,.295],
    [1.23,.95,iron,.73],[1.52,1.056,bronze,.22],[1.846,1.234,gold,.536],[2.13,.907,dark,.094],[2.18,.493,sun,.045]]){
    addPart(barrel,'drum',c,0,0,z,size,len,size,half);
  }
  const wall=add('wall','armL',-.043,-.913,.675);
  addPart(barrel,'drum',dark,0,0,2.156,.786,.107,.786,half);
  addPart(barrel,'drum',ember,0,0,2.215,.452,.046,.452,half);
  addPart(barrel,'drum',sun,0,0,2.24,.294,.043,.294,half);
  if(!compact)for(let i=0;i<8;i++){
    const x=.532*sin(i*PI/4),y=.532*cos(i*PI/4);
    addPart(barrel,'rock',silver,x,y,2.115,.096,.096,.087);
    addPart(barrel,'box',bronze,.92*x,.92*y,1.117,.129,.127,.549,0,0,-i*PI/4);
  }
  addPart(wall,'shield',gold,0,.071,.017,1.67,1.94,.49);
  addPart(wall,'shield',plate,0,.097,.244,1.45,1.71,.16);
  addPart(wall,'sash',cloth,0,.151,.341,.814,1.54,.086);
  for(let i=0;i<4;i++)addPart(wall,'leaf',gold,0,.059,.421,.44,i%2?.961:1.335,.156,0,0,PI*i/4);
  addPart(wall,'rock',sun,0,.063,.528,.395,.387,.224);
  if(!compact)for(const d of sides)for(const y of [-.308,.55]){
    addPart(wall,'rock',ivory,d*.56,y,.326,.098,.116,.128);
    addPart(b,'rock',silver,d*.328,.24+y,.949,.137,.112,.113);
  }
  return {height:4.83,scale:1.11};
}

function mammoth(add,cloth,compact){
  const fur='#763223',hide='#4d2731',blaze='#d44717';
  legs(add,.683,1.538,.929,'mammoth');
  const b=add('body',null,0,1.538,-.137);
  addPart(b,'sphere',fur,0,.489,0,2.557,2.657,3.897);
  addPart(b,'armor',dark,0,.966,-.218,2.634,1.046,2.924);
  addPart(b,'armor',bronze,0,1.248,-.231,2.818,.39,2.965);
  const tower=add('tower','body',0,1.346,-.293);
  addPart(tower,'taper',hide,0,.307,0,2.133,.948,2.099,PI);
  addPart(tower,'drum',gold,0,.703,0,2.224,.164,2.224);
  // The driver stands inside the fighting platform, between two torches.
  addPart(tower,'armor',dark,0,.91,0,.875,.889,.646);
  addPart(tower,'armor','#7f9b3c',0,1.483,.133,.692,.71,.621);
  addPart(tower,'armor',blaze,0,1.742,.128,.757,.315,.702);
  addPart(tower,'armor',bronze,0,1.712,.07,.764,.104,.812);
  addPart(tower,'rock',dark,0,1.995,-.115,.309,.464,.327,-.619);
  addPart(tower,'armor','#94b948',0,1.326,.367,.529,.224,.368);
  for(let j=0;j<8;j++){
    const a=j*PI/4;
    addPart(tower,'box',blaze,.902*sin(a),.853,.902*cos(a),.449,.329,.219,0,a);
  }
  for(const d of sides){
    addPart(tower,'taper',ivory,d*.706,.783,-.55,.267,1.069,.249,-.263,0,-d*.355);
    addPart(tower,'cone',ember,d*.934,1.492,-.689,.37,.635,.327,0,0,-d*.279);
    addPart(tower,'armor',blaze,d*.401,1.056,.061,.416,.375,.457);
    addPart(tower,'cone',ivory,d*.453,1.325,.097,.164,.45,.166,0,0,-d*.498);
    if(!compact){
      addPart(tower,'box',dark,d*.139,1.538,.439,.245,.099,.039,0,d*.23,d*.242);
      addPart(tower,'box',sun,d*.144,1.533,.46,.123,.052,.039,0,d*.23,d*.238);
      addPart(tower,'cone',ivory,d*.19,1.396,.517,.073,.26,.069,.184);
      addPart(tower,'leaf','#94b948',d*.35,1.508,.021,.23,.364,.123,0,0,-d*1.152);
    }
    addPart(b,'sash',cloth,1.279*d,.54,-.093,1.529,1.956,.156,0,d*half);
    for(const f of sides){
      addPart(b,'box',bronze,1.157*d,.549,.806*f,.287,1.291,.234);
      addPart(b,'rock',gold,1.303*d,.861,.799*f,.248,.286,.288);
    }
    addPart(b,'fang',gold,d*1.383,.585,-.069,.681,.971,.094,0,d*half);
  }
  const h=add('head','body',0,1.028,1.438);
  addPart(h,'sphere',hide,0,.02,0,2.45,2.289,2.026);
  for(const d of sides){
    addPart(h,'shield',fur,1.055*d,.062,-.157,1.45,1.761,.384,.191,d*.506,d*.445);
    addPart(h,'shield',blaze,1.099*d,.123,-.003,1.2,1.389,.381,.19,d*.501,d*.444);
    addPart(h,'rock',dark,.691*d,.079,.781,.501,.35,.279);
    addPart(h,'rock',sun,.703*d,.088,.894,.264,.169,.195);
    addPart(h,'box',bronze,.652*d,.352,.791,.778,.261,.325,0,d*.402,d*.28);
    for(let i=0;i<4;i++)addPart(h,'fang',i%2?fur:hide,d*(.789+i*.117),-.428,.543-i*.268,.654,1.459-i*.13,.409,0,d*.57,-d*.248);
    const a=[d*.519,-.225,.69],c=[d*.879,-.664,1.224],e=[d*1.338,-.518,1.846],g=[d*1.529,.089,2.276];
    bone(h,ivory,a,c,.489);bone(h,ivory,c,e,.393);bone(h,ivory,e,g,.293);
    bone(h,ivory,g,[d*1.437,.739,2.489],.21,true);
    addPart(h,'drum',bronze,d*.674,-.435,.931,.529,.307,.555,-.86,0,d*.48);
    bone(h,gold,[d*1.344,-.467,1.871],[d*1.421,-.283,2.019],.33);
  }
  addPart(h,'shield',bronze,0,.521,.646,1.302,1.49,.56);
  addPart(h,'shield',blaze,0,.585,.866,1.004,1.117,.352);
  addPart(h,'rock',ember,0,.536,1.066,.568,.709,.249);
  addPart(h,'leaf',sun,0,.553,1.185,.487,.507,.121);
  const t=add('trunk','head',0,-.081,.769);
  bone(t,fur,[0,0,0],[0,-.83,.58],.85);
  addPart(t,'drum',gold,0,-.702,.484,.737,.251,.745,-.57);
  const tip=add('curl','trunk',0,-.762,.576);
  bone(tip,hide,[0,.07,-.11],[0,-.693,.179],.619);
  bone(tip,fur,[0,-.615,.145],[.072,-.926,.721],.44);
  addPart(tip,'drum',bronze,.062,-.87,.602,.48,.192,.46,-1.19);
  return {height:5.41,scale:1.02,stride:1.138};
}

function titan(add,cloth){
  const plate='#412565',rib='#d9cbac',plum='#902bce';
  legs(add,.486,1.571,0,'titan');
  const b=add('body',null,0,1.571,0);
  addPart(b,'taper',plate,0,.68,0,2.19,1.93,1.52,PI);
  addPart(b,'armor',dark,0,.073,0,1.876,.62,1.453);
  addPart(b,'sash',cloth,0,.04,.723,.957,1.497,.145);
  addPart(b,'mantle',plate,0,1.477,-.786,2.015,2.049,.143,.265);
  addPart(b,'leaf',soul,0,.691,.801,.692,.969,.176);
  for(const d of sides){
    for(let i=0;i<4;i++){
      addPart(b,'taper',rib,d*.57,.414+i*.254,.588,.209,1.037,.374,0,d*.232,d*1.13);
      addPart(b,'cone',rib,d*.278,.256+i*.244,.735,.16,.442,.273,0,0,-d*2.395);
    }
    const p=add('arm'+side(d),'body',1.225*d,1.445,0);
    addPart(p,'armor',dark,0,0,0,1.472,1.11,1.398);
    addPart(p,'armor',plum,0,.141,0,1.477,.816,1.405);
    addPart(p,'armor',plate,0,.242,0,1.392,.85,1.411);
    addPart(p,'rock',soul,.155*d,.137,.668,.311,.429,.19);
    for(let i=0;i<3;i++){
      addPart(p,'taper',rib,d*(.218+i*.149),.672-i*.061,.235-.357*i,.386,.876-i*.113,.43,-.363,0,-d*(.396+i*.29));
      addPart(p,'cone',soul,d*(.518+i*.139),1.141-i*.116,.046-.37*i,.213,.67,.208,-.377,0,-d*(.703+i*.181));
    }
    addPart(p,'taper',rib,0,-.511,.082,.568,1.082,.618,-.167);
    const hand=add('hand'+side(d),'arm'+side(d),0,-1.037,.202);
    addPart(hand,'armor',plate,0,-.169,.357,.876,1.245,.854,-.918);
    addPart(hand,'drum',cloth,0,-.178,.339,.938,.385,.938,-.918);
    addPart(hand,'armor',rib,0,-.496,.872,.68,.631,.617);
    for(let i=-1;i<=1;i++)addPart(hand,'fang',rib,i*.194,-.687,1.182,.328,.656,.167,.448,0,-i*.177);
  }
  const axe=add('blade','handR',.12,-.455,.982);
  addPart(axe,'cylinder',dark,0,.797,0,.159,3.75,.161);
  for(const y of [-1.043,.356,1.946,2.396])addPart(axe,'drum',bronze,0,y,0,.309,.268,.33);
  addPart(axe,'rock',soul,0,2.609,0,.374,.611,.382);
  addPart(axe,'axe',soul,.087,2.171,0,1.738,1.35,.364,0,-.665);
  addPart(axe,'axe',plum,.076,2.173,.069,1.397,1.085,.411,0,-.665);
  addPart(axe,'rock',silver,.121,2.164,.16,.374,.625,.526);
  const h=add('head','body',0,1.79,.554);
  addPart(h,'sphere',rib,0,.068,0,1.5,1.549,1.393);
  addPart(h,'armor',rib,0,-.354,.337,.983,.585,.891);
  addPart(h,'armor',dark,0,-.485,.574,.878,.294,.665);
  addPart(h,'armor',rib,0,-.631,.494,.856,.22,.754);
  for(let j=-2;j<=2;j++)addPart(h,'cone',rib,j*.143,-.451,.898,.14,.182+(j%2===0?.103:0),.14,PI);
  for(const d of sides){
    addPart(h,'rock',dark,d*.319,.055,.627,.591,.484,.319,0,d*.131,d*.377);
    addPart(h,'rock',soul,d*.359,.079,.761,.354,.153,.152,0,d*.162,d*.398);
    addPart(h,'box',rib,d*.363,.262,.685,.702,.132,.241,0,d*.367,d*.382);
    addPart(h,'taper',dark,d*.793,.479,.104,.478,1.097,.418,.434,0,-d*1.157);
    addPart(h,'cone',plum,d*1.262,1,.291,.38,1.135,.407,.012,0,-d*.191);
    addPart(h,'cone',soul,d*.408,.893,.183,.299,1.04,.379,-.518,0,-d*.317);
  }
  addPart(h,'rock',dark,0,-.161,.794,.194,.216,.18);
  addPart(h,'drum',plate,0,.478,-.039,1.468,.352,1.36);
  addPart(h,'leaf',soul,0,.686,.557,.581,.857,.182);
  addPart(h,'leaf',plum,0,.584,.652,.283,.496,.13);
  return {height:5.67,scale:1.101};
}

// The legs and hands end in forked roots. All leaves on a branch share
// its transform, even the hanging lantern flowers below the outer canopy.
function worldtree(add,cloth,compact){
  const bark='#804426',sap='#eba53e',under='#195b4b',pine='#4b9532',bud='#ff81b0';
  function cluster(p,x,y,z,w,k){
    addPart(p,'sphere',under,x,y-.184,z,w,.656*w,.977*w);
    addPart(p,'sphere',k%2?'#82c432':pine,x,y+.041,z,w*.951,w*.667,w*.899,0,k*.613,.286);
    addPart(p,'rock',k%2?'#c6eb66':'#8ec63d',x-.159,y+.279,z+.075,w*.759,w*.489,w*.74);
    if(!compact)for(let i=0;i<3;i++)addPart(p,'rock',i===0?bud:'#fffbb1',x+.405*sin(k+i),y+.242+.167*cos(i),z+.38*w,.245,.231,.248);
  }
  legs(add,.489,1.267,0,'worldtree');
  const b=add('body',null,0,1.267,0);
  addPart(b,'taper',bark,0,.427,0,1.819,1.994,1.39);
  addPart(b,'taper','#442624',0,1.107,0,2.26,1.195,1.71,PI);
  for(let i=0;i<6;i++){
    const a=i*PI/3;
    addPart(b,'taper',i%2?bark:'#a35929',sin(a)*.639,.536,cos(a)*.588,.469,2.362,.429,0,a,-.367);
  }
  addPart(b,'leaf',sap,0,.378,.828,1.019,1.071,.365);
  addPart(b,'leaf',leaf,0,.37,.943,.669,.702,.255);
  const h=add('head','body',0,1.519,.395);
  addPart(h,'taper',bark,0,.128,0,1.629,1.639,1.542,PI);
  for(let i=-2;i<=2;i++){
    addPart(h,'fang',i%2?pine:under,.191*i,-.526+.057*Math.abs(i),.765,.763,1.134-.105*Math.abs(i),.297,-.066,0,i*.199);
  }
  addPart(h,'rock',sap,0,.152,.851,.346,.496,.409);
  for(const d of sides){
    addPart(h,'rock','#2f1a25',d*.351,.269,.638,.711,.546,.348);
    addPart(h,'rock',leaf,d*.333,.199,.794,.372,.198,.186,0,d*.16,d*.227);
    addPart(h,'leaf',sap,d*.431,.469,.765,.672,1.077,.251,0,d*.151,-d*.953);
    addPart(h,'leaf',pine,d*.317,-.165,.916,.541,.803,.285,0,d*.151,d*.987);
    bone(h,bark,[d*.373,.152,0],[d*1.442,1.345,-.096],.591);
    bone(h,sap,[d*1.093,.886,-.024],[d*1.976,1.26,.064],.276,true);
    cluster(h,d*1.212,1.165,-.036,1.565,d);
    bone(h,bark,[d*1.214,1.192,.227],[d*1.779,1.751,.09],.257);
    bone(h,sap,[d*1.724,1.731,.071],[d*1.929,2.25,.06],.185,true);
    addPart(h,'leaf',pine,d*1.541,1.831,.185,.581,.804,.21,-.239,.271,d*.272);
    addPart(h,'rock',leaf,d*1.515,.617,.217,.286,.598,.281);
    addPart(h,'drum',gold,d*1.515,.888,.218,.345,.087,.344);
    addPart(h,'drum',gold,d*1.515,.451,.218,.229,.061,.224);
    const arm=add('arm'+side(d),'body',d*1.093,1.193,.105);
    addPart(arm,'taper',bark,0,-.475,.052,.757,1.235,.745,-.147);
    addPart(arm,'drum',cloth,0,-.302,0,.898,.544,.898,-.137);
    addPart(arm,'drum',gold,0,-.543,.062,.937,.08,.892,-.129);
    cluster(arm,.21*d,.07,-.117,1.2,0);
    const hand=add('hand'+side(d),'arm'+side(d),0,-.901,.198);
    addPart(hand,'taper','#a85c31',0,-.428,.249,.948,1.258,1.009,-.571);
    addPart(hand,'armor',bark,0,-.839,.574,.9,.718,.806);
    for(let i=-1;i<=1;i++)bone(hand,bark,[.262*i,-.799,.753],[.385*i,-1.315,1.157-.103*Math.abs(i)],.323,true);
    addPart(hand,'leaf',leaf,0,-.438,.792,.755,.58,.159,.366);
  }
  cluster(h,0,1.69,-.444,2.086,2);
  cluster(h,0,1.265,.326,1.414,5);
  addPart(h,'leaf',sap,0,.718,.827,.487,.85,.205);
  addPart(h,'rock',leaf,0,.765,.954,.161,.378,.236);
  return {height:5.47,scale:1.049};
}

// Fin and tail segments flex in a travelling wave, with crystal vanes in
// place of feathers. The jaw opens at contact to reveal the lightning core.
function leviathan(add,cloth){
  const sea='#165e96',sky='#62a7ea',navy='#232951';
  const b=add('body',null,0,.126,-.17);
  addPart(b,'sphere',sea,0,0,0,2.073,1.783,3.748);
  addPart(b,'armor',ivory,0,-.459,.056,1.746,.994,3.229);
  for(let j=0;j<3;j++){
    addPart(b,'armor',j===1?cloth:navy,0,.084,.617-.736*j,2.128-.239*j,1.783-.164*j,.926,half);
    addPart(b,'drum',j===1?gold:arc,0,.056,.275-.695*j,1.928-.225*j,.165,1.664-.167*j,half);
    addPart(b,'pyramid',arc,0,1.039-.146*j,.271-.627*j,.339,.961,.582,-.641);
  }
  const h=add('head','body',0,.092,1.234);
  addPart(h,'sphere',sea,0,.063,.395,2.222,1.696,2.216);
  addPart(h,'armor',navy,0,-.067,1.132,1.607,.687,1.423);
  addPart(h,'armor',sky,0,.095,1.094,1.715,.617,1.444);
  addPart(h,'rock',arc,0,-.389,.906,.991,.65,1.08);
  const j=add('jaw','head',0,-.462,.375);
  addPart(j,'armor',navy,0,-.159,.532,1.558,.629,1.851);
  addPart(j,'armor',ivory,0,-.236,.533,1.632,.494,1.852);
  for(const d of sides){
    addPart(h,'rock',dark,d*.756,.203,.912,.624,.505,.659,0,d*.16,d*.377);
    addPart(h,'rock',arc,d*.853,.229,1.061,.459,.161,.488,0,d*.196,d*.31);
    addPart(h,'leaf',gold,d*.836,.486,.876,.538,.959,.383,0,d*.664,-d*1.051);
    bone(h,ivory,[d*.661,.402,.563],[d*1.202,1.002,-.128],.361);
    bone(h,arc,[d*1.178,.971,-.105],[d*1.363,1.348,-1.026],.298,true);
    addPart(h,'bolt',arc,d*1.071,-.131,.127,.826,.666,.159,0,d*half,.495);
    for(let i=0;i<4;i++){
      addPart(h,'cone',ivory,d*(.666-.059*i),-.439,.849+.277*i,.211,.465-i*.043,.196,PI);
      addPart(j,'cone',ivory,d*.54,.024,.46+.26*i,.147,.284,.163);
    }
    const wing=add('wing'+side(d),'body',d*.88,.18,.185);
    addPart(wing,'sail',navy,0,0,.221,2.687,2.825,.238,half);
    for(let i=0;i<4;i++){
      const tip=[2.695-i*.457,.147,-.023-i*.564];
      bone(wing,i%2?sky:arc,[0,.024,.683-.326*i],tip,.302,true);
    }
    addPart(wing,'pinion',cloth,0,.067,.23,1.67,2.16,.216,half);
    addPart(wing,'pinion',gold,0,.14,.574,1.893,.574,.187,half);
    for(let j=0;j<3;j++)addPart(wing,'bolt',arc,1.484-j*.429,.136,-.438-j*.205,.498,.717,.085,half,0,j*.142);
  }
  addPart(h,'leaf',arc,0,.77,.721,.722,1.151,.307,-.584);
  addPart(h,'leaf',gold,0,.609,1.077,.643,.783,.166,-1.082);
  addPart(h,'rock',arc,0,.723,1.101,.233,.155,.361,-1.082);
  const tail=add('tail','body',0,.124,-1.218);
  const end=add('fluke','tail',0,0,-1.119);
  addPart(tail,'taper',sea,0,0,-.497,1.274,1.639,1.346,-half);
  addPart(tail,'drum',arc,0,0,-.691,1.146,.159,1.12,-half);
  addPart(end,'taper',navy,0,0,-.518,.913,1.439,.91,-half);
  for(const d of sides){
    addPart(end,'leaf',sky,d*.607,.157,-1.15,1.642,1.857,.298,half,d*.36,d*1.032);
    addPart(end,'leaf',arc,d*.787,.333,-1.109,.745,1.705,.137,half,d*.313,d*1.071);
  }
  return {height:2.55,scale:1.028};
}

function archon(add,cloth){
  const white='#fff5db',silk='#ad1934',peach='#fb914e',veil='#53233c';
  const b=add('body',null,0,1.88,0);
  addPart(b,'taper',white,0,-.704,0,1.674,1.989,1.361);
  addPart(b,'taper',gold,0,-1.531,0,1.721,.197,1.415);
  addPart(b,'sash',silk,0,-.422,.645,.574,1.838,.092,-.157);
  addPart(b,'taper',gold,0,.437,0,1.645,1.245,1.211,PI);
  addPart(b,'armor',white,0,.712,.101,1.508,.891,1.294);
  addPart(b,'drum',gold,0,.148,.034,1.262,.153,1.155);
  addPart(b,'leaf',peach,0,.579,.735,.874,.988,.201);
  addPart(b,'leaf',sun,0,.586,.829,.491,.625,.183);
  const h=add('head','body',0,1.269,.149);
  addPart(h,'sphere',veil,0,.162,0,1.106,1.176,.992);
  addPart(h,'armor',gold,0,.434,-.05,1.302,.779,1.112);
  addPart(h,'leaf',white,0,.766,.341,.715,1.222,.246);
  addPart(h,'blade',gold,0,-.252,.568,.657,1.177,2.441);
  const ring=add('halo','body',0,1.487,-.448);
  addPart(ring,'torus',gold,0,0,0,2.384,2.384,1.738);
  addPart(ring,'torus',sun,0,0,.077,2.084,2.084,1.454);
  for(let i=0;i<12;i++){
    const a=PI*i/6;
    addPart(ring,'rock',i%3?grace:sun,1.358*sin(a),1.358*cos(a),0,.225,i%3?.519:.785,.266,0,0,-a);
  }
  for(const d of sides){
    addPart(h,'box',sun,d*.22,.216,.469,.295,.091,.126,0,d*.268,d*.176);
    addPart(h,'leaf',gold,d*.446,.078,.314,.562,1.167,.251,0,d*.225,-d*.181);
    addPart(h,'leaf',silver,d*.685,.592,.11,.616,1.134,.157,-.411,0,-d*.64);
    addPart(b,'mantle',cloth,.528*d,.754,-.515,.887,2.051,.145,.292,0,d*.192);
    const p=add('arm'+side(d),'body',d*.846,.926,.187);
    addPart(p,'armor',silk,0,-.496,0,.521,1.156,.444);
    addPart(p,'armor',gold,0,0,0,.79,.726,.831);
    addPart(p,'armor',cloth,0,.194,0,.852,.711,.884);
    addPart(p,'rock',grace,0,.151,.426,.271,.356,.201);
    const hand=add('hand'+side(d),'arm'+side(d),0,-.777,.032);
    addPart(hand,'taper',white,0,-.139,.235,.711,.914,.666,-.998,0,0);
    addPart(hand,'drum',gold,0,-.259,.49,.553,.223,.568,-.993);
    addPart(hand,'armor',veil,0,-.351,.726,.479,.461,.489);
    const wing=add('wing'+side(d),'body',d*.608,.991,-.572);
    // Long primary feathers and a shorter, swept-down secondary wing.
    for(let i=0;i<6;i++){
      const r=.737+.148*i,x=.889+i*.132,y=1.196-i*.26;
      addPart(wing,'leaf',i%2?ivory:white,x,y,-.072*i,1.024,2.995-.095*i,.243,-.147,.398,-r);
      if(i<3)addPart(wing,'leaf',gold,x-.107,y+.069,.118-.071*i,.338,2.853-.091*i,.15,-.147,.398,-r);
    }
    addPart(wing,'leaf',gold,.776,.587,.224,1.499,1.992,.218,0,.483,-.895);
    addPart(wing,'leaf',cloth,.781,.599,.345,1.015,1.638,.191,0,.483,-.895);
    for(let i=0;i<4;i++)
      addPart(wing,'leaf',i%2?white:peach,1.24-.206*i,-.459-.169*i,-.244,1.027,2.253-i*.124,.221,-.108,.355,-1.766-.192*i);
  }
  const lamp=add('lantern','handL',0,.317,.802);
  addPart(lamp,'rock',grace,0,.172,0,.728,.955,.728);
  for(const d of sides)addPart(lamp,'taper',gold,0,.183+d*.471,0,.824,.24,.824,d===1?0:PI);
  for(let j=0;j<4;j++)addPart(lamp,'box',gold,.332*sin(j*half),.187,.332*cos(j*half),.081,.881,.081);
  addPart(lamp,'band',sun,0,.854,0,.429,.43,.429);
  const sword=add('blade','handR',0,-.349,.73);
  addPart(sword,'cylinder',bronze,0,.063,0,.131,1.039,.13);
  addPart(sword,'leaf',gold,0,.416,0,.786,1.369,.222,0,0,half);
  addPart(sword,'blade',gold,0,.366,0,2.182,2.712,4.864);
  addPart(sword,'blade',silver,0,.456,.046,1.706,2.498,4.589);
  addPart(sword,'leaf',grace,0,.817,.272,.566,1.197,.159);
  return {height:5.886,scale:1.032};
}

export const legendFigures={colossus,mammoth,titan,worldtree,leviathan,archon};
