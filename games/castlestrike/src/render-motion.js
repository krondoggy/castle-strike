import { ABILITY_RULES, UNIT_MAP } from './data.js';

// The simulation advances at 10 Hz. Render one step behind it so each display
// frame can interpolate two known positions without predicting combat outcomes.
export const SIMULATION_STEP = .1;
export const clamp01 = value => Math.max(0, Math.min(1, value));
export const ease = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const angleBetween = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// The approaches descend over the last 80 cm. Legacy maps have a shorter crown.
export const bridgeHeight = (x, z, bridgeZ = 9.3, bridgeX = 6.7) => .28 * (1 - ease((Math.abs(x) - (bridgeX - .8)) / .8)) * (1 - ease((Math.abs(z) - (bridgeZ - .3)) / .5));

const snapshot = unit => ({ ...unit });
// Deployed troops can retain the roster ID of their formation slot.
export const isPreview = unit => unit.rosterId === 'plan' || unit.id?.startsWith('preview:');
const heading = unit => Number.isFinite(unit.heading) ? unit.heading : unit.team === 'player' ? Math.PI / 2 : -Math.PI / 2;
const contactHeight = unit => unit?.flying || UNIT_MAP[unit?.unitId]?.role === 'flying' ? 5.5 : 1.5;

// Missiles leave from the bow, the hand or the head of the staff, measured
// forward and up from the shooter's feet at the moment of release.
const muzzles={archer:[1.35,1.95],headhunter:[1.1,2.1],shaman:[1.6,1.7],mage:[1.7,1.7],priest:[1.7,1.7],
  necromancer:[1.7,1.7],banshee:[.9,1.9],grunt:[.95,1.2],cryptfiend:[1.1,1.2],
  gryphon:[1.5,4.1],wyvern:[1.5,4.1],frostwyrm:[1.6,4.1],
  ballista:[1.6,1.9],demolisher:[.6,3.2],graveengine:[0,2.4]};
for (const [rig, ids] of Object.entries({archer:['aurelia','linnet','astrid'],headhunter:['razka','skadi'],
  shaman:['varka'],mage:['nyxara','ilyra'],priest:['cael','lucan','mira'],banshee:['vesper']}))
  for (const id of ids) muzzles[id] = muzzles[rig];
// Everything in the arrow family sticks except spinning axes, boulders and drumbeats.
const lodges=id=>!!id&&!['razka','drummer','engineer','cryptfiend','wyvern','hatchet','hurler'].includes(id);
// A body falls, bounces and lies still before the ground mark replaces it.
export const fallTime=1.3;
const lodging=.3; // seconds an arrow stays in whatever it struck
export function launchPoint(unit, tx, tz) {
  const def = UNIT_MAP[unit?.unitId];
  const point = !unit?.siegeKit && (muzzles[def?.id] || muzzles[def?.rig]);
  if (!point) return null;
  const dx = tx - unit.x, dz = tz - unit.z, distance = Math.hypot(dx, dz);
  if (!distance) return null;
  // Never start past the target when a fight closes to arm's length.
  const reach = Math.min(point[0], distance * .4) / distance;
  return { x: unit.x + dx * reach, z: unit.z + dz * reach, y: point[1] };
}

// Advance a critically damped turn analytically. Feeding the target yaw straight
// to the spring avoids first waiting for a linear blend of two simulation poses.
export function faceToward(record, target, dt, rate, snap = false) {
  if (snap || record.facing === undefined) {
    record.facing = target;
    record.yawSpeed = 0;
  } else if (dt > 0) {
    const angle = target - record.facing;
    const gap = Math.atan2(Math.sin(angle), Math.cos(angle));
    const v = record.yawSpeed || 0;
    const decay = Math.exp(-rate * dt), correction = rate * gap - v;
    const left = (gap + correction * dt) * decay;
    if (left * gap <= 0 || Math.abs(left) < .00001) {
      record.facing += gap;
      record.yawSpeed = 0;
    } else {
      record.facing += gap - left;
      record.yawSpeed = (v + correction * rate * dt) * decay;
    }
  }
  // Keep a visible but bounded lead for the eyes, shoulders and mounts.
  return record.yawSpeed / (10 + Math.abs(record.yawSpeed));
}

