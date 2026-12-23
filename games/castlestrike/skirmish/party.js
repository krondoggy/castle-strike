import { ARMIES, FACTION, TROOPS } from './armies.js';
import { portrait } from './cards.js';
import { request } from './online.js';

const $=id=>document.getElementById(id);
const PARTY_KEY='frontier-party';
const MOST=6;
const hero=f=>TROOPS[f].find(unit=>unit.hero).id;
const clean=name=>name.replace(/[^a-zA-Z0-9_]/g,'');
export const readParty=hash=>/^#party=([a-f0-9]{16})$/.exec(hash)?.[1]??null;

// Friend lobbies run on the arena, which owns the seats and the battle. The
// lobby outlives each battle, so friends can play again without a new link.
export function initParty({show,options,identity,negotiate,found}){
  const dialog=$('party'),status=$('party-status'),link=$('party-link'),army=$('party-faction');
  let party=null,timer,sequence=0,stale=true;
  army.innerHTML=FACTION.map(f=>'<option value="'+f+'">'+ARMIES[f].name+'</option>').join('');
  const remembered=()=>{try{return sessionStorage.getItem(PARTY_KEY);}catch{return null;}};
  function remember(id){
    try{
      if(id)sessionStorage.setItem(PARTY_KEY,id);
      else sessionStorage.removeItem(PARTY_KEY);
    }catch{}
  }
  function clearHash(){
    if(/^#(invite$|join=|party=)/.test(location.hash))history.replaceState(history.state,'',location.pathname+location.search);
  }
  function seat(m,me,host){
    const note=m.busy?'In battle':m.away?'Away':'';
    return '<li>'+portrait(hero(m.faction))+'<div><b>'+clean(m.name)+(m.name===me?' (you)':'')+'</b><small>'+
      ARMIES[m.faction].name+(m.name===host?' · Host':'')+'</small></div>'+(note?'<span>'+note+'</span>':'')+'</li>';
  }
  function render(){
    const {members,teamSize,host}=party,me=identity.commander.name;
    const leading=host===me,others=members.filter(m=>m.name!==me),mine=members.find(m=>m.name===me);
    $('party-mode').textContent='Unranked · '+teamSize+'v'+teamSize;
    for(const b of $('party-formats').children){
      b.setAttribute('aria-pressed',Number(b.dataset.format)===teamSize);
      b.disabled=!leading||members.length>2*Number(b.dataset.format);
    }
    const teams=[0,1].map(side=>members.filter(m=>m.side===side));
    const spare=2*teamSize-members.length;
    $('party-rule').textContent=!others.length?'':teams.some(t=>!t.length)?'You are all on one team, against the AI.':
      spare?'The AI plays the open '+(spare===1?'seat.':'seats.'):'';
    const vacant='<li class="empty"><i aria-hidden="true">?</i><div><b>Open seat</b><small>'+
      (others.length?'AI plays if empty':'Waiting for your friend')+'</small></div></li>';
    const seats=teams.map((team,side)=>{
      const open=teamSize-team.length;
      return '<section><h3>Team '+(side+1)+(side!==mine.side&&open?'<button data-side="'+side+'">Join</button>':'')+'</h3><ul>'+
        team.map(m=>seat(m,me,host)).join('')+
        vacant.repeat(open)+
        '</ul></section>';
    }).join('');
    if($('party-seats').lastHTML!==seats)$('party-seats').innerHTML=$('party-seats').lastHTML=seats;
    if(document.activeElement!==army)army.value=mine.faction;
    $('party-share').hidden=members.length>=MOST;
    $('party-start').hidden=!leading;
    const away=others.find(m=>m.away),busy=others.find(m=>m.busy);
    $('party-start').disabled=!others.length||!!away||!!busy;
    $('party-wait').textContent=!others.length?'You can switch apps to send the link. This lobby stays open.':
      away?clean(away.name)+' is away. They need to come back to this page.':
      busy?clean(busy.name)+' is still in a battle.':
      leading?'Everyone is here. Start when your teams are set.':'Waiting for '+clean(host)+' to start the battle.';
  }
  function closed(message){
    party=null;
    remember(null);
    $('party-content').hidden=true;
    $('party-new').hidden=false;
    status.textContent=message;
  }
  async function update(action='party',payload={}){
    if(!dialog.open)return;
    clearTimeout(timer);
    const current=++sequence;
    let retry=true;
    try{
      const result=await request(action,{id:party?.id,...payload});
      if(current!==sequence||!dialog.open)return;
      const joined=party?.id===result.party.id&&result.party.members.find(m=>!party.members.some(v=>v.name===m.name));
      party=result.party;
      remember(party.id);
      $('party-content').hidden=false;
      $('party-new').hidden=true;
      // A poll keeps the last notice, unless it said we were connecting.
      if(stale||action!=='party')status.textContent='';
      stale=false;
      link.value=location.origin+location.pathname+'#party='+party.id;
      render();
      if(result.match){
        retry=false;
        status.textContent='Joining battle…';
        negotiate(result.match.id,identity.commander.name,{
          current:()=>dialog.open&&current===sequence,
          close:()=>dialog.close(),
          fail:open,
          back:open,
        });
      }else if(joined)found(clean(joined.name)+' joined!');
    }catch(error){
      if(current!==sequence||!dialog.open)return;
      const known=error.status&&error.status<500;
      if(known&&(!party||error.status===404)){
        retry=false;
        closed(error.message);
      }else{
        stale=!known;
        status.textContent=known?error.message:'Could not reach the arena. Trying again…';
        // Without a lobby yet, repeat the request that failed.
        if(!party){retry=false;timer=setTimeout(()=>update(action,payload),2500);}
      }
    }finally{
      if(retry&&current===sequence&&dialog.open)timer=setTimeout(()=>update(),1500);
    }
  }
  const create=()=>{
    party=null;
    // A lobby starts small and grows as friends join.
    void update('host',{teamSize:1,faction:options().faction});
  };
  // Reopen this tab's lobby, or join the one in an invite link.
  async function open(message='',invite=null){
    await identity.ready;
    if(!identity.commander){
      identity.need(()=>open(message,invite),invite?'Create your commander first, then join your friend.':'Create your commander first, then invite a friend.');
      return;
    }
    clearHash();
    const {faction}=options(),id=invite||remembered();
    party=null;
    $('party-content').hidden=$('party-new').hidden=true;
    $('party-copy').textContent='Copy link';
    if(!dialog.open)show(dialog);
    status.textContent='Connecting…';
    stale=true;
    if(!id){create();return;}
    await update(invite?'join':'party',{id,faction});
    if(message&&party&&dialog.open)status.textContent=message;
  }
  function leave(){
    clearTimeout(timer);
    sequence++;
    if(party)request('leave',{id:party.id}).catch(()=>{});
    party=null;
    remember(null);
    dialog.close();
  }
  dialog.querySelector('.close').onclick=leave;
  dialog.oncancel=e=>{e.preventDefault();leave();};
  $('party-new').onclick=()=>{$('party-new').hidden=true;status.textContent='Connecting…';create();};
  $('party-start').onclick=()=>void update('launch');
  $('party-seats').onclick=e=>{
    const side=e.target.closest('[data-side]')?.dataset.side;
    if(side)void update('arrange',{side:Number(side)});
  };
  army.onchange=()=>void update('arrange',{faction:army.value});
  for(const b of $('party-formats').children)b.onclick=()=>void update('arrange',{teamSize:Number(b.dataset.format)});
  link.onclick=()=>link.select();
  $('party-copy').onclick=async()=>{
    // Phones open their own share sheet. Elsewhere, copy the link.
    if(navigator.share&&matchMedia('(pointer: coarse)').matches){
      try{await navigator.share({title:'Castle Strike',text:'Battle me in Castle Strike',url:link.value});return;}
      catch(error){if(error.name==='AbortError')return;}
    }
    try{
      await navigator.clipboard.writeText(link.value);
      $('party-copy').textContent='Link copied';
    }catch{
      link.focus();
      link.select();
      $('party-copy').textContent='Copy the selected link';
    }
  };
  $('invite').hidden=false;
  $('invite').onclick=()=>open();
  function follow(){
    if($('menu').hidden||document.querySelector('dialog[open]'))return;
    const invite=readParty(location.hash);
    if(invite||location.hash==='#invite')void open('',invite);
    else if(location.hash.startsWith('#join=')){
      clearHash();
      show(dialog);
      closed('That invite link no longer works. Ask your friend for a new one, or start a lobby yourself.');
      $('party-mode').textContent='Unranked';
    }
  }
  window.addEventListener('hashchange',follow);
  queueMicrotask(follow);
  return {open};
}
