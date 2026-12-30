// Troops under Direct Strike rules (state.muster.direct). Each one has an
// attack type, an armor type, a Keep level that unlocks it and one upgrade.
// Prices match the troop's closest counterpart there. Health and damage began
// at about double, then were fitted so that each counter wins at equal gold in
// small and large armies. After a change, run scripts/measure-counters.mjs.
// Never tune a number here once it is live without a new match flag: saves
// and replays run the battle again.
import { UNIT_MAP, DAMAGE_MULTIPLIERS } from './data.js';

// Rows are attack types, columns are armor types. Spells ignore armor types,
// except that heroes take a quarter less.
export const DIRECT_DAMAGE={
  normal:  {light:1,   medium:1.5, heavy:1,fortified:.7, hero:1,  unarmored:1},
  piercing:{light:2,   medium:.75, heavy:1,fortified:.35,hero:.5, unarmored:1.5},
  magic:   {light:1.25,medium:.75, heavy:2,fortified:.35,hero:.5, unarmored:1},
  siege:   {light:1,   medium:.5,  heavy:1,fortified:1.5,hero:.5, unarmored:1.5},
  chaos:   {light:1,   medium:1,   heavy:1,fortified:1,  hero:1,  unarmored:1},
  hero:    {light:1,   medium:1,   heavy:1,fortified:.5, hero:1,  unarmored:1},
  spell:   {light:1,   medium:1,   heavy:1,fortified:1,  hero:.75,unarmored:1},
};
export const ATTACK_NAMES={normal:'Normal',piercing:'Piercing',magic:'Magic',siege:'Siege',chaos:'Chaos',hero:'Hero'};
export const ARMOR_NAMES={light:'Light',medium:'Medium',heavy:'Heavy',fortified:'Fortified',hero:'Hero',unarmored:'Unarmored'};

// Effects of an upgrade. The first group changes the troop's stats, the
// second changes its attacks and the last its defense.
//   health, power, haste, focus: percent. armor, reach: flat.
//   bonus: [percent, ...armor types, 'air' or 'building']
//   splash: [percent, meters]. burn: [damage per second, seconds].
//   slow: [percent, seconds]. resist: [percent, ...attack types]
const learn=(name,tier,cost,effect)=>({name,tier,cost,...effect});
const row=(tier,cost,hp,damage,armor,attackSpeed,attackType,armorType,upgrade)=>
  ({tier,cost,hp,damage,armor,attackSpeed,attackType,armorType,upgrade});