// The previous velocity is known at the near end of the next step. Blend
// it into the new direction without predicting a position past the far end.
// Limit tight turns and give an about-face a planted pivot.
function segment(r, next, tick) {
  const prev = r.previous, cur = r.current;
  const span = tick - r.tick, last = r.tick - r.previousTick;
  const dx = next.x - cur.x, dz = next.z - cur.z;
  const size = Math.hypot(dx, dz);
  r.jump = size > Math.max(3, (next.speed || 3) * Math.max(span,.1) * 3);
  r.bendX = r.bendZ = r.brake = 0;
  if (r.jump || !size || span > .15 || span < 1e-6 || isPreview(next)) return;
  if (cur.action === 'walk' && last > 1e-6 && last < .15) {
    const vx = (cur.x-prev.x) * span/last, vz = (cur.z-prev.z) * span/last;
    const along = vx*dx + vz*dz;
    const cap = along > 0 ? Math.min(1, size*1.25 / Math.hypot(vx,vz)) : 0;
    r.bendX = cap*vx - dx;
    r.bendZ = cap*vz - dz;
  } else if (cur.action !== 'walk' && next.action === 'walk') {
    r.bendX = -dx;
    r.bendZ = -dz;
  }
  if (cur.action === 'walk' && next.action !== 'walk') r.brake = 1;
}

// Different fighters load their weapons at different rates. The two halves
// have fixed endpoints, so even simultaneous blows land on the damage tick.
function swing(pose, time, beat) {
  if (time <= pose.releaseAt) {
    const t = clamp01((time-pose.startedAt) / Math.max(.001,pose.releaseAt-pose.startedAt));
    return .44 * (t + beat*t*(1-t)*.49);
  }
  const t = clamp01((time-pose.releaseAt) / Math.max(.001,pose.recoveryAt-pose.releaseAt));
  return .44 + .56 * (t + (.34-.27*beat)*t*(1-t));
}

// Direct Strike's fighters take around .4 s from the first move to the hit.
// Our blows are released sooner, so borrow the rest from the cooldown.
function lead(windup, busy) {
  return Math.max(windup, Math.min(.42, windup + busy * .3));
}

// A ward timing out and the tiny ticks of ongoing poison aren't blows.
// Read the actual loss so armor, promotions and shields affect the reaction.
function observeHit(record, unit, tick) {
  const old = record.displayed;
  record.displayed = unit;
  if (!old) return;
  const hurt = Math.max(0, old.hp - unit.hp);
  const struck = unit.hitFlash > 0 && unit.hitFlash >= (old.hitFlash || 0);
  const absorbed = struck ? Math.max(0, (old.shield || 0) - (unit.shield || 0)) : 0;
  if (hurt + absorbed < 2) return;
  record.hitAt = tick;
  record.impact = {
    at:tick, front:1, side:0, blocked:absorbed > 0 && !hurt,
    force:.58 + ease((hurt + absorbed) / Math.max(1, (unit.maxHp || old.hp) * .22)),
  };
}

// In local space the rig faces +Z and carries its shield on the left.
// Sample the incoming direction just once at contact, even if the attacker
// turns, moves or dies during the defender's recovery.
function incoming(effect, source, target, remaining) {
  if (!target?.motion || !source || source === target) return;
  const hit = target.motion.fall || target.motion.impact;
  const impact = effect.phase === 'impact';
  if (impact) {
    if (!hit || hit.directed || Math.abs(hit.at - effect.startedAt) > .05) return;
  } else if (target.hp <= 0 || remaining > .18 || target.stunTime > 0 ||
      !(effect.phase === 'windup' && effect.semanticKind === 'melee' ||
        effect.phase === 'release' && (effect.semanticKind === 'arrow' || effect.semanticKind === 'bolt'))) return;
  const dx = source.x - target.x, dz = source.z - target.z;
  const length = Math.hypot(dx, dz);
  if (!length) return;
  const sin = Math.sin(target.heading), cos = Math.cos(target.heading);
  const front = (dx * sin + dz * cos) / length;
  if (impact) {
    hit.front = front;
    hit.side = (dx * cos - dz * sin) / length;
    hit.directed = true;
  } else if (front > 0) {
    target.motion.guard = Math.max(target.motion.guard || 0, ease(front) * ease(1 - remaining / .18));
  }
}

/** Presentation-only snapshots: never retain a mutable simulation unit. */
export class BattleMotion {
  constructor() { this.units = new Map(); this.structures = new Map(); this.effects = new Map(); this.time = 0; this.lastTick = 0; this.state = null; }

