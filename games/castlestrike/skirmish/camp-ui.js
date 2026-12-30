import { CARDS, unlock } from './armies.js';
import { MERCS, CAMPS } from '../src/mercenaries.js';
import { portrait, kinds } from './cards.js';
import { hired, hireBlock, crystalWait } from './direct.js';
import { spendableGold } from './frontier.js';
import { typeIcon } from '../src/unit-types.js';
import { statIcon } from './unit-glyphs.js';
import { SPECIALS, skillText } from './specials.js';

export const gem='<i class="gem" aria-hidden="true"></i>';
export const crystalText=(l,tick,practice)=>{
  const wait=practice?0:Math.ceil(crystalWait(tick)/10);
  return wait?Math.floor(wait/60)+':'+String(wait%60).padStart(2,'0'):l.crystals.toLocaleString('en-US');
};
// One card in the tray opens all four camps.
export const campCard=()=>'<button type="button" class="troop camp-card" data-camps aria-haspopup="dialog" '+
  'data-hint="Mercenaries (C)\nStrong troops from four camps, for gold and crystals. They march with every wave.">'+
  '<div class="portrait">'+portrait('brute')+'<kbd>C</kbd><i class="copies" hidden aria-hidden="true"></i></div>'+
  '<b>Mercenaries</b><div class="stats"></div><div class="purchase"></div></button>';

export function initCamp({show,match,pick}){
  const dialog=document.createElement('dialog');
  dialog.id='camp';
  dialog.setAttribute('aria-labelledby','camp-title');
  dialog.innerHTML='<div class="camp-heading"><div><h2 id="camp-title">Mercenaries</h2>'+
    '<p>Hired troops march with every wave. They take no ranks or upgrades.</p></div>'+
    '<div class="camp-purse"><span><i class="coin"></i><b data-purse="gold"></b></span><span>'+gem+'<b data-purse="crystals"></b></span></div>'+
    '<button type="button" class="close" aria-label="Close">×</button></div>'+
    '<div class="camp-list">'+Object.entries(CAMPS).map(([id,camp])=>
      '<section aria-labelledby="camp-'+id+'"><header><h3 id="camp-'+id+'">'+camp.name+'</h3><small>'+camp.trade+'</small></header><div>'+
      Object.values(MERCS).filter(d=>d.camp===id).map(d=>
        '<button type="button" data-hire-merc="'+d.id+'"><span class="camp-face">'+portrait(d.id)+typeIcon(d.role)+'</span>'+
        '<b>'+d.name+'</b><small class="camp-count"></small><span class="camp-price"></span></button>').join('')+'</div></section>').join('')+'</div>'+
    '<div class="camp-detail" aria-live="polite"><div class="camp-copy"></div><button type="button" class="gold" id="camp-hire"></button></div>';
  document.body.append(dialog);
  const q=s=>dialog.querySelector(s),buttons=[...dialog.querySelectorAll('[data-hire-merc]')];
  let chosen='hatchet',drawn,stamp;
  const put=(node,html)=>{if(node.innerHTML!==html)node.innerHTML=html;};
  function refresh(){
    if(!dialog.open)return;
    const s=match();
    if(!s){dialog.close();return;}
    const l=s.muster.leaders[0],gold=spendableGold(l);
    const next=[gold,l.crystals,l.keep,Math.ceil(crystalWait(s.muster.tick)/10),chosen,...l.slots.map(p=>p?.id)].join('/');
    if(next===stamp)return;
    stamp=next;
    put(q('[data-purse=gold]'),gold.toLocaleString('en-US'));
    put(q('[data-purse=crystals]'),crystalText(l,s.muster.tick,s.muster.practice));
    for(const b of buttons){
      const d=CARDS[b.dataset.hireMerc],n=hired(l,d.id),locked=unlock(d)>l.keep;
      b.setAttribute('aria-pressed',String(d.id===chosen));
      b.classList.toggle('locked',locked);
      b.classList.toggle('poor',!locked&&(n>=d.limit||gold<d.cost||l.crystals<d.crystals));
      put(b.querySelector('.camp-count'),n+' of '+d.limit);
      put(b.querySelector('.camp-price'),locked?'<i class="lock"></i>Keep '+['','I','II','III'][unlock(d)]:
        '<span class="'+(gold<d.cost?'short':'')+'"><i class="coin"></i>'+d.cost+'</span><span class="'+(l.crystals<d.crystals?'short':'')+'">'+gem+d.crystals+'</span>');
    }
    const d=CARDS[chosen];
    if(drawn!==chosen){
      drawn=chosen;
      q('.camp-copy').innerHTML='<strong>'+d.name+'</strong><div class="camp-stats">'+statIcon('hp')+d.hp+' '+statIcon('attack')+d.damage+' '+
        statIcon('armor')+d.armor+' '+statIcon('range')+d.range+'m '+statIcon('speed')+d.attackSpeed+'s</div><em>'+kinds(d)+'</em>'+
        '<p><b>'+d.ability+'</b> '+d.text+'</p><p><b>'+SPECIALS[d.id].name+'</b> '+skillText(d.id)+'</p>';
    }
    const block=hireBlock(s,0,d.id)||(!l.slots.includes(null)?'Formation full. Dismiss a troop first.':gold<d.cost?'Need '+(d.cost-gold)+' more gold.':'');
    q('#camp-hire').disabled=!!block;
    put(q('#camp-hire'),block||'Hire '+d.name);
  }
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('[data-hire-merc]');
    if(e.target.closest('.close')){dialog.close();return;}
    if(b){chosen=b.dataset.hireMerc;refresh();return;}
    if(e.target.closest('#camp-hire')){dialog.close();pick(chosen);}
  });
  dialog.addEventListener('dblclick',e=>{
    if(e.target.closest('[data-hire-merc]')&&!q('#camp-hire').disabled){dialog.close();pick(chosen);}
  });
  return {
    open(id){if(id)chosen=id;stamp=drawn=undefined;show(dialog);refresh();},
    refresh,
  };
}
