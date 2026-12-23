import test from 'node:test';
import assert from 'node:assert/strict';
import { resume, teams } from '../skirmish/lineup.js';
import { direction, FIELD } from '../skirmish/board.js';
import { bodyRadius, buildTacticalContext, getAttackReach, hasEngagementSlot, moveTactically } from '../src/tactics.js';

test('A column passes a stunned ally on the bridge and resumes its file on both sides', () => {
  for (const id of ['footman', 'knight', 'ballista']) for (const commander of [0, 3]) {
    const game = teams({ frontier: true, humans: [0, 1, 2, 3, 4, 5], opponentFaction: 'alliance' });
    const camp = game.state.muster.leaders[commander], dir = direction(commander);
    camp.keep = 3;
    for (const slot of [49, 47]) camp.slots[slot] = { id, rank: 1 };
    game.update(35);
    const [lead, rear] = game.state.units;
    lead.x = -2 * dir;
    rear.x = -5 * dir;
    lead.stunTime = 6;
    let copy;
    for (let tick = 1; tick <= 48; tick++) {
      game.update(.1);
      const gap = Math.hypot(lead.x - rear.x, lead.z - rear.z);
      assert.ok(gap >= bodyRadius(lead) + bodyRadius(rear) - .015);
      if (tick === 18) {
        assert.ok(Math.abs(rear.z - rear.rankZ) > .8, 'sidestep is in progress');
        copy = resume(game.serialize());
      }
    }
    copy.update(3);
    assert.equal(copy.serialize(), game.serialize());
    assert.ok(lead.stunTime > 0 && rear.x * dir > 3, id + ' must get past while the file is blocked');
    assert.ok(Math.abs(rear.z - rear.rankZ) < .01, id + ' must return to the assigned file');
  }
});

test('A blocked file takes the free side, staying on the bridge regardless of roster order', () => {
  const z = FIELD.bridgeZ - bodyRadius({ unitId: 'footman' });
  const unit = { id: 'rear', unitId: 'footman', hp: 100, team: 'player', x: -1, z, flankSide: 1 };
  const wall = { ...unit, id: 'front', x: -.08, z: z - .1 };
  const goal = { id: 'castle', kind: 'castle', hp: 100, team: 'enemy', x: 90, z: 0 };
  for (const reverse of [false, true]) {
    const actor = { ...unit }, units = [actor, wall];
    if (reverse) units.reverse();
    for (let tick = 0; tick < 16; tick++) {
      const context = buildTacticalContext({ units, structures: [goal] }, 90, FIELD);
      context.march = new Map([[actor.id, { x: actor.x + .45, z, pace: 2.15 }]]);
      moveTactically(actor, goal, context, .1);
      assert.ok(actor.z <= z);
      assert.ok(Math.hypot(actor.x - wall.x, actor.z - wall.z) >= .92 - .015);
    }
    assert.ok(actor.x > 1, 'take the inside route and clear the blocker without turning back');
  }
});

test('Frontliners round a packed friendly firing line after breaking formation to attack a gate', () => {
  for (const commander of [0, 3]) {
    const game = teams({ frontier: true, humans: [0, 1, 2, 3, 4, 5], opponentFaction: 'alliance' });
    const camp = game.state.muster.leaders[commander], dir = direction(commander);
    for (const slot of [29, 39, 49, 59, 69]) camp.slots[slot] = { id: 'archer', rank: 1 };
    camp.slots[47] = { id: 'footman', rank: 1 };
    game.update(35);
    const runner = game.state.units.find(u => u.unitId === 'footman');
    const line = game.state.units.filter(u => u !== runner);
    const gate = game.state.structures.find(b => b.id === (dir === 1 ? 'enemy' : 'player') + '-gate-outer');
    // Isolate movement. No tower can break this line during the test.
    for (const b of game.state.structures) if (b.kind === 'tower' && b.team !== runner.team) b.hp = 0;
    for (const [i, u] of line.entries()) { u.x = gate.x - 3.3 * dir; u.z = i - 2; }
    runner.x = gate.x - 4.8 * dir;
    runner.z = 0;
    let saved;
    for (let i = 0; i < 40; i++) {
      game.update(.1);
      if (i === 10) saved = game.serialize();
      for (const u of line) assert.ok(Math.hypot(runner.x - u.x, runner.z - u.z) >= bodyRadius(u) + bodyRadius(runner) - .015);
      assert.ok((gate.x - runner.x) * dir >= .7 + bodyRadius(runner));
    }
    assert.ok(runner.attacks > 0 && line.every(u => u.attacks > 0));
    const copy = resume(saved);
    copy.update(2.9);
    assert.equal(copy.serialize(), game.serialize());
    const broken = JSON.parse(saved);
    broken.units.find(u => u.id === runner.id).passing.side = 3;
    assert.throws(() => resume(JSON.stringify(broken)));
  }
});

test('Marching and pursuing units escape narrow pockets without clipping allies or turning back into the rank', () => {
  for (const march of [false, true]) for (const unitId of ['footman', 'knight']) {
    for (const files of [[0], [-.9, .9], [-3, -2, -1, 0, 1, 2, 3]]) {
      const runner = { id: 'rear', unitId, hp: 100, team: 'player', x: -3, z: 0, rankZ: 0, flankSide: 1 };
      const allies = files.map((z, i) => ({ ...runner, id: 'line' + i, unitId: 'archer', x: 0, z }));
      const foe = { id: 'foe', unitId: 'grunt', hp: 100, team: 'enemy', x: 5, z: 0 };
      const units = [...allies, runner, foe];
      for (let tick = 0; tick < 85; tick++) {
        const context = buildTacticalContext({ units, time: tick * .1 }, 90, FIELD);
        if (march) context.march = new Map([[runner.id, { x: runner.x + .45, z: 0, pace: 2.15 }]]);
        moveTactically(runner, foe, context, .1);
        for (const ally of allies) assert.ok(Math.hypot(ally.x - runner.x, ally.z - runner.z) >= bodyRadius(ally) + bodyRadius(runner) - .015);
        if (march && runner.x > 2 && Math.abs(runner.z) < .01) break;
      }
      if (march) assert.ok(runner.x > 2 && Math.abs(runner.z) < .01, 'recover the original file');
      else assert.ok(Math.hypot(runner.x - foe.x, runner.z - foe.z) <= getAttackReach(runner, foe));
    }
  }
});

test('A distant crowd cannot reserve every melee slot ahead of the fighter already in contact', () => {
  const target = { id: 'foe', team: 'enemy', hp: 100, unitId: 'grunt', x: 0, z: 0 };
  const ready = { id: 'z', team: 'player', hp: 100, unitId: 'footman', x: -1.5, z: 0,
    targetId: target.id, targetCommitUntil: 2 };
  const waiting = Array.from({ length: 6 }, (_, i) => ({ ...ready, id: 'a' + i, x: -6, z: i - 3 }));
  for (const units of [[target, ready, ...waiting], [...waiting, ready, target]]) {
    const context = buildTacticalContext({ time: 1, units }, 90, FIELD);
    assert.ok(hasEngagementSlot(ready, target, context));
    assert.equal(waiting.filter(u => hasEngagementSlot(u, target, context)).length, 5);
  }
});
