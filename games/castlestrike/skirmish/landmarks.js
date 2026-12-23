import { part } from '../src/model-parts.js';

// Each district's palette carries across the hall, forge and college. The
// commander owns the pennant, so architecture remains legible in mirrors.
const ivory='#eddbb6',gold='#f8bd4c',bone='#dfd5ae',iron='#322c3c';
export const houses={
  alliance:{wall:ivory,shadow:'#766476',roof:'#245bb8',ridge:'#428df4',edge:gold,light:'#ffbd3b'},
  horde:{wall:'#9b512a',shadow:'#422222',roof:'#bb3117',ridge:'#f4671a',edge:'#efa638',light:'#ff7a0c'},
  undead:{wall:'#625977',shadow:'#282337',roof:'#462b73',ridge:'#8556ae',edge:bone,light:'#58ff9c'},
  grove:{wall:'#87522e',shadow:'#44271d',roof:'#18734e',ridge:'#8fc342',edge:'#dfa945',light:'#74ffd0'},
  storm:{wall:'#7788a2',shadow:'#253550',roof:'#356e9b',ridge:'#68bcdb',edge:'#c5e0ef',light:'#78efff'},
  oath:{wall:'#ecd9bb',shadow:'#5a3b4b',roof:'#891c40',ridge:'#d03a51',edge:gold,light:'#ff4e72'},
};

const side=[-1,1], pi=Math.PI;
const box=(p,...a)=>part(p,'box',...a);
const round=(p,c,x,y,z,w,h,d=w)=>part(p,'drum',c,x,y,z,w,h,d);
const cap=(p,c,x,y,z,w,h,d=w)=>part(p,'spire',c,x,y+h*.5,z,w,h,d);
const gem=(p,c,x,y,z,w,h,d=w)=>part(p,'rock',c,x,y,z,w,h,d);

// Seen from above, the devices face the camera on the front slope.
function badge(p,f,x,y,z,w){
  const {edge,light,shadow}=houses[f];
  function stamp(kind,c,a,b,width,height,rot=0,layer=0){
    const depth=.078*layer;
    part(p,kind,c,x+w*a,y+w*(b*.8+depth*.6),z+w*(-b*.6+depth*.8),
      w*width,w*height,w*.107,-.644,0,rot);
  }
  if(f==='alliance'){
    for(let i=0;i<4;i++)stamp('box',edge,0,0,.109,i%2?.87:1.12,i*pi/4);
    stamp('rock',shadow,0,0,.72,.72,0,1);
    stamp('rock',light,0,0,.54,.54,0,2);
  }else if(f==='horde'){
    for(let i=-1;i<=1;i++)stamp('fang',i?bone:edge,.34*i,0,.58,i?.66:.96,-i*.21);
  }else if(f==='undead'){
    stamp('leaf',edge,0,0,1.37,1.1);
    stamp('leaf',shadow,0,0,1.14,.95,0,1);
    stamp('leaf',light,0,0,.68,.71,0,2);
  }else if(f==='grove'){
    for(const d of side)stamp('leaf',edge,d*.27,0,.732,.87,-d*.91);
    stamp('leaf',light,0,.18,.94,.92,0,1);
  }else if(f==='storm'){
    stamp('bolt',light,0,0,1.1,1.13);
  }else{
    for(let j=0;j<4;j++)stamp('box',edge,0,0,.088,j%2?.94:1.18,j*pi/4);
    stamp('torus',edge,0,0,.85,.85,0,1);
    stamp('leaf',light,0,0,.78,.73,0,2);
  }
}

function lantern(p,c,x,y,z,size){
  round(p,c.shadow,x,y,z,.98*size,.26*size);
  round(p,c.edge,x,y+.13*size,z,1.1*size,.13*size);
  gem(p,c.light,x,y+.5*size,z,.77*size,1.07*size);
  cap(p,c.light,x,y+.51*size,z,.51*size,.92*size);
}

