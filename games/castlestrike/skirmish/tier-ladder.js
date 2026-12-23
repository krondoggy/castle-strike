import { AI_TIERS, unlockedTier } from './ai-tiers.js';
import { ARMIES, FACTION } from './armies.js';
import { encounter, rivalBeaten, rivalCount } from './campaign.js';

// The ranked AI ladder, shared by the main menu and the arena lobby. top is
// the strongest tier the player has beaten (-1 for none). The player picks
// any unlocked tier; the choice is remembered across the static site and
// the arena so a redirect keeps it.
const KEY='frontier-ai-tier';
const LOCK='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const CROWN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>';

export function chosenTier(top){
  let saved=NaN;
  try{
    const tier=localStorage.getItem(KEY);
    if(tier!==null)saved=Number(tier);
  }catch{}
  const reach=unlockedTier(top);
  return Number.isInteger(saved)&&saved>=0&&saved<=reach?saved:reach;
}
export function chooseTier(tier){
  try{localStorage.setItem(KEY,String(tier));}catch{}
}

export function ladderHTML(top,chosen){
  const reach=unlockedTier(top);
  return AI_TIERS.map((t,i)=>{
    const state=i<=top?'beaten':i<=reach?'open':'locked';
    const badge=state==='beaten'?CROWN:state==='locked'?LOCK:'<small>'+(i===0&&top<0?'Start':'Next')+'</small>';
    return '<li data-state="'+state+'"><button type="button" data-tier="'+i+'" aria-pressed="'+(i===chosen)+'"'+
      (state==='locked'?' disabled aria-label="'+t.name+', locked"':'')+'>'+badge+
      '<b>'+t.name+'</b><span>'+t.rating+'</span></button></li>';
  }).join('');
}

export function ladderNote(top,chosen){
  const reach=unlockedTier(top),t=AI_TIERS[chosen];
  const next=reach<AI_TIERS.length-1?' Beat the '+AI_TIERS[reach].name+' to unlock the '+AI_TIERS[reach+1].name+'.':
    top>=AI_TIERS.length-1?' You have beaten every tier.':' Only the '+AI_TIERS[reach].name+' remains.';
  return t.name+': '+t.blurb+next;
}

// The six rivals of a tier. A battle draws one the player has not beaten yet.
export function rivalsHTML(tier,mask){
  return FACTION.map(f=>{
    const foe=encounter(tier,f),beaten=rivalBeaten(mask,f);
    return '<li data-beaten="'+beaten+'" title="'+foe.name+' · '+ARMIES[f].name+' '+foe.style.name+'"><i class="crest '+f+'" aria-hidden="true"></i>'+
      '<span>'+foe.name+'</span>'+(beaten?'<b aria-label="Beaten">✓</b>':'')+'</li>';
  }).join('');
}
export const rivalsNote=(tier,mask)=>rivalCount(mask)+' of '+FACTION.length+' '+AI_TIERS[tier].name+' rivals beaten';

// Wires a list of tier buttons. pick runs with the new choice.
export function bindLadder(list,pick){
  list.onclick=e=>{
    const button=e.target.closest('button[data-tier]');
    if(!button||button.disabled)return;
    chooseTier(Number(button.dataset.tier));
    pick(Number(button.dataset.tier));
  };
}
