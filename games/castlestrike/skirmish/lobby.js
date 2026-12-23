import { ARMIES, FACTION, TROOPS } from './armies.js';
import { portrait } from './cards.js';
import { request, liveMatch } from './online.js';
import { AI_TIERS } from './ai-tiers.js';
import { opponentText } from './campaign.js';
import { ladderHTML, ladderNote, rivalsHTML, rivalsNote, chosenTier, bindLadder } from './tier-ladder.js';

const $=id=>document.getElementById(id);
const format=n=>n+'v'+n;
const icon=faction=>portrait(TROOPS[faction].find(u=>u.hero).id);
const standing=(stats)=>stats.wins+' W · '+stats.losses+' L';
const onlineKey='frontier-ranked-battle';
function remember(id){
  try{
    if(id)sessionStorage.setItem(onlineKey,id);
    else sessionStorage.removeItem(onlineKey);
  }catch{}
}
// An update replaced the server while this page was open. Both sides must
// simulate with the same code, so load the new page. The tab rejoins its
// battle by itself. Reload once per version, in case a cache serves the old one.
const buildKey='frontier-arena-build';
function outdated({build,phase}){
  const mine=document.documentElement.dataset.build;
  if(!build||!mine||build===mine||!['waiting','playing'].includes(phase))return false;
  try{
    if(sessionStorage.getItem(buildKey)===build)return false;
    sessionStorage.setItem(buildKey,build);
  }catch{return false;}
  location.reload();
  return true;
}
function justUpdated(){
  try{
    const updated=sessionStorage.getItem(buildKey)===document.documentElement.dataset.build;
    sessionStorage.removeItem(buildKey);
    return updated;
  }catch{return false;}
}
// A numeric format reads that ranked ladder. 'ai' reads the vs AI ladder.
export const statsFor=(p,board)=>board==='ai'?p.ai:p.stats[board];
const minutes=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
// The strongest AI tier a commander has beaten, for the vs AI boards.
export const conquest=p=>p.ai.top>=0?'Beat '+AI_TIERS[Math.min(p.ai.top,AI_TIERS.length-1)].name:'No wins yet';
export function record(stats){
  return standing(stats)+(stats.best!=null?' · best '+minutes(stats.best):'');
}
function player(p,board){
  const stats=statsFor(p,board);
  // Commander names are restricted to letters, digits and underscores
  // server-side. Escape in case the storage format changes.
  const name=p.name.replace(/[^a-zA-Z0-9_]/g,'');
  return icon(p.avatar)+'<div class="handle"><b>'+name+'</b><small>'+(board==='ai'?conquest(p)+' · ':'')+record(stats)+'</small></div>'+
    '<strong>'+stats.rating+' <small>Elo</small></strong>';
}
function render(id,html){
  const el=$(id);
  if(el.lastHTML===html)return;
  // Preserve focus and touch targets when nothing has changed between polls.
  el.innerHTML=html;
  el.lastHTML=html;
}
function issue(e){
  return e.status?e.message:'Could not reach the arena. Check your connection.';
}

const armyAt=({faction,opponentFaction,allies=[],rivals=[]},seat)=>
  seat===0?faction:seat===3?opponentFaction:seat<3?allies[seat-1]:rivals[seat-3];

