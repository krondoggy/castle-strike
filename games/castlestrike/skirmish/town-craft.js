import { part, bakedMesh } from '../src/model-parts.js';
import { estate } from './board.js';
import { houses } from './landmarks.js';

// Cloth, masonry and tools follow the settlement. A sash on each worker
// remains in the commanding player's colour, including in mirror matches.
function guild({wall,roof,edge,light},skin,pace,trim=edge){
  return {stone:wall,roof,trim,light,skin,pace};
}
export const guilds={
  alliance:guild(houses.alliance,'#e6a56b',1),
  horde:guild(houses.horde,'#98b941',.88,'#f1cb88'),
  undead:guild(houses.undead,'#cecd99',.93),
  grove:guild(houses.grove,'#be9cdc',1.12,houses.grove.ridge),
  storm:guild(houses.storm,'#e7ad76',.83),
  oath:guild(houses.oath,'#b37b54',1.04),
};

const timber='#543326',iron='#40384b',sides=[-1,1];
const box=(p,...args)=>part(p,'box',...args);

// Keep the large shapes when zoomed out. All ten cottages of one district
// share the same geometry at either scale and fit the same orchard plots.
export function cottage(faction,distant=false){
  const p=[],{stone,roof,trim,light}=guilds[faction];
  const hut=faction==='horde',tree=faction==='grove',crypt=faction==='undead';
  if(hut||tree){
    const wall=tree?'drum':'taper';
    part(p,wall,stone,0,1.43,0,5.1,2.89,4.46);
    if(tree){
      for(let i=0;i<3;i++){
        const w=6.4-i*1.52;
        part(p,'rock',[roof,'#439c4b',trim][i],0,3.07+i*.96,0,w,2.8-i*.25,w*.93,0,i*1.27,.16);
      }
      if(!distant)for(const d of sides){
        part(p,'taper',timber,1.77*d,1.45,1.12,.74,3.7,.65,0,0,-d*.39);
        part(p,'leaf',trim,1.95*d,3.37,1.73,1.87,2.33,.37,.8,0,-d*.65);
        part(p,'rock','#ff8566',d*.49,5.88,.66,.9,.62,.68,.15,d);
      }
    }else{
      part(p,'cone',roof,0,3.83,0,6.28,3.33,5.8);
      for(const d of sides){
        part(p,'pyramid',trim,d*2.03,3.76,1.31,.91,3.15,.97,0,.35,-d*.29);
        if(!distant){
          part(p,'taper',timber,d*1.85,1.72,1.34,.73,3.69,.81,0,0,-d*.19);
          box(p,iron,d*2.07,2.85,1.34,.76,.44,.8);
          box(p,'#ef9c39',d*.79,3.82,.98,.24,4,.22,.64,0,-d*.51);
        }
      }
      box(p,timber,0,5.34,0,.51,1.68,.49);
    }
  }else{
    box(p,stone,0,1.5,0,4.62,2.91,3.9);
    if(crypt){
      part(p,'pyramid',roof,0,4,0,6.45,3.4,6.45,0,Math.PI/4);
      for(const d of sides){
        box(p,iron,2*d,2.14,1.54,.96,4.28,.98);
        part(p,'pyramid',trim,2*d,4.98,1.54,1.23,2.07,1.22,0,Math.PI/4);
      }
      if(!distant){
        part(p,'rock',light,0,5.39,.07,.9,1.93,.82);
        for(const d of sides){
          box(p,trim,d*2,3.97,1.54,1.24,.22,1.23);
          box(p,light,d*2,2.32,2.04,.32,1.36,.23);
        }
      }
    }else{
      // Sunward slate gables, Stormkin horned ridge and Oathbound bell towers.
      for(const d of sides){
        box(p,roof,d*1.31,3.92,0,3.59,.41,4.81,0,0,-d*.68);
        if(!distant){
          box(p,trim,d*1.31,3.91,2.38,3.66,.26,.19,0,0,-d*.68);
          for(const x of [.69,2.16])box(p,timber,x*d,1.51,1.95,.21,2.82,.14);
        }
      }
      box(p,stone,0,3.36,0,2.76,1.2,3.78);
      box(p,trim,0,5.02,0,.53,.45,5.1);
      if(faction==='storm'){
        for(const d of sides)part(p,'pyramid',trim,d*1.45,5.4,.55,.93,3.57,1.22,0,.2,-1.04*d);
        if(!distant)part(p,'bolt',light,0,3.56,2.19,1.95,1.53,.18);
      }else if(faction==='oath'){
        box(p,stone,0,5.37,.08,1.69,2,1.78);
        part(p,'pyramid',trim,0,6.77,.08,3.38,1.48,3.38,0,Math.PI/4);
        if(!distant){
          part(p,'arch',iron,0,5.62,1.01,.96,1.04,.24);
          part(p,'taper',trim,0,5.51,1.2,.72,.62,.59);
        }
      }else if(!distant)part(p,'drum',trim,0,3.51,2.08,.93,.2,.96,Math.PI/2);
    }
  }
  // Align the flue with the smoke, including on the round roofs.
  if(!distant){
    box(p,'#78655c',1.39,4.08,-.9,.79,2.59,.83);
    box(p,iron,1.39,5.41,-.9,1.08,.37,1.03);
    box(p,'#766863',0,.21,0,4.88,.43,4.22);
    for(const d of sides){
      const z=tree||hut?1.79:2;
      box(p,iron,d*1.43,1.74,z,.85,1.44,.21);
      box(p,light,d*1.43,1.74,z+.14,.56,1.18,.12);
      box(p,timber,d*1.43,1.73,z+.22,.63,.12,.1);
    }
    part(p,'arch',trim,0,1.36,2.11,1.33,2.53,.39);
    box(p,'#a28b6e',0,.19,2.51,1.83,.39,.83);
  }
  box(p,timber,0,1.19,2.24,.92,2.01,.31);
  return bakedMesh(p);
}

