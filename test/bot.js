// Headless bot: steers the hole toward food / goal pieces; runs the sim fast.
window.__runBot = (maxTime = 900, dt = 1 / 30) => {
  const g = window.__bhs.game;
  const P = g.player;
  let target = null, retarget = 0, stuckFlag = false;
  g.ui.showStuck = () => { stuckFlag = true; };
  g.ui.showResult = () => {};
  g.ui.toast = () => {}; g.ui.tip = () => {};
  const fitL = () => 0.9 * P.r;
  const pick = () => {
    const L = g.level;
    // goal-specific
    if (L.goal === 'breach') {
      const d = g.doors.vault;
      if (d.open) return { x: g.beacon.x, z: g.beacon.z };
      for (const lv of g.levers) if (lv.def.group === 'vault' && !lv.open && Math.round(P.r * 10) >= lv.rating) return { x: lv.x, z: lv.z };
      for (const pl of g.plates) if (!pl.pressed && Math.round(P.r * 10) >= g.plateWeight) {
        const crate = g.objects.find((o) => o.crate && o.state < 2);
        if (crate) {
          const dx = pl.x - crate.x, dz = pl.z - crate.z, m = Math.hypot(dx, dz) || 1;
          const reach = P.r * 2.5 + 0.8;
          const dc = Math.hypot(P.x - crate.x, P.z - crate.z);
          if (dc > reach * 0.9) return { x: crate.x + dx / m * reach * 0.6, z: crate.z + dz / m * reach * 0.6 };
          return { x: pl.x + dx / m * 0.6, z: pl.z + dz / m * 0.6 };
        }
      }
    }
    if (L.goal === 'biggame' && g.landmark && g.landmark.fit < fitL()) return { x: g.landmark.x, z: g.landmark.z };
    if (L.goal === 'predator' && g.rival.alive) {
      const R = g.rival;
      if (P.r * 0.9 > R.r) return { x: R.x, z: R.z, flee: true };
      const d = Math.hypot(R.x - P.x, R.z - P.z);
      if (R.r * 0.9 > P.r && d < R.r + 9) return { x: P.x - (R.x - P.x) / d * 10, z: P.z - (R.z - P.z) / d * 10, flee: true };
    }
    let best = null, bd = 1e9;
    const avoidCrate = L.goal === 'breach' && !g.plates.every((p) => p.pressed);
    for (const o of g.objects) {
      if (o.state >= 2 || o.wall || o.fit >= fitL()) continue;
      if (avoidCrate && o.crate) continue;
      if (o.caged && !(g.doors[o.caged]?.open)) continue;
      if (unreachable.has(o) && g.time - unreachable.get(o) < 10) continue;
      if (o.treasure && !g.doors.vault?.open) continue;
      const d = Math.hypot(o.x - P.x, o.z - P.z) - o.v * 0.5;
      if (d < bd) { bd = d; best = o; }
    }
    return best ? { x: best.x, z: best.z, o: best } : { x: g.W / 2, z: g.W / 2 };
  };
  let wander = 0, wdir = { x: 1, z: 0 }, bestD = 1e9, noProg = 0;
  const W = g.W; let blocked = null, blockedAt = -99, path = null, pathFor = null, pathAt = -99;
  const unreachable = new Map();
  const buildBlocked = () => {
    blocked = new Uint8Array(W * W);
    const rc = P.r * 0.55 + 0.35;
    for (const o of g.objects) {
      if (!o.wall || !o.active || o.state >= 2 || o.fit < 0.9 * P.r) continue;
      for (let z = Math.floor(o.z - o.hz - rc); z <= Math.ceil(o.z + o.hz + rc); z++) for (let x = Math.floor(o.x - o.hx - rc); x <= Math.ceil(o.x + o.hx + rc); x++) {
        if (x < 0 || z < 0 || x >= W || z >= W) continue;
        const cx = Math.max(o.x - o.hx, Math.min(x + 0.5, o.x + o.hx)), cz = Math.max(o.z - o.hz, Math.min(z + 0.5, o.z + o.hz));
        if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < rc) blocked[z * W + x] = 1;
      }
    }
  };
  const astar = (sx, sz, tx, tz) => {
    const S = Math.floor(sz) * W + Math.floor(sx); let T = Math.floor(tz) * W + Math.floor(tx);
    if (S < 0 || T < 0 || S >= W * W || T >= W * W) return null;
    const gS = new Float32Array(W * W).fill(1e9), from = new Int32Array(W * W).fill(-1), closed = new Uint8Array(W * W);
    const open = [[0, S]]; gS[S] = 0; let n = 0;
    const h = (c) => Math.hypot((c % W) - (T % W), Math.floor(c / W) - Math.floor(T / W));
    while (open.length && n++ < 20000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, c] = open.splice(bi, 1)[0];
      if (c === T) { const pts = []; let k = c; while (k !== -1 && k !== S) { pts.push(k); k = from[k]; } return pts.reverse().map((k) => ({ x: (k % W) + 0.5, z: Math.floor(k / W) + 0.5 })); }
      if (closed[c]) continue; closed[c] = 1;
      const cx = c % W, cz = Math.floor(c / W);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= W) continue;
        const nc = nz * W + nx; if (blocked[nc] && nc !== T) continue;
        const ng = gS[c] + (dx && dz ? 1.414 : 1); if (ng < gS[nc]) { gS[nc] = ng; from[nc] = c; open.push([ng + h(nc), nc]); }
      }
    }
    return null;
  };
  g.input.move = () => {
    retarget -= dt;
    if (wander > 0) { wander -= dt; return wdir; }
    if (!target || retarget <= 0) { const nt = pick(); if (!target || Math.hypot(nt.x - target.x, nt.z - target.z) > 0.5) { bestD = 1e9; noProg = 0; } target = nt; retarget = 0.4; }
    const dd = Math.hypot(target.x - P.x, target.z - P.z);
    if (dd < bestD - 0.05) { bestD = dd; noProg = 0; } else if ((noProg += dt) > 2.5) { noProg = 0; bestD = 1e9; wander = 1.5; const a = Math.random() * 6.28; wdir = { x: Math.cos(a), z: Math.sin(a) }; }
    let tx = target.x, tz = target.z;
    if (g.time - blockedAt > 2) { buildBlocked(); blockedAt = g.time; }
    const direct = Math.hypot(tx - P.x, tz - P.z);
    if (direct > 1.5) {
      if (!path || pathFor !== target || g.time - pathAt > 1) { path = astar(P.x, P.z, tx, tz); pathFor = target; pathAt = g.time; if (!path && target.o) unreachable.set(target.o, g.time); }
      if (path && path.length) {
        while (path.length > 1 && Math.hypot(path[0].x - P.x, path[0].z - P.z) < 1.2) path.shift();
        const wp = path[Math.min(2, path.length - 1)]; tx = wp.x; tz = wp.z;
      }
    }
    const dx = tx - P.x, dz = tz - P.z, m = Math.hypot(dx, dz);
    if (m < 0.2) return { x: 0, z: 0 };
    return { x: dx / m, z: dz / m };
  };
  g.input.takeDash = () => P.dashCharge >= 1 && target && target.flee;
  window.__botTarget = () => target;
  const marks = [];
  let next = 30, lastGrow = 0, lastR = P.r, stall = null;
  let lastEatN = 0, lastEatT = 0, maxGap = 0, firstEat = null, t80 = null; const gaps = [];
  let maxNoGrow = 0, chases = 0, prevMode = null, outgrowT = null, stuckCount = 0;
  const origStuck = g.ui.showStuck; g.ui.showStuck = () => { stuckFlag = true; stuckCount++; };
  while (g.running && g.time < maxTime) {
    g.update(dt);
    maxNoGrow = Math.max(maxNoGrow, g.time - lastGrow);
    if (g.rival) { if (g.rival.mode === 'chase' && prevMode !== 'chase') chases++; prevMode = g.rival.mode; if (outgrowT === null && P.r * 0.9 > g.rival.r) outgrowT = g.time; }
    if (P.r > lastR + 0.001) { lastR = P.r; lastGrow = g.time; }
    if (g.stats.eatenCount > lastEatN) { const gap = g.time - lastEatT; if (lastEatN > 0) { maxGap = Math.max(maxGap, gap); gaps.push(gap); } if (firstEat === null) firstEat = g.time; lastEatN = g.stats.eatenCount; lastEatT = g.time; }
    if (!stall && g.time - lastGrow > 40) {
      const t = target || {};
      const near = []; g.query(t.x, t.z, 2, (o) => near.push([o.k.id, +o.x.toFixed(1), +o.z.toFixed(1), +o.fit.toFixed(2), o.state, o.wall, !!o.locked, o.caged]));
      stall = { at: Math.round(g.time), P: [+P.x.toFixed(1), +P.z.toFixed(1), +P.r.toFixed(2)], t: [t.x?.toFixed(1), t.z?.toFixed(1)], near: near.slice(0, 4), dist: Math.hypot((t.x||0) - P.x, (t.z||0) - P.z).toFixed(2) };
      break;
    }
    if (g.paused) g.paused = false;
    if (g.time >= next) { marks.push([Math.round(g.time), +(P.r * 2).toFixed(1), Math.round(100 * g.stats.eatenValue / g.totalValue)]); next += 60; }
  }
  return { goal: g.level.goal, theme: g.level.theme, W: g.W, won: g.result?.win ?? null, time: Math.round(g.time), size: +(P.r * 2).toFixed(1), eaten: Math.round(100 * g.stats.eatenValue / g.totalValue), stuck: stuckFlag, creative: g.result?.creative, marks, stall, firstEat: firstEat && +firstEat.toFixed(1), maxGap: +maxGap.toFixed(1), gapsOver8: gaps.filter(x => x > 8).length, eats: g.stats.eatenCount, maxNoGrow: +maxNoGrow.toFixed(1), chases, outgrowT: outgrowT && Math.round(outgrowT), stuckCount, lostToRival: g.result && !g.result.win };
};
