import { commandStyle, strategy, AI_ORDERS } from './commanders.js';
import { AI_TIERS, unlockedTier } from './ai-tiers.js';
import { ladderHTML } from './tier-ladder.js';
import { RIVALS, encounter, duelRecords, recordDuel, cleared } from './campaign.js';
import { ARMIES, FACTION } from './armies.js';
import { encounterBonus } from './mastery.js';
import { NAMES } from './lineup.js';

const $=id=>document.getElementById(id);
const time=t=>t?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'—';
export function createClimb({show,choose,faction}){
  const button=$('local-ladder'),panel=$('climb'),tiers=$('climb-tiers');
  const banner=panel.querySelector('.rival-banner');
  tiers.insertAdjacentHTML('afterend','<p id="climb-rule"></p><p id="climb-choose">Choose a rival</p>'+
    '<div id="climb-houses" role="group" aria-labelledby="climb-choose"></div>');
  banner.insertAdjacentHTML('afterend','<p id="climb-feat" hidden></p><div id="climb-ledger"></div>');
  $('climb-tip').insertAdjacentHTML('afterend','<p id="climb-style"></p>');
  banner.setAttribute('aria-live','polite');
  let book=duelRecords(),chosen,house,nextHouse,reward;
  const entry=f=>book.entries[chosen+'/'+f];
  function selectTier(i){
    chosen=i;
    const main=RIVALS[i];
    house=!entry(main)?.wins?main:FACTION.find(f=>!entry(f)?.wins)??
      (i===5?FACTION.find(f=>!entry(f)?.feat):null)??main;
  }
  const render=()=>{
    const {top}=book,rival=AI_TIERS[chosen],foe=encounter(chosen,house),record=entry(house);
    const count=AI_TIERS.map((_,i)=>cleared(book,i)),total=count.reduce((sum,n)=>sum+n,0);
    $('local-rank').textContent=total+' / 36  ·  '+(total===36?'Mastered':AI_TIERS[unlockedTier(top)].name)+' ›';
    $('climb-record').textContent=(top+1)+(top===0?' crown':' crowns')+'  ·  '+total+' / 36 rivals';
    tiers.innerHTML=ladderHTML(top,chosen);
    tiers.querySelectorAll('button span').forEach((span,i)=>span.textContent=count[i]+' / 6');
    $('climb-rule').textContent=rival.blurb;
    $('climb-houses').innerHTML=FACTION.map(f=>{
      const opponent=encounter(chosen,f),r=entry(f),label=ARMIES[f].name+' · '+opponent.name+
        (r?.feat?' · Trial complete':r?.wins?' · Defeated':'');
      return '<button type="button" data-rival="'+f+'" title="'+label+'" aria-label="'+label+'" aria-pressed="'+(f===house)+
        '" data-cleared="'+!!r?.wins+'"><i class="crest '+f+'"></i><span>'+ARMIES[f].name+'</span>'+
        (r?.wins?'<b aria-hidden="true">'+(r.feat?'★':'✓')+'</b>':'')+'</button>';
    }).join('');
    banner.dataset.house=house;
    $('rival-crest').className='crest '+house;
    $('climb-house').textContent=ARMIES[house].name+' · '+foe.style.name;
    $('climb-enemy').textContent=foe.name;
    $('climb-tip').textContent=foe.lore;
    $('climb-style').textContent=foe.style.description;
    $('climb-feat').hidden=!foe.trial;
    if(foe.trial)$('climb-feat').textContent=(record?.feat?'★ Trial complete':'Emperor trial · +'+encounterBonus({emperorFeat:true})+' XP')+' · '+foe.trial;
    $('climb-ledger').innerHTML=[['Record',(record?.wins||0)+'W · '+(record?.losses||0)+'L'],['Fastest win',time(record?.best)],
      ['Win streak',book.streak],['Best streak',book.bestStreak]].map(([title,v])=>'<div><small>'+title+'</small><strong>'+v+'</strong></div>').join('');
    const first='+'+encounterBonus({firstClear:true})+' XP';
    const sweep='+'+encounterBonus({allFactions:true})+' XP';
    $('climb-next').textContent=chosen>top?
      'Win to '+(chosen===5?'earn the last crown':'unlock '+AI_TIERS[chosen+1].name)+'  ·  '+first:
      count[chosen]===6?'All six rivals defeated':
      record?.wins?'Defeat all six for '+sweep:
      count[chosen]===5?'Win to complete this rank  ·  +'+encounterBonus({firstClear:true,allFactions:true})+' XP':
      'First win '+first+'  ·  All six '+sweep;
    $('climb-play').textContent='Fight as '+ARMIES[faction()].name;
  };
  // The ranked ladder replaces this one wherever it can be reached.
  button.hidden=!$('ranked-ai').hidden;
  button.onclick=()=>{
    if(!book.temporary)book=duelRecords();
    selectTier(unlockedTier(book.top));render();show(panel);panel.scrollTop=0;
  };
  tiers.onclick=e=>{
    const item=e.target.closest('[data-tier]');
    if(!item||item.disabled)return;
    selectTier(Number(item.dataset.tier));render();tiers.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  };
  const houses=$('climb-houses');
  houses.onclick=e=>{
    const item=e.target.closest('[data-rival]');
    if(!item)return;
    house=item.dataset.rival;render();houses.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  };
  $('climb-play').onclick=()=>{panel.close();choose(chosen,book.top,house);};
  selectTier(unlockedTier(book.top));render();
  return {
    get top(){return book.top;},
    get nextHouse(){return nextHouse;},
    get reward(){return reward;},
    complete(s){
      if(!book.temporary)book=duelRecords();
      const i=s.muster.campaign,won=s.status==='victory';
      const result=recordDuel(s,book);
      reward=result;
      const next=result?.unlocked&&i<5?i+1:i;
      selectTier(next);
      if(!won)house=s.enemyFaction;
      nextHouse=house;
      render();
      const label=won?(result?.firstClear?'First victory':'Victory'):'Defeat';
      $('reason').textContent=AI_TIERS[i].name+' · '+encounter(i,s.enemyFaction).name+' · '+label+' in '+time(s.time);
      const marks=[];
      if(result?.unlocked)marks.push(i===5?'All six crowns earned':result.unlocked+' unlocked');
      if(result?.allFactions)marks.push('All rivals defeated at this rank');
      if(result?.emperorFeat)marks.push('Emperor trial complete');
      if(result?.personalBest&&!result.firstClear)marks.push('Personal best');
      if(book.temporary)marks.push('This session only');
      if(marks.length){
        const banner=document.createElement('strong');
        banner.className='unlock';
        banner.textContent=marks.join(' · ');
        $('reason').append(banner);
      }
      $('rematch').textContent=next!==i?'Challenge '+AI_TIERS[next].name:
        (won&&nextHouse!==s.enemyFaction?'Fight ':won?'Replay ':'Retry ')+encounter(next,nextHouse).name;
      return next;
    },
  };
}

