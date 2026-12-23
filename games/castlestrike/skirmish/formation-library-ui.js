import { ARMIES, CARDS, FACTION } from './armies.js';
import { pointOf, YARD_DEPTH, YARD_WIDTH } from './board.js';
import { portrait } from './cards.js';
import { teams } from './lineup.js';
import { veteran } from './veterans.js';
import {
  captureFormation, savedFormations, storeFormation, deleteFormation, parseFormation, formationCost,
  queueFormation, buildStatus, buildMessage, practiceBattle, MAX_CODE, MAX_PLANS,
} from './formation-library.js';

const $=id=>document.getElementById(id);
const markup=`
  <form method="dialog"><button type="submit" class="icon close" aria-label="Close formations">×</button></form>
  <div class="eyebrow" id="library-heading"></div>
  <h2 id="library-title">Saved formations</h2>
  <form id="library-capture">
    <input id="library-name" aria-label="Formation name" placeholder="Formation name" maxlength="32" autocomplete="off" required>
    <button id="library-save" type="submit">Save army</button>
  </form>
  <div class="library-columns">
    <section class="library-deck">
      <div class="library-key"><span>Rear</span><b id="library-count"></b><span>Front ➜</span></div>
      <div class="march-preview" id="library-map" role="img"></div>
      <div id="library-price"></div>
    </section>
    <section class="library-actions">
      <label for="library-faction" id="library-faction-label">Opponent</label>
      <select aria-label="Formation faction" id="library-faction"></select>
      <label for="library-list" id="library-label">Formation</label>
      <select id="library-list"></select>
      <p id="library-copy"></p>
      <div class="library-pair">
        <button id="library-import">Import</button><button id="library-export">Export</button>
      </div>
      <button id="library-delete">Delete formation</button>
    </section>
  </div>
  <section id="library-transfer" hidden>
    <textarea id="library-code" rows="2" spellcheck="false" aria-label="Formation code" placeholder="Paste a Castle Strike formation code"></textarea>
    <input type="file" id="library-file" accept=".json,application/json" hidden>
    <div class="library-pair">
      <button id="library-accept">Import code</button><button id="library-browse">Open file</button>
      <button id="library-clipboard">Copy code</button><button id="library-download">Save file</button>
    </div>
  </section>
  <section id="library-running" hidden>
    <div><strong id="library-running-name"></strong><p id="library-wait"></p></div>
    <button id="library-pause">Pause</button><button id="library-cancel">Cancel</button>
  </section>
  <p id="library-message" role="status"></p>
  <div id="library-confirm" class="library-pair" hidden>
    <button id="library-yes">Confirm</button><button id="library-no">Go back</button>
  </div>
  <button id="library-build" class="gold">Auto-build formation</button>
  <button id="library-practice" class="gold">Practice against this army</button>
`;

function preview(plan,house,muster){
  const board=$('library-map');
  board.dataset.house=house;
  board.replaceChildren();
  $('library-price').textContent='';
  $('library-count').textContent='';
  if(!plan){
    board.textContent='No formations yet';
    board.setAttribute('aria-label','No saved formation');
    return;
  }
  const cost=formationCost(plan,muster);
  $('library-count').textContent=plan.troops.length+(plan.troops.length===1?' troop':' troops');
  $('library-price').textContent=cost.gold+' gold'+(cost.lumber?' · '+cost.lumber+' lumber':'')+' · Keep '+['','I','II','III'][cost.keep];
  const counts=new Map();
  for(const troop of plan.troops){
    const pos=pointOf(troop.slot,troop),node=document.createElement('span');
    const name=CARDS[troop.id].name,path=veteran(troop.id,troop.branch);
    counts.set(name,(counts.get(name)||0)+1);
    node.style.left=(50+100*pos.x/YARD_WIDTH)+'%';node.style.top=(50+100*pos.z/YARD_DEPTH)+'%';
    node.title=name+' · Rank '+troop.rank+(path?' · '+path.name:'');
    node.dataset.rank=troop.rank;
    node.innerHTML=portrait(troop.id);
    board.append(node);
  }
  board.setAttribute('aria-label',[...counts].map(([name,n])=>n+' '+name).join(', '));
}

