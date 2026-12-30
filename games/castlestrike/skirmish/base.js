import { COLORS, KEEP_COST, keepCost, keepName, TROOPS, unlock } from './lineup.js';
import { KEEP_WOOD, spendableGold } from './frontier.js';
import { DIRECT_KEEP_COST, KEEP_TICKS, isDirect, upgradeWait } from './direct.js';
import { ARMIES, SHOWN } from './armies.js';
import { portrait } from './cards.js';
import { price, townIcon } from './workforce.js';
import { paintKeep } from './settlement.js';

const $=id=>document.getElementById(id);
const buildings=[
  {key:'armory',tier:2,name:'Armory',detail:'Boost damage, health and speed for the whole army.'},
  {key:'academy',tier:3,name:'Academy',detail:'Teach each troop three new attacks or spells for future marches.'},
];

// Both the Keep and a locked building offer the same next keep tier.
export function keepUpgrade(leader){
  const {keep,lumber}=leader;
  const cost=keepCost(leader),wood=leader.peasants&&!isDirect(leader)?KEEP_WOOD[keep]:0;
  const budget=spendableGold(leader);
  const need=[budget<cost&&(cost-budget)+' gold',lumber<wood&&(wood-lumber)+' lumber'].filter(Boolean);
  if(leader.keepAt!==undefined)return {cost,wood,available:false,building:true,need:''};
  return {cost,wood,available:!!cost&&!need.length,need:need.join(' and ')};
}

