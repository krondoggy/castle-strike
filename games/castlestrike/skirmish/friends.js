import { FACTION } from './lineup.js';
import { openChannel, randomId } from './friend-channel.js';
import { PREGAME_MS } from './pregame.js';
import { createReferee } from './friendly-match.js';

export function newInvite(teamSize){
  const url=new URL(location.pathname,location.origin);
  // Use a separate cache key from the solo page. Older cached copies
  // predate the signaling client, and a URL fragment alone won't reload it.
  url.searchParams.set('play','friends-1');
  url.hash='join='+teamSize+'-'+randomId(32);
  return url.href;
}

export function readInvite(url){
  const match=/^#join=([123])-([a-f0-9]{64})$/.exec(new URL(url).hash);
  return match?{teamSize:Number(match[1]),token:match[2]}:null;
}

function validPlayer(p){
  return typeof p?.name==='string'&&/^[A-Za-z0-9_]{2,16}$/.test(p.name)&&
    FACTION.includes(p.faction)&&FACTION.includes(p.avatar);
}
const disconnected=()=>Object.assign(Error('Friend disconnected.'),{status:404});

export function connectFriend({url,host,name,faction,avatar,onStatus,onOpponent,onStart,onError}){
  const {teamSize,token}=readInvite(url),player={name,faction,avatar,fieldV2:true,goldV2:true};
  if(!validPlayer(player))throw Error('Invalid profile.');
  let opponent,referee,heartbeat,started=false,ready=false,otherReady=false,closed=false;
  let serial=0,previous,pending,lastSeen,initial,settled=false,grace;
  const channel=openChannel({host,token,teamSize,onStatus,onData:receive,
    onConnect(){
      lastSeen=Date.now();
      heartbeat=setInterval(pulse,1400);
      pulse();
    },
    onClose:()=>stop(opponent?'Your friend disconnected.':'Could not connect. Check that both tabs are open and try a fresh link.'),
  });
  window.addEventListener('pagehide',close);
  function stop(message){
    if(closed)return;
    closed=true;
    window.removeEventListener('pagehide',close);
    clearInterval(heartbeat);
    clearTimeout(grace);
    channel.close();
    pending?.reject(disconnected());
    if(!started&&message)onError(message);
  }
  function close(){
    if(closed)return;
    // The host can see the final tick before the other player requests it.
    // Keep answering that player's last sync until the result is confirmed.
    if(host&&settled){
      grace=setTimeout(stop,10000);
      return;
    }
    channel.send({type:'leave'});
    stop();
  }
  function pulse(){
    if(closed)return;
    if(Date.now()-lastSeen>45000)return stop('Your friend disconnected.');
    if(!started)channel.send({type:'brief',player,ready});
    else if(host&&initial)channel.send({type:'start',initial});
  }
  function begin(data){
    if(started||closed)return;
    started=true;
    if(channel.relayed&&!host)send.interval=350;
    onStart(data,send);
  }
  function tryStart(){
    if(!host||!ready||!otherReady||started||closed)return;
    // Use only the field and payout rules the guest can simulate.
    referee=createReferee({pregame:PREGAME_MS,teamSize,faction,opponentFaction:opponent.faction,
      fieldV2:opponent.fieldV2===true,goldV2:opponent.goldV2===true,
      hostName:name,guestName:opponent.name,id:randomId(12),
      seed:crypto.getRandomValues(new Uint32Array(1))[0]});
    initial=referee(3,'sync');
    channel.send({type:'start',initial});
    begin(referee(0,'sync'));
  }
  function receive(message){
    if(closed)return;
    lastSeen=Date.now();
    if(message.type==='leave')return stop('Your friend left the challenge.');
    if(!started){
      if(message.type==='brief'&&validPlayer(message.player)){
        if(!opponent){
          opponent=message.player;
          onOpponent(opponent);
          pulse();
        }
        otherReady=message.ready===true;
        tryStart();
      }else if(message.type==='start'&&!host&&opponent&&ready){
        const data=message.initial;
        if(data?.seat!==3||data.teamSize!==teamSize||data.faction!==opponent.faction||
          data.opponentFaction!==faction||data.opponent!==opponent.name||data.tick!==0||
          !data.friendly||!Array.isArray(data.orders)||data.orders.length)return stop('Invalid battle. Try a fresh invite.');
        begin(data);
      }
      return;
    }
    if(host&&message.type==='request'){
      initial=null;
      clearInterval(heartbeat);
      const {seq,action,payload}=message;
      // Retries carry the same number, including a purchase or resignation.
      if(seq===previous?.seq&&previous)return channel.send(previous);
      if(seq!==serial+1)return;
      serial=seq;
      try{
        const data=referee(3,action,payload);
        previous={type:'reply',seq,data};
      }catch(error){
        previous={type:'reply',seq,error:error.message,status:error.status||400};
      }
      channel.send(previous);
    }else if(!host&&message.type==='reply'&&pending&&message.seq===serial){
      if(message.error)pending.reject(Object.assign(Error(message.error),{status:message.status}));
      else if(message.data?.tick>=0&&message.data.tick<=36000&&Array.isArray(message.data.orders))pending.resolve(message.data);
      else stop();
    }
  }
  // liveMatch issues one request at a time. The guest retries lost messages,
  // while the host validates the same commands directly against its referee.
  function send(action,payload){
    // A guest can acknowledge the last result and close before the host's
    // next frame. Deliver that result even after the channel has closed.
    if(closed&&!(host&&previous?.data?.phase==='finished'))throw disconnected();
    if(host){
      const data=referee(0,action,payload);
      if(data.phase!=='playing')settled=true;
      return data;
    }
    const packet={type:'request',seq:++serial,action,payload};
    return new Promise((resolve,reject)=>{
      const timer=setInterval(()=>{
        if(Date.now()-lastSeen>30000)stop();
        else channel.send(packet);
      },1500);
      pending={resolve,reject,timer};
      channel.send(packet);
    }).finally(()=>{
      clearInterval(pending.timer);
      pending=null;
    });
  }
  return {close,ready(){ready=true;pulse();tryStart();}};
}