export const DIRECT_UNITS={
  // Sunward
  footman:row(1,110,595,34,3,.9,'normal','heavy',learn('Raised shields',1,100,{resist:[35,'piercing']})),
  archer:row(1,160,285,40,0,1.17,'piercing','medium',learn('Long bows',2,75,{reach:2,power:10})),
  spearman:row(1,125,535,44,1,1.05,'normal','medium',learn('Barbed pikes',2,75,{bonus:[35,'medium']})),
  mage:row(1,150,185,28,0,1.5,'magic','unarmored',learn('Storm focus',2,100,{health:15,focus:25})),
  priest:row(2,160,270,26,0,1.3,'magic','unarmored',learn('Inner light',2,100,{health:15,focus:25})),
  engineer:row(2,155,340,25,0,1.3,'piercing','medium',learn('Flak rounds',2,75,{bonus:[50,'air']})),
  ballista:row(2,260,350,74,0,3,'siege','heavy',learn('Splinter bolts',3,100,{bonus:[50,'medium','unarmored']})),
  knight:row(3,225,905,71,4,.98,'normal','heavy',learn('Sundering blades',3,100,{bonus:[35,'medium']})),
  gryphon:row(3,235,560,75,0,1.43,'magic','light',learn('Storm hammers',3,100,{splash:[35,3]})),
  // Cinderclan
  grunt:row(1,125,680,40,1,1.04,'normal','heavy',learn('Brute strength',2,75,{health:7,power:15})),
  headhunter:row(1,155,320,47,0,1.5,'piercing','medium',learn('Berserkers',3,150,{health:25,haste:25})),
  shaman:row(1,150,250,25,0,1.37,'magic','unarmored',learn('Ember rites',2,100,{health:15,focus:25})),
  raider:row(2,160,565,41,1,1.2,'siege','medium',learn('Hamstring',2,50,{slow:[25,2]})),
  drummer:row(2,200,555,26,1,1.2,'normal','unarmored',learn('Great drums',3,150,{health:10,focus:35})),
  ironmaw:row(2,210,680,56,2,1.35,'normal','heavy',learn('Serrated jaws',2,75,{bonus:[35,'heavy']})),
  demolisher:row(2,290,305,97,0,3.54,'siege','heavy',learn('Burning oil',3,100,{burn:[14,3]})),
  tauren:row(3,300,1010,53,3,1.23,'normal','heavy',learn('Pulverize',3,100,{splash:[35,2.5]})),
  wyvern:row(3,230,495,73,0,1.43,'piercing','light',learn('Envenomed claws',3,100,{burn:[24,4]})),
  // Veilbound
  ghoul:row(1,90,515,43,0,.88,'normal','heavy',learn('Frenzy',2,75,{haste:35})),
  skeleton:row(1,120,550,35,2,1.1,'normal','heavy',learn('Hollow bones',2,75,{resist:[35,'piercing']})),
  cryptfiend:row(1,190,395,49,0,1.3,'piercing','medium',learn('Sticky webs',2,50,{slow:[30,2]})),
  banshee:row(1,150,195,26,0,1.2,'magic','unarmored',learn('Spirit veil',2,75,{resist:[40,'magic','spell']})),
  necromancer:row(2,150,165,15,0,1.3,'magic','unarmored',learn('Bone rites',3,150,{health:20,focus:35})),
  reaper:row(2,200,615,55,1,1.1,'normal','medium',learn('Keen scythes',2,75,{bonus:[35,'medium']})),
  graveengine:row(2,300,220,67,0,2.98,'siege','heavy',learn('Plague bells',3,60,{burn:[10,3]})),
  abomination:row(3,240,1235,85,2,1.2,'normal','heavy',learn('Rotting hooks',3,100,{burn:[14,3]})),
  frostwyrm:row(3,440,890,124,1,1.95,'magic','light',learn('Freezing breath',3,100,{bonus:[60,'building']})),
  // Briarwild
  oak:row(1,120,650,35,2,1.05,'normal','heavy',learn('Thick bark',2,75,{resist:[35,'piercing']})),
  dryad:row(1,160,245,32,0,.98,'piercing','medium',learn('Marksmanship',2,100,{power:20})),
  nightcat:row(1,150,530,46,1,1,'normal','medium',learn('Moonlit claws',2,75,{haste:20})),
  moth:row(1,150,205,29,0,1.3,'magic','unarmored',learn('Abolish magic',2,75,{resist:[40,'magic','spell']})),
  druid:row(2,140,235,21,0,1.3,'magic','unarmored',learn('Rejuvenation',2,100,{health:15,focus:25})),
  spore:row(2,130,485,28,1,1.2,'normal','unarmored',learn('Choking spores',2,75,{slow:[25,2]})),
  briarshot:row(2,250,225,55,0,2.46,'siege','heavy',learn('Splitting burrs',3,75,{bonus:[50,'medium','unarmored']})),
  briarhide:row(3,320,1315,69,2,1.63,'normal','medium',learn('Hardened skin',3,150,{resist:[25,'normal','piercing','siege']})),
  owl:row(3,235,710,77,0,1.45,'piercing','light',learn('Far sight',3,100,{reach:2,power:15})),
  // Stormkin
  crag:row(1,120,700,38,2,1.1,'normal','heavy',learn('Rune shields',1,100,{resist:[35,'piercing']})),
  harpoon:row(1,160,285,42,0,1.4,'piercing','medium',learn('Chain hooks',2,50,{slow:[30,2]})),
  stormseer:row(1,150,205,30,0,1.5,'magic','unarmored',learn('Storm rites',2,100,{health:15,focus:25})),
  ram:row(2,200,900,67,2,1.2,'normal','heavy',learn('Iron horns',2,75,{bonus:[35,'medium']})),
  rune:row(2,190,300,56,0,1.5,'magic','unarmored',learn('Deep carving',3,100,{splash:[35,3]})),
  rain:row(2,155,260,22,0,1.3,'magic','unarmored',learn('Heavy rain',2,100,{health:15,focus:25})),
  coil:row(2,270,345,85,0,3,'siege','heavy',learn('Overcharge',3,100,{haste:20})),
  golem:row(3,310,1570,85,3,1.5,'normal','heavy',learn('Granite skin',3,150,{resist:[25,'normal','piercing','siege']})),
  roc:row(3,300,650,87,0,1.6,'magic','light',learn('Thunderclap',3,100,{splash:[35,3]})),
  // Oathbound
  vigil:row(1,115,590,32,2,1.05,'normal','heavy',learn('Tower shields',1,100,{resist:[35,'piercing']})),
  quarrel:row(1,160,235,43,0,1.6,'piercing','medium',learn('Silver tips',2,75,{bonus:[35,'light','unarmored']})),
  monk:row(1,110,550,40,0,.95,'normal','medium',learn('Fleet hands',2,75,{haste:25})),
  censor:row(1,150,195,27,0,1.35,'magic','unarmored',learn('Warding ash',2,75,{resist:[40,'magic','spell']})),
  abbess:row(2,165,250,23,0,1.3,'magic','unarmored',learn('Evening bells',2,100,{health:15,focus:25})),
  templar:row(2,200,650,40,3,1.2,'normal','heavy',learn('Blessed plate',2,75,{armor:3,health:7})),
  belfry:row(2,265,340,76,0,3.1,'siege','heavy',learn('Cracked bells',3,75,{slow:[30,3]})),
  crusader:row(3,235,815,62,4,1.05,'normal','heavy',learn('Holy lances',3,100,{bonus:[35,'medium']})),
  seraph:row(3,240,615,80,0,1.45,'magic','light',learn('Burning light',3,100,{burn:[16,3]})),
};
const types=list=>list.map(t=>t==='air'?'flyers':t==='building'?'buildings':
  t==='spell'?'spells':(ARMOR_NAMES[t]||ATTACK_NAMES[t]).toLowerCase());
