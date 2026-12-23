import { TROOPS } from './armies.js';
import { portrait } from './cards.js';
import { summary } from './online.js';
import { record, statsFor, conquest } from './lobby.js';
import { AI_TIERS } from './ai-tiers.js';
import { ladderHTML, ladderNote, rivalsHTML, rivalsNote, chosenTier, bindLadder } from './tier-ladder.js';

const $=id=>document.getElementById(id);
const MODE_KEY='frontier-menu-mode';
const REFRESH_MS=30_000;
const icon=faction=>portrait(TROOPS[faction]?.find(u=>u.hero).id||TROOPS.alliance[0].id);

// New players land on the vs AI tab. The menu remembers whichever tab the
// player used last. Battle size belongs to ranked play on the Online tab and
// to the custom battle setup on the vs AI tab, so the row moves between them.
export function initModes(onMode){
  const tabs=[$('mode-online'),$('mode-ai')];
  const custom=$('custom');
  function factionTitle(){
    const ladder=$('menu').dataset.opponents==='ai'&&!custom.open;
    $('faction-title').textContent=ladder?'Explore factions':'Choose your faction';
  }
  custom.addEventListener('toggle',()=>{
    factionTitle();
    if(custom.open&&!$('ranked-ai').hidden&&$('menu').dataset.opponents==='ai'){
      $('new').scrollIntoView({block:'nearest'});
    }
  });
  function choose(mode,focus=false){
    for(const tab of tabs){
      const on=tab.id==='mode-'+mode;
      tab.setAttribute('aria-selected',on);
      tab.tabIndex=on?0:-1;
      $(tab.getAttribute('aria-controls')).hidden=!on;
      if(on&&focus)tab.focus();
    }
    $('menu').dataset.opponents=mode;
    factionTitle();
    if(mode==='ai')$('allies').before($('sizes'));
    else $('online-mode').before($('sizes'));
    onMode(mode);
    try{localStorage.setItem(MODE_KEY,mode);}catch{}
  }
  for(const tab of tabs){
    tab.onclick=()=>choose(tab.id.slice(5));
    tab.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();
      choose(e.key==='Home'?'online':e.key==='End'?'ai':tab.id==='mode-online'?'ai':'online',true);
    };
  }
  let saved;
  try{saved=localStorage.getItem(MODE_KEY);}catch{}
  // An offline copy of the game has nothing to offer online.
  const offline=$('online').hidden&&$('invite').hidden;
  choose(offline||saved!=='online'?'ai':'online');
  return {choose};
}

// The vs AI tab shows the ranked ladder. Everyone starts at the Squire and
// unlocks each tier by beating the one before. The arena reports the
// player's progress when this page can read it; otherwise only the first
// tier shows as open, and the arena checks the choice again.
export function initLadder(){
  // With ranked play on offer, the custom setup starts folded away.
  $('custom').open=$('ranked-ai').hidden;
  let top=-1,beaten=[];
  function show(){
    const chosen=chosenTier(top);
    $('menu-tiers').innerHTML=ladderHTML(top,chosen);
    $('ladder-note').textContent=ladderNote(top,chosen);
    $('menu-rivals').innerHTML=rivalsHTML(chosen,beaten[chosen]);
    $('menu-rivals').setAttribute('aria-label',rivalsNote(chosen,beaten[chosen]));
    $('ranked-ai-label').textContent='Battle the '+AI_TIERS[chosen].name+' AI';
  }
  bindLadder($('menu-tiers'),show);
  document.addEventListener('ai-progress',e=>{({top,beaten=[]}=e.detail);show();});
  show();
}

// What the Online tab says depends on what this copy of the site can reach.
export function describeOnline(){
  const ranked=!$('online').hidden,friends=!$('invite').hidden;
  $('online-note').textContent=ranked?
    'Ranked battles draw a random faction for each side. Climb the ladder in 1v1, 2v2 or 3v3.':
    friends?'Ranked matchmaking opens soon. Send a friend a link and battle them now.':
    'Online play needs a secure connection. Battle the AI instead.';
}

function escapeName(name){return String(name).replace(/[^a-zA-Z0-9_]/g,'');}

// host is the arena origin, or '' when this page is served by the arena.
export function initHall(host,identity){
  const hall=$('hall');
  if(host==null)return;
  let data,board='ranked',size=1,timer,failed=false,sequence=0;
  hall.hidden=false;
  $('menu').classList.add('with-hall');

  function render(){
    for(const b of $('hall-boards').children){
      const on=b.dataset.board===board;
      b.setAttribute('aria-selected',on);
      b.tabIndex=on?0:-1;
    }
    $('hall-formats').hidden=board==='ai';
    for(const b of $('hall-formats').children)b.setAttribute('aria-pressed',Number(b.dataset.boardSize)===size);
    if(!data){
      $('hall-list').innerHTML='';
      $('hall-note').textContent=failed?'Leaderboards are offline right now.':'Loading leaderboards…';
      return;
    }
    const key=board==='ai'?'ai':size;
    const list=board==='ai'?data.ai:data.boards[size];
    const me=identity?.commander;
    $('hall-list').innerHTML=list.map((p,i)=>{
      const stats=statsFor(p,key);
      return '<li'+(p.name===me?.name?' class="you"':'')+'><span class="place">'+(i+1)+'</span>'+icon(p.avatar)+
        '<span class="handle"><b>'+escapeName(p.name)+'</b><small>'+(board==='ai'?conquest(p)+' · ':'')+record(stats)+'</small></span>'+
        '<strong>'+stats.rating+'</strong></li>';
    }).join('');
    if(me&&!list.some(p=>p.name===me.name)){
      const stats=statsFor(me,key);
      $('hall-note').textContent='Your rating '+stats.rating+' · '+record(stats);
      return;
    }
    $('hall-note').textContent=list.length?
      (board==='ai'?'Ranked by the strongest AI beaten, then rating.':'Top '+size+'v'+size+' commanders by Elo.'):
      board==='ai'?'No ranked vs AI battles yet. Be the first on the board.':
      'No '+size+'v'+size+' ranked battles yet. Claim the top spot.';
  }
  function live(){
    const online=data?.online??null,battles=data?data.battles.ranked+data.battles.ai+(data.battles.friends||0):0;
    $('hall-online').textContent=online===null?'–':online.toLocaleString();
    $('hall-battles').textContent=battles.toLocaleString();
    $('hall-live').classList.toggle('quiet',!online);
    const count=$('online-count');
    count.hidden=!online;
    count.textContent=online?online.toLocaleString()+' online':'';
  }
  function publish(next){
    clearTimeout(timer);
    failed=!next;
    if(next)data=next;
    render();live();
    timer=setTimeout(poll,REFRESH_MS);
  }
  async function poll(){
    clearTimeout(timer);
    if(document.hidden)return;
    const pending=++sequence;
    const next=await summary(host).catch(()=>null);
    if(pending===sequence)publish(next);
  }
  for(const b of $('hall-boards').children)b.onclick=()=>{board=b.dataset.board;render();};
  for(const b of $('hall-formats').children)b.onclick=()=>{size=Number(b.dataset.boardSize);render();};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll();});
  void poll();
  return {
    select(mode,format){
      board=mode==='ai'?'ai':'ranked';
      size=format;
      render();
    },
    result(match){
      // Ignore any in-flight summary from before this battle was scored.
      sequence++;
      board=match.solo?'ai':'ranked';
      if(!match.solo)size=match.teamSize;
      publish(match.hall);
    },
  };
}
