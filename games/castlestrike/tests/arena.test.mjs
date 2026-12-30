import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createArena } from '../../../scripts/arena.mjs';
import { FACTION, teams, matchTick } from '../skirmish/lineup.js';
import { replica } from '../skirmish/online.js';
import { writeFileSync } from 'node:fs';
import { waveAt } from '../skirmish/campaign.js';
import { AI_TIERS, unlockedTier } from '../skirmish/ai-tiers.js';
import { encounter, rivalBeaten, rivalCount, sameDoctrine } from '../skirmish/campaign.js';

// Exercise the actual HTTP and cookie boundary with independent clients and a
// controllable wall clock. No polling delays or privileged game-state edits.
async function setup(t, options = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'frontier-test-'));
  const file = path.join(dir, 'arena.json');
  let time = 0;
  // Draw alliance, then the first other faction (horde), unless a test overrides it.
  const start = () => createArena({direct:false, file, now:() => time, pick:list => list[0], ...options});
  let arena = start();
  const server = createServer((req,res) => arena(req,res));
  // A long replay blocks this process. Don't drop the idle connection meanwhile.
  server.keepAliveTimeout = 0;
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    arena.close();
    server.close();
    rmSync(dir,{recursive:true,force:true});
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/arena';
  function client() {
    let cookie = '';
    return async (action, data = {}, code = 200, headers = {}) => {
      const response = await fetch(url, {
        method:'POST', headers:{'Content-Type':'application/json', cookie, ...headers},
        body:JSON.stringify({action,...data}),
      });
      const result = await response.json();
      assert.equal(response.status, code, action + ' ' + (result.error || ''));
      if (code !== 200) assert.ok(result.error);
      if (response.headers.has('set-cookie')) {
        const header = response.headers.get('set-cookie');
        assert.match(header, /HttpOnly/);
        assert.match(header, /SameSite=Strict/);
        cookie = header.split(';')[0];
        assert.ok(!readFileSync(file,'utf8').includes(cookie.split('=')[1]));
      }
      assert.ok(!JSON.stringify(result).includes('"hash"'));
      return result;
    };
  }
  const a = client(), b = client(), other = client();
  await a('signup',{name:'Atlas',avatar:'storm'});
  await b('signup',{name:'Bea',avatar:'undead'});
  async function invite(teamSize = 1) {
    await b('lobby');
    const lobby = await a('challenge',{name:'Bea',teamSize,faction:'alliance'});
    return lobby.challenges[0].id;
  }
  async function match(size = 1) {
    const id = await invite(size);
    const accepted = await b('accept',{id,faction:'horde'});
    const {match} = await a('lobby');
    assert.equal(match.id,accepted.match.id);
    return match.id;
  }
  async function fight(size) {
    const id = await match(size);
    await a('ready',{id});
    await b('ready',{id});
    return id;
  }
  return {a,b,other,client,invite,match,fight,url,file, wait:ms => {time += ms;}, restart() { arena.close(); arena = start(); },
    // A deploy stops the old server, which saves its battles, and starts a new one.
    deploy(away = 0, meanwhile) { arena.suspend(); time += away; meanwhile?.(); arena = start(); }};
}

test('profiles bind to a browser and usernames are unique, even across restarts', async t => {
  const {a,b,other,restart} = await setup(t);
  assert.equal((await other('lobby')).me,null);
  await other('signup',{name:'atlas',avatar:'alliance'},409);
  await other('signup',{name:'<img>',avatar:'alliance'},400);
  await other('signup',{name:'Cee',avatar:'fake'},400);
  await other('challenge',{name:'Atlas',teamSize:1,faction:'alliance'},401);
  await a('lobby',{},403,{origin:'https://example.org'});
  await a('lobby',{},415,{'Content-Type':'text/plain'});
  await a('lobby',{large:'a'.repeat(4096)},413);
  restart();
  assert.equal((await b('lobby')).me.avatar,'undead');
  const lobby = await a('lobby');
  assert.equal(lobby.me.name,'Atlas');
  assert.deepEqual(lobby.online.map(p => p.name),['Bea']);
  // New commanders join every board at once, at the starting rating.
  for (const n of [1,2,3]) assert.deepEqual(lobby.boards[n].map(p => [p.name,p.stats[n].rating]),[['Atlas',1000],['Bea',1000]]);
  assert.deepEqual(lobby.ai.map(p => [p.name,p.ai.rating]),[['Atlas',1000],['Bea',1000]]);
});

test('only the challenged opponent can accept, invitations and lobby presence expire', async t => {
  const {a,b,other,wait,invite} = await setup(t);
  await other('signup',{name:'Cee',avatar:'oath'});
  await a('challenge',{name:'Atlas',teamSize:1},400);
  await a('challenge',{name:'Bea',teamSize:4,faction:'horde'},400);
  const id = await invite(2);
  await a('accept',{id,faction:'horde'},404);
  await other('decline',{id},404);
  await other('accept',{id,faction:'horde'},404);
  await b('decline',{id});
  assert.deepEqual((await a('lobby')).challenges,[]);
  await a('decline',{id:await invite()});
  const stale = await invite();
  wait(91000);
  await b('accept',{id:stale,faction:'horde'},404);
  assert.deepEqual((await b('lobby')).online,[]);
});

test('signup and challenge throttles expire after one minute', async t => {
  const {a,client,invite,wait} = await setup(t);
  for (let i=0; i<8; i++) await client()('signup',{name:'New'+i,avatar:'storm'});
  const profile = {name:'New8',avatar:'storm'};
  await client()('signup',profile,429,{'X-Forwarded-For':'192.0.2.1'});
  for (let i=0; i<6; i++) await a('decline',{id:await invite()});
  await a('challenge',{name:'Bea',teamSize:1,faction:'alliance'},429);
  wait(60000);
  await client()('signup',profile);
  await invite();
});

