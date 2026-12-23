import { waveAt } from './campaign.js';
import { REWARDS, REWARD_TICKS, pendingReward, canRepair } from './duel-rewards.js';

const sigils={
  banner:['#ffae71','M6 35V5m-2 0h4M7 9q6-5 13 0t14-1l-4 8 4 7q-6 5-14 1T7 24m11-11 4 3-4 4-4-4Z'],
  treasury:['#f5cd66','M5 16q0-8 7-8h16q7 0 7 8v16H5ZM5 18h12m6 0h12M17 16h6v7h-6Zm-6-7v9m18-9v9m0 2v11m-18-11v11'],
  reinforcements:['#a8d4ff','M8 22V16a12 12 0 0 1 24 0v6l-5 2v10l-5 2V20l9-3M9 17l9 3v16l-5-2V24l-5-2m12-18v9M5 26l3 4m27-4-3 4'],
  fortification:['#aade9c','M5 33h30M9 33l2-16-4-5V6h5v5h5V6h6v5h5V6h5v6l-4 5 2 16M11 17h18M16 33v-7a4 4 0 0 1 8 0v7'],
  arcane:['#dbadff','M20 3 34 20 20 37 6 20ZM20 3l5 17-5 17-5-17ZM6 20h28M6 5v6M3 8h6m25 21v6m-3-3h6'],
};
export function initDuelRewards(order){
  const panel=document.createElement('aside');
  panel.id='duel-prize';
  panel.setAttribute('aria-label','Duel rewards');
  panel.hidden=true;
  panel.innerHTML='<header><strong></strong> <time></time></header><div>'+
    Object.entries(REWARDS).map(([id,{name,text}])=>{
      const [color,path]=sigils[id];
      return '<button type="button" data-reward="'+id+'" style="--sigil:'+color+'">'+
        '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="'+path+'"/></svg><b>'+name+'</b><span>'+text+'</span></button>';
    }).join('')+'</div><p role="status"></p>';
  const title=panel.querySelector('strong'),time=panel.querySelector('time'),foot=panel.querySelector('p');
  const fort=panel.querySelector('[data-reward=fortification]');
  const change=(el,label)=>{if(el.textContent!==label)el.textContent=label;};
  for(const event of ['pointerdown','pointerup','click','wheel'])panel.addEventListener(event,e=>e.stopPropagation());
  panel.onclick=e=>{
    const b=e.target.closest('[data-reward]');
    if(b&&!b.disabled)order('reward',{id:b.dataset.reward});
  };
  // On short, wide screens the command bar occupies half the viewport.
  // Escape the battlefield's isolated stacking context for this layout.
  const narrowField=window.matchMedia('(max-height:480px) and (min-width:610px)');
  const mount=()=>document.getElementById(narrowField.matches?'arena':'field').append(panel);
  mount();
  narrowField.addEventListener('change',mount);
  return s=>{
    const m=s.muster,d=m.duels?.at(-1);
    const offer=pendingReward(m)?.winner==='player';
    const result=d?.reward&&m.tick<d.picked+55;
    const visible=m.evolution&&s.status==='playing'&&!m.interlude&&(offer||result);
    if(!visible){if(!panel.hidden)panel.hidden=true;return;}
    panel.hidden=false;
    panel.classList.toggle('claimed',!offer);
    if(offer){
      change(title,'Choose your spoils');
      change(time,Math.ceil((waveAt(m,d.wave)+REWARD_TICKS-m.tick)/10)+'s');
      change(foot,(m.teamSize>1?'First allied pick · ':'')+'Defaults to War Banner');
      const full=!canRepair(s,'player');
      if(fort.disabled!==full){
        fort.disabled=full;
        change(fort.lastElementChild,full?'All standing defenses are at full health.':REWARDS.fortification.text);
      }
    }else{
      change(title,(d.winner==='player'?'Your team':'Enemy team')+' · '+REWARDS[d.reward].name);
      change(time,'');
      change(foot,REWARDS[d.reward].text);
    }
  };
}
