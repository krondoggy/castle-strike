import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleMotion, attackPose, angleBetween } from '../src/render-motion.js';
import { createUnitModel, animateUnit } from '../src/unit-models.js';
import { UNIT_MAP } from '../src/data.js';
import { WarField } from '../skirmish/theatre.js';

const makeUnit = (extra = {}) => ({ id: 'u1', unitId: 'footman', team: 'player', x: 0, z: 0, hp: 390, maxHp: 390, action: 'walk', speed: 3, attackSpeed: 1.2, attacks: 0, heading: Math.PI / 2, ...extra });
const makeState = () => ({ status: 'playing', time: 0, accumulator: 0, paused: false, units: [makeUnit()], effects: [] });
const sample = (motion, state, dt = 1 / 60) => motion.sample(state, state.units, dt);

test('authoritative contact updates unit and structure health on the same visual clock', () => {
  const state = { ...makeState(), version: 3, structures: [{ id: 'tower', hp: 100, x: 8, z: 0 }] }, motion = new BattleMotion();
  sample(motion, state);
  state.time = .1; state.units[0].hp = 370; state.structures[0].hp = 0;
  state.effects = [{ id: 'impact', phase: 'impact', semanticKind: 'arrow', startedAt: .1, life: .3, maxLife: .3 }];
  let frame = sample(motion, state);
  assert.equal(frame.units[0].hp, 390); assert.equal(frame.structures[0].hp, 100); assert.equal(frame.effects.length, 0);
  state.accumulator = .1; frame = sample(motion, state);
  assert.equal(frame.units[0].hp, 370); assert.equal(frame.structures[0].hp, 0); assert.equal(frame.effects[0].phase, 'impact');
});

test('ordinary missiles visually follow their committed moving target while siege keeps its ground aim', () => {
  const state = { ...makeState(), version: 3 }, motion = new BattleMotion();
  state.units.push(makeUnit({ id: 'victim', team: 'enemy', x: 8, flying: true }));
  state.effects = ['arrow','siege'].map(kind => ({ id: kind, semanticKind: kind, phase: 'release', sourceId: 'u1', targetId: 'victim', startedAt: 0, life: 1, maxLife: 1, x: 0, z: 0, tx: 8, tz: 0 }));
  sample(motion, state); state.time = .1; state.accumulator = .05; state.units[1].z = .2;
  const before = JSON.stringify(state), frame = sample(motion, state);
  assert.equal(frame.effects.find(e => e.id === 'arrow').tz, frame.units[1].z);
  assert.equal(frame.effects.find(e => e.id === 'arrow').targetY, 5.5);
  assert.equal(frame.effects.find(e => e.id === 'siege').tz, 0);
  assert.equal(JSON.stringify(state), before, 'Presentation does not modify committed gameplay aims');
});

test('terminal attacks finish their visible impact and a canceled pose does not persist on a frozen tick', () => {
  const state = { ...makeState(), version: 3 }, motion = new BattleMotion();
  state.units[0].attackPose = { startedAt: 0, releaseAt: .3, recoveryAt: .6 }; sample(motion,state);
  state.time = .1; state.units[0].attackPose = null; state.status = 'victory';
  state.effects = [{ id: 'final', semanticKind: 'collapse', phase: 'impact', startedAt: .1, life: .8, maxLife: .8 }];
  let frame; for (let i=0;i<12;i++) frame=sample(motion,state,.02);
  assert.ok(frame.time > .1); assert.ok(frame.effects.some(e=>e.id==='final'));
  assert.equal(frame.units[0].motion.attack, Infinity);
});

