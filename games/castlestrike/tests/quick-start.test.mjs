import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, timeToWave, timeToTurn, firstWave, matchTick, PICK_TICKS } from '../skirmish/lineup.js';
import { waveAt, waveOf } from '../skirmish/campaign.js';
import { recording, validRecording, playback } from '../skirmish/replay.js';
import { replica } from '../skirmish/online.js';

const captains = {frontier:true, teamSize:1, humans:[0,3], faction:'alliance', opponentFaction:'alliance', seed:70};

test('the first wave leaves at 30 seconds and later waves keep the 35-second rhythm', () => {
  const g = teams({...captains}), s = g.state;
  assert.deepEqual([firstWave(s.muster), timeToWave(s), timeToTurn(s)], [30, 30, 30]);
  for (const [tick, wave] of [[299,0],[300,1],[649,1],[650,2],[1000,3]]) {
    g.update((tick - s.muster.tick) / 10);
    assert.deepEqual([s.muster.tick, s.wave, waveOf(s.muster)], [tick, wave, wave]);
    if (wave) assert.equal(timeToWave(s), (waveAt(s.muster, wave + 1) - tick) / 10);
  }
});

test('older saves and replays keep their 35-second first wave', () => {
  const old = teams({...captains, quickStart:false});
  assert.equal(old.state.muster.quickStart, undefined);
  assert.equal(old.command({type:'hire', job:'gold'}).ok, true);
  old.update(34.9);
  const restored = resume(old.serialize());
  assert.equal(restored.state.wave, 0);
  assert.equal(timeToWave(restored.state), .1);
  for (const g of [old, restored]) g.update(.2);
  assert.equal(restored.state.wave, 1);
  assert.equal(restored.serialize(), old.serialize());
  const tape = recording(old);
  assert.equal(tape.setup.quickStart, undefined);
  assert.equal(playback(tape).advance(349).wave, 0);
  assert.equal(playback(tape).advance(350).wave, 1);
  assert.equal(validRecording({...tape, setup:{...tape.setup, quickStart:1}}), false);
});

// Objectives, the hero pick, duels and their rewards all follow the wave clock.
test('a full battle on the new clock saves, resumes and replays through objectives, the draft and a duel', () => {
  let g = teams({...captains});
  const seen = new Set();
  const save = () => {
    const json = g.serialize();
    g = resume(json);
    assert.equal(g.serialize(), json);
  };
  const m = () => g.state.muster;
  let last = -1;
  while (g.state.status === 'playing' && g.state.wave < 22) {
    g.update(1);
    const {wave} = g.state, phase = m().interlude?.kind || m().objective?.phase || (m().duels?.length ? 'reward' : '');
    if (m().interlude) assert.equal(m().tick, waveAt(m(), wave));
    if (phase) seen.add(phase);
    // Save at every wave and in every new phase of it.
    const key = wave + phase;
    if (key !== last) { save(); last = key; }
  }
  assert.equal(g.state.wave, 22);
  for (const phase of ['pick','duel','warning','active','reward']) assert.ok(seen.has(phase), phase);
  assert.ok(m().breakTicks >= PICK_TICKS);
  const tape = recording(g);
  assert.equal(tape.setup.quickStart, true);
  assert.equal(tape.waves[0], 300);
  const film = playback(tape);
  assert.equal(film.advance(299).wave, 0);
  assert.equal(film.advance(300).wave, 1);
  assert.equal(film.advance(matchTick(m())).wave, 22);
});

test('both online players see the 30-second first wave', () => {
  for (const seat of [0,3]) {
    const {state} = replica({...captains, humans:[0,3], seat, tick:0, after:0, orders:[]});
    assert.equal(firstWave(state.muster), 30);
    assert.equal(timeToWave(state), 30);
  }
});