function portal(p,c){
  for(let j=0;j<4;j++){
    box(p,c.wall,0,.09+j*.16,4.2-j*.33,3.26-j*.19,.25,.41);
    box(p,c.roof,0,.24+j*.16,4.2-j*.33,1.44,.08,.39);
  }
  part(p,'arch',c.shadow,0,1.95,2.57,3.44,3.74,1.51);
  part(p,'arch',c.edge,0,1.98,3.37,2.65,3.38,.14);
  part(p,'arch',iron,0,1.92,3.48,2.28,3.1,.16);
  for(let i=-2;i<=2;i++){
    box(p,i%2?'#4f3029':'#743e27',i*.37,1.82,3.59,.33,2.5-.17*i*i,.13);
  }
  for(const y of [1.36,2.21])box(p,iron,0,y,3.69,1.93,.15,.12);
  for(const d of side){
    round(p,c.wall,d*1.51,1.14,3.28,.63,2.26);
    lantern(p,c,d*1.51,2.27,3.28,.68);
  }
}

// Cinderclan. A broad hide roof, bone jaws and lookout platforms.
function warLodge(p,c,level){
  const y=4.25+(level-1)*.73;
  round(p,c.shadow,0,y*.5,-.42,7.25,y,6.23);
  for(let j=0;j<14;j++){
    const a=j*pi/7;
    round(p,j%2?'#633322':c.wall,3.31*Math.sin(a),y*.5,-.42+2.78*Math.cos(a),.73,y);
  }
  for(const h of [.6,y-.91,y])round(p,iron,0,h,-.42,7.81,.38,6.91);
  for(let j=0;j<3;j++){
    const w=8.47-2.06*j;
    round(p,j?c.edge:c.shadow,0,y+j*.92,-.7,w,.22,w*.86);
    if(level<3)cap(p,j===2?c.ridge:c.roof,0,y+.08+j*.92,-.7,w,3.17-j*.29,w*.86);
    else if(j<2)part(p,'taper',c.roof,0,y+.67+j*.92,-.7,w,1.36,w*.86);
  }
  if(level===3){
    // Iron crown around the signal fire, with a clear gap for the mast.
    round(p,iron,0,y+2.18,-.74,4.28,.55);
    round(p,c.edge,0,y+2.47,-.74,4.19,.13);
    round(p,c.light,0,y+2.55,-.74,3.51,.14);
    for(let j=0;j<8;j++){
      const a=j*pi/4,x=Math.sin(a),z=Math.cos(a);
      cap(p,iron,1.89*x,y+2.31,-.74+1.89*z,.73,j%2?.84:1.34);
      cap(p,j%2?c.light:'#ffd572',1.16*x,y+2.58,-.74+1.16*z,.78,j%2?1.72:1.08);
    }
  }
  for(const d of side){
    // Dark leather seams separate the front hide from the side panels.
    const seam=(color,w,up)=>level<3
      ?box(p,color,d*.94,y+2.14+up,1.23+up,w,5.34,.28,-.55,0,d*.31)
      :box(p,color,d*1.37,y+1.19+up,1.82+up,w,2.95,.28,-.55,0,d*.31);
    seam(c.shadow,.21,0);
    if(level>=2){
      seam(c.edge,.09,.08);
      if(level===2)box(p,c.shadow,d*2.18,y+1.89,.55,.25,4.73,.27,-.34,0,d*.76);
      else box(p,c.shadow,d*2.76,y+1.16,.73,.25,3.13,.27,-.34,0,d*.76);
    }
    for(const back of [false,true]){
      const x=d*(back?3.16:3.05),z=back?-1.98:2.21;
      const h=back?[0,4.37,6.77,7.8][level]:[0,2.15,2.7,4.15][level];
      round(p,c.wall,x,h*.5,z,1.39,h);
      for(const k of [.31,h-.19])round(p,iron,x,k,z,1.72,.4);
      if(back&&level>1){
        round(p,c.wall,x,h+.13,z,2.12,.38);
        for(const k of side)part(p,'spire',bone,x+.74*k,h+.75,z,.48,1.32,.48,0,0,-k*.35);
        lantern(p,c,x,h+.38,z,1.07);
      }else{
        cap(p,bone,x,h,z,1.04,1.1+.38*level);
      }
    }
    // Hinged ivory horns grow up past the eaves.
    const reach=level*.47;
    part(p,'taper',bone,1.75*d,y-.22,2.65,1.02,2.78,.98,.04,0,-d*.86);
    part(p,'spire',ivory,3.08*d,y+1.5+reach*.5,2.71,.71,2.36+reach,.71,0,0,-d*.31);
    if(level===3)part(p,'spire',bone,3.66*d,6.91,.69,.68,3.9,.68,0,0,-d*.39);
    if(level>=2){
      part(p,'sash',iron,d*3.05,level===3?3.21:1.68,2.91,.98,1.55,.16);
      part(p,'fang',c.edge,d*3.05,level===3?3.05:1.52,3,.9,1.04,.16);
    }
  }
  box(p,iron,0,y-.27,3.03,3.5,1.12,.51);
  part(p,'shield',c.shadow,0,y-.09,3.42,2.19,1.98,.18,-.64);
  badge(p,'horde',0,y+.03,3.65,1.65);
}

