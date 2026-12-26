// Two isolated players on the static Pages build. Replace cloud signaling
// with a local SDP exchange, leaving game traffic on Chrome's data channel.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const root=fileURLToPath(new URL('../../../dist/site/',import.meta.url));
const files=new Set((await readdir(root,{recursive:true})).map(f=>f.replaceAll('\\','/')));
const base='https://example.test/Clickstrike/';
const game=base+'games/castlestrike/skirmish/';

// PeerJS still negotiates the connection and serializes the game's traffic.
// Like the PeerJS server, hold messages for a peer that is briefly away and
// answer EXPIRE if it does not come back within five seconds.
function localSignaling(){
  const peers=new Map(),messages=new Set(),queued=new Map(),away=new Map();
  function deliver(message){
    const socket=peers.get(message.dst);
    if(socket)return socket.send(JSON.stringify(message));
    const list=queued.get(message.dst)||[];
    queued.set(message.dst,list);
    list.push(message);
    setTimeout(()=>{
      const index=list.indexOf(message);
      if(index<0)return;
      list.splice(index,1);
      peers.get(message.src)?.send(JSON.stringify({type:'EXPIRE',src:message.dst,dst:message.src}));
    },5000);
  }
  function route(socket){
    const params=new URL(socket.url()).searchParams;
    const id=params.get('id');
    assert.match(id,/^cs-[a-f0-9]+$/);
    assert.equal(params.get('version'),'1.5.5');
    if(Date.now()<(away.get(id)||0))return socket.close();
    assert.ok(!peers.has(id));
    peers.set(id,socket);
    socket.onClose(()=>{if(peers.get(id)===socket)peers.delete(id);});
    socket.onMessage(packet=>{
      const message=JSON.parse(packet);
      if(message.type==='HEARTBEAT')return;
      assert.ok(['OFFER','ANSWER','CANDIDATE'].includes(message.type));
      messages.add(message.type);
      deliver({...message,src:id});
    });
    socket.send(JSON.stringify({type:'OPEN'}));
    for(const message of queued.get(id)?.splice(0)||[])socket.send(JSON.stringify(message));
  }
  // Drop a player's socket and refuse to reconnect them for a while, as when
  // a phone switches apps to share the invite.
  function outage(ms){
    for(const [id,socket] of peers){
      away.set(id,Date.now()+ms);
      peers.delete(id);
      socket.close();
    }
  }
  return {route,messages,outage};
}

// One subscription per player. Route opaque MQTT publishes exactly as sent
// so the browser still has to authenticate and decrypt every incoming move.
function localBroker(){
  const listeners=new Map();
  return socket=>{
    socket.onMessage(packet=>{
      const type=packet[0];
      if(type===0x10)return socket.send(Buffer.from([0x20,2,0,0]));
      if(type===0xc0)return socket.send(Buffer.from([0xd0,0]));
      if(type!==0x30&&type!==0x82)return;
      let pos=1;
      while(packet[pos++]&0x80){}
      if(type===0x82)pos+=2;
      const topic=packet.toString('utf8',pos+2,pos+2+packet.readUInt16BE(pos));
      if(type===0x82){
        listeners.set(topic,socket);
        socket.onClose(()=>listeners.delete(topic));
        socket.send(Buffer.from([0x90,3,packet[pos-2],packet[pos-1],0]));
      }else{
        assert.ok(!packet.includes('Amber')&&!packet.includes('Briar'));
        listeners.get(topic)?.send(packet);
      }
    });
  };
}

