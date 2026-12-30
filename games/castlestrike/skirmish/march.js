import { FIELD_RULES } from '../src/field-rules.js';
import { UNIT_MAP } from '../src/data.js';
import { getAttackReach, bodyRadius } from '../src/tactics.js';
import { TOWER_Z, ROW_SPACING, direction, position, pointOf, gridSlot, rankOf } from './board.js';

const PACE = 2.15;

// Aim through the three open bays. Bend only the files that would clip a
// pier, returning to their exact formation after the last stonework.
function roadZ(u, structures, shift, fieldV2) {
  const goal = u.rankZ + shift;
  if(fieldV2){
    if(UNIT_MAP[u.unitId].role==='flying')return goal;
    // Open the entire half-file fan before a building and close it behind.
    // Clamping each file to the same shoulder piles the two inside rows up.
    const width=Math.abs(goal);
    for(const b of structures){
      if(b.team!==u.team||b.hp<=0)continue;
      const castle=b.kind==='castle',span=castle?10:7,dx=Math.abs(u.x-b.x);
      if(dx>=span)continue;
      const blend=Math.min(1,(span-dx)/(span-(castle?4:2.5)));
      const side=Math.sign(goal)||Math.sign(u.rankZ)||1;
      const offset=(castle?4.1:2.2)*Math.max(0,1-width/14);
      return goal+side*offset*blend;
    }
    return goal;
  }
  // A single tower stands in the middle of the road. File past on either side.
  const lone = structures.find(b => b.kind === 'tower' && b.z === 0 && b.team === u.team && b.hp > 0);
  if (lone && UNIT_MAP[u.unitId].role !== 'flying') {
    const gap = 1.9 + bodyRadius(u), near = Math.min(1, (7 - Math.abs(u.x - lone.x)) / 4);
    if (near <= 0 || Math.abs(goal) >= gap) return goal;
    return goal + ((Math.sign(goal) || 1) * gap - goal) * near;
  }
  let width = Math.abs(goal);
  if (UNIT_MAP[u.unitId].role === 'flying') return goal;
  const pier = TOWER_Z/3, radius = bodyRadius(u);
  if (width <= pier - .9 - radius) return goal;
  for (const tower of structures) {
    if (tower.team !== u.team) continue;
    if (tower.kind === 'gate') {
      const blend = Math.min(1, (5 - Math.abs(u.x - tower.x)) / 3.5);
      if (blend > 0) {
        const gap = .9 + radius;
        const aim = width < pier ? Math.min(width, pier-gap) : Math.min(TOWER_Z-gap, Math.max(width, pier+gap));
        width += (aim-width)*blend;
      }
      continue;
    }
    if (tower.kind !== 'tower') continue;
    const clearance = Math.abs(tower.z) - 1.22 - radius;
    width = Math.min(width, clearance + .1 * Math.max(0, Math.abs(u.x - tower.x) - 1.5));
  }
  return Math.sign(goal) * width;
}

// After contact, two units may have traded places. Open a gap in the
// obstructing rank for a returning frontliner. For a sideways swap, let
// one of the two walk ahead while the other passes behind.
function makeRoom(group) {
  const gaps = new Map();
  for (const a of group) for (const b of group) {
    if (a.air !== b.air) continue;
    if (Math.abs(a.u.rankZ - b.u.rankZ) < .9 && a.depth > b.depth) {
      const lead = (a.u.x - b.u.x) * a.dir;
      if (lead < Math.min(1.4, a.depth - b.depth - .05) && lead > -3) {
        // Two free placements may share a guide column. Only the rear
        // fighter should step aside in that case.
        if (a.wing === b.wing) {
          b.shift = (Math.sign(b.u.rankZ) || 1) * 1.42;
          continue;
        }
        const from = Math.abs(b.u.rankZ);
        gaps.set(b.wing, Math.min(gaps.get(b.wing) ?? Infinity, from));
      }
    } else if (Math.abs(a.depth-b.depth) < 1.4 && a.u.rankZ < b.u.rankZ && b.u.z < a.u.z) {
      a.stagger = .85;
      b.stagger = -.85;
    }
  }
  for (const member of group) {
    const z = member.u.rankZ;
    if (Math.abs(z) >= (gaps.get(member.wing) ?? Infinity)) member.shift = (Math.sign(z) || 1) * 1.42;
  }
}

// Use the same pre-move snapshot for both sides. Age and commander identify
// a deployment even if the previous army survives its full rotation. Never
// consult the editable camp, which may already contain a different lineup.
export function planMarch(context, targets, fieldV2=false) {
  const waves = new Map();
  context.march = new Map();
  for (const u of context.units) {
    const target = targets.get(u.id);
    if (!target || u.hp <= 0 || u.summonedBy) continue;
    const dir = direction(u.commander), ahead = (target.x - u.x) * dir;
    const range = target.kind==='gate'?Math.abs(ahead):Math.hypot(ahead, target.z - u.z);
    // An unopposed wing can draw level and turn in from the side. This
    // leaves the middle open for the files already facing the enemy.
    const across = !target.kind && Math.abs(target.z - u.z) > ROW_SPACING * 1.5;
    // Release a flanking file early enough to actually pass the front.
    // routeFlanks still has the last word when a side objective is active.
    const raid = u.tactic === 'flank' && !target.kind && target.range > 3;
    const breakAt = raid ? 13 : across ? 1.5 : 5;
    // A wider exit threshold avoids alternating between combat and march.
    if (ahead <= (u.formed ? breakAt : raid ? 14 : 10) || range <= getAttackReach(u, target) + (u.formed ? 0 : 1)) {
      u.formed = false;
      continue;
    }
    u.formed = true;
    const key = u.commander + '/' + u.age;
    if (!waves.has(key)) waves.set(key, []);
    const depth = dir * position(u.commander,u.slot,u).x;
    const progress = dir * u.x - depth;
    const rank = rankOf(gridSlot(pointOf(u.slot,u))), air = UNIT_MAP[u.unitId].role === 'flying';
    const wing = rank + '/' + (Math.sign(u.rankZ) || 1) + '/' + air;
    waves.get(key).push({ u, dir, progress, depth, air, wing, shift: 0, stagger: 0 });
  }

  for (const group of waves.values()) {
    // A straggler or a single blocked file can't pull the entire wave back.
    group.sort((a, b) => a.progress - b.progress);
    const n = group.length;
    const center = (group[Math.floor((n - 1) / 2)].progress + group[Math.floor(n / 2)].progress) / 2;
    if (group[n - 1].progress - group[0].progress > 1 || group.some(({u}) => Math.abs(u.z - u.rankZ) > .7)) makeRoom(group);
    for (const { u, dir, progress, shift, stagger } of group) {
      const pace = (fieldV2?FIELD_RULES.pace:PACE) + Math.max(-1.35, Math.min(1.05, (center + stagger - progress) * 2));
      context.march.set(u.id, { x: u.x + dir * (fieldV2?.8:.45), z: roadZ(u, context.structures, shift, fieldV2), pace });
    }
  }
}