  // Online replicas have no fractional simulation time. Play confirmed
  // movement at display cadence, retaining about 30 ms for delivery jitter.
  // The relay alternates three- and four-tick replies. Adjust gently instead
  // of starting each reply at a different speed or predicting past its end.
  _onlineClock(tick, interval, dt, reset) {
    if (reset) {
      this.confirmed = tick;
      this.playbackRate = 1;
      return tick;
    }
    if (tick > this.confirmed) {
      this.confirmed = tick;
      const excess = tick - this.time - interval - .03;
      this.playbackRate = Math.max(.8, Math.min(1.25, 1 + excess * 2));
    }
    return Math.min(tick, this.time + Math.max(0, dt) * this.playbackRate);
  }

  sample(state, visible, dt = 0) {
    let tick = Number.isFinite(state.time) ? state.time : 0;
    const preparation = state.status === 'preparation';
    this.authoritative = state.version >= 3;
    this.ended = ['victory','defeat'].includes(state.status);
    const reset = this.state !== state || tick < this.lastTick - 1e-6 || tick - this.lastTick > .5 || preparation !== this.preparation;
    if (reset) { this.units.clear(); this.structures.clear(); this.effects.clear(); }
    const previousTime = this.time;
    const clock = preparation ? (reset ? 0 : this.time) + Math.max(0, Math.min(dt, .1))
      : this.ended ? Math.min(tick + 1.6, (reset ? tick - SIMULATION_STEP : this.time) + Math.max(0,Math.min(dt,.1)))
      : state.syncInterval ? this._onlineClock(tick, state.syncInterval, dt, reset)
      : Math.max(0, tick + Math.max(0, Math.min(state.accumulator || 0, SIMULATION_STEP)) - SIMULATION_STEP);
    this.time = state.paused && !reset ? this.time : clock;
    if (state.syncInterval && tick > this.lastTick && this.time + 1e-8 < this.lastTick && !reset) {
      // A reply came early. Finish the displayed segment before replacing its
      // snapshots, including actors who die in the new reply.
      tick = this.lastTick;
      visible = [];
      for (const record of this.units.values()) if (record.deathAt === null) visible.push(record.current);
    }
    const delta = reset ? 0 : Math.max(0, Math.min(.2, this.time - previousTime));
    const seen = new Set(), result = [];
    for (const source of visible) {
      seen.add(source.id);
      let record = this.units.get(source.id);
      if (!record || record.current.unitId !== source.unitId || record.current.siegeKit !== source.siegeKit || record.deathAt !== null) {
        record = { previous: snapshot(source), current: snapshot(source), previousTick: tick, tick, attackAt: -Infinity, hitAt: -Infinity, bornAt: reset || isPreview(source) ? -Infinity : this.authoritative ? tick : this.time, deathAt: null,
          bendX:0, bendZ:0, brake:0, travel:0, ready:0, readyUntil:-Infinity };
        this.units.set(source.id, record);
      } else if (tick > record.tick + 1e-6 || preparation) {
        if(source.siegeKit==='tower'&&source.unloaded&&!record.current.unloaded)record.unloadAt=tick;
        if ((source.attacks || 0) > (record.current.attacks || 0)) record.attackAt = tick - SIMULATION_STEP;
        segment(record, source, tick);
        record.previous = record.current; record.previousTick = record.tick;
        record.current = snapshot(source); record.tick = tick;
      }
      if (this.time + 1e-8 >= record.bornAt) result.push(this._unit(record, source, delta, preparation));
    }
    for (const [id, record] of this.units) {
      if (seen.has(id)) continue;
      if (isPreview(record.current) || preparation || reset) { this.units.delete(id); continue; }
      if (record.deathAt === null) record.deathAt = this.authoritative ? tick : tick - SIMULATION_STEP;
      if (this.time - record.deathAt >= fallTime + .1) { this.units.delete(id); continue; }
      const dead = this.time + 1e-8 >= record.deathAt;
      if (dead && !record.fall) {
        record.fall = { at:record.deathAt, front:1, side:0 };
        // Keep the final facing while the body falls, even if the unit was
        // in the middle of a change of direction when the blow landed.
        record.finalHeading = record.facing;
      }
      result.push(this._unit(record, { ...record.current, hp: dead ? 0 : record.current.hp, action: dead ? 'dead' : record.current.action }, delta, false));
    }
    const structures = (state.structures || []).map(source => {
      let record = this.structures.get(source.id);
      if (!record) { record = { previous: snapshot(source), current: snapshot(source), tick }; this.structures.set(source.id, record); }
      else if (tick > record.tick + 1e-6) { record.previous = record.current; record.previousTick = record.tick; record.current = snapshot(source); record.tick = tick; }
      else if (source.tier !== record.current.tier || source.reinforced !== record.current.reinforced ||
        source.archers !== record.current.archers || source.specialized !== record.current.specialized ||
        source.battery !== record.current.battery) {
        // Commands can buy defenses on a paused simulation tick. Keep
        // combat and door interpolation on their original timeline.
        for (const key of ['previous','current']) {
          const old = record[key];
          const hp = old.hp > 0 ? old.hp + source.maxHp - old.maxHp : old.hp;
          record[key] = { ...old, hp, maxHp:source.maxHp, tier:source.tier, reinforced:source.reinforced,
            archers:source.archers, specialized:source.specialized, battery:source.battery };
        }
      }
      const shown = this.authoritative && this.time + 1e-8 < record.tick ? record.previous : record.current;
      // A destroyed gate falls outward from its last real position. Its
      // cleared simulation opening is not a friendly march animation.
      if (source.kind !== 'gate' || record.current.hp <= 0 || record.previous.open === record.current.open) return shown;
      const amount = clamp01((this.time - record.previousTick) / (record.tick - record.previousTick));
      return { ...shown, open: lerp(record.previous.open, record.current.open, amount) };
    });
    const displayed = new Map([...result, ...structures].map(unit => [unit.id, unit]));
    for (const u of result) {
      if (!u.targetId || u.range > 3 || u.hp <= 0) continue;
      const target = displayed.get(u.targetId);
      if (!target || target.kind) continue;
      const dx = u.x - target.x, dz = u.z - target.z;
      if (dx*dx + dz*dz < 4) u.motion.tight = ease((2 - Math.hypot(dx,dz)) / .9);
    }
    for (const effect of state.effects || []) {
      if (!this.effects.has(effect.id)) {
        // The engine owns contact timing. Renderer and sound share this clock;
        // adding another cosmetic delay would separate a hit from its damage.
        const source = displayed.get(effect.sourceId || effect.sourceUnitId), target = displayed.get(effect.targetId || effect.targetUnitId);
        const sourceY = source?.kind === 'gate' && effect.semanticKind === 'arrow' ? 3.1 : contactHeight(source);
        const launch = effect.phase === 'release' && ['arrow','bolt','siege'].includes(effect.semanticKind) && source?.unitId
          ? launchPoint(source, effect.tx ?? effect.x, effect.tz ?? effect.z) : null;
        this.effects.set(effect.id, { ...effect, ...(launch && { x:launch.x, z:launch.z }), sourceY:launch?.y ?? sourceY, sourceX:source?.x, sourceZ:source?.z,
          attackIndex:source?.motion?.attackIndex ?? source?.attacks, targetY: contactHeight(target),
          startedAt: Number.isFinite(effect.startedAt) ? effect.startedAt : tick - ((effect.maxLife || 1) - effect.life) });
      } else {
        // Homing visuals may follow their original target, never a new target.
        const cached = this.effects.get(effect.id);
        cached.tx = effect.tx; cached.tz = effect.tz;
      }
    }
    const effects = [];
    for (const [id, effect] of this.effects) {
      if (effect.phase === 'release' && ['arrow', 'bolt'].includes(effect.semanticKind)) {
        const target = displayed.get(effect.targetId || effect.targetUnitId);
        // The impact point on a full-width gate is set by the firing unit's file.
        if (target && target.kind !== 'gate') { effect.tx = target.x; effect.tz = target.z; effect.targetY = contactHeight(target); }
      }
      const elapsed = this.time - effect.startedAt;
      if (elapsed >= (effect.maxLife || 1)) {
        // An arrow that found its mark stays lodged for a moment and moves
        // with the target. The damage has already landed on its own tick.
        const stuck = (elapsed - (effect.maxLife || 1)) / lodging;
        const victim = effect.phase === 'release' && lodges(effect.unitId) && effect.semanticKind === 'arrow' && displayed.get(effect.targetId);
        if (victim && stuck < 1) effects.push({ ...effect, life:.001, stuck });
        else this.effects.delete(id);
        continue;
      }
      if (elapsed < 0) continue;
      effects.push({ ...effect, life: (effect.maxLife || 1) - elapsed });
      // Match ability gestures to the frame where combat actually emits the
      // effect. Use only the displayed copy, never the simulation unit.
      const actor = displayed.get(effect.sourceId);
      if (effect.phase !== 'ability') incoming(effect, actor, displayed.get(effect.targetId), effect.maxLife - elapsed);
      if (effect.phase === 'ability' && actor?.motion && actor.hp > 0 && !actor.stunTime) {
        const kind = effect.semanticKind;
        const special = (kind === 'heal' && ['priest', 'paladin'].includes(actor.unitId))
          || (kind === 'revive' && ['skeleton','necromancer'].includes(actor.unitId))
          || (kind === 'rally' && actor.unitId === 'shaman')
          || (kind === 'stun' && actor.unitId === 'tauren' && actor.id === effect.targetId)
          || (kind === 'bolt' && actor.unitId === 'deathknight' && actor.id === effect.targetId);
        if (special) actor.motion.ability = elapsed / effect.maxLife;
      }
    }
    this.state = state; this.lastTick = tick; this.preparation = preparation;
    return { units: result, structures, effects, time: this.time, delta, reset };
  }

