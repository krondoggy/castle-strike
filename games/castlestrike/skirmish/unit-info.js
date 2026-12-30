import { ATTACK_NAMES, ARMOR_NAMES, attackHint, armorHint, upgradeText } from '../src/direct-units.js';
import { abilityIcon } from './ability-art.js';
import { statIcon } from './unit-glyphs.js';
import { SPECIALS, LESSONS, skillText, costOf } from './specials.js';
import { veteran, cooldownOf } from './veterans.js';
import { laneEffect, laneCooldown, BASICS } from './lane-spells.js';
import { ULTIMATE_LEVEL } from './lane-training.js';
import { fighterKit, laneUltimate } from './evolution.js';
import { rune } from './spell-art.js';
import { KITS } from './siege-workshop.js';
import { OBJECTIVES } from './objectives.js';

const attr=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
export const hint=(title,detail='')=>' aria-label="'+attr(title)+'" data-hint="'+attr(title+(detail?'\n'+detail:''))+'"';
export const tip=(css,html,title,detail)=>'<button type="button" class="tip-toggle '+css+'" aria-expanded="false"'+hint(title,detail)+'>'+html+'</button>';
const round=n=>Number(n.toFixed(2));
export const life=p=>Math.ceil(p.health)+' / '+p.maxHp+' HP'+(p.shield?'  +'+Math.ceil(p.shield)+' shield':'');

export function attributes(d,p,compact=false){
  const interval=p.attackInterval??p.attackSpeed,attack=round(p.damage),dps=round(p.damage/interval);
  const stat=(key,name,value,more)=>tip('attribute',statIcon(key)+'<b>'+value+'</b><span>'+name+'</span>',name+' · '+value,more);
  const attackType=p.attackType||d.attackType,armorType=p.armorType||d.armorType;
  const movement=d.fieldV2?' March '+d.marchSpeed+' m/s · Combat '+round(p.speed??d.speed)+' m/s.':'';
  const targets=d.canHitAir?'Air & ground':'Ground only';
  return '<div class="attributes">'+
    stat('attack',d.direct?ATTACK_NAMES[attackType]:'Attack',attack,(d.direct?attackHint(attackType)+' ':'')+attackType+' damage per hit before armor. '+dps+' DPS.')+
    stat('armor',d.direct?ARMOR_NAMES[armorType]:'Armor',p.armor,(d.direct?armorHint(armorType)+' ':'')+armorType+' armor. '+(d.direct?'Each point lowers all damage.':'Protection against physical attacks.'))+
    stat('range','Range',p.range+'m',targets+'. Maximum distance for a basic attack.'+movement)+
    stat('speed','Interval',round(interval)+'s','Time between attacks. '+dps+' damage per second before armor.')+
    (compact?'':stat('dps','DPS',dps,'Basic attack damage per second before armor. Excludes abilities.')+
      stat(d.canHitAir?'air':'ground','Targets',d.canHitAir?'Both':'Land',targets+'. Applies to basic attacks.'))+'</div>';
}

// The innate trait is separate from the signature and its ordered Academy follow-ups.
export function moves(d,tier=0,focus){
  const {id}=d,skill=SPECIALS[id],lessons=LESSONS[id]||[];
  const kit=KITS[focus?.siegeKit],prize=OBJECTIVES[focus?.prize];
  const list=[{key:'trait',name:prize?.name||kit?.name||d.ability,
    text:prize?.reward||kit?.text||d.text,meta:prize?'Reinforcement':kit?'Refit':'Innate',tag:'',known:true}];
  if(tier===null){
    list[0].meta='Summoned · Cannot cast';
    return list;
  }
  if(kit&&focus.siegeKit!=='trebuchet'){
    list[0].text+=' '+(focus.siegeKit==='crew'?'+15 HP per repair':'+8% attack damage')+' per artillery lesson. Academy '+tier+'/3.';
    return list;
  }
  const cycle=cooldownOf(skill.seconds,veteran(id,focus?.branch));
  const learned=focus?.spellRanks?.[3]!==0;
  list.push({key:0,name:skill.name,text:skillText(id),tag:'',known:learned,
    meta:(learned?'':'Unlearned · ')+cycle+'s cycle'});
  if(d.direct){
    const u=d.upgrade,known=tier>0;
    if(u)list.push({key:1,name:u.name,known,tag:'',meta:known?'Upgrade · Learned':'Upgrade · '+['','Keep I','Keep II','Keep III'][u.tier]+' · '+u.cost+'g',text:upgradeText(u)});
    return list;
  }
  lessons.forEach(({name},index)=>{
    const key=index+1,tag=['I','II','III'][index],known=key<=tier;
    list.push({key,name,known,tag,meta:known?'Learned · '+tag:'Academy '+tag+' · '+costOf(id,index)+'g',
      text:skillText(id,key)+' Follows '+list.at(-1).name+'.'});
  });
  return list;
}
export function moveBar(id,list,preview=false){
  return '<div class="move-bar" role="group" aria-label="'+(preview?'Preview abilities':'Abilities')+'">'+list.map(m=>{
    const css='move-icon '+(m.known?'known':'locked');
    const art=abilityIcon(id,m.key)+(m.tag?'<em>'+m.tag+'</em>':!m.known?statIcon('lock'):'');
    const description=m.meta+'\n'+m.text;
    return preview?'<button type="button" class="'+css+'" data-move="'+m.key+'"'+hint(m.name,description)+'>'+art+'</button>':
      tip(css,art,m.name,description);
  }).join('')+'</div>';
}
export function laneIcons(id,focus){
  const kit=fighterKit({unitId:id,build:focus?.build});
  if(!kit)return [];
  return [...BASICS,'r'].map((k,i)=>{
    const ult=k==='r',spell=ult?laneUltimate(id,focus?.build):kit[k];
    const rank=ult?Number(!!focus?.build?.[2]):focus?.spellRanks?.[i],remaining=focus?.autoSpells?.[k];
    const locked=!!focus?.spellRanks&&!rank;
    const status=locked?'Unlearned':ult&&focus?.ultimateUsed?'Cast':remaining?Math.ceil(remaining)+'s left':rank?'Rank '+rank:'';
    const effect=ult?'Level '+ULTIMATE_LEVEL+' · '+spell.text:
      laneEffect(spell)+' · '+laneCooldown(spell,focus?.boon==='arcane',rank||1)+'s cooldown';
    const key=k.toUpperCase();
    return {key,spell,locked,title:key+' · '+spell.name,detail:(status?status+'\n':'')+effect};
  });
}
export function heroBar(id,focus){
  return '<div class="lane-icons" role="group" aria-label="Lane spells">'+laneIcons(id,focus).map(({key,spell,locked,title,detail})=>
    tip('move-icon'+(locked?' locked':''),rune(spell)+'<em>'+key+'</em>',title,detail)).join('')+'</div>';
}