test('behind a proxy, signups throttle per client address from the configured header only', async t => {
  const {client} = await setup(t, {clientIpHeader:'Fly-Client-IP'});
  for (let i=0; i<10; i++) await client()('signup',{name:'Far'+i,avatar:'storm'},200,{'Fly-Client-IP':'192.0.2.1'});
  await client()('signup',{name:'Far10',avatar:'storm'},429,{'Fly-Client-IP':'192.0.2.1','X-Forwarded-For':'192.0.2.9'});
  await client()('signup',{name:'Near',avatar:'storm'},200,{'Fly-Client-IP':'192.0.2.2'});
});

test('briefing cancellation never forfeits a match that already started', async t => {
  const {a,b,match,fight} = await setup(t);
  const first = await match();
  await b('ready',{id:first});
  assert.equal((await a('cancel',{id:first})).phase,'cancelled');
  assert.equal((await b('sync',{id:first})).delta,0);
  const id = await fight();
  assert.equal((await a('cancel',{id})).phase,'playing');
  assert.equal((await b('sync',{id})).winner,null);
  assert.equal((await a('resign',{id})).winner,3);
});

test('both captains must ready, then only valid, server-timestamped orders enter replay', async t => {
  const {a,b,other,match,wait} = await setup(t);
  await other('signup',{name:'Cee',avatar:'oath'});
  const id = await match(3);
  await other('sync',{id},404);
  await other('resign',{id},404);
  await a('order',{id,cmd:{type:'hire',job:'gold'}},409);
  const ready = await a('ready',{id});
  assert.equal(ready.phase,'waiting');
  assert.equal(ready.ready,true);
  wait(8000);
  const start = await b('ready',{id});
  assert.equal(start.seat,3);
  assert.equal(start.tick,0);
  assert.equal(start.phase,'playing');
  await b('winner',{id,winner:3},409);
  await b('order',{id,cmd:{type:'recruit',slot:0,id:'footman'}},400);
  await b('order',{id,cmd:{type:'move',slot:0,point:{x:null,z:0}}},400);
  await b('order',{id,cmd:{type:'grant',amount:5000}},400);
  const cmd = {type:'hire',job:'gold'};
  await b('order',{id,cmd,tick:6000,seat:0});
  wait(255);
  const guard = {type:'recruit',slot:99,id:'footman'};
  const partial = await a('order',{id,cmd:guard,after:1});
  assert.deepEqual(partial.orders,[{seat:0,tick:2,cmd:guard}]);
  wait(35000);
  const replay = await b('sync',{id});
  assert.ok(!('me' in replay) && !('hall' in replay));
  assert.deepEqual(replay.orders,[{seat:3,tick:0,cmd},...partial.orders]);
  assert.equal(replay.tick,352);
  assert.equal(replay.teamSize,3);
  const outcome = await b('resign',{id});
  assert.equal(outcome.winner,0);
  assert.equal(outcome.delta,-16);
  assert.deepEqual(outcome.me.stats[3],{rating:984,wins:0,losses:1});
  assert.deepEqual(outcome.hall.boards[3].map(p=>p.stats[3].rating),[1016,1000,984]);
  assert.equal((await b('resign',{id})).rating,984);
  assert.equal((await a('sync',{id})).rating,1016);
  assert.equal((await a('lobby')).match,null);
  wait(301000);
  await a('sync',{id},404);
});

test('a loss still delivers the personal rating when it drops a player out of the top ten', async t => {
  const {a,client,fight,wait} = await setup(t);
  wait(61000);
  for(let i=0;i<9;i++)await client()('signup',{name:'Rival'+i,avatar:'storm'});
  const id = await fight(2);
  const result = await a('resign',{id});
  assert.equal(result.hall.boards[2].length,10);
  assert.ok(!result.hall.boards[2].some(p=>p.name==='Atlas'));
  assert.deepEqual(result.me.stats[2],{rating:984,wins:0,losses:1});
  assert.equal(result.me.stats[1].rating,1000);
  assert.equal(result.me.ai.rating,1000);
});

test('unready battles and shared outages cancel while a lone disconnect forfeits', async t => {
  const {a,b,match,fight,wait} = await setup(t);
  const waiting = await match();
  await a('ready',{id:waiting});
  wait(91000);
  assert.equal((await b('ready',{id:waiting})).phase,'cancelled');
  assert.equal((await b('resign',{id:await match()})).phase,'cancelled');
  const both = await fight();
  wait(61000);
  assert.equal((await a('sync',{id:both})).phase,'cancelled');
  assert.deepEqual((await a('lobby')).boards[1].map(p => p.stats[1].rating),[1000,1000]);
  const id = await fight(2);
  wait(45000);
  await b('sync',{id});
  wait(16000);
  const result = await b('sync',{id});
  assert.equal(result.winner,3);
  assert.equal(result.rating,1016);
  assert.equal((await a('lobby')).boards[2][0].name,'Bea');
});

test('a real castle fall matches the replay and commits exactly one ranked result', async t => {
  const {a,b,fight,wait,restart} = await setup(t);
  const id = await fight(1);
  const send = cmd => a('order',{id,cmd});
  await send({type:'recruit',id:'footman',slot:0});
  await send({type:'recruit',id:'footman',slot:1});
  await send({type:'hire',job:'gold'});
  let end;
  for (let n=1; n<=40; n++) {
    wait(50000);
    await a('sync',{id});
    end = await b('sync',{id});
    if (end.phase !== 'playing') break;
    if (n%2===0 && n<=8) await send({type:'upgrade',slot:n%4===2?0:1,...(n>4 ? {branch:1} : {})});
  }
  assert.equal(end.phase,'finished');
  assert.equal(end.winner,0);
  assert.equal(end.reason,'Castle destroyed.');
  assert.deepEqual(end.me.stats[1],{rating:984,wins:0,losses:1});
  assert.deepEqual(end.hall.boards[1][0].stats[1],{rating:1016,wins:1,losses:0});
  assert.equal(replica(end).state.status,'defeat');
  assert.equal(replica(await a('sync',{id})).state.status,'victory');
  const replay = teams({...end,frontier:true,humans:[0,3]});
  const advance = tick => {
    while (matchTick(replay.state.muster) < tick && replay.state.status === 'playing') replay.update(.1);
  };
  for (const {tick,cmd,seat} of end.orders) {
    advance(tick);
    assert.equal(replay.command(cmd,seat).ok,true);
  }
  advance(end.tick);
  assert.equal(replay.state.status,'victory');
  assert.equal(matchTick(replay.state.muster),end.tick);
  await a('resign',{id});
  restart();
  const {boards,me} = await a('lobby');
  assert.deepEqual(boards[1].map(p => p.name),['Atlas','Bea']);
  assert.deepEqual(me.stats[1],{rating:1016,wins:1,losses:0});
  assert.deepEqual(boards[1][1].stats[1],{rating:984,wins:0,losses:1});
  assert.deepEqual(boards[2].map(p => p.stats[2].rating),[1000,1000]);
  assert.deepEqual(boards[3].map(p => p.stats[3].rating),[1000,1000]);
});

