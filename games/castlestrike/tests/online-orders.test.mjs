import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createReferee } from '../skirmish/friendly-match.js';
import { createArena } from '../../../scripts/arena.mjs';
import { replica } from '../skirmish/online.js';
import { HERO_OPTIONS } from '../skirmish/armies.js';
import { MERCS } from '../src/mercenaries.js';

const FACTION = 'alliance', RIVAL = 'horde';

function friendHost(t, direct = false) {
  let now = 0;
  const handle = createReferee({direct, teamSize:1, faction:FACTION, opponentFaction:RIVAL, seed:42,
    id:'orders', hostName:'Atlas', guestName:'Bea', now:() => now});
  return {
    send:async (seat, action, payload) => JSON.parse(JSON.stringify(handle(seat, action, payload))),
    wait:ms => { now += ms; },
  };
}

async function rankedArena(t, direct = false) {
  let now = 1_000_000;
  const dir = mkdtempSync(path.join(tmpdir(), 'castle-orders-'));
  const picks = [FACTION, RIVAL];
  const arena = createArena({direct, file:path.join(dir, 'profiles.json'), now:() => now, pick:() => picks.shift()});
  t.after(() => { arena.close(); rmSync(dir, {recursive:true, force:true}); });
  const cookies = {};
  async function call(seat, action, payload = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify({action, ...payload}))]);
    Object.assign(req, {method:'POST', url:'/api/arena', socket:{remoteAddress:'127.0.0.1'},
      headers:{'content-type':'application/json', cookie:cookies[seat]}});
    let body;
    const res = {statusCode:200, setHeader(name, value) { if (name === 'Set-Cookie') cookies[seat] = value.split(';')[0]; },
      end(data) { body = JSON.parse(data); }};
    await arena(req, res);
    if (res.statusCode !== 200) throw Error(body.error);
    return body;
  }
  await call(0, 'signup', {name:'Atlas', avatar:FACTION});
  await call(3, 'signup', {name:'Bea', avatar:RIVAL});
  await call(3, 'lobby');
  const invite = (await call(0, 'challenge', {name:'Bea', teamSize:1})).challenges[0].id;
  const {id} = (await call(3, 'accept', {id:invite})).match;
  await call(0, 'ready', {id});
  await call(3, 'ready', {id});
  return {send:(seat, action, payload) => call(seat, action, {id, ...payload}), wait:ms => { now += ms; }};
}

for (const [name, open] of [['friend host', friendHost], ['ranked arena', rankedArena]]) {
  test('the ' + name + ' accepts castle defenses and siege equipment, and both players see them', async t => {
    const {send, wait} = await open(t);
    const west = replica(await send(0, 'sync')), east = replica(await send(3, 'sync'));
    const order = async cmd => {
      const preview = west.preview(cmd);
      assert.ok(preview.ok, cmd.type + ': ' + preview.message);
      west.sync(await send(0, 'order', {cmd, after:west.offset}));
    };
    // Neither player fields troops early, so the economy can run in peace.
    for (const job of ['gold', 'gold', 'lumber']) await order({type:'hire', job});
    const save = async rounds => {
      for (let n = 0; n < rounds; n++) {
        wait(30_000);
        west.sync(await send(0, 'sync', {after:west.offset}));
        east.sync(await send(3, 'sync', {after:east.offset}));
      }
    };
    await save(12);
    await order({type:'keep'});
    // A purchase the server never confirmed can be tried again.
    const plating = {type:'fortify', id:'reinforced'};
    assert.ok(west.preview(plating).ok);
    assert.equal(west.preview(plating).ok, false);
    west.reset();
    await order(plating);
    await save(5);
    await order({type:'recruit', id:'ballista', slot:40, siegeKit:'ram'});
    await order({type:'refit', slot:40, id:'trebuchet'});
    east.sync(await send(3, 'sync', {after:east.offset}));
    for (const [view, seat, team] of [[west, 0, 'player'], [east, 3, 'enemy']]) {
      const {muster} = view.state;
      assert.equal(muster.forts[team].reinforced, true);
      assert.equal(muster.leaders[seat].slots[40].siegeKit, 'trebuchet');
    }
    await assert.rejects(send(0, 'order', {cmd:{type:'refit', slot:40, id:7}}), /Invalid order/);
    await assert.rejects(send(0, 'order', {cmd:{type:'recruit', id:'ballista', slot:41, siegeKit:{}}}), /Invalid order/);
    await assert.rejects(send(0, 'order', {cmd:{type:'fortify', id:'archers', gold:0}}), /Invalid order/);
    await assert.rejects(send(0, 'order', {cmd:{type:'request', seat:1, id:'attack'}}), /Invalid order/);
  });

  test('the ' + name + ' accepts gold mines, Keep upgrades, three heroes and mercenaries', async t => {
    const {send, wait} = await open(t, true);
    const west = replica(await send(0, 'sync')), east = replica(await send(3, 'sync'));
    const order = async (view, cmd) => {
      const seat = view === west ? 0 : 3, preview = view.preview(cmd);
      assert.ok(preview.ok, cmd.type + ': ' + preview.message);
      view.sync(await send(seat, 'order', {cmd, after:view.offset}));
    };
    const pass = async seconds => {
      for (let n = 0; n < seconds; n += 10) {
        wait(10_000);
        for (const [view, seat] of [[west, 0], [east, 3]]) view.sync(await send(seat, 'sync', {after:view.offset}));
      }
    };
    const heroes = HERO_OPTIONS[FACTION].map(h => h.id), merc = Object.values(MERCS).find(d => d.tier === 1).id;
    await order(west, {type:'mine'});
    await order(east, {type:'mine'});
    await assert.rejects(send(0, 'order', {cmd:{type:'recruit', id:merc, slot:0}}), /first crystals/);
    await pass(100);
    await order(west, {type:'keep'});
    await pass(130);
    await order(west, {type:'recruit', id:merc, slot:0});
    await order(east, {type:'recruit', id:merc, slot:0});
    await pass(20);
    await order(west, {type:'keep'});
    await pass(60);
    for (const [i, id] of heroes.slice(0, 3).entries()) {
      await order(west, {type:'hero', id});
      await order(west, {type:'learn', tier:5, choice:1 + i, id});
      if (i < 2) await pass(90);
    }
    await pass(10);
    for (const [view, mine, foe] of [[west, 0, 3], [east, 3, 0]]) {
      const {leaders} = view.state.muster;
      assert.equal(leaders[mine].keep, 3);
      assert.deepEqual([leaders[mine], ...leaders[mine].heroes].map(h => h.heroChoice), heroes.slice(0, 3));
      assert.deepEqual([leaders[mine].slots[0].id, leaders[foe].slots[0].id], [merc, merc]);
    }
    assert.deepEqual(west.source.muster.leaders, east.source.muster.leaders);
    assert.deepEqual(west.source.units, east.source.units);
  });
}
