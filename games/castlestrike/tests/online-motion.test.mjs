import test from 'node:test';
import assert from 'node:assert/strict';
import { createReferee } from '../skirmish/friendly-match.js';
import { liveMatch } from '../skirmish/online.js';
import { BattleMotion } from '../src/render-motion.js';

// Drive actual replies independently of the client's display frames.
function battle(t, interval = 100, seat = 0) {
  t.mock.timers.enable({ apis:['setTimeout'] });
  let now = 0;
  const referee = createReferee({direct:false, 
    teamSize:1, faction:'alliance', opponentFaction:'horde', seed:42,
    id:'motion', hostName:'Atlas', guestName:'Bea', now:() => now,
  });
  referee(0, 'order', {cmd:{type:'recruit', id:'footman', slot:0}});
  now = 35500;
  const send = (action, payload) => referee(seat, action, payload);
  if (interval !== 100) send.interval = interval;
  const match = liveMatch(referee(seat, 'sync'), {send});
  const {state} = match, motion = new BattleMotion();
  async function reply(ms = interval) {
    now += ms;
    t.mock.timers.tick(interval);
    await Promise.resolve();
  }
  function draw(dt = 1/60) {
    match.update(dt);
    return motion.sample(state, state.units, dt);
  }
  return {state, reply, draw};
}

for (const fps of [60,120]) for (const interval of [100,350]) {
  test(`Online marches advance at ${fps} Hz between ${interval} ms replies, even with jitter`, async t => {
    const seat = interval === 350 ? 3 : 0;
    const {state, reply, draw} = battle(t, interval, seat);
    let previous = draw(0);
    const steps = interval * fps / 1000;
    for (const frames of [steps, steps, steps, steps + 1, steps - 2, steps + 1, steps]) {
      await reply();
      const confirmed = JSON.stringify(state);
      for (let i = 0; i < frames; i++) {
        const frame = draw(1/fps);
        const dx = (frame.units[0].x - previous.units[0].x) * (seat ? -1 : 1);
        assert.ok(dx > 0 && dx <= state.units[0].speed / fps * 1.26, 'no freezes or position jumps');
        assert.ok(frame.time > previous.time && frame.time <= state.time);
        previous = frame;
      }
      assert.equal(JSON.stringify(state), confirmed, 'display frames cannot advance the replica');
    }
  });
}

test('Repeated ticks do not restart motion, a stalled connection holds and a reconnect resets', async t => {
  const {state, reply, draw} = battle(t);
  draw(0);
  await reply();
  const a = draw(), b = draw();
  await reply(0);
  const c = draw();
  assert.ok(Math.abs((c.time-b.time) - (b.time-a.time)) < 1e-8);
  for (let i = 0; i < 30; i++) draw();
  const held = draw();
  assert.equal(held.time, state.time);
  assert.equal(held.units[0].x, state.units[0].x);
  assert.equal(held.delta, 0);
  await reply(1500);
  const rejoined = draw();
  assert.ok(rejoined.reset);
  assert.equal(rejoined.units[0].x, state.units[0].x);
  assert.equal(rejoined.units[0].motion.distance, 0);
  await reply();
  const after = draw();
  assert.ok(after.time > rejoined.time && after.time < state.time);
});

test('An early reply cannot reveal a hit or kill before the corresponding impact', () => {
  const motion = new BattleMotion();
  const actor = {id:'u1', unitId:'footman', team:'player', x:0, z:0, hp:100, action:'walk'};
  const state = {version:3, status:'playing', syncInterval:.1, time:0, units:[actor], effects:[]};
  const draw = dt => motion.sample(state, state.units, dt);
  draw(0);
  state.time = .1;
  actor.hp = 40;
  actor.x = .2;
  state.effects.push({id:'hit', phase:'impact', startedAt:.1, maxLife:.3, targetId:'u1'});
  draw(.05);
  state.time = .2;
  state.units = [];
  state.effects.push({id:'kill', phase:'impact', startedAt:.2, maxLife:.3, targetId:'u1'});
  const early = draw(.01);
  assert.equal(early.units[0].hp, 100);
  assert.equal(early.effects.length, 0);
  const hit = draw(.05);
  assert.equal(hit.units[0].hp, 40);
  assert.deepEqual(hit.effects.map(e => e.id), ['hit']);
  const killed = draw(.1);
  assert.equal(killed.units[0].action, 'dead');
  assert.deepEqual(killed.effects.map(e => e.id), ['hit', 'kill']);
});
