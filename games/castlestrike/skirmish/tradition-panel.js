import { ARMIES, CARDS, HERO_OPTIONS } from './armies.js';
import { HERO_COSTS, TOWN_BONUS, isDirect, townBonus } from './direct.js';
import { bridgeState } from './lineup.js';
import { TRADITIONS, tradition, traditionText, loadBonus } from './traditions.js';
import { paintKeep } from './settlement.js';

const $=id=>document.getElementById(id);
const choicesFor=(faction,goldV2)=>goldV2?TRADITIONS[faction].slice(0,1):TRADITIONS[faction];
// Make the choices available before a match, but only paint the six
// miniatures once someone actually opens this chapter.
export function kingdomGuide(current){
  const chapter=$('kingdom-guide'),panel=$('guide-factions');
  let nav,details,goldV2=true;
  function select(faction){
    const a=ARMIES[faction];
    const heroes=HERO_OPTIONS[faction];
    for(const b of nav.children)b.setAttribute('aria-pressed',b.dataset.kingdom===faction);
    details.dataset.house=faction;
    details.innerHTML='<p><b>'+a.trait+'</b> · '+a.effect+'</p>'+
      (goldV2?'<p>Battle tradition · Activates automatically at <b>Keep II</b>.</p>':'<p>Choose one tradition at <b>Keep II</b> for this match.</p>')+
      choicesFor(faction,goldV2).map(t=>'<p><b>'+t.name+'</b> · '+(TOWN_BONUS[t.id]||t.text)+'</p>').join('')+
      '<p>Hire up to three heroes for '+HERO_COSTS.join(', ')+' gold. Preview their talents below.</p>'+
      heroes.map(hero=>'<button type="button" data-hero-info="'+hero.id+'" aria-haspopup="dialog">'+hero.name+' ›</button>').join(' ');
  }
  chapter.addEventListener('toggle',()=>{
    if(!chapter.open)return;
    if(!nav){
      nav=document.createElement('div');
      nav.setAttribute('role','group');
      nav.setAttribute('aria-label','Preview a kingdom');
      for(const [f,a] of Object.entries(ARMIES)){
        const b=document.createElement('button'),canvas=document.createElement('canvas');
        canvas.width=canvas.height=132;
        paintKeep(canvas,3,undefined,f);
        canvas.setAttribute('aria-hidden','true');
        b.type='button';b.dataset.kingdom=f;b.dataset.house=f;
        b.append(canvas,a.name);
        b.onclick=()=>select(f);
        nav.append(b);
      }
      details=document.createElement('section');
      details.setAttribute('aria-live','polite');
      panel.append(nav,details);
    }
    select(current());
    chapter.scrollIntoView({block:'start'});
  });
  const rule=$('tradition-rule'),automatic=rule.textContent;
  return function prepareGuide(currentRules){
    goldV2=currentRules;
    $('gold-cadence').hidden=!goldV2;
    rule.textContent=goldV2?automatic:'Choose a permanent battle or economy bonus at the Keep. Each commander gets one choice per match.';
    if(chapter.open&&nav)select(current());
  };
}