const browser=await chromium.launch({
  headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  // These pages are isolated from the public network. Local candidate
  // discovery must also work on CI hosts without multicast DNS.
  args:['--disable-features=WebRtcHideLocalIpsWithMdns',
    '--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
// relay: WebRTC is blocked, so orders must cross the MQTT relay.
// outage: the host loses the signaling server while sharing the invite and
// the relay is down, so the direct route has to recover on its own.
async function challenge({relay=false,outage=false}={}){
  const size=relay?2:1;
  const mode=size+'v'+size;
  const broker=localBroker(),signaling=localSignaling();
  const errors=[];
  const host=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
  const guest=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const players=[host,guest];
  for(const p of players){
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await p.route('**/*',route=>{
      const url=route.request().url();
      const name=decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length));
      const file=name.endsWith('/')?name+'index.html':name;
      if(url.startsWith(base)&&files.has(file))return route.fulfill({path:path.join(root,file)});
      errors.push(url);
      return route.abort();
    });
    await p.routeWebSocket('**/*',socket=>{
      const url=new URL(socket.url());
      if(url.origin==='wss://0.peerjs.com'&&url.pathname==='/peerjs'){
        return relay?socket.close():signaling.route(socket);
      }
      if(relay&&url.pathname==='/mqtt')return broker(socket);
      if(outage&&url.pathname==='/mqtt')return socket.close();
      return socket.close();
    });
    await p.addInitScript(()=>{
      // Only use local ICE candidates. Never contact external STUN/TURN.
      window.RTCPeerConnection=new Proxy(RTCPeerConnection,{
        construct(Target,[config]){return new Target({...config,iceServers:[]});},
      });
    });
  }
  async function signup(p,name,faction){
    await p.waitForSelector('#friendly[open]');
    assert.ok(await p.locator('#friendly').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await p.fill('#friend-name',name);
    await p.click('#friend-avatars [data-avatar="'+faction+'"]');
    await p.selectOption('#friend-faction',faction);
  }
  await host.goto(game+'#invite');
  await signup(host,'Amber','alliance');
  await host.click('#friend-formats [data-format="'+size+'"]');
  await host.click('#friend-submit');
  await host.waitForSelector('#friend-link');
  // Exercise the actual copy action without touching the system clipboard.
  await host.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.copied=text;}}});
  });
  await host.click('#friend-copy');
  const link=await host.evaluate(()=>window.copied);
  assert.equal(link,await host.inputValue('#friend-link'));
  assert.equal(link.split('#')[0],game+'?play=friends-1');
  assert.ok(new URL(link).hash.length>20);
  assert.ok(!link.includes('Amber'));
  if(outage)signaling.outage(8000);
  await guest.goto(link);
  await signup(guest,'Briar','grove');
  assert.ok(await guest.isHidden('#friend-formats'));
  assert.match(await guest.textContent('#friend-mode'),new RegExp(mode));
  await guest.click('#friend-submit');
  for(const [p,rival] of [[host,'Briar'],[guest,'Amber']]){
    await p.waitForSelector('#briefing[open]');
    assert.match(await p.textContent('#brief-format'),new RegExp(mode+'.*'+rival));
  }
  await host.click('#begin');
  await host.waitForFunction(()=>document.querySelector('#brief-status').textContent.includes('Waiting'));
  for(const p of players)assert.equal(await p.evaluate(()=>!!castleStrike.state),false);
  await guest.click('#begin');
  for(const p of players)await p.click('#pregame-start');
  await Promise.all(players.map(p=>p.waitForFunction(()=>castleStrike.game?.online&&castleStrike.state.muster.tick>0)));
  console.log('The invite opened a '+mode+' and waited for both players.');
  for(const [p,army,job] of [[host,'alliance','gold'],[guest,'grove','lumber']]){
    assert.deepEqual(await p.evaluate(()=>[castleStrike.state.faction,castleStrike.state.muster.teamSize]),[army,size]);
    await p.click('#keep');
    await p.click('[data-hire="'+job+'"]');
    await p.click('#keep-panel .close');
  }
  for(const [p,job] of [[host,'lumber'],[guest,'gold']]){
    await p.waitForFunction(expected=>castleStrike.state.muster.leaders[3].peasants[0]?.job===expected,job);
    assert.ok(await p.evaluate(()=>window.Peer===window.peerjs.Peer));
  }
  if(!relay)assert.deepEqual([...signaling.messages].sort(),['ANSWER','CANDIDATE','OFFER']);
  console.log('Both orders crossed the '+(relay?'encrypted relay.':'WebRTC channel'+(outage?' after the host reconnected.':'.')));
  const loser=relay?host:guest;
  await loser.click('#home');
  await loser.click('#accept');
  for(const p of players){
    await p.waitForSelector('#result[open]');
    assert.equal((await p.innerText('#outcome')).toLowerCase(),p===loser?'defeat':'victory');
    assert.match(await p.textContent('#reason'),/Unranked/i);
    assert.doesNotMatch(await p.textContent('#reason'),/Elo/i);
    await p.click('#back');
    // The menu opens on the vs AI tab; invites live on the Online tab.
    await p.click('#mode-online');
    assert.ok(await p.isVisible('#invite'));
  }
  assert.deepEqual(errors,[]);
  await Promise.all(players.map(p=>p.close()));
  console.log('Resignation ended both games without touching ranked play.');
}
try{
  await challenge();
  await challenge({relay:true});
  await challenge({outage:true});
}finally{
  await browser.close();
}
