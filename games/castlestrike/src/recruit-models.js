import { part as put } from './model-parts.js';

const houses={
  grove:['#364833','#46833b','#dfa048','#c0fa77','#bd764c'],
  storm:['#263546','#2a6582','#c07443','#67ecff','#6795bd'],
  oath:['#dacbb2','#8b2033','#d49243','#ffe697','#c88e6b'],
};
// Leather, hide and trim of each camp. None wears a crown's colors.
const camps={
  reavers:['#4b4038','#3d5148','#c9b27a','#9affc9','#c98d63'],
  ogres:['#54434f','#6e4a33','#e0963f','#ffd36b','#b98c6d'],
  bears:['#3f5668','#35627a','#b9d3dd','#a8f0ff','#7a5236'],
  trolls:['#4a5130','#5c4a7a','#cf8a3a','#e3ff6b','#4f9a83'],
};
const sides=[-1,1], gold='#ffcc57', dark='#171525', ivory='#fff2cc';
export function livery(d,p) {
  p.faction=d.faction;
  // A recruit can share a movement rig while having a different face.
  p.face=({monk:'monk',spore:'spore',engineer:'engineer',iselle:'archer',censor:'priest',
    reaper:'necromancer',templar:'footman',tor:'tor',crag:'spearman',drummer:'drummer',
    druid:'necromancer',moth:'moth',oak:'oak',golem:'golem',stormseer:'mage'})[d.id];
  if(houses[d.faction]){
    const [plate,fabric,trim,glow,skin]=houses[d.faction];
    Object.assign(p,{plate,fabric,trim,glow,skin,clan:false,veil:false});
  }
  if(d.camp){
    const [plate,fabric,trim,glow,skin]=camps[d.camp];
    Object.assign(p,{plate,fabric,trim,glow,skin,clan:false,veil:false});
    if(d.id==='nullmage')Object.assign(p,{fabric:'#43306b',glow:'#c9a6ff'});
    if(d.id==='totem')p.skin='#e9e4da';
    if(d.id==='gorger')p.skin='#3f3438';
    if(d.id==='brute')p.skin='#8f6f8e';
    if(d.id==='slayer')p.skin='#3d7fa0';
  }
  if(d.id==='engineer')Object.assign(p,{plate:'#374467',fabric:'#274a84',skin:'#c68054',clan:false,trim:'#d6923b',glow:'#8cdafa'});
  if(d.id==='moth')Object.assign(p,{fabric:'#61358b',plate:'#48204f',skin:'#c287dd',glow:'#ff90fc'});
  if(d.id==='druid')p.skin='#d29468';
  if(d.id==='golem')p.skin='#32445c';
  if(d.id==='reaper')Object.assign(p,{skin:'#221830',fabric:'#392049',glow:'#dc78ff'});
  if(d.id==='monk')p.skin='#985336';
}

