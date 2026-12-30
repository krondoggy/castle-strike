import { part as put } from './model-parts.js';

// The hired camps. Team color stays on the chest, shoulders and cape, and
// each camp keeps one head shape: hoods, slab jaws, bear muzzles or long noses.
const sides=[-1,1], {PI}=Math;
const soot='#1b1924', bone='#fff0cc', steel='#93a4b5', wood='#6d3f26';

function reaver(id,h,{skin,fabric,glow,trim}){
  const w=1.02;
  put(h,'sphere',skin,0,.24,.05,.86,.9,.84);
  put(h,'sphere',fabric,0,.37,-.12,w*1.14,1.08,.99);
  put(h,'cone',fabric,0,.52,-.55,.66,.86,.6,-1.95);
  put(h,'armor',soot,0,.02,.27,.8,.4,.6);
  for(const d of sides)put(h,'box',glow,d*.19,.28,.47,.2,.075,.05,0,d*.24,d*.2);
  if(id==='hatchet')put(h,'sash',trim,0,.52,.4,.95,.17,.13);
}
function ogre(id,h,{skin,trim,glow}){
  put(h,'sphere',skin,0,.24,0,1.08,.92,.98);
  put(h,'armor',skin,0,-.1,.24,1.22,.56,.92);
  put(h,'box',soot,0,.03,.69,.64,.07,.08);
  put(h,'rock',skin,0,.24,.56,.34,.26,.3);
  put(h,'box',skin,0,.45,.42,.8,.14,.26);
  for(const d of sides){
    put(h,'cone',bone,d*.33,.15,.68,.19,.52,.19,.1,0,-d*.14);
    put(h,'box',glow,d*.24,.36,.5,.17,.08,.05);
    put(h,'cone',skin,d*.61,.28,-.06,.24,.42,.2,0,0,-d*1.35);
  }
  put(h,'cone',soot,0,.86,-.1,.22,.62,.22,-.35);
  put(h,'band',trim,0,.67,-.05,.3,.3,.4,PI/2);
}
function bear(id,h,{skin,trim,glow}){
  const pale=id==='totem'?'#f2e7d2':'#d8b98b';
  put(h,'sphere',skin,0,.26,0,1.14,1,1);
  put(h,'armor',pale,0,.1,.5,.56,.44,.62);
  put(h,'rock',soot,0,.24,.84,.25,.18,.17);
  for(const d of sides){
    put(h,'sphere',skin,d*.41,.7,-.05,.38,.4,.24);
    put(h,'rock',pale,d*.41,.7,.05,.2,.22,.12);
    put(h,'rock',glow,d*.24,.37,.46,.14,.11,.08);
    put(h,'cone',bone,d*.13,-.08,.74,.09,.2,.09,PI);
    put(h,'sphere',skin,d*.44,-.02,.02,.5,.62,.7);
  }
}
function troll(id,h,{skin,trim,glow}){
  const hair={flayer:'#d5542c',hexer:'#8a4bc2',slayer:'#e0b83c'}[id];
  put(h,'sphere',skin,0,.25,0,.86,1.06,.88);
  put(h,'armor',skin,0,-.08,.28,.66,.36,.58);
  put(h,'cone',skin,0,.15,.66,.22,.82,.26,2.2);
  for(const d of sides){
    put(h,'cone',bone,d*.25,.07,.58,.16,.78,.17,.5,0,-d*.5);
    put(h,'cone',skin,d*.53,.36,-.1,.24,.9,.2,-.35,0,-d*1.2);
    put(h,'box',glow,d*.2,.35,.43,.2,.08,.05,0,0,d*.26);
  }
  for(let j=0;j<5;j++)put(h,'cone',j%2?hair:soot,0,.86-.05*j,.2-.18*j,.26,.86-.05*j,.36,-.25-.24*j);
}
const heads={hatchet:reaver,filcher:reaver,nullmage:reaver,powder:ogre,hurler:ogre,brute:ogre,
  mauler:bear,totem:bear,gorger:bear,flayer:troll,hexer:troll,slayer:troll};

