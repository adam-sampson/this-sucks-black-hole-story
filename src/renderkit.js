// Rendering helpers: part geometry, the hole cut-out shader, hole visuals,
// text labels and the painted ground texture.
import * as THREE from 'three';
import { gradeCanvas } from './style.js';

// ---- part geometry (local transform baked in) -----------------------------
const geoCache = new Map();
export function partGeometry(part) {
  const key = JSON.stringify([part.s, part.d, part.p, part.r, part.k]);
  if (geoCache.has(key)) return geoCache.get(key);
  const d = part.d;
  let g;
  switch (part.s) {
    case 'box': g = new THREE.BoxGeometry(d[0], d[1], d[2]); break;
    case 'cyl': g = new THREE.CylinderGeometry(d[0], d[1], d[2], Math.min(d[3] || 10, Math.max(d[0], d[1]) < 0.15 ? 6 : Math.max(d[0], d[1]) < 0.5 ? 10 : 24)); break;
    case 'cone': g = new THREE.ConeGeometry(d[0], d[1], d[2] || 10); break;
    case 'sph': g = (!d[1] && d[0] < 0.06) ? new THREE.IcosahedronGeometry(d[0], 0) : d[1] ? new THREE.SphereGeometry(d[0], d[1], d[2] || 4) : (part.k && Math.min(...part.k) < 0.15) ? new THREE.SphereGeometry(d[0], 8, 4) : d[0] < 0.12 ? new THREE.SphereGeometry(d[0], 6, 4) : d[0] < 0.4 ? new THREE.SphereGeometry(d[0], 9, 6) : new THREE.SphereGeometry(d[0], 12, 8); break;
    case 'ico': g = new THREE.IcosahedronGeometry(d[0], 0); break;
    case 'dome': g = d[0] < 0.3 ? new THREE.SphereGeometry(d[0], 8, 3, 0, Math.PI * 2, 0, Math.PI / 2) : d[0] < 0.5 ? new THREE.SphereGeometry(d[0], 10, 4, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.SphereGeometry(d[0], 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); break;
    case 'torus': g = d[0] < 0.5 ? new THREE.TorusGeometry(d[0], d[1], 4, 12) : new THREE.TorusGeometry(d[0], d[1], 6, 24); break;
    case 'plane': g = new THREE.PlaneGeometry(d[0], d[1], 1, 1); break;
    case 'gable': { // triangular roof: width x, apex height y, length z
      const sh = new THREE.Shape(); sh.moveTo(-d[0] / 2, 0); sh.lineTo(d[0] / 2, 0); sh.lineTo(0, d[1]); sh.closePath();
      g = new THREE.ExtrudeGeometry(sh, { depth: d[2], bevelEnabled: false }); g.translate(0, 0, -d[2] / 2); break;
    }
    default: g = new THREE.BoxGeometry(1, 1, 1);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.r || [0, 0, 0])));
  m.compose(new THREE.Vector3(...(part.p || [0, 0, 0])), q, new THREE.Vector3(...(part.k || [1, 1, 1])));
  g.applyMatrix4(m);
  g.computeBoundingSphere();
  geoCache.set(key, g);
  return g;
}

// ---- hole cut-out shader patch --------------------------------------------
// Ground-like materials discard pixels inside any hole and darken toward the rim.
export const MAX_HOLES = 4;
export const holeUniforms = { uHoles: { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) } };