// The headgear is oversized to read from above, even at a 30 px height.
export function worker(faction,tint){
  const p=[],{stone,roof,trim,light,skin}=guilds[faction];
  part(p,'facet',roof,0,.91,0,.96,.85,.78);
  box(p,timber,0,.75,0,.83,.16,.69);
  box(p,trim,0,.75,.36,.18,.16,.08);
  box(p,skin,0,1.45,.06,.56,.53,.54);
  box(p,tint,0,1.16,.04,.88,.19,.72);
  if(faction==='alliance'){
    box(p,'#9d5029',0,1.27,.24,.49,.21,.33);
    part(p,'facet','#ffce72',0,1.73,.06,1.22,.11,1.22,.1);
    part(p,'facet',tint,0,1.85,.07,.84,.16,.84,.1);
    part(p,'cone','#df9037',0,2.1,.09,.86,.44,.86,.1);
  }else if(faction==='horde'){
    box(p,roof,0,1.77,.05,.71,.28,.72);
    box(p,iron,0,1.44,-.13,.72,.62,.45);
    for(const d of sides){
      part(p,'pyramid',trim,.41*d,1.88,.06,.36,.88,.36,0,0,-d*.68);
      part(p,'pyramid',trim,.21*d,1.38,.36,.15,.35,.17,-.31);
    }
  }else if(faction==='undead'){
    part(p,'rock',stone,0,1.71,-.1,.99,.97,1.07);
    part(p,'pyramid',roof,0,2.01,-.18,.97,.91,.87,-.44,.7);
    box(p,iron,0,1.5,.31,.53,.23,.12);
    for(const d of sides)box(p,light,d*.14,1.51,.39,.12,.1,.06);
  }else if(faction==='grove'){
    for(const d of sides){
      part(p,'leaf',trim,d*.36,1.88,.08,.89,1.14,.17,.27,0,-d*.64);
      part(p,'leaf',skin,d*.38,1.52,.02,.37,.6,.16,.08,0,-d*1.13);
    }
    part(p,'rock',roof,0,1.85,0,.72,.61,.66);
    part(p,'rock','#f49869',0,2.1,.13,.45,.49,.46);
  }else if(faction==='storm'){
    part(p,'armor',trim,0,1.83,0,.94,.61,.87);
    part(p,'cone',light,0,2.14,0,.42,.42,.39);
    part(p,'cone','#df8145',0,1.24,.36,.64,.83,.38,Math.PI);
  }else{
    part(p,'taper',stone,0,1.88,0,.92,.64,.78);
    part(p,'facet',trim,0,1.68,0,1.12,.18,1.05);
    box(p,roof,0,1.93,.06,.18,.59,.81);
  }
  box(p,timber,0,1,-.44,.79,.69,.41);
  box(p,trim,0,1.28,-.44,.85,.11,.47);
  return bakedMesh(p);
}