test('60 Hz positions progress smoothly between fixed 10 Hz simulation ticks at every game speed', () => {
  for (const speed of [1, 1.5, 2, 3]) {
    const state = makeState(), motion = new BattleMotion(), displayed = [], snapped = [];
    sample(motion, state);
    for (let frame = 0; frame < 120; frame++) {
      state.accumulator += speed / 60;
      while (state.accumulator + 1e-8 >= .1) { state.accumulator -= .1; state.time += .1; state.units[0].x += .3; }
      state.accumulator = Math.max(0, state.accumulator);
      const before = JSON.stringify(state), visual = sample(motion, state, speed / 60);
      assert.equal(JSON.stringify(state), before, 'Rendering never mutates simulation');
      displayed.push(visual.units[0].x); snapped.push(state.units[0].x);
    }
    const steps = values => values.slice(16).map((value, i) => value - values[i + 15]);
    const smoothSteps = steps(displayed), oldSteps = steps(snapped);
    assert.ok(smoothSteps.every(step => Math.abs(step - 3 * speed / 60) < 1e-8), `Steady per-frame velocity at ${speed}x`);
    assert.ok(Math.max(...smoothSteps) < Math.max(...oldSteps) * .51, `Smaller frame jumps at ${speed}x`);
  }
});

test('headings interpolate across the shortest arc, and teleports never streak across the map', () => {
  assert.ok(Math.abs(angleBetween(Math.PI - .1, -Math.PI + .1, .5) - Math.PI) < 1e-8);
  const state = makeState(), motion = new BattleMotion(); sample(motion, state);
  state.time = .1; state.accumulator = .05; state.units[0].x = 40;
  assert.equal(sample(motion, state).units[0].x, 40);
});

test('low frame rates remain smooth when accelerated play advances multiple simulation ticks in one frame', () => {
  for (const fps of [25, 30]) for (const speed of [1, 2, 3]) {
    const state = makeState(), motion = new BattleMotion(); sample(motion, state);
    let previous = 0;
    for (let frame = 0; frame < 90; frame++) {
      state.accumulator += speed / fps;
      while (state.accumulator + 1e-8 >= .1) { state.accumulator -= .1; state.time += .1; state.units[0].x += .3; }
      state.accumulator = Math.max(0, state.accumulator);
      const x = sample(motion, state, speed / fps).units[0].x;
      if (frame > 10) assert.ok(Math.abs(x - previous - 3 * speed / fps) < 1e-8, `${fps} fps, ${speed}x remains uniform`);
      previous = x;
    }
  }
});

test('pause freezes positions, limb phase, attacks and projectiles; resume continues without a leap', () => {
  const state = makeState(), motion = new BattleMotion(); sample(motion, state);
  state.time = .1; state.units[0].x = .3; state.units[0].attacks = 1;
  state.effects = [{ id: 'e1', type: 'arrow', x: 0, z: 0, tx: 10, tz: 0, life: .45, maxLife: .45 }]; sample(motion, state);
  state.time = .2; state.accumulator = .05; state.units[0].x = .6; state.effects[0].life = .35;
  const moving = sample(motion, state), object = createUnitModel('footman'); animateUnit(object, moving.units[0], moving.time);
  state.paused = true;
  const before = { x: moving.units[0].x, attack: moving.units[0].motion.attack, life: moving.effects[0].life, limb: object.userData.limbs.legL.rotation.x };
  for (let i = 0; i < 60; i++) {
    const paused = sample(motion, state, 0); animateUnit(object, paused.units[0], paused.time);
    assert.deepEqual({ x: paused.units[0].x, attack: paused.units[0].motion.attack, life: paused.effects[0].life, limb: object.userData.limbs.legL.rotation.x }, before);
  }
  state.paused = false; state.accumulator += 1 / 60;
  assert.ok(Math.abs(sample(motion, state).units[0].x - before.x - .05) < 1e-8);
});

test('projectiles move between ticks and finish their flight after simulation effect removal', () => {
  const state = makeState(), motion = new BattleMotion(); sample(motion, state);
  state.time = .1;
  state.effects = [{ id: 'e1', type: 'magic', x: 0, z: 0, tx: 10, tz: 0, life: .45, maxLife: .45 }]; sample(motion, state);
  state.time = .3; state.accumulator = .01;
  const a = sample(motion, state).effects[0];
  state.accumulator = .06;
  const b = sample(motion, state).effects[0];
  assert.ok(Math.abs(a.life - b.life - .05) < 1e-8);
  state.time = .6; state.accumulator = 0; state.effects = [];
  assert.equal(sample(motion, state).effects.length, 1, 'Visual flight completes instead of disappearing at a fixed tick');
  state.time = .7;
  assert.equal(sample(motion, state).effects.length, 0);
});