export function patchHoleMaterial(mat, { rimShade = true } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = holeUniforms.uHoles;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHoleW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHoleW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHoleW;\nuniform vec4 uHoles[${MAX_HOLES}];`)
      .replace('void main() {', `void main() {
        float holeShade = 1.0;
        for (int i = 0; i < ${MAX_HOLES}; i++) {
          vec4 hd = uHoles[i];
          if (hd.w > 0.5) {
            float d = distance(vHoleW.xz, hd.xy);
            if (d < hd.z) discard;
            holeShade = min(holeShade, smoothstep(hd.z, hd.z * 1.35 + 0.35, d));
          }
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${rimShade ? 'diffuseColor.rgb *= mix(0.12, 1.0, holeShade);' : ''}`);
  };
  mat.customProgramCacheKey = () => 'hole' + (rimShade ? 1 : 0);
  return mat;
}

// ---- hole visual: the well you see through the cut-out, plus a glowing rim --
export class HoleVisual {
  constructor(scene, color, hs = {}) {
    hs = { sharp: 14, glowFall: 3.5, swirl: 1, hot: 0.15, coreA: 0.9, glowA: 0.7, additive: true, well: 0.22, ...hs };
    this.group = new THREE.Group();
    const wellGeo = new THREE.CylinderGeometry(1, 1, 1, 40, 6, true);
    const cols = [];
    const pos = wellGeo.attributes.position;
    const top = new THREE.Color(color).multiplyScalar(hs.well), bot = new THREE.Color(0x000000);
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) + 0.5; // 0 bottom .. 1 top
      const c = bot.clone().lerp(top, Math.pow(t, 6));
      cols.push(c.r, c.g, c.b);
    }
    wellGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.well = new THREE.Mesh(wellGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
    this.bottom = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
    this.bottom.rotation.x = -Math.PI / 2;
    this.ringMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: hs.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uBoost: { value: 0 },
        uSharp: { value: hs.sharp }, uGlowFall: { value: hs.glowFall }, uSwirl: { value: hs.swirl }, uHot: { value: hs.hot }, uCoreA: { value: hs.coreA }, uGlowA: { value: hs.glowA }, uDoppler: { value: hs.doppler ?? 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uColor; uniform float uBoost;
        uniform float uSharp; uniform float uGlowFall; uniform float uSwirl; uniform float uHot; uniform float uCoreA; uniform float uGlowA; uniform float uDoppler;
        void main(){
          vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float d = r - 0.645;
          if (d < -0.01) discard;
          float core = exp(-abs(d) * uSharp);
          float glow = exp(-max(d, 0.0) * uGlowFall);
          float swirl = mix(1.0, 0.45 + 0.55 * sin(a * 5.0 - uTime * 3.0 + r * 9.0), uSwirl);
          float edge = smoothstep(1.0, 0.85, r);
          float beam = 1.0 + uDoppler * cos(a + 2.6 + 0.15 * sin(uTime * 0.7));
          float alpha = (core * uCoreA + glow * uGlowA) * swirl * edge * beam * (0.85 + uBoost);
          vec3 col = mix(uColor, vec3(1.0), clamp(core * uHot, 0.0, 1.0)) * (1.0 + uBoost * 0.5);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }`,
    });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    // Halo: the lensed light of the disc, seen as a thin bright ring that faces the
    // camera and arcs above and below the hole (stylised Gargantua look).
    this.haloMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(hs.haloColor ?? color) }, uA: { value: hs.halo ?? 0 }, uBoost: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uColor; uniform float uA; uniform float uBoost;
        void main(){
          vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float d = r - 0.8;
          float core = exp(-d * d * 900.0);
          float soft = exp(-d * d * 90.0) * 0.45;
          float streak = 0.82 + 0.18 * sin(a * 31.0 + uTime * 1.5 + r * 40.0);
          float beam = 0.75 + 0.45 * cos(a + 3.1);
          float alpha = (core + soft) * streak * beam * uA * (1.0 + uBoost);
          vec3 col = mix(uColor, vec3(1.0), clamp(core * 0.85, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }`,
    });
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.haloMat);
    this.halo.renderOrder = 5;
    this.halo.frustumCulled = false;
    this.group.add(this.well, this.bottom, this.ring, this.halo);
    scene.add(this.group);
    this.r = 1;
  }
  update(x, z, r, t, boost = 0, camera = null) {
    const depth = Math.max(3, r * 4);
    this.group.position.set(x, 0, z);
    this.well.scale.set(r, depth, r);
    this.well.position.y = -depth / 2 + 0.001;
    this.bottom.scale.set(r, r, r);
    this.bottom.position.y = -depth + 0.01;
    const rr = r * 1.55 * 2;
    this.ring.scale.set(rr, rr, 1);
    this.ring.position.y = 0.04;
    this.ringMat.uniforms.uTime.value = t;
    this.ringMat.uniforms.uBoost.value = boost;
    if (camera && this.haloMat.uniforms.uA.value > 0) {
      this.halo.visible = true;
      this.halo.quaternion.copy(camera.quaternion);
      const hs = r * 2 * 1.3; // ring sits at 0.8 of the half-size → about 1.04 r
      this.halo.scale.set(hs, hs, 1);
      this.halo.position.y = r * 0.12;
      this.haloMat.uniforms.uTime.value = t;
      this.haloMat.uniforms.uBoost.value = boost;
    } else this.halo.visible = false;
  }
  setVisible(v) { this.group.visible = v; }
  dispose(scene) { scene.remove(this.group); }
}

// ---- text label sprite ----------------------------------------------------
export function makeLabel(text, { color = '#ffffff', bg = 'rgba(20,10,40,0.82)', scale = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.6 * scale, 0.98 * scale, 1);
  sp.renderOrder = 10;
  sp.userData.draw = (t, col = color, b = bg) => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 96);
    g.fillStyle = b;
    const rr = 26;
    g.beginPath(); if (g.roundRect) g.roundRect(6, 8, 244, 80, rr); else g.rect(6, 8, 244, 80); g.fill();
    g.fillStyle = col;
    let fs = 46; g.font = `bold ${fs}px system-ui, sans-serif`;
    while (fs > 22 && g.measureText(t).width > 224) { fs -= 2; g.font = `bold ${fs}px system-ui, sans-serif`; } // long text shrinks to fit
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, 128, 50);
    tex.needsUpdate = true;
  };
  sp.userData.draw(text);
  return sp;
}

// ---- painted ground -------------------------------------------------------
export function groundTexture(level, theme, maxAniso = 4) {
  const W = level.W;
  const ppu = Math.min(16, Math.floor(2048 / W)); // pixels per world unit
  const S = W * ppu;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const G = theme.ground;
  const P = level.paint;
  const rnd = mulberry(level.W * 7 + 13);
  g.fillStyle = G.base; g.fillRect(0, 0, S, S);
  // soft variation patches
  for (const p of P.patches) {
    g.fillStyle = theme.id === 'garden' ? G.grass : (G.dark || G.base);
    g.globalAlpha = theme.id === 'garden' ? 0.55 : 0.35;
    blob(g, p.x * ppu, p.z * ppu, p.r * ppu, rnd);
  }
  g.globalAlpha = 1;
  if (theme.id === 'garden') {
    g.fillStyle = G.dot;
    for (let i = 0; i < W * W * 0.6; i++) { g.globalAlpha = 0.5; g.fillRect(rnd() * S, rnd() * S, ppu * 0.25, ppu * 0.25); }
    g.globalAlpha = 1;
  }
  if (theme.id === 'alien') {
    for (const cr of P.craters) {
      const x = cr.x * ppu, z = cr.z * ppu, r = cr.r * ppu;
      const gr = g.createRadialGradient(x, z, r * 0.2, x, z, r);
      gr.addColorStop(0, G.crater); gr.addColorStop(0.8, G.crater); gr.addColorStop(0.92, '#8a6ac0'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = G.glow; g.globalAlpha = 0.35; g.lineWidth = ppu * 0.15;
    for (let i = 0; i < W / 6; i++) {
      g.beginPath(); let x = rnd() * S, z = rnd() * S; g.moveTo(x, z);
      for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * ppu * 8; z += (rnd() - 0.5) * ppu * 8; g.lineTo(x, z); }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  for (const path of P.paths) {
    g.strokeStyle = G.path; g.lineWidth = ppu * 1.6; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(p.x * ppu, p.z * ppu) : g.moveTo(p.x * ppu, p.z * ppu))); g.stroke();
  }
  if (P.regions) paintRegions(g, P.regions, ppu, rnd);
  for (const pd of P.ponds || []) { // ponds: a sandy rim, then water
    g.fillStyle = '#c9b88a'; g.beginPath(); g.arc(pd.x * ppu, pd.z * ppu, (pd.r + 0.7) * ppu, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f7fb8'; g.beginPath(); g.arc(pd.x * ppu, pd.z * ppu, (pd.r + 0.15) * ppu, 0, Math.PI * 2); g.fill();
    g.fillStyle = G.water || '#4aa3df'; g.beginPath(); g.arc(pd.x * ppu, pd.z * ppu, pd.r * ppu, 0, Math.PI * 2); g.fill();
  }
  for (const m of P.marks || []) if (m.t === 'pad') { // landing pad: yellow ring and an H
    const x = m.x * ppu, z = m.z * ppu, r = m.r * ppu;
    g.fillStyle = '#3d4049'; g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffd23f'; g.lineWidth = ppu * 0.4; g.beginPath(); g.arc(x, z, r * 0.88, 0, Math.PI * 2); g.stroke();
    g.lineWidth = ppu * 0.7; g.beginPath(); g.moveTo(x - r * 0.4, z - r * 0.45); g.lineTo(x - r * 0.4, z + r * 0.45); g.moveTo(x + r * 0.4, z - r * 0.45); g.lineTo(x + r * 0.4, z + r * 0.45); g.moveTo(x - r * 0.4, z); g.lineTo(x + r * 0.4, z); g.stroke();
  }
  // district floors: each block painted in its district's look, name on the floor
  for (const d of P.districts || []) paintFloor(g, d, ppu, rnd);
  if (P.river) {
    g.strokeStyle = '#2f7fb8'; g.lineWidth = (P.river.half * 2 + 0.8) * ppu; g.lineCap = 'round';
    g.beginPath(); P.river.pts.forEach((p, i) => (i ? g.lineTo(p.x * ppu, p.z * ppu) : g.moveTo(p.x * ppu, p.z * ppu))); g.stroke();
    g.strokeStyle = G.water; g.lineWidth = P.river.half * 2 * ppu;
    g.beginPath(); P.river.pts.forEach((p, i) => (i ? g.lineTo(p.x * ppu, p.z * ppu) : g.moveTo(p.x * ppu, p.z * ppu))); g.stroke();
  }
  if (P.roads.length) {
    for (const rd of P.roads) {
      const c0 = (rd.c - 3.5) * ppu, w = 7 * ppu;
      g.fillStyle = G.walk;
      if (rd.axis === 'x') g.fillRect(0, c0, S, w); else g.fillRect(c0, 0, w, S);
    }
    for (const rd of P.roads) {
      const c0 = (rd.c - 2) * ppu, w = 4 * ppu;
      g.fillStyle = G.road;
      if (rd.axis === 'x') g.fillRect(0, c0, S, w); else g.fillRect(c0, 0, w, S);
    }
    g.fillStyle = G.line;
    for (const rd of P.roads) {
      for (let a = 0; a < S; a += ppu * 3) {
        if (rd.axis === 'x') g.fillRect(a, rd.c * ppu - ppu * 0.08, ppu * 1.5, ppu * 0.16);
        else g.fillRect(rd.c * ppu - ppu * 0.08, a, ppu * 0.16, ppu * 1.5);
      }
    }
  }
  for (const lb of P.labels || []) {
    const fs = Math.min(0.75, (lb.w * 0.9) / (lb.text.length * 0.62)) * ppu;
    g.font = `800 ${fs}px Inter, "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillText(lb.text, lb.x * ppu, lb.z * ppu + fs * 0.06);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(lb.text, lb.x * ppu, lb.z * ppu);
  }
  gradeCanvas(g, S, S);
  // map edge
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = ppu * 0.6; g.strokeRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// Region districts: each region's coarse cells clipped together, tinted and patterned; edges drawn where regions meet
function paintRegions(g, R, ppu, rnd) {
  const { cs, n, grid, floors } = R, c = cs * ppu;
  floors.forEach((F, r) => {
    const path = new Path2D(); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let k = 0; k < n * n; k++) if (grid[k] === r) { const i = k % n, j = Math.floor(k / n); path.rect(i * c, j * c, c + 0.5, c + 0.5); x0 = Math.min(x0, i * c); z0 = Math.min(z0, j * c); x1 = Math.max(x1, (i + 1) * c); z1 = Math.max(z1, (j + 1) * c); }
    g.save(); g.clip(path);
    g.globalAlpha = F.alpha; g.fillStyle = F.tint; g.fillRect(x0, z0, x1 - x0, z1 - z0); g.globalAlpha = 1;
    const w = x1 - x0, h = z1 - z0, area = (w * h) / (ppu * ppu);
    g.fillStyle = F.dot; g.strokeStyle = F.dot;
    if (F.pattern === 'flowers') { for (let i = 0; i < area * 0.5; i++) { g.globalAlpha = 0.7; g.fillRect(x0 + rnd() * w, z0 + rnd() * h, ppu * 0.18, ppu * 0.18); } }
    else if (F.pattern === 'needles' || F.pattern === 'chips' || F.pattern === 'sand' || F.pattern === 'soil') { g.globalAlpha = 0.45; for (let i = 0; i < area * 0.8; i++) g.fillRect(x0 + rnd() * w, z0 + rnd() * h, ppu * 0.3, ppu * 0.12); }
    else if (F.pattern === 'patches') { g.globalAlpha = 0.5; for (let i = 0; i < area / 30; i++) blob(g, x0 + rnd() * w, z0 + rnd() * h, ppu * (0.8 + rnd() * 1.6), rnd); }
    else if (F.pattern === 'rows' || F.pattern === 'furrows') { g.globalAlpha = 0.45; const st = (F.pattern === 'rows' ? 1.6 : 1.1) * ppu; for (let z = z0; z < z1; z += st) g.fillRect(x0, z, w, st * 0.45); }
    else if (F.pattern === 'blanket') { // one big checked blanket laid on the grass at the district's centre
      const half = Math.max(5, Math.min(F.inner * 0.95, 13)) * ppu, bx = F.cx * ppu - half, bz = F.cz * ppu - half, st = 2 * ppu;
      g.globalAlpha = 0.25; g.fillStyle = '#000'; g.fillRect(bx + ppu * 0.3, bz + ppu * 0.4, half * 2, half * 2); g.globalAlpha = 1;
      for (let z = 0, a = 0; z < half * 2; z += st, a++) for (let x = 0, b = 0; x < half * 2; x += st, b++) { g.fillStyle = (a + b) % 2 ? '#f4efe6' : F.dot; g.fillRect(bx + x, bz + z, Math.min(st, half * 2 - x), Math.min(st, half * 2 - z)); }
      g.strokeStyle = '#a82a20'; g.lineWidth = ppu * 0.3; g.strokeRect(bx, bz, half * 2, half * 2);
    }
    else if (F.pattern === 'veins') { g.globalAlpha = 0.5; g.lineWidth = ppu * 0.12; for (let i = 0; i < area / 20; i++) { g.beginPath(); let x = x0 + rnd() * w, z = z0 + rnd() * h; g.moveTo(x, z); for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * ppu * 6; z += (rnd() - 0.5) * ppu * 6; g.lineTo(x, z); } g.stroke(); } }
    else if (F.pattern === 'plates' || F.pattern === 'grid') { g.globalAlpha = F.pattern === 'plates' ? 0.35 : 0.3; g.lineWidth = ppu * 0.08; const st = (F.pattern === 'plates' ? 3 : 2) * ppu; for (let x = x0; x <= x1; x += st) { g.beginPath(); g.moveTo(x, z0); g.lineTo(x, z1); g.stroke(); } for (let z = z0; z <= z1; z += st) { g.beginPath(); g.moveTo(x0, z); g.lineTo(x1, z); g.stroke(); } }
    else if (F.pattern === 'ring') { g.globalAlpha = 0.25; for (let i = 0; i < area / 25; i++) { g.beginPath(); g.arc(x0 + rnd() * w, z0 + rnd() * h, ppu * (1 + rnd() * 2), 0, Math.PI * 2); g.lineWidth = ppu * 0.15; g.stroke(); } }
    g.globalAlpha = 1; g.restore();
  });
  // edges between regions: a soft line in the neighbouring district's edge colour
  g.lineWidth = ppu * 0.35; g.lineCap = 'round';
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = grid[j * n + i];
    if (i + 1 < n && grid[j * n + i + 1] !== r) { g.strokeStyle = floors[r].edge; g.globalAlpha = 0.55; g.beginPath(); g.moveTo((i + 1) * c, j * c); g.lineTo((i + 1) * c, (j + 1) * c); g.stroke(); }
    if (j + 1 < n && grid[(j + 1) * n + i] !== r) { g.strokeStyle = floors[r].edge; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(i * c, (j + 1) * c); g.lineTo((i + 1) * c, (j + 1) * c); g.stroke(); }
  }
  g.globalAlpha = 1;
}

