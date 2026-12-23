import { ABILITY_RULES, UNIT_MAP } from './data.js';

// The simulation advances at 10 Hz. Render one step behind it so each display
// frame can interpolate two known positions without predicting combat outcomes.
export const SIMULATION_STEP = .1;
export const clamp01 = value => Math.max(0, Math.min(1, value));
export const ease = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const angleBetween = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export const bridgeHeight = (x, z, bridgeZ = 9.3) => .28 * (1 - ease((Math.abs(x) - 5.9) / .8)) * (1 - ease((Math.abs(z) - (bridgeZ - .3)) / .5));

const snapshot = unit => ({ ...unit });
// Deployed troops can retain the roster ID of their formation slot.
export const isPreview = unit => unit.rosterId === 'plan' || unit.id?.startsWith('preview:');
const heading = unit => Number.isFinite(unit.heading) ? unit.heading : unit.team === 'player' ? Math.PI / 2 : -Math.PI / 2;
const contactHeight = unit => unit?.flying || UNIT_MAP[unit?.unitId]?.role === 'flying' ? 5.5 : 1.5;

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
  if (!target?.motion || !source || target.hp <= 0 || source === target) return;
  const hit = target.motion.impact;
  const impact = effect.phase === 'impact';
  if (impact) {
    if (!hit || hit.directed || Math.abs(hit.at - effect.startedAt) > .05) return;
  } else if (remaining > .18 || target.stunTime > 0 ||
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
      if (!record || record.current.unitId !== source.unitId || record.deathAt !== null) {
        record = { previous: snapshot(source), current: snapshot(source), previousTick: tick, tick, attackAt: -Infinity, hitAt: -Infinity, bornAt: reset || isPreview(source) ? -Infinity : this.authoritative ? tick : this.time, deathAt: null };
        this.units.set(source.id, record);
      } else if (tick > record.tick + 1e-6 || preparation) {
        if ((source.attacks || 0) > (record.current.attacks || 0)) record.attackAt = tick - SIMULATION_STEP;
        record.previous = record.current; record.previousTick = record.tick;
        record.current = snapshot(source); record.tick = tick;
      }
      if (this.time + 1e-8 >= record.bornAt) result.push(this._unit(record, source, delta, preparation));
    }
    for (const [id, record] of this.units) {
      if (seen.has(id)) continue;
      if (isPreview(record.current) || preparation || reset) { this.units.delete(id); continue; }
      if (record.deathAt === null) record.deathAt = this.authoritative ? tick : tick - SIMULATION_STEP;
      if (this.time - record.deathAt >= .85) { this.units.delete(id); continue; }
      const dead = this.time + 1e-8 >= record.deathAt;
      result.push(this._unit(record, { ...record.current, hp: dead ? 0 : record.current.hp, action: dead ? 'dead' : record.current.action }, delta, false));
    }
    const structures = (state.structures || []).map(source => {
      let record = this.structures.get(source.id);
      if (!record) { record = { previous: snapshot(source), current: snapshot(source), tick }; this.structures.set(source.id, record); }
      else if (tick > record.tick + 1e-6) { record.previous = record.current; record.current = snapshot(source); record.tick = tick; }
      return this.authoritative && this.time + 1e-8 < record.tick ? record.previous : record.current;
    });
    const displayed = new Map([...result, ...structures].map(unit => [unit.id, unit]));
    for (const effect of state.effects || []) {
      if (!this.effects.has(effect.id)) {
        // The engine owns contact timing. Renderer and sound share this clock;
        // adding another cosmetic delay would separate a hit from its damage.
        const source = displayed.get(effect.sourceId || effect.sourceUnitId), target = displayed.get(effect.targetId || effect.targetUnitId);
        this.effects.set(effect.id, { ...effect, sourceY: contactHeight(source), targetY: contactHeight(target), startedAt: Number.isFinite(effect.startedAt) ? effect.startedAt : tick - ((effect.maxLife || 1) - effect.life) });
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
        if (target) { effect.tx = target.x; effect.tz = target.z; effect.targetY = contactHeight(target); }
      }
      const elapsed = this.time - effect.startedAt;
      if (elapsed >= (effect.maxLife || 1)) { this.effects.delete(id); continue; }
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
    const teleported = Math.hypot(b.x - a.x, b.z - a.z) > Math.max(3, (b.speed || 3) * Math.max(span, .1) * 3);
    const blend = teleported ? 1 : alpha;
    const x=lerp(a.x,b.x,blend), z=lerp(a.z,b.z,blend);
    const distance=teleported || !delta || record.x===undefined ? 0 : Math.hypot(x-record.x,z-record.z);
    record.x=x; record.z=z;
    // Dampen abrupt path corrections on the shortest arc. The remaining
    // yaw gives the head a lead and banks the body into the turn.
    const aim=angleBetween(heading(a),heading(b),blend);
    if (teleported || preparation || record.facing===undefined) record.facing=aim;
    const response=b.action==='attack'?22:12;
    record.facing=angleBetween(record.facing,aim,1-Math.exp(-response*delta));
    const turn=Math.sin(aim-record.facing);
    const attackDuration = Math.max(.4, Math.min(.72, (b.attackSpeed || 1.2) * .65));
    const waiting = this.authoritative && this.time + 1e-8 < record.tick;
    const discrete = waiting ? a : source;
    // The next tick can contain a second blow before the display reaches
    // the first. Advance the reaction only when its health change is visible.
    const shown = waiting ? a : b;
    if (record.displayed !== shown) observeHit(record, shown, waiting ? record.previousTick : record.tick);
    const pose = this.time + 1e-8 < record.tick ? (b.attackPose || a.attackPose) : b.attackPose;
    let attack = (this.time - record.attackAt) / attackDuration;
    if (this.authoritative) {
      attack = Infinity;
      if (pose && !(discrete.stunTime > 0) && this.time >= pose.startedAt && this.time < pose.recoveryAt) {
        // The strike peak coincides with the engine's release/contact instant.
        attack = this.time <= pose.releaseAt
          ? (this.time - pose.startedAt) / Math.max(.001, pose.releaseAt - pose.startedAt) * .44
          : .44 + (this.time - pose.releaseAt) / Math.max(.001, pose.recoveryAt - pose.releaseAt) * .56;
      }
    }
    const hit = this.time + 1e-8 >= record.hitAt ? clamp01(1 - (this.time - record.hitAt) / .26) : 0;
    // Keep the first charge pose through contact, when the engine consumes it.
    const runUp = discrete.chargeDistance > 0 && (!discrete.chargeUsed || (discrete.attacks === 1 && attack >= .44 && attack < 1))
      ? ABILITY_RULES[UNIT_MAP[discrete.unitId]?.abilityId]?.minDistance : 0;
    return {
      ...source, hp: source.action === 'dead' ? 0 : discrete.hp,
      shield: discrete.shield, poisonTime: discrete.poisonTime, curseTime: discrete.curseTime,
      slowTime: discrete.slowTime, stunTime: discrete.stunTime, rootTime: discrete.rootTime,
      hasteTime: discrete.hasteTime, rallyTime: discrete.rallyTime, armorBreakTime: discrete.armorBreakTime,
      armorBreak: discrete.armorBreak,
      x, z, heading:record.facing,
      motion: {
        delta, distance, turn, walk: this.ended ? 0 : lerp(a.action === 'walk' ? 1 : 0, b.action === 'walk' ? 1 : 0, alpha),
        speed: span > 1e-6 && !teleported ? Math.hypot(b.x - a.x, b.z - a.z) / span : b.speed || 2,
        attack,
        hit, impact:hit ? record.impact : undefined,
        charge:runUp && !discrete.stunTime ? ease(discrete.chargeDistance / runUp) : 0,
        death: record.deathAt === null ? 0 : clamp01((this.time - record.deathAt) / .72),
        spawn: ease((this.time - record.bornAt) / .22),
      },
    };
  }
}

// The grip reaches full extension at .44. The torso starts driving earlier,
// and a separate follow-through carries the mass past contact before settling.
export function attackPose(progress) {
  if (!(progress>0 && progress<1)) return { windup:0, strike:0, strength:0, drive:0, follow:0 };
  const release=ease((progress-.24)/.2);
  const windup=ease(progress/.24)*(1-release);
  const strike=release*(1-ease((progress-.44)/.56));
  const drive=ease((progress-.18)/.24)*(1-ease((progress-.44)/.46));
  const follow=ease((progress-.44)/.13)*(1-ease((progress-.57)/.36));
  return { windup, strike, strength:windup+strike, drive, follow };
}