test('both captains reconcile camp previews without double spending',async t=>{
  const {a,b,fight,wait}=await setup(t);
  const id=await fight(2);
  const west=replica(await a('sync',{id}));
  const east=replica(await b('sync',{id}));
  const gold={type:'hire',job:'gold'},wood={type:'hire',job:'lumber'};
  assert.ok(west.preview(gold).ok);
  assert.ok(east.preview(wood).ok);
  assert.equal(east.state.gold,225);
  assert.equal(west.offset,0);
  east.reset();
  assert.equal(east.state.gold,300);
  await b('order',{id,cmd:wood});
  wait(200);
  west.sync(await a('order',{id,cmd:gold,after:west.offset}));
  east.sync(await b('sync',{id,after:east.offset}));
  for(const view of [west,east]){
    assert.equal(view.offset,2);
    assert.equal(view.state.muster.leaders[0].peasants.length,1);
    assert.equal(view.state.gold,225);
    assert.equal(view.state.enemy.gold,225);
  }
  const orc={type:'recruit',slot:5,id:'grunt'};
  assert.ok(east.preview(orc).ok);
  await b('order',{id,cmd:orc});
  wait(35000);
  west.sync(await a('sync',{id,after:west.offset}));
  east.sync(await b('sync',{id,after:east.offset}));
  const enemy=west.state.units.find(u=>u.commander===3);
  const own=east.state.units.find(u=>u.commander===0);
  assert.equal(own.unitId,'grunt');
  assert.equal(own.x,-enemy.x);
  assert.equal(own.z,enemy.z);
  assert.deepEqual(east.state.muster.leaders[0],west.state.muster.leaders[3]);
});

test('ranked vs AI runs a server-side battle against the Squire with its own ladder', async t => {
  const {a,b,wait,restart} = await setup(t);
  const {match} = await a('solo',{faction:'alliance'});
  assert.equal(match.solo,true);
  assert.equal(match.opponent,encounter(0,'horde').name);
  await a('challenge',{name:'Bea',teamSize:1,faction:'alliance'},409);
  const waiting = await a('sync',{id:match.id});
  assert.equal(waiting.phase,'waiting');
  assert.deepEqual(waiting.humans,[0]);
  assert.equal(waiting.difficulty,'normal');
  assert.notEqual(waiting.opponentFaction,'alliance');
  await b('sync',{id:match.id},404);
  assert.equal((await a('ready',{id:match.id})).phase,'playing');
  await a('order',{id:match.id,cmd:{type:'hire',job:'gold'}});
  wait(30000);
  const live = await a('sync',{id:match.id});
  // The browser's replica must stay in lockstep with the server's AI.
  const view = replica(live);
  assert.equal(view.state.muster.tick,live.tick);
  assert.ok(live.tick >= 300);
  const resigned = await a('resign',{id:match.id});
  assert.equal(resigned.phase,'finished');
  assert.equal(resigned.winner,3);
  // At 1,000 against the 850 Squire, a loss costs 32 x 0.70.
  assert.equal(resigned.delta,-23);
  assert.equal(resigned.me.ai.rating,977);
  assert.deepEqual(resigned.hall.ai.map(p=>p.ai.rating),[1000,977]);
  assert.deepEqual(resigned.hall.battles,{ranked:0,ai:0,friends:0});
  restart();
  const lobby = await a('lobby');
  assert.deepEqual(lobby.me.ai,{rating:977,wins:0,losses:1,best:null,top:-1,beaten:[0,0,0,0,0,0]});
  assert.deepEqual(lobby.ai.map(p => [p.name,p.ai.rating]),[['Bea',1000],['Atlas',977]]);
  assert.deepEqual(lobby.boards[1].map(p => p.stats[1].rating),[1000,1000]);
});

test('duel orders wait for the tick they name, count once and survive a deploy', async t => {
  const {a,b,fight,wait,deploy} = await setup(t);
  const id = await fight(1);
  // Both captains stay connected while the battle moves on.
  const pass = async ticks => {
    for (let left = ticks; left > 0; left -= 400) {
      wait(100 * Math.min(left,400));
      await b('sync',{id});
      await a('sync',{id});
    }
    return a('sync',{id});
  };
  const now = (await a('sync',{id})).tick;
  const cmd = {type:'duel',action:'move',x:2,z:1};
  await a('duel',{id,inputs:[]},400);
  await a('duel',{id,inputs:[{n:1,at:now,cmd:{type:'hire',job:'gold'}}]},400);
  // No duel is being fought: the order is refused, finished and not recorded.
  const early = await a('duel',{id,inputs:[{n:1,at:now,cmd}]});
  assert.deepEqual(early.inputs,{got:1,done:1});
  assert.deepEqual(early.orders,[]);
  const draft = await pass(waveAt({quickStart:true},5) + 1);
  assert.equal(replica(draft).state.muster.interlude.kind,'pick');
  for (const send of [a,b]) await send('order',{id,cmd:{type:'hero',id:send === a ? 'aurelia' : 'blademaster'}});
  const live = await pass(waveAt({quickStart:true},20) - waveAt({quickStart:true},5) + 60);
  const {interlude} = replica(live).state.muster;
  assert.equal(interlude?.kind,'duel');
  assert.ok(interlude.tick > 31);
  const send = {id,inputs:[{n:2,at:live.tick + 6,cmd}],after:live.orders.length};
  assert.deepEqual((await a('duel',send)).inputs,{got:2,done:1});
  assert.deepEqual((await a('duel',send)).inputs,{got:2,done:1});
  deploy();
  wait(1500);
  const after = await a('sync',{id,after:live.orders.length});
  assert.deepEqual(after.inputs,{got:2,done:2});
  assert.deepEqual(after.orders,[{tick:live.tick + 6,seat:0,cmd}]);
  const whole = await a('sync',{id});
  assert.equal(matchTick(replica(whole).state.muster),whole.tick);
});