function paintFloor(g, d, ppu, rnd) {
  const F = d.floor, x0 = d.x0 * ppu, z0 = d.z0 * ppu, w = (d.x1 - d.x0) * ppu, h = (d.z1 - d.z0) * ppu;
  g.save(); g.beginPath(); g.rect(x0, z0, w, h); g.clip();
  g.fillStyle = F.base; g.fillRect(x0, z0, w, h);
  g.strokeStyle = F.line; g.fillStyle = F.line;
  if (F.pattern === 'tiles' || F.pattern === 'shiny') { // floor tiles
    const step = (F.pattern === 'tiles' ? 1 : 2) * ppu; g.lineWidth = Math.max(1, ppu * 0.05);
    for (let x = x0; x <= x0 + w; x += step) { g.beginPath(); g.moveTo(x, z0); g.lineTo(x, z0 + h); g.stroke(); }
    for (let z = z0; z <= z0 + h; z += step) { g.beginPath(); g.moveTo(x0, z); g.lineTo(x0 + w, z); g.stroke(); }
    if (F.pattern === 'shiny') { g.globalAlpha = 0.25; g.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) g.fillRect(x0 + rnd() * w, z0, ppu * 0.6, h); g.globalAlpha = 1; }
  } else if (F.pattern === 'carpet') {
    g.globalAlpha = 0.3; for (let i = 0; i < w * h / (ppu * ppu) * 3; i++) g.fillRect(x0 + rnd() * w, z0 + rnd() * h, ppu * 0.2, ppu * 0.2); g.globalAlpha = 1;
  } else if (F.pattern === 'dirt') {
    g.globalAlpha = 0.45; for (let i = 0; i < 7; i++) blob(g, x0 + rnd() * w, z0 + rnd() * h, ppu * (0.8 + rnd() * 1.5), rnd);
    g.globalAlpha = 0.35; g.lineWidth = ppu * 0.35; // tyre tracks
    const tz = z0 + h * (0.3 + rnd() * 0.4); g.beginPath(); g.moveTo(x0, tz); g.bezierCurveTo(x0 + w * 0.3, tz - h * 0.2, x0 + w * 0.6, tz + h * 0.2, x0 + w, tz); g.stroke();
    g.globalAlpha = 1;
  } else if (F.pattern === 'park') { // a cross of paths
    g.lineWidth = ppu * 1.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, z0 + h / 2); g.lineTo(x0 + w, z0 + h / 2); g.moveTo(x0 + w / 2, z0); g.lineTo(x0 + w / 2, z0 + h); g.stroke();
  } else if (F.pattern === 'stalls') { // parking stall lines on both long sides
    g.lineWidth = Math.max(1, ppu * 0.08);
    for (let x = x0 + 0.1 * ppu; x <= x0 + w; x += 1.6 * ppu) {
      g.beginPath(); g.moveTo(x, z0); g.lineTo(x, z0 + 2.6 * ppu); g.moveTo(x, z0 + h); g.lineTo(x, z0 + h - 2.6 * ppu); g.stroke();
    }
  } else if (F.pattern === 'lawn') { // mowing stripes
    g.globalAlpha = 0.5; for (let x = x0; x < x0 + w; x += ppu * 1.4) g.fillRect(x, z0, ppu * 0.7, h); g.globalAlpha = 1;
  }
  g.restore();
  g.strokeStyle = F.edge; g.lineWidth = ppu * 0.25; g.strokeRect(x0 + ppu * 0.125, z0 + ppu * 0.125, w - ppu * 0.25, h - ppu * 0.25);
}