// Veilbound. Crooked lancets surround a skull lit from within.
function ossuary(p,c,level){
  const h=5.4+.52*level;
  round(p,c.shadow,0,h*.5,-.7,6.17,h,5.76);
  round(p,c.wall,0,h-.25,-.7,6.52,.66,5.97);
  cap(p,c.roof,0,h,-.7,6.9,2.46+.49*level,6.52);
  for(const d of side){
    for(let j=0;j<2;j++){
      const x=d*(j?2.82:2.97),z=j?-1.77:1.44;
      const y=j?4.3+level*1.02:2.32+level*.67;
      round(p,c.shadow,x,y*.5,z,1.71,y);
      for(const a of [-.67,0,.67]){
        const rx=x+.82*Math.sin(a),rz=z+.82*Math.cos(a);
        part(p,'arch',c.light,rx,y*.65,rz,.24,y*.51,.12,0,a);
      }
      for(const k of [.37,y-.3])round(p,c.wall,x,k,z,2.02,.6);
      round(p,bone,x,y,z,2.09,.17);
      cap(p,c.ridge,x,y,z,2.1,1.09);
      part(p,'spire',c.roof,x+.18*d,y+1.61,z,1.62,2.59+level*.41,1.62,0,0,-d*.15);
      if(level===3||j&&level===2)gem(p,c.light,x+.47*d,y+3.62,z,.54,1.12);
    }
    // Ivory buttresses follow the roofline, converging at the lantern.
    if(level>=2)part(p,'box',bone,1.08*d,h+1.57,1,.19,4.83,.21,-.51,0,d*.5);
    if(level===3){
      part(p,'spire',bone,d*1.26,h+3.05,-1.4,.86,3.56,.81,0,0,-d*.32);
      part(p,'spire',c.shadow,d*3.68,h+1.03,-.58,.89,4.72,.87,0,0,-d*.36);
      part(p,'spire',bone,d*2.1,6.85,1.13,.62,3.12,.7,0,0,-d*.33);
    }
  }
  if(level===3){
    round(p,bone,0,h+2.44,-.96,2.89,.43);
    round(p,c.shadow,0,h+2.73,-.96,3.29,.27);
    gem(p,c.light,0,h+3.21,-.74,2.67,3.04);
  }
  // The mask has projecting brows, recessed eye lights and four teeth.
  gem(p,bone,0,5.34,2.1,5.59,4.3,3.47);
  for(const d of side){
    part(p,'rock',c.shadow,d*.88,5.95,3.33,1.79,1.44,.84,-.48,0,d*.18);
    part(p,'leaf',c.light,d*.87,6.12,3.71,1.36,.98,.22,-.6,0,-d*.91);
    part(p,'spire',bone,d*1.92,6.71,2.45,.79,2.75,.87,0,0,-d*.54);
    for(const j of [1,2])part(p,'fang',bone,d*(j-.5)*.46,4.42,3.74,.82,j===1?.91:1.49,.58,-.1);
  }
  cap(p,c.shadow,0,4.82,3.79,.69,.74,.46);
}

function leaves(p,c,x,y,z,w){
  gem(p,c.roof,x,y,z,w,w*.56,w*.98);
  gem(p,'#4a9a43',x-.08*w,y+w*.12,z-.02*w,w*.86,w*.51,w*.84);
  gem(p,c.ridge,x,y+w*.22,z+.02*w,w*.67,w*.4,w*.59);
}