export function initFormationLibrary({show,match,faction,save,notify,practice,resetEdits}){
  const panel=$('formation-library'),open=$('library-open'),menu=$('library-menu');
  panel.innerHTML=markup;
  const select=$('library-list'),kingdom=$('library-faction'),input=$('library-name'),code=$('library-code');
  const msg=$('library-message'),transfer=$('library-transfer'),confirm=$('library-confirm');
  const build=$('library-build'),drill=$('library-practice');
  let active=false,list=[],house,callback,lastQueue,paused,seen=new WeakSet();
  for(const f of FACTION)kingdom.add(new Option(ARMIES[f].name,f));
  const chosen=()=>list[select.selectedIndex];
  function stateMessage(text='',error=false){
    msg.classList.toggle('error',error);
    msg.textContent=text;
    confirm.hidden=true;callback=null;
  }
  function attempt(fn){
    try{fn();}
    catch(err){
      const storage=err.name==='SecurityError'||err.name==='QuotaExceededError';
      stateMessage(storage?'This browser cannot save formations. Check storage access or free up space.':err.message,true);
    }
  }
  function ask(question,label,action){
    stateMessage(question);
    $('library-yes').textContent=label;
    callback=action;confirm.hidden=false;
    $('library-yes').focus();
  }
  function renderChoice(){
    stateMessage();transfer.hidden=true;
    const plan=chosen();
    preview(plan,house,active?match().state.muster:null);
    for(const id of ['library-delete','library-export'])$(id).disabled=!plan;
    drill.hidden=!!active||!plan;
    build.hidden=!active||!plan;
    build.textContent=active&&match().state.muster.blueprint?'Replace build queue':'Auto-build formation';
    $('library-copy').textContent=!plan?
      (active?'Save your deployed layout, ranks and veteran paths.':'Save an army from the bookmark in a battle, or import one here.'):
      active?'Reuses your troops and buys missing recruits, ranks, houses and Keep upgrades as funds arrive. You manage workers. Manual edits pause the queue.':
      'Lead '+ARMIES[faction()].name+' against this fixed army with Keep III and a matching budget. Practice grants no rewards.';
  }
  function load(pick){
    house=kingdom.value;
    list=[];select.replaceChildren();
    try{list=savedFormations(house);}
    finally{
      if(list.length)for(const p of list)select.add(new Option(p.name,p.name));
      else select.add(new Option('No saved armies',''));
      select.disabled=!list.length;
      if(list.some(p=>p.name===pick))select.value=pick;
      $('library-label').textContent='Formation · '+list.length+' / '+MAX_PLANS;
      renderChoice();
    }
  }
  function openPanel(s){
    active=!!s;
    kingdom.value=s?.faction||faction();
    $('library-heading').textContent=s?ARMIES[s.faction].name+' · Battle orders':'Practice · '+ARMIES[faction()].name;
    kingdom.hidden=$('library-faction-label').hidden=!!s;
    $('library-capture').hidden=!s;
    input.value='';code.value='';
    attempt(()=>load(s?.muster.blueprint?.plan.name));
    show(panel);panel.scrollTop=0;refresh();
  }
  function store(plan){
    if(active&&plan.faction!==house)throw Error('Import a '+ARMIES[house].name+' formation in this battle.');
    const done=()=>{
      kingdom.value=plan.faction;load(plan.name);input.value='';
      stateMessage('Saved “'+plan.name+'” on this browser.');
    };
    if(storeFormation(plan))done();
    else ask('Replace the saved formation “'+plan.name+'”?','Replace',()=>{storeFormation(plan,true);done();});
  }
  menu.onclick=()=>openPanel(null);
  open.onclick=()=>{const g=match();if(g&&!g.online&&g.state.status==='playing')openPanel(g.state);};
  panel.addEventListener('close',()=>{active=false;callback=null;});
  select.onchange=renderChoice;
  kingdom.onchange=()=>attempt(()=>load());
  $('library-yes').onclick=()=>{if(callback)attempt(callback);};
  $('library-no').onclick=()=>stateMessage();
  $('library-capture').onsubmit=e=>{
    e.preventDefault();
    attempt(()=>store(captureFormation(match().state.muster.leaders[0],input.value)));
  };
  $('library-delete').onclick=()=>{
    const plan=chosen();
    ask('Delete “'+plan.name+'” from this browser?','Delete',()=>{
      deleteFormation(plan);load();stateMessage('Formation deleted.');
    });
  };
  function share(exporting){
    stateMessage();
    transfer.hidden=false;
    $('library-accept').hidden=$('library-browse').hidden=exporting;
    $('library-clipboard').hidden=$('library-download').hidden=!exporting;
    code.readOnly=exporting;
    code.value=exporting?JSON.stringify(chosen()):'';
    code.focus();if(exporting)code.select();
  }
  $('library-import').onclick=()=>share(false);
  $('library-export').onclick=()=>share(true);
  $('library-accept').onclick=()=>attempt(()=>store(parseFormation(code.value)));
  $('library-clipboard').onclick=async()=>{
    try{await navigator.clipboard.writeText(code.value);stateMessage('Formation copied.');}
    catch{code.focus();code.select();stateMessage('Copy the selected code to share this formation.');}
  };
  $('library-download').onclick=()=>{
    const link=document.createElement('a');
    link.download='Castle-Strike-'+house+'-formation.json';
    const url=URL.createObjectURL(new Blob([code.value],{type:'application/json'}));
    link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
  const file=$('library-file');
  $('library-browse').onclick=()=>{file.value='';file.click();};
  file.onchange=async()=>{
    const entry=file.files[0];
    if(!entry)return;
    if(entry.size>MAX_CODE)return stateMessage('Formation file is too large.',true);
    try{
      const text=await entry.text();
      if(!panel.open||transfer.hidden||code.readOnly)return;
      const plan=parseFormation(text);
      code.value=JSON.stringify(plan);
      stateMessage(ARMIES[plan.faction].name+' · '+plan.name+' · '+plan.troops.length+' troops. Select Import code to save.');
    }catch(err){stateMessage(err.message,true);}
  };
  drill.onclick=()=>attempt(()=>{
    const game=practiceBattle(teams,faction(),chosen());
    panel.close();practice(game);
  });
  build.onclick=()=>attempt(()=>{
    queueFormation(match().state,chosen());
    resetEdits?.();save();refresh();
    panel.close();notify('Auto-build started · Bookmark to pause');
  });
  $('library-pause').onclick=()=>{
    const q=match().state.muster.blueprint;
    if(!q)return;
    q.paused=!q.paused;
    if(!q.paused)resetEdits?.();
    save();refresh(true);
  };
  $('library-cancel').onclick=()=>{
    delete match().state.muster.blueprint;
    lastQueue=null;save();refresh();
    stateMessage('Build cancelled. Recruits already purchased stay in your army.');
  };
  function refresh(silent=false){
    const g=match(),s=g?.state;
    const usable=s&&s.status==='playing'&&!g.online;
    if(open.hidden!==!usable)open.hidden=!usable;
    const m=s?.muster,q=usable?m.blueprint:null;
    const same=seen.has(s);
    if(!same||q!==lastQueue||paused!==q?.paused){
      if(same&&lastQueue&&usable&&!silent){
        if(!q){notify('Formation complete');save();}
        else if(!paused&&q.paused)notify(buildMessage(m)||'Auto-build paused after manual edits.');
      }
      if(!same)seen=new WeakSet(s?[s]:[]);
      lastQueue=q;paused=q?.paused;
      open.dataset.build=q?(paused?'paused':'active'):'';
      open.dataset.hint=q?q.plan.name+' · '+(paused?'Paused':'Auto-building'):'Save or rebuild a formation.';
    }
    if(!panel.open)return;
    if(active&&(!usable||!same)){panel.close();return;}
    const running=$('library-running');
    if(running.hidden!==(!active||!q))running.hidden=!active||!q;
    if(active&&q){
      const text=q.plan.name+' · '+buildStatus(m);
      if($('library-running-name').textContent!==text)$('library-running-name').textContent=text;
      const need=buildMessage(m);
      if($('library-wait').textContent!==need)$('library-wait').textContent=need;
      const pause=q.paused?'Resume':'Pause';
      if($('library-pause').textContent!==pause)$('library-pause').textContent=pause;
    }
    const verb=q?'Replace build queue':'Auto-build formation';
    if(active&&build.textContent!==verb)build.textContent=verb;
  }
  return {refresh};
}