// Replace mesh parts before baking so the silhouettes share animated joints
// without an extra draw call per crest, leaf, bell or crystal.
export function sculpt(d,chunks,p,spec){
  const id=d.id,{trim,glow,plate,fabric,cloth,skin}=p;
  const parts=Object.fromEntries(chunks.map(c=>[c.name,c.parts]));
  const {body:b,head:h,handR:r,weapon:w}=parts;
  const recolor=(a,from,to)=>{for(const item of a)if(item.color===from)item.color=to;};
  const ring=(a,c,y,z,size)=>put(a,'torus',c,0,y,z,size,size,size);
  if(spec.type==='beast'){
    const bear=id==='briarhide',fur=bear?'#8e4e26':'#174349';
    for(const a of Object.values(parts)){
      recolor(a,'#5b4c65',fur);recolor(a,'#958093',bear?'#be814a':'#447a78');
      recolor(a,'#271e28',bear?'#4d2c1e':'#192337');
    }
    for(const s of sides){
      put(parts.beast,'sphere',fur,s*.37,.62,.46,.38,.4,.25);
      put(parts.beast,'cone',ivory,s*.16,-.045,1.24,.145,bear?.29:.56,.14,0,0,Math.PI);
      if(bear)put(parts.horse,'sphere',fur,s*.43,1.22,.36,.96,1.42,1.63);
      else put(parts.beast,'rock',glow,s*.32,.43,.93,.19,.12,.15);
    }
    if(bear)ring(parts.beast,trim,-.02,1.43,.23);
    else put(parts.tail,'cone',fur,0,-.3,-1.4,.23,1.16,.21,-1.19);
    return;
  }
  if(id==='ram'){
    for(const s of sides){
      put(parts.beast,'torus','#b98348',s*.49,.78,.56,.95,1,1,0,1.52);
      put(parts.beast,'cone',ivory,s*.54,.56,.88,.28,.77,.24,.64,0,-s*.48);
    }
  }
  if(spec.type==='flying'){
    const owl=id==='owl',angel=id==='seraph';
    for(const a of Object.values(parts)){
      recolor(a,'#b36525',owl?'#e5d4ad':angel?fabric:'#203b62');
      recolor(a,'#d89139',owl?'#bdb5a5':angel?ivory:'#156f9c');
      recolor(a,'#dba04d',angel?gold:owl?'#b6c3d1':'#72efff');
    }
    if(angel){
      h.length=b.length=parts.tail.length=0;
      put(b,'taper',fabric,0,-.39,0,1.28,1.73,1.04);
      put(b,'armor',plate,0,.28,0,1.37,.54,.96);
      put(b,'sash',cloth,0,-.22,.53,.45,1.37,.16);
      put(parts.tail,'mantle',fabric,0,-.23,.49,1.13,1.4,.31,-.45);
      put(h,'sphere',fabric,0,.63,-.86,1.16,1.21,1);
      put(h,'armor',gold,0,.6,-.55,.74,.82,.5);
      ring(h,glow,.99,-1.05,1.62);
      for(const s of sides)put(b,'taper',ivory,s*.87,-.03,.25,.38,1.29,.45,-.42,0,s*.82);
    } else if(owl){
      h.length=0;
      put(h,'sphere',ivory,0,.24,.31,1.58,1.49,1.4);
      for(const s of sides){
        put(h,'sphere',dark,s*.32,.27,.86,.56,.61,.27);
        put(h,'sphere',glow,s*.32,.26,.99,.31,.34,.14);
        put(h,'cone',ivory,s*.43,.76,.64,.49,.88,.4,-.28,0,-s*.7);
      }
      put(h,'cone',gold,0,-.015,1.06,.28,.5,.32,2.7);
    }else for(const s of sides)put(h,'rock',glow,s*.25,.64,-.06,.22,1.82,.43,-1.05,0,-s*.4);
    return;
  }
  if(spec.type==='siege'){
    if(id==='coil'){
      w.length=0;
      for(let j=0;j<4;j++)put(w,'cylinder',j%2?trim:plate,0,.24,j*.48-.5,1.37-j*.09,.52,1.37-j*.09,Math.PI/2);
      put(w,'cylinder',dark,0,.24,1.22,.83,.08,.83,Math.PI/2);
      ring(w,glow,.24,1.28,.71);
      parts.ammo.length=0;put(parts.ammo,'rock',glow,0,-.18,.83,.64,.68,.61);
    }else if(id==='belfry'){
      w.length=0;
      b.splice(5); // Retain the cart and its two rails under the bell.
      for(const s of sides)put(b,'box',fabric,s*.81,1.59,0,.26,2.3,.5);
      put(b,'box',trim,0,2.69,0,2,.23,.55);
      put(w,'taper',trim,0,.78,0,1.46,1.45,1.46);
      put(w,'cylinder',gold,0,.17,0,1.61,.22,1.61);
      put(w,'rock',glow,0,0,0,.5,.53,.5);
    }else{
      parts.ammo.length=0;
      put(parts.ammo,'rock','#f48522',0,.27,0,1.36,1.3,1.36);
      for(let j=0;j<9;j++)put(parts.ammo,'cone',trim,Math.sin(j*.7)*.61,.67,Math.cos(j*.7)*.61,.24,.76,.24,0,0,-Math.sin(j*.7));
    }
    return;
  }

  for(const s of sides){
    if(['sylva','dryad','oak','druid'].includes(id)){
      const wood=id==='sylva'?gold:'#814b28';
      put(h,'cone',wood,s*.56,.73,-.04,.26,1.52,.25,-.39,0,-s*.6);
      put(h,'cone',wood,s*.54,.99,-.1,.18,.81,.16,0,0,s*.2);
      for(let j=0;j<3;j++)put(h,'rock',j===2?glow:fabric,s*(.44+j*.19),.62+j*.21,-.02,.29,.55,.19,.25,0,-s*1.1);
    }
    if(id==='sylva'||id==='dryad'){
      put(h,'cone',skin,s*.57,.27,-.01,.21,.8,.21,-.36,0,-s*1.16);
      put(h,'sphere',id==='sylva'?'#cd5822':'#85ba36',s*.34,.22,-.24,.6,1.27,.83);
    }
    if(id==='oak'||id==='golem'){
      const stone=id==='golem';
      put(b,'rock',stone?'#485e7c':'#865032',s*.82,.87,0,1.23,1.25,1.39);
      for(let j=0;j<3;j++)put(b,'rock',stone?glow:fabric,s*(.57+j*.24),1.42,-.15,.33,.79,.34,0,0,-s*.42);
      put(h,'box',glow,s*.21,.27,.53,.28,.09,.087,0,0,s*.21);
      parts['hand'+(s<0?'L':'R')].length=0;
      put(parts['hand'+(s<0?'L':'R')],'rock',stone?glow:skin,0,0,.18,.83,.84,.82);
    }
    if(id==='moth'){
      put(h,'cone',gold,s*.31,.79,.22,.08,1,.09,0,0,-s*.53);
      for(let j=0;j<2;j++)put(b,'rock',j?glow:fabric,s*.87,.8-j*.61,-.41,.87,2-j*.36,.27,0,0,-s*(.75+j*.72));
    }
    if(id==='rune'||id==='rain')put(h,'rock',glow,s*.56,.65,.05,.32,1.16,.34,-.14,0,-s*.84);
    if(id==='stormseer'||id==='harpoon')for(let j=0;j<4;j++)put(h,'cone',id==='stormseer'?ivory:'#cf481d',s*.17,.89-j*.08,-.16*j,.23,1,.26,-j*.4,0,-s*.3);
    if(id==='engineer'){
      put(h,'sphere',dark,s*.235,.29,.51,.46,.48,.25);
      put(h,'sphere',glow,s*.235,.29,.6,.3,.33,.18);
      put(h,'cone','#e06012',s*.19,-.23,.36,.46,.95,.46,2.89);
    }
  }
  if(id==='spore'){
    spec.scale=.86;
    put(h,'sphere','#e2481b',0,.69,-.08,2.15,1.04,1.92);
    for(let j=0;j<7;j++)put(h,'sphere',ivory,.74*Math.cos(j),1.03,.67*Math.sin(j),.27,.14,.27);
  }
  if(id==='rune')for(let i=0;i<7;i++)put(b,'rock',glow,1.07*Math.sin(i),1.25+.52*Math.cos(2*i),Math.cos(i),.23,.56,.25);
  if(id==='iselle'||id==='templar')ring(h,trim,.62,-.48,id==='iselle'?1.99:1.54);
  if(id==='abbess')for(let j=-2;j<=2;j++)put(h,'cone','#ffbe58',j*.31,1.36-j*j*.06,-.31,.19,.44,.19);
  if(id==='censor')put(h,'cone',trim,0,.16,.7,.49,.94,.48,1.98);
  if(id==='monk')for(let j=-3;j<=3;j++)put(b,'sphere','#e1b372',j*.15,.66+j*j*.03,.48,.14,.15,.14);
  if(id==='reaper'){
    put(r,'cylinder','#784678',0,.39,0,.147,2.83,.147);
    for(let j=0;j<5;j++)put(r,'box','#dca5ff',0,1.74-j*j*.054,.32*j,.11,.26-.023*j,.4,.28*j);
  }
  if(id==='drummer'){
    put(b,'cylinder','#893716',0,.25,.88,1.32,.94,1.32,.23);
    put(b,'cylinder',ivory,0,.72,.99,1.36,.11,1.36,.23);
    for(const a of [r,parts.handL]){a.splice(1);put(a,'cylinder',gold,0,.22,.12,.09,1.15,.09,.8);put(a,'sphere',ivory,0,.64,.55,.28,.28,.28);}
  }
}