test('attacks have distinct continuous windup, strike, and recovery poses', () => {
  assert.ok(attackPose(.2).windup > 0 && attackPose(.2).strike === 0);
  assert.ok(attackPose(.4).strike > .8);
  assert.ok(attackPose(.75).strike < attackPose(.5).strike);
  for (const seam of [0, .26, .44, 1]) {
    const a = attackPose(seam - 1e-7), b = attackPose(seam + 1e-7);
    assert.ok(Math.abs(a.windup - b.windup) < 1e-4 && Math.abs(a.strike - b.strike) < 1e-4);
  }
});

test('casualties fall smoothly and are eventually removed; previews never become corpses', () => {
  const state = makeState(), motion = new BattleMotion(); sample(motion, state);
  state.time = .1; state.units = [];
  const start = sample(motion, state).units[0];
  assert.equal(start.action, 'dead'); assert.equal(start.motion.death, 0);
  state.time = .5;
  assert.ok(sample(motion, state).units[0].motion.death > .2);
  for (state.time = .9; state.time < 1.3; state.time += .4) sample(motion, state);
  state.time = 1.3;
  assert.ok(sample(motion, state).units[0].motion.death > .85);
  state.time = 1.7;
  assert.equal(sample(motion, state).units.length, 0);
  state.status = 'preparation'; state.units = [makeUnit({ id: 'preview:player:r1', rosterId: 'r1' })]; sample(motion, state);
  state.units = [];
  assert.equal(sample(motion, state).units.length, 0);
});

test('new matches, save restores, backward time and large scripted advances reset visual history', () => {
  const state = makeState(), motion = new BattleMotion(); sample(motion, state);
  state.time = .1; state.units[0].x = .3; sample(motion, state);
  state.time = 20; state.units[0].x = 30;
  assert.equal(sample(motion, state).units[0].x, 30);
  state.time = 0; state.units[0].x = -30;
  assert.equal(sample(motion, state).units[0].x, -30);
  const restored = structuredClone(state); restored.units[0].x = -10;
  assert.equal(sample(motion, restored).units[0].x, -10);
});

test('every unit model produces finite articulated walk, attack, idle and death poses', () => {
  for (const spec of Object.values(UNIT_MAP)) {
    const object = createUnitModel(spec.model);
    for (const progress of [Infinity, 0, .15, .3, .44, .8, 1]) {
      for (const death of [0, .3, 1]) {
        animateUnit(object, { ...makeUnit(), motion: { delta: 1 / 60, walk: death ? 0 : .8, speed: spec.speed, attack: progress, hit: .4, death, spawn: 1 } }, 2.5);
        object.traverse(part => assert.ok([...part.position, part.rotation.x, part.rotation.y, part.rotation.z, ...part.scale].every(Number.isFinite), `${spec.id} has a valid pose`));
      }
    }
  }
});

test('a planted foot stays level and fixed in the world at different marching speeds', () => {
  for (const id of ['footman','tauren','ghoul','knight','nightcat']) {
    const root=createUnitModel(id),data=root.userData;
    data.phase=0;
    const foot=data.limbs.bootL||data.limbs.footLB;
    let plant,raised=false,pushed=false;
    for (let frame=0;frame<50;frame++) {
      const distance=frame===0?0:frame<10?.016:.035;
      root.position.z+=distance;
      animateUnit(root,{motion:{distance,delta:1/60,walk:1,speed:2,attack:Infinity,death:0,spawn:1,hit:0}},frame/60);
      root.updateMatrixWorld(true);
      const matrix=foot.matrixWorld.elements;
      if(data.pushOff===foot){
        assert.ok(!pushed,id+' emits only one puff per push-off');
        pushed=true;
      }
      if (data.stridePhase<Math.PI) {
        plant??=matrix[14];
        assert.ok(Math.abs(matrix[14]-plant)<1e-6,id+' stance does not slide');
        assert.ok(Math.abs(matrix[13]/data.baseScale-.145)<1e-6,id+' touches the ground');
        assert.ok(Math.abs(matrix[5]/data.baseScale-1)<1e-6,id+' sole stays flat');
      } else if(matrix[13]/data.baseScale>.29)raised=true;
    }
    assert.ok(raised,id+' lifts the returning foot');
    assert.ok(pushed,id+' signals the end of stance');
  }
});

