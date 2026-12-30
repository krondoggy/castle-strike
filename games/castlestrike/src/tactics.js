import { FIELD_RULES } from './field-rules.js';
import { UNIT_MAP, ABILITY_RULES } from './data.js';
import { DIRECT_MAP, damageRatio, underDirect } from './direct-units.js';
import { gateFronts, behindWall, stopAtGate, gateDamage } from './gates.js';

// Default geometry for the duel and campaign. Team battles supply their own widths.
export const TACTICAL_LIMITS = Object.freeze({ bridgeX: 6.4, bridgeZ: 9.3, battlefieldZ: 14, vision: 20, meleeSlots: 6 });
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const forward = unit => unit.team === 'player' ? 1 : -1;
const def = unit => UNIT_MAP[unit.unitId] || unit;
const airborne = unit => def(unit).role === 'flying';
const melee = unit => !unit.kind && (unit.range ?? def(unit).range ?? 1.6) <= 3;
const flanker = unit => !!def(unit).targeting?.flanker;
const interceptRadius = unit => ABILITY_RULES[def(unit).abilityId]?.interceptRadius || 0;
const backliner = unit => !unit.kind && !airborne(unit) && !melee(unit);
const living = unit => unit && unit.hp > 0;
export const bodyRadius = unit => unit.kind ? unit.kind === 'castle' ? 3 : 1.2 : def(unit).role === 'siege' ? .66 : def(unit).role === 'cavalry' || ['tauren', 'abomination'].includes(unit.unitId) ? .57 : .46;
const legal = (unit, target) => living(target) && target.team !== unit.team && (!airborne(target) || def(unit).canHitAir);
const bucketKey = (x, z) => ((x + 64) << 8) | (z + 64);
const compareIds = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const commitmentDuration = unit => { let hash = 0; for (let i = 0; i < unit.id.length; i++) hash = (hash * 31 + unit.id.charCodeAt(i)) | 0; return .65 + (Math.abs(hash) % 5) * .08; };

export const getAttackReach = (unit, target) => (unit.range ?? def(unit).range ?? 1.6) + (target.kind ? target.kind === 'castle' ? 3 : 1.2 : .45);

