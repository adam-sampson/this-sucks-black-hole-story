// ============================================================================
// VISUAL STYLES — world colour grading, lighting, black-hole look and HUD skin.
// One preset is active at a time (see setStyle). Theme colours in themes.js are
// passed through grade() so every theme follows the active style.
// ============================================================================
import * as THREE from 'three';

export const STYLES = {
  bubbly: { // the original build-1 look
    id: 'bubbly', sky: null, fog: null, sun: [0xfff2dd, 2.0], sunLow: 0, hemi: [0xffffff, 0x6a7a50, 1.15],
    grade: { sat: 1, bright: 1, tint: 0xffffff, tintAmt: 0 },
    // stylised Gargantua: black core, warm streaked disc on the ground, thin camera-facing halo
    hole: { color: 0xffa64d, sharp: 55, glowFall: 5.0, swirl: 0.35, hot: 0.9, coreA: 1.25, glowA: 0.55, additive: true, well: 0.0, doppler: 0.55, halo: 0.95, haloColor: 0xffd9a8 },
  },
  dusk: {
    id: 'dusk', sky: 0xe0a77e, fog: 0xd6a582, sun: [0xffc28a, 3.1], sunLow: 1, hemi: [0xffdcc0, 0x3a3029, 0.95],
    grade: { sat: 0.7, bright: 1.0, tint: 0xffd09a, tintAmt: 0.13 },
    hole: { color: 0xffb35c, sharp: 70, glowFall: 7, swirl: 0.2, hot: 0.95, coreA: 1.4, glowA: 0.5, additive: true, well: 0.0 },
  },
  daylight: {
    id: 'daylight', sky: 0xdfe6e8, fog: 0xdfe6e8, sun: [0xffffff, 1.7], sunLow: 0, hemi: [0xffffff, 0xb5b5a8, 1.05],
    grade: { sat: 0.55, bright: 1.06, tint: 0xf4f1ea, tintAmt: 0.14 },
    hole: { color: 0x1c2333, sharp: 30, glowFall: 5, swirl: 0, hot: 0, coreA: 0.55, glowA: 0.4, additive: false, well: 0.0 },
  },
  observatory: {
    id: 'observatory', sky: 0xaebcc6, fog: 0xb7c4cc, sun: [0xe8f0ff, 1.8], sunLow: 0.4, hemi: [0xdfe9ff, 0x3a4048, 0.9],
    grade: { sat: 0.5, bright: 0.95, tint: 0xd8e6f2, tintAmt: 0.14 },
    hole: { color: 0x9fd4ff, sharp: 55, glowFall: 7, swirl: 0.12, hot: 0.85, coreA: 1.2, glowA: 0.45, additive: true, well: 0.0 },
  },
};

let current = STYLES.bubbly;
export const style = () => current;
export function setStyle(id) {
  current = STYLES[id] || STYLES.bubbly;
  if (typeof document !== 'undefined') document.body.dataset.style = current.id;
}

const _c = new THREE.Color(), _t = new THREE.Color(), _hsl = {};
// Apply the active style's colour grade to a theme colour.
export function grade(hex) {
  const g = current.grade;
  _c.set(hex);
  if (g.sat === 1 && g.bright === 1 && !g.tintAmt) return _c.clone();
  _c.getHSL(_hsl);
  _c.setHSL(_hsl.h, _hsl.s * g.sat, Math.min(1, _hsl.l * g.bright));
  _t.set(g.tint);
  _c.lerp(_c.clone().multiply(_t), g.tintAmt * 4).lerp(_t, g.tintAmt * 0.25);
  return _c.clone();
}

// Grade a painted canvas in place (used for the ground texture).
export function gradeCanvas(ctx, w, h) {
  const g = current.grade;
  if (g.sat === 1 && g.bright === 1 && !g.tintAmt) return;
  ctx.save();
  ctx.globalCompositeOperation = 'saturation';
  ctx.globalAlpha = 1 - g.sat;
  ctx.fillStyle = 'hsl(0,0%,50%)';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = Math.min(1, g.tintAmt * 4);
  ctx.fillStyle = `#${new THREE.Color(g.tint).getHexString()}`;
  ctx.fillRect(0, 0, w, h);
  if (g.bright !== 1) {
    ctx.globalCompositeOperation = g.bright < 1 ? 'multiply' : 'screen';
    ctx.fillStyle = g.bright < 1 ? '#000' : '#fff';
    ctx.globalAlpha = Math.abs(1 - g.bright);
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
