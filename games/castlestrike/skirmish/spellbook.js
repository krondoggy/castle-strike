import { fighterKit } from './evolution.js';

// Both key layouts issue the same orders in recordings and network play.
// The third basic moves to F when W is reserved for walking.
export const spellOrder=walk=>walk?['q','e','w','r']:['q','w','e','r'];
export const keyLabel=(key,walk)=>key==='dash'?'Space':key==='w'&&walk?'F':key.toUpperCase();
export function walkKeys(){
  try{return localStorage.getItem('frontier-keys')!=='qwer';}catch{return true;}
}
const marks={
  dash:'M3 7L14 16 3 25 10 16Z M13 4L29 16 13 28 20 16Z',
  trait:'M16 2L20 11 30 16 20 21 16 30 12 21 2 16 12 11Z M16 9L12 16 16 23 20 16Z',
  fire:'M17 2C21 11 13 12 22 17L24 10C37 29 10 36 6 23Q3 16 11 10L11 17Q17 14 17 2Z M16 18Q9 26 16 27Q22 26 16 18Z',
  shield:'M16 2L28 6Q29 23 16 30Q3 23 4 6Z M16 7L9 10Q10 20 16 24Z',
  ice:'M16 1L20 11 28 8 22 16 28 24 20 21 16 31 12 21 4 24 10 16 4 8 12 11Z M16 11L13 16 16 21 19 16Z',
  leaf:'M28 3Q-3 3 7 24L3 30 13 22Q31 27 28 3Z M9 21L22 8 14 20Z',
  lightning:'M18 2L4 19H14L10 30 28 12H18L24 2Z',
  heal:'M12 4H20V12H28V20H20V28H12V20H4V12H12Z',
  arrow:'M4 25L17 12 12 10 29 3 22 20 20 15 7 28 2 30Z M5 17L12 15 5 22Z M16 20L15 27 9 27Z',
  blade:'M4 25L8 21 4 16 8 16 11 18 22 5 29 3 27 10 14 21 16 24 16 28 11 24 7 29 3 29Z',
  skull:'M12 28V24Q1 21 6 11Q9 2 18 4Q30 6 27 19L21 24V28H18V24H15V28Z M9 13Q8 21 15 18V16Z M24 13L18 16V18Q25 21 24 13Z',
  wave:'M3 24Q21 31 28 6Q27 32 3 24Z M3 17Q16 22 23 5Q18 26 3 17Z M4 11L15 5 9 13Z',
  ring:'M16 2A14 14 0 1 1 15.99 2Z M16 5A11 11 0 1 0 16.01 5Z M16 7L19 13 25 16 19 19 16 25 13 19 7 16 13 13Z',
};
function glyph(k,d){
  if(k==='trait'||k==='dash')return k;
  if(d.kind==='ward')return d.heal?'heal':'shield';
  if(d.burn||d.ignite)return 'fire';
  if(d.leech||d.finish)return 'skull';
  if(d.arc||/thunder|storm|lightning/i.test(d.name))return 'lightning';
  if(d.root||/seed|bloom|leaf/i.test(d.name))return 'leaf';
  if(/frost|winter|ic[eiy]|snow|silence/i.test(d.name))return 'ice';
  return d.kind==='wave'?'wave':d.kind==='ring'?'ring':d.break||d.stun?'blade':'arrow';
}
export function rune(k,d){
  return '<i class="spell-rune" aria-hidden="true" style="--ink:'+(d.color||'#dcb577')+'">'+
    '<svg viewBox="0 0 32 32"><path fill-rule="evenodd" d="'+marks[glyph(k,d)]+'"/></svg></i>';
}
export function spellList(id,build){
  const kit=fighterKit({unitId:id,build}),walk=walkKeys();
  return '<div class="spell-list">'+[...spellOrder(walk),'trait'].map(k=>{
    const d=kit[k],trait=k==='trait';
    return '<div class="spell-row">'+rune(k,d)+'<div><strong>'+d.name+'</strong><small>'+
      (trait?'Passive':(k==='r'?'Ultimate · ':'')+keyLabel(k,walk)+' · '+d.cooldown/10+'s')+'</small></div><p>'+d.text+'</p></div>';
  }).join('')+'</div>';
}
export function laneBasics(id,build){
  const kit=fighterKit({unitId:id,build});
  return '<div class="spell-strip">'+spellOrder(walkKeys()).filter(k=>k!=='r')
    .map(k=>'<span>'+rune(k,kit[k])+kit[k].name+'</span>').join('')+'</div>';
}
