import { SHOWN as CARDS, noCommander } from './armies.js';
import { upgrade } from './lineup.js';
import { benefits, veteran } from './veterans.js';

const numerals=['','I','II','III'];
const insignia=path=>'<svg class="promotion-mark" aria-hidden="true" viewBox="0 0 24 24">'+
  '<path fill="currentColor" d="'+path+'"/></svg>';
const promote=insignia('M2 9 12 2l10 7v5l-10-7-10 7zm0 8 10-7 10 7v5l-10-7-10 7z');
const evolve=insignia('M2 3h8L7 6l5 6 5-6-3-3h8v8l-3-3-5 6v8h-4v-8L5 8l-3 3z');
const crown=insignia('M1 5l6 5 5-8 5 8 6-5-3 12H4zm3 14h16v3H4z');

// Paid rank and the hero's XP level are separate progressions.
// Legends and mercenaries are bought at full strength.
const fixed=unit=>!!CARDS[unit.id].legendary||!!CARDS[unit.id].camp;
export function rankBadge(unit){
  if(!unit||fixed(unit))return '';
  return '<em class="rank-badge" data-rank="'+unit.rank+'" aria-hidden="true">'+numerals[unit.rank]+'</em>';
}

export const rankPrice=unit=>unit.rank===3?0:upgrade(unit,noCommander());

export function rankHint(unit){
  if(CARDS[unit.id].camp)return 'Mercenary · Takes no ranks';
  if(CARDS[unit.id].legendary)return 'Legendary · Upgrade at the Armory';
  const path=veteran(unit.id,unit.branch);
  if(path)return 'Rank III · '+path.name;
  if(unit.rank===3)return 'Rank III · Choose path';
  return 'Rank '+numerals[unit.rank]+' · '+(unit.rank===1?'Promote':'Evolve')+' for '+rankPrice(unit)+' gold';
}

export function initRanks(){
  const main=document.getElementById('rank'),board=document.getElementById('board'),mini=document.getElementById('mini');
  // Keep the whole yard available for dragging and swapping. The shortcut
  // sits on the frame beside the selected row, or in its header on phones.
  const quick=document.createElement('button');
  quick.id='rank-quick';
  quick.hidden=true;
  quick.onclick=()=>main.click();
  document.getElementById('formation-trim').append(quick);
  main.setAttribute('aria-keyshortcuts','U');

  return (slots,summary,gold)=>{
    // A delivery can make several units affordable without a formation edit.
    if(summary.rankGold===gold)return;
    summary.rankGold=gold;
    slots.forEach((unit,j)=>{
      if(!unit&&!board.children[j].hasAttribute('data-rank-ready'))return;
      const ready=!!unit&&!unit.branch&&!fixed(unit)&&gold>=rankPrice(unit);
      board.children[j].toggleAttribute('data-rank-ready',ready);
      mini.children[j].toggleAttribute('data-rank-ready',ready);
    });

    const slot=summary.selected,unit=slots[slot];
    main.hidden=!unit||fixed(unit);
    quick.hidden=main.hidden||!!unit?.branch;
    if(main.hidden)return;
    const path=veteran(unit.id,unit.branch),cost=rankPrice(unit),first=unit.rank===1;
    const mark=path?crown:first?promote:evolve;
    const label=path?'Veteran':first?'Promote':unit.rank===3?'Choose path':'Evolve';
    const price=cost?'<span class="rank-price"><i class="coin" aria-hidden="true"></i>'+cost+'</span>':'';
    const name=CARDS[unit.id].name;
    const action=path?path.name+' · Rank III':(first?'Promote to rank II':'Choose a rank III path')+(cost?' · '+cost+' gold':'');
    const detail=path?benefits(path).join(' · '):first?'+32% base health and damage.':'Choose a permanent veteran path for this unit.';
    const hint=name+' · '+action+'\n'+detail+(gold<cost?'\nNeed '+(cost-gold)+' more gold.':path?'':'\nShortcut · U');
    main.disabled=!!path||gold<cost;
    main.innerHTML=mark+'<span>'+label+'</span>'+price;
    quick.innerHTML=mark+(price||'<span>Path</span>');
    quick.setAttribute('aria-disabled',String(main.disabled));
    quick.style.setProperty('--rank-row',board.children[slot].style.top);
    for(const button of [main,quick]){
      button.dataset.hint=hint;
      button.setAttribute('aria-label',name+' · '+action);
      button.setAttribute('aria-haspopup',!first&&!path?'dialog':'false');
    }
  };
}
