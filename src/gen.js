// ============================================================================
// LEVEL GENERATOR — pure data, no rendering. Same options + seed = same map.
// Steps: layout (roads/river) → goal pieces (vault, landmark, cages, rival)
//        → props by size tier → food near the start → ratings → beatable check.
// ============================================================================
import { CFG, pullOf, growGain } from './config.js';
import { THEMES, sharedKinds, TIER_WEIGHT } from './themes.js';
import { makeRng } from './rng.js';
import { DISTRICTS, REGION_DISTRICTS } from './districts.js';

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
export function growthCurve(items, r0, growK = CFG.growK, W = 85) {
  const sorted = items.slice().sort((a, b) => a.fit - b.fit);
  let r2 = r0 * r0;
  const pts = [[0, r0]];
  let eaten = 0, share = 0;
  const total = sorted.reduce((s, it) => s + it.v, 0) || 1;
  const totalShare = sorted.reduce((s, it) => s + Math.sqrt(it.v), 0) || 1;
  for (const it of sorted) {
    if (it.fit >= CFG.fitRatio * Math.sqrt(r2)) break;
    r2 += growGain(it.v, Math.sqrt(r2), W, growK);
    eaten += it.v; share += Math.sqrt(it.v);
    pts.push([eaten / total, Math.sqrt(r2)]);
  }
  const rAt = (f) => {
    for (const [ff, rr] of pts) if (ff >= f) return rr;
    return pts[pts.length - 1][1];
  };
  // shareFrac: the Devour measure — each object counts by its size, not its value (size²)
  return { maxR: Math.sqrt(r2), eatenFrac: eaten / total, shareFrac: share / totalShare, rAt };
}