// Briarwild. Heavy spreading roots hold up platforms between living boughs.
function treeHall(p,c,level){
  part(p,'taper',c.wall,0,3.61,-.93,5.73,7.21,5.04);
  for(let i=1;i<8;i++){
    const a=i*pi/4,x=Math.sin(a),z=Math.cos(a);
    part(p,'taper',i%2?c.wall:c.shadow,x*2.53,1.53,z*2.69,.98,4.56,1.35,-.79*z,0,.79*x);
  }
  const h=5.6+.87*level;
  for(const d of side){
    for(let i=0;i<level;i++){
      const y=h-1.3-i*.44,z=-1.65+i*1.71;
      part(p,'drum',c.wall,d*2.02,y*.5,z,1.36,y*1.19,1.51,0,0,-d*.5);
      leaves(p,c,d*2.79,y,z,3.76-i*.28);
      if(i===level-1){
        round(p,c.edge,d*3.12,y-1.64,z,2.2,.21);
        gem(p,c.light,d*3.17,y-1.08,z+1.04,.75,1.4);
      }
    }
    round(p,c.shadow,d*2.41,1.42,2.17,1.14,2.92);
    round(p,c.edge,d*2.41,2.61,2.17,1.53,.28);
    gem(p,c.light,d*2.41,3.16,2.17,1.21,1.86);
    part(p,'leaf',c.roof,d*2.88,3.85,2.23,1.22,2.59,.42,-.29,0,-d*.53);
  }
  round(p,c.edge,0,4.19,-.39,5.26,.26);
  for(let j=-1;j<=1;j++)part(p,'arch',c.light,j*.89,5.2,1.21,.45,1.31,.31);
  leaves(p,c,0,h,-.91,5.44);
  if(level===3){
    for(const d of side)part(p,'leaf',c.edge,d*1.24,h+1.15,-1,1.82,2.28,.48,0,0,-d*.82);
    gem(p,c.light,0,h+1.77,-1,1.51,2.35);
  }
  for(let i=-2;i<=2;i++)leaves(p,c,i*.78,3.8-.14*Math.abs(i),2.59,1.96);
  badge(p,'grove',0,4.35,3.63,1.96);
}

// Stormkin. A stack of basalt outcrops around a blue lightning conductor.
function monolith(p,c,level){
  const h=4.56+level*.68;
  for(let i=0;i<3;i++){
    const y=[0,2.41,h][i],height=[2.41,h-2.41,1.78][i];
    part(p,'armor',i===2?c.roof:c.wall,0,y+height*.5,-.76,7.26-i*1.34,height,6.31-i);
    round(p,c.shadow,0,y+.19,-.76,7.18-i*1.27,.44,6.61-i);
    round(p,c.edge,0,y+.43,-.76,7.25-i*1.27,.13,6.74-i);
  }
  for(const d of side){
    for(let j=0;j<3;j++){
      const x=d*(j===1?3.64:2.91),z=-2.33+j*2.18;
      const y=h+.69-1.45*j+(j===0?(level-1)*.48:0);
      part(p,'facet',c.shadow,x,y*.5,z,1.71,y,1.76);
      part(p,'facet',c.wall,x,y*.63,z,1.78,y*.68,1.81);
      part(p,'bolt',c.light,x,y-.91,z+.92,.99,1.38,.15);
      for(const k of [y-.08,.73])round(p,c.edge,x,k,z,1.97,.24);
      if(j<level-1){
        gem(p,c.light,x,y+.79,z,1.27,2.56);
        for(const v of side)part(p,'spire',c.edge,x+.61*v,y+.65,z,.42,1.66,.55,0,0,v*.18);
      }else round(p,c.roof,x,y+.15,z,1.49,.24);
    }
  }
  for(const d of side){
    part(p,'taper',c.ridge,d*.83,h+1.44,-.92,1.43,2.19,1.7,0,0,d*.23);
    part(p,'spire',c.light,d*.84,h+2.34,-.92,.71,1.12,.74,0,0,-d*.31);
  }
  if(level>=2)for(const d of side){
    part(p,'bolt',c.light,d*1.2,h+1.12,1.01,.98,1.33,.21,-.47);
  }
  gem(p,c.light,0,h+1.44,-.93,1.94,4.14);
  part(p,'shield',c.edge,0,4.33,2.68,3.98,2.76,.77,-.68);
  part(p,'shield',c.shadow,0,4.52,2.95,3.27,2.51,.55,-.68);
  badge(p,'storm',0,4.78,3.45,2.13);
}