test('a lone vs AI disconnect counts as a loss', async t => {
  const {a,wait} = await setup(t);
  const {match:{id}} = await a('solo',{faction:'storm'});
  await a('ready',{id});
  wait(61000);
  const result = await a('sync',{id});
  assert.equal(result.winner,3);
  assert.equal(result.reason,'Commander disconnected.');
});

test('the public summary counts visitors and battles without a session', async t => {
  const {a,url,fight,wait} = await setup(t);
  const look = async visitor => {
    const response = await fetch(url + (visitor ? '?visitor=' + visitor : ''), {headers:{origin:'https://example.org'}});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
    assert.ok(!response.headers.has('set-cookie'));
    return response.json();
  };
  // Both commanders are in the lobby until their presence lapses.
  assert.equal((await look()).online, 2);
  wait(21000);
  assert.equal((await look()).online, 0);
  await look('a'.repeat(32));
  await look('<script>');
  assert.equal((await look('b'.repeat(32))).online, 2);
  await fight(1);
  const {match:{id}} = await a('lobby');
  const busy = await look();
  assert.deepEqual(busy.battles,{ranked:1, ai:0, friends:0});
  assert.ok(busy.online >= 2);
  const result = await a('resign',{id});
  // A public poll just before the result must not leave a cached pre-match board.
  assert.deepEqual(result.hall,await look());
  assert.deepEqual(result.hall.boards[1].map(p=>p.stats[1].rating),[1016,984]);
  wait(46000);
  const later = await look();
  assert.equal(later.online, 0);
  assert.deepEqual(later.boards[1].map(p => p.name),['Bea','Atlas']);
  assert.ok(later.boards[1].length <= 10);
  assert.deepEqual(later.ai.map(p => [p.name,p.ai.rating]),[['Atlas',1000],['Bea',1000]]);
  assert.ok(!JSON.stringify(later).includes('hash'));
});

test('every commander starts at the Squire and unlocks each tier by beating the one before', async t => {
  assert.deepEqual([-1,0,1,4,5,9].map(unlockedTier),[0,1,2,5,5,5]);
  assert.equal(AI_TIERS.length,6);
  const {a,file,restart,wait} = await setup(t);
  // A new commander faces the Squire and cannot skip ahead.
  assert.equal((await a('lobby')).me.ai.top,-1);
  assert.match((await a('solo',{tier:1},403)).error,/Beat the Squire AI first/);
  const first = await a('solo');
  assert.equal(first.match.opponent,encounter(0,'horde').name);
  await a('resign',{id:first.match.id});
  // Saved progress: the Knight is beaten, so the Warlord is open.
  const store = JSON.parse(readFileSync(file,'utf8'));
  store.profiles.find(p => p.name === 'Atlas').ai = {rating:1160, wins:12, losses:3, best:600, top:1};
  writeFileSync(file, JSON.stringify(store));
  restart();
  assert.match((await a('solo',{tier:3},403)).error,/Beat the Warlord AI first/);
  const {match:{id,opponent}} = await a('solo',{tier:2});
  assert.equal(opponent,encounter(2,'horde').name);
  const ready = await a('ready',{id});
  assert.equal(ready.tier,2);
  assert.equal(ready.edge,AI_TIERS[2].edge);
  wait(60000);
  const live = await a('sync',{id});
  // The tier's edge must replay identically in the browser.
  const view = replica(live);
  assert.equal(view.state.muster.tick,live.tick);
  assert.equal(view.state.muster.edge,1);
  // At 1,160 against a 1,150 AI, a loss costs 32 x 0.51.
  const result = await a('resign',{id});
  assert.equal(result.delta,-16);
  assert.equal(result.unlocked,null);
  const me = (await a('lobby')).me;
  assert.equal(me.ai.rating,1144);
  assert.equal(me.ai.top,1);
});

test('old profiles keep the Squire win, and the vs AI board ranks by tier beaten', async t => {
  const {a,b,file,restart} = await setup(t);
  await a('lobby'); await b('lobby');
  const store = JSON.parse(readFileSync(file,'utf8'));
  // Atlas has the higher rating but has only beaten the Squire.
  store.profiles.find(p => p.name === 'Atlas').ai = {rating:1300, wins:4, losses:0, best:500};
  store.profiles.find(p => p.name === 'Bea').ai = {rating:1100, wins:6, losses:5, best:700, top:3};
  writeFileSync(file, JSON.stringify(store));
  restart();
  assert.equal((await a('lobby')).me.ai.top,0);
  assert.deepEqual((await b('lobby')).ai.map(p => [p.name,p.ai.top]),[['Bea',3],['Atlas',0]]);
});

test('a tier edge speeds up the opposing bots and, before the sharp AI, raised their gold', () => {
  const plain = teams({frontier:true,teamSize:1,difficulty:'hard',seed:7,sharp:false});
  const edged = teams({frontier:true,teamSize:1,difficulty:'hard',seed:7,edge:2,sharp:false});
  for (const game of [plain,edged]) game.update(120);
  assert.ok(edged.state.enemy.goldEarned > plain.state.enemy.goldEarned);
  assert.equal(edged.state.stats.goldEarned, plain.state.stats.goldEarned);
  assert.throws(() => teams({frontier:true,teamSize:1,edge:5}));
  assert.ok(teams({frontier:true,teamSize:1,difficulty:'hard',seed:7,edge:4}));
});

