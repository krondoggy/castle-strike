import { fighterKit } from './evolution.js';
import { rune } from './spell-art.js';

// Both key layouts issue the same orders in recordings and network play.
// The third basic moves to F when W is reserved for walking.
export const spellOrder=walk=>walk?['q','e','w','r']:['q','w','e','r'];
export const keyLabel=(key,walk)=>key==='dash'?'Space':key==='guard'?'C':key==='w'&&walk?'F':key.toUpperCase();
export function walkKeys(){
  try{return localStorage.getItem('frontier-keys')!=='qwer';}catch{return true;}
}
export function spellList(id,build){
  const kit=fighterKit({unitId:id,build,paced:true}),walk=walkKeys();
  return '<div class="spell-list">'+[...spellOrder(walk),'trait'].map(k=>{
    const d=kit[k],trait=k==='trait';
    return '<div class="spell-row">'+rune(d)+'<div><strong>'+d.name+'</strong><small>'+
      (trait?'Passive':(k==='r'?'Ultimate · ':'')+keyLabel(k,walk)+' · '+d.cooldown/10+'s')+'</small></div><p>'+d.text+'</p></div>';
  }).join('')+'</div>';
}
export function laneBasics(id,build){
  const kit=fighterKit({unitId:id,build});
  return '<div class="spell-strip">'+spellOrder(walkKeys()).filter(k=>k!=='r')
    .map(k=>'<span>'+rune(kit[k])+kit[k].name+'</span>').join('')+'</div>';
}
