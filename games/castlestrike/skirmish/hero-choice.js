import { heroesOf, heroBearer } from './hero-roster.js';
import { ARMIES, HERO_OPTIONS, heroReady, profile } from './armies.js';
import { portrait, frame } from './cards.js';
import { HEROES } from './heroes.js';
import { DUEL_SKILLS } from './duel-skills.js';
import { laneBasics, spellList } from './spellbook.js';
import { SPECIALS,skillText } from './specials.js';
import { abilityIcon } from './ability-art.js';
import { training, heroLevel } from './lane-training.js';
import { rune } from './spell-art.js';
import { marchWave } from './inspection.js';
import { heroPlinth } from './regalia.js';
import { KINGS, OATHS } from './lore.js';
import { heroCost, heroBlock, MAX_HEROES } from './direct.js';
import { spendableGold } from './frontier.js';
import { showLaneAura } from './hero-panel.js';

const roles={
  paladin:'Paladin',blademaster:'Blademaster',deathknight:'Death Knight',
  sylva:'Wildkeeper',tor:'Storm Lord',iselle:'Seraph',
};
const role=d=>roles[d.id]||d.job;

export function initHeroChoice({show,match,claim,talents}){
  const dialog=document.createElement('dialog');
  dialog.id='hero-choice';
  dialog.setAttribute('aria-labelledby','hero-choice-title');
  dialog.setAttribute('aria-describedby','hero-terms');
  dialog.innerHTML=`
    <div class="draft-heading">
      <i class="crest" aria-hidden="true"></i>
      <div><small id="hero-call"></small><h2 id="hero-choice-title">Pick your hero</h2></div>
      <strong role="timer" id="hero-countdown" aria-label="Time remaining"></strong>
      <button type="button" class="close" aria-label="Decide later">×</button>
    </div>
    <div id="hero-duel-note"><span id="hero-summons"></span>
      <button type="button" id="hero-duel-preview" aria-controls="hero-detail">Duel skills</button>
    </div>
    <div id="hero-waiting" role="status" hidden>
      <span class="draft-face"></span>
      <div><h3>Waiting for commanders</h3>
        <p>Your hero fights automatically on the road. In a duel, click or tap to move, aim your spells, and use <kbd>R</kbd> for your ultimate.</p>
      </div>
    </div>
    <div class="draft-body">
      <div id="hero-options" role="group" aria-label="Faction heroes"></div>
      <div id="hero-detail" aria-live="polite">
        <div class="draft-figure">
          <i class="draft-light" aria-hidden="true"></i>
          <canvas width="300" height="300" aria-hidden="true"></canvas>
        </div>
        <div class="draft-traits">
          <h3></h3><p class="draft-oath"></p><div id="hero-attributes"></div>
          <div class="lane-aura"></div>
          <div class="draft-basics"></div>
          <section class="draft-move"></section>
          <section class="draft-ultimate"></section>
        </div>
      </div>
    </div>
    <div class="draft-order">
      <div id="hero-terms"><strong id="hero-arrival"></strong><span>Choose once · No Keep or population cost</span>
        <span id="hero-fallback"></span></div>
      <button type="button" id="hero-later">Later</button>
      <button type="button" id="hero-claim" class="gold"></button>
    </div>`;
  document.body.append(dialog);
  const node=selector=>dialog.querySelector(selector);
  const options=node('#hero-options'),arrival=node('#hero-arrival'),confirm=node('#hero-claim');
  const figure=node('canvas'),timer=node('#hero-countdown'),waiting=node('#hero-waiting');
  const toggle=node('#hero-duel-preview');
  const plinth=heroPlinth(figure),calm=matchMedia('(prefers-reduced-motion: reduce)');
  let selected,lastWave,painted,locked,timed,duelPreview,frameId,before=0;
  // The chosen hero stands alive on the plinth. Thirty frames a second are
  // plenty for one figure, and the loop ends as soon as the window closes.
  function animate(now){
    frameId=0;
    if(!dialog.open)return;
    const visible=selected&&figure.clientWidth&&!locked;
    if(visible&&selected!==painted){
      plinth.show(selected);painted=selected;before=0;
      figure.parentElement.classList.remove('called');
      void figure.offsetWidth;
      figure.parentElement.classList.add('called');
      if(calm.matches)plinth.draw(0);
    }
    if(visible&&!calm.matches&&now-before>=32){
      plinth.draw(before?Math.min(.1,(now-before)/1000):0);before=now;
    }
    if(!calm.matches)frameId=requestAnimationFrame(animate);
  }
  function draw(){
    if(dialog.open&&!frameId)frameId=requestAnimationFrame(animate);
  }
  new ResizeObserver(draw).observe(figure);
  function current(){
    const game=match(),s=game?.state,m=s?.muster;
    if(!s||s.status!=='playing'||game.result||document.body.classList.contains('replaying'))return null;
    if(m.interlude?.kind==='pick')return s;
    return (m.direct||m.practice&&!m.leaders[0].heroChoice)&&heroReady(s)?s:null;
  }
  // Preview the actual next sortie, including current Armory upgrades.
  const cost=s=>s.muster.direct&&!s.muster.practice?heroCost(s.muster.leaders[0])||0:0;
  const hired=(s,id)=>heroBearer(s.muster.leaders[0],id);
  function compare(s){
    const wave=marchWave(s),l=s.muster.leaders[0];
    const key=[wave,...heroesOf(l).map(h=>h.heroChoice+heroLevel(h))].join('/');
    if(lastWave===key)return;
    lastWave=key;
    for(const b of options.children)b.classList.toggle('hired',!!heroBearer(l,b.dataset.heroPick));
    arrival.textContent=(cost(s)?cost(s)+' gold':'Free')+' · Joins your next march (wave '+wave+')';
    const attrs=(d)=>{
      const p=profile(d.id,1,wave,false,l.forge,training(s.muster)?heroLevel(heroBearer(l,d.id)||{}):undefined);
      return [p.maxHp,Math.round(p.damage/p.attackSpeed),p.armor,p.range];
    };
    for(const d of HERO_OPTIONS[l.faction]){
      const [hp,dps,armor,range]=attrs(d);
      options.querySelector('[data-hero-pick="'+d.id+'"] .draft-stats').innerHTML=
        heroBearer(l,d.id)?'<span>Hired'+(training(s.muster)?' · Level '+heroLevel(heroBearer(l,d.id)):'')+'</span>':'<span>'+hp+' HP</span><span>'+dps+' DPS</span>';
      if(selected===d.id){
        const kit=DUEL_SKILLS[d.id];
        node('#hero-attributes').innerHTML=duelPreview?
          '<b>'+kit.maxHp+' HP</b><b>'+kit.attackDamage+' per hit</b><b>'+kit.range+'m</b><b>Space · Dash</b>':
          '<b>'+hp+' HP</b><b>'+dps+' DPS</b><b>'+armor+' armor</b><b>'+range+'m</b><b>'+(d.canHitAir?'Air & ground':'Ground')+'</b>';
      }
    }
  }
  function preview(s,d){
    selected=d.id;
    const h=HEROES[d.id];
    for(const button of options.children)button.setAttribute('aria-pressed',button.dataset.heroPick===selected);
    const move=(label,name,text)=>'<h4><small>'+label+'</small> '+name+'</h4><p>'+text+'</p>';
    toggle.textContent=duelPreview?'Lane skills':'Duel skills';
    toggle.setAttribute('aria-pressed',String(duelPreview));
    showLaneAura(node('.lane-aura'),d.id,s.muster.battlePlans&&!duelPreview);
    node('.draft-traits h3').textContent=d.name+' · '+(duelPreview?'Bridge duel':role(d));
    node('.draft-oath').textContent='“'+OATHS[d.id]+'”';
    node('.draft-basics').innerHTML=duelPreview?spellList(d.id):
      (training(s.muster)?'<small>Learn in lane</small>':'<small>Auto-cast</small>')+laneBasics(d.id);
    node('.draft-move').hidden=node('.draft-ultimate').hidden=duelPreview;
    node('.draft-move').innerHTML=training(s.muster)?move('Signature',abilityIcon(d.id,0)+SPECIALS[d.id].name,skillText(d.id)):move('Signature',abilityIcon(d.id)+d.ability,d.text);
    node('.draft-ultimate').innerHTML=move(training(s.muster)?'Ultimate · Level 5':'Ultimate',rune(DUEL_SKILLS[d.id].r)+h.name,h.text);
    node('.draft-traits').classList.toggle('preview-duel',duelPreview);
    lastWave=null;
    compare(s);
    draw();
  }
  function update(s){
    const l=s.muster.leaders[0],phase=s.muster.interlude;
    if(timed){
      const seconds=Math.max(0,Math.ceil((phase.duration-phase.tick)/10));
      if(timer.textContent!==seconds+'s'){
        timer.textContent=seconds+'s';
        timer.classList.toggle('urgent',seconds<=5);
      }
    }
    const chosen=timed?l.heroChoice:undefined;
    if(locked!==chosen){
      locked=chosen;
      const d=HERO_OPTIONS[l.faction].find(d=>d.id===locked);
      node('.draft-body').hidden=node('.draft-order').hidden=!!d;
      waiting.hidden=!d;
      toggle.hidden=!!d;
      node('#hero-choice-title').textContent=d?d.name+' chosen':s.muster.direct&&heroesOf(l).length?'Your heroes · '+heroesOf(l).length+' of '+MAX_HEROES:'Pick your hero';
      dialog.setAttribute('aria-describedby',d?'hero-waiting':'hero-terms');
      if(d)waiting.querySelector('.draft-face').innerHTML=portrait(d.id)+frame(l.faction);
    }
    if(!locked)compare(s);
    const short=cost(s)-spendableGold(l);
    const mine=hired(s,selected),block=!mine&&s.muster.direct&&l.heroChoice?heroBlock(l):'';
    confirm.disabled=!mine&&(!!block||short>0);
    const label=mine?'Talents':(cost(s)?'Hire ':'Claim ')+HERO_OPTIONS[l.faction].find(d=>d.id===selected).name;
    if(confirm.textContent!==label)confirm.textContent=label;
    arrival.hidden=!!mine||!!block;
    const terms=mine?'Fights for you until it falls, then returns with your next march':block?block:short>0?'Need '+short+' more gold':cost(s)?'Up to three heroes · Each returns with your next march after falling':'Choose once · No Keep or population cost';
    const line=arrival.nextElementSibling;
    if(line.textContent!==terms)line.textContent=terms;
  }
  function open(){
    const s=current();
    if(!s||dialog.open)return;
    timed=s.muster.interlude?.kind==='pick';
    if(!timed&&document.querySelector('dialog[open]'))return;
    const faction=s.muster.leaders[0].faction,choices=HERO_OPTIONS[faction];
    locked=null;duelPreview=false;
    dialog.dataset.house=faction;
    dialog.classList.toggle('timed',timed);
    node('#hero-later').hidden=node('.close').hidden=timed;
    timer.hidden=node('#hero-duel-note').hidden=node('#hero-fallback').hidden=!timed;
    node('#hero-fallback').textContent=choices[0].name+' joins if time runs out.';
    node('#hero-summons').textContent=KINGS[faction]+' seeks a champion for the duel at wave 20';
    node('.crest').className='crest '+faction;
    node('#hero-call').textContent=ARMIES[faction].name+(timed?' · Wave 5':s.muster.practice?' · Practice':'');
    options.innerHTML=choices.map(d=>
      '<button type="button" data-hero-pick="'+d.id+'" aria-controls="hero-detail">'+
      '<span class="draft-face">'+portrait(d.id)+frame(faction)+'</span>'+
      '<span class="draft-bio"><b>'+d.name+'</b><span>'+role(d)+'</span><span class="draft-stats"></span></span></button>').join('');
    preview(s,choices.find(d=>d.id===selected&&!hired(s,d.id))||choices.find(d=>!hired(s,d.id))||choices[0]);
    update(s);
    show(dialog);
    draw();
    node('.draft-body').scrollTop=0;
    if(!locked)node('[aria-pressed=true]').focus({preventScroll:true});
  }
  function refresh(){
    const s=current();
    if(!s){reset();return;}
    if(dialog.open)update(s);
    else if(s.muster.interlude?.kind==='pick')open();
  }
  // The simulation owns the clock and the fallback pick. This view must
  // never issue a choice on timeout, including on an online reconnect.
  dialog.addEventListener('cancel',e=>{if(timed)e.preventDefault();});
  node('#hero-later').onclick=node('.close').onclick=()=>{if(!timed)dialog.close();};
  options.onclick=e=>{
    const button=e.target.closest('[data-hero-pick]'),s=current();
    if(!button||!s||locked)return;
    const d=HERO_OPTIONS[s.muster.leaders[0].faction].find(d=>d.id===button.dataset.heroPick);
    if(d&&d.id!==selected){preview(s,d);update(s);}
  };
  toggle.onclick=()=>{
    const s=current();
    if(!s||locked)return;
    duelPreview=!duelPreview;
    preview(s,HERO_OPTIONS[s.muster.leaders[0].faction].find(d=>d.id===selected));
  };
  confirm.onclick=()=>{
    if(!dialog.open||!current()||locked)return;
    if(hired(current(),selected)){
      const id=selected;
      dialog.close();talents(id);
      return;
    }
    if(claim(selected)){
      if(!timed)dialog.close();
      refresh();
    }
  };
  function reset(){
    selected=lastWave=locked=timed=painted=null;
    if(dialog.open)dialog.close();
  }
  return {refresh,open,reset};
}