export function generate(opts) {
  const T = THEMES[opts.theme];
  const W = opts.W;
  const goal = opts.goal;
  const rng = makeRng(`${opts.seed}|${opts.theme}|${goal}|${W}`);
  const kinds = [...T.kinds, ...sharedKinds(T)];
  const K = Object.fromEntries(kinds.map((k) => [k.id, k]));
  if (Object.keys(K).length !== kinds.length) console.warn('duplicate kind ids in theme', T.id); // caught by the console test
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
    devourTarget: opts.devourTarget ?? CFG.devourTarget, parTime: opts.parTime || 420, rivalDifficulty: opts.rivalDifficulty || null,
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
  const noFill = []; // enclosures: the empty-patch filler stays out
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
    noFill.push({ x0: cx - half - 2, z0: cz - half - 2, x1: cx + half + 2, z1: cz + half + 2 });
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
    if (gate === 'lever' || gate === 'both' || gate === 'all') {
      // the switch sits inside, protected; gravity reaches it through the field
      const lx = vx + nx * (L / 2 - 1.8) + tx * 2.4, lz = vz + nz * (L / 2 - 1.8) + tz * 2.4;
      level.levers.push({ id: 'L0', x: lx, z: lz, rating: 0, group: gid, face: [nx, nz] });
      req.push('L0');
    }
    if (gate === 'plate' || gate === 'both' || gate === 'all') {
      const px = box.face.x + nx * 6.5 - tx * 3.5, pz = box.face.z + nz * 6.5 - tz * 3.5;
      level.plates.push({ id: 'P0', x: px, z: pz, group: gid });
      markArea(px, pz, 2.8, 2); req.push('P0');
      // two crates, so one mistake isn't fatal
      let placed = 0;
      for (let t = 0; t < 300 && placed < 2; t++) {
        const a = Math.atan2(nz, nx) + rng.range(-1.1, 1.1), d = rng.range(9, 17); // on the open side of the gate
        const cx = px + Math.cos(a) * d, cz = pz + Math.sin(a) * d;
        if (!inMap(cx, cz, 7) || !areaFree(cx, cz, 1.8, okAny)) continue; // keep clear of the map edge so it can be dragged
        if (Math.hypot(cx - vx, cz - vz) < L / 2 + 3) continue;
        addObj('crate', cx, cz, { yaw: rng.range(0, 1.5), crate: true });
        markArea(cx, cz, 2.2, 2); placed++;
      }
    }
    if (gate === 'all') { // chained: a second switch out in the open, well away from the vault
      const sp = reserveSpot(10, 2.5, 400, [{ x: vx, z: vz, r: W * 0.3 }, ...avoidList]);
      if (sp) { level.levers.push({ id: 'L1', x: sp.x, z: sp.z, rating: 0, group: gid, face: [0, 1], outside: true }); markArea(sp.x, sp.z, 2.2, 2); req.push('L1'); }
    }
    level.doors[gid] = { requires: req, open: false };
    gateSpec = gate;
    level.beacon = { x: vx, z: vz };
    // treasure inside
    const tKinds = T.kinds.filter((k) => k.tier === 1 || k.tier === 2);
    const lv0 = level.levers.find((l) => l.id === 'L0');
    const loot = [];
    for (let i = 0; i < 9; i++) {
      const k = rng.pick(tKinds), sc = rng.range(0.8, 1.0), fr = k.r * sc;
      let x, z, ok = false;
      for (let t = 0; t < 12 && !ok; t++) { // keep loot from clipping into each other
        const a = (i / 9) * Math.PI * 2 + rng.range(-0.35, 0.35), d = rng.range(2.2, L / 2 - 1.2 - fr * 0.5);
        x = vx + Math.cos(a) * d; z = vz + Math.sin(a) * d;
        ok = !(lv0 && Math.hypot(x - lv0.x, z - lv0.z) < 1.8) && loot.every((q) => Math.hypot(q.x - x, q.z - z) > (q.r + fr) * 0.65);
      }
      if (!ok) continue;
      loot.push({ x, z, r: fr });
      addObj(k.id, x, z, { s: sc, treasure: true, mobileOff: true });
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
    // a bigger cage (3 barrier segments a side) with a prize in the middle
    let spot = reserveSpot(16, 8.5, 300, avoidList), nSeg = 3;
    if (!spot) { spot = reserveSpot(16, 7, 300, avoidList); nSeg = 2; }
    if (!spot) break;
    const side = sideFacing(spot.x, spot.z, W / 2, W / 2); // face the map centre so the switch is reachable
    const gid = `cage${i}`;
    const box = buildBox(spot.x, spot.z, nSeg, side, gid);
    const [nx, nz] = box.nrm;
    const lx = spot.x + nx * (nSeg * 1.75 - 1.2), lz = spot.z + nz * (nSeg * 1.75 - 1.2); // just inside the wall, within reach from outside
    level.levers.push({ id: `LC${i}`, x: lx, z: lz, rating: 0, group: gid, cage: true, face: [nx, nz] });
    level.doors[gid] = { requires: [`LC${i}`], open: false };
    avoidList.push({ x: spot.x, z: spot.z, r: nSeg === 3 ? 8.5 : 7 });
    const prize = T.kinds.find((k) => k.prize), treat = T.kinds.find((k) => k.id === { city: 'donut', nature: 'honeycomb', garden: 'sugar', alien: 'cell' }[T.id]);
    const inCage = [];
    const room = nSeg === 3 ? 3.6 : 2.4;
    if (prize) { // the prize sits in the middle, a little back from the switch
      const px = spot.x - nx * 0.8, pz = spot.z - nz * 0.8;
      inCage.push({ x: px, z: pz, r: prize.r }); addObj(prize.id, px, pz, { s: 1, caged: gid, mobileOff: true, yaw: rng.range(0, 6.28) });
    }
    const ck = treat ? [treat, treat, ...T.kinds.filter((k) => k.tier === 2 && !k.prize && k.scatter !== false)] : T.kinds.filter((k) => k.tier === 2 || (k.tier === 1 && rng.chance(0.4)));
    for (let j = 0; j < (nSeg === 3 ? 10 : 5); j++) {
      const k = j < 6 && treat ? treat : rng.pick(ck), sc = rng.range(0.8, 1.0), fr = k.r * sc;
      let x, z, ok = false;
      for (let t = 0; t < 14 && !ok; t++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(1.4, room);
        x = spot.x + Math.cos(a) * d; z = spot.z + Math.sin(a) * d;
        ok = inCage.every((q) => Math.hypot(q.x - x, q.z - z) > (q.r + fr) * 0.65);
      }
      if (!ok) continue;
      inCage.push({ x, z, r: fr });
      addObj(k.id, x, z, { s: sc, caged: gid, mobileOff: true });
    }
  }

  // ---- props by tier -------------------------------------------------------
  const densMul = (opts.densityMul ?? 1) * (T.densityBoost ?? 1);
  const clusters = [];
  for (let i = 0; i < Math.max(4, Math.round(W * W / 350)); i++) clusters.push({ x: rng.range(4, W - 4), z: rng.range(4, W - 4) });
  const roadsX = roads.filter((r) => r.axis === 'x'), roadsZ = roads.filter((r) => r.axis === 'z');

  const placeKind = (k, tries = 14, reg = null) => {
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
        if (!areaFree(x, z, Math.min(fr, 1.4), allow)) continue;
        markArea(x, z, fr);
        return addObj(k.id, x, z, { yaw, s, lane, axis: rd.axis, scene: 'street' });
      }
      if (place === 'walk') {
        const rd = rng.pick(roads);
        const side = rng.chance(0.5) ? 1 : -1;
        const a = rng.range(1, W - 1);
        const off = side * rng.range(2.6, 3.4);
        if (rd.axis === 'x') { x = a; z = rd.c + off; } else { x = rd.c + off; z = a; }
        allow = okGround;
      } else if (reg) { // inside one region district
        const c = reg.cells[Math.floor(rng.next() * reg.cells.length)];
        x = (c % RG.n + rng.next()) * RG.cs; z = (Math.floor(c / RG.n) + rng.next()) * RG.cs;
        if (RG.regionAt(x, z) !== reg.idx) continue;
        allow = k.tier >= 2 ? okBlock : okAny;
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
      // pad bigger things by a little: the 1 m occupancy grid can let two circles creep closer than they look
      if (!areaFree(x, z, fr + (fr >= 0.4 ? 0.5 : 0), allow)) continue;
      markArea(x, z, fr);
      // sidewalk furniture is part of the street scene
      return addObj(k.id, x, z, { yaw, s, scene: reg ? reg.scene : place === 'walk' ? 'street' : undefined });
    }
    return null;
  };

  // ---- districts: each block between the roads belongs to one district -----
  paint.districts = []; paint.labels = [];
  if (DISTRICTS[T.id] && roads.length && !opts.noDistricts) {
    const cs = roads.filter((r) => r.axis === 'x').map((r) => r.c).sort((a, b) => a - b);
    const spans = []; let prev = -3.5;
    for (const c of [...cs, W + 3.5]) { const a0 = prev + 3.5 + 0.3, a1 = c - 3.5 - 0.3; if (a1 - a0 >= 4) spans.push([a0, a1]); prev = c; }
    const blocks = [];
    spans.forEach(([x0, x1], i) => spans.forEach(([z0, z1], j) => blocks.push({ i, j, x0, z0, x1, z1, w: x1 - x0, h: z1 - z0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 })));
    const nD = Math.max(3, Math.min(6, Math.round(blocks.length / 5)));
    // seeds: the block nearest the start, then farthest-point picks; blocks join their nearest seed
    const dist2 = (a, b) => (a.cx - b.cx) ** 2 + (a.cz - b.cz) ** 2;
    const seeds = [blocks.reduce((b, k) => (dist2(k, { cx: start.x, cz: start.z }) < dist2(b, { cx: start.x, cz: start.z }) ? k : b), blocks[0])];
    while (seeds.length < Math.min(nD, blocks.length)) {
      let best = null, bd = -1;
      for (const b of blocks) { const d = Math.min(...seeds.map((s0) => dist2(b, s0))) * (0.8 + rng.next() * 0.4); if (d > bd) { bd = d; best = b; } }
      seeds.push(best);
    }
    // grow regions from the seeds one block at a time, taking turns, so districts come out similar in size;
    // the start's district (the corner store) stops at 3 blocks
    seeds.forEach((s0, i) => { s0.seed = i; });
    const at = (i, j) => blocks.find((b) => b.i === i && b.j === j);
    const caps = seeds.map((s0, i) => (i === 0 ? 3 : 1e9)), size = seeds.map(() => 1);
    for (let guard = 0; guard < blocks.length * 4 && blocks.some((b) => b.seed === undefined); guard++) {
      let grew = false;
      for (let si = 0; si < seeds.length; si++) {
        if (size[si] >= caps[si]) continue;
        const front = blocks.filter((b) => b.seed === undefined && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => at(b.i + di, b.j + dj)?.seed === si));
        if (!front.length) continue;
        const nb = front[Math.floor(rng.next() * front.length)]; nb.seed = si; size[si]++; grew = true;
      }
      if (!grew) { // leftovers (cut off by a capped district) join the nearest uncapped one
        for (const b of blocks) if (b.seed === undefined) b.seed = seeds.reduce((bi, s0, i) => (i && dist2(b, s0) < dist2(b, seeds[bi] || s0) ? i : bi), 1);
      }
    }
    // district types: the snack district by the start, the rest ordered by rank outward
    const defs = DISTRICTS[T.id];
    const first = defs.find((d) => d.id === 'store');
    // homes are always there: they hold the big buildings the size ladder needs
    const must = defs.filter((d) => d.always && d !== first);
    const rest = [...must, ...defs.filter((d) => d !== first && !d.always).sort(() => rng.next() - 0.5)].slice(0, seeds.length - 1).sort((a, b) => a.rank - b.rank);
    const order = seeds.map((s0, i) => i).sort((a, b) => dist2(seeds[a], { cx: start.x, cz: start.z }) - dist2(seeds[b], { cx: start.x, cz: start.z }));
    const typeOf = []; order.forEach((si, n) => { typeOf[si] = n === 0 ? first : rest[n - 1]; });
    // a must-have district (homes) shouldn't land where a vault or cage already took most of the space:
    // swap it with the freest other district (never the start's)
    const freeOf = (si) => { let f = 0, t = 0; for (const b of blocks) if (b.seed === si) for (let z = Math.ceil(b.z0); z < b.z1; z++) for (let x = Math.ceil(b.x0); x < b.x1; x++) { t++; if (!occ[z * W + x]) f++; } return t ? f / t : 0; };
    for (let si = 0; si < seeds.length; si++) if (typeOf[si]?.always && freeOf(si) < 0.5) {
      let best = -1, bf = freeOf(si);
      for (let sj = 0; sj < seeds.length; sj++) if (sj !== si && typeOf[sj] !== first && freeOf(sj) > bf) { bf = freeOf(sj); best = sj; }
      if (best >= 0) [typeOf[si], typeOf[best]] = [typeOf[best], typeOf[si]];
    }
    level.districts = [];
    const farD = Math.max(...blocks.map((b) => Math.hypot(b.cx - start.x, b.cz - start.z)));
    for (let si = 0; si < seeds.length; si++) {
      const def = typeOf[si]; if (!def) continue;
      const mine = blocks.filter((b) => b.seed === si);
      const did = 'd:' + def.id;
      level.districts.push({ id: def.id, name: def.name, blocks: mine.map((b) => [b.x0, b.z0, b.x1, b.z1]) });
      const shared = {}; // lets a district's blocks coordinate (e.g. homes: at least one townhouse)
      mine.forEach((b, bi) => {
        paint.districts.push({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, floor: def.floor });
        const far = Math.hypot(b.cx - start.x, b.cz - start.z) > farD * 0.55;
        const placed = [];
        for (const it of def.build(rng, b, { first: bi === 0, far, shared })) {
          const k = K[it.k]; if (!k) { console.warn('district', def.id, 'builds a missing object:', it.k); continue; }
          // builders lay out with the front at low z; mirror so tall back rows sit north, away from the camera
          it.z = b.z0 + b.z1 - it.z; if (it.yaw != null) it.yaw = Math.PI - it.yaw;
          const sc = it.s ?? 1, fr = k.r * sc;
          if (!inMap(it.x, it.z, 0.3)) continue;
          if (!areaFree(it.x, it.z, Math.max(0.2, fr * 0.6), (tt) => tt === 0 || tt === 2)) continue; // vault, cage, landmark… (may overhang the sidewalk, never the road)
          if (placed.some((q) => Math.hypot(q.x - it.x, q.z - it.z) < (q.r + fr) * (q.r < 0.2 || fr < 0.2 ? 0.5 : 0.6))) continue;
          placed.push({ x: it.x, z: it.z, r: fr });
          const extra = { yaw: it.yaw ?? rng.range(0, Math.PI * 2), s: sc, scene: did };
          if (it.home) extra.home = { x: it.x, z: it.z, r: it.home };
          addObj(it.k, it.x, it.z, extra);
        }
        markRect(b.x0, b.z0, b.x1, b.z1, 2);
        noFill.push({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 });
      });
      // the district's name on the floor of its most central block
      const mx = mine.reduce((a, b) => a + b.cx, 0) / mine.length, mz = mine.reduce((a, b) => a + b.cz, 0) / mine.length;
      const lb = mine.reduce((a, b) => ((b.cx - mx) ** 2 + (b.cz - mz) ** 2 < (a.cx - mx) ** 2 + (a.cz - mz) ** 2 ? b : a), mine[0]);
      if (lb) paint.labels.push({ x: lb.cx, z: lb.z1 + 1.0, text: def.name, w: lb.w }); // on the sidewalk in front
    }
  }
  // ---- region districts (no road grid): split the map into compact regions ----
  let RG = null; // { cs, n, grid (coarse cell → region), regs: [{ idx, def, cells, area, scene }] }
  paint.ponds = []; paint.marks = [];
  if (REGION_DISTRICTS[T.id] && !opts.noDistricts) {
    const defs = REGION_DISTRICTS[T.id];
    const cs = 4, n = Math.ceil(W / cs), grid = new Int8Array(n * n).fill(-1);
    const nR = Math.min(defs.length, Math.max(3, Math.round((W * W) / 1500)));
    const cc = (i, j) => ({ x: (i + 0.5) * cs, z: (j + 0.5) * cs });
    const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
    const si0 = Math.min(n - 1, Math.floor(start.x / cs)), sj0 = Math.min(n - 1, Math.floor(start.z / cs));
    const seeds = [{ i: si0, j: sj0 }];
    while (seeds.length < nR) { // farthest-point seeds, with a little randomness
      let best = null, bd = -1;
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const p = cc(i, j); const d = Math.min(...seeds.map((q) => d2(p, cc(q.i, q.j)))) * (0.75 + rng.next() * 0.5); if (d > bd) { bd = d; best = { i, j }; } }
      seeds.push(best);
    }
    seeds.forEach((q, r) => { grid[q.j * n + q.i] = r; });
    const size = seeds.map(() => 1), cap = seeds.map((q, r) => (r === 0 ? Math.round((n * n) / nR * 0.8) : 1e9)); // the start district stays modest
    for (let guard = 0; guard < n * n * 4 && grid.includes(-1); guard++) { // grow in turns so regions come out similar in size
      let grew = false;
      for (let r = 0; r < seeds.length; r++) {
        if (size[r] >= cap[r]) continue;
        const front = [];
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (grid[j * n + i] === -1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => i + di >= 0 && j + dj >= 0 && i + di < n && j + dj < n && grid[(j + dj) * n + i + di] === r)) front.push(j * n + i);
        if (!front.length) continue;
        // take the frontier cell nearest the seed (a little noise): compact, natural-looking regions
        const sp = cc(seeds[r].i, seeds[r].j);
        let bc = front[0], bd = 1e9;
        for (const c of front) { const d = d2(cc(c % n, Math.floor(c / n)), sp) * (0.85 + rng.next() * 0.3); if (d < bd) { bd = d; bc = c; } }
        grid[bc] = r; size[r]++; grew = true;
      }
      if (!grew) for (let c = 0; c < n * n; c++) if (grid[c] === -1) { const p = cc(c % n, Math.floor(c / n)); grid[c] = seeds.reduce((b, q, r) => (r && d2(p, cc(q.i, q.j)) < d2(p, cc(seeds[b].i, seeds[b].j)) ? r : b), 1); }
    }
    // types: the start district by the start, the rest by rank outward
    const first = defs.find((d) => d.start);
    const rest = defs.filter((d) => d !== first).sort(() => rng.next() - 0.5).slice(0, nR - 1).sort((a, b) => a.rank - b.rank);
    const order = seeds.map((q, r) => r).sort((a, b) => d2(cc(seeds[a].i, seeds[a].j), start) - d2(cc(seeds[b].i, seeds[b].j), start));
    const regs = seeds.map((q, r) => ({ idx: r }));
    order.forEach((r, k) => { regs[r].def = k === 0 ? first : rest[k - 1]; });
    for (const rg of regs) { rg.scene = 'd:' + rg.def.id; rg.cells = []; }
    for (const rg of regs) for (const id of Object.keys(rg.def.palette)) if (!K[id]) console.warn('district', rg.def.id, 'names a missing object:', id); // caught by the console test
    for (let c = 0; c < n * n; c++) regs[grid[c]].cells.push(c);
    const regionAt = (x, z) => { const i = Math.floor(x / cs), j = Math.floor(z / cs); return i < 0 || j < 0 || i >= n || j >= n ? -1 : grid[j * n + i]; };
    // distance (m) from a point to its region's edge, on the coarse grid
    // distance from each coarse cell's centre to the nearest other region, computed once
    const edgeD = new Float32Array(n * n).fill(1e9);
    const others = []; for (let c = 0; c < n * n; c++) others.push(c);
    for (let c = 0; c < n * n; c++) {
      const r = grid[c], ci = c % n, cj = Math.floor(c / n);
      let best = 1e9;
      for (let rad = 1; rad < n && best > (rad - 1) * cs; rad++) { // search outward ring by ring
        for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== rad) continue;
          const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= n || j >= n) continue;
          if (grid[j * n + i] !== r) best = Math.min(best, Math.max(0, Math.hypot(di * cs, dj * cs) - cs / 2));
        }
      }
      edgeD[c] = best;
    }
    const innerAt = (x, z) => { const i = Math.floor(x / cs), j = Math.floor(z / cs); if (i < 0 || j < 0 || i >= n || j >= n) return 0; return Math.min(edgeD[j * n + i], x, z, W - x, W - z); };
    RG = { cs, n, grid, regs, regionAt, innerAt };
    level.districts = regs.map((rg) => ({ id: rg.def.id, name: rg.def.name, region: true, cells: rg.cells.length }));
    for (const rg of regs) {
      // centre: the coarse cell deepest inside the region
      let best = null, bi = -1;
      for (const c of rg.cells) { const p = cc(c % n, Math.floor(c / n)); const inn = innerAt(p.x, p.z); if (inn > bi) { bi = inn; best = p; } }
      rg.center = best; rg.inner = bi;
      const ctx = {
        center: best, inner: bi,
        point(margin) { for (let t = 0; t < 60; t++) { const c = rg.cells[Math.floor(rng.next() * rg.cells.length)]; const x = (c % n + rng.next()) * cs, z = (Math.floor(c / n) + rng.next()) * cs; if (regionAt(x, z) === rg.idx && innerAt(x, z) >= margin && inMap(x, z, 0.5)) return { x, z }; } return null; },
        pond(x, z, r) {
          for (let j = Math.floor(z - r); j <= Math.ceil(z + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
            if (i < 0 || j < 0 || i >= W || j >= W) continue; const c = j * W + i;
            if (Math.hypot(i + 0.5 - x, j + 0.5 - z) <= r && occ[c] === 0 && terr[c] === 0) terr[c] = 3;
          }
          paint.ponds.push({ x, z, r }); (level.ponds = level.ponds || []).push({ x, z, r });
        },
        mark(t, x, z, r) { paint.marks.push({ t, x, z, r }); },
      };
      const placed = [];
      for (const it of rg.def.build(rng, ctx)) {
        const k = K[it.k]; if (!k) { console.warn('district', rg.def.id, 'builds a missing object:', it.k); continue; }
        const fr = k.r * (it.s ?? 1);
        if (!inMap(it.x, it.z, Math.min(fr, 1))) continue;
        if (!areaFree(it.x, it.z, Math.max(0.2, fr * 0.6), it.water ? (tt) => tt === 0 || tt === 3 : (tt) => tt === 0)) continue;
        if (placed.some((q) => Math.hypot(q.x - it.x, q.z - it.z) < (q.r + fr) * (q.r < 0.3 || fr < 0.3 ? 0.5 : 0.6))) continue;
        placed.push({ x: it.x, z: it.z, r: fr });
        const extra = { yaw: it.yaw ?? rng.range(0, Math.PI * 2), s: it.s ?? 1, scene: rg.scene };
        if (it.home) extra.home = { x: it.x, z: it.z, r: it.home };
        addObj(it.k, it.x, it.z, extra);
      }
      for (const q of placed) markArea(q.x, q.z, q.r);
    }
    level.districts = regs.map((rg) => ({ id: rg.def.id, name: rg.def.name, region: true, cells: rg.cells.length, center: rg.center }));
    paint.regions = { cs, n, grid: Array.from(grid), floors: regs.map((rg) => ({ ...rg.def.floor, cx: rg.center.x, cz: rg.center.z, inner: rg.inner })) };
    paint.labels = regs.map((rg) => ({ x: rg.center.x, z: rg.center.z + Math.min(rg.inner, 6) - 0.8, text: rg.def.name, w: Math.min(16, rg.inner * 2) }));
  }
  const regionFor = (x, z) => (RG ? RG.regs[RG.regionAt(x, z)] : null);

  // ---- vignettes: small grouped scenes (campsites, pens, homesteads…) ----
  if (T.vignettes && !opts.noVignettes) {
    const pool = T.vignettes.filter((v) => !v.minW || W >= v.minW);
    const count = Math.max(3, Math.round((W * W) / (T.id === 'garden' ? 340 : 420)));
    const order = opts.vignettes ? opts.vignettes.map((id) => pool.find((v) => v.id === id)).filter(Boolean) : pool.slice().sort(() => rng.next() - 0.5);
    for (let i = 0; i < count; i++) {
      const v = i < order.length ? order[i] : rng.weighted(pool);
      let spot = null;
      const homes = RG ? RG.regs.filter((rg) => rg.def.vignettes.includes(v.id)) : null;
      if (homes && !homes.length) continue; // this scene belongs to a district that isn't on this map
      for (let t = 0; t < 250 && !spot; t++) {
        const x = rng.range(v.r + 1.5, W - v.r - 1.5), z = rng.range(v.r + 1.5, W - v.r - 1.5);
        if (Math.hypot(x - start.x, z - start.z) < v.r + 4) continue;
        if (homes && !homes.includes(regionFor(x, z))) continue;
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
    const tk = T.kinds.filter((k) => k.tier === tier && k.scatter !== false && !(level.districts && k.place === 'block'));
    if (!tk.length && !RG) continue;
    const count = Math.round((W * W / 100) * CFG.density[tier] * densMul * (T.scatterMul ?? 1));
    if (RG) { // each placement: a region (by area), then a kind from its palette at this tier
      const total = RG.regs.reduce((a, rg) => a + rg.cells.length, 0);
      for (let i = 0; i < count; i++) {
        let r = rng.next() * total, rg = RG.regs[0];
        for (const q of RG.regs) { r -= q.cells.length; if (r <= 0) { rg = q; break; } }
        const pal = Object.entries(rg.def.palette).filter(([id]) => K[id] && K[id].tier === tier);
        if (!pal.length) continue; // this district has nothing of this size: leave it to the others
        let w = rng.next() * pal.reduce((a, [, x]) => a + x, 0), id = pal[0][0];
        for (const [kid, x] of pal) { w -= x; if (w <= 0) { id = kid; break; } }
        placeKind(K[id], 14, rg);
      }
      continue;
    }
    for (let i = 0; i < count; i++) placeKind(rng.weighted(tk));
  }

  // food around the start so the first seconds feel good
  const sReg = regionFor(start.x, start.z);
  const t0p = sReg ? Object.keys(sReg.def.palette).map((id) => K[id]).filter((k) => k && k.tier === 0 && !k.mobile) : [];
  const t0 = t0p.length ? t0p : T.kinds.filter((k) => k.tier === 0 && !k.mobile && k.scatter !== false);
  const startN = Math.round(34 * (opts.startFood ?? 1));
  for (let i = 0, placed = 0; i < 300 + startN * 4 && placed < startN; i++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(1.0, 7);
    const x = start.x + Math.cos(a) * d, z = start.z + Math.sin(a) * d;
    const k = rng.pick(t0);
    if (!inMap(x, z, 1)) continue;
    const c = cell(x, z);
    if (terr[c] === 3 || occ[c] === 1) continue;
    occ[c] = 1;
    addObj(k.id, x, z, { s: rng.range(0.8, 1.05), scene: regionFor(x, z)?.scene });
    placed++;
  }

  // ---- close size gaps: if the ladder of edible sizes has a big jump, add a few of the in-between kind ----
  {
    const inPal = (k) => RG && RG.regs.some((rg) => rg.def.palette[k.id]);
    const cand = T.kinds.filter((k) => (RG ? inPal(k) : k.scatter !== false) && !k.wall && !k.pylon && k.place !== 'road');
    for (let round = 0; round < 4; round++) {
      const cnt = {}, fit = {};
      for (const o of level.objects) { const k = K[o.kind]; if (!k || k.wall || k.pylon || o.crate || o.landmark || o.caged || o.treasure) continue; cnt[o.kind] = (cnt[o.kind] || 0) + 1; fit[o.kind] = Math.min(fit[o.kind] ?? 1e9, fitROf(k, o.s)); }
      const fits = level.objects.filter((o) => { const k = K[o.kind]; return k && !k.wall && !k.pylon && !o.crate && !o.landmark && !o.caged && !o.treasure; }).map((o) => fitROf(K[o.kind], o.s)).sort((a, b) => a - b);
      let worst = opts.gapMax ?? 1.5, lo = 0, hi = 0;
      for (let i = 1; i < fits.length; i++) { const r = fits[i] / Math.max(fits[i - 1], CFG.startRadius * CFG.fitRatio); if (r > worst) { worst = r; lo = fits[i - 1]; hi = fits[i]; } }
      if (!hi) break;
      const target = Math.sqrt(Math.max(lo, CFG.startRadius * CFG.fitRatio) * hi);
      const opts2 = cand.filter((k) => { const f = fitROf(k, 1); return f > lo * 1.05 && f < hi / 1.05; })
        .sort((a, b) => Math.abs(Math.log(fitROf(a, 1) / target)) - Math.abs(Math.log(fitROf(b, 1) / target)));
      let added = 0;
      for (const k of opts2) { const have = cnt[k.id] || 0; const regs = RG ? RG.regs.filter((rg) => rg.def.palette[k.id]) : [null]; for (let n = 0; n < 10 && added + have < 4; n++) if (placeKind(k, 40, regs[n % regs.length])) added++; if (added + have >= 3) break; }
      if (!added) break;
    }
  }
  // ---- fill big empty patches with a small natural cluster ----------------
  {
    const filler = T.kinds.filter((k) => k.tier <= 1 && k.scatter !== false && k.place !== 'road' && k.place !== 'walk' && !k.mobile);
    const mid = T.kinds.filter((k) => k.tier === 2 && k.scatter !== false && k.place !== 'road');
    // footprint mask of everything placed so far (vignette items and reserved areas are not all marked in occ)
    const objM = new Uint8Array(N);
    const markM = (x, z, rr) => { for (let j = Math.floor(z - rr); j <= Math.floor(z + rr); j++) for (let i = Math.floor(x - rr); i <= Math.floor(x + rr); i++) if (i >= 0 && j >= 0 && i < W && j < W) objM[j * W + i] = 1; };
    for (const o of level.objects) { const k = K[o.kind]; if (k) markM(o.x, o.z, k.r * (o.s || 1)); }
    for (let pass = 0; pass < 80 && filler.length; pass++) {
      const dist = new Float32Array(N).fill(99);
      for (let i = 0; i < N; i++) if (terr[i] === 1 || terr[i] === 3) dist[i] = 0;
      for (let i = 0; i < N; i++) if (objM[i]) dist[i] = 0;
      for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { const i = z * W + x; if (x) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (z) dist[i] = Math.min(dist[i], dist[i - W] + 1); }
      for (let z = W - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) { const i = z * W + x; if (x < W - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (z < W - 1) dist[i] = Math.min(dist[i], dist[i + W] + 1); }
      let best = 0, bx = 0, bz = 0;
      const fillOk = (x, z) => !noFill.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) && Math.hypot(x - start.x, z - start.z) > 4 && (!landmark || Math.hypot(x - landmark.x, z - landmark.z) > T.landmark.r * landmark.s + 2);
      const free1 = (x, z, rr) => { for (let j = Math.floor(z - rr); j <= Math.floor(z + rr); j++) for (let i = Math.floor(x - rr); i <= Math.floor(x + rr); i++) { if (i < 0 || j < 0 || i >= W || j >= W) return false; const c = j * W + i; if (objM[c] || occ[c] === 1 || terr[c] === 1 || terr[c] === 3 || terr[c] === 4) return false; } return fillOk(x, z); };
      const mark1 = (x, z, rr) => { for (let j = Math.floor(z - rr); j <= Math.floor(z + rr); j++) for (let i = Math.floor(x - rr); i <= Math.floor(x + rr); i++) if (i >= 0 && j >= 0 && i < W && j < W) { occ[j * W + i] = 1; objM[j * W + i] = 1; } };
      for (let z = 4; z < W - 4; z++) for (let x = 4; x < W - 4; x++) { const i = z * W + x; if (dist[i] > best && occ[i] !== 1 && terr[i] !== 4 && fillOk(x + 0.5, z + 0.5)) { best = dist[i]; bx = x + 0.5; bz = z + 0.5; } }
      if (best < 4.5) break;
      const n = 6 + rng.int(0, 4);
      const fr0 = regionFor(bx, bz), pal = fr0 ? Object.keys(fr0.def.palette).map((id) => K[id]).filter((k) => k && k.tier <= 1 && !k.mobile) : [];
      for (let j = 0; j < n; j++) { const a = rng.range(0, 6.28), d = rng.range(0.6, best * 0.7); const k = rng.pick(pal.length ? pal : filler), x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d; if (free1(x, z, k.r * 0.8)) { mark1(x, z, k.r * 0.8); addObj(k.id, x, z, { s: rng.range(0.85, 1.1), scene: regionFor(x, z)?.scene }); } }
      const midP = fr0 ? Object.keys(fr0.def.palette).map((id) => K[id]).filter((k) => k && k.tier === 2) : mid;
      if (midP.length) { const k = rng.pick(midP); if (free1(bx, bz, k.r)) { mark1(bx, bz, k.r); addObj(k.id, bx, bz, { scene: fr0?.scene }); } }
      mark1(bx, bz, 0.6); // never pick the same spot twice
    }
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

  let curve = growthCurve(outsideEdible(), CFG.startRadius, CFG.growK, W);
  const requirement = () => {
    let need = CFG.startRadius * 2;
    if (goal === 'breach') need = Math.max(need, (level.levers.find((l) => l.id === 'L0')?.rating || 0) / 10, (level.crateWeight || CFG.crateWeight) / 10 + 0.1);
    if (goal === 'biggame' && landmark) need = Math.max(need, fitROf(T.landmark, landmark.s) / CFG.fitRatio);
    if (goal === 'predator') need = Math.max(need, (level.rival.r * 2.4) / CFG.fitRatio);
    return need;
  };

  // landmark size: about what you can reach after eating ~80% of the map
  const rAlongEarly = (p) => CFG.startRadius * Math.pow(curve.maxR / CFG.startRadius, p);
  // bigger maps get a bigger rival, so the hunt isn't over too soon
  if (level.rival && !opts.rivalR) level.rival.r = Math.max(CFG.rivalStartR, rAlongEarly(opts.rivalP ?? Math.min(0.62, 0.5 + Math.max(0, W - 60) / 55 * 0.12)));
  if (landmark) {
    const target = CFG.fitRatio * Math.min(curve.rAt(0.55), curve.maxR / 1.15) * 0.93;
    landmark.s = Math.min(1.3, Math.max(0.3, target / fitROf(T.landmark)));
    level.landmarkIndex = level.objects.indexOf(landmark);
  }
  // lever ratings
  // ratings sit at a point along the size range (geometric), e.g. 0.5 → ~2.4 m
  const rAlong = (p) => CFG.startRadius * Math.pow(curve.maxR / CFG.startRadius, p);
  for (const lv of level.levers) {
    const p = lv.cage ? rng.range(0.32, 0.42) : (opts.leverP ?? 0.8) * (lv.outside ? 0.85 : 1);
    lv.rating = Math.max(pullOf(CFG.startRadius) + 4, pullOf(rAlong(p)));
  }
  // crates stay too big to swallow until well after you can drag them
  level.crateWeight = Math.max(CFG.crateWeight, pullOf(rAlong(opts.crateP ?? 0.64)));
  level.crateFit = Math.max(CFG.crateFitR, CFG.fitRatio * rAlong(opts.crateFitP ?? 0.88));
  const crateS = Math.min(1.8, Math.max(1, level.crateFit / CFG.crateFitR));
  for (const o of level.objects) if (o.crate) o.s = crateS;
  for (const pl of level.plates) pl.r = Math.max(CFG.plateRadius, 1.15 * crateS);

  let ok = false, rounds = 0;
  for (; rounds < 10; rounds++) {
    curve = growthCurve(outsideEdible(), CFG.startRadius, CFG.growK, W);
    const need = requirement();
    if (curve.maxR >= need * 1.12) { ok = true; break; }
    if (!addFiller(curve.maxR)) break;
  }
  curve = growthCurve(outsideEdible(), CFG.startRadius, CFG.growK, W);
  const all = allEdible().filter((it) => !it.o.wall);
  level.totalValue = all.reduce((s, it) => s + it.v, 0);
  const full = growthCurve(all, CFG.startRadius, CFG.growK, W);
  level.check = {
    ok, rounds, maxR: +curve.maxR.toFixed(2), need: +requirement().toFixed(2),
    devourReach: +full.shareFrac.toFixed(2), objects: level.objects.length, gate: gateSpec,
  };
  if (goal === 'devour' && full.shareFrac < level.devourTarget + 0.12) level.devourTarget = Math.max(0.45, +(full.shareFrac - 0.12).toFixed(2));

  // a district the vault or a cage swallowed whole has nothing of its own left: don't list it
  if (level.districts) level.districts = level.districts.filter((d) => level.objects.some((o) => o.scene === 'd:' + d.id));
  level.start = start;
  level.noHazards = !!opts.noHazards;
  level.kinds = K;
  return level;
}