test('turning eases through the wrap, pauses in place and skips teleports',()=>{
  const state=makeState(),motion=new BattleMotion(),unit=state.units[0];
  unit.heading=Math.PI-.4;
  sample(motion,state);
  state.time=.1; state.accumulator=.05; unit.heading=-Math.PI+.4; unit.x=.3;
  const midway=sample(motion,state).units[0];
  assert.ok(midway.heading>Math.PI-.4&&midway.heading<Math.PI);
  assert.ok(midway.motion.turn>0);
  assert.ok(Math.abs(midway.motion.distance-.15)<1e-7);
  state.paused=true;
  const paused=sample(motion,state).units[0];
  assert.equal(paused.heading,midway.heading);
  assert.equal(paused.motion.distance,0);
  state.paused=false;state.time=.2;unit.x=77;unit.heading=0;
  const jumped=sample(motion,state).units[0];
  assert.equal(jumped.motion.distance,0);
  assert.equal(jumped.heading,0);
});

test('deployed roster troops finish falling when their formation previews disappear',()=>{
  const state=makeState(),motion=new BattleMotion();
  state.units=[makeUnit({rosterId:'r1'}),makeUnit({rosterId:'r1',id:'preview:player:r1'}),makeUnit({rosterId:'plan',id:'plan-0-1'})];
  sample(motion,state);
  state.units=[];state.time=.2;
  const frame=sample(motion,state);
  assert.deepEqual(frame.units.map(u=>u.id),['u1']);
  assert.equal(frame.units[0].action,'dead');
});

test('tracking follows the approaching front continuously and ignores camp previews',()=>{
  const field=Object.assign(Object.create(WarField.prototype),{
    width:40,center:{x:0},fallback:true,following:true,
  });
  const state={units:[makeUnit({x:100,rosterId:'plan'}),makeUnit({x:0}),makeUnit({x:20.01,team:'enemy'})]};
  field.track(state,1);
  const before=field.center.x;
  state.units[2].x=19.99;
  field.track(state,1);
  assert.ok(before>3 && before<10);
  assert.ok(Math.abs(field.center.x-before)<.03);
  state.units.splice(1,1);state.units[1].x=90;
  const previous=field.center.x;
  field.track(state,1/60);
  assert.ok(field.center.x-previous<2,'losing the front rank eases into a pan');
});

test('the camera eases into its flight and settles on a moving destination at different frame rates',()=>{
  for(const fps of [25,60,120]){
    const field=Object.assign(Object.create(WarField.prototype),{
      width:260,center:{x:-99,z:0,set(x,y,z){this.x=x;this.z=z;}},
      fallback:true,cameraTarget:{x:0,z:0,width:40},
    });
    for(let i=1;i<=Math.ceil(fps*.36);i++){
      field.cameraTarget.x=2*i/fps;
      field.fly(1/fps);
      if(i===1)assert.ok(field.center.x<-97);
    }
    assert.equal(field.cameraTarget,null);
    assert.equal(field.width,40);
    assert.ok(Math.abs(field.center.x-2*Math.ceil(fps*.36)/fps)<1e-6);
  }
});

function pose(id, attack = Infinity, overrides = {}) {
  const model=createUnitModel(id);
  model.userData.phase=0;
  const motion={attack,delta:0,speed:3,spawn:1,walk:0,hit:0,death:0,...overrides};
  animateUnit(model,{unitId:id,motion},0);
  model.updateMatrixWorld(true);
  return model.userData.limbs;
}

