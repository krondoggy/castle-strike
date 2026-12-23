import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import { createWorld } from '../src/world-model.js';
import { BattleMotion, bridgeHeight } from '../src/render-motion.js';
import { FIELD } from '../skirmish/board.js';

test('the entire long crossing supports feet and effects, tapering at both banks', () => {
  const height = (x,z=0) => bridgeHeight(x,z,FIELD.bridgeZ,FIELD.bridgeX);
  assert.equal(FIELD.bridgeX, 14);
  for (const sign of [-1,1]) {
    assert.equal(height(sign*11, FIELD.bridgeZ-.46), .28);
    assert.equal(height(sign*11, -FIELD.bridgeZ+.46), .28);
    assert.ok(Math.abs(height(sign*13.6)-.14) < .001);
    assert.ok(height(sign*14) < .001);
    assert.equal(height(sign*20), 0);
  }
  assert.equal(bridgeHeight(11,0), 0, 'classic arena retains the original span');
});

test('the gate slides between snapshots and incoming shots retain the attacking file', () => {
  const gate = {id:'east',kind:'gate',x:39,z:0,open:0,hp:256};
  const arrow = {id:'arrow',phase:'release',semanticKind:'arrow',targetId:gate.id,
    x:31,z:9,tx:39,tz:9,maxLife:.8,life:.8,startedAt:0};
  const state = {time:0,version:3,structures:[gate],effects:[arrow]};
  const motion = new BattleMotion();
  motion.sample(state,[],0);
  gate.open=.2;
  state.time=.1;
  state.accumulator=.05;
  const frame = motion.sample(state,[],.05);
  assert.ok(Math.abs(frame.structures[0].open-.1) < .001);
  assert.equal(frame.effects[0].tz,9);
  assert.equal(gate.open,.2);
});

test('3v3 skips the meadow paint and culls distant tree batches with shared geometry', t => {
  // Only the foliage texture should be drawn before the road painter runs.
  const painted = new Set();
  const previous = globalThis.document;
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  globalThis.document = {
    createElement() {
      return { getContext() {
        painted.add(this);
        return { fillRect() {}, beginPath() {}, ellipse() {}, fill() {} };
      } };
    },
  };
  const scene = new THREE.Scene();
  const reserve = (x, z, r) => (Math.abs(x) > 100 - r && Math.abs(z) < 90 + r)
    || (Math.abs(x) < 97 && Math.abs(z) < 17 + r);
  const world = createWorld(scene, reserve, 15.3, { paintTerrain: false });
  assert.equal(painted.has(world.ground.material.map.image), false);
  assert.equal(world.ground.material.map.colorSpace, THREE.SRGBColorSpace);
  const trees = world.scenery.filter(mesh => mesh.material.map);
  assert.ok(painted.has(trees[0].material.map.image));
  assert.equal(new Set(trees.map(mesh => mesh.geometry)).size, 3);
  assert.equal(new Set(trees.map(mesh => mesh.material)).size, 1);
  assert.ok(trees.every(mesh => mesh.castShadow && mesh.receiveShadow && mesh.frustumCulled));
  const count = batches => batches.reduce((n, mesh) => n + mesh.count, 0);
  assert.equal(count(trees), 1088, 'retain the full seeded Frontier forest');

  const camera = new THREE.OrthographicCamera(-50, 50, 16, -16, .1, 250);
  camera.position.set(0, 74, 63);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const visible = count(trees.filter(mesh => frustum.intersectsObject(mesh)));
  assert.ok(visible > 0 && visible < count(trees) / 2, 'the bridge view skips most forest instances');
});