export function createCouncil(order){
  const panel=$('war-council');
  let previous,stamp;
  panel.addEventListener('change',e=>{
    const seat=Number(e.target.dataset.ally);
    if(!seat)return;
    stamp=null;
    order('request',{seat,id:e.target.value});
  });
  return (s,final,online)=>{
    const m=s.muster;
    const hidden=final||online||!m.frontier||m.teamSize<2;
    panel.hidden=hidden;
    if(hidden){previous=null;return;}
    const key=[m.seed,...m.leaders.slice(1,m.teamSize).map(l=>l.faction)].join('/');
    const now=Math.floor(m.tick/10);
    if(previous===key&&stamp===now)return;
    if(previous!==key){
      panel.innerHTML='<h3>Ally orders <small>One rotation</small></h3>'+m.leaders.slice(1,m.teamSize).map((l,j)=>{
        const i=j+1,style=commandStyle(s,i);
        return '<div class="ally-order"><i class="crest '+l.faction+'"></i><div><b>'+NAMES[i]+' · '+style.name+
          '</b><p aria-live="polite"></p></div><select aria-label="Orders for '+NAMES[i]+'" data-ally="'+i+'">'+
          Object.entries({auto:'Act freely',...AI_ORDERS}).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+
          '</select><small></small></div>';
      }).join('');
    }
    previous=key;stamp=now;
    for(const select of panel.querySelectorAll('select')){
      const i=Number(select.dataset.ally),request=m.leaders[i].request;
      const line=select.parentNode.querySelector('p'),quote=strategy(s,i).detail;
      if(line.textContent!==quote)line.textContent=quote;
      if(select.value!==(request?.id||'auto'))select.value=request?.id||'auto';
      select.nextSibling.textContent=request?Math.ceil((request.until-m.tick)/10)+'s':'Auto';
    }
  };
}