// Oathbound. Twin belfries, a great rose window and vaulted red nave.
function basilica(p,c,level){
  const y=5.06+(level-1)*.65;
  box(p,c.wall,0,y*.5,-.24,4.43,y,6.13);
  part(p,'arch',c.edge,0,y-.43,2.72,3.88,4.84,.64);
  for(const d of side){
    box(p,c.roof,1.21*d,y+.83,-.37,3.28,.29,6.99,0,0,-d*.67);
    box(p,c.edge,1.21*d,y+.83,3.12,3.28,.23,.22,0,0,-d*.67);
    for(let j=0;j<2;j++){
      const x=d*2.77,z=j?-1.76:1.34,h=j?y-1.2+(level-1)*.64:y+.29;
      box(p,c.wall,x,h*.5,z,1.86,h,1.93);
      for(const dz of [-.8,.83])box(p,ivory,x+d*.89,h*.5,z+dz,.34,h,.39);
      for(const up of [.73,2.56,h-.33])box(p,c.edge,x,up,z,2.12,.21,2.15);
      for(const dx of [-.34,.34]){
        part(p,'arch',c.shadow,x+dx,h-1.47,z+.99,.61,1.83,.23);
        part(p,'arch',c.light,x+dx,h-1.47,z+1.14,.34,1.35,.13);
      }
      if(!j){
        part(p,'sash',c.edge,x,1.72,z+1.09,1.41,1.96,.18);
        part(p,'sash',c.roof,x,1.71,z+1.19,1.11,1.76,.12);
        box(p,c.edge,x,1.71,z+1.29,.16,1.14,.11);
        box(p,c.edge,x,1.9,z+1.29,.72,.16,.11);
      }
      const roof=j&&level===1?1.09:j&&level===3?4.55:2.43+(level-1)*.35;
      box(p,c.shadow,x,h,z,2.31,.21,2.32);
      part(p,'pyramid',c.roof,x,h+.05+roof*.5,z,3.31,roof,3.31,0,pi/4);
      cap(p,c.ridge,x,h+roof*.64,z,1.34,roof*.6);
      gem(p,c.edge,x,h+roof*1.25,z,.65,1.09);
      if(level===3){
        box(p,c.edge,x,h+roof*1.25+.87,z,.16,1.41,.16);
        box(p,c.edge,x,h+roof*1.25+1.05,z,.89,.16,.16);
      }
    }
  }
  box(p,c.edge,0,y+1.94,-.31,.25,.24,7.25);
  if(level>=2){
    round(p,c.wall,0,y+1.86,-.97,2.71,1.71);
    round(p,c.edge,0,y+2.72,-.97,3.19,.32);
    cap(p,c.ridge,0,y+2.77,-.97,3.01,level===3?2.76:1.65);
  }
  part(p,'drum',c.shadow,0,y-.41,3.21,3.24,.3,3.24,.93);
  badge(p,'oath',0,y-.29,3.37,2.81);
}

const halls={horde:warLodge,undead:ossuary,grove:treeHall,storm:monolith,oath:basilica};
export function buildHall(p,f,level,mast){
  const c=houses[f];
  round(p,c.shadow,0,.28,0,8.56,.55,8.21);
  round(p,c.wall,0,.6,0,8.09,.21,7.65);
  portal(p,c);
  halls[f](p,c,level);
  box(p,c.edge,0,mast-1.34,-.97,.16,4.29,.16);
  gem(p,c.edge,0,mast+.71,-.97,.51,.89);
}

export function sunCrest(p,level){
  // A winged sun above the doors replaces the old plain jewel.
  for(const d of side){
    for(let j=0;j<level;j++){
      part(p,'leaf',j%2?ivory:gold,d*(1.1-.12*j),4.53-j*.23,3.79,.86,1.27,.18,-.63,0,-d*1.08);
    }
  }
  badge(p,'alliance',0,4.48,4.16,1.45);
}

