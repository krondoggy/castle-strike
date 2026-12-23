export const WALL_SETBACK = 3;

// The doors yield to the whole allied army, regardless of commander or
// faction. Opening is cosmetic for attackers. Only a breach removes a line.
export function advanceGates(state) {
  for (const gate of state.structures) {
    if (gate.kind !== 'gate' || gate.hp <= 0) continue;
    const passing = state.units.some(u => u.hp > 0 && u.team === gate.team && Math.abs(u.x - gate.x) <= 5);
    gate.open = passing ? Math.min(1, gate.open + .2) : Math.max(0, gate.open - .125);
  }
}

// Return the first intact wall in the direction each army attacks.
export function gateFronts(structures) {
  const fronts = {player:null, enemy:null};
  for (const g of structures) {
    if (g.kind !== 'gate' || g.hp <= 0) continue;
    const side = g.team === 'enemy' ? 'player' : 'enemy';
    if (!fronts[side] || Math.abs(g.x) < Math.abs(fronts[side].x)) fronts[side] = g;
  }
  return fronts;
}

export const behindWall = (target, gate) => gate && gate.hp > 0 && target !== gate &&
  (gate.team === 'enemy' ? target.x >= gate.x : target.x <= gate.x);

export function stopAtGate(x, gate, radius) {
  if (!gate || gate.hp <= 0) return x;
  // Account for the wall's thickness as well as the fighter's footprint.
  return gate.team === 'enemy' ? Math.min(x, gate.x - .7 - radius) : Math.max(x, gate.x + .7 + radius);
}

// Hits land directly across from the attacker, even at the lane edges.
export const gatePoint = (gate, z) => ({x:gate.x, z, id:gate.id, kind:gate.kind, team:gate.team});

// Gate plating replaces the usual fortified armor. Apply the same breach
// rules to melee and magic siege engines as to artillery.
export function gateDamage(amount, siege, elapsed, gate, kit, escalationAt = 475) {
  const escalation = Math.min(2, 1 + Math.max(0, elapsed - escalationAt) / 100);
  const power = kit === 'ram' ? 6.4 : siege && kit !== 'crew' ? 3.2 : .14;
  return amount * power * escalation * (gate?.reinforced ? .85 : 1);
}