export function initBase({show,order,match,openForge,workforce}){
  const panel=$('keep-panel'),buy=$('upgrade-keep');
  const keepArt=document.createElement('canvas');
  keepArt.width=keepArt.height=160;
  panel.querySelector('.crest').replaceChildren(keepArt);
  const leader=()=>match().muster.leaders[0];
  const site=key=>document.querySelector('[data-work="'+key+'"]');
  const lumberCost=keep=>workforce&&!isDirect(leader())?KEEP_WOOD[keep]:0;
  const remaining=()=>Math.ceil(upgradeWait(leader(),match().muster.tick)/10);
  function renderKeep(reason){
    const {keep,faction,goldV2}=leader();
    panel.dataset.house=faction;
    if(keepArt.dataset.level!==String(keep)||keepArt.dataset.faction!==faction){
      paintKeep(keepArt,keep,COLORS[0],workforce?faction:undefined);
      keepArt.dataset.faction=faction;
      keepArt.dataset.level=keep;
    }
    $('keep-house').textContent=ARMIES[faction].name;
    $('keep-title').textContent=keepName(keep);
    $('keep-note').hidden=!!workforce&&!reason;
    $('keep-note').textContent=reason||'Upgrade your keep to unlock new buildings and recruits for your army.';
    const direct=isDirect(leader());
    $('keep-levels').innerHTML=buildings.map(({tier,name:old,key,detail:oldDetail})=>{
      const name=direct&&key==='academy'?'Unit upgrades':old;
      const detail=direct?(key==='armory'?'Boost damage, health and speed for the whole army.':'Teach each troop its own upgrade.'):oldDetail;
      const available=keep>=tier;
      const recruits=TROOPS[faction].map(d=>SHOWN[d.id]).filter(d=>unlock(d)===tier&&(!workforce||!d.hero));
      const title=available||!workforce?'<strong>'+name+'</strong>':
        '<button class="inspect-building" data-open="'+key+'" data-hint="'+detail+'" aria-label="Preview '+name+'">'+name+' ›</button>';
      const level='<b class="tier">'+keepName(tier)+'</b>';
      const action=available?'<button data-open="'+key+'" data-hint="'+detail+'" aria-label="Open '+name+'">Open</button>':
        price((isDirect(leader())?DIRECT_KEEP_COST:KEEP_COST)[tier-1],lumberCost(tier-1));
      return '<section class="'+(available?'built':tier===keep+1?'next':'locked')+'" data-building="'+key+'">'+
        '<header>'+level+title+action+'</header>'+
        '<p>'+(isDirect(leader())?(key==='armory'?'Stronger troops, Armory ranks III and IV, unit upgrades &amp; '+(goldV2?'your battle tradition':'one tradition'):'The strongest troops, Armory ranks V and VI &amp; the last unit upgrades'):key==='armory'?(workforce?'Army upgrades &amp; one tradition':'Army damage, health &amp; speed'):'3 new skills per unit')+'</p>'+
        '<div class="unlocks">'+recruits.map(d=>'<span>'+portrait(d.id)+d.name+'</span>').join('')+'</div></section>';
    }).join('');
    refreshWallet();
    workforce?.refreshKeep();
  }
  function refreshWallet(){
    const {keep,gold}=leader(),{cost,wood,available,need,building}=keepUpgrade(leader());
    $('keep-gold').textContent=gold.toLocaleString('en-US');
    buy.disabled=!available;
    buy.innerHTML=building?keepName(keep+1)+' ready in '+remaining()+'s':cost?'Upgrade to '+keepName(keep+1)+(need?'<small>Need '+need+'</small>':price(cost,wood)):'Keep fully upgraded';
  }
  function openKeep(reason,upgrades=!!reason){
    renderKeep(reason);
    workforce?.showPage(upgrades);
    show(panel);panel.querySelector('.building-content').scrollTop=0;
  }
  buy.onclick=()=>{if(order('keep'))panel.close();};
  $('keep-levels').onclick=e=>{
    const key=e.target.dataset.open;
    if(key){panel.close();openForge(key);}
  };
  $('return-keep').onclick=()=>{$('smithy').close();openKeep('',true);};
  $('keep').onclick=site('hall').onclick=()=>openKeep();
  $('forge').onclick=()=>!workforce&&leader().keep<2?openKeep('',true):openForge();
  for(const b of buildings)site(b.key).onclick=()=>workforce||leader().keep>=b.tier?openForge(b.key):
    openKeep('The '+b.name+' opens automatically at '+keepName(b.tier)+'.');
  let last='',wallet='';
  function refresh(){
    const {keep,gold,lumber,keepAt}=leader(),cost=keepCost(leader()),wood=lumberCost(keep);
    const canBuy=keepUpgrade(leader()).available,timer=keepAt===undefined?0:remaining();
    if(workforce&&panel.open){
      const key=[gold,lumber,keep,canBuy,timer].join('/');
      if(wallet!==key){wallet=key;refreshWallet();}
    }
    if(workforce)$('keep-page').classList.toggle('ready',canBuy);
    const choosing=!!workforce&&!leader().goldV2&&keep>=2&&!leader().tradition;
    const key=isDirect(leader())+'-'+keep+'-'+canBuy+'-'+choosing+'-'+timer;
    if(last===key)return;
    last=key;
    $('keep').textContent=keepName(keep)+(timer?' · '+timer+'s':choosing?' ✦':cost?' ↑':'');
    $('keep').classList.toggle('ready',canBuy||choosing);
    $('keep').dataset.hint=timer?keepName(keep+1)+' is ready in '+timer+'s.':choosing?'Choose a tradition at the Keep (K).':cost?'Upgrade to '+keepName(keep+1)+' for '+cost+' gold'+(wood?' and '+wood+' lumber':'')+(isDirect(leader())?'. Takes '+KEEP_TICKS/10+' seconds':'')+' (K)':'Keep fully upgraded (K)';
    const hall=site('hall');
    hall.innerHTML=(workforce?townIcon('hall'):'')+'<span>'+keepName(keep)+(workforce?'':'<small>'+(cost?'Upgrade · '+cost+'g':'Fully built')+'</small>')+'</span>';
    if(workforce)hall.dataset.hint=choosing?'Choose a tradition at the Keep (K).':isDirect(leader())?'Build gold mines and upgrade the Keep (K).':'Hire peasants, build houses and upgrade the keep (K).';
    hall.classList.toggle('ready',canBuy||choosing);
    hall.classList.toggle('choice-ready',choosing);
    for(const b of buildings){
      // Direct Strike battles open both from Keep I.
      const direct=isDirect(leader()),active=direct||keep>=b.tier,node=site(b.key);
      const upgrades=direct&&b.key==='academy',name=upgrades?'Unit upgrades':b.name,detail=upgrades?'Teach each troop its own upgrade.':b.detail;
      node.classList.toggle('unbuilt',!active);
      const requirement=active?'':'<i class="lock" aria-hidden="true"></i><small>'+['','I','II','III'][b.tier]+'</small>';
      node.innerHTML=(workforce?townIcon(b.key):'')+'<span>'+name+requirement+'</span>';
      node.dataset.hint=(active?'':'Opens at '+keepName(b.tier)+'. ')+detail;
      node.setAttribute('aria-label',name+(active?'':' · Opens at '+keepName(b.tier)));
    }
  }
  return {openKeep,refresh};
}
