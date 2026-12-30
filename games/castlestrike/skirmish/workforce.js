import { HOUSE_COST, HOUSE_SIZE, MAX_HOUSES, population, populationLimit, populationMessage, dismissLimit,
  PEASANT_COST, spendableGold, YIELD, INDUSTRY_BONUS, workers, remaining, tripTicks, loaded, lumberPrice,
  refundableHire, opening, loadSize, perMinute, industryCost, forecast } from './frontier.js';
import { keepName, timeToTurn, refund, bridgeState, earnings } from './lineup.js';
import { MAX_MINES, MINE_COSTS, MINE_INCOME, MINE_WAIT, BASE_INCOME, CROSSING_INCOME, TROOP_LIFE, TOWER_CRYSTALS, CRYSTAL_GIFT, CRYSTAL_TICKS, TOWER_BOUNTY, isDirect, mineCost, mineWait } from './direct.js';
import { initTraditions } from './tradition-panel.js';
import { initWarRoom } from './war-room.js';

const $=id=>document.getElementById(id);
const log='<i class="timber" aria-hidden="true"></i>';
const coin='<i class="coin" aria-hidden="true"></i>';
const peasant='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v-2h3a6 6 0 0 1 12 0h3v2zm4 1h10a5 5 0 0 1-10 0zm1 5 4 4 4-4c4 1 6 3 6 6H2q0-4 6-6Z"/></svg>';
const jobs=['gold','lumber'];
const names=['Gold mine','Sawmill'];
const roles=['miner','woodcutter'];
const signs={
  gold:'M1 15l5-8 6 1 2 7-7 5zm6-6 1 7 4-2-2-4zm6-4 5-3 5 6-3 6-4 .8zM10 21l6-5 5-.8 2 6z',
  lumber:'M10 1 3 10h3l-5 6h7v5h4v-5h6l-5-6h3zm7 3 5 7h-2l4 6h-5v4h-3v-3h6l-5-7h2l-3-5z',
  village:'M1 11 12 1l5 5V3h3v6l3 2-2 2-9-8-9 8zm3 2 8-7 8 7v8h-6v-7h-4v7H4z',
  hall:'M1 5l6 5 5-8 5 8 6-5-3 12H4zm3 13h16v3H4zm6-6 2 3 2-3-2-3z',
  armory:'M1 6h9V4h13v5l-5 3q-4 3 1 6l2 2H7l2-2q5-5-2-6Q3 11 1 6Z',
  academy:'M12 1l4 7 7 4-7 4-4 7-4-7-7-4 7-4zm0 6-3 5 3 5 3-5zM2 2l5 1-4 4zm20 0-1 5-4-4zM2 22l1-5 4 4zm20 0-5-1 4-4z',
};
export const townIcon=key=>'<svg class="site-icon" aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="'+signs[key]+'"/></svg>';
const change=(el,value)=>{if(el.textContent!==String(value))el.textContent=value;};
const hide=(el,hidden)=>{if(el.hidden!==hidden)el.hidden=hidden;};
const disable=(el,disabled)=>{if(el.disabled!==disabled)el.disabled=disabled;};
const hint=(el,text)=>{if(el.dataset.hint!==text)el.dataset.hint=text;};
const need=(cost,gold,lumber)=>[cost.gold>gold&&(cost.gold-gold)+' gold',
  cost.lumber>lumber&&(cost.lumber-lumber)+' lumber'].filter(Boolean).join(' and ');

export function price(gold,lumber=0){
  return '<span class="price"><span>'+coin+gold+'<em class="sr-only"> gold</em></span>'+
    (lumber?'<span>'+log+lumber+'<em class="sr-only"> lumber</em></span>':'')+'</span>';
}
export function purchase(id,leader,cost,muster){
  const wood=lumberPrice(id,muster);
  return '<span class="'+(spendableGold(leader)<cost?'short':'')+'">'+coin+cost+'</span>'+
    (wood?'<span class="wood '+(leader.lumber<wood?'short':'')+'">'+log+wood+'</span>':'');
}

