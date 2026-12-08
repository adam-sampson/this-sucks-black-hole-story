// ============================================================================
// GAME — one running level: scene, hole, physics, goals, rival, gates.
// ============================================================================
import * as THREE from 'three';
import { CFG, DIFFICULTY, pullOf, reachOf, growGain } from './config.js';
import { THEMES, TIER_WEIGHT } from './themes.js';
import { fitROf, valueOf } from './gen.js';
import { partGeometry, patchHoleMaterial, holeUniforms, HoleVisual, makeLabel, groundTexture, MAX_HOLES, plasmaMaterial } from './renderkit.js';
import * as SFX from './audio.js';
import { line } from './messages.js';
import { style, grade } from './style.js';

// Merge several part geometries (each already carrying its own transform) into one.
function mergeParts(parts, colorOf = null) {
  const gs = parts.map((p) => { const g = partGeometry(p); const ng = g.index ? g.toNonIndexed() : g; return ng; });
  let n = 0; for (const g of gs) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = colorOf ? new Float32Array(n * 3) : null;
  let o = 0;
  gs.forEach((g, gi) => {
    const m = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (col) { const c = colorOf(parts[gi]); for (let v = 0; v < m; v++) { col[(o + v) * 3] = c.r; col[(o + v) * 3 + 1] = c.g; col[(o + v) * 3 + 2] = c.b; } }
    o += m; g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

const CELL = 6;
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const plural = (n) => {
  const w = n.charAt(0).toUpperCase() + n.slice(1);
  if (/(sheep|deer|fish)$/.test(n)) return w;
  if (/(sh|ch|x|s)$/.test(n)) return `${w}es`;
  if (/[^aeiou]y$/.test(n)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
};

export class Game {
  constructor(renderer, ui, input) {
    this.renderer = renderer; this.ui = ui; this.input = input;
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
    this.scene = null;
    this.running = false;
    this.quality = 'high';
  }

  // ---------------------------------------------------------------- load ---
  load(level, meta = {}) {
    this.dispose();
    this.labels = [];
    this.level = level; this.meta = meta;
    this.diff = DIFFICULTY[level.rivalDifficulty || this.difficulty] || DIFFICULTY.normal; // campaign levels set their own
    if (level.rivalGrace != null) this.diff = { ...this.diff, grace: level.rivalGrace };
    this.pHist = [];
    const T = this.T = THEMES[level.theme];
    const W = this.W = level.W;
    const scene = this.scene = new THREE.Scene();
    const ST = style();
    const alien = T.id === 'alien';
    scene.background = ST.sky && !alien ? new THREE.Color(ST.sky) : grade(T.sky);
    scene.fog = new THREE.Fog(ST.fog && !alien ? ST.fog : grade(T.fog), 40, 200);
    this.disposables = [];
    const track = (x) => { this.disposables.push(x); return x; };

    // lights
    const hemi = alien ? new THREE.HemisphereLight(0xb8a0ff, 0x302050, 1.3) : new THREE.HemisphereLight(ST.hemi[0], ST.hemi[1], ST.hemi[2]);
    scene.add(hemi);
    const sun = this.sun = alien ? new THREE.DirectionalLight(0xd8e8ff, 1.6) : new THREE.DirectionalLight(ST.sun[0], ST.sun[1]);
    sun.castShadow = this.quality === 'high';
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);

    // ground
    const tex = track(groundTexture(level, T, this.renderer.capabilities.getMaxAnisotropy()));
    const gmat = track(patchHoleMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 })));
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(W, W)), gmat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, W / 2);
    ground.receiveShadow = true;
    scene.add(ground);
    const omat = track(patchHoleMaterial(new THREE.MeshStandardMaterial({ color: grade(T.ground.dark || T.ground.base).multiplyScalar(0.8), roughness: 1 })));
    const outer = new THREE.Mesh(track(new THREE.PlaneGeometry(W * 8, W * 8)), omat);
    outer.rotation.x = -Math.PI / 2; outer.position.set(W / 2, -0.02, W / 2);
    scene.add(outer);
    // low border so the map edge reads clearly
    const bmat = track(new THREE.MeshStandardMaterial({ color: grade(T.fence.color).multiplyScalar(0.7), roughness: 0.9 }));
    for (const [x, z, w, d] of [[W / 2, -0.4, W + 1.6, 0.8], [W / 2, W + 0.4, W + 1.6, 0.8], [-0.4, W / 2, 0.8, W], [W + 0.4, W / 2, 0.8, W]]) {
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.6, d)), bmat);
      b.position.set(x, 0.3, z); b.receiveShadow = true; scene.add(b);
    }
    if (T.id === 'alien') this.addStars(track);

    // objects
    const K = level.kinds;
    const counts = {};
    for (const d of level.objects) counts[d.kind] = (counts[d.kind] || 0) + 1;
    this.kindMeshes = {};
    this.fxTime = { value: 0 };
    for (const [kid, n] of Object.entries(counts)) {
      const k = K[kid];
      const km = { kind: k, parts: [], dirty: false, n: 0 };
      // parts that share a material are merged into one mesh: fewer draw calls, same look
      const groups = new Map();
      for (const part of k.parts) {
        // all plain fixed-colour parts share one mesh (colours ride on the vertices); per-instance '$' parts,
        // glowing parts and effects keep their own
        const key = part.fx ? `fx${groups.size}` : part.e ? `e|${part.c}` : part.c === '$' ? '$' : 'fixed';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(part);
      }
      for (const parts of groups.values()) {
        const part = parts[0];
        const col = part.c === '$' ? new THREE.Color(0xffffff) : grade(part.c);
        const mat = track(part.fx === 'plasma' ? plasmaMaterial(part.c, this.fxTime) : new THREE.MeshStandardMaterial({
          color: col, flatShading: true, roughness: 0.78, metalness: 0,
          emissive: part.e ? col.clone() : new THREE.Color(0), emissiveIntensity: part.e ? 0.7 : 0,
        }));
        const fixed = !part.fx && !part.e && part.c !== '$';
        if (fixed) { mat.color.set(0xffffff); mat.vertexColors = true; }
        const geo = fixed ? mergeParts(parts, (p) => grade(p.c)) : parts.length === 1 ? partGeometry(part) : mergeParts(parts);
        const mesh = new THREE.InstancedMesh(geo, mat, n);
        mesh.castShadow = !part.fx; mesh.receiveShadow = !part.fx;
        mesh.frustumCulled = false;
        mesh.userData.vary = part.c === '$';
        scene.add(mesh);
        km.parts.push(mesh);
      }
      this.kindMeshes[kid] = km;
    }
    this.objects = [];
    this.grid = new Map();
    for (const d of level.objects) {
      const k = K[d.kind];
      const km = this.kindMeshes[d.kind];
      const o = {
        k, km, idx: km.n++, x: d.x, z: d.z, y: 0, yaw: d.yaw, s: d.s, sc: 1,
        fit: d.crate && level.crateFit ? level.crateFit : fitROf(k, d.s), foot: k.r * d.s, h: k.h * d.s, v: valueOf(k, d.s), long: k.long || null, minor: (k.minor || 0) * d.s,
        w: d.crate ? (level.crateWeight || CFG.crateWeight) : (k.wall || d.landmark ? 999 : TIER_WEIGHT[Math.min(5, k.tier)]),
        mobile: k.mobile && !d.mobileOff ? k.mobile : null, lane: d.lane, axis: d.axis,
        state: 0, vx: 0, vz: 0, tiltAng: 0, tiltX: 1, tiltZ: 0, pulledT: 0,
        wall: !!k.wall, group: d.group || null, crate: !!d.crate, landmark: !!d.landmark, treasure: !!d.treasure, caged: d.caged || null,
        active: true, cellKey: null, wt: Math.random() * 3, heading: d.yaw, home: d.home || null,
      };
      if (o.wall) { o.hx = Math.abs(Math.cos(o.yaw)) > 0.5 ? 1.75 : 0.2; o.hz = Math.abs(Math.cos(o.yaw)) > 0.5 ? 0.2 : 1.75; }
      if (k.pylon) { o.pylon = true; o.powered = true; o.fit = CFG.fenceFitR; o.w = 999; o.panels = []; }
      this.objects.push(o);
      this.gridInsert(o);
      // per-instance colour
      for (const mesh of km.parts) {
        if (mesh.userData.vary) {
          const cols = k.colors || [0xcccccc];
          mesh.setColorAt(o.idx, grade(cols[Math.floor(d.c * cols.length) % cols.length]));
        }
      }
      this.writeMatrix(o);
    }
    for (const km of Object.values(this.kindMeshes)) for (const m of km.parts) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    // link each barrier panel to the two pylons at its ends
    for (const o of this.objects) if (o.k.barrier) {
      o.ends = this.objects.filter((p) => p.pylon && p.group === o.group && Math.hypot(p.x - o.x, p.z - o.z) < 1.9);
      for (const p of o.ends) p.panels.push(o);
    }
    this.landmark = this.objects.find((o) => o.landmark) || null;
    this.plateWeight = level.crateWeight || CFG.crateWeight;
    this.dashEnabled = !!level.rival;
    this.ui.setDashVisible(this.dashEnabled);
    // "Next up" ladder: smallest size needed for each kind of object on this map
    const need = {};
    for (const o of this.objects) if (!o.wall && !o.crate && !o.landmark) { const n = o.k.name; if (!need[n] || o.fit < need[n]) need[n] = o.fit; }
    this.ladder = Object.entries(need).map(([name, fit]) => ({ name, r: fit / CFG.fitRatio })).sort((a, b) => a.r - b.r);
    // progress counts each object by its size (√value), so lots of small things you can see add up
    this.mobiles = this.objects.filter((o) => o.mobile);
    for (const o of this.mobiles) if (o.mobile.road && o.lane) o.roadC = (o.axis === 'x' ? o.z : o.x) - o.lane * 1.0; // the road a car belongs to
    this.totalValue = this.objects.reduce((s, o) => s + (o.wall || o.crate || o.landmark ? 0 : Math.sqrt(o.v)), 0);
    this.sortedForCheck = this.objects.slice().sort((a, b) => a.fit - b.fit);

    // player and rival
    this.player = { x: level.start.x, z: level.start.z, r: CFG.startRadius, rDisp: CFG.startRadius, vx: 0, vz: 0, dashT: 0, dashCharge: 0.6, alive: true };
    this.playerVis = new HoleVisual(scene, ST.hole.color, ST.hole);
    this.rival = null;
    if (level.rival) {
      const rv = level.rival;
      this.rival = { x: rv.x, z: rv.z, r: rv.r, rDisp: rv.r, vx: 0, vz: 0, alive: true, mode: 'roam', tx: rv.x, tz: rv.z, retarget: 0, saidNear: false, saidFlee: false, stalkIn: 0, warnT: 0, chaseT: 0, rest: 0, fleeT: 0, chases: 0, escapes: 0 };
      this.rival.stalkIn = this.diff.grace + this.diff.stalkEvery * 0.3;
      this.rivalVis = new HoleVisual(scene, T.rival.color, { ...ST.hole, color: T.rival.color, haloColor: 0xffb0a0, additive: true });
      this.rivalLabel = makeLabel(T.rival.name.toUpperCase(), { color: '#ffd0d0', scale: 0.9 }); this.labels.push([this.rivalLabel, 0.9]);
      scene.add(this.rivalLabel);
    }

    // levers, plates, doors, beacon
    this.doors = {};
    for (const [gid, d] of Object.entries(level.doors)) this.doors[gid] = { id: gid, requires: d.requires, open: false, segs: this.objects.filter((o) => o.group === gid) };
    this.levers = level.levers.map((def) => this.makeLever(def, track));
    this.plates = level.plates.map((def) => this.makePlate(def, track));
    this.beacon = null;
    if (level.beacon) {
      const g = new THREE.Group();
      const bm = track(new THREE.MeshBasicMaterial({ color: 0x7ff3e0, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(1.0, 1.0, 14, 20, 1, true)), bm);
      col.position.y = 7; g.add(col);
      const disc = new THREE.Mesh(track(new THREE.RingGeometry(0.9, 1.4, 32)), track(new THREE.MeshBasicMaterial({ color: 0x7ff3e0, transparent: true, opacity: 0.8, fog: false })));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; g.add(disc);
      const lab = makeLabel('VAULT', { color: '#7ff3e0' }); lab.position.y = 4; g.add(lab); this.labels.push([lab, 1]);
      g.position.set(level.beacon.x, 0, level.beacon.z);
      scene.add(g);
      this.beacon = { x: level.beacon.x, z: level.beacon.z, g, col };
    }
    if (this.landmark) {
      const lab = makeLabel('GOAL', { color: '#ffd84a', scale: 2.2 }); this.labels.push([lab, 2.2]);
      lab.position.set(this.landmark.x, this.landmark.h + 4, this.landmark.z);
      scene.add(lab); this.landmarkLabel = lab;
    }

    // hazards
    this.drops = [];
    this.nextDrop = 6;
    this.dropMat = track(new THREE.MeshBasicMaterial({ color: 0x5fb8ff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    this.dropGeo = track(new THREE.RingGeometry(0.85, 1, 32));

    // state
    this.anim = new Set();
    this.falling = [];
    this.time = 0;
    this.stats = { eatenValue: 0, eatenCount: 0, tiersSeen: new Set([0]) };
    this.result = null;
    this.stuckShown = false;
    this.stuckTimer = 2;
    this.hudTimer = 0;
    this.leverWarnAt = -10;
    SFX.playMusic(this.T.id);
    this.tipsShown = new Set(); this.tipCur = null; this.tipMark = null; this.tipFood = null; this._saidFixture = false; this.ui.hideTip?.();
    this.toastCooldown = {};
    this.running = true;
    this.paused = false;
    this.input.reset();
    this.updateCamera(1, true);
    this.updateHoleUniforms();
    this.flush();
    this.ui.setGoal(this.goalText());
    this.checkTips();
  }

  addStars(track) {
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.5 + 0.1, R = 500;
      pos[i * 3] = this.W / 2 + Math.cos(a) * Math.cos(e) * R; pos[i * 3 + 1] = Math.sin(e) * R; pos[i * 3 + 2] = this.W / 2 + Math.sin(a) * Math.cos(e) * R;
    }
    const g = track(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, track(new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }))));
    const planet = new THREE.Mesh(track(new THREE.SphereGeometry(40, 24, 16)), track(new THREE.MeshBasicMaterial({ color: 0xff9a6a, fog: false })));
    planet.position.set(this.W / 2 - 250, 160, this.W / 2 - 380); this.scene.add(planet);
  }

  // Knife switch: slate board, copper jaws, twin blades on a hinge, black handle.
  makeLever(def, track) {
    const g = new THREE.Group();
    const M = (c, o = {}) => track(new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.6, ...o }));
    const slate = M(0x23252b), copper = M(0xc98a3e, { metalness: 0.7, roughness: 0.35 }), black = M(0x111111, { roughness: 0.4 });
    const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(track(geo), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    add(new THREE.BoxGeometry(1.6, 0.22, 1.2), slate, 0, 0.11, 0);
    const board = add(new THREE.BoxGeometry(1.4, 1.5, 0.16), slate, 0, 0.9, -0.42); board.rotation.x = -0.12;
    for (const x of [-0.32, 0.32]) { add(new THREE.BoxGeometry(0.2, 0.26, 0.2), copper, x, 1.42, -0.3); add(new THREE.BoxGeometry(0.2, 0.18, 0.2), copper, x, 0.42, -0.3); }
    const pivot = new THREE.Group(); pivot.position.set(0, 0.42, -0.3); g.add(pivot);
    for (const x of [-0.32, 0.32]) add(new THREE.BoxGeometry(0.07, 1.05, 0.05), copper, x, 0.5, 0, pivot);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 8), copper, 0, 1.0, 0, pivot).rotation.z = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.09, 0.11, 0.6, 10), black, 0, 1.28, 0, pivot);
    const knob = add(new THREE.SphereGeometry(0.12, 10, 8), black, 0, 1.6, 0, pivot);
    const lampMat = M(0xff4a3a, { emissive: 0xff2a1a, emissiveIntensity: 0.9 });
    add(new THREE.SphereGeometry(0.11, 10, 8), lampMat, 0.62, 0.3, 0.42);
    const label = makeLabel(`PULL ${def.rating}`, { scale: 0.9 }); label.position.y = 2.7; g.add(label); this.labels.push([label, 0.9]);
    g.position.set(def.x, 0, def.z);
    if (def.face) g.rotation.y = Math.atan2(def.face[0], def.face[1]);
    this.scene.add(g);
    return { def, x: def.x, z: def.z, rating: def.rating, progress: 0, open: false, g, pivot, knob, label, labelState: '', lampMat };
  }

  makePlate(def, track) {
    const r = def.r || CFG.plateRadius;
    const mat = track(patchHoleMaterial(new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.4, roughness: 0.5, emissive: 0x000000 }), { rimShade: false }));
    const mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, 0.12, 28)), mat);
    mesh.position.set(def.x, 0.06, def.z); mesh.receiveShadow = true;
    this.scene.add(mesh);
    const label = makeLabel(`WEIGHT ${this.level.crateWeight || CFG.crateWeight}`, { scale: 0.9 }); label.position.set(def.x, 2.4, def.z); this.scene.add(label); this.labels.push([label, 0.9]);
    return { def, x: def.x, z: def.z, r, pressed: false, mesh, mat, label };
  }

  // ---------------------------------------------------------------- grid ---
  key(x, z) { return Math.floor(x / CELL) + Math.floor(z / CELL) * 4096; }
  gridInsert(o) { const k = this.key(o.x, o.z); o.cellKey = k; let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(o); }
  gridRemove(o) { if (o.cellKey == null) return; const a = this.grid.get(o.cellKey); if (a) { const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); } o.cellKey = null; }
  gridMove(o) { const k = this.key(o.x, o.z); if (k !== o.cellKey) { this.gridRemove(o); this.gridInsert(o); } }
  query(x, z, rad, fn) {
    const x0 = Math.floor((x - rad) / CELL), x1 = Math.floor((x + rad) / CELL), z0 = Math.floor((z - rad) / CELL), z1 = Math.floor((z + rad) / CELL);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const a = this.grid.get(i + j * 4096);
      if (!a) continue;
      for (let n = a.length - 1; n >= 0; n--) if (a[n]) fn(a[n]);
    }
  }

  // ------------------------------------------------------------ matrices ---
  writeMatrix(o) {
    if (o.state === 3 || o.dust) { _m.makeScale(0, 0, 0); }
    else {
      _qy.setFromAxisAngle(UP, o.yaw);
      if (o.tiltAng > 0.0001) { _ax.set(o.tiltZ, 0, -o.tiltX).normalize(); _q.setFromAxisAngle(_ax, o.tiltAng).multiply(_qy); } else _q.copy(_qy);
      const sc = o.s * o.sc;
      _m.compose(_p.set(o.x, o.y, o.z), _q, _s.set(sc, sc, sc));
    }
    for (const mesh of o.km.parts) mesh.setMatrixAt(o.idx, _m);
    o.km.dirty = true;
  }
  flush() {
    for (const km of Object.values(this.kindMeshes)) if (km.dirty) { for (const m of km.parts) m.instanceMatrix.needsUpdate = true; km.dirty = false; }
  }

  // -------------------------------------------------------------- update ---
  update(dt) {
    if (!this.running || this.paused) return;
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    const P = this.player;
    this.pHist.push({ t: this.time, x: P.x, z: P.z });
    if (this.pHist.length > 90) this.pHist.splice(0, 30);

    if (this.input.takePause()) { this.ui.pause(); return; }
    if (this.input.takeDash()) this.tryDash();

    // movement
    const dir = this.input.move(this.camera, P.x, P.z);
    this.pushing = Math.hypot(dir.x, dir.z) > 0.5;
    let speed = Math.min(CFG.maxSpeed, CFG.baseSpeed + P.r * CFG.speedPerR);
    if (this.inWater(P.x, P.z)) speed *= 0.55;
    if (P.dashT > 0) { P.dashT -= dt; speed *= CFG.dashMul; }
    const k = 1 - Math.exp(-CFG.accel * dt / Math.max(1, speed * 0.25));
    let tvx = dir.x * speed, tvz = dir.z * speed;
    if (P.dashT > 0 && Math.hypot(dir.x, dir.z) < 0.2) { const m = Math.hypot(P.vx, P.vz) || 1; tvx = (P.vx / m) * speed; tvz = (P.vz / m) * speed; }
    P.vx += (tvx - P.vx) * k; P.vz += (tvz - P.vz) * k;
    P.x += P.vx * dt; P.z += P.vz * dt;
    this.collideHoleWalls(P);
    P.x = clamp(P.x, 0.4, this.W - 0.4); P.z = clamp(P.z, 0.4, this.W - 0.4);
    if (this.dashEnabled) P.dashCharge = Math.min(1, P.dashCharge + CFG.dashPassive * dt); // no hidden charging on levels without dash

    this.holeInteract(P, true, dt);
    if (this.rival && this.rival.alive) this.updateRival(dt);
    this.updateCritters(dt);
    this.updateAnim(dt);
    this.updateFalling(dt);
    this.updateLevers(dt);
    this.updatePlates();
    if (this.T.sprinklers && !this.level.noHazards) this.updateDrops(dt);
    this.fxTime.value = this.time;
    if (this.beacon) { this.beacon.col.material.opacity = 0.25 + 0.15 * Math.sin(this.time * 3); }

    P.rDisp += (P.r - P.rDisp) * (1 - Math.exp(-5 * dt));
    if (this.rival) this.rival.rDisp += (this.rival.r - this.rival.rDisp) * (1 - Math.exp(-5 * dt));

    this.checkGoal();
    this.stuckTimer -= dt;
    if (this.stuckTimer <= 0 && this.running) { this.stuckTimer = CFG.stuckCheckEvery; this.checkStuck(); }
    this.checkTips();

    this.updateCamera(dt);
    this.updateDust(dt);
    this.updateFixtures(dt);
    { // labels keep a readable size on screen as the camera pulls back
      const k = Math.max(1, this.camera.position.distanceTo(_p.set(this.player.x, 0, this.player.z)) / 16);
      for (const [sp, base] of this.labels) sp.scale.set(2.6 * base * k, 0.98 * base * k, 1);
    }
    SFX.setMusicIntensity(this.rival && this.rival.alive ? (this.rival.mode === 'chase' ? 1 : this.rival.mode === 'warn' ? 0.7 : 0.15) : 0.1);
    this.updatePointers();
    this.updateHoleUniforms();
    this.flush();
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) { this.hudTimer = 0.1; this.pushHud(); }
  }

  render() { if (this.scene) this.renderer.render(this.scene, this.camera); }

  tryDash() {
    if (!this.dashEnabled) return;
    const P = this.player;
    if (P.dashCharge < 1 || P.dashT > 0) return;
    P.dashCharge = 0; P.dashT = CFG.dashTime;
    SFX.sfxDash();
  }

  inWater(x, z) {
    for (const pd of this.level.ponds || []) if ((x - pd.x) ** 2 + (z - pd.z) ** 2 < pd.r * pd.r) return true;
    const rv = this.level.river;
    if (!rv) return false;
    let best = 1e9;
    for (const p of rv.pts) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; }
    return Math.sqrt(best) < rv.half;
  }

  collideHoleWalls(h) {
    const rc = h.r * CFG.wallColliderMul;
    this.query(h.x, h.z, rc + 3, (o) => {
      if (!o.wall || !o.active || o.state >= 2) return;
      if (o.fit < CFG.fitRatio * h.r) return; // big enough to eat it: no blocking
      if (this.pushOutOfBox(h, o, rc) && h === this.player && o.k.barrier) {
        // anti-gravity: the field shoves the hole back
        const nx = this._pushN[0], nz = this._pushN[1];
        h.vx += nx * 5; h.vz += nz * 5;
        if (this.time - (this.zapAt || -9) > 0.4) { this.zapAt = this.time; SFX.sfxWarn(); }
        if (!this.saidBarrier) { this.saidBarrier = true; this.say('barrierHit', 'bad'); }
      }
    });
  }
  pushOutOfBox(c, o, rad) {
    const cx = clamp(c.x, o.x - o.hx, o.x + o.hx), cz = clamp(c.z, o.z - o.hz, o.z + o.hz);
    let dx = c.x - cx, dz = c.z - cz;
    const d = Math.hypot(dx, dz);
    if (d >= rad) return false;
    if (d < 1e-4) { // centre inside the box: push along the thin axis
      if (o.hx < o.hz) { dx = c.x >= o.x ? 1 : -1; dz = 0; c.x = o.x + dx * (o.hx + rad); } else { dz = c.z >= o.z ? 1 : -1; dx = 0; c.z = o.z + dz * (o.hz + rad); }
    } else { c.x = cx + (dx / d) * rad; c.z = cz + (dz / d) * rad; }
    this._pushN = [dx / (d || 1), dz / (d || 1)];
    if (c.vx !== undefined) { const nx = dx / (d || 1), nz = dz / (d || 1); const vn = c.vx * nx + c.vz * nz; if (vn < 0) { c.vx -= vn * nx; c.vz -= vn * nz; } }
    return true;
  }

  // Pull and swallow around a hole (player or rival).
  holeInteract(h, isPlayer, dt) {
    const R = reachOf(h.r) * (isPlayer ? 1 : 0.7);
    const P = pullOf(h.r);
    const fitLimit = CFG.fitRatio * h.r;
    this.query(h.x, h.z, Math.max(R, h.r) + 2.5, (o) => {
      if (o.state >= 2 || !o.active) return;
      const dx = h.x - o.x, dz = h.z - o.z;
      const d = Math.hypot(dx, dz) || 0.0001;
      const fits = o.fit < fitLimit;
      if (fits && d < h.r * 0.95 - (o.long ? Math.max(o.minor, o.fit * 0.6) : o.foot) * 0.45) { this.startFall(o, h, isPlayer); return; } // long things start falling once their middle is over the hole
      if (o.wall) return;
      const dEdge = Math.max(0, d - o.foot * 0.5);
      if (dEdge < R && o.w <= P && !o.locked) {
        const f = 1 - dEdge / R;
        // just strong enough should still visibly move it (a crate at exactly your Pull used to barely creep)
        const strength = clamp((P - o.w) / (o.w + 3) + 0.55, 0.55, 1.5);
        const acc = CFG.pullAccel * f * f * strength * (isPlayer ? 1 : 0.6);
        o.vx += (dx / d) * acc * dt; o.vz += (dz / d) * acc * dt;
        if (!fits && d < h.r * 0.7) { o.vx *= 0.82; o.vz *= 0.82; }
        o.tiltAng = Math.min(0.28 * clamp((2 * o.foot) / Math.max(o.h, 0.1), 0.2, 1), f * 0.45); o.tiltX = dx / d; o.tiltZ = dz / d;
        o.pulledT = 0.2;
        this.anim.add(o);
      } else if (!fits && d < h.r + o.foot * 0.6) {
        o.tiltAng = 0.05 + 0.04 * Math.sin(this.time * 28 + o.idx);
        o.tiltX = dx / d; o.tiltZ = dz / d;
        o.pulledT = 0.1;
        this.anim.add(o);
      }
    });
  }

  startFall(o, h, isPlayer) {
    o.state = 2; o.fallHole = h; o.fallT = 0; o.vy = 0;
    this.gridRemove(o); this.anim.delete(o);
    this.falling.push(o);
    if (o.locked) { const pl = this.plates.find((p) => p.crate === o); if (pl) { pl.crate = null; } o.locked = false; }
    const grow = growGain(o.v, h.r, this.W, isPlayer ? CFG.growK : CFG.rivalGrowK * this.rivalAppetite());
    const before = h.r;
    h.r = Math.sqrt(h.r * h.r + grow);
    if (!isPlayer) return;
    // player rewards and reactions
    if (!o.wall && !o.crate && !o.landmark) this.stats.eatenValue += Math.sqrt(o.v);
    this.stats.eatenCount++;
    if (this.dashEnabled) this.player.dashCharge = Math.min(1, this.player.dashCharge + CFG.dashFromEat * (grow / (before * before * Math.PI)));
    SFX.sfxEat(clamp(o.fit / 6, 0, 1));
    if (o.k.prize && isPlayer) { // a cage prize: a big bonus, a full dash and a line
      h.r = Math.sqrt(h.r * h.r + grow * 2);
      if (this.dashEnabled) h.dashCharge = 1;
      this.ui.toast(line('prize', { name: o.k.name }), 'good'); SFX.sfxBadge();
    }
    const tier = Math.min(5, o.k.tier);
    if (tier >= 1 && tier <= 4 && !this.stats.tiersSeen.has(tier) && this.T.tierLines[tier]) {
      this.stats.tiersSeen.add(tier);
      this.ui.toast(this.T.tierLines[tier], 'good'); SFX.sfxGrow();
    }
    if (o.crate) this.say('eatCrate', 'bad');
    if (o.pylon && o.powered) {
      o.powered = false;
      for (const pn of o.panels) this.powerDown(pn);
      if (!this.saidFence) { this.saidFence = true; this.say('fenceEaten', 'good'); }
    }
    if (o.landmark) this.ui.toast(line('landmark', { name: this.T.landmark.name }), 'good');
  }

  // Swallow animation: slide fully inside the opening first (so nothing clips the
  // rim), then drop almost upright with a gentle spin, shrinking into the dark.
  updateFalling(dt) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const o = this.falling[i];
      const h = o.fallHole;
      o.fallT += dt;
      if (o.spin === undefined) o.spin = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 2) / (1 + o.foot);
      const k = 1 - Math.exp(-(o.y < -0.02 ? 5 : 9) * dt);
      o.x += (h.x - o.x) * k; o.z += (h.z - o.z) * k;
      const dx = h.x - o.x, dz = h.z - o.z, d = Math.hypot(dx, dz);
      // long thin things (benches, logs, cars) only need their width to fit: they tip in end first
      const room = Math.max(0, h.r * 0.92 - (o.long ? o.minor : o.foot) * o.sc);
      if (d <= room + h.r * 0.04 || o.fallT > 0.45 || o.y < -0.02) {
        o.vy += 18 * dt * (1 + h.r * 0.12);
        o.y -= o.vy * dt;
      }
      if (o.long) {
        // tip about the short axis so the long axis swings down into the hole
        const c = Math.cos(o.yaw), sn = Math.sin(o.yaw);
        const lx = o.long === 'x' ? c : sn, lz = o.long === 'x' ? -sn : c;
        const side = (lx * (h.x - o.x) + lz * (h.z - o.z)) >= 0 ? 1 : -1; // the end nearer the middle goes down first
        o.tiltX = lx * side; o.tiltZ = lz * side;
        const want = o.y < -0.02 || d <= room + h.r * 0.04 ? 1.35 : 0.35;
        o.tiltAng += (want - o.tiltAng) * Math.min(1, dt * 5);
      } else {
        if (d > 0.01) { o.tiltX = dx / d; o.tiltZ = dz / d; }
        o.tiltAng += (Math.min(0.14, 0.4 * (2 * o.foot) / Math.max(o.h, 0.1)) - o.tiltAng) * Math.min(1, dt * 6);
      }
      if (!o.long) o.yaw += o.spin * dt;
      const sunk = Math.max(0, -o.y - o.h * 0.25);
      o.sc = Math.max(0.05, 1 - sunk / (h.r * 2.2 + o.h));
      if (o.y < -(o.h + h.r * 2.5) || o.fallT > 3) { o.state = 3; this.falling.splice(i, 1); }
      this.writeMatrix(o);
    }
  }

  updateAnim(dt) {
    const fr = this.T.lowGravity ? CFG.frictionLowGrav : CFG.friction;
    for (const o of this.anim) {
      if (o.state >= 2) { this.anim.delete(o); continue; }
      if (o.opening) {
        o.y -= dt * 2.4;
        if (o.y < -1.9) { o.active = false; o.state = 3; this.gridRemove(o); this.anim.delete(o); }
        this.writeMatrix(o); continue;
      }
      o.pulledT -= dt;
      const sp = Math.hypot(o.vx, o.vz);
      if (sp > CFG.maxPullSpeed) { o.vx *= CFG.maxPullSpeed / sp; o.vz *= CFG.maxPullSpeed / sp; }
      const steps = Math.min(8, Math.ceil((sp * dt) / 0.12) || 1);
      for (let st = 0; st < steps; st++) {
        o.x += (o.vx * dt) / steps; o.z += (o.vz * dt) / steps;
        if (sp > 0.001 && steps > 1) this.query(o.x, o.z, o.foot + 3, (w) => { if (w.wall && w.active && w !== o && w.state < 2) this.pushOutOfBox(o, w, Math.max(0.2, o.foot * 0.8)); });
      }
      const damp = Math.exp(-fr * dt);
      o.vx *= damp; o.vz *= damp;
      if (o.pulledT <= 0) o.tiltAng = Math.max(0, o.tiltAng - dt * 1.5);
      if (this.T.lowGravity) { const target = o.pulledT > 0 ? 0.35 + 0.15 * Math.sin(this.time * 3 + o.idx) : 0; o.y += (target - o.y) * Math.min(1, dt * 3); }
      // walls and map edges
      if (sp > 0.001) {
        this.query(o.x, o.z, o.foot + 3, (w) => { if (w.wall && w.active && w !== o && w.state < 2) this.pushOutOfBox(o, w, Math.max(0.2, o.foot * 0.8)); });
        this.separate(o);
        o.x = clamp(o.x, o.foot * 0.5, this.W - o.foot * 0.5); o.z = clamp(o.z, o.foot * 0.5, this.W - o.foot * 0.5);
        this.gridMove(o);
      }
      this.writeMatrix(o);
      if (o.pulledT <= 0 && sp < 0.03 && o.tiltAng <= 0 && Math.abs(o.y) < 0.01) { o.vx = o.vz = 0; o.y = 0; this.anim.delete(o); this.writeMatrix(o); }
    }
  }

  updateCritters(dt) {
    const P = this.player;
    const fitLimit = CFG.fitRatio * P.r;
    const flee = reachOf(P.r) * 1.5;
    // near things move every frame; far ones keep moving too, just updated twice a second
    this._farT = (this._farT || 0) + dt;
    const farStep = this._farT >= 0.5 ? this._farT : 0; if (farStep) this._farT = 0;
    const stamp = (this._mobStamp = (this._mobStamp || 0) + 1);
    const step = (o, dt) => {
      const m = o.mobile;
      if (!m || o.state >= 2 || o.pulledT > 0 || o.locked) return;
      let vx, vz, sp;
      if (m.road && o.uturn) { // turning round at the end of the road: 180° arc into the other lane
        const u = o.uturn; u.t = Math.min(1, u.t + dt / 1.1);
        o.yaw = u.yaw0 + Math.PI * u.t * u.dir;
        const lat = u.lat0 + (u.lat1 - u.lat0) * (0.5 - 0.5 * Math.cos(Math.PI * u.t));
        if (o.axis === 'x') o.z = lat; else o.x = lat;
        const fx = Math.cos(o.yaw), fz = -Math.sin(o.yaw); o.x += fx * m.speed * 0.35 * dt; o.z += fz * m.speed * 0.35 * dt;
        if (u.t >= 1) { o.yaw = u.yaw0 + Math.PI * u.dir; o.lane = -o.lane; o.uturn = null; }
        this.gridMove(o); this.writeMatrix(o); return;
      }
      if (m.road) {
        vx = Math.cos(o.yaw); vz = -Math.sin(o.yaw); sp = m.speed;
        const ahead = Math.hypot(P.x - o.x - vx * 3, P.z - o.z - vz * 3);
        if (ahead < P.r + 1 && o.fit >= fitLimit) sp *= 0.2; // brake for big holes
      } else {
        const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz);
        if (m.flee && o.fit < fitLimit && d < flee) {
          o.heading = Math.atan2(-dz, dx) + Math.sin(this.time * 2 + o.idx) * 0.5; sp = m.speed * 1.5;
        } else {
          o.wt -= dt;
          if (o.wt <= 0) { o.wt = 1 + Math.random() * 3; o.heading += (Math.random() - 0.5) * 2.5; o.idle = Math.random() < 0.35; }
          sp = o.idle ? 0 : m.speed * 0.45;
        }
        vx = Math.cos(o.heading); vz = -Math.sin(o.heading);
        o.yaw += ((o.heading - o.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 6);
      }
      if (o.home) {
        const hx = o.x - o.home.x, hz = o.z - o.home.z, hd = Math.hypot(hx, hz);
        if (hd > o.home.r * 0.8) { o.heading = Math.atan2(hz, -hx); vx = Math.cos(o.heading); vz = -Math.sin(o.heading); if (!sp) sp = m.speed * 0.45; }
      }
      if (!sp) return;
      o.x += vx * sp * dt; o.z += vz * sp * dt;
      if (o.home) { const hx = o.x - o.home.x, hz = o.z - o.home.z, hd = Math.hypot(hx, hz); if (hd > o.home.r) { o.x = o.home.x + (hx / hd) * o.home.r; o.z = o.home.z + (hz / hd) * o.home.r; } }
      if (m.road) {
        if (o.roadC != null) { // knocked sideways? ease back into the lane
          const want = o.roadC + o.lane * 1.0;
          if (o.axis === 'x') o.z += (want - o.z) * Math.min(1, dt * 1.5); else o.x += (want - o.x) * Math.min(1, dt * 1.5);
        }
        // near the map edge and heading out: turn round into the other lane (no more teleporting)
        const along = o.axis === 'x' ? o.x : o.z, out = o.axis === 'x' ? vx : vz;
        if ((along < 2.5 && out < 0) || (along > this.W - 2.5 && out > 0)) {
          const lat = o.axis === 'x' ? o.z : o.x, c = o.roadC ?? lat - (o.lane || 1) * 1.0;
          o.uturn = { t: 0, yaw0: o.yaw, dir: o.axis === 'x' ? (out > 0 ? 1 : -1) * (o.lane > 0 ? 1 : -1) : (out > 0 ? -1 : 1) * (o.lane > 0 ? 1 : -1), lat0: lat, lat1: c - (o.lane || 1) * 1.0 };
        }
      } else {
        if (o.x < 1 || o.x > this.W - 1 || o.z < 1 || o.z > this.W - 1) { o.heading += Math.PI; o.x = clamp(o.x, 1, this.W - 1); o.z = clamp(o.z, 1, this.W - 1); }
        this.query(o.x, o.z, 3, (w) => { if (w.wall && w.active && w.state < 2 && this.pushOutOfBox(o, w, Math.max(0.2, o.foot))) o.heading += Math.PI * 0.6; });
      }
      this.gridMove(o);
      this.writeMatrix(o);
    };
    this.query(P.x, P.z, 34, (o) => { o._mob = stamp; step(o, dt); });
    if (farStep) for (const o of this.mobiles) if (o._mob !== stamp) step(o, farStep);
  }

  // ------------------------------------------------------------- rival ---
  // How hungry the rival is. If you fall far behind, it eats more slowly
  // (a hidden, bounded catch-up) instead of visibly slowing down.
  rivalAppetite() {
    const R = this.rival, P = this.player, ratio = R.r / Math.max(0.1, P.r);
    return this.diff.appetite * (ratio > 1.5 ? Math.max(0.35, (1.5 / ratio) ** 2) : 1);
  }
  // Where the player was CFG.rivalLag seconds ago (the rival's reaction delay).
  laggedPlayer() {
    const h = this.pHist, t = this.time - CFG.rivalLag;
    for (let i = h.length - 1; i >= 0; i--) if (h[i].t <= t) return h[i];
    return h[0] || this.player;
  }

  updateRival(dt) {
    const R = this.rival, P = this.player, D = this.diff;
    const dx = P.x - R.x, dz = P.z - R.z, d = Math.hypot(dx, dz) || 0.001;
    const bigger = R.r * CFG.fitRatio > P.r, smaller = P.r * CFG.fitRatio > R.r;
    const hunting = bigger && this.time > D.grace && !this.result;
    let tx, tz, mul;
    R.rest = Math.max(0, R.rest - dt);
    R.stalkIn -= dt;

    // leave a chase/warning that no longer makes sense
    if ((R.mode === 'chase' || R.mode === 'warn') && !hunting) R.mode = 'roam';
    if (R.mode === 'chase') {
      R.chaseT += dt;
      if (R.chaseT > D.chaseMax || d > CFG.rivalChaseRange * D.giveUp) { // you got away (or it gave up)
        R.mode = 'rest'; R.rest = D.rest; R.escapes++; R.stalkIn = D.stalkEvery;
      }
    }
    if (R.mode === 'rest' && R.rest <= 0) R.mode = 'roam';

    // start the 1 s telegraph when you're in range
    if (hunting && R.mode !== 'chase' && R.mode !== 'warn' && R.mode !== 'rest' && d < CFG.rivalChaseRange) {
      R.mode = 'warn'; R.warnT = D.warn; SFX.sfxGrowl();
      if (!R.saidNear) { R.saidNear = true; this.say('rivalNear', 'bad'); }
    }

    if (R.mode === 'warn') {
      R.warnT -= dt;
      // it stops and stares: a clear, readable beat before it comes for you
      tx = R.x + dx * 0.01; tz = R.z + dz * 0.01; mul = 0.15;
      if (R.warnT <= 0) { R.mode = 'chase'; R.chaseT = 0; R.chases++; }
    } else if (R.mode === 'chase') {
      const lp = this.laggedPlayer(); tx = lp.x; tz = lp.z; mul = CFG.rivalSpeedMul;
    } else if (smaller && d < 28) {
      if (R.mode !== 'flee') { R.mode = 'flee'; R.fleeT = 0; }
      R.fleeT += dt;
      // fleeing tires it out: slower over ~15 s, and it stops dodging the edges, so it gets cornered
      const tired = Math.min(1, R.fleeT / 15);
      let fx = -dx / d, fz = -dz / d;
      const m = 10, W = this.W, ea = 1.6 * (1 - tired * 0.8);
      if (R.x < m) fx += (m - R.x) / m * ea; if (R.x > W - m) fx -= (R.x - (W - m)) / m * ea;
      if (R.z < m) fz += (m - R.z) / m * ea; if (R.z > W - m) fz -= (R.z - (W - m)) / m * ea;
      tx = R.x + fx * 10; tz = R.z + fz * 10; mul = CFG.rivalFleeMul * (1 - 0.45 * tired);
      if (!R.saidFlee) { R.saidFlee = true; this.say('rivalFlee', 'good'); }
    } else if (hunting && R.mode !== 'rest' && R.stalkIn <= 0) {
      // stalk: drift toward your area every so often, so chases actually happen
      R.mode = 'stalk'; mul = 0.62;
      if (!R.stalkTo || R.retarget <= 0) { R.retarget = 3; const a = Math.random() * 6.28; R.stalkTo = { x: P.x + Math.cos(a) * 6, z: P.z + Math.sin(a) * 6 }; }
      R.retarget -= dt; tx = R.stalkTo.x; tz = R.stalkTo.z;
    } else {
      if (R.mode !== 'rest') R.mode = 'roam';
      R.retarget -= dt; mul = R.mode === 'rest' ? 0.5 : 0.62;
      if (R.retarget <= 0 || Math.hypot(R.tx - R.x, R.tz - R.z) < 1.5) {
        R.retarget = 4;
        let best = null;
        for (let i = 0; i < 40; i++) {
          const o = this.objects[Math.floor(Math.random() * this.objects.length)];
          if (o.state >= 2 || o.wall || o.fit >= R.r * CFG.fitRatio) continue;
          const dd = Math.hypot(o.x - R.x, o.z - R.z);
          // while resting it keeps its distance from you
          if (R.mode === 'rest' && Math.hypot(o.x - P.x, o.z - P.z) < CFG.rivalChaseRange) continue;
          if (dd < 40 && (!best || dd < best.dd)) best = { o, dd };
        }
        if (best) { R.tx = best.o.x; R.tz = best.o.z; } else { R.tx = Math.random() * this.W; R.tz = Math.random() * this.W; }
      }
      tx = R.tx; tz = R.tz;
    }
    let sp = Math.min(CFG.maxSpeed, CFG.baseSpeed + R.r * CFG.speedPerR) * mul * (this.inWater(R.x, R.z) ? 0.55 : 1);
    // a chase can always be outrun in the open: never faster than chaseCap (82–96%) of your top speed
    if (R.mode === 'chase') {
      // and it eases off when you're pinned near an edge, so corners aren't death traps
      const edge = Math.min(P.x, P.z, this.W - P.x, this.W - P.z);
      sp = Math.min(sp, (edge < 5 ? D.chaseCap - 0.15 : D.chaseCap) * Math.min(CFG.maxSpeed, CFG.baseSpeed + P.r * CFG.speedPerR));
      // pinned (pushing but barely moving, e.g. wedged against the edge or a building): it creeps, it doesn't pounce
      const h = this.pHist, old = h.length > 15 ? h[h.length - 16] : null;
      if (old && this.pushing) {
        const actual = Math.hypot(P.x - old.x, P.z - old.z) / Math.max(0.01, this.time - old.t);
        const top = Math.min(CFG.maxSpeed, CFG.baseSpeed + P.r * CFG.speedPerR);
        if (actual < 0.4 * top) sp = Math.min(sp, Math.max(1.2, actual * 0.8));
      }
    }
    const ex = tx - R.x, ez = tz - R.z, em = Math.hypot(ex, ez) || 1;
    const k = 1 - Math.exp(-4 * dt);
    R.vx += ((ex / em) * sp - R.vx) * k; R.vz += ((ez / em) * sp - R.vz) * k;
    R.x += R.vx * dt; R.z += R.vz * dt;
    this.collideHoleWalls(R);
    R.x = clamp(R.x, 0.5, this.W - 0.5); R.z = clamp(R.z, 0.5, this.W - 0.5);
    this.holeInteract(R, false, dt);

    // who eats whom
    const dd = Math.hypot(P.x - R.x, P.z - R.z);
    if (bigger && this.time > D.grace && dd < R.r * 0.95 - P.r * 0.45) { this.lose('eatenByRival'); return; }
    if (smaller && dd < P.r * 0.95 - R.r * 0.45) {
      R.alive = false;
      P.r = Math.sqrt(P.r * P.r + CFG.growK * R.r * R.r * 2);
      this.rivalVis.setVisible(false); this.rivalLabel.visible = false;
      this.say('rivalEaten', 'good'); SFX.sfxEat(1);
    }
    this.rivalLabel.position.set(R.x, 2.2 + R.rDisp * 1.2, R.z);
  }

  // ----------------------------------------------------- levers & plates ---
  updateLevers(dt) {
    const P = this.player, R = reachOf(P.r), pull = pullOf(P.r);
    for (const lv of this.levers) {
      if (lv.open) continue;
      const dx = P.x - lv.x, dz = P.z - lv.z, d = Math.hypot(dx, dz) || 1;
      const strongEnough = pull >= lv.rating;
      const state = strongEnough ? 'ok' : 'weak';
      // state shown by text as well as colour: a tick when you're strong enough
      if (state !== lv.labelState) { lv.labelState = state; lv.label.userData.draw(strongEnough ? `PULL ${lv.rating} ✓` : `PULL ${lv.rating}`, strongEnough ? '#7dff9a' : '#ffffff'); }
      if (d < R) {
        if (strongEnough) {
          lv.progress = Math.min(1, lv.progress + dt / CFG.leverPullTime);
          if (lv.progress >= 1) { lv.open = true; lv.lampMat.color.set(0x52e06a); lv.lampMat.emissive.set(0x1a9a3a); lv.label.userData.draw('✓ DONE', '#7dff9a'); SFX.sfxSwitch(); this.gateStep(lv.def.group, 'Switch thrown.'); }
        } else {
          lv.progress = 0.08 + 0.05 * Math.sin(this.time * 30);
          if (this.time - this.leverWarnAt > 6) { this.leverWarnAt = this.time; this.ui.toast(line('leverWeak', { n: lv.rating }), 'bad'); }
        }
        lv.pivot.rotation.x = lv.progress * 1.35;
      } else if (lv.progress < 1) {
        lv.progress = Math.max(0, lv.progress - dt);
        lv.pivot.rotation.x = lv.progress * 1.35;
      }
    }
  }

  updatePlates() {
    for (const pl of this.plates) {
      if (!pl.pressed) { // a tick when you're strong enough to drag the crate onto it
        const ok = pullOf(this.player.r) >= this.plateWeight;
        if (ok !== pl.okState) { pl.okState = ok; pl.label.userData.draw(ok ? `WEIGHT ${this.plateWeight} ✓` : `WEIGHT ${this.plateWeight}`, ok ? '#7dff9a' : '#ffffff'); }
      }
      if (pl.crate) continue;
      this.query(pl.x, pl.z, pl.r + 2, (o) => {
        if (pl.crate || o.state >= 2 || o.wall || o.w < this.plateWeight || o.w >= 999) return;
        if (o.mobile && o.pulledT <= 0) return; // passing traffic and animals don't count; only things you drag there
        if (Math.hypot(o.x - pl.x, o.z - pl.z) < pl.r * 0.8) {
          pl.crate = o; o.locked = true; o.x = pl.x; o.z = pl.z; o.vx = o.vz = 0; o.y = 0.12; o.tiltAng = 0;
          this.gridMove(o); this.writeMatrix(o);
          if (!pl.pressed) {
            pl.pressed = true;
            pl.mat.color.set(0x52d06a); pl.mat.emissive.set(0x1a6030); pl.label.userData.draw('✓ PRESSED', '#7dff9a');
            SFX.sfxPlate(); this.gateStep(pl.def.group, 'Plate pressed.');
          }
        }
      });
    }
  }

  // A lock was released: say how many remain, then try to power the barrier down.
  gateStep(group, what) {
    const d = this.doors[group];
    const left = d ? d.requires.filter((id) => !(this.levers.find((l) => l.def.id === id)?.open || this.plates.find((p) => p.def.id === id)?.pressed)).length : 0;
    if (left > 0) this.ui.toast(`${what} ${left} more lock to go.`, 'good');
    else if (group !== 'vault') this.ui.toast(`${what} The barrier powers down.`, 'good');
    this.checkDoors();
  }

  checkDoors() {
    for (const d of Object.values(this.doors)) {
      if (d.open || !d.requires.length) continue;
      const ok = d.requires.every((id) => this.levers.find((l) => l.def.id === id)?.open || this.plates.find((p) => p.def.id === id)?.pressed);
      if (!ok) continue;
      d.open = true; SFX.sfxPowerDown(); if (d === this.doors.vault) setTimeout(() => SFX.sfxVault(), 600);
      for (const o of d.segs) this.powerDown(o);
      if (d.id === 'vault') this.say('doorOpen', 'good');
    }
  }

  // Barrier panels fade away; pylons go dark and become ordinary snacks.
  powerDown(o) {
    if (o.state >= 2) return;
    if (o.pylon) { if (o.powered) { o.powered = false; o.fit = fitROf(o.k, o.s); o.w = TIER_WEIGHT[1]; } return; }
    if (o.k.barrier && !o.opening) { o.opening = true; this.anim.add(o); }
  }

  // ------------------------------------------------------------ hazards ---
  // Garden sprinklers: a droplet falls from above (shadow warns where), then splashes.
  updateDrops(dt) {
    const P = this.player;
    this.nextDrop -= dt;
    if (this.nextDrop <= 0) {
      this.nextDrop = 6 + Math.random() * 5;
      const a = Math.random() * Math.PI * 2, dd = Math.random() * (3 + P.r);
      const x = clamp(P.x + Math.cos(a) * dd + P.vx * 0.8, 1, this.W - 1), z = clamp(P.z + Math.sin(a) * dd + P.vz * 0.8, 1, this.W - 1);
      const R = 2.2 + P.r * 0.35;
      if (!this.dropGeos) this.dropGeos = { shadow: new THREE.CircleGeometry(1, 32), drop: new THREE.SphereGeometry(1, 16, 12), ring: new THREE.RingGeometry(0.85, 1, 40) };
      const shadow = new THREE.Mesh(this.dropGeos.shadow, new THREE.MeshBasicMaterial({ color: 0x0a1a2a, transparent: true, opacity: 0, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(x, 0.05, z);
      const drop = new THREE.Mesh(this.dropGeos.drop, new THREE.MeshStandardMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.8, roughness: 0.05, metalness: 0.1 }));
      const ds = R * 0.32; drop.scale.set(ds, ds * 1.35, ds); drop.position.set(x, 18, z);
      const ring = new THREE.Mesh(this.dropGeos.ring, new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.07, z);
      this.scene.add(shadow, drop, ring);
      this.drops.push({ x, z, t: 0, shadow, drop, ring, R, splashed: false });
      if (!this.saidDrop) { this.saidDrop = true; this.ui.toast('Sprinkler drop incoming! The splash shoves things around.', 'bad'); }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      const T = 1.2;
      if (d.t < T) {
        const f = d.t / T;
        d.shadow.scale.setScalar(d.R * (0.4 + 0.6 * f)); d.shadow.material.opacity = 0.35 * f;
        d.drop.position.y = 18 * (1 - f * f);
      } else if (!d.splashed) {
        d.splashed = true; SFX.sfxSplash();
        d.drop.visible = false; d.shadow.visible = false;
        const dx = P.x - d.x, dz = P.z - d.z, dist = Math.hypot(dx, dz) || 1;
        if (dist < d.R + P.r * 0.3) {
          P.vx += (dx / dist) * 11; P.vz += (dz / dist) * 11;
          if (!this.toastCooldown.splash || this.time - this.toastCooldown.splash > 8) { this.toastCooldown.splash = this.time; this.say('splash', 'bad'); }
        }
        this.query(d.x, d.z, d.R + 1, (o) => {
          if (o.state >= 2 || o.wall || o.w >= 999 || o.locked) return;
          const ox = o.x - d.x, oz = o.z - d.z, od = Math.hypot(ox, oz) || 1;
          if (od < d.R) { o.vx += (ox / od) * 6; o.vz += (oz / od) * 6; o.pulledT = 0.05; this.anim.add(o); }
        });
      } else {
        const f = (d.t - T) / 0.6;
        d.ring.scale.setScalar(d.R * (0.6 + f * 1.4)); d.ring.material.opacity = Math.max(0, 0.9 * (1 - f));
        if (f >= 1) { for (const m of [d.shadow, d.drop, d.ring]) { this.scene.remove(m); m.material.dispose(); } this.drops.splice(i, 1); }
      }
    }
  }

  // -------------------------------------------------------------- goals ---
  goalText() {
    const L = this.level;
    switch (L.goal) {
      case 'devour': return `Devour ${Math.round(L.devourTarget * 100)}% of ${this.T.place}`;
      case 'biggame': { const n = this.T.landmark.name; return `Swallow ${/^the /i.test(n) ? n : "the " + n}`; }
      case 'breach': return 'Open the vault and get inside';
      case 'predator': return `Survive the ${this.T.rival.name.toLowerCase()}, then eat it`;
    }
    return '';
  }
  progress() {
    const L = this.level, P = this.player;
    const eaten = this.stats.eatenValue / (this.totalValue || 1);
    switch (L.goal) {
      case 'devour': return { p: eaten / L.devourTarget, label: `${Math.round(eaten * 100)}%` };
      case 'biggame': {
        if (!this.landmark || this.landmark.state >= 2) return { p: 1, label: 'Done' };
        const need = this.landmark.fit / CFG.fitRatio;
        return { p: P.r / need, label: `Need size ${(need * 2).toFixed(1)} m` };
      }
      case 'breach': {
        const d = this.doors.vault;
        if (d && d.open) return { p: 0.66, label: 'Gate open: get inside' };
        const parts = d ? d.requires.length : 1;
        const done = d ? d.requires.filter((id) => this.levers.find((l) => l.def.id === id)?.open || this.plates.find((p) => p.def.id === id)?.pressed).length : 0;
        const what = d ? d.requires.map((id) => (id.startsWith('L') ? `lever (Pull ${this.levers.find((l) => l.def.id === id)?.rating})` : `crate on plate (Pull ${this.plateWeight})`)).join(' + ') : '';
        return { p: (done / parts) * 0.6, label: `Gate needs: ${what}` };
      }
      case 'predator': {
        const R = this.rival;
        if (!R || !R.alive) return { p: 1, label: 'Done' };
        return { p: P.r / (R.r / CFG.fitRatio), label: P.r * CFG.fitRatio > R.r ? 'Bigger! Hunt it' : `Rival is ${(R.r * 2).toFixed(1)} m` };
      }
    }
    return { p: 0, label: '' };
  }

  checkGoal() {
    const L = this.level, P = this.player;
    if (!this.running) return;
    let won = false, creative = this.stuckShown;
    switch (L.goal) {
      case 'devour': won = this.stats.eatenValue / this.totalValue >= L.devourTarget; break;
      case 'biggame': won = !!this.landmark && this.landmark.state >= 2; break;
      case 'breach': {
        const b = this.beacon;
        if (b && Math.hypot(P.x - b.x, P.z - b.z) < 1.2 + P.r * 0.6) { won = true; if (!this.doors.vault.open) creative = true; }
        break;
      }
      case 'predator': won = !!this.rival && !this.rival.alive; break;
    }
    if (won) this.win(creative);
  }

  win(creative) {
    this.running = false;
    const eatenFrac = this.stats.eatenValue / (this.totalValue || 1);
    let stars = 1;
    if (this.time <= this.level.parTime) stars++;
    if (eatenFrac >= CFG.threeStarEaten || (this.level.goal === 'devour' && eatenFrac >= Math.min(0.95, this.level.devourTarget + 0.1))) stars++;
    SFX.sfxWin();
    this.result = { win: true, stars, time: this.time, eaten: eatenFrac, creative, size: this.player.r * 2 };
    const msg = this.level.goal === 'breach' ? line('vaultEnter') : line('win');
    setTimeout(() => this.ui.showResult({ ...this.result, title: 'Level complete', line: creative ? line('creativeWin') : msg }), 700);
  }
  lose(key) {
    this.running = false;
    SFX.sfxLose();
    this.player.alive = false;
    this.playerVis.setVisible(false);
    this.result = { win: false, reason: key, stars: 0, time: this.time, eaten: this.stats.eatenValue / (this.totalValue || 1) };
    setTimeout(() => this.ui.showResult({ ...this.result, title: 'Swallowed', line: line(key) }), 600);
  }

  // Can the level still be won? Greedy simulation over what's left.
  checkStuck() {
    if (this.stuckShown || !this.running) return;
    const L = this.level, P = this.player;
    let r2 = P.r * P.r, gain = 0;
    // food behind a closed cage or vault only counts once you'd be strong enough to open it
    const crates = this.objects.some((o) => o.crate && o.state < 2);
    const openable = (gid, r) => {
      const d = this.doors[gid]; if (!d || d.open) return true;
      return d.requires.every((id) => {
        const lv = this.levers.find((l) => l.def.id === id); if (lv) return lv.open || lv.rating <= pullOf(r);
        const pl = this.plates.find((p) => p.def.id === id); if (pl) return pl.pressed || (crates && this.plateWeight <= pullOf(r));
        return true;
      });
    };
    const lockedOf = (o) => (o.caged ? o.caged : o.treasure ? 'vault' : null);
    for (const o of this.sortedForCheck) {
      if (o.state >= 2 || !o.active || o.landmark) continue;
      if (o.fit >= CFG.fitRatio * Math.sqrt(r2)) break;
      const lk = lockedOf(o); if (lk && !openable(lk, Math.sqrt(r2))) continue;
      r2 += growGain(o.v, Math.sqrt(r2), this.W);
      if (!o.wall && !o.crate) gain += Math.sqrt(o.v);
    }
    const maxR = Math.sqrt(r2), maxPull = pullOf(maxR);
    let stuck = false;
    if (L.goal === 'devour') stuck = (this.stats.eatenValue + gain) / this.totalValue < L.devourTarget - 0.005;
    if (L.goal === 'biggame') stuck = this.landmark && this.landmark.state < 2 && this.landmark.fit >= CFG.fitRatio * maxR;
    if (L.goal === 'breach') {
      const d = this.doors.vault;
      if (d && !d.open) {
        const gateOk = d.requires.every((id) => {
          const lv = this.levers.find((l) => l.def.id === id);
          if (lv) return lv.open || lv.rating <= maxPull;
          const pl = this.plates.find((p) => p.def.id === id);
          if (pl) return pl.pressed || this.objects.some((o) => o.state < 2 && !o.wall && o.w >= this.plateWeight && o.w < 999 && o.w <= maxPull);
          return true;
        });
        const fenceRoute = maxR * CFG.fitRatio > CFG.fenceFitR;
        stuck = !gateOk && !fenceRoute;
      }
    }
    if (L.goal === 'predator' && this.rival && this.rival.alive) stuck = this.rival.r >= CFG.fitRatio * maxR;
    if (stuck) {
      this.stuckShown = true;
      SFX.sfxWarn();
      this.ui.showStuck(line('stuck'));
    }
  }

  // Tutorial tips. A tip with `done` stays up until you do it, then ticks itself
  // off; `mark` puts a bouncing marker on what to use (or pulses a HUD box).
  checkTips() {
    const tips = this.level.tips;
    if (!tips || !tips.length) return;
    const P = this.player;
    const cur = this.tipCur;
    if (cur) { // is the current tip done?
      const t = tips[cur.i], d = t.done || 'time:9';
      let ok = false;
      if (d === 'moved') ok = Math.hypot(P.x - cur.x, P.z - cur.z) > 3;
      else if (d.startsWith('ate:')) ok = this.stats.eatenCount - cur.eaten >= +d.slice(4);
      else if (d.startsWith('time:')) ok = this.time - cur.t >= +d.slice(5);
      else if (d === 'nearLever') ok = this.levers.some((l) => !l.def.cage && Math.hypot(l.x - P.x, l.z - P.z) < reachOf(P.r) + 6);
      else if (d === 'lever') ok = this.levers.some((l) => l.open);
      else if (d === 'plate') ok = this.plates.some((p) => p.pressed);
      if (cur.dismissed) ok = true;
      if (ok && d !== 'never') { this.tipCur = null; this.ui.tipDone(); this.setTipMark(null); }
      else { this.updateTipMark(t.mark); return; }
    }
    for (let i = 0; i < tips.length; i++) {
      if (this.tipsShown.has(i)) continue;
      const t = tips[i];
      let show = false;
      if (t.when === 'start') show = true;
      else if (t.when === 'after') show = this.tipsShown.has(i - 1) && !this.tipCur && this.time - (this.tipDoneAt || 0) > 0.8;
      else if (t.when === 'time') show = this.time >= t.at;
      else if (t.when === 'size') show = P.r * 2 >= t.at;
      else if (t.when === 'nearLever') show = this.levers.some((l) => Math.hypot(l.x - P.x, l.z - P.z) < reachOf(P.r) + 6);
      else if (t.when === 'nearPlate') show = this.plates.some((p) => Math.hypot(p.x - P.x, p.z - P.z) < reachOf(P.r) + 7);
      else if (t.when === 'doorOpen') show = this.doors.vault && this.doors.vault.open;
      if (show) {
        // a later trigger (e.g. the door opening) closes an earlier tip that's still waiting
        this.tipsShown.add(i);
        this.tipCur = { i, x: P.x, z: P.z, t: this.time, eaten: this.stats.eatenCount };
        this.ui.tip(t.text, { sticky: true, gesture: t.gesture, onDismiss: () => { if (this.tipCur && this.tipCur.i === i) this.tipCur.dismissed = true; } });
        this.updateTipMark(t.mark);
        break;
      }
    }
  }
  updateTipMark(mark) {
    if (!mark) { this.setTipMark(null); return; }
    if (mark.startsWith('hud:')) { this.setTipMark(null); this.ui.pulseHud(mark.slice(4)); return; }
    const P = this.player; let tg = null;
    if (mark === 'food') { // one thing you can eat; the marker stays on it until it's gone (no hopping between objects)
      const cur = this.tipFood;
      if (cur && cur.state < 2 && Math.hypot(cur.x - P.x, cur.z - P.z) < 18) tg = cur;
      else {
        let bd = 1e9;
        this.query(P.x, P.z, 14, (o) => { if (o.state < 2 && !o.wall && !this.anim.has(o) && o.fit < CFG.fitRatio * P.r * 0.8) { const d = Math.hypot(o.x - P.x, o.z - P.z); if (d > reachOf(P.r) && d < bd) { bd = d; tg = o; } } });
        this.tipFood = tg;
      }
    } else if (mark === 'lever') tg = this.levers.find((l) => !l.open && !l.def.cage) || this.levers.find((l) => !l.open);
    else if (mark === 'plate') tg = this.plates.find((p) => !p.pressed);
    else if (mark === 'crate') tg = this.objects.find((o) => o.crate && o.state < 2 && !this.plates.some((p) => p.crate === o));
    else if (mark === 'beacon') tg = this.beacon;
    else if (mark === 'landmark') tg = this.landmark && this.landmark.state < 2 ? this.landmark : null;
    this.setTipMark(tg);
  }
  setTipMark(tg) {
    if (!this.tipMark) { // a bouncing amber arrow with a ring on the ground
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.95, depthTest: false });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 12), mat); cone.rotation.x = Math.PI; cone.renderOrder = 20; g.add(cone);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), mat.clone()); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 19; g.add(ring);
      g.userData = { cone, ring }; g.visible = false; this.scene.add(g); this.tipMark = g;
    }
    const g = this.tipMark;
    if (!tg) { g.visible = false; return; }
    const sz = Math.max(1, (tg.foot || 1) * 0.9, this.player.r * 0.5), h = (tg.h || 1) * (tg.s || 1);
    g.visible = true; g.position.set(tg.x, 0.05, tg.z);
    g.userData.cone.position.y = h + 0.9 * sz + Math.abs(Math.sin(this.time * 4)) * 0.6 * sz; g.userData.cone.scale.setScalar(sz);
    g.userData.ring.scale.setScalar(sz * (1 + 0.15 * Math.sin(this.time * 4)));
  }

  say(key, style) { this.ui.toast(line(key), style); }

  // The next kind of object the hole will be able to swallow, and how close it is.
  nextUp() {
    const r = this.player.r;
    let prev = CFG.startRadius;
    for (const step of this.ladder) {
      if (step.r > r * 1.001) {
        const p = clamp((r - prev) / Math.max(0.001, step.r - prev), 0, 1);
        return { next: `${plural(step.name)} at ${(step.r * 2).toFixed(1)} m`, nextP: p };
      }
      prev = step.r;
    }
    return { next: '', nextP: 1 };
  }

  // ------------------------------------------------- object collisions ---
  // A moving object pushes against its neighbours instead of passing through
  // them: lighter ones get shoved (and start sliding), heavier ones stand firm.
  // Things already falling into a hole, and specks of dust, skip this.
  // Late game: specks far smaller than you, well outside your reach, fade out so the
  // screen stays readable. They are still there (Devour still counts them) and come
  // back as you get near. Checked a few times a second.
  updateDust(dt) {
    this._dustT = (this._dustT || 0) - dt; if (this._dustT > 0) return; this._dustT = 0.25;
    const P = this.player, lim = P.r * 0.08, far = reachOf(P.r) * 1.3;
    if (P.r < 3 && !this._dustOn) return;
    this._dustOn = true;
    for (const o of this.objects) {
      if (o.state >= 2 || o.wall) continue;
      const dust = o.fit < lim && Math.hypot(o.x - P.x, o.z - P.z) > far;
      if (dust !== !!o.dust) { o.dust = dust; this.writeMatrix(o); }
    }
  }
  // Once a lock's job is done (its barrier is down), the switch and the plate are
  // just more things to eat, and a crate sitting on the plate comes loose.
  updateFixtures(dt) {
    const P = this.player, lim = CFG.fitRatio * P.r;
    const done = (gid) => !gid || !this.doors[gid] || this.doors[gid].open;
    for (const lv of this.levers) {
      if (lv.eatT != null) { // being swallowed: sink, shrink and spin
        lv.eatT += dt; const t = Math.min(1, lv.eatT / 0.6);
        lv.g.position.set(lv.x + (P.x - lv.x) * t, -t * 1.5, lv.z + (P.z - lv.z) * t); lv.g.scale.setScalar(1 - t * 0.9); lv.g.rotation.y += dt * 6;
        if (t >= 1) lv.g.visible = false;
        continue;
      }
      if (!lv.open || !done(lv.def.group) || lim <= 0.85) continue;
      if (Math.hypot(lv.x - P.x, lv.z - P.z) < P.r * 0.95 - 0.35) { lv.eatT = 0; lv.label.visible = false; this.fixtureEaten(0.85); if (!this._saidFixture) { this._saidFixture = true; this.ui.toast(line('fixture'), 'good'); } }
    }
    for (const pl of this.plates) {
      if (!pl.pressed || !done(pl.def.group)) continue;
      if (pl.crate && pl.crate.locked) { pl.crate.locked = false; } // the crate is free to eat now
      if (pl.eatT != null) { pl.eatT += dt; const t = Math.min(1, pl.eatT / 0.5); pl.mesh.position.y = 0.06 - t; pl.mesh.scale.setScalar(1 - t * 0.9); if (t >= 1) pl.mesh.visible = false; continue; }
      if (lim > pl.r && Math.hypot(pl.x - P.x, pl.z - P.z) < P.r * 0.95 - pl.r * 0.45) { pl.eatT = 0; pl.label.visible = false; this.fixtureEaten(pl.r); }
    }
  }
  fixtureEaten(fit) {
    const P = this.player, before = P.r;
    P.r = Math.sqrt(P.r * P.r + growGain(fit * fit, P.r, this.W));
    this.stats.eatenCount++;
    SFX.sfxEat(clamp(fit / 6, 0, 1));
  }
  holes() { return this.rival && this.rival.alive ? [this.player, this.rival] : [this.player]; }
  separate(o) {
    if (o.foot < 0.18 || o.locked) return;
    for (const h of this.holes()) if (Math.hypot(o.x - h.x, o.z - h.z) < h.r * 1.15) return;
    this.query(o.x, o.z, o.foot + 3, (p) => {
      if (p === o || p.wall || !p.active || p.state >= 2 || p.foot < 0.18 || p.opening) return;
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 0.001, min = (o.foot + p.foot) * 0.72;
      if (d >= min) return;
      const over = min - d, nx = dx / d, nz = dz / d;
      const wo = Math.min(o.w, 500) + 1, wp = p.locked || p.w >= 999 ? 1e9 : Math.min(p.w, 500) + 1;
      const shareP = wo / (wo + wp); // how much of the overlap the other object takes
      o.x += nx * over * (1 - shareP); o.z += nz * over * (1 - shareP);
      if (shareP > 0.05) {
        p.x -= nx * over * shareP; p.z -= nz * over * shareP;
        const vn = o.vx * -nx + o.vz * -nz; // hand on some momentum
        if (vn > 0) { p.vx += -nx * vn * shareP; p.vz += -nz * vn * shareP; }
        p.x = clamp(p.x, p.foot * 0.5, this.W - p.foot * 0.5); p.z = clamp(p.z, p.foot * 0.5, this.W - p.foot * 0.5);
        this.gridMove(p); this.writeMatrix(p); this.anim.add(p);
      }
      // lose the velocity pointing into the neighbour
      const vi = o.vx * -nx + o.vz * -nz; if (vi > 0) { o.vx += nx * vi * 0.8; o.vz += nz * vi * 0.8; }
    });
  }

  // ------------------------------------------------- off-screen pointers ---
  // Edge arrows toward things that matter for the goal when they are off screen.
  pointerTargets() {
    const out = [], L = this.level, P = this.player;
    if (L.goal === 'biggame' && this.landmark && this.landmark.state < 2) out.push({ x: this.landmark.x, z: this.landmark.z, t: 'goal' });
    const vd = L.doors && L.doors.vault;
    if (vd && !vd.open) {
      if (this.beacon) out.push({ x: this.beacon.x, z: this.beacon.z, t: 'goal' });
      for (const lv of this.levers) if (lv.def.group === 'vault' && !lv.open) out.push({ x: lv.def.x, z: lv.def.z, t: 'switch' });
      for (const pl of this.plates) if (pl.def.group === 'vault' && !pl.pressed) out.push({ x: pl.def.x, z: pl.def.z, t: 'switch' });
    }
    const R = this.rival;
    if (R && R.alive) {
      const d = Math.hypot(R.x - P.x, R.z - P.z);
      if (L.goal === 'predator' || d < 34) out.push({ x: R.x, z: R.z, t: R.r * CFG.fitRatio >= P.r ? 'danger' : P.r * CFG.fitRatio >= R.r ? 'prey' : 'rival' });
    }
    return out;
  }
  updatePointers() {
    if (!this.ui.setPointers) return;
    const list = [], v = this._pv || (this._pv = new THREE.Vector3());
    const w = innerWidth, h = innerHeight, m = 34, top = 118, bot = h - 34;
    for (const tg of this.pointerTargets()) {
      v.set(tg.x, 0.5, tg.z).project(this.camera);
      let sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      const behind = v.z > 1;
      if (!behind && sx > m && sx < w - m && sy > top && sy < bot) continue; // on screen: no arrow
      if (behind) { sx = w - sx; sy = h - sy; }
      // push the point onto the screen-edge rectangle along the ray from centre
      const cx = w / 2, cy = (top + bot) / 2, dx = sx - cx, dy = sy - cy;
      const k = Math.min(Math.abs((dx > 0 ? w - m - cx : m - cx) / (dx || 1e-6)), Math.abs((dy > 0 ? bot - cy : top - cy) / (dy || 1e-6)));
      list.push({ x: cx + dx * k, y: cy + dy * k, a: Math.atan2(dy, dx), t: tg.t });
    }
    this.ui.setPointers(list);
  }

  pushHud() {
    const P = this.player, pr = this.progress();
    this.ui.setHud({
      prog: clamp(pr.p, 0, 1), progLabel: pr.label, time: this.time,
      size: P.r * 2, pull: pullOf(P.r), dash: P.dashCharge, dashing: P.dashT > 0, ...this.nextUp(),
    });
  }

  // ------------------------------------------------------------- camera ---
  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  updateCamera(dt, snap = false) {
    const P = this.player;
    const r = P.rDisp;
    const aspect = this.camera.aspect;
    let H = 6.5 + r * 5.6;
    if (aspect < 1) H *= 1 + (1 - aspect) * 0.9;
    const D = H * 0.62;
    const tx = P.x, ty = H, tz = P.z + D;
    const k = snap ? 1 : 1 - Math.exp(-4 * dt);
    const c = this.camera.position;
    c.x += (tx - c.x) * k; c.y += (ty - c.y) * k; c.z += (tz - c.z) * k;
    this.camLook = this.camLook || new THREE.Vector3(P.x, 0, P.z);
    this.camLook.x += (P.x - this.camLook.x) * k; this.camLook.z += (P.z - 0.5 - this.camLook.z) * k;
    this.camera.lookAt(this.camLook.x, 0, this.camLook.z - H * 0.05);
    this.scene.fog.near = H * 1.6 + 10; this.scene.fog.far = H * 5 + 80;
    // shadow camera follows the hole
    const sun = this.sun, sz = 18 + r * 6;
    const low = this.T.id === 'alien' ? 0 : style().sunLow;
    sun.position.set(P.x + sz * (0.6 + low * 1.1), sz * (2.2 - low * 1.2) + 20 - low * 8, P.z + sz * (0.35 - low * 0.9));
    sun.target.position.set(P.x, 0, P.z);
    const sc = sun.shadow.camera;
    if (sc.right !== sz) { sc.left = -sz; sc.right = sz; sc.top = sz; sc.bottom = -sz; sc.near = 1; sc.far = sz * 6 + 60; sc.updateProjectionMatrix(); }
  }

  updateHoleUniforms() {
    const U = holeUniforms.uHoles.value;
    for (let i = 0; i < MAX_HOLES; i++) U[i].set(0, 0, 0, 0);
    const P = this.player;
    if (P.alive) U[0].set(P.x, P.z, P.rDisp, 1);
    this.playerVis.update(P.x, P.z, P.rDisp, this.time, P.dashT > 0 ? 0.8 : 0, this.camera);
    if (this.rival && this.rival.alive) {
      const R = this.rival;
      U[1].set(R.x, R.z, R.rDisp, 1);
      const flare = R.mode === 'warn' ? (this.reduceMotion ? 1.2 : 1.2 + Math.sin(this.time * 28) * 0.8) : R.mode === 'chase' ? 0.6 : 0; // no strobing with reduced motion
      this.rivalVis.ringMat.uniforms.uColor.value.lerp(R.mode === 'warn' || R.mode === 'chase' ? this._red || (this._red = new THREE.Color(0xff2a1a)) : this._rivalCol || (this._rivalCol = new THREE.Color(this.T.rival.color)), 1 - Math.exp(-10 * (1 / 60)));
      this.rivalVis.update(R.x, R.z, R.rDisp, this.time, flare, this.camera);
    }
  }

  setQuality(q) {
    this.quality = q;
    if (this.sun) { this.sun.castShadow = q === 'high'; }
    this.renderer.shadowMap.enabled = q === 'high';
    this.scene?.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
  }

  dispose() {
    this.running = false;
    if (!this.scene) return;
    for (const d of this.disposables || []) d.dispose?.();
    // free every geometry and material in the level (a shared one is simply re-uploaded next time it is used)
    this.scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if ((o.isMesh || o.isLine || o.isPoints) && o.geometry) o.geometry.dispose();
      if (o.material && !o.isSprite) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); });
      if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); }
      if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } // each level's sun has its own shadow map
    });
    this.scene = null;
  }
}
