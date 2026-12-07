// ============================================================================
// TUNING — every gameplay number lives here so feedback becomes quick edits.
// ============================================================================
export const CFG = {
  // Hole
  startRadius: 0.5,
  growK: 0.2,
  growMapExp: 0.65,     // bigger maps grow a little slower per object
  growFalloff: 0.15,   // growth halves once the hole radius reaches 15% of the map width          // how much of an eaten object's value turns into hole area
  fitRatio: 0.9,        // object fits if its size < 90% of the hole radius
  reachMul: 2.5,        // pull reach = radius * reachMul + reachAdd
  reachAdd: 0.8,
  baseSpeed: 4.6,       // movement speed = baseSpeed + radius * speedPerR (capped)
  speedPerR: 0.6,
  maxSpeed: 13,
  accel: 14,            // how quickly the hole reaches its target speed

  // Dash
  dashMul: 2.7,
  dashTime: 0.32,
  dashPassive: 0.06,    // charge per second without eating
  dashFromEat: 7.0,     // charge gained per (gained area / current area)

  // Pull physics
  pullAccel: 18,
  friction: 4.5,
  frictionLowGrav: 1.1, // alien theme
  maxPullSpeed: 10,

  // Walls: hole collides with a smaller circle so it can slide partly under fences
  wallColliderMul: 0.55,
  fenceFitR: 4.0,       // fences can be eaten once the hole is about 4.45 m

  // Plates and crates
  crateWeight: 6,       // Pull needed to drag a crate
  crateFitR: 1.1,       // crates can be swallowed above ~1.22 m radius
  plateRadius: 1.5,

  // Lever
  leverPullTime: 0.8,

  // Rival hole
  rivalStartR: 1.4,
  rivalSpeedMul: 0.72,
  rivalFleeMul: 0.93,
  rivalGrowK: 0.12,
  rivalChaseRange: 16,
  rivalGrace: 35,       // Normal; per-difficulty values in DIFFICULTY below
  rivalWarn: 1.0,       // seconds of telegraph (red ring + growl) before a chase
  rivalLag: 0.4,        // the rival steers toward where you were this long ago

  // Goals and scoring
  devourTarget: 0.7,
  threeStarEaten: 0.75,

  // Maps
  mapSizes: { small: 60, medium: 85, large: 115 },
  parTimes: { small: 240, medium: 420, large: 600 },
  density: [8, 3, 1.1, 0.35, 0.1],   // objects per 100 m², tiers 0..4

  // Checks
  stuckCheckEvery: 1.5,
};

// Pull number shown to the player, and used for lever ratings.
export const pullOf = (r) => Math.max(1, Math.round(r * 10));
export const reachOf = (r) => r * CFG.reachMul + CFG.reachAdd;

// Growth from one swallowed object. Growth slows as the hole gets big relative
// to the map, and bigger maps grow a little slower overall, so large maps last
// longer and the hole doesn't snowball to the size of the whole map.
export function growGain(v, r, W, k = CFG.growK) {
  return k * Math.pow(85 / W, CFG.growMapExp) * v / (1 + r / (CFG.growFalloff * W));
}

// Rival difficulty: how soon it starts, how often it comes looking, how long it
// keeps chasing, how long it rests, how quickly it eats, and how close to YOUR
// top speed it can chase (chaseCap, always below 1: it is never faster than you).
export const DIFFICULTY = {
  easy:   { label: 'Easy',   grace: 45, stalkEvery: 75, chaseMax: 6,  rest: 9, appetite: 0.85, warn: 1.5,  giveUp: 1.15, chaseCap: 0.78 },
  normal: { label: 'Normal', grace: 35, stalkEvery: 40, chaseMax: 9,  rest: 5, appetite: 1.0,  warn: 1.0,  giveUp: 1.5,  chaseCap: 0.9 },
  hard:   { label: 'Hard',   grace: 25, stalkEvery: 22, chaseMax: 12, rest: 4, appetite: 1.15, warn: 0.75, giveUp: 1.9,  chaseCap: 0.96 },
};
