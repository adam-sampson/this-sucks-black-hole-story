// Static level checks (no browser): runs the generator on many maps and
// measures beatability, size-tier gaps, placement, reachability, scenes,
// empty patches and variety. Writes test/out/static.json.
import { writeFileSync } from 'fs';
import { generate, GOAL_IDS, fitROf } from '../../src/gen.js';
import { THEME_IDS } from '../../src/themes.js';
import { CFG, reachOf } from '../../src/config.js';

const N = Number(process.argv[2] || 500);
const SIZES = [['small', 60], ['medium', 85], ['large', 115]];
const maps = [];
for (let i = 0; i < N; i++) {
  const theme = THEME_IDS[i % 4], goal = GOAL_IDS[Math.floor(i / 4) % 4], [size, W] = SIZES[Math.floor(i / 16) % 3];
  maps.push({ theme, goal, size, W, seed: `h${Math.floor(i / 48)}` });
}

const t0 = Date.now();
const results = [];
const layouts = {}; // for variety: key theme|goal|size -> [grid, scenes]
for (const m of maps) {
  const L = generate({ theme: m.theme, goal: m.goal, W: m.W, seed: m.seed });
  const K = L.kinds, W = L.W;
  const objs = L.objects.map((o) => {
    const k = K[o.kind];
    return { ...o, k, foot: k.r * o.s, fit: o.crate && L.crateFit ? L.crateFit : fitROf(k, o.s), wall: !!k.wall, pylon: !!k.pylon };
  });
  const edible = objs.filter((o) => !o.wall && !o.pylon && !o.crate && !o.landmark);

  // 6. size-tier gaps: largest jump between consecutive object sizes
  const kindFit = {};
  const kindCount = {};
  for (const o of edible) { kindCount[o.kind] = (kindCount[o.kind] || 0) + 1; kindFit[o.kind] = Math.min(kindFit[o.kind] ?? 1e9, o.fit); }
  // every free (not caged, not vault) edible object is a rung on the size ladder
  const fits = edible.filter((o) => !o.caged && !o.treasure).map((o) => o.fit).sort((a, b) => a - b);
  let maxGap = 1, gapAt = null;
  for (let i = 1; i < fits.length; i++) { const r = fits[i] / Math.max(fits[i - 1], CFG.startRadius * CFG.fitRatio); if (r > maxGap) { maxGap = r; gapAt = [fits[i - 1], fits[i]]; } }

  // 9. placement: overlaps between non-tiny objects of different scenes, off-map
  let overlaps = 0, offmap = 0; const ovPairs = [];
  const big = objs.filter((o) => o.foot >= 0.4 && !o.wall && !o.pylon);
  const cell = 4, hash = new Map();
  for (const o of big) { const key = `${Math.floor(o.x / cell)},${Math.floor(o.z / cell)}`; (hash.get(key) || hash.set(key, []).get(key)).push(o); }
  for (const o of big) {
    if (o.x - o.foot * 0.6 < 0 || o.z - o.foot * 0.6 < 0 || o.x + o.foot * 0.6 > W || o.z + o.foot * 0.6 > W) offmap++;
    const cx = Math.floor(o.x / cell), cz = Math.floor(o.z / cell);
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) for (const p of hash.get(`${cx + dx},${cz + dz}`) || []) {
      if (p === o || p.x < o.x || (p.x === o.x && p.z <= o.z)) continue;
      if (o.scene && o.scene === p.scene && !o.scene.startsWith('d:')) continue; // vignette pieces may touch; district items may not
      if (o.k.mobile && p.k.mobile) continue; // moving things pass each other anyway
      // road vehicles are long and thin and sit in a lane: use their half-width sideways
      const fo = o.lane ? Math.min(o.foot, 1.0) : o.foot, fp = p.lane ? Math.min(p.foot, 1.0) : p.foot;
      if (Math.hypot(p.x - o.x, p.z - o.z) < (fo + fp) * 0.55) { overlaps++; ovPairs.push([o.kind, p.kind].sort().join('+') + (o.scene || p.scene ? '@' + (o.scene || '') + '/' + (p.scene || '') : '')); }
    }
  }

  // 10. reachability: grid BFS from start around active barriers
  const blocked = new Uint8Array(W * W);
  for (const o of objs) if (o.wall) {
    const hx = Math.abs(Math.cos(o.yaw)) > 0.5 ? 1.75 : 0.2, hz = Math.abs(Math.cos(o.yaw)) > 0.5 ? 0.2 : 1.75;
    for (let z = Math.floor(o.z - hz - 1); z <= Math.ceil(o.z + hz + 1); z++) for (let x = Math.floor(o.x - hx - 1); x <= Math.ceil(o.x + hx + 1); x++) if (x >= 0 && z >= 0 && x < W && z < W && Math.abs(x + 0.5 - o.x) <= hx + 0.3 && Math.abs(z + 0.5 - o.z) <= hz + 0.3) blocked[z * W + x] = 1;
  }
  const seen = new Uint8Array(W * W), q = [Math.floor(L.start.z) * W + Math.floor(L.start.x)];
  seen[q[0]] = 1;
  while (q.length) { const c = q.pop(), x = c % W, z = (c / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= W) continue; const n = nz * W + nx; if (!seen[n] && !blocked[n]) { seen[n] = 1; q.push(n); } } }
  const reachable = (x, z, rad) => { for (let zz = Math.floor(z - rad); zz <= Math.ceil(z + rad); zz++) for (let xx = Math.floor(x - rad); xx <= Math.ceil(x + rad); xx++) if (xx >= 0 && zz >= 0 && xx < W && zz < W && seen[zz * W + xx]) return true; return false; };
  let unreachable = 0;
  for (const o of edible) if (!o.treasure && !o.caged && !reachable(o.x, o.z, o.foot + 1)) unreachable++;
  let leverBad = 0;
  for (const lv of L.levers) if (!reachable(lv.x, lv.z, reachOf(lv.rating / 10) - 0.3)) leverBad++;
  for (const pl of L.plates) if (!reachable(pl.x, pl.z, 1)) leverBad++;

  // 11. scene share among non-tiny edible objects
  const nonTiny = edible.filter((o) => o.k.tier >= 1);
  // districts: how many, how different their object mixes are, and whether each can be reached
  let distInfo = null;
  if (L.districts) {
    const mix = L.districts.map((d) => { const c = {}; let n = 0; for (const o of objs) if (o.scene === 'd:' + d.id) { c[o.kind] = (c[o.kind] || 0) + 1; n++; } for (const k in c) c[k] /= n || 1; return { id: d.id, c, n }; }).filter((m) => m.n > 0);
    let maxOv = 0, pair = null;
    for (let i = 0; i < mix.length; i++) for (let j = i + 1; j < mix.length; j++) {
      let ov = 0; for (const k in mix[i].c) ov += Math.min(mix[i].c[k], mix[j].c[k] || 0);
      if (ov > maxOv) { maxOv = ov; pair = mix[i].id + '/' + mix[j].id; }
    }
    // a district is reachable if any of its objects can be reached
    const unreachD = L.districts.filter((d) => !objs.some((o) => o.scene === 'd:' + d.id && (o.caged || o.treasure || reachable(o.x, o.z, o.foot + 1)))).length; // like check 10: behind a lock you can open counts
    distInfo = { n: mix.length, maxOv: +maxOv.toFixed(2), pair, unreachD };
  }
  const sceneShare = nonTiny.length ? nonTiny.filter((o) => o.scene).length / nonTiny.length : 0;

  // 12. largest empty patch (distance transform on occupied cells)
  const dist = new Float32Array(W * W).fill(1e9);
  // mark each object's footprint, not just its centre (a lodge is 10 m wide)
  for (const o of objs) { const rr = o.foot ?? 0; for (let zz = Math.floor(o.z - rr); zz <= Math.floor(o.z + rr); zz++) for (let xx = Math.floor(o.x - rr); xx <= Math.floor(o.x + rr); xx++) if (xx >= 0 && zz >= 0 && xx < W && zz < W && Math.hypot(xx + 0.5 - o.x, zz + 0.5 - o.z) <= rr + 0.5) dist[zz * W + xx] = 0; }
  // a river is a feature, not empty ground
  if (L.river) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { let dm = 1e9; for (const p of L.river.pts) dm = Math.min(dm, Math.hypot(p.x - x - 0.5, p.z - z - 0.5)); if (dm < L.river.half + 1) dist[z * W + x] = 0; }
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { const i = z * W + x; if (x) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (z) dist[i] = Math.min(dist[i], dist[i - W] + 1); if (x && z) dist[i] = Math.min(dist[i], dist[i - W - 1] + 1.414); if (z && x < W - 1) dist[i] = Math.min(dist[i], dist[i - W + 1] + 1.414); }
  for (let z = W - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) { const i = z * W + x; if (x < W - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (z < W - 1) dist[i] = Math.min(dist[i], dist[i + W] + 1); if (x < W - 1 && z < W - 1) dist[i] = Math.min(dist[i], dist[i + W + 1] + 1.414); if (z < W - 1 && x) dist[i] = Math.min(dist[i], dist[i + W - 1] + 1.414); }
  let emptyR = 0;
  for (let z = 3; z < W - 3; z++) for (let x = 3; x < W - 3; x++) emptyR = Math.max(emptyR, dist[z * W + x]);

  // 13. variety input: coarse layout grid of tier>=2 objects + scene ids
  const G = 8, grid = new Array(G * G).fill(0);
  for (const o of edible) if (o.k.tier >= 2) grid[Math.min(G - 1, Math.floor((o.z / W) * G)) * G + Math.min(G - 1, Math.floor((o.x / W) * G))] += o.foot * o.foot;
  const key = `${m.theme}|${m.goal}|${m.size}`;
  (layouts[key] ||= []).push({ grid, scenes: objs.filter((o) => o.scene && o.scene !== 'trail').map((o) => o.scene) });

  results.push({ ...m, ok: L.check.ok, maxR: L.check.maxR, need: L.check.need, objects: objs.length, maxGap: +maxGap.toFixed(2), gapAt, overlaps, offmap, unreachable, leverBad, ovPairs, sceneShare: +sceneShare.toFixed(2), dist: distInfo, emptyD: +(emptyR * 2).toFixed(1) });
}
// variety: compare consecutive seeds with the same theme/goal/size
const variety = [];
for (const [key, arr] of Object.entries(layouts)) for (let i = 1; i < arr.length; i++) {
  const a = arr[i - 1].grid, b = arr[i].grid;
  const dot = a.reduce((s, v, j) => s + v * b[j], 0), na = Math.hypot(...a), nb = Math.hypot(...b);
  variety.push({ key, layoutDiff: +(1 - dot / (na * nb || 1)).toFixed(2) });
}
const out = { n: results.length, ms: Date.now() - t0, results, variety };
writeFileSync(new URL('../out/static.json', import.meta.url), JSON.stringify(out));
const pass = (f) => results.filter(f).length;
console.log(`static: ${results.length} maps in ${out.ms} ms; beatable ${pass((r) => r.ok)}; tierGap<=1.6 ${pass((r) => r.maxGap <= 1.6)}; overlaps0 ${pass((r) => !r.overlaps)}; unreachable0 ${pass((r) => !r.unreachable && !r.leverBad)}; empty<=12m ${pass((r) => r.emptyD <= 12)}`);