function blob(g, x, z, r, rnd) {
  g.beginPath();
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, rr = r * (0.75 + rnd() * 0.4);
    const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
    i ? g.lineTo(px, pz) : g.moveTo(px, pz);
  }
  g.closePath(); g.fill();
}
function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- plasma barrier material (instanced) ----------------------------------
export function plasmaMaterial(color, timeUniform) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: timeUniform, uColor: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW;
      void main(){ vUv = uv; vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vW;
      void main(){
        float flow = 0.5 + 0.5 * sin(vUv.y * 16.0 - uTime * 5.0 + (vW.x + vW.z) * 1.7);
        float scan = 0.5 + 0.5 * sin((vW.x + vW.z) * 9.0 + uTime * 2.0);
        float hexish = smoothstep(0.82, 1.0, max(abs(sin((vW.x + vW.z) * 6.0)), abs(sin(vUv.y * 11.0 + 0.5))));
        float fade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
        float bottom = pow(1.0 - vUv.y, 5.0);
        float a = (0.16 + 0.3 * flow * flow + 0.12 * scan + 0.25 * hexish) * fade + 0.55 * bottom;
        gl_FragColor = vec4(uColor * (0.7 + 0.6 * flow), clamp(a, 0.0, 1.0));
      }`,
  });
}
