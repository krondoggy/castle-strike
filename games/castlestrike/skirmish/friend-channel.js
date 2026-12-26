import { openRelay } from './friend-relay.js';

const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
export const randomId=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash=async text=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));

let loading;
function peerClient(){
  if(window.Peer)return Promise.resolve(window.Peer);
  const src=document.documentElement.dataset.peer;
  if(!src)return Promise.reject(Error('No signaling client.'));
  if(!loading)loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;
    script.onload=()=>resolve(window.Peer);
    script.onerror=()=>{loading=null;reject(Error('Signaling unavailable.'));};
    document.head.append(script);
  });
  return loading;
}

// Only an opaque room ID goes to the signaling service. Authenticate the
// two ends inside the data channel before revealing either player profile.
export function openChannel({token,teamSize,host,onStatus,onConnect,onData,onClose}){
  const local=randomId(12);
  let peer,direct,relay,selected,remote,closed=false,relayOpen=false;
  let proof,expected,guestHello,timeout,fallback,redial,resignal,relayRetry;
  let signalDelay=1000,relayDelay=5000;
  const channel={send,close,relayed:false};
  const waiting='Waiting for your friend. Keep this tab open.';
  function close(){
    if(closed)return;
    closed=true;
    clearInterval(guestHello);
    for(const timer of [timeout,fallback,redial,resignal,relayRetry])clearTimeout(timer);
    peer?.destroy();
    relay?.close();
  }
  function fail(){
    if(closed)return;
    close();
    onClose();
  }
  function write(link,data){
    if(closed||!link)return;
    try{link.send({from:local,to:remote,...data});}
    catch{fail();}
  }
  function send(body){write(selected,{body});}
  function knock(){
    if(host||selected||closed)return;
    if(direct?.open)write(direct,{proof});
    if(relayOpen)write(relay,{proof});
  }
  function receive(link,message){
    if(closed||!message||typeof message.from!=='string'||message.from.length!==24)return;
    if(message.to&&message.to!==local)return;
    if(selected&&(selected!==link||remote!==message.from))return;
    if(message.proof===expected){
      const first=!selected;
      if(first){
        remote=message.from;
        selected=link;
        channel.relayed=link===relay;
        clearInterval(guestHello);
        for(const timer of [timeout,fallback,redial,resignal,relayRetry])clearTimeout(timer);
        if(channel.relayed)peer?.destroy();
        else relay?.close();
      }
      if(host)write(link,{proof});
      if(first)onConnect();
    }else if(selected&&message.to===local&&message.body)onData(message.body);
  }
  function startRelay(){
    if(closed||selected||relay)return;
    if(!host)onStatus('Trying an encrypted relay…');
    const link=relay=openRelay({token,host,
      onOpen(){
        if(link!==relay)return;
        relayOpen=true;
        relayDelay=5000;
        if(host)onStatus(waiting);
        else knock();
      },
      onData:message=>receive(link,message),
      onClose(){
        if(link!==relay||closed)return;
        relayOpen=false;
        relay=null;
        if(selected===link||(!selected&&!peer))return fail();
        // The public broker drops idle or flaky sockets. While the direct
        // route is still listening, try the relay again with backoff.
        if(!selected){
          clearTimeout(relayRetry);
          relayRetry=setTimeout(startRelay,relayDelay);
          relayDelay=Math.min(relayDelay*2,60000);
        }
      },
    });
  }
  // The direct route is gone for good: rely on the relay alone.
  function dropPeer(){
    if(closed||(relay&&selected===relay))return;
    if(selected)return fail();
    clearTimeout(redial);
    clearTimeout(resignal);
    resignal=null;
    const old=peer;
    peer=direct=null;
    old?.destroy();
    clearTimeout(relayRetry);
    startRelay();
  }
  // Losing the signaling server does not affect an open data channel. Before
  // that, a phone switching apps to share the link often drops the socket,
  // so reconnect with the same ID instead of giving up on WebRTC.
  function signalingLost(){
    if(closed||selected||!peer)return;
    if(peer.destroyed)return dropPeer();
    if(!peer.disconnected||resignal)return;
    if(!host)onStatus('Reconnecting…');
    resignal=setTimeout(()=>{
      resignal=null;
      if(closed||selected||!peer||peer.destroyed||!peer.disconnected)return;
      try{peer.reconnect();}catch{dropPeer();}
    },signalDelay);
    signalDelay=Math.min(signalDelay*2,5000);
  }
  // A link that never opened, or failed before the players were matched,
  // should not block a fresh attempt from either side.
  function release(link){
    if(link!==direct||closed)return;
    if(selected)return selected===link?fail():undefined;
    direct=null;
    link.close();
    if(!host)dial(2000);
  }
  function attach(link){
    if(selected||closed||!peer||direct?.open){link.close();return;}
    if(direct){
      const old=direct;
      direct=null;
      old.close();
    }
    direct=link;
    link.on('data',data=>receive(link,data));
    link.on('open',knock);
    link.on('error',()=>release(link));
    link.on('close',()=>release(link));
    if(link.open)knock();
  }
  // The guest calls the host's room. Call again if the host was briefly
  // away from the signaling server or the first negotiation failed.
  function dial(delay){
    clearTimeout(redial);
    redial=setTimeout(()=>{
      if(closed||selected||!peer||peer.destroyed||peer.disconnected||direct?.open)return;
      attach(peer.connect('cs-'+room,{reliable:true,serialization:'json'}));
    },delay);
  }
  let room;
  async function start(){
    const id='frontier-1-'+teamSize+'-'+token;
    let west,east;
    [room,west,east]=await Promise.all([hash(id),hash('west-'+id),hash('east-'+id)]);
    if(closed)return;
    proof=host?west:east;
    expected=host?east:west;
    // The host listens on both routes while waiting. Guests prefer a
    // direct connection and fall back if their network blocks WebRTC.
    fallback=setTimeout(startRelay,host?3000:6500);
    if(!host){
      timeout=setTimeout(fail,26000);
      guestHello=setInterval(knock,1100);
    }
    try{
      const Peer=await peerClient();
      if(closed||selected)return;
      peer=new Peer('cs-'+(host?room:local),{secure:true});
      peer.on('open',()=>{
        if(closed||selected)return;
        signalDelay=1000;
        if(host)onStatus(waiting);
        else if(!direct?.open)dial(0);
      });
      peer.on('connection',link=>host?attach(link):link.close());
      peer.on('error',error=>{
        if(closed||selected)return;
        if(error?.type==='peer-unavailable'){
          // The host's room is not registered right now. Try again.
          if(!host&&direct&&!direct.open)release(direct);
          return;
        }
        if(peer?.destroyed)dropPeer();
        else signalingLost();
      });
      peer.on('disconnected',signalingLost);
    }catch{dropPeer();}
  }
  start().catch(fail);
  return channel;
}