function terms(gold,lumber){
  return '<span class="trade-terms">'+price(gold,lumber)+'<small class="income"></small></span>';
}

// Each peasant keeps a distinct route. Compare rounded totals so the preview
// matches the change in the wallet, even after a series of reassignments.
function workPlan(l,job,full){
  const rate=perMinute(l,job),cost=industryCost(l,job);
  const upgrade=cost?perMinute({...l,industry:{...l.industry,[job]:l.industry[job]+1}},job)-rate:0;
  const hire=full?0:perMinute({...l,peasants:[...l.peasants,{job}]},job)-rate;
  return {rate,cost,upgrade,hire,count:workers(l,job)};
}

function workRow(job,i){
  const steps=[1,2,3].map(()=>'<i></i>').join('');
  const shift=(from,to,sign)=>'<button data-shift="'+jobs[to]+'" aria-label="Move one '+roles[from]+' to the '+names[to].toLowerCase()+'" '+
    'data-hint="Move a '+roles[from]+' to the '+names[to].toLowerCase()+' after this delivery.">'+sign+'</button>';
  return '<section class="work-site" data-resource="'+job+'" aria-labelledby="'+job+'-site">'+
    '<h3 id="'+job+'-site">'+names[i]+'<span class="ranks" role="img">'+steps+'</span></h3>'+
    '<div class="load-line"><span class="load"></span><small class="due" hidden></small></div>'+
    '<div class="staffing">'+shift(i,1-i,'−')+
    '<span>'+peasant+
    '<strong id="'+job+'-count"></strong><em class="role sr-only"></em></span>'+shift(1-i,i,'+')+'</div>'+
    '<button data-hire="'+job+'">Hire '+roles[i]+terms(PEASANT_COST)+'</button>'+
    '<button data-industry="'+job+'"></button></section>';
}