const crossesBody = (point, start, end, radius) => {
  const dx = end.x - start.x, dz = end.z - start.z;
  const t = clamp(((point.x - start.x) * dx + (point.z - start.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return (point.x - start.x - dx * t) ** 2 + (point.z - start.z - dz * t) ** 2 < radius * radius;
};

function constrain(point, unit, { limitX = 49, field = TACTICAL_LIMITS, fronts } = {}) {
  const result = { x: clamp(point.x, -limitX, limitX), z: clamp(point.z, -field.battlefieldZ, field.battlefieldZ) };
  if (fronts?.[unit.team]) result.x = stopAtGate(result.x, fronts[unit.team], bodyRadius(unit));
  if (!airborne(unit) && Math.abs(result.x) < (field.bridgeX ?? TACTICAL_LIMITS.bridgeX) + bodyRadius(unit)) result.z = clamp(result.z, -field.bridgeZ + bodyRadius(unit), field.bridgeZ - bodyRadius(unit));
  return result;
}

const armorOf = (target, direct) => target.kind ? 'fortified' : (direct ? DIRECT_MAP[target.unitId] : def(target)).armorType || 'medium';
function estimateDamage(attack, target, direct) {
  return Math.max(0, attack.damage || 0) * damageRatio(direct, attack.attackType, armorOf(target, direct)) / (1 + Math.max(0, target.armor || 0) * .055);
}

/** Build once before choosing/moving units. Position snapshots make steering
 * independent of which team's mutable unit array the engine processes first. */
export function buildTacticalContext(state, limitX = 49, field = TACTICAL_LIMITS, escalationAt) {
  const units = state.units.filter(living), structures = (state.structures || []).filter(living);
  const fronts = gateFronts(structures);
  const positions = new Map(), intents = new Map(), byId = new Map();
  const reservations = new Map(), engagementRanks = new Map(), enemyNear = new Map(), clusterSizes = new Map(), buckets = new Map();
  const meleeTeams = { player: [], enemy: [] }, engagementCounts = new Map();
  for (const unit of [...units, ...structures]) {
    positions.set(unit.id, { x: unit.x, z: unit.z });
    byId.set(unit.id, unit);
    // A wall spans every file. Do not also treat its midpoint as a round
    // obstacle, which would divert friendly formations into adjacent rows.
    if (unit.kind === 'gate') continue;
    if (!unit.kind) intents.set(unit.id, { targetId: unit.targetId, committed: (unit.targetCommitUntil || 0) > state.time });
    const key = bucketKey(Math.floor(unit.x / 4), Math.floor(unit.z / 4));
    if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(unit);
    if (melee(unit)) {
      meleeTeams[unit.team].push(unit);
      if (unit.targetId) engagementCounts.set(unit.targetId, (engagementCounts.get(unit.targetId) || 0) + 1);
    }
  }
  for (const attack of [...(state.pendingAttacks || []), ...(state.projectiles || [])]) {
    const target = byId.get(attack.targetId);
    if (!target) continue;
    const damage = target.kind === 'gate' ? gateDamage(attack.damage, def(attack).role === 'siege' || attack.attackType === 'siege', state.time, target, attack.siegeKit, escalationAt) :
      estimateDamage(attack, target, underDirect(state));
    reservations.set(target.id, (reservations.get(target.id) || 0) + damage);
  }
  return { state, limitX, field, fronts, time: state.time || 0, units, structures, positions, intents, byId, reservations, engagementRanks, engagementCounts, enemyNear, clusterSizes, buckets, meleeTeams, moved: new Map() };
}

function nearby(context, point, radius) {
  const result = [], minX = Math.floor((point.x - radius) / 4), maxX = Math.floor((point.x + radius) / 4), minZ = Math.floor((point.z - radius) / 4), maxZ = Math.floor((point.z + radius) / 4);
  for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
    const bucket = context.buckets.get(bucketKey(x, z)); if (bucket) result.push(...bucket);
  }
  return result;
}

function engagementRank(unit, target, context) {
  if (!context.engagementRanks.has(target.id)) {
    const point = context.positions.get(target.id) || target;
    // Compute distance and commitment once per attacker. A dense front can
    // have dozens of candidates for each target every simulation tick.
    const attackers = [];
    const crowded = context.field.rowSpacing && context.engagementCounts.get(target.id) > (target.kind ? 12 : TACTICAL_LIMITS.meleeSlots);
    for (const other of context.meleeTeams[target.team === 'player' ? 'enemy' : 'player']) {
      if (!legal(other, target)) continue;
      const p = context.positions.get(other.id);
      if (Math.abs(p.x - point.x) >= 16 || Math.abs(p.z - point.z) >= 16) continue;
      const distance = dist(p, point);
      if (distance >= 16) continue;
      const intent = context.intents.get(other.id);
      // A distant recruit with an older ID must not claim a place at the
      // front while someone already in striking distance waits behind it.
      const committed = intent.targetId === target.id && intent.committed;
      const engaged = committed && (!crowded || distance <= getAttackReach(other, target));
      attackers.push({ id: other.id, distance: engaged ? -1 : distance, z: engaged ? 0 : p.z });
    }
    attackers.sort((a, b) => a.distance - b.distance || a.z - b.z || compareIds(a, b));
    const ranks = new Map();
    for (let i = 0; i < attackers.length; i++) ranks.set(attackers[i].id, i);
    context.engagementRanks.set(target.id, ranks);
  }
  return context.engagementRanks.get(target.id).get(unit.id) || 0;
}

export function hasEngagementSlot(unit, target, context) {
  return target.kind === 'gate' || !melee(unit) || engagementRank(unit, target, context) < (target.kind ? 12 : TACTICAL_LIMITS.meleeSlots);
}

function screensBetween(unit, target, context) {
  const start = context.positions.get(unit.id) || unit, end = context.positions.get(target.id) || target;
  const dx = end.x - start.x, dz = end.z - start.z;
  const lengthSq = dx * dx + dz * dz || 1;
  return context.meleeTeams[target.team].filter(other => {
    if (other.id === target.id || airborne(other)) return false;
    const p = context.positions.get(other.id), x = p.x - start.x, z = p.z - start.z;
    const t = (x * dx + z * dz) / lengthSq;
    if (t <= .08 || t >= .92) return false;
    const radius = interceptRadius(other) || 1.55;
    return (x - dx * t) ** 2 + (z - dz * t) ** 2 < radius * radius;
  });
}

// Choose one nearby charge from the pre-move snapshot. A guard never pulls
// the whole line toward a distant ally. Cache for retargeting and movement.
function guardPost(unit, context) {
  if (unit.tactic !== 'hold' && unit.tactic !== 'escort') return;
  const posts = context.guardPosts ??= new Map();
  if (posts.has(unit.id)) return posts.get(unit.id);
  const p = context.positions.get(unit.id), escort = unit.tactic === 'escort';
  let best, cost = Infinity;
  for (const ally of nearby(context, p, 10)) {
    if (ally.team !== unit.team || ally === unit || ally.kind || !living(ally)) continue;
    const role = def(ally).role;
    if (escort ? role !== 'siege' && role !== 'support' : !backliner(ally)) continue;
    const q = context.positions.get(ally.id), dx = q.x - p.x, dz = q.z - p.z;
    const d = dx * dx + dz * dz;
    if (d > 100) continue;
    const value = d + dz * dz * .5 + (ally.commander === unit.commander ? 0 : 6);
    if (value < cost || value === cost && compareIds(ally, best) < 0) {
      best = ally;
      cost = value;
    }
  }
  posts.set(unit.id, best);
  return best;
}

function scoreTarget(unit, target, context, charge) {
  const spec = def(unit), targetSpec = def(target), p = context.positions.get(unit.id), q = context.positions.get(target.id) || target;
  const distance = target.kind === 'gate' ? Math.abs(p.x - q.x) : dist(p, q), reach = getAttackReach(unit, target);
  if (spec.role === 'siege' && !context.enemyNear.has(unit.id)) context.enemyNear.set(unit.id, nearby(context, p, 4).some(other => !other.kind && other.team !== unit.team && !airborne(other) && dist(p, context.positions.get(other.id)) < 4));
  const enemyNear = context.enemyNear.get(unit.id);
  let score = distance * .8;
  // On a wide front, two targets a row apart can be almost equidistant.
  // Favor the assigned file while closing, but let counters, contact and
  // open shots win. A survivor pulled off course can still defend itself.
  if (context.field.rowSpacing && !unit.summonedBy && !target.kind && distance > reach) {
    const drift = Math.abs(q.z - unit.rankZ);
    const cross = Math.abs(q.z - p.z);
    score += Math.min(8, drift * .35 + cross * .65) * (flanker(unit) || unit.tactic === 'flank' ? .45 : 1);
  }
  if (distance <= reach) score -= 1.2;
  if (target.kind) {
    score += 8;
    if (spec.targeting?.structureHunter && !enemyNear && distance <= reach + 3) score -= 13;
    // Only commit to a structure on the final approach. A distant castle
    // must not lure a ram past the entire enemy army.
    if (unit.tactic === 'siege' && distance <= reach + 4) score -= distance <= reach ? 26 : 17;
  } else {
    if (charge) {
      const protectedPoint = context.positions.get(charge.id);
      const gap = dist(q, protectedPoint);
      if (gap < 6) score -= 3 + (6 - gap) * 1.65;
      if (context.intents.get(target.id)?.targetId === charge.id && gap <= getAttackReach(target, charge) + 2)
        score -= 7;
    }
    if (unit.tactic === 'aggressive') {
      const health = (target.hp + (target.shield || 0)) / (target.maxHp || targetSpec.hp || target.hp);
      score -= 11 * Math.max(0, 1 - health) + (health <= .3 ? 3 : 0);
    }
    if (spec.canHitAir && spec.targeting?.antiAir && targetSpec.role === 'flying') score -= 7;
    const direct = underDirect(context.state);
    // Everyone leans toward the armor their attack is good against.
    if (direct) score -= 3 * (damageRatio(true, DIRECT_MAP[unit.unitId]?.attackType, armorOf(target, true)) - 1);
    if (!direct && spec.targeting?.antiArmor && targetSpec.armorType === 'heavy') score -= 5.5;
    if (spec.targeting?.heroHunter && targetSpec.hero) score -= 2.5;
    if (!direct && airborne(unit) && spec.attackType === 'magic' && targetSpec.armorType === 'heavy') score -= 3;
    if (airborne(unit) && targetSpec.role === 'siege') score -= 3;
    if (!direct && spec.attackType === 'piercing' && targetSpec.armorType === 'light') score -= 1.8;
    if (interceptRadius(unit) && targetSpec.role === 'cavalry') score -= 5;
    if (unit.tactic === 'flank' && backliner(target)) {
      score -= 9;
    } else if (flanker(unit) && ['support', 'ranged', 'magic', 'siege'].includes(targetSpec.role)) {
      score -= 5.5;
      const screens = screensBetween(unit, target, context);
      score += screens.reduce((sum, screen) => sum + (interceptRadius(screen) ? 5 : 2.2), 0);
      // Raid exposed artillery and repair crews. A proper infantry screen
      // or a melee engine still deserves the usual target priorities.
      if (context.state.muster?.strongholds && !screens.length && targetSpec.role === 'siege' && !melee(target))
        score -= target.siegeKit === 'trebuchet' || target.siegeKit === 'crew' ? 9 : 6;
    }
    // A unit already in contact must address that screen before chasing prey.
    if (melee(unit) && melee(target) && distance <= reach + .25) score -= 8;
    if (spec.targeting?.clusterHunter && !enemyNear) {
      if (!context.clusterSizes.has(target.id)) context.clusterSizes.set(target.id, nearby(context, q, 2.8).filter(other => !other.kind && other.team === target.team && !airborne(other) && dist(q, context.positions.get(other.id)) <= 2.8).length);
      const cluster = context.clusterSizes.get(target.id) || 1;
      score -= Math.min(8, (cluster - 1) * 2.5);
    }
    if (targetSpec.role === 'cavalry' && ['frontline', 'hero'].includes(spec.role)) {
      const threatened = nearby(context, q, 5).some(ally => ally.team === unit.team && backliner(ally) && dist(q, context.positions.get(ally.id)) < 5);
      if (threatened) score -= 3.5;
    }
  }
  if (melee(unit) && target.kind !== 'gate') {
    const count = context.engagementCounts.get(target.id) || 0, slots = target.kind ? 12 : TACTICAL_LIMITS.meleeSlots;
    if (unit.targetId !== target.id && count >= slots) score += 8 + (count - slots) * 1.2;
    // Prefer an uncovered opponent to joining a crowd. Count last tick's
    // other attackers so neither team benefits from processing order.
    if (context.field.rowSpacing && !target.kind && distance > reach) {
      const others = count - Number(unit.targetId === target.id);
      score += clamp(others - 1, 0, 3) * 2;
    }
  }
  const reserved = context.reservations.get(target.id) || 0;
  if (reserved >= target.hp + (target.shield || 0)) score += 5;
  return score;
}

/** Role priorities have finite reach and a switching threshold. A valuable
 * back-line target never grants passage through a physical enemy screen. */
export function chooseTacticalTarget(unit, candidates, context) {
  const here = context.positions.get(unit.id) || unit;
  const gate = context.fronts[unit.team];
  // Acquire at the shorter field scale, always far enough to use a siege
  // weapon or a range upgrade. Old matches retain their 20 m sight radius.
  const vision = context.state?.muster?.fieldV2
    ? Math.max(FIELD_RULES.acquisition,(unit.range || 0)+.45) : TACTICAL_LIMITS.vision;
  let committed = context.byId.get(unit.targetId);
  if (committed && behindWall(committed, gate)) committed = null;
  if ((unit.targetCommitUntil || 0) > context.time && legal(unit, committed) && (committed.kind || dist(here, context.positions.get(committed.id)) <= vision + 2) && (context.reservations.get(committed.id) || 0) < committed.hp + (committed.shield || 0)) return committed;
  // Keep only the best and current choices. Preserve the z, forward x, id
  // tie-breaks without allocating and sorting scores for every fighter.
  let best, bestPoint, current, bestScore = Infinity, currentScore;
  const charge = guardPost(unit, context);
  for (const target of candidates) {
    if (!legal(unit, target) || behindWall(target, gate)) continue;
    const point = context.positions.get(target.id) || target;
    if (!target.kind) {
      const dx = Math.abs(here.x - point.x);
      // Opposing wings can be more than a sight radius apart laterally.
      if (dx > vision ||
        (!(context.field.rowSpacing && dx <= 6) && dist(here, point) > vision)) continue;
    }
    const score = scoreTarget(unit, target, context, charge);
    if (target.id === unit.targetId) { current = target; currentScore = score; }
    if (!best || (score - bestScore || point.z - bestPoint.z ||
        (point.x - bestPoint.x) * forward(unit) || compareIds(target, best)) < 0) {
      best = target; bestPoint = point; bestScore = score;
    }
  }
  if (!best) {
    // A cleared lane marches toward the nearest legal opponent. Distance
    // ties retain roster order, as in the original stable sort.
    let nearest = Infinity;
    for (const target of candidates) if (legal(unit, target) && !behindWall(target, gate)) {
      const d = dist(here, context.positions.get(target.id) || target);
      if (d < nearest) { nearest = d; best = target; }
    }
    if (!best) { unit.targetId = null; return null; }
  }
  const alreadyLethal = current && (context.reservations.get(current.id) || 0) >= current.hp + (current.shield || 0);
  if (current && currentScore <= bestScore + (alreadyLethal ? .3 : (unit.targetCommitUntil || 0) > context.time ? 5 : 1.4)) best = current;
  if (unit.targetId !== best.id) {
    unit.targetId = best.id; unit.targetCommitUntil = context.time + commitmentDuration(unit);
    unit.flankSide = Math.sign(unit.z) || Math.sign(best.z) || 1;
  } else if ((unit.targetCommitUntil || 0) <= context.time) unit.targetCommitUntil = context.time + commitmentDuration(unit);
  return best;
}

function bridgeWaypoint(unit, destination, field) {
  if (airborne(unit)) return destination;
  const edge = (field.bridgeX ?? TACTICAL_LIMITS.bridgeX) + bodyRadius(unit) + .18, safeZ = field.bridgeZ - bodyRadius(unit) - .15;
  if (unit.x < -edge && destination.x > -edge && (Math.abs(unit.z) > safeZ || Math.abs(destination.z) > safeZ)) {
    if (Math.abs(unit.z) > safeZ + .05) return { x: -edge - .12, z: clamp(unit.z, -safeZ, safeZ) };
    return { x: Math.min(destination.x, edge + .12), z: clamp(destination.z, -safeZ, safeZ) };
  }
  if (unit.x > edge && destination.x < edge && (Math.abs(unit.z) > safeZ || Math.abs(destination.z) > safeZ)) {
    if (Math.abs(unit.z) > safeZ + .05) return { x: edge + .12, z: clamp(unit.z, -safeZ, safeZ) };
    return { x: Math.max(destination.x, -edge - .12), z: clamp(destination.z, -safeZ, safeZ) };
  }
  // A short march waypoint can still be on this half of the bridge. Route
  // toward the intended exit even before the unit crosses the midpoint.
  if (Math.abs(unit.x) <= edge && Math.abs(destination.z) > safeZ) return { x: destination.x < unit.x ? -edge - .2 : edge + .2, z: clamp(destination.z, -safeZ, safeZ) };
  return destination;
}

function meleeDestination(unit, target, context) {
  const point = context.positions.get(target.id) || target, rank = engagementRank(unit, target, context);
  const slots = target.kind ? 12 : TACTICAL_LIMITS.meleeSlots, row = Math.floor(rank / slots);
  // Spread the first six attackers over the facing semicircle; additional
  // troops wait just outside weapon reach instead of stacking inside victims.
  const angles = [0, -.5, .5, -1, 1, 1.48], offset = target.kind ? (rank % slots - 5.5) * .24 : angles[rank % slots];
  const radius = Math.max(bodyRadius(unit) + bodyRadius(target) + .08, getAttackReach(unit, target) - .16) + row * 1.25;
  const base = Math.atan2(unit.x - point.x, unit.z - point.z);
  // Approach from the open side instead of routing through the scrum.
  const fromWing = context.field.rowSpacing && !target.kind &&
    Math.abs(point.z - unit.rankZ) > context.field.rowSpacing * 1.5;
  const angle = fromWing ? base :
    (flanker(unit) || unit.tactic === 'flank' ? base : -forward(unit) * Math.PI / 2) + offset * forward(unit);
  return { x: point.x + Math.sin(angle) * radius, z: point.z + Math.cos(angle) * radius };
}

function sweepBlocker(unit, end, context, neighbors, dt, nearest = false) {
  const start = context.positions.get(unit.id) || unit, radius = bodyRadius(unit), air = airborne(unit);
  let blocker, gap = Infinity;
  for (const other of neighbors) {
    if (other.id === unit.id || !living(other) || airborne(other) !== air) continue;
    const p = context.positions.get(other.id) || other, separation = radius + bodyRadius(other);
    if (p.x < Math.min(start.x, end.x) - separation || p.x > Math.max(start.x, end.x) + separation || p.z < Math.min(start.z, end.z) - separation || p.z > Math.max(start.z, end.z) + separation) continue;
    // In a tight column the front rank advances during this same step.
    // Check the closing distance, even when the rear rank is catching up.
    const step=context.march?.get(unit.id),otherStep=context.march?.get(other.id);
    let relativeEnd=end;
    if(step&&otherStep&&unit.team===other.team&&unit.commander===other.commander&&unit.age===other.age&&
      Math.abs(otherStep.z-p.z)<.00001&&!(other.slowTime>0||other.stunTime>0||other.rootTime>0)){
      const dx=otherStep.x-p.x;
      relativeEnd={x:end.x-Math.sign(dx)*Math.min(Math.abs(dx),otherStep.pace*dt),z:end.z};
    }
    if (crossesBody(p, start, relativeEnd, separation - .015)) {
      // Spawn overlaps can escape but cannot move deeper through another body.
      const startDistance = dist(start, p);
      if (startDistance < separation && dist(relativeEnd, p) > startDistance + 1e-5) continue;
      if (!nearest) return other;
      const clearance = startDistance - separation;
      if (clearance < gap || clearance === gap && compareIds(other, blocker) < 0) {
        blocker = other;
        gap = clearance;
      }
    }
  }
  return blocker;
}

// Find the nearest opening in the rank ahead. Circling just one ally
// steers into the pocket between two shoulders and then back out again.
// Expand only the connected span of blocked files, leaving real gaps open.
function passingLane(unit, blocker, start, context, neighbors) {
  const p = context.positions.get(blocker.id), radius = bodyRadius(unit), air = airborne(unit);
  const width = radius + bodyRadius(blocker);
  let closest = blocker, distance = Math.abs(start.z - p.z);
  let lo = p.z - width, hi = p.z + width;
  const spans = [];
  for (const other of neighbors) {
    if (other === unit || other === blocker || !living(other) || airborne(other) !== air) continue;
    const q = context.positions.get(other.id), r = radius + bodyRadius(other);
    if (Math.abs(q.x - p.x) >= r || (q.x - start.x) * forward(unit) <= 0) continue;
    spans.push({ lo: q.z - r, hi: q.z + r });
    // Hand off to the next shoulder while following a long moving line.
    const lateral = Math.abs(q.z - start.z);
    if (other.team === unit.team && !other.kind &&
        (lateral < distance || lateral === distance && compareIds(other, closest) < 0)) {
      closest = other; distance = lateral;
    }
  }
  let changed;
  do {
    changed = false;
    for (const span of spans) {
      if (span.lo >= hi || span.hi <= lo) continue;
      if (span.lo < lo) { lo = span.lo; changed = true; }
      if (span.hi > hi) { hi = span.hi; changed = true; }
    }
  } while (changed);
  const edge = !air && Math.abs(p.x) < (context.field.bridgeX ?? TACTICAL_LIMITS.bridgeX) + radius
    ? context.field.bridgeZ - radius : context.field.battlefieldZ;
  let side = unit.passing?.side || Math.sign(start.z - (lo + hi) / 2) || unit.flankSide || Math.sign(start.z) || 1;
  if (hi > edge && lo >= -edge) side = -1;
  if (lo < -edge && hi <= edge) side = 1;
  const remaining = side > 0 ? hi - start.z : start.z - lo;
  return { side, turn: Math.max(0, width - remaining), closest };
}

function passAlly(unit, blocker, start, travel, context, neighbors, dt) {
  const dir = forward(unit), clearance = bodyRadius(unit) + bodyRadius(blocker);
  const p = context.positions.get(blocker.id), ahead = dir * (p.x - start.x);
  const limit = clearance + travel + .15;
  if (ahead > limit || Math.abs(p.z - start.z) > limit) return null;
  // Finish the pass before turning back toward the assigned file.
  if (ahead <= 0) {
    if (!unit.passing || -ahead >= clearance) return null;
    const end = { x: start.x + dir * travel, z: start.z };
    const legal = constrain(end, unit, context);
    if (legal.x !== end.x || legal.z !== end.z || sweepBlocker(unit, end, context, neighbors, dt)) return null;
    return end;
  }
  const { side, turn, closest } = passingLane(unit, blocker, start, context, neighbors);
  // Follow the tangent on an exposed side. Between adjacent bodies slide
  // parallel to the rank or take a short step out of the pocket first.
  for (const slope of [-turn / ahead, .4, .8, 1.4, 6]) {
    const offset = travel / Math.hypot(1, slope);
    const end = { x: start.x - dir * slope * offset, z: start.z + side * offset };
    const legal = constrain(end, unit, context);
    if (legal.x !== end.x || legal.z !== end.z) continue;
    if (!sweepBlocker(unit, end, context, neighbors, dt)) {
      unit.passing = { id: closest.id, side };
      return end;
    }
  }
  return null;
}

/** Mutates only movement/intent, never health, attack cadence or damage.
 * distanceMoved excludes later separation pushes, for genuine charge run-ups. */
export function moveTactically(unit, target, context, dt) {
  if (!target || !living(unit) || !(dt > 0) || unit.stunTime > 0 || unit.rootTime > 0) return { distanceMoved: 0 };
  const start = context.positions.get(unit.id) || { x: unit.x, z: unit.z };
  const goal = target.kind === 'gate' ? { x:target.x, z:start.z } : context.positions.get(target.id) || target;
  const spec = def(unit), reach = getAttackReach(unit, target), distance = dist(start, goal), direction = forward(unit);
  const march = context.march?.get(unit.id);
  unit.heading = Math.atan2(goal.x - start.x, goal.z - start.z);
  let destination = goal, shouldMove = distance > reach - .06;
  if (march) {
    destination = march; shouldMove = true;
  } else if (unit.watch && distance > reach && (target.kind || direction * target.x > -20)) {
    destination = { x: -direction * 31, z: unit.watch.z };
    shouldMove = dist(start, destination) > .15;
  } else if (target.kind === 'gate') {
    // Each file can batter its own stretch of wall. Keep the formation
    // spread instead of assigning everybody a slot around its midpoint.
    shouldMove = distance > reach;
  } else if (melee(unit)) {
    destination = meleeDestination(unit, target, context);
    const rank = engagementRank(unit, target, context);
    if (distance <= reach && rank < (target.kind ? 12 : TACTICAL_LIMITS.meleeSlots)) shouldMove = false;
    else shouldMove = dist(start, destination) > .1;
    if (shouldMove && flanker(unit) && !target.kind && !melee(target)) {
      const blockers = screensBetween(unit, target, context).filter(other => dist(start, context.positions.get(other.id)) < 8);
      if (blockers.length) {
        const nearest = blockers.sort((a, b) => dist(start, context.positions.get(a.id)) - dist(start, context.positions.get(b.id)))[0];
        const side = unit.flankSide || 1, p = context.positions.get(nearest.id);
        const bound = context.field.bridgeZ - .8;
        const flankZ = clamp(p.z + side * (interceptRadius(nearest) ? interceptRadius(nearest) + .3 : 2.4), -bound, bound);
        if (Math.abs(start.z - flankZ) > .4 && (goal.x - start.x) * direction > 0) destination = { x: p.x - direction * 1.4, z: flankZ };
      }
    }
  } else if (!airborne(unit)) {
    const threat = nearby(context, start, 3.6).filter(other => other.team !== unit.team && melee(other) && !airborne(other)).sort((a, b) => dist(start, context.positions.get(a.id)) - dist(start, context.positions.get(b.id)))[0];
    const danger = threat && dist(start, context.positions.get(threat.id)) < Math.min(3.6, Math.max(2.5, reach * .37));
    if (danger && spec.role !== 'siege' && (unit.cooldown || 0) > .15 && context.time >= (unit.retreatCooldownUntil || 0)) {
      unit.retreatUntil = context.time + .55; unit.retreatCooldownUntil = context.time + 3.4;
    }
    if (danger && context.time < (unit.retreatUntil || 0)) {
      const p = context.positions.get(threat.id), dx = start.x - p.x, dz = start.z - p.z, length = Math.hypot(dx, dz) || 1;
      destination = { x: start.x + dx / length * 2, z: start.z + dz / length * 2 }; shouldMove = true;
    } else if (shouldMove && context.field.rowSpacing && !unit.summonedBy) {
      // Fire from the chosen file when possible. Close sideways only as
      // far as needed for a clear shot, even if another file pushes ahead.
      const lateral = reach * .78;
      const z = clamp(unit.rankZ, goal.z - lateral, goal.z + lateral);
      destination = { x: goal.x, z };
    } else if (shouldMove) {
      const screen = context.meleeTeams[unit.team].filter(ally => !airborne(ally) && dist(start, context.positions.get(ally.id)) < 13 && Math.abs(context.positions.get(ally.id).z - start.z) < 6).sort((a, b) => (context.positions.get(b.id).x - context.positions.get(a.id).x) * direction)[0];
      if (screen) {
        const p = context.positions.get(screen.id), rear = spec.role === 'siege' ? 4 : spec.role === 'support' ? 3.1 : 2.3;
        const backX = p.x - direction * rear;
        if ((backX - start.x) * direction <= .15 && (goal.x - p.x) * direction > 0) shouldMove = false;
        else destination = { x: (goal.x - backX) * direction > 0 ? backX : goal.x, z: start.z + (p.z - start.z) * .12 };
      }
    }
  }
  // March and objective waypoints take precedence. Once out of formation,
  // guard the space between a vulnerable ally and its attackers. Stay free
  // to engage when threatened or when the ally no longer needs a screen.
  if (!march && !target.kind && distance > reach) {
    const charge = guardPost(unit, context);
    if (living(charge) && melee(unit)) {
      const anchor = context.positions.get(charge.id);
      const leash = unit.tactic === 'escort' ? 3.2 : 4.8;
      const gap = dist(anchor, goal);
      if (gap > leash + reach && gap <= getAttackReach(charge, target) + 1 &&
          gap > getAttackReach(target, charge) + .5 && direction * (goal.x - anchor.x) > 0) {
        destination = { x: anchor.x + direction * leash,
          z: clamp(unit.rankZ ?? start.z, anchor.z - 2, anchor.z + 2) };
        shouldMove = dist(start, destination) > .2;
      }
    } else if (unit.tactic === 'flank' && backliner(target) && !airborne(unit) && !(unit.retreatUntil > context.time)) {
      const ahead = (goal.x - start.x) * direction;
      if (ahead > Math.max(3, reach * .8) && ahead < 14) {
        const side = unit.flankSide || Math.sign(start.z) || 1;
        const bound = context.field.bridgeZ - bodyRadius(unit) - .2;
        const z = clamp((unit.rankZ ?? start.z) + side * 4, -bound, bound);
        // Sweep out early, then close even if the opponent is retreating.
        destination = { x: start.x + direction * Math.min(3.5, ahead - 1.5), z };
      }
    }
  }
  if (!shouldMove) {
    if (unit.passing) unit.passing = null;
    unit.action = distance <= reach ? 'attack' : 'idle'; context.moved.set(unit.id, 0); return { distanceMoved: 0 };
  }
  destination = bridgeWaypoint(unit, destination, context.field);
  // Earlier saves allowed ground units outside the bridge surface. Bring such
  // units back onto valid ground gradually instead of freezing or teleporting.
  const legalStart = constrain(start, unit, context), terrainError = dist(start, legalStart);
  if (terrainError > .015) destination = legalStart;
  const dx = destination.x - start.x, dz = destination.z - start.z, length = Math.hypot(dx, dz);
  if (length < .03) { unit.action = distance <= reach ? 'attack' : 'idle'; return { distanceMoved: 0 }; }
  const slow = unit.slowTime > 0 ? 1 - (unit.slowAmount || 0) : 1;
  const travel = Math.min(length, Math.max(0, march?.pace ?? unit.speed ?? spec.speed ?? 2) * dt * slow);
  const neighbors = nearby(context, start, travel + bodyRadius(unit) + 3.1);
  const preference = unit.flankSide || Math.sign(unit.z) || 1, offsets = [0, .42 * preference, -.42 * preference, .85 * preference, -.85 * preference, 1.25 * preference, -1.25 * preference];
  let best = null;
  // Remember the shoulder being rounded. An intermediate step back toward
  // the file can be clear while the following step still hits that rank.
  const advancing = dx * direction > 0 && terrainError <= .015;
  if (unit.passing) {
    const last = advancing && context.byId.get(unit.passing.id);
    if (living(last) && last !== unit && !last.kind && last.team === unit.team && airborne(last) === airborne(unit)) {
      best = passAlly(unit, last, start, travel, context, neighbors, dt);
    }
    if (!best) unit.passing = null;
  }
  for (const offset of offsets) {
    if (best) break;
    const c = Math.cos(offset * direction), s = Math.sin(offset * direction);
    const proposed = { x: start.x + (dx * c - dz * s) / length * travel, z: start.z + (dx * s + dz * c) / length * travel };
    const end = constrain(proposed, unit, context);
    const proposedError = dist(end, proposed);
    const recoveringTerrain = terrainError > .015 && proposedError < terrainError - .0001;
    if (proposedError > .015 && !recoveringTerrain) continue;
    const canPass = !offset && advancing;
    const blocker = sweepBlocker(unit, recoveringTerrain ? proposed : end, context, neighbors, dt, canPass);
    if (blocker) {
      if (canPass && blocker.team === unit.team && !blocker.kind) {
        best = passAlly(unit, blocker, start, travel, context, neighbors, dt);
        if (best) break;
      }
      continue;
    }
    // Angles are ordered by forward progress; the first clear segment is
    // already optimal. Clear lanes do one sweep, not seven identical scans.
    best = recoveringTerrain ? proposed : end; break;
  }
  if (!best) { unit.action = distance <= reach ? 'attack' : 'idle'; context.moved.set(unit.id, 0); return { distanceMoved: 0 }; }
  unit.x = best.x; unit.z = best.z; unit.action = 'walk';
  unit.heading = Math.atan2(best.x - start.x, best.z - start.z);
  const distanceMoved = dist(start, best); context.moved.set(unit.id, distanceMoved);
  return { distanceMoved };
}

/** Simultaneous corrections treat both armies equally. Sweeps prevent crossing
 * bodies in one step; these small corrections resolve opposing advances. */
export function resolveBodies(units, dt = .1, context = null) {
  const alive = units.filter(living);
  const radii = alive.map(bodyRadius), air = alive.map(airborne);
  for (let iteration = 0; iteration < 5; iteration++) {
    const pushes = alive.map(() => ({ x: 0, z: 0 }));
    const buckets = new Map();
    for (let i = 0; i < alive.length; i++) {
      const key = bucketKey(Math.floor(alive[i].x / 1.5), Math.floor(alive[i].z / 1.5));
      if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(i);
    }
    let overlaps = false;
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i], cellX = Math.floor(a.x / 1.5), cellZ = Math.floor(a.z / 1.5);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) for (const j of buckets.get(bucketKey(cellX + ox, cellZ + oz)) || []) {
      if (j <= i || air[i] !== air[j]) continue;
      const b = alive[j], minimum = radii[i] + radii[j], dx = b.x - a.x, dz = b.z - a.z;
      if (Math.abs(dx) >= minimum || Math.abs(dz) >= minimum) continue;
      const length = Math.hypot(dx, dz); if (length >= minimum - .01) continue;
      overlaps = true;
      const ux = length > .0001 ? dx / length : a.team !== b.team ? forward(a) : 0;
      const uz = length > .0001 ? dz / length : a.team === b.team ? (a.id < b.id ? 1 : -1) : 0;
      const push = Math.min(.16, (minimum - length + .005) * .5);
      pushes[i].x -= ux * push; pushes[i].z -= uz * push; pushes[j].x += ux * push; pushes[j].z += uz * push;
      }
    }
    if (!overlaps) break;
    for (let i = 0; i < alive.length; i++) {
      const unit = alive[i], push = pushes[i], length = Math.hypot(push.x, push.z), limit = Math.min(1, .24 / (length || 1));
      const p = constrain({ x: unit.x + push.x * limit, z: unit.z + push.z * limit }, unit, context ?? undefined);
      unit.x = p.x; unit.z = p.z;
    }
  }
  // Context is optional for integration callers. Never count body shoves as
  // deliberate travel when evaluating a cavalry charge or a stationary brace.
  return context?.moved || new Map();
}
