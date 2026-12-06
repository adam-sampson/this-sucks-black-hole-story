// ============================================================================
// LEVEL GENERATOR — pure data, no rendering. Same options + seed = same map.
// Steps: layout (roads/river) → goal pieces (vault, landmark, cages, rival)
//        → props by size tier → food near the start → ratings → beatable check.
// ============================================================================
import { CFG, pullOf } from './config.js';
import { THEMES, sharedKinds, TIER_WEIGHT } from './themes.js';
import { makeRng } from './rng.js';

export const GOALS = {
  devour: { id: 'devour', name: 'Devour', blurb: 'Swallow most of the map.' },
  biggame: { id: 'biggame', name: 'Big Game', blurb: 'Grow big enough to swallow the landmark.' },
  breach: { id: 'breach', name: 'Breach', blurb: 'Open the vault and get inside.' },
  predator: { id: 'predator', name: 'Predator', blurb: 'Survive the bigger hole, then hunt it down.' },
};
export const GOAL_IDS = ['devour', 'biggame', 'breach', 'predator'];

export const fitROf = (k, s = 1) => (k.fitR ?? Math.max(k.r, k.h * 0.18)) * s;
export const valueOf = (k, s = 1) => {
  const f = fitROf(k, s);
  return f * f * (0.6 + 0.4 * Math.min(1, k.h / (2 * k.r)));
};

// Greedy growth: eat everything that fits, smallest first. Returns final radius
// and a function giving the radius after a fraction of the edible value is eaten.
export function growthCurve(items, r0, growK = CFG.growK) {
  const sorted = items.slice().sort((a, b) => a.fit - b.fit);
  let r2 = r0 * r0;
  const pts = [[0, r0]];
  let eaten = 0;
  const total = sorted.reduce((s, it) => s + it.v, 0) || 1;
  for (const it of sorted) {
    if (it.fit >= CFG.fitRatio * Math.sqrt(r2)) break;
    r2 += growK * it.v;
    eaten += it.v;
    pts.push([eaten / total, Math.sqrt(r2)]);
  }
  const rAt = (f) => {
    for (const [ff, rr] of pts) if (ff >= f) return rr;
    return pts[pts.length - 1][1];
  };
  return { maxR: Math.sqrt(r2), eatenFrac: eaten / total, rAt };
}