test('ranked battles draw two different factions whatever the players ask for', async t => {
  const {a,b,fight} = await setup(t, {pick:undefined});
  const seen = new Set();
  // Five battles stay under the six-per-minute challenge limit with the solo one.
  for (let n = 0; n < 5; n++) {
    const id = await fight(1);
    const {faction, opponentFaction} = await a('sync',{id});
    assert.ok(FACTION.includes(faction) && FACTION.includes(opponentFaction));
    assert.notEqual(faction, opponentFaction);
    seen.add(faction);
    await a('resign',{id});
    await b('lobby');
  }
  const {match:{id}} = await a('solo',{faction:'alliance'});
  const solo = await a('sync',{id});
  assert.notEqual(solo.faction, solo.opponentFaction);
  assert.ok(seen.size > 1);
});

test('the admin page can rename, reset and delete commanders behind a password', async t => {
  const password = 'correct horse battery staple';
  const {a,b,other,url,fight,restart,file} = await setup(t, {adminToken:password});
  async function admin(action, data = {}, code = 200, key = password) {
    const response = await fetch(url + '/admin', {
      method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + key},
      body:JSON.stringify({action,...data}),
    });
    const result = await response.json();
    assert.equal(response.status, code, action + ' ' + (result.error || ''));
    assert.ok(!JSON.stringify(result).includes('"hash"'));
    return result;
  }
  await admin('list', {}, 401, 'wrong password');
  // Players' own cookies grant nothing here.
  await a('list', {}, 400);
  const names = list => list.commanders.map(c => c.name);
  assert.deepEqual(names(await admin('list')), ['Atlas','Bea']);

  await admin('rename', {name:'atlas', to:'bea'}, 409);
  await admin('rename', {name:'Atlas', to:'<b>'}, 400);
  await admin('rename', {name:'Nobody', to:'Who'}, 404);
  assert.deepEqual(names(await admin('rename', {name:'Atlas', to:'Ares'})), ['Ares','Bea']);
  assert.equal((await a('me')).me.name, 'Ares');
  await other('signup', {name:'atlas', avatar:'alliance'});
  await other('signup', {name:'Ares', avatar:'alliance'}, 409);

  // Deleting a commander in battle cancels it without a rating change.
  const id = await fight(1);
  const list = await admin('list');
  assert.equal(list.commanders.find(c => c.name === 'Bea').status, 'in battle');
  await admin('delete', {name:'Bea'});
  const sync = await a('sync', {id});
  assert.equal(sync.phase, 'cancelled');
  assert.equal((await a('me')).me.stats[1].rating, 1000);
  assert.equal((await b('me')).me, null);
  await b('signup', {name:'Bea', avatar:'undead'});

  restart();
  assert.deepEqual(names(await admin('list')), ['Ares','atlas','Bea']);
  assert.ok(!readFileSync(file, 'utf8').includes('Atlas'));

  await admin('reset', {name:'Ares', board:'nope'}, 400);
  await admin('resetBoard', {board:'ai'});
  await admin('deleteAll', {confirm:'yes'}, 400);
  assert.deepEqual(names(await admin('deleteAll', {confirm:'DELETE ALL'})), []);
  assert.equal((await a('me')).me, null);
  restart();
  assert.deepEqual(names(await admin('list')), []);
});

test('the admin page is off without a long password', async t => {
  const {url} = await setup(t, {adminToken:'short'});
  const response = await fetch(url + '/admin', {
    method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer short'},
    body:JSON.stringify({action:'list'}),
  });
  assert.equal(response.status, 404);
});

test('matchmaking pairs two players waiting for the same battle size', async t => {
  const {a,b,other,wait} = await setup(t);
  await other('queue',{teamSize:1},401);
  await a('queue',{teamSize:4},400);
  assert.deepEqual((await a('queue',{teamSize:2})).queue,{teamSize:2,waited:0});
  // A different size never matches, and the lobby shows who is searching.
  const first = await b('queue',{teamSize:1});
  assert.equal(first.match,null);
  assert.deepEqual(first.searching,{1:0,2:1,3:0});
  wait(4000);
  assert.equal((await a('lobby')).queue.waited,4);
  const {match,queue} = await b('queue',{teamSize:2});
  assert.equal(queue,null);
  assert.equal(match.teamSize,2);
  assert.equal((await a('lobby')).match.id,match.id);
  await a('ready',{id:match.id});
  assert.equal((await b('ready',{id:match.id})).phase,'playing');
  await b('resign',{id:match.id});
  assert.equal((await a('sync',{id:match.id})).delta,16);
});

test('the search widens with time and takes the closest rating', async t => {
  const {a,b,client,file,restart,wait} = await setup(t);
  const c = client();
  await c('signup',{name:'Cyra',avatar:'oath'});
  const store = JSON.parse(readFileSync(file,'utf8'));
  const rate = (name, rating) => { store.profiles.find(p => p.name === name).stats[1].rating = rating; };
  rate('Bea',1300);
  rate('Cyra',1250);
  writeFileSync(file,JSON.stringify(store));
  restart();
  await a('queue',{teamSize:1});
  assert.equal((await b('queue',{teamSize:1})).match,null);
  assert.equal((await c('queue',{teamSize:1})).match.opponent,'Bea');
  await b('cancel',{id:(await b('lobby')).match.id});
  // Cyra keeps the place in the queue. 250 points apart takes 30 seconds.
  for (const seconds of [10,10,9]) {
    wait(seconds*1000);
    assert.equal((await a('lobby')).match,null);
    assert.equal((await c('lobby')).match,null);
  }
  wait(1000);
  assert.equal((await a('lobby')).match.opponent,'Cyra');
});