export function initWorkforce({order,match,visit,confirmAction}){
  $('funding-guide').innerHTML=
    '<p><b>Income.</b> Every commander earns '+BASE_INCOME+' gold every 10 seconds<span id="gold-cadence"> (2 gold every 0.4 seconds)</span>.</p>'+
    '<p><b>Gold mines.</b> Build up to '+MAX_MINES+' in your town for '+MINE_COSTS.join(', ')+' gold. Each adds '+MINE_INCOME+' gold every 10 seconds. Wait '+MINE_WAIT/10+' seconds between mines.</p>'+
    '<p><b>Bridge.</b> Holding it adds '+CROSSING_INCOME+' gold every 10 seconds for each commander on your side.</p>'+
    '<p><b>Recruit timers.</b> A green countdown shows when your income will pay for a troop before your next march.</p>'+
    '<p><b>Troops.</b> You buy a troop once and it marches with every wave. Each copy fights for up to '+TROOP_LIFE+' seconds. Your formation has room for 100.</p>'+
    '<p><b>Tower.</b> Destroying the enemy tower pays '+TOWER_BOUNTY+' gold and '+TOWER_CRYSTALS+' crystals to every commander on your side.</p>'+
    '<p><b>Crystals.</b> They pay for mercenaries. '+CRYSTAL_GIFT+' arrive at 2:00, then '+600/CRYSTAL_TICKS+' every minute, the same for everyone.</p>';
  for(const id of ['keep','forge']){
    $(id+'-wave').insertAdjacentHTML('beforebegin','<span class="wood-stock">'+log+'<b id="'+id+'-wood"></b><em class="sr-only"> lumber</em></span>');
  }
  $('economy').querySelector('.treasury').outerHTML='<button id="homeland"><span>My base</span><small id="population"></small></button>';
  const rows=$('mines');
  rows.id='harvest';
  rows.innerHTML=jobs.map((job,i)=>
    '<button data-assign="'+job+'"><span class="stock">'+(i?log:coin)+'<b id="'+job+'"></b></span>'+
    '<span class="production"><b>'+peasant+'<span></span></b><small></small></span><strong>+</strong></button>'
  ).join('')+'<button id="crystals" aria-haspopup="dialog" data-hint="Crystals\nPay for mercenaries (C). The first 100 arrive at 2:00, then 100 every minute."><span class="stock"><i class="gem" aria-hidden="true"></i><b></b></span><span class="production"><small></small></span></button>';
  $('homeland').onclick=()=>controls.atBase?$('keep').click():visit();
  $('preview-label').onclick=()=>$('keep').click();
  $('sites').insertAdjacentHTML('beforeend','<button data-work="village" aria-haspopup="dialog">'+townIcon('village')+'<span><b id="village-label"></b><small id="village-count"></small></span></button>');
  function openHousing(){
    $('keep').click();
    if(!$('build-house').disabled)$('build-house').focus({preventScroll:true});
  }
  $('village-count').closest('button').onclick=openHousing;
  for(const [i,job] of jobs.entries()){
    const site=$('sites').children[i],button=rows.children[i];
    site.innerHTML=townIcon(job)+'<span><b></b></span><span class="staff" aria-hidden="true" hidden>'+peasant+'<strong></strong></span>';
    site.dataset.assign=job;
    button.onclick=site.onclick=()=>{
      if(isDirect(match().muster.leaders[0]))$('keep').click();
      else if(!match().muster.leaders[0].peasants.length)$('keep').click();
      else order('assign',{job});
    };
    const stock=$('keep-panel').querySelector(i?'.wood-stock':'.gold-stock');
    hint(stock,(i?'Lumber':'Gold')+' on hand and estimated income per minute.');
    stock.insertAdjacentHTML('beforeend','<small id="'+job+'-rate"></small>');
  }
  // Keep the marching orders and purse in sight on either page of the keep.
  $('keep-panel').querySelector('.banner form').before($('keep-wave'));
  $('keep-layout').insertAdjacentHTML('afterbegin',
    '<section id="crew" aria-label="Houses and peasants">'+
    '<div id="housing">'+
      '<div class="house-badge"><i aria-hidden="true"></i><b id="house-count"></b></div>'+
      '<div id="house-places"><strong>Population <span id="used-places"></span></strong>'+
        '<button type="button" id="residents" class="hint-seal" aria-label="Population breakdown">i</button></div>'+
      '<button id="build-house"><span>Build house <b>+'+HOUSE_SIZE+'</b></span>'+price(HOUSE_COST.gold,HOUSE_COST.lumber)+'</button>'+
    '</div>'+
    '<div class="work-yard">'+jobs.map(workRow).join('')+'</div>'+
    '<div class="crew-foot"><p id="crew-note" role="status"></p><button id="refund-worker">Undo hire · +'+PEASANT_COST+'g</button>'+
    '<button id="dismiss-worker" hidden>Dismiss peasant</button></div></section>');
  const content=$('keep-panel').querySelector('.building-content');
  content.insertAdjacentHTML('beforebegin',
    '<nav id="keep-pages" aria-label="Keep orders">'+
      '<button aria-controls="crew" id="crew-page">'+peasant+'<span>Peasants<span class="house-tab"> &amp; houses</span></span></button>'+
      '<button aria-controls="expansion" id="keep-page">'+townIcon('hall')+'Upgrades</button>'+
      '<button aria-controls="traditions" id="tradition-page">'+townIcon('academy')+'Traditions</button>'+
      '<button aria-controls="war-room" id="siege-page">'+townIcon('armory')+'Siege</button>'+
    '</nav>');
  const refreshTraditions=initTraditions({match,order,confirmAction});
  const warRoom=initWarRoom({match,order,price});
  function showPage(upgrades){
    const target=upgrades==='war-room'?'war-room':upgrades==='traditions'?'traditions':upgrades?'expansion':'crew';
    $('gold-works').hidden=!isDirect(match().muster.leaders[0]);
    $('siege-page').hidden=!match().muster.strongholds;
    for(const button of $('keep-pages').children){
      const id=button.getAttribute('aria-controls');
      $(id).hidden=target!==id;
      button.setAttribute('aria-pressed',target===id);
    }
    refreshTraditions();
    if(target==='war-room')warRoom.open();
    content.scrollTop=0;
  }
  $('crew-page').onclick=()=>showPage(false);
  $('keep-page').onclick=()=>showPage(true);
  $('tradition-page').onclick=()=>showPage('traditions');
  $('siege-page').onclick=()=>showPage('war-room');
  $('keep-panel').insertAdjacentHTML('beforeend',
    '<div id="forecast"><span>March <b id="march-eta"></b></span>'+
    jobs.map((job,i)=>'<span class="'+(i?'wood':'gold')+'-stock">'+(i?log:coin)+'<b id="'+job+'-total"></b><em class="sr-only"> '+job+'</em><small id="'+job+'-gain"></small></span>').join('')+
    '<button type="button" class="hint-seal" aria-label="March forecast" data-hint="Expected stock at your next march. (+) shows gold due before then. Excludes bridge income and purchases.">i</button></div>');
  // Direct Strike rules: one supply of gold, and mines that add to it.
  $('crew').insertAdjacentHTML('beforeend',
    '<section id="gold-works" aria-label="Gold mines"><h3 class="rule-title">Gold every 10 seconds</h3>'+
    '<dl><dt>Base income</dt><dd>+'+BASE_INCOME+'</dd><dt id="mine-tally"></dt><dd id="mine-yield"></dd>'+
    '<dt>Bridge</dt><dd id="bridge-yield"></dd><dt id="town-name">Tradition</dt><dd id="town-yield"></dd>'+
    '<dt><b>Total</b></dt><dd><b id="total-yield"></b></dd></dl>'+
    '<button id="build-mine"></button><p id="mine-note" role="status"></p></section>');
  function refreshMines(s){
    const l=s.muster.leaders[0],cost=mineCost(l),wait=Math.ceil(mineWait(l,s.muster.tick)/10);
    const holding=bridgeState(s).owner>0,total=earnings(s,0),bridge=holding?CROSSING_INCOME:0;
    change($('mine-tally'),'Gold mines · '+l.goldMines+' of '+MAX_MINES);
    change($('mine-yield'),'+'+l.goldMines*MINE_INCOME);
    change($('bridge-yield'),holding?'+'+bridge:'Hold it for +'+CROSSING_INCOME);
    hide($('town-name'),!!l.goldV2);
    hide($('town-yield'),!!l.goldV2);
    if(!l.goldV2)change($('town-yield'),l.tradition?'+'+(total-BASE_INCOME-bridge-l.goldMines*MINE_INCOME):l.keep<2?'Keep II':'Not chosen');
    change($('total-yield'),'+'+total);
    const button=$('build-mine'),short=cost?Math.max(0,cost-l.gold):0;
    const key=[cost,wait>0].join('/');
    if(button.dataset.state!==key){
      button.dataset.state=key;
      button.innerHTML=!cost?'All gold mines built':'<span>Build gold mine <b>+'+MINE_INCOME+'</b></span>'+price(cost);
    }
    disable(button,!cost||wait>0||short>0);
    button.querySelector('.price span')?.classList.toggle('short',short>0);
    change($('mine-note'),!cost?'':wait?'The next mine can be built in '+wait+'s.':short?'Need '+short+' more gold.':'Each mine pays 1 gold every 2s. Mines are built '+MINE_WAIT/10+' seconds apart.');
    return {total,cost,wait,short};
  }
  function refreshDirectKeep(s){
    const l=s.muster.leaders[0],{total}=refreshMines(s);
    refreshTraditions();
    const ticks=Math.round(timeToTurn(s)*10),income=forecast(l,ticks,s.muster.tick);
    change($('march-eta'),'in '+Math.ceil(ticks/10)+'s');
    change($('gold-total'),Math.min(99999,l.gold+income.gold).toLocaleString('en-US'));
    change($('gold-gain'),'(+'+income.gold+')');
    change($('gold-rate'),'+'+total*6+'/min');
  }
  function refreshDirect(s,atBase){
    const l=s.muster.leaders[0],total=earnings(s,0),cost=mineCost(l),wait=Math.ceil(mineWait(l,s.muster.tick)/10);
    controls.atBase=atBase;
    previous='';
    if($('keep-panel').open)refreshDirectKeep(s);
    const ready=cost&&!wait&&l.gold>=cost,mines=l.goldMines+'/'+MAX_MINES;
    const caption=!cost?'':wait?'Next gold mine in '+wait+'s':'Build a gold mine · '+cost+' gold';
    if(atBase)change($('preview-label'),caption);
    change($('gold'),l.gold);
    const button=rows.children[0],site=$('sites').children[0];
    change(button.querySelector('.production b span'),mines);
    change(button.querySelector('small'),'+'+total+' / 10s');
    button.classList.remove('unstaffed');
    disable(button,false);disable(site,false);
    const info='Gold mines '+mines+' · '+(caption||'All built')+(l.goldV2?'\nBase income · 2 gold every 0.4 seconds':'');
    for(const node of [button,site]){hint(node,info);attr(node,info);node.classList.toggle('ready',!!ready);}
    change(site.querySelector('b'),'Gold mines '+mines);
    hide(site.querySelector('.staff'),true);
    change($('homeland').querySelector('span'),atBase?'Gold mines':'My base');
    change($('population'),mines+' mines');
    $('homeland').classList.remove('full');
    hint($('homeland'),atBase?'Build gold mines and upgrade your Keep (K).':'Visit your base (B).');
  }
  const attr=(node,text)=>{if(node.getAttribute('aria-label')!==text)node.setAttribute('aria-label',text);};
  const controls={refresh,refreshKeep,showPage,openHousing,refit:slot=>{showPage('war-room');warRoom.open(slot);}};
  const sites=jobs.map(job=>$('crew').querySelector('[data-resource="'+job+'"]'));
  hint($('refund-worker'),'Refund the last hire before their first delivery or the first wave.');
  const dismissible=s=>dismissLimit(s.muster.leaders[0],opening(s),p=>refund(s,p));
  function confirmDismissal(){
    const s=match(),crew=s.muster.leaders[0].peasants,max=dismissible(s);
    if(!max)return;
    const amount=document.createElement('select');
    amount.id='dismiss-count';
    amount.setAttribute('aria-label','Peasants to dismiss');
    let miners=0;
    for(let i=1;i<=max;i++){
      if(crew.at(-i).job==='gold')miners++;
      const breakdown=[miners,i-miners].map((n,j)=>n&&n+' '+roles[j]+(n===1?'':'s')).filter(Boolean);
      amount.add(new Option(i+' · '+breakdown.join(', '),i));
    }
    const note=document.createElement('span');
    amount.onchange=()=>{
      const count=Number(amount.value);
      change($('accept'),'Dismiss '+count);
      change(note,count===crew.length?'This stops all deliveries.':'');
    };
    confirmAction('Dismiss peasants?','Your newest peasants leave first. No gold is refunded.',
      'Dismiss 1',()=>order('dismissPeasant',amount.value==='1'?{}:{count:Number(amount.value)}));
    $('consequence').append(amount,note);
    amount.onchange();
  }
  $('crew').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const {hire,industry,shift}=b.dataset;
    if(b.id==='build-mine')order('mine');
    else if(b.id==='build-house')order('house');
    else if(b.id==='dismiss-worker')confirmDismissal();
    else if(b.id==='refund-worker')order('refundPeasant');
    else if(hire||industry||shift)order(hire?'hire':industry?'industry':'assign',{job:hire||industry||shift});
  };
  let planKey='',plans;
  function refreshKeep(){
    if(isDirect(match().muster.leaders[0])){refreshDirectKeep(match());return;}
    refreshTraditions();
    warRoom.refresh();
    const s=match(),l=s.muster.leaders[0],size=l.peasants.length;
    const transfers=l.peasants.filter(p=>p.job!==p.site).length;
    const used=population(l),limit=populationLimit(l),full=used>=limit,max=l.houses>=MAX_HOUSES;
    const troops=used-size,build=$('build-house'),budget=spendableGold(l);
    const schedule=[l.keep,l.tradition,loadSize(l,'gold'),loadSize(l,'lumber'),l.industry.gold,l.industry.lumber,full,...l.peasants.map(p=>p.job)].join('/');
    const changed=schedule!==planKey;
    if(changed){
      plans=jobs.map(job=>workPlan(l,job,full));
      planKey=schedule;
    }
    change($('house-count'),l.houses+(l.houses===1?' house':' houses'));
    const occupancy=used+' / '+limit;
    if($('used-places').textContent!==occupancy){
      change($('used-places'),occupancy);
      $('house-places').style.setProperty('--occupied',100*used/limit+'%');
    }
    hint($('residents'),size+(size===1?' peasant':' peasants')+' · '+troops+(troops===1?' troop':' troops')+' · '+(limit-used)+' free. Each house holds '+HOUSE_SIZE+'.');
    $('housing').classList.toggle('full',full);
    const houseNeed=!max&&need(HOUSE_COST,budget,l.lumber);
    disable(build,max||!!houseNeed);
    hide(build.querySelector('.price'),max);
    change(build.firstElementChild.firstChild,max?'All houses built':'Build house ');
    hide(build.querySelector('b'),max);
    const costs=build.querySelectorAll('.price span');
    costs[0].classList.toggle('short',budget<HOUSE_COST.gold);
    costs[1].classList.toggle('short',l.lumber<HOUSE_COST.lumber);
    const title=max?'All houses built':'Build a house for '+HOUSE_COST.gold+' gold and '+HOUSE_COST.lumber+' lumber. '+
      (houseNeed?'Need '+houseNeed+'.':'Raise the population limit from '+limit+' to '+(limit+HOUSE_SIZE)+'.');
    if(build.dataset.hint!==title){hint(build,title);build.setAttribute('aria-label',title);}
    const count=dismissible(s);
    hide($('dismiss-worker'),!count);
    change($('dismiss-worker'),count>1?'Dismiss peasants':'Dismiss peasant');
    hide($('refund-worker'),!opening(s)||!refundableHire(l));
    // Keep the footer for warnings and pending orders. Per-action help belongs on the control.
    const note=full?(max?populationMessage(l):houseNeed?'Build a house. Need '+houseNeed+'.':'Full. Build a house.'):
      budget<l.gold&&$('keep-note').hidden?PEASANT_COST+' gold reserved for your first hire.':
      transfers?transfers+(transfers===1?' worker switching':' workers switching')+' after delivery.':'';
    change($('crew-note'),note);
    hide($('crew-note').parentElement,!note&&$('refund-worker').hidden&&$('dismiss-worker').hidden);
    const ticks=Math.round(timeToTurn(s)*10),income=forecast(l,ticks,s.muster.tick);
    change($('march-eta'),'in '+Math.ceil(ticks/10)+'s');
    for(const [i,job] of jobs.entries()){
      const row=sites[i],level=l.industry[job],amount=loadSize(l,job);
      const plan=plans[i],n=plan.count;
      change($(job+'-total'),Math.min(99999,l[job]+income[job]).toLocaleString('en-US'));
      change($(job+'-gain'),'(+'+Math.min(99999-l[job],income[job])+')');
      change($(job+'-rate'),'+'+plan.rate+'/min');
      change($(job+'-count'),n);
      const role=roles[i]+(n===1?'':'s');
      change(row.querySelector('.role'),' '+role);
      hint($(job+'-count').parentElement,n+' '+role+'. Use − and + to switch jobs after delivery.');
      change(row.querySelector('.load'),amount+' '+job+' per trip');
      const shifts=row.querySelectorAll('[data-shift]');
      disable(shifts[0],!n);
      disable(shifts[1],n===size);
      const hire=row.querySelector('[data-hire]'),up=row.querySelector('[data-industry]');
      disable(hire,full||l.gold<PEASANT_COST);
      if(changed){
        change(hire.querySelector('.income'),full?'Full':'+'+plan.hire+'/min');
        hire.setAttribute('aria-label','Hire '+roles[i]+' for '+PEASANT_COST+' gold. '+
          (full?'Population full.':'Adds '+plan.hire+' '+job+' per minute.'));
      }
      hire.querySelector('.price span').classList.toggle('short',l.gold<PEASANT_COST);
      hint(hire,full?populationMessage(l):hire.disabled?'Need '+(PEASANT_COST-l.gold)+' more gold to hire.':
        'First load in '+Math.ceil(tripTicks(job,size)/10)+'s. Income rises to '+(plan.rate+plan.hire)+' '+job+'/min.');
      const {cost}=plan,locked=level>=l.keep;
      disable(up,!cost||locked||budget<cost.gold||l.lumber<cost.lumber);
      const key=level+'/'+locked+'/'+amount;
      if(up.dataset.state!==key){
        up.dataset.state=key;
        Array.from(row.querySelectorAll('.ranks i')).forEach((pip,k)=>pip.classList.toggle('lit',k<level));
        const ranks=row.querySelector('.ranks'),levelText='Level '+level+' of 3';
        ranks.setAttribute('aria-label',levelText);
        hint(ranks,levelText+'. Each '+roles[i]+' carries '+amount+' '+job+' per trip.');
        up.innerHTML=!cost?'Fully upgraded':(locked?'Need '+keepName(level+1):
          'Upgrade')+terms(cost.gold,cost.lumber);
      }
      if(changed)up.setAttribute('aria-label',names[i]+'. '+(!cost?'Fully upgraded.':
        (locked?'Requires '+keepName(level+1)+'. ':'')+'Upgrade for '+cost.gold+' gold and '+cost.lumber+' lumber. Adds '+
        INDUSTRY_BONUS+' '+job+' per trip, '+plan.upgrade+' more per minute with current staffing.'));
      if(cost){
        if(changed)change(up.querySelector('.income'),n?'+'+plan.upgrade+'/min':'+'+INDUSTRY_BONUS+'/trip');
        const prices=up.querySelectorAll('.price span');
        prices[0].classList.toggle('short',budget<cost.gold);
        prices[1].classList.toggle('short',l.lumber<cost.lumber);
        const missing=need(cost,budget,l.lumber);
        hint(up,(locked?'Requires '+keepName(level+1)+'. ':missing?'Need '+missing+'. ':'')+
          amount+' → '+(amount+INDUSTRY_BONUS)+' '+job+' per trip for each '+roles[i]+'.'+
          (l.tradition==='runeworks'?' Rune Foundry also adds 2 '+jobs[1-i]+' per trip.':''));
      }else hint(up,'Maximum yield of '+amount+' '+job+' per trip.');
    }
  }
  let previous='';
  function refresh(s,atBase){
    const direct=isDirect(s.muster.leaders[0]);
    if($('crew-page').dataset.direct!==String(direct)){
      $('crew-page').dataset.direct=direct;
      $('crew-page').querySelector('span').innerHTML=direct?'Gold mines':'Peasants<span class="house-tab"> &amp; houses</span>';
    }
    if(direct){refreshDirect(s,atBase);return;}
    const l=s.muster.leaders[0],size=l.peasants.length;
    const used=population(l),limit=populationLimit(l);
    // A queued change affects the next job only. Show the ETA and amount
    // from workers on the road, even if all of them have new orders.
    if(atBase){
      let gold=0,lumber=0;
      for(const p of l.peasants)if(loaded(p)){
        if(p.site==='gold')gold+=loadSize(l,p.site);
        else lumber+=loadSize(l,p.site);
      }
      const drop=l.delivery;
      const amounts=(g,w)=>[g&&g+' gold',w&&w+' lumber'].filter(Boolean).join(' · ');
      const caption=drop&&s.muster.tick-drop.tick<12?'Delivered  +'+amounts(drop.gold,drop.lumber):
        gold||lumber?'Returning  ·  '+amounts(gold,lumber):
        !size&&used<limit?'Hire a peasant · '+PEASANT_COST+' gold':'';
      if($('preview-label').textContent!==caption)$('preview-label').textContent=caption;
    }
    for(const [i,job] of jobs.entries()){
      let eta=Infinity,count=0;
      l.peasants.forEach((p,j)=>{
        if(p.site!==job&&p.job!==job)return;
        const ticks=remaining(p,j)+(p.site===job?0:tripTicks(job,j));
        if(ticks<eta){eta=ticks;count=1;}
        else if(ticks===eta)count++;
      });
      const button=rows.children[i],status=button.querySelector('small');
      const amount=count*loadSize(l,job),when=' in '+Math.ceil(eta/10)+'s';
      change(status,count?'+'+amount+when:'');
      if($('keep-panel').open){
        const due=sites[i].querySelector('.due');
        hide(sites[i].querySelector('.load'),!!count);
        hide(due,!count);
        if(count)change(due,'Next +'+amount+' '+job+when);
      }
    }
    if($('keep-panel').open)refreshKeep();
    const key=[l.gold,l.lumber,l.tradition,loadSize(l,'gold'),loadSize(l,'lumber'),workers(l,'gold'),size,atBase,l.industry.gold,l.industry.lumber,used,limit].join('/');
    if(key===previous)return;
    previous=key;
    controls.atBase=atBase;
    const stock=l.lumber.toLocaleString('en-US');
    change($('keep-wood'),stock);
    change($('forge-wood'),stock);
    hint($('homeland'),atBase?'Hire peasants and build houses (K). Peasants and troops share housing.':'Visit your base (B). Peasants and troops share housing.');
    change($('homeland').querySelector('span'),atBase?'Peasants':'My base');
    change($('population'),'Pop. '+used+'/'+limit);
    change($('village-label'),l.houses+(l.houses===1?' House':' Houses'));
    change($('village-count'),'Pop. '+used+'/'+limit);
    $('homeland').classList.toggle('full',used===limit);
    const village=$('village-count').closest('button');
    $('village-count').classList.add('sr-only');
    hint(village,used+' of '+limit+' places occupied. '+(l.houses<MAX_HOUSES?'Build a house for '+HOUSE_SIZE+' more.':'All houses built.'));
    village.dataset.houses=l.houses;
    village.classList.toggle('full',used===limit);
    for(const [i,job] of jobs.entries()){
      const button=rows.children[i],site=$('sites').children[i],n=workers(l,job);
      change($(job),l[job]);
      const label=n+' '+(i?'cutter':'miner')+(n===1?'':'s');
      change(button.querySelector('.production b span'),n);
      button.classList.toggle('unstaffed',n===0);
      const action=!size&&used===limit?populationMessage(l):!size?'Hire a '+roles[i]+' at the keep for '+PEASANT_COST+' gold.':
        n===size?'All peasants assigned here.':'Move one peasant here after their next delivery.';
      const info=label+' · +'+loadSize(l,job)+' '+job+' per trip. '+action;
      hint(site,info);
      hint(button,info);
      button.setAttribute('aria-label',l[job]+' '+job+', '+info);
      site.setAttribute('aria-label',names[i]+', '+info);
      change(site.querySelector('b'),names[i]+['',' I',' II',' III'][l.industry[job]]);
      const staff=site.querySelector('.staff');
      hide(staff,!size);
      change(staff.querySelector('strong'),n);
      disable(site,size>0&&n===size);
      disable(button,size>0&&n===size);
    }
  }
  return controls;
}