export function generate(opts) {
  const T = THEMES[opts.theme];
  const W = opts.W;
  const goal = opts.goal;
  const rng = makeRng(`${opts.seed}|${opts.theme}|${goal}|${W}`);
  const kinds = [...T.kinds, ...sharedKinds(T)];
  const K = Object.fromEntries(kinds.map((k) => [k.id, k]));
  K[T.landmark.id] = T.landmark;

  const N = W * W;
  const occ = new Uint8Array(N);      // 1 = object, 2 = reserved
  const terr = new Uint8Array(N);     // 0 ground, 1 road, 2 sidewalk, 3 water
  const cell = (x, z) => Math.floor(z) * W + Math.floor(x);
  const inMap = (x, z, m = 0) => x >= m && z >= m && x < W - m && z < W - m;

  const paint = { roads: [], river: null, paths: [], patches: [], craters: [] };
  const level = {
    theme: opts.theme, goal, W, seed: opts.seed, name: opts.name || null,
    objects: [], levers: [], plates: [], doors: {}, vault: null, rival: null,
    river: null, start: null, paint, tips: opts.tips || [],
    devourTarget: opts.devourTarget ?? CFG.devourTarget, parTime: opts.parTime || 420,
    landmarkIndex: -1, check: null,
  };

  // ---- helpers -------------------------------------------------------------
  const areaFree = (x, z, rr, allowTerr) => {
    const x0 = Math.floor(x - rr), x1 = Math.floor(x + rr), z0 = Math.floor(z - rr), z1 = Math.floor(z + rr);
    if (x0 < 0 || z0 < 0 || x1 >= W || z1 >= W) return false;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const dx = i + 0.5 - x, dz = j + 0.5 - z;
      if (dx * dx + dz * dz > rr * rr + 0.5) continue;
      const c = j * W + i;
      if (occ[c]) return false;
      if (!allowTerr(terr[c])) return false;
    }
    return true;
  };
  const markArea = (x, z, rr, val = 1) => {
    const x0 = Math.max(0, Math.floor(x - rr)), x1 = Math.min(W - 1, Math.floor(x + rr));
    const z0 = Math.max(0, Math.floor(z - rr)), z1 = Math.min(W - 1, Math.floor(z + rr));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const dx = i + 0.5 - x, dz = j + 0.5 - z;
      if (dx * dx + dz * dz <= rr * rr + 0.5) occ[j * W + i] = Math.max(occ[j * W + i], val);
    }
  };
  const markRect = (x0, z0, x1, z1, val = 2) => {
    for (let j = Math.max(0, Math.floor(z0)); j <= Math.min(W - 1, Math.floor(z1)); j++)
      for (let i = Math.max(0, Math.floor(x0)); i <= Math.min(W - 1, Math.floor(x1)); i++) occ[j * W + i] = val;
  };
  const addObj = (kindId, x, z, extra = {}) => {
    const o = { kind: kindId, x, z, yaw: extra.yaw ?? rng.range(0, Math.PI * 2), s: extra.s ?? 1, c: rng.next(), ...extra };
    level.objects.push(o);
    return o;
  };
  const okGround = (t) => t === 0 || t === 2;
  const okAny = (t) => t !== 3 && t !== 4;
  const okBlock = (t) => t === 0;

  // ---- start ---------------------------------------------------------------
  const start = { x: W * rng.range(0.42, 0.58), z: W * rng.range(0.42, 0.58) };

  // ---- layout --------------------------------------------------------------
  const roads = [];
  if (T.id === 'city') {
    const S = T.roadSpacing;
    const off = rng.range(5, S - 5);
    for (let c = off; c < W - 3; c += S) { roads.push({ axis: 'x', c }); roads.push({ axis: 'z', c }); }
    for (const rd of roads) {
      for (let a = 0; a < W; a++) for (let d = -3.5; d <= 3.5; d += 1) {
        const v = rd.c + d;
        if (v < 0 || v >= W) continue;
        const t = Math.abs(d) <= 2 ? 1 : 2;
        const c = rd.axis === 'x' ? cell(a, v) : cell(v, a);
        if (terr[c] !== 1) terr[c] = t;
      }
    }
    paint.roads = roads;
    // start at the nearest intersection so the player sees the street grid
    const nearest = (v) => roads.filter((r) => r.axis === 'x').map((r) => r.c).reduce((b, c) => Math.abs(c - v) < Math.abs(b - v) ? c : b, W / 2);
    start.x = nearest(start.x); start.z = nearest(start.z);
  }
  if (T.river && W >= 50 && !opts.noRiver) {
    const vertical = rng.chance(0.5);
    let c = W * rng.range(0.25, 0.75);
    const sStart = vertical ? start.x : start.z;
    if (Math.abs(c - sStart) < 9) c = sStart + (c < sStart ? -12 : 12);
    const A = rng.range(3, 7), f = rng.range(0.05, 0.1), ph = rng.range(0, 6);
    const pts = [];
    for (let a = -2; a <= W + 2; a += 2) {
      const b = c + A * Math.sin(a * f + ph);
      pts.push(vertical ? { x: b, z: a } : { x: a, z: b });
    }
    const half = 2.2;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const a = vertical ? j : i, b = vertical ? i : j;
      const bc = c + A * Math.sin(a * f + ph);
      if (Math.abs(b + 0.5 - bc) < half) terr[j * W + i] = 3;
    }
    level.river = { pts, half };
    paint.river = level.river;
  }
  if (T.id === 'nature') {
    // trails enter from a map edge and wander across
    const nPaths = W < 56 ? 1 : 2;
    for (let i = 0; i < nPaths; i++) {
      const pts = []; let x, z, a;
      if (rng.chance(0.5)) { x = rng.range(W * 0.2, W * 0.8); z = 0; a = Math.PI / 2 + rng.range(-0.4, 0.4); } else { x = 0; z = rng.range(W * 0.2, W * 0.8); a = rng.range(-0.4, 0.4); }
      const steps = Math.round((W * 1.15) / 3);
      for (let s = 0; s < steps; s++) { pts.push({ x, z }); a += rng.range(-0.3, 0.3); x += Math.cos(a) * 3; z += Math.sin(a) * 3; }
      paint.paths.push(pts);
    }
  }
  for (const path of paint.paths) for (const p of path) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = Math.floor(p.x) + dx, z = Math.floor(p.z) + dz;
      if (x >= 0 && z >= 0 && x < W && z < W && terr[z * W + x] === 0) terr[z * W + x] = 4;
    }
  }
  const patchCount = Math.round(W * W / 220);
  for (let i = 0; i < patchCount; i++) paint.patches.push({ x: rng.range(0, W), z: rng.range(0, W), r: rng.range(1.5, 6) });
  if (T.id === 'alien') for (let i = 0; i < Math.round(W * W / 500); i++) paint.craters.push({ x: rng.range(0, W), z: rng.range(0, W), r: rng.range(1.5, 7) });

  // keep the area around the start open
  markArea(start.x, start.z, 3.2, 2);

  // ---- walls ---------------------------------------------------------------
  const SEG = 3.5;
  // Enclosures are anti-gravity energy barriers: plasma panels between pylons.
  // The whole barrier powers down when its switch (inside) is pulled.
  const buildBox = (cx, cz, n, faceSide, groupId) => {
    const L = n * SEG, half = L / 2;
    const sides = { n: { z: cz - half, h: true }, s: { z: cz + half, h: true }, w: { x: cx - half, h: false }, e: { x: cx + half, h: false } };
    const pylons = new Map();
    for (const sd of Object.values(sides)) {
      for (let i = 0; i < n; i++) {
        const along = -half + SEG / 2 + i * SEG;
        addObj('barrier', sd.h ? cx + along : sd.x, sd.h ? sd.z : cz + along, { yaw: sd.h ? 0 : Math.PI / 2, s: 1, wall: true, group: groupId });
      }
      for (let i = 0; i <= n; i++) {
        const along = -half + i * SEG;
        const x = sd.h ? cx + along : sd.x, z = sd.h ? sd.z : cz + along;
        pylons.set(`${x.toFixed(2)},${z.toFixed(2)}`, [x, z]);
      }
    }
    for (const [x, z] of pylons.values()) addObj('pylon', x, z, { yaw: 0, s: 1, group: groupId, pylon: true });
    markRect(cx - half - 1.5, cz - half - 1.5, cx + half + 1.5, cz + half + 1.5, 2);
    const nrm = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[faceSide];
    return { nrm, face: { x: cx + nrm[0] * half, z: cz + nrm[1] * half }, L };
  };
  const sideFacing = (cx, cz, tx, tz) => {
    const dx = tx - cx, dz = tz - cz;
    return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : (dz > 0 ? 's' : 'n');
  };
  const reserveSpot = (minDist, rr, tries = 200, avoid = []) => {
    for (let t = 0; t < tries; t++) {
      const x = rng.range(rr + 2, W - rr - 2), z = rng.range(rr + 2, W - rr - 2);
      if (Math.hypot(x - start.x, z - start.z) < minDist) continue;
      if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.r + rr)) continue;
      if (!areaFree(x, z, rr, okAny)) continue;
      return { x, z };
    }
    return null;
  };
  const avoidList = [];

  // ---- goal pieces ---------------------------------------------------------
  let gateSpec = null;
  if (goal === 'breach') {
    const n = W < 56 ? 3 : 4;
    const L = n * SEG;
    const m = L / 2 + 5;
    const corners = [[m, m], [W - m, m], [m, W - m], [W - m, W - m]];
    corners.sort((a, b) => Math.hypot(b[0] - start.x, b[1] - start.z) - Math.hypot(a[0] - start.x, a[1] - start.z));
    const [vx, vz] = corners[rng.int(0, 1)];
    const side = sideFacing(vx, vz, W / 2, W / 2);
    const gid = 'vault';
    const box = buildBox(vx, vz, n, side, gid);
    level.vault = { x: vx, z: vz, L, side };
    avoidList.push({ x: vx, z: vz, r: L / 2 + 4 });
    const gate = opts.gate || rng.pick(['lever', 'plate', 'both']);
    const [nx, nz] = box.nrm, tx = -nz, tz = nx;
    const req = [];
    if (gate === 'lever' || gate === 'both') {
      // the switch sits inside, protected; gravity reaches it through the field
      const lx = vx + nx * (L / 2 - 1.8) + tx * 2.4, lz = vz + nz * (L / 2 - 1.8) + tz * 2.4;
      level.levers.push({ id: 'L0', x: lx, z: lz, rating: 0, group: gid, face: [nx, nz] });
      req.push('L0');
    }
    if (gate === 'plate' || gate === 'both') {
      const px = box.face.x + nx * 6.5 - tx * 3.5, pz = box.face.z + nz * 6.5 - tz * 3.5;
      level.plates.push({ id: 'P0', x: px, z: pz, group: gid });
      markArea(px, pz, 2.8, 2); req.push('P0');
      // two crates, so one mistake isn't fatal
      let placed = 0;
      for (let t = 0; t < 300 && placed < 2; t++) {
        const a = Math.atan2(nz, nx) + rng.range(-1.1, 1.1), d = rng.range(9, 17); // on the open side of the gate
        const cx = px + Math.cos(a) * d, cz = pz + Math.sin(a) * d;
        if (!inMap(cx, cz, 3) || !areaFree(cx, cz, 1.8, okAny)) continue;
        if (Math.hypot(cx - vx, cz - vz) < L / 2 + 3) continue;
        addObj('crate', cx, cz, { yaw: rng.range(0, 1.5), crate: true });
        markArea(cx, cz, 2.2, 2); placed++;
      }
    }
    level.doors[gid] = { requires: req, open: false };
    gateSpec = gate;
    level.beacon = { x: vx, z: vz };
    // treasure inside
    const tKinds = T.kinds.filter((k) => k.tier === 1 || k.tier === 2);
    const lv0 = level.levers.find((l) => l.id === 'L0');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rng.range(-0.2, 0.2), d = rng.range(2.2, L / 2 - 1.6);
      const x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d;
      if (lv0 && Math.hypot(x - lv0.x, z - lv0.z) < 1.8) continue;
      addObj(rng.pick(tKinds).id, x, z, { s: rng.range(0.8, 1.0), treasure: true, mobileOff: true });
    }
  }

  let landmark = null;
  if (goal === 'biggame') {
    const lr = T.landmark.r * 1.25;
    let spot = null;
    for (let t = 0; t < 400 && !spot; t++) {
      const x = rng.range(lr + 2, W - lr - 2), z = rng.range(lr + 2, W - lr - 2);
      if (Math.hypot(x - start.x, z - start.z) < Math.max(W * 0.3, lr + 8)) continue;
      spot = { x, z };
    }
    spot = spot || { x: W - lr - 2, z: W - lr - 2 };
    markArea(spot.x, spot.z, lr * 0.8, 2);
    landmark = addObj(T.landmark.id, spot.x, spot.z, { yaw: rng.range(0, 6), s: 1, landmark: true });
    avoidList.push({ x: spot.x, z: spot.z, r: lr });
  }

  if (goal === 'predator') {
    const corners = [[6, 6], [W - 6, 6], [6, W - 6], [W - 6, W - 6]];
    corners.sort((a, b) => Math.hypot(b[0] - start.x, b[1] - start.z) - Math.hypot(a[0] - start.x, a[1] - start.z));
    level.rival = { x: corners[0][0], z: corners[0][1], r: opts.rivalR || CFG.rivalStartR };
  }

  // cages: optional bonus pockets
  const cageCount = opts.cages ?? (W >= 60 ? rng.int(1, 2) : 0);
  for (let i = 0; i < cageCount; i++) {
    const spot = reserveSpot(16, 7, 300, avoidList);
    if (!spot) break;
    const side = rng.pick(['n', 's', 'e', 'w']);
    const gid = `cage${i}`;
    const box = buildBox(spot.x, spot.z, 2, side, gid);
    const [nx, nz] = box.nrm;
    const lx = spot.x + nx * 1.9, lz = spot.z + nz * 1.9;
    level.levers.push({ id: `LC${i}`, x: lx, z: lz, rating: 0, group: gid, cage: true, face: [nx, nz] });
    level.doors[gid] = { requires: [`LC${i}`], open: false };
    avoidList.push({ x: spot.x, z: spot.z, r: 7 });
    const ck = T.kinds.filter((k) => k.tier === 2 || (k.tier === 1 && rng.chance(0.4)));
    for (let j = 0; j < 5; j++) {
      const a = Math.atan2(-nz, -nx) + (j - 2) * 0.55, d = rng.range(1.0, 2.2);
      addObj(rng.pick(ck).id, spot.x + Math.cos(a) * d, spot.z + Math.sin(a) * d, { s: rng.range(0.7, 0.85), caged: gid, mobileOff: true });
    }
  }

  // ---- props by tier -------------------------------------------------------
  const densMul = (opts.densityMul ?? 1) * (T.densityBoost ?? 1);
  const clusters = [];
  for (let i = 0; i < Math.max(4, Math.round(W * W / 350)); i++) clusters.push({ x: rng.range(4, W - 4), z: rng.range(4, W - 4) });
  const roadsX = roads.filter((r) => r.axis === 'x'), roadsZ = roads.filter((r) => r.axis === 'z');

  const placeKind = (k, tries = 14) => {
    for (let t = 0; t < tries; t++) {
      const s = rng.range(0.85, 1.15);
      const fr = k.r * s;
      let x, z, yaw = rng.range(0, Math.PI * 2);
      let allow = okAny;
      let place = k.place;
      if ((place === 'road' || place === 'walk') && roads.length === 0) place = 'any';
      if (place === 'road') {
        const rd = rng.pick(roads);
        const lane = rng.chance(0.5) ? 1 : -1;
        const a = rng.range(2, W - 2);
        if (rd.axis === 'x') { x = a; z = rd.c + lane * 1.0; yaw = lane > 0 ? 0 : Math.PI; } else { x = rd.c + lane * 1.0; z = a; yaw = lane > 0 ? -Math.PI / 2 : Math.PI / 2; }
        allow = (tt) => tt === 1 || tt === 2;
        if (!inMap(x, z, fr)) continue;
        if (!areaFree(x, z, Math.min(fr, 0.9), allow)) continue;
        markArea(x, z, Math.min(fr, 1.2));
        return addObj(k.id, x, z, { yaw, s, lane, axis: rd.axis });
      }
      if (place === 'walk') {
        const rd = rng.pick(roads);
        const side = rng.chance(0.5) ? 1 : -1;
        const a = rng.range(1, W - 1);
        const off = side * rng.range(2.6, 3.4);
        if (rd.axis === 'x') { x = a; z = rd.c + off; } else { x = rd.c + off; z = a; }
        allow = okGround;
      } else if (place === 'block') {
        x = rng.range(fr + 1, W - fr - 1); z = rng.range(fr + 1, W - fr - 1);
        allow = okBlock;
      } else if (place === 'cluster' && rng.chance(0.75)) {
        const c = rng.pick(clusters);
        const spread = k.tier <= 1 ? 3 : 6;
        x = c.x + rng.gauss() * spread; z = c.z + rng.gauss() * spread;
        allow = (tt) => tt === 0;
      } else {
        x = rng.range(fr + 1, W - fr - 1); z = rng.range(fr + 1, W - fr - 1);
        allow = k.tier >= 2 ? okBlock : okAny;
      }
      if (!inMap(x, z, fr + 0.5)) continue;
      if (k.tier >= 1 && Math.hypot(x - start.x, z - start.z) < 4 + fr) continue;
      if (!areaFree(x, z, fr * 0.9, allow)) continue;
      markArea(x, z, fr * 0.85);
      return addObj(k.id, x, z, { yaw, s });
    }
    return null;
  };

  // ---- vignettes: small grouped scenes (campsites, pens, homesteads…) ----
  if (T.vignettes && !opts.noVignettes) {
    const pool = T.vignettes.filter((v) => !v.minW || W >= v.minW);
    const count = Math.max(3, Math.round((W * W) / (T.id === 'garden' ? 340 : 420)));
    const order = opts.vignettes ? opts.vignettes.map((id) => pool.find((v) => v.id === id)).filter(Boolean) : pool.slice().sort(() => rng.next() - 0.5);
    for (let i = 0; i < count; i++) {
      const v = i < order.length ? order[i] : rng.weighted(pool);
      let spot = null;
      for (let t = 0; t < 250 && !spot; t++) {
        const x = rng.range(v.r + 1.5, W - v.r - 1.5), z = rng.range(v.r + 1.5, W - v.r - 1.5);
        if (Math.hypot(x - start.x, z - start.z) < v.r + 4) continue;
        if (areaFree(x, z, v.r, (tt) => tt === 0)) spot = { x, z };
      }
      if (!spot) continue;
      markArea(spot.x, spot.z, v.r + 0.6, 2);
      const sy = rng.range(-0.35, 0.35), cs = Math.cos(sy), sn = Math.sin(sy);
      const rot = (x, z) => [spot.x + x * cs + z * sn, spot.z - x * sn + z * cs];
      for (const it of v.build(rng)) {
        const [x, z] = rot(it.x, it.z);
        if (!inMap(x, z, 0.4) || !K[it.k]) continue;
        const extra = { yaw: (it.yaw ?? rng.range(0, Math.PI * 2)) + sy, s: it.s ?? 1, mobileOff: !!it.mobileOff, scene: v.id };
        if (it.home) { const [hx, hz] = rot(it.homeX ?? 0, it.homeZ ?? 0); extra.home = { x: hx, z: hz, r: it.home }; }
        addObj(it.k, x, z, extra);
      }
    }
  }
  // ---- trails: fence posts and lamps along the paths ----
  if (T.trail) {
    for (const path of paint.paths) {
      let acc = 0, accLamp = T.trail.lampGap * 0.5, signed = false;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const seg = Math.hypot(b.x - a.x, b.z - a.z); if (!seg) continue;
        const nx = -(b.z - a.z) / seg, nz = (b.x - a.x) / seg;
        for (let t = 0; t < seg; t += 0.5) {
          acc += 0.5; accLamp += 0.5;
          const px = a.x + ((b.x - a.x) * t) / seg, pz = a.z + ((b.z - a.z) * t) / seg;
          const put = (kid, side) => {
            const x = px + nx * 2.3 * side, z = pz + nz * 2.3 * side;
            if (!inMap(x, z, 0.5) || !areaFree(x, z, 0.3, (tt) => tt === 0)) return false;
            markArea(x, z, 0.4); addObj(kid, x, z, { yaw: Math.atan2(-nz, nx), scene: 'trail' }); return true;
          };
          if (!signed && inMap(px, pz, 2)) signed = put(T.trail.sign, -1);
          if (acc >= T.trail.postGap) { acc = 0; put(T.trail.post, 1); }
          if (accLamp >= T.trail.lampGap) { accLamp = 0; put(T.trail.lamp, -1); }
        }
      }
    }
  }

  for (let tier = 4; tier >= 0; tier--) {
    const tk = T.kinds.filter((k) => k.tier === tier && k.scatter !== false);
    if (!tk.length) continue;
    const count = Math.round((W * W / 100) * CFG.density[tier] * densMul * (T.scatterMul ?? 1));
    for (let i = 0; i < count; i++) placeKind(rng.weighted(tk));
  }

  // food around the start so the first seconds feel good
  const t0 = T.kinds.filter((k) => k.tier === 0 && !k.mobile && k.scatter !== false);
  for (let i = 0, placed = 0; i < 300 && placed < 34; i++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(1.0, 7);
    const x = start.x + Math.cos(a) * d, z = start.z + Math.sin(a) * d;
    const k = rng.pick(t0);
    if (!inMap(x, z, 1)) continue;
    const c = cell(x, z);
    if (terr[c] === 3 || occ[c] === 1) continue;
    occ[c] = 1;
    addObj(k.id, x, z, { s: rng.range(0.8, 1.05) });
    placed++;
  }

  // ---- ratings and beatability --------------------------------------------
  const itemOf = (o) => { const k = K[o.kind]; return { fit: o.crate && level.crateFit ? level.crateFit : fitROf(k, o.s), v: valueOf(k, o.s), o }; };
  const outsideEdible = () => level.objects.filter((o) => !o.wall && !o.landmark && !o.treasure && !o.caged && !o.crate).map(itemOf);
  const allEdible = () => level.objects.filter((o) => !o.landmark && !o.crate).map(itemOf);

  const tiersAsc = [0, 1, 2, 3, 4].map((t) => T.kinds.filter((k) => k.tier === t && k.place !== 'road' && k.scatter !== false));
  const addFiller = (needR) => {
    // add food in the tier just below what the hole can currently reach
    const fitMax = CFG.fitRatio * needR;
    let tier = 0;
    for (let t = 0; t <= 4; t++) if (tiersAsc[t].length && tiersAsc[t].some((k) => fitROf(k) < fitMax)) tier = t;
    let n = 0;
    for (let t = tier; t >= 0 && n < 12; t--) {
      if (!tiersAsc[t].length) continue;
      for (let i = 0; i < 60 && n < 12; i++) if (placeKind(rng.pick(tiersAsc[t]), 30)) n++;
    }
    return n;
  };

  let curve = growthCurve(outsideEdible(), CFG.startRadius);
  const requirement = () => {
    let need = CFG.startRadius * 2;
    if (goal === 'breach') need = Math.max(need, (level.levers.find((l) => l.id === 'L0')?.rating || 0) / 10, (level.crateWeight || CFG.crateWeight) / 10 + 0.1);
    if (goal === 'biggame' && landmark) need = Math.max(need, fitROf(T.landmark, landmark.s) / CFG.fitRatio);
    if (goal === 'predator') need = Math.max(need, (level.rival.r * 2.4) / CFG.fitRatio);
    return need;
  };

  // landmark size: about what you can reach after eating ~80% of the map
  if (landmark) {
    const target = CFG.fitRatio * Math.min(curve.rAt(0.55), curve.maxR / 1.15) * 0.93;
    landmark.s = Math.min(1.3, Math.max(0.3, target / fitROf(T.landmark)));
    level.landmarkIndex = level.objects.indexOf(landmark);
  }
  // lever ratings
  // ratings sit at a point along the size range (geometric), e.g. 0.5 → ~2.4 m
  const rAlong = (p) => CFG.startRadius * Math.pow(curve.maxR / CFG.startRadius, p);
  for (const lv of level.levers) {
    const p = lv.cage ? rng.range(0.32, 0.42) : (opts.leverP ?? 0.58);
    lv.rating = Math.max(pullOf(CFG.startRadius) + 4, pullOf(rAlong(p)));
  }
  // crates stay too big to swallow until well after you can drag them
  level.crateWeight = Math.max(CFG.crateWeight, pullOf(rAlong(0.45)));
  level.crateFit = Math.max(CFG.crateFitR, CFG.fitRatio * rAlong(0.72));
  const crateS = Math.min(1.8, Math.max(1, level.crateFit / CFG.crateFitR));
  for (const o of level.objects) if (o.crate) o.s = crateS;
  for (const pl of level.plates) pl.r = Math.max(CFG.plateRadius, 1.15 * crateS);

  let ok = false, rounds = 0;
  for (; rounds < 10; rounds++) {
    curve = growthCurve(outsideEdible(), CFG.startRadius);
    const need = requirement();
    if (curve.maxR >= need * 1.12) { ok = true; break; }
    if (!addFiller(curve.maxR)) break;
  }
  curve = growthCurve(outsideEdible(), CFG.startRadius);
  const all = allEdible().filter((it) => !it.o.wall);
  level.totalValue = all.reduce((s, it) => s + it.v, 0);
  const full = growthCurve(all, CFG.startRadius);
  level.check = {
    ok, rounds, maxR: +curve.maxR.toFixed(2), need: +requirement().toFixed(2),
    devourReach: +full.eatenFrac.toFixed(2), objects: level.objects.length, gate: gateSpec,
  };
  if (goal === 'devour' && full.eatenFrac < level.devourTarget + 0.12) level.devourTarget = Math.max(0.45, +(full.eatenFrac - 0.12).toFixed(2));

  level.start = start;
  level.noHazards = !!opts.noHazards;
  level.kinds = K;
  return level;
}