const kit={
  hatchet({dart,armL}){
    dart.length=0;
    put(dart,'cylinder',wood,0,.45,0,.1,1.3,.1);
    for(const d of sides)put(dart,'axe',steel,d*.22,.98,0,d*.75,.75,.5);
    put(armL,'rock',steel,0,.22,0,.66,.36,.7);
  },
  filcher({body:b},{glow,trim}){
    for(const d of sides)put(b,'rock',glow,d*.5,-.05,.36,.25,.36,.2);
    put(b,'sash',trim,0,.42,.47,1.05,.16,.12,0,0,.62);
  },
  nullmage({body:b,head:h},{plate,trim,glow}){
    for(const d of sides)put(b,'leaf',plate,d*.5,1.2,-.26,.62,1.3,.14,-.2,d*.5,-d*.32);
    for(let j=-1;j<=1;j++)put(h,'rock',glow,j*.55,1.13-Math.abs(j)*.13,-.12,.2,.42,.2);
    put(b,'band',trim,0,.86,0,1.1,1.1,.7,PI/2);
  },
  powder({body:b},{trim}){
    // The keg says what happens when this one falls.
    put(b,'cylinder','#7a3b20',0,.72,-.86,.94,1.32,.94);
    for(const y of [.32,1.12])put(b,'cylinder',steel,0,y,-.86,1.01,.12,1.01);
    put(b,'cylinder',bone,.12,1.55,-.86,.08,.4,.08,0,0,-.3);
    put(b,'rock','#ffbf3d',.2,1.8,-.86,.26,.34,.26);
    put(b,'sash',trim,0,.5,.58,1.5,.17,.12,0,0,.6);
  },
  hurler({dart,armL,armR},{skin}){
    dart.length=0;
    put(dart,'rock','#8b7c70',0,.34,.1,1.05,.95,1);
    put(dart,'rock','#a59687',.2,.55,.2,.5,.44,.5);
    for(const a of [armL,armR])put(a,'sphere',skin,0,.06,0,.74,.62,.78);
  },
  brute({body:b,head:h},{trim}){
    put(h,'drum',trim,0,.72,-.02,.98,.2,.94);
    for(let i=0;i<7;i++){const a=i*PI*2/7;put(h,'pyramid','#ffd76a',.42*Math.sin(a),.95,.4*Math.cos(a)-.02,.2,.46,.2);}
    for(const d of sides)for(let j=0;j<2;j++)put(b,'cone',bone,d*(.86+j*.14),1.22-j*.2,-.06+j*.26,.3,.86,.3,0,0,-d*(.45+j*.4));
    put(b,'rock','#ff8a3c',0,.55,.72,.46,.46,.2);
  },
  mauler({handL,handR,body:b},{skin}){
    for(const hand of [handL,handR]){
      hand.length=0;
      put(hand,'sphere',skin,0,0,.08,.58,.5,.62);
      for(let j=-1;j<=1;j++)put(hand,'cone',bone,j*.17,-.06,.5,.13,.58,.14,PI/2+.3);
    }
    put(b,'armor',skin,0,.96,-.05,1.3,.3,1.15);
  },
  totem({body:b},{trim,glow}){
    // A carved post on the back is the ward this healer carries.
    put(b,'cylinder',wood,0,.9,-.62,.36,2.2,.36);
    for(const [y,c] of [[1.1,trim],[1.62,'#3f8fae']]){
      put(b,'box',c,0,y,-.62,.62,.4,.5);
      for(const d of sides)put(b,'rock',glow,d*.15,y+.05,-.34,.12,.12,.07);
    }
    for(const d of sides)put(b,'pinion','#e6f4f8',d*.55,1.95,-.62,.9,.5,.1,0,0,d*.25);
  },
  gorger({head:h,body:b}){
    // Another beast's skull, worn as a helmet.
    put(h,'armor',bone,0,.66,.06,1.06,.44,1.12);
    put(h,'box',bone,0,.55,.62,.46,.2,.46);
    for(const d of sides){
      put(h,'rock',soot,d*.22,.62,.58,.2,.2,.14);
      put(h,'cone',bone,d*.55,.98,-.06,.26,.92,.26,0,0,-d*.6);
      for(let j=0;j<3;j++)put(b,'box',bone,d*.38,.62-j*.21,.62,.54-j*.08,.1,.1,0,0,d*.22);
    }
  },
  flayer({handR,handL,body:b}){
    for(const hand of [handR,handL]){
      hand.length=0;
      put(hand,'cylinder',wood,0,0,.02,.12,.44,.12);
      put(hand,'blade',steel,0,.16,0,1.5,1.35,1,.35);
      put(hand,'box','#c9e25a',0,.72,.24,.06,.82,.05,.35);
    }
    put(b,'sash','#a34a31',0,.34,.5,1.02,.6,.1);
  },
  hexer({head:h,body:b},{trim,glow}){
    put(h,'shield',bone,0,.3,.52,.76,1,.14);
    for(const d of sides){
      put(h,'leaf','#7b3fb0',d*.18,.4,.62,.22,.17,.06,0,0,-d*.7);
      put(h,'leaf',d>0?glow:trim,d*.6,.9,-.05,.34,1.05,.1,-.2,0,-d*.62);
    }
    for(let j=-2;j<=2;j++)put(b,'rock',bone,j*.17,.72-Math.abs(j)*-.05,.52,.17,.19,.13);
  },
  slayer({dart,head:h,body:b},{glow}){
    dart.length=0;
    put(dart,'cylinder',wood,0,.55,0,.09,2.6,.09);
    put(dart,'blade','#ffd76a',0,1.72,0,1,.9,1.4);
    put(dart,'rock',glow,0,1.7,0,.24,.3,.24);
    // Crowns taken as trophies hang from the belt.
    for(const d of sides){
      put(b,'band','#ffcc57',d*.46,.12,.42,.42,.42,.8,PI/2);
      put(b,'pyramid','#ffcc57',d*.46,.28,.62,.13,.22,.1);
    }
    put(h,'drum','#ffcc57',0,.56,.02,.93,.13,.92);
  },
};

// A bright tabard and headband say whose coin they took, from any angle.
function colors(id,{head:h,body:b,armL,armR},{cloth}){
  const big=['powder','brute','gorger','mauler'].includes(id),w=big?1.5:1.02;
  put(b,'sash',cloth,0,-.02,big?.72:.5,w*.62,.86,.12);
  put(b,'sash',cloth,0,.1,big?-.62:-.5,w*.7,.9,.12);
  put(b,'armor',cloth,0,.12,0,w*1.1,.2,big?1.22:.94);
  if(id==='powder'||id==='hurler')put(h,'armor',cloth,0,.6,-.02,1.02,.2,.96);
  for(const a of [armL,armR])put(a,'armor',cloth,0,.3,0,big?.8:.6,.2,big?.86:.66);
}

export function free(id,p,c){
  p.head.length=0;
  heads[id](id,p.head,c);
  colors(id,p,c);
  kit[id](p,c);
}