test('anyone will do after a minute, and a recent rival waits half a minute', async t => {
  const {a,b,file,restart,wait,fight} = await setup(t);
  const store = JSON.parse(readFileSync(file,'utf8'));
  store.profiles[1].stats[1].rating = 2400;
  writeFileSync(file,JSON.stringify(store));
  restart();
  const poll = async () => { await b('lobby'); return (await a('lobby')).match; };
  await a('queue',{teamSize:1});
  await b('queue',{teamSize:1});
  for (let i = 0; i < 5; i++) { wait(10000); assert.equal(await poll(),null); }
  wait(10000);
  const {id} = await poll();
  await a('cancel',{id});
  await b('unqueue');
  await a('resign',{id:await fight(2)});
  await a('queue',{teamSize:2});
  await b('queue',{teamSize:2});
  for (let i = 0; i < 2; i++) { wait(14000); assert.equal(await poll(),null); }
  wait(2000);
  assert.ok(await poll());
});

test('a rival who never confirms sends only the ready player back to the search', async t => {
  const {a,b,wait} = await setup(t);
  await a('queue',{teamSize:1});
  wait(5000);
  const {match:{id}} = await b('queue',{teamSize:1});
  await a('ready',{id});
  for (let i = 0; i < 3; i++) {
    wait(15000);
    await a('sync',{id});
    await b('sync',{id});
  }
  assert.equal((await a('sync',{id})).phase,'cancelled');
  assert.deepEqual((await a('lobby')).queue,{teamSize:1,waited:50});
  const lobby = await b('lobby');
  assert.equal(lobby.queue,null);
  assert.equal(lobby.me.stats[1].losses,0);
});

test('a search ends when the player leaves, stops, or starts another battle', async t => {
  const {a,b,wait,invite} = await setup(t);
  await a('queue',{teamSize:1});
  assert.equal((await a('unqueue')).queue,null);
  assert.equal((await b('queue',{teamSize:1})).match,null);
  wait(21000);
  assert.equal((await a('queue',{teamSize:1})).match,null);
  await a('solo');
  assert.equal((await b('queue',{teamSize:1})).match,null);
  await a('cancel',{id:(await a('lobby')).match.id});
  // Accepting a challenge while searching leaves the queue too.
  await b('accept',{id:await invite(1)});
  assert.equal((await b('unqueue')).queue,null);
  assert.ok((await b('lobby')).match);
});

test('a friend lobby seats two players, keeps their factions and never touches ratings', async t => {
  const {a,b,other,wait} = await setup(t);
  await other('host',{teamSize:1,faction:'storm'},401);
  await a('host',{teamSize:1,faction:'fake'},400);
  const {party:{id}} = await a('host',{teamSize:1,faction:'storm'});
  await a('launch',{id},409);
  const joined = await b('join',{id,faction:'storm'});
  assert.deepEqual(joined.party.members.map(m => [m.name,m.faction]),[['Atlas','storm'],['Bea','storm']]);
  await other('signup',{name:'Cee',avatar:'oath'});
  await other('party',{id},404);
  await b('arrange',{id,teamSize:2},403);
  await b('launch',{id},403);
  await b('arrange',{id,faction:'grove'});
  await a('arrange',{id,teamSize:2});
  const {match} = await a('launch',{id});
  assert.equal((await b('party',{id})).match.id,match.id);
  await a('ready',{id:match.id});
  const live = await b('ready',{id:match.id});
  assert.deepEqual([live.friendly,live.teamSize,live.faction,live.opponentFaction,live.rating],[true,2,'storm','grove',null]);
  await a('launch',{id},409);
  await b('resign',{id:match.id});
  const over = await a('sync',{id:match.id});
  assert.deepEqual([over.winner,over.delta,over.rating],[0,0,null]);
  assert.equal(over.me.stats[2].wins,0);
  assert.deepEqual(over.hall.battles,{ranked:0,ai:0,friends:0});
  // The lobby is still there for another battle.
  assert.equal((await a('party',{id})).match,null);
  await b('party',{id});
  const again = await a('launch',{id});
  assert.notEqual(again.match.id,match.id);
  await a('cancel',{id:again.match.id});
  wait(21000);
  await a('party',{id});
  assert.equal((await a('party',{id})).party.members[1].away,true);
  await a('launch',{id},409);
});

test('a friend lobby waits ten minutes, passes to the next host and closes when empty', async t => {
  const {a,b,wait} = await setup(t);
  const {party:{id}} = await a('host',{teamSize:1,faction:'storm'});
  // Sending the link from another app must not close the lobby.
  for (let i = 0; i < 9; i++) { wait(60000); await b('lobby'); }
  await b('join',{id,faction:'oath'});
  await a('leave',{id});
  assert.equal((await b('party',{id})).party.host,'Bea');
  await a('party',{id},404);
  const second = await a('host',{teamSize:1,faction:'storm'});
  await b('join',{id:second.party.id,faction:'oath'});
  await a('join',{id,faction:'storm'},404);
  wait(600000);
  await b('lobby');
  await b('party',{id:second.party.id},404);
});

// Seats four friends in one lobby: Atlas and Cee against Bea and Dov.
async function foursome(t) {
  const kit = await setup(t), {a,b,other:c} = kit, d = kit.client();
  await c('signup',{name:'Cee',avatar:'oath'});
  await d('signup',{name:'Dov',avatar:'grove'});
  const {party:{id}} = await a('host',{teamSize:1,faction:'storm'});
  await b('join',{id,faction:'undead'});
  await c('join',{id,faction:'oath'});
  const {party} = await d('join',{id,faction:'storm'});
  return {...kit,c,d,id,party};
}

test('a friend lobby grows with its players, who pick their own side', async t => {
  const {a,b,c,d,client,id,party} = await foursome(t);
  assert.equal(party.teamSize,2);
  assert.deepEqual(party.members.map(m => [m.name,m.side]),[['Atlas',0],['Bea',1],['Cee',0],['Dov',1]]);
  await a('arrange',{id,teamSize:1},409);
  await b('arrange',{id,side:0},409);
  await b('arrange',{id,side:2},400);
  await a('arrange',{id,teamSize:3});
  assert.deepEqual((await b('arrange',{id,side:0})).party.members.map(m => m.side),[0,0,0,1]);
  // Shrinking the battle moves whoever no longer fits.
  assert.deepEqual((await a('arrange',{id,teamSize:2})).party.members.map(m => m.side),[0,0,1,1]);
  for (const name of ['Eve','Fin','Gus']) {
    const p = client();
    await p('signup',{name,avatar:'horde'});
    await p('join',{id,faction:'horde'},name === 'Gus' ? 409 : 200);
  }
  await b('leave',{id}); await c('leave',{id}); await d('leave',{id});
});