export function initOnline({show,briefing,options,start,fault,rankedResult,found}){
  const lobby=$('lobby'),status=$('lobby-status'),brief=$('briefing');
  let size,board,avatar,panel,data,timer,busy=false,sequence=0,unreachable=false;
  let searchStart=0,searchTimer;
  $('online').hidden=$('ranked-ai').hidden=false;
  $('avatars').innerHTML=FACTION.map(f=>'<button type="button" data-avatar="'+f+'" aria-label="'+
    TROOPS[f].find(u=>u.hero).name+'">'+icon(f)+'</button>').join('');
  function chooseAvatar(f){
    avatar=f;
    for(const b of $('avatars').children)b.setAttribute('aria-pressed',b.dataset.avatar===f);
  }
  for(const b of $('avatars').children)b.onclick=()=>chooseAvatar(b.dataset.avatar);

  function refresh(){
    const {me,boards,challenges,online}=data;
    const signup=!me&&panel!=='ladder';
    if(data.queue)size=data.queue.teamSize;
    $('signup').hidden=!signup;
    $('ranked').hidden=signup;
    for(const id of ['match','ladder','rivals','solo'])$(id).hidden=panel!==id;
    const incoming=challenges.filter(c=>c.to===me?.name).length;
    for(const b of lobby.querySelectorAll('[data-panel]')){
      b.setAttribute('aria-pressed',panel===b.dataset.panel);
      if(b.dataset.panel==='rivals')b.textContent='Challenges'+(incoming?' ('+incoming+')':'');
    }
    showSearch();
    if(signup)return;
    // Challenges pick a battle size. The leaderboard can also show vs AI.
    const shown=panel==='solo'?'ai':panel==='ladder'?board:size;
    $('formats').hidden=panel==='solo';
    for(const b of $('formats').children){
      b.hidden=b.dataset.format==='ai'&&panel!=='ladder';
      b.setAttribute('aria-pressed',b.dataset.format===String(shown));
      // Stop searching before choosing another battle size.
      b.disabled=panel==='match'&&!!data.queue;
    }
    const list=shown==='ai'?data.ai:boards[shown];
    const rank=list.findIndex(p=>p.name===me?.name);
    $('identity').hidden=!me;
    if(me){
      const stats=statsFor(me,shown),played=stats.wins+stats.losses;
      render('identity',player(me,shown)+'<span>'+(rank>=0?'#'+(rank+1):played?'100+':'Unranked')+'</span>');
    }
    render('standings',list.map((p,i)=>'<div class="commander"><span>#'+(i+1)+'</span>'+player(p,shown)+'</div>').join('')||
      '<p>No '+(shown==='ai'?'ranked vs AI':format(shown))+' battles yet.</p>');
    $('ladder-rule').textContent=shown==='ai'?
      'Ranked by the strongest AI beaten, then vs AI rating. Each tier counts as a rival of its own rating.':
      'Each format starts at 1,000 Elo. Finish a ranked battle to join its leaderboard.';
    if(me&&JSON.stringify(me)!==JSON.stringify(commander))showCommander(me);
    if(panel==='solo'&&me)showTiers(me);
    render('invites',(me?challenges:[]).map(c=>{
      const out=c.from===me.name;
      return '<div class="commander invite"><b>'+format(c.teamSize)+' · '+(out?'Waiting for '+c.to:c.from)+'</b>'+
        (out?'':'<button data-accept="'+c.id+'">Accept</button>')+
        '<button data-decline="'+c.id+'">'+(out?'Cancel':'Decline')+'</button></div>';
    }).join(''));
    if(panel!=='rivals')return;
    $('team-rule').textContent=size===1?'Two human captains':'Each captain has '+(size-1)+' AI '+(size===2?'ally':'allies');
    const sent=challenges.some(c=>c.from===me.name);
    $('challenge-form').hidden=sent;
    render('presence',online.map(p=>'<div class="commander">'+player(p,size)+
      (sent?'':'<button data-challenge="'+p.name+'">Challenge</button>')+'</div>').join('')||
      '<p>No other commanders here yet. Have a friend open Online play on the same server.</p>');
  }
  // The clock runs between polls. Each poll corrects it.
  function showSearch(){
    const queue=data?.me&&data.queue;
    clearInterval(searchTimer);
    const others=[1,2,3].filter(n=>data?.searching[n]).map(n=>data.searching[n]+' in '+format(n));
    $('match-rule').textContent=(size===1?'A ranked duel between two captains.':
      'Each captain leads a team with '+(size===2?'one AI ally.':'two AI allies.'))+
      ' Factions are drawn at random.'+(others.length&&!queue?' Searching now: '+others.join(', ')+'.':'');
    $('search').hidden=!queue;
    $('match-start').textContent=queue?'Stop searching':'Find '+format(size)+' match';
    $('match-start').classList.toggle('gold',!queue);
    if(!queue){$('match-ai').hidden=true;return;}
    searchStart=Date.now()-queue.waited*1000;
    $('search-title').textContent='Searching for a '+format(queue.teamSize)+' match';
    const tick=()=>{
      const seconds=Math.max(0,Math.floor((Date.now()-searchStart)/1000)),quiet=seconds>=60;
      $('search-time').textContent=minutes(seconds);
      $('search-note').textContent=quiet?'Nobody is free yet. The search continues.':
        'Looking for someone near '+data.me.stats[queue.teamSize].rating+' Elo. Keep this tab open.';
      $('match-ai').hidden=!quiet;
    };
    tick();
    searchTimer=setInterval(tick,1000);
  }
  $('match-start').onclick=()=>void(data?.queue?update('unqueue'):update('queue',{teamSize:size}));
  $('match-ai').onclick=()=>{panel='solo';refresh();};
  // Leaving the lobby or the page ends the search.
  function leaveQueue(){
    clearInterval(searchTimer);
    if(data?.queue)request('unqueue',{},true).catch(()=>{});
    if(data)data.queue=null;
  }
  window.addEventListener('pagehide',leaveQueue);
  for(const b of $('formats').children)b.onclick=()=>{
    board=b.dataset.format==='ai'?'ai':Number(b.dataset.format);
    if(board!=='ai')size=board;
    refresh();
  };
  for(const b of lobby.querySelectorAll('[data-panel]'))b.onclick=()=>{panel=b.dataset.panel;refresh();};

  async function update(action='lobby',payload={}){
    const poll=action==='lobby';
    if(busy||!lobby.open)return;
    busy=!poll;
    const current=++sequence;
    clearTimeout(timer);
    if(!poll)status.textContent='';
    try{
      const result=await request(action,payload);
      if(current!==sequence||!lobby.open){
        // The lobby closed before the server confirmed the search.
        if(action==='queue'&&!lobby.open)request('unqueue').catch(()=>{});
        return;
      }
      if(result.match){
        if(data?.queue)found();
        data=null;
        clearInterval(searchTimer);
        $('lobby-content').hidden=true;
        status.textContent='Joining battle…';
        negotiate(result.match.id,result.me.name,{
          current:()=>lobby.open&&current===sequence,
          close:()=>lobby.close(),
          fail(message){
            if(!lobby.open)show(lobby);
            status.textContent=message;
            $('retry').hidden=false;
          },
          back:openLobby,
        });
        return;
      }
      if(!poll||unreachable||!data)status.textContent='';
      else if(data.challenges.some(c=>c.from===data.me?.name)&&!result.challenges.some(c=>c.from===result.me?.name)){
        status.textContent='Challenge declined or expired.';
      }else if(poll&&data.queue&&!result.queue)status.textContent='The search stopped. Start it again when you are ready.';
      unreachable=false;
      remember(null);
      data=result;
      $('retry').hidden=true;
      $('lobby-content').hidden=false;
      refresh();
    }catch(e){
      if(current!==sequence||!lobby.open)return;
      unreachable=!e.status||e.status>=500;
      status.textContent=issue(e);
      $('retry').hidden=!!data;
    }finally{
      if(current===sequence){
        busy=false;
        if(lobby.open&&data)timer=setTimeout(()=>update(),2500);
      }
    }
  }

  function showTiers(me){
    const chosen=chosenTier(me.ai.top);
    render('tiers',ladderHTML(me.ai.top,chosen));
    $('tier-note').textContent=ladderNote(me.ai.top,chosen);
    const mask=me.ai.beaten?.[chosen];
    render('tier-rivals',rivalsHTML(chosen,mask));
    $('tier-rivals').setAttribute('aria-label',rivalsNote(chosen,mask));
    $('solo-start').textContent='Battle the '+AI_TIERS[chosen].name+' AI';
  }
  bindLadder($('tiers'),()=>{if(commander)showTiers(commander);});

  function openLobby(message='',start='match'){
    const settings=options();
    size=settings.size;
    board=start==='solo'?'ai':size;
    panel=start;
    chooseAvatar(settings.faction);
    busy=false;
    data=null;
    $('lobby-content').hidden=$('retry').hidden=true;
    status.textContent='Connecting…';
    show(lobby);
    update().then(()=>{if(message&&lobby.open&&data)status.textContent=data.queue?'Your rival was not ready. Searching again.':message;});
  }
  $('solo-start').onclick=()=>void update('solo',{tier:chosenTier(commander?.ai.top??-1)});
  $('retry').onclick=()=>update();
  lobby.querySelector('.close').onclick=()=>lobby.close();
  lobby.onclose=()=>{if(!lobby.open){clearTimeout(timer);sequence++;leaveQueue();}};
  $('signup').onsubmit=e=>{
    e.preventDefault();
    void update('signup',{name:$('username').value,avatar});
  };
  const challenge=name=>update('challenge',{name,teamSize:size});
  $('challenge-form').onsubmit=e=>{e.preventDefault();void challenge($('rival-name').value);};
  $('ranked').onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {accept,decline,challenge:name}=button.dataset;
    if(name)void challenge(name);
    if(accept)void update('accept',{id:accept});
    if(decline)void update('decline',{id:decline});
  };

  function done(result){
    remember(null);
    if(result.phase!=='finished'||result.friendly)return;
    showCommander(result.me);
    rankedResult(result);
  }

  // A battle reserves its seats. The server starts the clock only
  // when every player has finished the briefing, even after a reload.
  // screen is the dialog the battle was made in: the ranked or friend lobby.
  function negotiate(id,username,screen){
    remember(id);
    let waiting=false,action='sync',inFlight=false,poll;
    function choose(next){
      action=next;
      $('begin').disabled=true;
      $('brief-back').disabled=next==='cancel';
      void check();
    }
    async function check(){
      if(inFlight)return;
      clearTimeout(poll);
      inFlight=true;
      const current=action;
      action='sync';
      let reply;
      try{reply=await request(current,{id,fresh:true});}
      catch(e){
        if(!waiting&&!screen.current())return;
        if(waiting)brief.close();
        screen.fail(issue(e));
        return;
      }finally{inFlight=false;}
      if(outdated(reply))return;
      if(!waiting){
        if(!screen.current())return;
        screen.close();
      }
      const {seat,opponent,phase,ready,players}=reply;
      if(phase==='waiting'){
        if(!waiting){
          briefing({format:reply.teamSize,army:armyAt(reply,seat),opponent,solo:reply.solo&&AI_TIERS[reply.tier].name+' AI · '+opponentText(reply.tier,reply.opponentFaction),matched:reply.matched,
            begin:()=>choose('ready'),cancel:()=>choose('cancel')});
          waiting=true;
        }
        if(ready){
          $('begin').disabled=true;
          const slow=players.filter(p=>!p.ready).map(p=>p.name.replace(/[^a-zA-Z0-9_]/g,''));
          $('brief-status').textContent='Waiting for '+(slow.join(' and ')||opponent)+' to get ready…';
        }
        poll=setTimeout(check,action==='sync'?700:0);
        return;
      }
      if(waiting)brief.close();
      if(phase!=='playing'){
        done(reply);
        screen.back(reply.reason);
        return;
      }
      const match=liveMatch(reply,{fault,connection:lost=>{$('connection').hidden=!lost;},done,outdated});
      start(match,username);
      if(justUpdated())fault('The game was updated. Your battle continues.');
    }
    void check();
  }

  // Players create their commander on the Online tab, before the lobby.
  // The avatar is the hero of the faction selected on the menu.
  let commander=null,pending=null;
  function showCommander(me){
    commander=me;
    $('commander').hidden=!!me;
    $('commander-card').hidden=!me;
    $('online').hidden=!me;
    if(!me){
      $('online-note').textContent='Pick a username to play ranked. No password or email needed.';
      return;
    }
    const ratings=[1,2,3,'ai'].map(key=>'<span data-rating="'+key+'"><b>'+statsFor(me,key).rating+
      '</b>'+(key==='ai'?'vs AI':format(key))+'</span>').join('');
    render('commander-card',icon(me.avatar)+'<div class="handle"><small>Your commander</small><b>'+
      me.name.replace(/[^a-zA-Z0-9_]/g,'')+'</b></div>'+
      '<div class="ratings">'+ratings+'</div>');
    $('online-note').textContent='Ranked battles draw a random faction for each side. Climb the ladder in 1v1, 2v2 or 3v3.';
    document.dispatchEvent(new CustomEvent('ai-progress',{detail:{top:me.ai.top??-1,rating:me.ai.rating,beaten:me.ai.beaten}}));
  }
  // pending is a lobby panel, or a function to run once the commander
  // exists (a friend invite, for example).
  function needCommander(panel,message){
    pending=panel;
    $('mode-online').click();
    $('commander-status').textContent=message??(panel==='solo'?'Create your commander first, then battle the AI.':'');
    $('commander-name').focus();
  }
  const enter=panel=>commander?openLobby('',panel):needCommander(panel);
  $('online').onclick=()=>enter('match');
  $('ranked-ai').onclick=()=>enter('solo');
  $('commander').onsubmit=async e=>{
    e.preventDefault();
    const button=$('commander').querySelector('button');
    button.disabled=true;
    $('commander-status').textContent='Creating your commander…';
    try{
      const result=await request('signup',{name:$('commander-name').value,avatar:options().faction});
      $('commander-status').textContent='';
      showCommander(result.me);
      const next=pending;
      pending=null;
      if(typeof next==='function')next();
      else openLobby('Welcome, '+result.me.name+'.',next||'match');
    }catch(error){
      $('commander-status').textContent=issue(error);
    }finally{button.disabled=false;}
  };

  // No presence polling for solo players. Only reconnect automatically
  // when this tab previously joined a battle.
  const asked=location.hash==='#online-ai'?'solo':location.hash==='#online'?'match':null;
  let rejoin=false;
  try{rejoin=!/^#(invite|join|party)/.test(location.hash)&&!!sessionStorage.getItem(onlineKey);}catch{}
  const ready=request('me').then(({me})=>{
    showCommander(me);
    if(!me&&asked)needCommander(asked);
    else if(asked||rejoin)openLobby('',asked||'match');
  },()=>{
    // Keep the lobby button: it reports the connection problem itself.
    if(asked||rejoin)openLobby('',asked||'match');
  });
  // Friend invites reuse the same commander instead of asking for a name.
  const identity={
    ready,
    get commander(){return commander;},
    need(then,message){needCommander(then,message);},
  };
  return {open:openLobby,identity,negotiate};
}
