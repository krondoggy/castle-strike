import { ARMIES, CARDS } from './armies.js';
import { HEROES, FORMS, nextHeroStage, capstone, heroPath } from './heroes.js';
import { paintHero } from './regalia.js';
import { benefits } from './veterans.js';

const $=id=>document.getElementById(id);
const roman=['','I','II','III'];
export function initHeroes({show,order,leader}){
  const panel=$('hero-panel'),tiers=$('hero-tiers'),forms=$('hero-forms'),adopt=$('hero-adopt');
  let id,branch,leaf,stamp;
  const owner=()=>{const l=leader();return l?.faction===CARDS[id].faction?l:null;};
  function open(unit){
    const h=HEROES[unit],d=CARDS[unit];
    if(!h||!d?.hero||panel.open)return;
    id=unit;stamp=null;branch=leaf=0;
    const l=owner(),p=l?.slots.find(p=>p?.id===id);
    panel.dataset.house=d.faction;
    panel.querySelector('.crest').className='crest '+d.faction;
    $('hero-name').textContent=d.name;
    $('hero-house').textContent=ARMIES[d.faction].name+' · '+h.title;
    forms.innerHTML=[1,2,3].map(stage=>'<div><canvas width="246" height="246" aria-hidden="true"></canvas>'+
      '<b>'+FORMS[stage]+'</b><small>March '+roman[stage]+(stage===3?'+':'')+'</small></div>').join('');
    [...forms.children].forEach((node,i)=>paintHero(node.firstChild,id,i+1,p||{}));
    $('hero-power').innerHTML='<div><small>Legendary ultimate</small><h3>'+h.name+'</h3></div>'+
      '<p>'+h.text+' <em>Once per march after 3 attacks.</em></p>';
    function nodes(list,stage){
      return '<fieldset><legend>'+roman[stage]+' · '+(stage===2?'Choose a talent':'Enhance the ultimate')+'</legend>'+
        '<div>'+list.map((t,i)=>'<button type="button" data-stage="'+stage+'" data-node="'+(i+1)+'">'+
        '<b>'+t.name+'</b><span>'+(stage===2?benefits(t).join(' · '):t.text)+'</span></button>').join('')+'</div></fieldset>';
    }
    tiers.innerHTML=nodes(h.paths,2)+h.paths.map(t=>nodes(t.leaves,3)).join('');
    const current=l?.heroTalents;
    if(current)[branch,leaf]=current;
    else branch=1;
    render();
    show(panel);
    panel.querySelector('.hero-scroll').scrollTop=0;
  }
  function render(){
    const l=owner(),owned=l?.slots.some(p=>p?.id===id),locked=l?.heroTalents;
    if(locked)[branch,leaf]=locked;
    const stage=owned?nextHeroStage(l):0;
    stamp=[stage,locked].join('/');
    [...forms.children].forEach((node,i)=>{
      node.classList.toggle('next',i+1===stage);
      node.classList.toggle('passed',i+1<stage);
    });
    for(const [j,group] of [...tiers.children].entries()){
      group.hidden=j!==0&&j!==branch;
      for(const b of group.querySelectorAll('button')){
        b.setAttribute('aria-pressed',+b.dataset.node===(j?leaf:branch));
        b.disabled=!!locked;
      }
    }
    adopt.hidden=!owned||!!locked;
    adopt.disabled=!leaf;
    const next=stage?'Next march · '+FORMS[stage]:'Preview · Recruit at Keep III';
    $('hero-next').innerHTML='<b>'+next+'</b><span>'+(locked?
      heroPath(id,locked).name+' → '+capstone(id,locked).name+' · Locked':
      owned?'Free choice · Permanent this match.':'Tap the recruited hero card to lock a path.')+'</span>';
  }
  function refresh(){
    if(!panel.open)return;
    const l=owner();
    const owned=l?.slots.some(p=>p?.id===id);
    if([owned?nextHeroStage(l):0,l?.heroTalents].join('/')!==stamp)render();
  }
  tiers.onclick=e=>{
    const b=e.target.closest('button[data-node]');
    if(!b||b.disabled)return;
    if(b.dataset.stage==='2'){
      if(+b.dataset.node===branch)return;
      branch=+b.dataset.node;leaf=0;
    }else leaf=+b.dataset.node;
    render();
  };
  adopt.onclick=()=>{
    if(!leaf||adopt.disabled)return;
    if(order('talent',{id,branch,capstone:leaf}))panel.close();
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-hero-info]');
    if(b)open(b.dataset.heroInfo);
  });
  return {open,refresh};
}