// Local origin at the shoulder. The head meets the rock or stump on the
// downstroke and clears the backpack on recovery.
export function tool(faction,mining){
  const p=[],{trim,roof,light}=guilds[faction];
  box(p,timber,0,-1.04,0,.13,1.39,.13);
  box(p,trim,0,-1.04,0,.17,.22,.17);
  if(mining){
    box(p,iron,0,-1.65,0,.26,.29,.75);
    for(const d of sides)part(p,'pyramid',trim,0,-1.57,d*.41,.27,.67,.33,d*1.22);
    box(p,light,0,-1.72,0,.34,.26,.29);
  }else{
    part(p,'axe',trim,0,-1.57,.15,.96,.87,.17,0,-Math.PI/2);
    box(p,iron,0,-1.58,0,.34,.41,.38);
  }
  box(p,roof,0,-1.37,0,.22,.27,.21);
  return bakedMesh(p);
}

// A long wind-up, fast strike, then a brief rest at contact.
export function strike(cycle){
  const phase=cycle%1;
  return phase<.12?0:phase<.71?.5-.5*Math.cos(Math.PI*(phase-.12)/.59):1-((phase-.71)/.29)**2;
}

// Work on the inner apron clear of the Armory sign and the gate.
export const smith={x:estate.armory.x-7.45,z:estate.armory.z+3.55,heading:.84,scale:1.57};
const {x,z,heading,scale}=smith;
export const anvil={
  x:x+scale*(.47*Math.cos(heading)+1.51*Math.sin(heading)),
  z:z+scale*(1.51*Math.cos(heading)-.47*Math.sin(heading)),
  y:1.06*scale,
};
export const forgeTime=t=>t*1.24;
export const hammerAngle=t=>-1.43-1.37*strike(forgeTime(t));

// The anvil, apron and tongs are a stationary assembly. Only the hammer
// arm moves. Units are in the same local coordinates as the workers.
export function smithy(faction){
  const p=[],arm=[],{stone,trim,roof}=guilds[faction];
  const smithBody=worker(faction,trim);
  for(const d of sides){
    box(p,iron,.22*d,.36,0,.31,.53,.34);
    box(p,timber,.22*d,.15,.12,.35,.3,.54);
  }
  box(p,'#4c251c',0,.91,.41,.75,.75,.14);
  box(p,stone,-.37,1.14,.31,.23,.33,.88);
  box(p,iron,-.14,1.12,1,.11,.12,1.26,0,.56);
  box(p,timber,.47,.3,1.51,.82,.65,.71);
  box(p,iron,.47,.64,1.51,.56,.39,.49);
  box(p,'#787080',.47,.84,1.51,1.36,.23,.76);
  part(p,'pyramid',iron,1.32,.77,1.5,.46,.75,.45,0,0,-Math.PI/2);
  box(p,'#ff6728',.38,.991,1.51,.86,.19,.23);
  box(p,'#ffed87',.5,1.06,1.51,.48,.14,.25);
  box(arm,roof,0,-.28,0,.31,.64,.32);
  box(arm,timber,0,-.85,0,.14,.93,.14);
  box(arm,trim,0,-.61,0,.27,.3,.3);
  box(arm,iron,0,-1.38,0,.35,.42,.62);
  box(arm,'#bdb4ab',0,-1.38,.31,.38,.46,.13);
  const hammer=bakedMesh(arm);
  hammer.position.set(.48,1.22,0);
  const apron=bakedMesh(p);
  smithBody.add(apron,hammer);
  smithBody.scale.setScalar(smith.scale);
  smithBody.rotation.y=smith.heading;
  for(const mesh of [smithBody,apron,hammer])mesh.castShadow=false;
  return smithBody;
}