test('friends share a team, each leading their own army with their own faction', async t => {
  const {a,b,c,d,id,wait} = await foursome(t);
  const {match} = await a('launch',{id});
  for (const p of [a,b,c]) assert.equal((await p('ready',{id:match.id})).phase,'waiting');
  assert.deepEqual((await a('sync',{id:match.id})).players.map(p => [p.name,p.seat,p.ready]),
    [['Atlas',0,true],['Cee',1,true],['Bea',3,true],['Dov',4,false]]);
  await d('ready',{id:match.id});
  const start = await c('sync',{id:match.id});
  assert.deepEqual([start.seat,start.opponent],[1,'Bea and Dov']);
  const clients = await Promise.all([a,b,c,d].map(async p => replica(await p('sync',{id:match.id}))));
  assert.deepEqual(clients.map(v => v.state.faction),['storm','undead','oath','storm']);
  await c('order',{id:match.id,cmd:{type:'hire',job:'gold'}});
  wait(3000);
  for (const [i,p] of [a,b,c,d].entries()) clients[i].sync(await p('sync',{id:match.id,after:clients[i].offset}));
  assert.deepEqual(clients.map(v => v.state.muster.leaders[0].peasants.length),[0,0,1,0]);
  // A teammate's castle falls or stands with yours.
  await d('resign',{id:match.id});
  await b('resign',{id:match.id});
  const won = await c('sync',{id:match.id});
  assert.deepEqual([won.phase,won.winner,won.delta],['finished',0,0]);
});

test('the AI covers for a missing teammate and gives the army back', async t => {
  const {a,b,c,d,id,wait} = await foursome(t);
  const {match} = await a('launch',{id}), live = {id:match.id};
  for (const p of [a,b,c,d]) await p('ready',live);
  const client = replica(await a('sync',live));
  const poll = async () => client.sync(await a('sync',{...live,after:client.offset}));
  for (let i = 0; i < 9; i++) { wait(10000); await poll(); await b('sync',live); await d('sync',live); }
  assert.deepEqual(client.state.muster.away,[1]);
  assert.ok(client.state.muster.leaders[1].slots.some(Boolean),'the AI recruits for Cee');
  const back = replica(await c('sync',live));
  assert.equal(back.state.muster.away,undefined);
  await c('order',{...live,cmd:{type:'sell',slot:back.state.muster.leaders[0].slots.findIndex(Boolean)}});
  await poll();
  assert.equal(client.state.muster.away,undefined);
  // Leaving on purpose hands the army over for good and frees the player.
  const quit = await c('resign',live);
  assert.deepEqual([quit.phase,quit.winner],['cancelled',null]);
  assert.equal((await c('sync',live)).phase,'cancelled');
  await c('order',{...live,cmd:{type:'hire',job:'gold'}},409);
  assert.equal((await c('party',{id})).match,null);
  assert.equal((await a('sync',live)).phase,'playing');
  // The last player on a side still forfeits.
  await a('resign',live);
  assert.equal((await b('sync',live)).winner,3);
});

test('friends can team up against the AI', async t => {
  const {a,b} = await setup(t);
  const {party:{id}} = await a('host',{teamSize:2,faction:'storm'});
  await b('join',{id,faction:'grove'});
  await a('arrange',{id,side:1});
  const {match} = await a('launch',{id});
  await a('ready',{id:match.id});
  const live = await b('ready',{id:match.id});
  assert.deepEqual([live.humans,live.opponent,live.faction,live.allies[0]],[[0,1],'the AI','storm','grove']);
});

test('each ranked AI battle draws a named rival the commander has not beaten', async t => {
  for (const [tier] of AI_TIERS.entries()) assert.equal(new Set(FACTION.map(f => encounter(tier,f).name)).size,6);
  const {a,file,restart} = await setup(t);
  const start = async beaten => {
    const store = JSON.parse(readFileSync(file,'utf8'));
    Object.assign(store.profiles.find(p => p.name === 'Atlas').ai,{top:0,beaten});
    writeFileSync(file,JSON.stringify(store));
    restart();
    const {match} = await a('solo',{tier:0}), battle = await a('sync',{id:match.id});
    await a('cancel',{id:match.id});
    assert.equal(match.opponent,encounter(0,battle.opponentFaction).name);
    assert.ok(sameDoctrine(battle.seed,encounter(0,battle.opponentFaction)));
    assert.notEqual(battle.faction,battle.opponentFaction);
    return battle.opponentFaction;
  };
  // Only one rival is left, whichever faction that is. Then all six return.
  for (const [i,last] of FACTION.entries()) assert.equal(await start([63 & ~(1 << i)]),last);
  assert.ok(FACTION.includes(await start([63])));
});

test('beating a rival records it, unlocks the next tier and survives a restart', async t => {
  // Every battle ends in a win after forty seconds.
  const simulate = options => {
    const game = teams(options);
    return {...game, update(seconds) { game.update(seconds); if (game.state.time >= 40) game.state.status = 'victory'; }};
  };
  const {a,wait,restart} = await setup(t,{simulate});
  const beaten = new Set();
  for (let i = 1; i <= 7; i++) {
    wait(60000);
    const {match:{id}} = await a('solo',{tier:0});
    await a('ready',{id});
    wait(45000);
    const won = await a('sync',{id});
    assert.equal(won.winner,0);
    assert.deepEqual([won.first,won.sweep,won.unlocked],[i <= 6,i === 6,i === 1 ? 'Knight' : null]);
    beaten.add(won.opponentFaction);
    assert.ok(rivalBeaten(won.me.ai.beaten[0],won.opponentFaction));
    assert.equal(rivalCount(won.me.ai.beaten[0]),Math.min(i,6));
  }
  assert.equal(beaten.size,6);
  restart();
  const {ai} = (await a('lobby')).me;
  assert.deepEqual([ai.top,ai.beaten],[0,[63,0,0,0,0,0]]);
});