// Small reliefs on the two banners. Keep the cut-outs open at phone scale.
const seals={
  shield:'M24 2 43 9 40 29 34 38 24 46 14 38 8 29 5 9ZM24 8 12 13 14 26 17 32 24 38 31 32 34 26 36 13ZM24 11 27 19 33 22 27 25 24 33 21 25 15 22 21 19Z',
  hall:'M2 17 24 3 46 17V20H2ZM24 9 20 13 24 17 28 13ZM7 22H13V36H7ZM21 22H27V36H21ZM35 22H41V36H35ZM5 38H43V41H46V45H2V41H5Z',
  axe:'M5 3Q4 20 21 25L29 17 21 9Q14 12 5 3ZM3 27Q20 26 23 34L32 25 39 32 35 36 31 33 18 46 13 41 19 35ZM25 7 30 2 46 18 41 23ZM27 13 9 31 5 27 23 9Z',
  chest:'M3 20V14Q3 6 12 6H36Q45 6 45 14V20H30V17H18V20ZM10 10V18H14V10ZM34 10V18H38V10ZM3 23H18V31H30V23H45V42H3ZM10 25V38H14V25ZM34 25V38H38V25ZM21 20H27V28H21Z',
  skull:'M7 22C-1 -2 49 -2 41 22L39 31 34 32 32 41 28 43V36H26V44H22V36H20V43L16 41 14 32 9 31ZM12 16Q10 32 22 22ZM36 16 26 22Q38 32 36 16ZM24 24 20 31H28Z',
  soul:'M7 26C9 14 22 16 21 2 32 7 36 15 32 23L41 15C48 31 37 43 24 46 9 44 2 36 4 20ZM14 31Q14 40 24 42 35 39 33 29L28 33Q30 25 23 19 23 26 14 31Z',
  flower:'M24 1Q38 12 24 18 10 12 24 1ZM2 15Q18 8 18 23 9 32 2 15ZM46 15Q30 8 30 23 39 32 46 15ZM10 42Q7 26 20 28 29 38 10 42ZM38 42Q41 26 28 28 19 38 38 42ZM24 18 30 24 24 30 18 24Z',
  tree:'M24 1 37 16H31L43 28H32L45 38 29 34 32 45H16L19 34 3 38 16 28H5L17 16H11ZM24 11 21 27 24 31 27 27Z',
  bolt:'M27 2H42L28 19H42L12 46 20 27H6Z',
  anvil:'M2 11H20V7H46V18L36 23H31Q27 33 40 36V41H10V36Q24 32 19 23 7 23 2 11ZM24 11V14H42V11Z',
  wings:'M3 5 16 12 20 23 12 20 19 28 11 27 20 34C9 34 4 22 3 5ZM45 5 32 12 28 23 36 20 29 28 37 27 28 34C39 34 44 22 45 5ZM24 10 29 25 24 44 19 25Z',
  crown:'M2 10 15 21 24 3 33 21 46 10 41 35H7ZM24 17 19 25 24 32 29 25ZM7 38H41V43H7Z',
};
function banner(l,choice,i){
  return '<article><div class="tradition-seal"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill-rule="evenodd" d="'+seals[choice.icon]+'"/></svg></div>'+
    '<div><small>'+(i?'Economy':'Battle')+'</small><h3>'+choice.name+'</h3></div><p>'+traditionText(choice,l)+'</p>'+
    (l.goldV2?'':'<button data-tradition="'+choice.id+'" aria-label="Adopt '+choice.name+'"></button>')+'</article>';
}
function standing(l,match){
  if(l.goldV2)return l.tradition?'Active on every new march.':'Activates automatically at Keep II.';
  if(!l.tradition)return l.keep<2?'Choose one tradition when you reach Keep II.':'Choose one for this match. Included with Keep II.';
  if(l.tradition==='plunder')return l.plunder+' of 5 kills rewarded this wave';
  if(isDirect(l)&&l.tradition===TRADITIONS[l.faction][1].id){
    const bonus=townBonus(l,bridgeState(match()).owner>0,id=>!!CARDS[id].hero);
    return bonus?'+'+bonus+' gold every 10s':'No bonus yet.';
  }
  if(l.tradition==='tithe')return l.souls+' of 15 losses · +'+loadBonus(l,'gold')+' gold per delivery';
  if(l.tradition===TRADITIONS[l.faction][0].id)return 'Applies to every new march.';
  const g=loadBonus(l,'gold'),w=loadBonus(l,'lumber');
  return g||w?[g&&'+'+g+' gold',w&&'+'+w+' lumber'].filter(Boolean).join(' · ')+' per delivery':'No delivery bonus yet.';
}
export function initTraditions({match,order,confirmAction}){
  const box=document.createElement('section');
  box.id='traditions';
  box.hidden=true;
  box.setAttribute('aria-label','Kingdom traditions');
  $('keep-layout').append(box);
  const leader=()=>match().muster.leaders[0];
  const tab=$('tradition-page');
  let key,summary;
  box.onclick=e=>{
    const b=e.target.closest('[data-tradition]');
    if(!b||b.disabled)return;
    const l=leader(),choice=tradition(l.faction,b.dataset.tradition);
    confirmAction('Adopt '+choice.name+'?',traditionText(choice,l)+' This choice lasts for the rest of the match.',
      'Adopt tradition',()=>order('tradition',{id:choice.id}));
  };
  return function refresh(){
    const l=leader(),open=!l.goldV2&&l.keep>=2&&!l.tradition;
    tab.classList.toggle('ready',open);
    if(box.hidden)return;
    const current=[l.faction,l.goldV2,open,l.tradition].join('/');
    if(current!==key){
      key=current;
      const choices=choicesFor(l.faction,l.goldV2);
      box.innerHTML='<header><i class="crest '+l.faction+'" aria-hidden="true"></i><div><h3>'+ARMIES[l.faction].name+(l.goldV2?' tradition':' traditions')+'</h3>'+
        '<p role="status"></p></div></header><div class="tradition-pair">'+choices.map((choice,i)=>banner(l,choice,i)).join('')+'</div>';
      summary=box.querySelector('header p');
      for(const b of box.querySelectorAll('button')){
        const id=b.dataset.tradition,active=l.tradition===id;
        b.disabled=!open;
        b.parentElement.className=active?'sworn':l.tradition?'passed':'';
        b.textContent=active?'✦ Active':l.tradition?'Forgone':open?'Choose':'Keep II';
        b.setAttribute('aria-label',tradition(l.faction,id).name+' · '+b.textContent);
      }
    }
    const note=standing(l,match);
    if(summary.textContent!==note)summary.textContent=note;
  };
}