// Extra buildings share their work surfaces. Roofs, frameworks, lit
// interiors, and the object suspended above the school are district-specific.
export function dress(p,f,kind){
  const c=houses[f];
  const dye={
    '#b3a391':c.wall,'#736773':c.shadow,'#eddbb6':c.edge,'#f8bd4c':c.edge,
    '#ab6542':c.roof,'#74618f':c.roof,'#9893ba':c.ridge,
    '#9a3225':c.roof,'#dd5f25':c.ridge,'#855048':c.wall,
    '#51358b':c.roof,'#8b64d2':c.ridge,'#60f5ff':c.light,'#ffbd3b':c.light,
    '#ba7740':c.edge,'#ff6814':c.roof,
  };
  for(const item of p)item.color=dye[item.color]??item.color;
  if(kind==='forgeSite'||kind==='academySite'){
    const forge=kind==='forgeSite',z=forge?-2.23:-1.65,x=forge?2.31:1.78,h=forge?2.85:2.51;
    for(const d of side){
      if(f==='horde'||f==='undead')cap(p,f==='horde'?bone:c.roof,x*d,h,z,.76,1.36);
      else if(f==='grove')leaves(p,c,x*d,h,z,1.85);
      else if(f==='storm')gem(p,c.light,x*d,h+.33,z,.85,1.36);
      else if(f==='oath')part(p,'pyramid',c.ridge,x*d,h+.21,z,1.66,1.23,1.66,0,pi/4);
    }
    badge(p,f,0,forge?1.25:1.06,forge?2.43:.41,forge?1.24:1.58);
  }else if(kind==='armory'||kind==='academy'){
    const smith=kind==='armory';
    for(const d of side){
      const x=d*(smith?2.18:1.91),z=smith?1.05:1.64,h=smith?3.27:3.49;
      if(f==='horde'){
        part(p,'spire',bone,x,h,z,1.18,4.45,1.16,0,0,-d*.54);
        part(p,'spire',bone,x,h+.31,-1.66,1.23,3.54,1.14,0,0,-d*.82);
        if(smith)part(p,'box',iron,d*1.44,4.1,.36,.35,3.43,.31,-.37,0,d*.95);
      }else if(f==='undead'){
        cap(p,c.shadow,x,h-.48,z,1.56,3.05);
        gem(p,c.light,x,h+2.58,z,.77,1.17);
        if(smith){
          cap(p,c.roof,d*2.24,3.36,-.96,1.76,3.52);
          part(p,'leaf',c.light,d*.67,4.33,.9,.88,.83,.34,-.84,0,-d*.87);
        }
      }else if(f==='grove'){
        leaves(p,c,x,h+.6,z,2.97);
        leaves(p,c,x*.63,h+.79,z+1.16,2.11);
      }else if(f==='storm'){
        part(p,'facet',c.shadow,x,h-.98,z,1.35,3.49,1.51);
        round(p,c.edge,x,h+.7,z,1.6,.29);
        gem(p,c.light,x,h+1.22,z,1.16,2.23);
      }else if(f==='oath'){
        part(p,'pyramid',c.roof,x,h+.94,z,2.71,3.25,2.71,0,pi/4);
        gem(p,c.edge,x,h+2.58,z,.58,.96);
        if(smith)box(p,c.edge,d*1.21,4.21,.29,3.28,.19,.32,0,0,-d*.65);
      }
    }
    if(smith)badge(p,f,0,3.98,3.31,1.25);
  }else if(kind==='astrolabe'){
    if(f==='horde'){
      for(const d of side)part(p,'fang',bone,d*.66,.09,0,1.24,2.05,.72,0,0,-d*.3);
      gem(p,c.light,0,.13,0,1.52,2.23);
    }else if(f==='undead'){
      gem(p,bone,0,0,0,2.45,2.24,2.05);
      for(const d of side){
        for(const v of side)gem(p,c.light,d*.39,.16,.84*v,.71,.69);
        box(p,bone,d*.31,-.96,0,.49,.73,1.15);
      }
    }else if(f==='grove'){
      for(let i=0;i<6;i++){
        const a=pi*i/3;
        part(p,'leaf',c.ridge,Math.sin(a),0,Math.cos(a),1.63,2.02,.56,.81,a);
      }
      gem(p,c.light,0,.48,0,1.45,2.61);
    }else if(f==='storm'){
      for(const k of side)part(p,'bolt',c.light,0,.1,0,1.83,2.79,.25,0,k*pi/4);
    }else if(f==='oath'){
      for(const k of side)part(p,'torus',c.edge,0,.1,0,2.87,2.87,2.87,0,k*pi/4);
      gem(p,c.light,0,.1,0,1.84,2.84);
    }
  }
}