const plain = state => {
  const {accumulator, telemetry, ...rest} = JSON.parse(JSON.stringify(state));
  return rest;
};

test('ranked battles preserve the battlefield and income rules from their lobby through a restart', async t => {
  const {a,wait,deploy,file} = await setup(t, {direct:true});
  for (const [field,gold] of [[true,true],[true,false],[false,false]]) {
    const {match:{id}} = await a('solo');
    // The first two generations of saved lobbies predate the new gold clock.
    if (!gold) deploy(0, () => {
      const store = JSON.parse(readFileSync(file + '.battles','utf8'));
      const lobby = store.matches.find(m => m.id === id);
      delete lobby.goldV2;
      if (!field) delete lobby.fieldV2;
      writeFileSync(file + '.battles',JSON.stringify(store));
    });
    const live = await a('ready',{id});
    assert.equal(live.fieldV2,field);
    assert.equal(live.goldV2,gold);
    const open = replica(live);
    wait(37000);
    open.sync(await a('sync',{id}));
    deploy();
    const back = replica(await a('sync',{id,fresh:true}));
    assert.equal(back.state.muster.fieldV2,field || undefined);
    assert.equal(back.state.muster.goldV2,gold || undefined);
    assert.deepEqual(plain(back.state),plain(open.state));
    await a('resign',{id});
  }
});

test('a ranked AI battle continues after an update, for open pages and reloaded ones', async t => {
  const {a,wait,deploy,file} = await setup(t, {build:'one'});
  const {match:{id}} = await a('solo');
  let live = await a('ready',{id});
  const open = replica(live);
  await a('order',{id,cmd:{type:'hire',job:'gold'}});
  // Three waves in, like a battle that an update ended.
  for (let i=0; i<128; i++) { wait(1000); live = await a('sync',{id,after:open.offset}); open.sync(live); }
  assert.equal(live.build,'one');
  assert.ok(open.state.wave >= 3);
  const tick = live.tick;
  deploy(40000);
  assert.ok(!existsSync(file + '.battles'));
  live = await a('sync',{id,after:open.offset});
  assert.equal(live.phase,'playing');
  // The battle stood still while the server was away.
  assert.equal(live.tick,tick);
  assert.equal(live.base,undefined);
  open.sync(live);
  const {match} = await a('lobby');
  assert.equal(match.id,id);
  const fresh = await a('sync',{id,fresh:true});
  assert.ok(fresh.base);
  assert.equal(fresh.after,1);
  const loaded = replica(fresh);
  await a('order',{id,cmd:{type:'hire',job:'gold'}});
  for (let i=0; i<60; i++) {
    wait(1000);
    live = await a('sync',{id,after:open.offset});
    open.sync(live);
    loaded.sync(live);
  }
  assert.equal(live.tick,tick + 600);
  assert.deepEqual(plain(open.state),plain(loaded.state));
  // A second update works the same way.
  deploy(5000);
  const again = replica(await a('sync',{id,fresh:true}));
  assert.deepEqual(plain(again.state),plain(open.state));
  assert.equal((await a('resign',{id})).phase,'finished');
  assert.equal((await a('lobby')).me.ai.losses,1);
});

test('a player kept away by an update does not lose points', async t => {
  const {a,b,fight,wait,deploy} = await setup(t);
  const id = await fight(1);
  deploy(5000);
  for (let i=0; i<2; i++) { wait(30000); await a('sync',{id}); }
  const end = await a('sync',{id});
  assert.equal(end.phase,'cancelled');
  assert.match(end.reason,/restarted/);
  assert.equal((await b('lobby')).me.stats[1].losses,0);
  // After coming back, leaving counts as usual.
  const next = await fight(1);
  deploy(5000);
  await b('sync',{id:next});
  for (let i=0; i<2; i++) { wait(30000); await a('sync',{id:next}); }
  assert.equal((await a('sync',{id:next})).winner,0);
});

test('briefings, countdowns, results, lobbies and searches survive an update', async t => {
  const {a,b,other,match,wait,deploy} = await setup(t,{pregame:20000});
  await other('signup',{name:'Cee',avatar:'oath'});
  await other('queue',{teamSize:1});
  const id = await match(1);
  await a('ready',{id});
  deploy(100000);
  assert.equal((await other('lobby')).queue.waited,0);
  assert.equal((await a('sync',{id})).ready,true);
  await b('ready',{id});
  wait(5000);
  await a('begin',{id});
  deploy(100000);
  const held = await a('sync',{id,fresh:true});
  assert.deepEqual(held.pregame,{left:15000,closed:true,waiting:['Bea']});
  assert.equal((await b('begin',{id})).pregame,undefined);
  wait(1000);
  assert.equal((await b('sync',{id})).tick,10);
  await b('resign',{id});
  deploy(100000);
  assert.equal((await a('sync',{id,fresh:true})).winner,0);
  const {party} = await a('host',{teamSize:1,faction:'alliance'});
  await b('join',{id:party.id,faction:'horde'});
  deploy();
  assert.equal((await a('party',{id:party.id})).party.members.length,2);
});

test('an update that cannot continue a battle ends it without points, and a bad save never blocks the arena', async t => {
  const {a,b,fight,deploy,file} = await setup(t);
  t.mock.method(console,'error',() => {});
  let id = await fight(1);
  deploy(0,() => {
    const store = JSON.parse(readFileSync(file + '.battles','utf8'));
    store.matches[0].game = '{}';
    writeFileSync(file + '.battles',JSON.stringify(store));
  });
  const end = await a('sync',{id,fresh:true});
  assert.equal(end.phase,'cancelled');
  assert.match(end.reason,/could not continue/);
  assert.deepEqual([(await a('lobby')).match,(await b('lobby')).me.stats[1].losses],[null,0]);
  id = await fight(1);
  deploy(0,() => writeFileSync(file + '.battles','{'));
  assert.equal((await b('lobby')).match,null);
  await a('sync',{id},404);
});