  _unit(record, source, delta, preparation) {
    const span = record.tick - record.previousTick;
    const alpha = preparation || span <= 1e-6 ? 1 : clamp01((this.time - record.previousTick) / span);
    const a = record.previous, b = record.current;
    const teleported = record.jump;
    const blend = teleported ? 1 : alpha;
    const curve = blend * (1-blend);
    const bend = curve * (1-blend), path = blend + record.brake * curve * blend;
    const x=lerp(a.x,b.x,path)+record.bendX*bend, z=lerp(a.z,b.z,path)+record.bendZ*bend;
    const distance=teleported || !delta || record.x===undefined ? 0 : Math.hypot(x-record.x,z-record.z);
    record.x=x; record.z=z; record.travel+=distance;
    // Complete the preceding turn up to the boundary even if a display
    // frame overlaps the next simulation tick. This works at 30 and 120 Hz.
    const response = b.action==='attack'?44:30;
    const dt = Math.max(0, Math.min(delta, this.time - record.previousTick));
    if (dt < delta && !teleported && !preparation)
      faceToward(record, heading(a), delta-dt, a.action==='attack'?44:30);
    const turn = faceToward(record, heading(b), dt, response, teleported || preparation);
    const attackDuration = Math.max(.4, Math.min(.72, (b.attackSpeed || 1.2) * .65));
    const waiting = this.authoritative && this.time + 1e-8 < record.tick;
    const discrete = waiting ? a : source;
    // The next tick can contain a second blow before the display reaches
    // the first. Advance the reaction only when its health change is visible.
    const shown = waiting ? a : b;
    if (record.displayed !== shown) observeHit(record, shown, waiting ? record.previousTick : record.tick);
    const prior = this.time + 1e-8 < record.tick && (!b.attackPose || b.attackPose.startedAt > this.time + 1e-8);
    const pose = prior ? a.attackPose : b.attackPose;
    const poseTick = prior ? record.previousTick : record.tick;
    const attackIndex = Math.max(1, ((prior?a:b).attacks || 0) + Number(!!pose && poseTick + 1e-8 < pose.releaseAt));
    let attack = (this.time - record.attackAt) / attackDuration;
    if (this.authoritative) {
      attack = Infinity;
      if (pose && pose.startedAt !== record.pose?.startedAt) {
        record.pose = pose;
        record.windup = pose.releaseAt - pose.startedAt;
        // Carry on from a raised weapon instead of starting over.
        record.carry = record.raised > 0 && this.time < pose.releaseAt ? { at:this.time, from:record.raised } : null;
      }
      if (pose && !(discrete.stunTime > 0) && this.time >= pose.startedAt && this.time < pose.recoveryAt) {
        if (record.swingNumber !== attackIndex) {
          record.swingNumber = attackIndex;
          // Stable per fighter across saves, including a reappearing model.
          let seed = attackIndex;
          for (let i=0;i<b.id.length;i++) seed = Math.imul(seed,31) + b.id.charCodeAt(i);
          record.beat = Math.imul(seed, 0x9e3779b1) / 0x80000000;
        }
        const { carry } = record;
        attack = carry && this.time < pose.releaseAt
          ? lerp(carry.from, .44, clamp01((this.time - carry.at) / (pose.releaseAt - carry.at)))
          : swing(pose, this.time, record.beat);
        record.raised = 0;
      } else {
        // A fighter already in a melee raises the weapon while the last of
        // the cooldown runs out. Only the pose starts early. If the target
        // falls first, the arm comes back down.
        const waits = record.windup > 0 && discrete.action === 'attack' && !(discrete.stunTime > 0) && discrete.hp > 0 && !this.ended;
        const release = (discrete.nextAttackAt ?? Infinity) + record.windup;
        const start = release - lead(record.windup, record.pose ? record.pose.recoveryAt - record.pose.startedAt : 0);
        if (waits && this.time > start && this.time < release && (!record.pose || start >= record.pose.recoveryAt - 1e-8)) {
          attack = Math.min(.25, swing({ startedAt:start, releaseAt:release, recoveryAt:release }, this.time, 0));
          record.raisedFor = ((waiting ? a : b).attacks || 0) + 1;
        } else if (record.raised > 0) attack = record.raised - delta * 1.1;
        if (!(attack > 0)) attack = Infinity;
        record.raised = attack < .44 ? attack : 0;
      }
    }
    // The same rig progress drives workshop actions in both renderers.
    // Keep the ramp down briefly while the landing party pours out.
    if(discrete.siegeKit==='tower'&&record.unloadAt!==undefined){
      const t=this.time-record.unloadAt;
      if(t>=0&&t<1.3)attack=t<.2?.22+t*1.1:t<.8?.44:.44+(t-.8)*1.12;
    }else if(discrete.siegeKit==='crew'&&discrete.repairAt!==undefined){
      const t=this.time-discrete.repairAt;
      if(t>=0&&t<.75)attack=t/.75;
    }
    const hit = this.time + 1e-8 >= record.hitAt ? clamp01(1 - (this.time - record.hitAt) / .26) : 0;
    // Stay on guard through the space between attacks. Lower equipment
    // smoothly when the target goes down or the formation moves on.
    const active = !this.ended && !preparation && !discrete.stunTime && discrete.hp>0 && source.action!=='dead';
    if (active && (discrete.action==='attack' || attack<1 || hit>0))
      record.readyUntil = this.time + .55;
    const guarding = active && this.time < record.readyUntil;
    record.ready = lerp(record.ready, guarding ? 1 : 0, 1-Math.exp(-delta*(guarding?19:8)));
    // Keep the first charge pose through contact, when the engine consumes it.
    const runUp = discrete.chargeDistance > 0 && (!discrete.chargeUsed || (discrete.attacks === 1 && attack >= .44 && attack < 1))
      ? ABILITY_RULES[UNIT_MAP[discrete.unitId]?.abilityId]?.minDistance : 0;
    return {
      ...source, hp: source.action === 'dead' ? 0 : discrete.hp,
      shield: discrete.shield, poisonTime: discrete.poisonTime, curseTime: discrete.curseTime,
      slowTime: discrete.slowTime, stunTime: discrete.stunTime, rootTime: discrete.rootTime,
      hasteTime: discrete.hasteTime, rallyTime: discrete.rallyTime, armorBreakTime: discrete.armorBreakTime,
      armorBreak: discrete.armorBreak,
      x, z, heading:record.finalHeading ?? record.facing,
      motion: {
        delta, distance, travel:record.travel, turn, ready:record.ready, attackIndex:record.raised > 0 ? record.raisedFor : attackIndex,
        walk: this.ended ? 0 : lerp(a.action === 'walk' ? 1 : 0, b.action === 'walk' ? 1 : 0, ease(alpha)),
        speed: span > 1e-6 && !teleported ? Math.hypot(b.x - a.x, b.z - a.z) / span : b.speed || 2,
        attack,
        hit, impact:hit ? record.impact : undefined, fall:record.fall,
        charge:runUp && !discrete.stunTime ? ease(discrete.chargeDistance / runUp) : 0,
        death: record.deathAt === null ? 0 : clamp01((this.time - record.deathAt) / fallTime),
        spawn: ease((this.time - record.bornAt) / .22),
      },
    };
  }
}

// The grip reaches full extension at .44. The torso starts driving earlier,
// and a separate follow-through carries the mass past contact before settling.
export function attackPose(progress) {
  if (!(progress>0 && progress<1)) return { windup:0, strike:0, strength:0, drive:0, follow:0 };
  const release=ease((progress-.265)/.175);
  const windup=ease(progress/.255)*(1-release);
  // Stay in the blow for a beat, so its weight reads before the recovery.
  const strike=release*(1-ease((progress-.53)/.42));
  const drive=ease((progress-.17)/.235)*(1-ease((progress-.53)/.38));
  const follow=ease((progress-.405)/.15)*(1-ease((progress-.555)/.395));
  return { windup, strike, strength:windup+strike, drive, follow };
}