test('equipment and limbs inherit joint motion, while units sharing geometry pose independently',()=>{
  const walking=pose('footman',Infinity,{walk:1}),rest=pose('footman');
  assert.equal(walking.handL.parent,walking.elbowL);
  assert.equal(walking.elbowL.parent,walking.armL);
  assert.equal(walking.plume.parent,walking.head);
  assert.equal(walking.shinR.parent,walking.legR);
  assert.equal(walking.body.geometry,rest.body.geometry);
  assert.notEqual(walking.shinL,rest.shinL);
  assert.notDeepEqual(walking.legL.matrixWorld.elements,rest.legL.matrixWorld.elements);
  assert.ok(pose('footman',.44).armR.rotation.x < -1.5);
  assert.ok(pose('footman',.26).armR.rotation.x > .35);
});

test('bowstring draws before contact, projectile detaches at release and ammunition reloads',()=>{
  assert.ok(pose('archer',.26).upperString.scale.y>1.12);
  for(const [id,part] of [['archer','arrow'],['headhunter','dart'],['ballista','ammo'],['demolisher','ammo']]){
    assert.ok(pose(id,.43)[part].visible);
    assert.equal(pose(id,.44)[part].visible,false);
    assert.ok(pose(id)[part].visible);
  }
  assert.ok(pose('headhunter',.44).handR.visible);
  assert.ok(pose('demolisher',.44).weapon.rotation.x>1.5);
  assert.ok(pose('ballista',.44).weapon.position.z<0);
  assert.ok(pose('graveengine',.44).weapon.scale.x<1);
});

test('mounted, eight-legged, hovering and flying rigs use independent joints',()=>{
  for(const id of ['knight','raider','deathknight']){
    const rider=pose(id,Infinity,{walk:1});
    assert.equal(rider.body.parent,rider.horse);
    assert.equal(rider.beast.parent,rider.horse);
    assert.notEqual(rider.hoofRF.rotation.x,rider.hoofRB.rotation.x);
    assert.equal(rider.hockLF.parent,rider.hoofLF);
  }
  const spider=pose('cryptfiend',Infinity,{walk:1});
  assert.equal(Object.keys(spider).filter(name=>name.startsWith('tip')).length,8);
  assert.notEqual(spider.legL1.rotation.y,spider.legL2.rotation.y);
  assert.equal(pose('banshee').legR,undefined);
  for(const id of ['gryphon','wyvern','frostwyrm']){
    const flying=pose(id,.26);
    assert.equal(flying.fanL.parent,flying.wingL);
    assert.equal(flying.wingL.rotation.z,-flying.wingR.rotation.z);
    assert.notEqual(flying.fanR.rotation.z,flying.wingR.rotation.z);
    assert.ok(pose(id,.44).head.position.z>flying.head.position.z);
  }
});

test('revival and spell gestures use the displayed event clock without changing the combat state',()=>{
  for(const [id,kind] of [['skeleton','revive'],['necromancer','revive'],['shaman','rally'],['tauren','stun'],['priest','heal'],['deathknight','bolt']]){
    const state={...makeState(),version:3,units:[makeUnit({unitId:id})]},motion=new BattleMotion();
    sample(motion,state);
    state.time=.1;
    state.effects=[{id:'ability',phase:'ability',sourceId:'u1',targetId:'u1',semanticKind:kind,startedAt:.1,maxLife:.8,life:.8}];
    assert.equal(sample(motion,state).units[0].motion.ability,undefined);
    state.time=.5;state.accumulator=.1;
    const before=JSON.stringify(state),frame=sample(motion,state);
    assert.ok(Math.abs(frame.units[0].motion.ability-.5)<1e-6);
    const cast=pose(id,Infinity,{ability:.5});
    assert.notDeepEqual(cast.armL.matrixWorld.elements,pose(id).armL.matrixWorld.elements);
    assert.equal(JSON.stringify(state),before);
  }
});
