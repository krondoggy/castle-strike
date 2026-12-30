import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PREGAME_MS, createHold } from '../skirmish/pregame.js';
import { createReferee } from '../skirmish/friendly-match.js';
import { createArena } from '../../../scripts/arena.mjs';
import { liveMatch } from '../skirmish/online.js';

const HIRE = {cmd:{type:'hire', job:'gold'}};
function friends() {
  let now = 5000;
  const send = createReferee({direct:false, pregame:PREGAME_MS, teamSize:1, faction:'alliance', opponentFaction:'horde', seed:42,
    id:'hold', hostName:'Atlas', guestName:'Bea', now:() => now});
  return {send:async (...args) => send(...args), wait:ms => { now += ms; }};
}
async function arena(t, {solo = false} = {}) {
  let now = 1_000_000;
  const dir = mkdtempSync(path.join(tmpdir(), 'castle-pregame-'));
  const handler = createArena({direct:false, file:path.join(dir, 'profiles.json'), pregame:PREGAME_MS, now:() => now});
  t.after(() => { handler.close(); rmSync(dir, {recursive:true, force:true}); });
  const cookies = {};
  async function call(seat, action, payload = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify({action, ...payload}))]);
    Object.assign(req, {method:'POST', url:'/api/arena', socket:{remoteAddress:'127.0.0.1'},
      headers:{'content-type':'application/json', cookie:cookies[seat]}});
    let body;
    const res = {statusCode:200, setHeader(name, value) { if (name === 'Set-Cookie') cookies[seat] = value.split(';')[0]; },
      end(data) { body = JSON.parse(data); }};
    await handler(req, res);
    if (res.statusCode !== 200) throw Error(body.error);
    return body;
  }
  await call(0, 'signup', {name:'Atlas', avatar:'alliance'});
  let id;
  if (solo) id = (await call(0, 'solo')).match.id;
  else {
    await call(3, 'signup', {name:'Bea', avatar:'horde'});
    await call(3, 'lobby');
    const invite = (await call(0, 'challenge', {name:'Bea', teamSize:1})).challenges[0].id;
    id = (await call(3, 'accept', {id:invite})).match.id;
    await call(3, 'ready', {id});
  }
  await call(0, 'ready', {id});
  return {send:(seat, action, payload) => call(seat, action, {id, ...payload}), wait:ms => { now += ms; }};
}

for (const [name, open] of [['friend host', friends], ['arena', arena]]) {
  test('the ' + name + ' holds the clock and every order until the countdown ends', async t => {
    const {send, wait} = await open(t);
    assert.deepEqual((await send(0, 'sync')).pregame, {left:PREGAME_MS, closed:false, waiting:['Bea']});
    wait(PREGAME_MS - 1);
    await assert.rejects(send(0, 'order', HIRE), /not started/);
    await send(3, 'sync');
    assert.equal((await send(0, 'sync')).tick, 0);
    wait(1);
    const live = await send(0, 'order', HIRE);
    assert.equal(live.pregame, undefined);
    assert.deepEqual(live.orders, [{tick:0, seat:0, cmd:HIRE.cmd}]);
    wait(1000);
    assert.equal((await send(3, 'sync')).tick, 10);
  });

  test('the ' + name + ' starts early only when both players close the instructions', async t => {
    const {send, wait} = await open(t);
    wait(3000);
    assert.deepEqual((await send(0, 'begin')).pregame, {left:PREGAME_MS - 3000, closed:true, waiting:['Bea']});
    await assert.rejects(send(0, 'order', HIRE), /not started/);
    wait(2000);
    assert.deepEqual((await send(3, 'sync')).pregame.waiting, []);
    assert.equal((await send(3, 'begin')).pregame, undefined);
    wait(500);
    assert.equal((await send(0, 'sync')).tick, 5);
    // A repeated message cannot move the clock of a running battle.
    await send(0, 'begin');
    wait(500);
    assert.equal((await send(3, 'sync')).tick, 10);
  });
}

test('a ranked AI battle starts as soon as its only player closes the instructions', async t => {
  const {send, wait} = await arena(t, {solo:true});
  assert.equal((await send(0, 'sync')).pregame.left, PREGAME_MS);
  assert.equal((await send(0, 'begin')).pregame, undefined);
  wait(1000);
  assert.equal((await send(0, 'sync')).tick, 10);
});

test('a player who leaves no longer holds up the others', () => {
  const hold = createHold(PREGAME_MS, [0,1,2], 0);
  hold.close(0, 100);
  hold.close(1, 200);
  assert.ok(hold.active(200));
  hold.close(undefined, 300, [0,1]);
  assert.equal(hold.start, 300);
});

test('an online client refuses orders during the countdown and tells the referee when it closes', async () => {
  const {send, wait} = friends(), sent = [];
  const match = liveMatch(await send(0, 'sync'), {connection() {}, done() {}, fault:assert.fail,
    send:(action, payload) => { sent.push(action); return send(0, action, payload); }});
  assert.ok(match.pregame.left > PREGAME_MS - 1000);
  assert.match(match.command(HIRE.cmd).message, /not started/);
  match.closePregame();
  assert.equal(match.pregame.closed, true);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(sent[0], 'begin');
  assert.equal(sent.filter(a => a === 'begin').length, 1);
  assert.deepEqual([match.pregame.closed, match.pregame.waiting], [true, ['Bea']]);
  await send(3, 'begin');
  wait(200);
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(match.pregame.left, 0);
  assert.ok(match.command(HIRE.cmd).ok);
  match.resign();
  await new Promise(resolve => setTimeout(resolve, 50));
});
