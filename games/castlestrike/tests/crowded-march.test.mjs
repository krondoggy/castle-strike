import test from 'node:test';
import assert from 'node:assert/strict';
import { resume, teams } from '../skirmish/lineup.js';
import { direction, FIELD } from '../skirmish/board.js';
import { bodyRadius, buildTacticalContext, hasEngagementSlot, moveTactically } from '../src/tactics.js';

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
