import { heroesOf, heroBearer } from './hero-roster.js';
import { ARMIES, CARDS, HERO_OPTIONS } from './armies.js';
import { portrait } from './cards.js';
import { HEROES, FORMS, nextHeroStage, capstone, heroPath } from './heroes.js';
import { paintHero } from './regalia.js';
import { benefits } from './veterans.js';
import { spellList, laneBasics } from './spellbook.js';
import { rune } from './spell-art.js';
import { DUEL_SKILLS } from './duel-skills.js';
import { createTalentTree } from './talent-tree.js';
import { AURAS } from './commander-auras.js';

const $=id=>document.getElementById(id);
const roman=['','I','II','III'];
export function showLaneAura(node,id,enabled){
  const aura=enabled&&AURAS[id];
  node.hidden=!aura;
  node.innerHTML=aura?'<small>Lane aura · '+aura.radius+'m</small><strong>'+aura.name+'</strong> <span>'+aura.text+'</span>':'';
}
export function initHeroes({show,order,leader,practice,match}){
  const panel=$('hero-panel'),tiers=$('hero-tiers'),forms=$('hero-forms'),adopt=$('hero-adopt');
  const aura=document.createElement('div');
  aura.className='lane-aura';
  forms.after(aura);
  let id,branch,leaf,stamp,evolution;
  const owner=()=>{const l=leader();return l?.faction===CARDS[id].faction?heroBearer(l,id)||(heroesOf(l).length?null:l):null;};
  const tree=createTalentTree({panel,match,owner,order,spells});
  function spells(h,build){
    const cadence='Once per march after '+(build?.[4]===1?2:3)+' attacks.';
    $('hero-power').innerHTML='<div>'+rune(h.icon?h:DUEL_SKILLS[id].r)+'<small>'+(build?'Lane':'Legendary')+' ultimate</small><h3>'+h.name+'</h3></div>'+
      '<p>'+h.text+' <em>'+cadence+'</em></p>';
    $('hero-spellbook').innerHTML='<summary>Spells · Lane &amp; duel</summary><div class="spell-chapter">'+
      '<h3>Lane · Automatic</h3>'+laneBasics(id,build)+
      (build?'<p>Enemy deaths within 14 m grant XP, more for stronger enemies. Use the portrait on the left to learn spells. Choose an ultimate at level 5.</p>':
        '<p>Heroes move and cast independently. '+h.name+' unlocks on the third march.</p>')+
      (build?'<p class="talent-power">'+h.text+' '+cadence+'</p>':'')+
      '<h3>Bridge · Direct control</h3>'+spellList(id,build)+
      '<p>Basic attacks fire automatically. Aim and cast your spells. Dash with Space to dodge an attack.</p></div>';
  }
  function open(unit){
    const h=HEROES[unit],d=CARDS[unit];
    if(!h||!d?.hero||panel.open&&$('menu').hidden)return;
    id=unit;stamp=null;branch=leaf=0;
    const l=owner(),p=leader()?.slots.find(p=>p?.id===id);
    panel.dataset.house=d.faction;
    panel.querySelector('.crest').className='crest '+d.faction;
    $('hero-name').textContent=d.name;
    $('hero-house').textContent=ARMIES[d.faction].name+' · '+h.title;
    const bench=$('hero-bench');
    bench.hidden=$('hero-practice').hidden=$('menu').hidden;
    showLaneAura(aura,id,!bench.hidden||match?.()?.muster?.battlePlans);
    if(!bench.hidden){
      bench.innerHTML=HERO_OPTIONS[d.faction].map(t=>'<button type="button" data-preview="'+t.id+
        '" aria-pressed="'+(t.id===unit)+'"><span>'+portrait(t.id)+'</span>'+t.name+'</button>').join('');
    }
    forms.innerHTML=[1,2,3].map(stage=>'<div><canvas width="246" height="246" aria-hidden="true"></canvas>'+
      '<b>'+FORMS[stage]+'</b><small>March '+roman[stage]+(stage===3?'+':'')+'</small></div>').join('');
    [...forms.children].forEach((node,i)=>paintHero(node.firstChild,id,i+1,p||{}));
    $('hero-spellbook').open=false;
    evolution=!bench.hidden||!!match?.()?.muster?.evolution;
    panel.classList.toggle('evolution',evolution);
    if(evolution)tree.open(id,!bench.hidden);
    else legacy(h,l);
    render();
    if(!panel.open)show(panel);
    panel.querySelector('.hero-scroll').scrollTop=0;
    if(evolution&&!adopt.hidden)tiers.scrollIntoView({block:'nearest'});
  }
  function legacy(h,l){
    spells(h);
    adopt.textContent='Lock path';
    function nodes(list,stage){
      return '<fieldset><legend>'+roman[stage]+' · '+(stage===2?'Choose a talent':'Enhance the ultimate')+'</legend>'+
        '<div>'+list.map((t,i)=>'<button type="button" data-stage="'+stage+'" data-node="'+(i+1)+'">'+
        '<b>'+t.name+'</b><span>'+(stage===2?benefits(t).join(' · '):t.text)+'</span></button>').join('')+'</div></fieldset>';
    }
    tiers.innerHTML=nodes(h.paths,2)+h.paths.map(t=>nodes(t.leaves,3)).join('');
    const current=l?.heroTalents;
    if(current)[branch,leaf]=current;
    else branch=1;
  }
  $('hero-practice').onclick=()=>practice(id,tree.sample());
  $('hero-bench').onclick=e=>{
    const b=e.target.closest('[data-preview]');
    if(b&&b.dataset.preview!==id)open(b.dataset.preview);
  };
  function render(){
    const l=owner(),owned=l?.heroChoice===id||l?.slots?.some(p=>p?.id===id),locked=l?.heroTalents;
    if(locked)[branch,leaf]=locked;
    const stage=owned?nextHeroStage(l):0;
    stamp=evolution?tree.stamp(stage):[stage,locked].join('/');
    [...forms.children].forEach((node,i)=>{
      node.classList.toggle('next',i+1===stage);
      node.classList.toggle('passed',i+1<stage);
    });
    if(evolution){tree.render();return;}
    for(const [j,group] of [...tiers.children].entries()){
      group.hidden=j!==0&&j!==branch;
      for(const b of group.querySelectorAll('button')){
        b.setAttribute('aria-pressed',+b.dataset.node===(j?leaf:branch));
        b.disabled=!!locked;
      }
    }
    adopt.hidden=!owned||!!locked;
    adopt.disabled=!leaf;
    const next=stage?'Next march · '+FORMS[stage]:'Preview';
    $('hero-next').innerHTML='<b>'+next+'</b><span>'+(locked?
      heroPath(id,locked).name+' → '+capstone(id,locked).name+' · Locked':
      owned?'Free choice · Permanent this match.':'Tap the recruited hero card to lock a path.')+'</span>';
  }
  function refresh(){
    if(!panel.open)return;
    const l=owner();
    const owned=l?.heroChoice===id||l?.slots?.some(p=>p?.id===id);
    const stage=owned?nextHeroStage(l):0;
    if((evolution?tree.stamp(stage):[stage,l?.heroTalents].join('/'))!==stamp)render();
  }
  tiers.onclick=e=>{
    if(evolution){tree.choose(e.target);return;}
    const b=e.target.closest('button[data-node]');
    if(!b||b.disabled)return;
    if(b.dataset.stage==='2'){
      if(+b.dataset.node===branch)return;
      branch=+b.dataset.node;leaf=0;
    }else leaf=+b.dataset.node;
    render();
  };
  adopt.onclick=()=>{
    if(evolution){tree.confirm();return;}
    if(!leaf||adopt.disabled)return;
    if(order('talent',{id,branch,capstone:leaf}))panel.close();
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-hero-info]');
    if(b)open(b.dataset.heroInfo);
  });
  return {open,refresh};
}