const either=list=>list.length>1?list.slice(0,-1).join(', ')+' and '+list.at(-1):list[0];
export function upgradeText(u){
  const parts=[];
  if(u.health)parts.push('+'+u.health+'% health');
  if(u.power)parts.push('+'+u.power+'% damage');
  if(u.haste)parts.push('+'+u.haste+'% attack speed');
  if(u.armor)parts.push('+'+u.armor+' armor');
  if(u.reach)parts.push('+'+u.reach+'m range');
  if(u.focus)parts.push('special ready '+u.focus+'% sooner');
  if(u.bonus){
    const [n,...against]=u.bonus,armor=against.some(t=>ARMOR_NAMES[t]);
    parts.push('+'+n+'% damage against '+either(types(against))+(armor?' armor':''));
  }
  if(u.splash)parts.push('attacks splash '+u.splash[0]+'% damage within '+u.splash[1]+'m');
  if(u.burn)parts.push('attacks burn for '+u.burn[0]+' a second for '+u.burn[1]+'s');
  if(u.slow)parts.push('attacks slow by '+u.slow[0]+'% for '+u.slow[1]+'s');
  if(u.resist){
    const [n,...from]=u.resist,spells=from.includes('spell');
    parts.push('takes '+n+'% less damage from '+either(types(from.filter(t=>t!=='spell')))+' attacks'+(spells?' and spells':''));
  }
  const text=parts.join(', ')+'.';
  return text[0].toUpperCase()+text.slice(1);
}
const RAISE='Raises a skeleton every 12s in combat. Up to two last for 22s each.';
export const directCard=d=>({...d,direct:true,
  ...(d.hero?{attackType:'hero',armorType:'hero'}:DIRECT_UNITS[d.id]),...(d.id==='necromancer'?{text:RAISE,abilityDescription:RAISE}:{})});
export const DIRECT_MAP=Object.fromEntries(Object.values(UNIT_MAP).map(d=>[d.id,directCard(d)]));

export const underDirect=state=>!!state.muster?.direct;
export const unitDef=(state,id)=>(underDirect(state)?DIRECT_MAP:UNIT_MAP)[id];
export function damageRatio(direct,attackType,armorType){
  return (direct?DIRECT_DAMAGE:DAMAGE_MULTIPLIERS)[attackType]?.[armorType]??1;
}

// Armor types an attack type is good and bad against, for the interface.
const among=(row,test)=>Object.keys(row).filter(a=>a!=='hero'&&test(row[a]));
export const strongAgainst=type=>among(DIRECT_DAMAGE[type],n=>n>1);
export const weakAgainst=type=>among(DIRECT_DAMAGE[type],n=>n<1);
const share=n=>(n>1?'+':'−')+Math.round(Math.abs(n-1)*100)+'%';
export function attackHint(type){
  const row=DIRECT_DAMAGE[type],list=types=>types.map(a=>ARMOR_NAMES[a].toLowerCase()+' '+share(row[a])).join(', ');
  const good=strongAgainst(type),bad=weakAgainst(type);
  return (good.length?'Strong against '+list(good)+'. ':'')+(bad.length?'Weak against '+list(bad)+'.':'');
}
export function armorHint(type){
  const against=Object.keys(ATTACK_NAMES).map(a=>[a,DIRECT_DAMAGE[a][type]]);
  const list=rows=>rows.map(([a,n])=>ATTACK_NAMES[a].toLowerCase()+' '+share(n)).join(', ');
  const bad=against.filter(([,n])=>n>1),good=against.filter(([,n])=>n<1);
  return (bad.length?'Takes more from '+list(bad)+'. ':'')+(good.length?'Takes less from '+list(good)+'.':'');
}
// The attack type that hurts an armor type most.
export const bane=type=>Object.keys(ATTACK_NAMES).reduce((a,b)=>DIRECT_DAMAGE[b][type]>DIRECT_DAMAGE[a][type]?b:a);

const suits=(list,target,def)=>list.slice(1).some(t=>
  t==='building'?target.kind:t==='air'?def?.role==='flying':!target.kind&&def?.armorType===t);
// Bonus and resistance of an upgrade, as one factor on a hit before armor.
export function upgradeRatio(source,target,type){
  let ratio=1;
  const def=target.kind?null:DIRECT_MAP[target.unitId];
  if(source?.upgraded&&type!=='spell'){
    const {bonus}=DIRECT_UNITS[source.unitId].upgrade;
    if(bonus&&suits(bonus,target,def))ratio*=1+bonus[0]/100;
  }
  if(target.upgraded){
    const {resist}=DIRECT_UNITS[target.unitId].upgrade;
    if(resist?.includes(type,1))ratio*=1-resist[0]/100;
  }
  return ratio;
}
