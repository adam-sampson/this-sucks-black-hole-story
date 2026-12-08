// ============================================================================
// THEMES — data only. Each kind is a low-poly object built from simple shapes.
// Part: { s: shape, d: dims, p: [x,y,z], c: color or '$' (per-instance color),
//         r: [rx,ry,rz] rotation, k: [sx,sy,sz] scale, e: emissive }
// Shapes: box [w,h,d] · cyl [rTop,rBot,h,segs?] · cone [r,h,segs?] · sph [r]
//         ico [r] · dome [r] · torus [R,tube]
// ============================================================================
import { CITY_DISTRICT_KINDS, NATURE_DISTRICT_KINDS, GARDEN_DISTRICT_KINDS, ALIEN_DISTRICT_KINDS, PRIZE_KINDS } from './districts.js';
const PI = Math.PI;

// Scale a model's parts by f (positions and sizes; segment counts stay as they are).
function scaleParts(parts, f) {
  const nDims = { box: 3, cyl: 3, sph: 1, cone: 2, dome: 1, ico: 1, gable: 3, plane: 2 };
  return parts.map((q) => ({ ...q, p: q.p ? q.p.map((v) => v * f) : q.p, d: q.d.map((v, i) => (i < (nDims[q.s] ?? q.d.length) ? v * f : v)) }));
}
const wheel = (x, z, rr = 0.22, y = rr) => ({ s: 'cyl', d: [rr, rr, 0.14, 10], p: [x, y, z], r: [PI / 2, 0, 0], c: 0x222222 });

// Weight by tier = Pull number needed before the hole can drag it.
export const TIER_WEIGHT = [1, 5, 13, 40, 999, 999];

// ---------------------------------------------------------------------------
const CITY = {
  id: 'city', name: 'City', place: 'the city',  sky: 0x9fd3ff, fog: 0xbfe3ff,
  ground: { base: '#7fae5a', road: '#4a4d55', walk: '#b9b4a8', line: '#f2d24b' },
  fence: { color: 0x8892a0, door: 0xf2b134, label: 'GATE' },
  rival: { color: 0xff3b3b, name: 'Rival hole' },
  roadSpacing: 17,
  kinds: [
    // tier 0
    { id: 'cone', name: 'traffic cone', tier: 0, r: 0.16, h: 0.45, place: 'any', weight: 3, parts: [
      { s: 'cone', d: [0.15, 0.42, 8], p: [0, 0.25, 0], c: 0xff7a1a }, { s: 'box', d: [0.32, 0.05, 0.32], p: [0, 0.025, 0], c: 0xff7a1a }] },
    { id: 'trash', name: 'trash can', tier: 0, r: 0.2, h: 0.56, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [0.2, 0.17, 0.5], p: [0, 0.25, 0], c: 0x4f6b58 }, { s: 'cyl', d: [0.22, 0.22, 0.07], p: [0, 0.53, 0], c: 0x3d4f43 }] },
    { id: 'hydrant', name: 'hydrant', tier: 0, r: 0.15, h: 0.5, place: 'walk', weight: 2, parts: [
      { s: 'cyl', d: [0.11, 0.13, 0.38], p: [0, 0.19, 0], c: 0xd8282f }, { s: 'sph', d: [0.12], p: [0, 0.4, 0], c: 0xd8282f }] },
    { id: 'person', name: 'pedestrian', tier: 0, r: 0.2, h: 0.85, place: 'walk', weight: 5, mobile: { speed: 1.3, flee: true },
      colors: [0xe8505b, 0x3c8dde, 0x52b06a, 0xf2b134, 0x9b6bd6, 0xffffff], parts: [
        { s: 'cyl', d: [0.13, 0.16, 0.52], p: [0, 0.27, 0], c: '$' }, { s: 'sph', d: [0.13], p: [0, 0.66, 0], c: 0xf1c7a0 }] },
    { id: 'mailbox', name: 'mailbox', tier: 0, r: 0.2, h: 0.62, place: 'walk', weight: 1, parts: [
      { s: 'box', d: [0.3, 0.42, 0.3], p: [0, 0.4, 0], c: 0x2f5fd0 }, { s: 'box', d: [0.08, 0.2, 0.08], p: [0, 0.1, 0], c: 0x333333 }] },
    // tier 1
    { id: 'bench', name: 'bench', tier: 1, r: 0.55, h: 0.5, place: 'walk', weight: 2, parts: [
      { s: 'box', d: [1.1, 0.08, 0.4], p: [0, 0.4, 0], c: 0x9a6236 }, { s: 'box', d: [1.1, 0.35, 0.06], p: [0, 0.6, -0.18], c: 0x9a6236 },
      { s: 'box', d: [1.0, 0.38, 0.3], p: [0, 0.19, 0], c: 0x3a3a3a }] },
    { id: 'lamp', name: 'street lamp', tier: 1, r: 0.2, h: 3, place: 'walk', weight: 2, parts: [
      { s: 'cyl', d: [0.06, 0.09, 2.8], p: [0, 1.4, 0], c: 0x3a3f48 }, { s: 'box', d: [0.5, 0.12, 0.2], p: [0.2, 2.85, 0], c: 0x3a3f48 },
      { s: 'box', d: [0.3, 0.06, 0.16], p: [0.3, 2.77, 0], c: 0xfff2a8, e: 1 }] },
    { id: 'bike', name: 'bicycle', tier: 1, r: 0.45, h: 0.7, place: 'walk', weight: 2, colors: [0xe8505b, 0x3c8dde, 0x52b06a], parts: [
      wheel(0.32, 0, 0.22), wheel(-0.32, 0, 0.22), { s: 'box', d: [0.7, 0.06, 0.06], p: [0, 0.42, 0], c: '$' },
      { s: 'box', d: [0.06, 0.3, 0.06], p: [-0.12, 0.55, 0], c: '$' }] },
    { id: 'dog', name: 'dog', tier: 1, r: 0.3, h: 0.45, place: 'any', weight: 2, mobile: { speed: 2.2, flee: true }, colors: [0x8a5a33, 0xd9b27c, 0x2b2b2b, 0xf5f5f5], parts: [
      { s: 'box', d: [0.48, 0.22, 0.2], p: [0, 0.3, 0], c: '$' }, { s: 'box', d: [0.18, 0.18, 0.18], p: [0.28, 0.42, 0], c: '$' },
      { s: 'box', d: [0.44, 0.2, 0.16], p: [0, 0.1, 0], c: 0x333333 }] },
    { id: 'ctree', name: 'street tree', tier: 1, r: 0.55, h: 2.2, place: 'any', weight: 3, colors: [0x4f9d43, 0x5fb24f, 0x3f8a3a], parts: [
      { s: 'cyl', d: [0.08, 0.11, 0.9], p: [0, 0.45, 0], c: 0x7a5233 }, { s: 'ico', d: [0.55], p: [0, 1.35, 0], c: '$' }] },
    { id: 'kiosk', name: 'kiosk', tier: 1, r: 0.7, h: 1.9, place: 'walk', weight: 1, colors: [0xe8505b, 0x3c8dde, 0x52b06a], parts: [
      { s: 'box', d: [1.2, 1.6, 1.2], p: [0, 0.8, 0], c: '$' }, { s: 'box', d: [1.4, 0.15, 1.4], p: [0, 1.68, 0], c: 0xf5f5f5 }] },
    // tier 2
    { id: 'car', name: 'car', tier: 2, r: 1.1, h: 1.3, place: 'road', weight: 6, mobile: { speed: 4, road: true },
      colors: [0xe8505b, 0x3c8dde, 0xf2d24b, 0xf5f5f5, 0x2b2b2b, 0x52b06a, 0xff8c42], parts: [
        { s: 'box', d: [2.2, 0.6, 1.0], p: [0, 0.48, 0], c: '$' }, { s: 'box', d: [1.2, 0.45, 0.92], p: [-0.1, 0.98, 0], c: 0xcfe3f0 },
        wheel(0.7, 0.48), wheel(0.7, -0.48), wheel(-0.7, 0.48), wheel(-0.7, -0.48)] },
    { id: 'truck', name: 'food truck', tier: 2, r: 1.5, h: 2.2, place: 'road', weight: 1, mobile: { speed: 3, road: true },
      colors: [0xf2d24b, 0xff8c42, 0x7fd0c8], parts: [
        { s: 'box', d: [3, 1.7, 1.4], p: [0, 1.1, 0], c: '$' }, { s: 'box', d: [0.9, 0.5, 1.42], p: [1.0, 1.55, 0], c: 0xcfe3f0 },
        wheel(1.0, 0.68, 0.28), wheel(1.0, -0.68, 0.28), wheel(-1.0, 0.68, 0.28), wheel(-1.0, -0.68, 0.28)] },
    { id: 'shed', name: 'shed', tier: 2, r: 1.2, h: 2.3, place: 'block', weight: 2, colors: [0xd6c7a1, 0xa3c4dc, 0xe0b0a0], parts: [
      { s: 'box', d: [2, 1.6, 2], p: [0, 0.8, 0], c: '$' }, { s: 'cone', d: [1.6, 0.8, 4], p: [0, 2.0, 0], r: [0, PI / 4, 0], c: 0x8a3b2a }] },
    // tier 3
    { id: 'bus', name: 'bus', tier: 3, r: 2.75, h: 2.8, place: 'road', weight: 2, mobile: { speed: 2.8, road: true }, colors: [0xf2b134, 0xe8505b, 0x3c8dde], parts: [
      { s: 'box', d: [5.5, 2.1, 1.6], p: [0, 1.3, 0], c: '$' }, { s: 'box', d: [5.3, 0.55, 1.62], p: [0, 1.85, 0], c: 0xcfe3f0 },
      wheel(1.8, 0.75, 0.32), wheel(1.8, -0.75, 0.32), wheel(-1.8, 0.75, 0.32), wheel(-1.8, -0.75, 0.32)] },
    { id: 'house', name: 'house', tier: 3, r: 2.8, h: 4.6, place: 'block', weight: 5, colors: [0xf3e3c3, 0xbfd9ea, 0xf2c4c4, 0xd9e8c4], parts: [
      { s: 'box', d: [4, 2.8, 4], p: [0, 1.4, 0], c: '$' }, { s: 'cone', d: [3.3, 1.8, 4], p: [0, 3.7, 0], r: [0, PI / 4, 0], c: 0xa0402a },
      { s: 'box', d: [0.8, 1.4, 0.1], p: [0, 0.7, 2.01], c: 0x5a3a22 }] },
    { id: 'shop', name: 'shop', tier: 3, r: 3, h: 3.8, place: 'block', weight: 3, colors: [0xf5f5f5, 0xffe0a8, 0xc8e6c9], parts: [
      { s: 'box', d: [5, 3.5, 4], p: [0, 1.75, 0], c: '$' }, { s: 'box', d: [5.2, 0.2, 1.1], p: [0, 2.6, 2.4], c: 0xe8505b },
      { s: 'box', d: [3, 1.4, 0.1], p: [0, 1.2, 2.01], c: 0x9cc6e0 }] },
    // tier 4
    { id: 'apts', name: 'apartment block', tier: 4, r: 5, h: 14, place: 'block', weight: 3, colors: [0xd8c3a5, 0xb0b8c0, 0xc0705a], parts: [
      { s: 'box', d: [8, 14, 8], p: [0, 7, 0], c: '$' }, { s: 'box', d: [8.4, 0.5, 8.4], p: [0, 14.25, 0], c: 0x555555 },
      { s: 'box', d: [8.06, 1, 8.06], p: [0, 4, 0], c: 0x9cc6e0 }, { s: 'box', d: [8.06, 1, 8.06], p: [0, 8, 0], c: 0x9cc6e0 },
      { s: 'box', d: [8.06, 1, 8.06], p: [0, 12, 0], c: 0x9cc6e0 }] },
    { id: 'tower', name: 'office tower', tier: 4, r: 5.5, h: 24, place: 'block', weight: 2, colors: [0x7fb2d9, 0x8fc9c4, 0x9aa7c7], parts: [
      { s: 'box', d: [9, 22, 9], p: [0, 11, 0], c: '$' }, { s: 'box', d: [5, 3, 5], p: [0, 23.5, 0], c: 0x777777 }] },
  ],
  landmark: { id: 'sky', name: 'Mega Tower', tier: 5, r: 9, h: 46, parts: [
    { s: 'box', d: [14, 36, 14], p: [0, 18, 0], c: 0x8fb3d6 }, { s: 'box', d: [10, 8, 10], p: [0, 40, 0], c: 0x6f93b6 },
    { s: 'cyl', d: [0.3, 0.6, 8], p: [0, 48, 0], c: 0xdddddd }, { s: 'box', d: [14.1, 1.2, 14.1], p: [0, 12, 0], c: 0xf2d24b }] },
  tierLines: [null, 'Benches and bikes are on the menu.', 'Cars? Gone. Parking just got easier.', 'Houses now. Sorry, neighbours.', 'Skyscrapers. This city really sucks now.'],
};

// ---------------------------------------------------------------------------
const NATURE = {
  id: 'nature', name: 'Nature', place: 'the wilds',  sky: 0xa8e0ff, fog: 0xcdeeff,
  ground: { base: '#78b852', dark: '#5f9c43', path: '#b99a6a', water: '#4aa3df' },
  fence: { color: 0x8a5a33, door: 0xf2b134, label: 'GATE' },
  rival: { color: 0xffa62b, name: 'Wild hole' },
  river: true,
  kinds: [
    { id: 'flower', name: 'flower', tier: 0, r: 0.12, h: 0.35, place: 'cluster', weight: 4, colors: [0xe8505b, 0xf2d24b, 0xffffff, 0xb06bd6, 0xff8fc8], parts: [
      { s: 'cyl', d: [0.02, 0.02, 0.3, 5], p: [0, 0.15, 0], c: 0x3f8a3a }, { s: 'ico', d: [0.08], p: [0, 0.32, 0], c: '$' }] },
    { id: 'mush', name: 'mushroom', tier: 0, r: 0.15, h: 0.3, place: 'cluster', weight: 3, colors: [0xd8382f, 0xa0703a, 0xf2d24b], parts: [
      { s: 'cyl', d: [0.05, 0.06, 0.18, 6], p: [0, 0.09, 0], c: 0xf3ead8 }, { s: 'cyl', d: [0.04, 0.17, 0.12, 8], p: [0, 0.22, 0], c: '$' }] },
    { id: 'pebble', name: 'pebble', tier: 0, r: 0.15, h: 0.12, place: 'any', weight: 2, colors: [0x9a9a9a, 0x7d7d85, 0xb3aa9a], parts: [
      { s: 'ico', d: [0.15], k: [1, 0.6, 1], p: [0, 0.06, 0], c: '$' }] },
    { id: 'rabbit', name: 'rabbit', tier: 0, r: 0.2, h: 0.4, place: 'cluster', weight: 3, mobile: { speed: 2.4, flee: true }, colors: [0xf5f5f5, 0xa0805a, 0x9a9a9a], parts: [
      { s: 'sph', d: [0.14], k: [1.3, 1, 1], p: [0, 0.15, 0], c: '$' }, { s: 'sph', d: [0.09], p: [0.16, 0.27, 0], c: '$' },
      { s: 'box', d: [0.03, 0.15, 0.05], p: [0.15, 0.41, 0.04], c: '$' }, { s: 'box', d: [0.03, 0.15, 0.05], p: [0.15, 0.41, -0.04], c: '$' }] },
    { id: 'sbush', name: 'little bush', tier: 0, r: 0.25, h: 0.35, place: 'cluster', weight: 3, colors: [0x4f9d43, 0x3f8a3a, 0x67b85a], parts: [
      { s: 'ico', d: [0.25], k: [1, 0.75, 1], p: [0, 0.18, 0], c: '$' }] },
    // tier 1
    { id: 'rock', name: 'rock', tier: 1, r: 0.6, h: 0.6, place: 'any', weight: 3, colors: [0x8d8d95, 0x9a948a, 0x7a7a80], parts: [
      { s: 'ico', d: [0.6], k: [1, 0.7, 0.85], p: [0, 0.28, 0], c: '$' }] },
    { id: 'bush', name: 'bush', tier: 1, r: 0.7, h: 0.9, place: 'cluster', weight: 3, colors: [0x4f9d43, 0x3f8a3a, 0x67b85a], parts: [
      { s: 'ico', d: [0.7], k: [1, 0.8, 1], p: [0, 0.45, 0], c: '$' }, { s: 'ico', d: [0.4], p: [0.4, 0.6, 0.2], c: 0x5fae4f }] },
    { id: 'fox', name: 'fox', tier: 1, r: 0.45, h: 0.55, place: 'any', weight: 1, mobile: { speed: 3, flee: true }, parts: [
      { s: 'box', d: [0.6, 0.25, 0.25], p: [0, 0.32, 0], c: 0xd8682a }, { s: 'box', d: [0.22, 0.2, 0.2], p: [0.38, 0.45, 0], c: 0xd8682a },
      { s: 'cone', d: [0.1, 0.4, 6], p: [-0.48, 0.38, 0], r: [0, 0, PI / 2], c: 0xf5f5f5 }, { s: 'box', d: [0.5, 0.2, 0.2], p: [0, 0.1, 0], c: 0x3a2a22 }] },
    { id: 'stump', name: 'tree stump', tier: 1, r: 0.45, h: 0.5, place: 'cluster', weight: 1, parts: [
      { s: 'cyl', d: [0.4, 0.46, 0.5, 9], p: [0, 0.25, 0], c: 0x7a5233 }, { s: 'cyl', d: [0.36, 0.36, 0.02, 9], p: [0, 0.51, 0], c: 0xd8b07c }] },
    { id: 'log', name: 'log', tier: 1, r: 0.85, h: 0.4, place: 'cluster', weight: 0.7, parts: [
      { s: 'cyl', d: [0.2, 0.2, 1.7, 8], p: [0, 0.2, 0], r: [0, 0, PI / 2], c: 0x7a5233 }] },
    // tier 2
    { id: 'deer', name: 'deer', tier: 2, r: 1.0, h: 1.7, place: 'any', weight: 2, mobile: { speed: 3.4, flee: true }, parts: [
      { s: 'box', d: [1.2, 0.5, 0.45], p: [0, 1.0, 0], c: 0xa0703a }, { s: 'box', d: [1.0, 0.75, 0.35], p: [0, 0.38, 0], c: 0x6e4a26 },
      { s: 'box', d: [0.25, 0.55, 0.25], p: [0.6, 1.4, 0], c: 0xa0703a }, { s: 'box', d: [0.1, 0.3, 0.5], p: [0.6, 1.8, 0], c: 0xe8d8b8 }] },
    { id: 'pine', name: 'pine tree', tier: 2, r: 0.9, h: 4, place: 'cluster', weight: 4, colors: [0x2f7a3a, 0x3a8a44, 0x276b32], parts: [
      { s: 'cyl', d: [0.15, 0.2, 1, 6], p: [0, 0.5, 0], c: 0x6e4a2a }, { s: 'cone', d: [0.9, 2.2, 7], p: [0, 2, 0], c: '$' },
      { s: 'cone', d: [0.65, 1.6, 7], p: [0, 3.1, 0], c: '$' }] },
    { id: 'boulder', name: 'boulder', tier: 2, r: 1.3, h: 1.4, place: 'any', weight: 2, colors: [0x8d8d95, 0x9a948a], parts: [
      { s: 'ico', d: [1.3], k: [1, 0.8, 1], p: [0, 0.6, 0], c: '$' }] },
    { id: 'tent', name: 'tent', tier: 2, r: 1.3, h: 1.45, place: 'any', weight: 1, scatter: false, colors: [0xd9822b, 0x4f7a4a, 0x3f6a8a], parts: [
      { s: 'gable', d: [1.9, 1.35, 2.3], p: [0, 0, 0], c: '$' }, { s: 'gable', d: [0.75, 0.95, 0.04], p: [0, 0, 1.16], c: 0x2b2622 },
      { s: 'cyl', d: [0.03, 0.03, 2.7, 5], p: [0, 1.38, 0], r: [PI / 2, 0, 0], c: 0x6e4a2a },
      { s: 'cyl', d: [0.025, 0.025, 0.25, 4], p: [0.95, 0.06, 1.25], c: 0x9a9a9a }, { s: 'cyl', d: [0.025, 0.025, 0.25, 4], p: [-0.95, 0.06, 1.25], c: 0x9a9a9a }] },
    // tier 3
    { id: 'oak', name: 'oak tree', tier: 3, r: 2.6, h: 6, place: 'cluster', weight: 4, colors: [0x4f9d43, 0x5fae4f, 0x3f8a3a], parts: [
      { s: 'cyl', d: [0.4, 0.55, 2.6, 7], p: [0, 1.3, 0], c: 0x6e4a2a }, { s: 'ico', d: [2.4], p: [0, 3.8, 0], c: '$' },
      { s: 'ico', d: [1.5], p: [1.1, 4.8, 0.5], c: '$' }] },
    { id: 'cabin', name: 'cabin', tier: 3, r: 2.8, h: 4.2, place: 'any', weight: 2, parts: [
      { s: 'box', d: [4.5, 2.6, 3.6], p: [0, 1.3, 0], c: 0x8a5a33 }, { s: 'cone', d: [3.3, 1.5, 4], p: [0, 3.35, 0], r: [0, PI / 4, 0], k: [1.3, 1, 1], c: 0x5a3a22 },
      { s: 'box', d: [0.5, 1.2, 0.5], p: [1.2, 3.6, 0.6], c: 0x777777 }] },
    { id: 'bear', name: 'bear', tier: 3, r: 1.6, h: 1.8, place: 'any', weight: 2, mobile: { speed: 2.2, flee: true }, parts: [
      { s: 'box', d: [2.2, 1.1, 1.1], p: [0, 0.95, 0], c: 0x5a3a22 }, { s: 'box', d: [0.7, 0.6, 0.6], p: [1.25, 1.25, 0], c: 0x5a3a22 },
      { s: 'box', d: [1.9, 0.45, 0.9], p: [0, 0.22, 0], c: 0x4a2e1a }] },
    // tier 4
    { id: 'bigpine', name: 'giant pine', tier: 4, r: 4.5, h: 16, place: 'cluster', weight: 3, parts: [
      { s: 'cyl', d: [0.6, 0.9, 3, 7], p: [0, 1.5, 0], c: 0x6e4a2a }, { s: 'cone', d: [4.5, 7, 8], p: [0, 5.5, 0], c: 0x276b32 },
      { s: 'cone', d: [3.4, 5.5, 8], p: [0, 9.5, 0], c: 0x2f7a3a }, { s: 'cone', d: [2.2, 4, 8], p: [0, 13, 0], c: 0x3a8a44 }] },
    { id: 'barn', name: 'barn', tier: 4, r: 5, h: 8, place: 'any', weight: 2, parts: [
      { s: 'box', d: [9, 5.5, 7], p: [0, 2.75, 0], c: 0xb8322a }, { s: 'cone', d: [5.6, 2.8, 4], p: [0, 6.9, 0], r: [0, PI / 4, 0], k: [1.3, 1, 1], c: 0x444444 },
      { s: 'box', d: [2.6, 3.2, 0.1], p: [0, 1.6, 3.51], c: 0xf5f5f5 }] },
    { id: 'rockform', name: 'rock formation', tier: 4, r: 5, h: 7, place: 'any', weight: 2, parts: [
      { s: 'ico', d: [4.5], k: [1, 1.3, 1], p: [0, 2.8, 0], c: 0x8d8d95 }, { s: 'ico', d: [2.5], p: [3, 1.4, 1], c: 0x9a948a }] },
  ],
  landmark: { id: 'giantoak', name: 'The Big Oak', tier: 5, r: 9, h: 22, parts: [
    { s: 'cyl', d: [1.6, 2.4, 9, 9], p: [0, 4.5, 0], c: 0x6e4a2a }, { s: 'ico', d: [8], p: [0, 13, 0], c: 0x3f8a3a },
    { s: 'ico', d: [5], p: [5, 16, 2], c: 0x4f9d43 }, { s: 'ico', d: [5], p: [-4, 15.5, -3], c: 0x5fae4f }] },
  tierLines: [null, 'Rocks and bushes now. Nature is nervous.', 'Deer and pine trees. Bambi, run.', 'Cabins and bears. The bears are not okay.', 'Barns. Whole barns. This sucks for farmers.'],
};

// ---------------------------------------------------------------------------
const GARDEN = {
  id: 'garden', name: "Ant's Garden", place: 'the garden',  sky: 0xfff0c8, fog: 0xfff3d6,
  ground: { base: '#8a6440', dark: '#74532f', grass: '#6aa84f', dot: '#a58560' },
  fence: { color: 0xa0784a, door: 0xe8505b, label: 'GATE' },
  rival: { color: 0xe0c070, name: 'Antlion pit' },
  sprinklers: true,
  kinds: [
    { id: 'sand', name: 'sand grain', tier: 0, r: 0.1, h: 0.12, place: 'any', weight: 3, colors: [0xe8d39a, 0xd9c08a, 0xf2e2b4], parts: [
      { s: 'ico', d: [0.1], p: [0, 0.07, 0], c: '$' }] },
    { id: 'crumb', name: 'crumb', tier: 0, r: 0.15, h: 0.15, place: 'cluster', weight: 4, colors: [0xd9a55a, 0xc58a3e, 0xf0c47a], parts: [
      { s: 'box', d: [0.26, 0.15, 0.2], p: [0, 0.075, 0], r: [0, 0.4, 0], c: '$' }] },
    { id: 'ant', name: 'ant', tier: 0, r: 0.18, h: 0.16, place: 'cluster', weight: 3, mobile: { speed: 1.8, flee: true }, colors: [0x2a1a12, 0xa0281e], parts: [
      { s: 'ico', d: [0.07], p: [-0.11, 0.08, 0], c: '$' }, { s: 'ico', d: [0.05], p: [0, 0.08, 0], c: '$' }, { s: 'ico', d: [0.065], p: [0.1, 0.09, 0], c: '$' },
      { s: 'box', d: [0.04, 0.02, 0.3], p: [0, 0.03, 0], c: 0x1a100a }] },
    { id: 'seed', name: 'seed', tier: 0, r: 0.12, h: 0.1, place: 'any', weight: 2, parts: [
      { s: 'sph', d: [0.1], k: [1.5, 0.7, 1], p: [0, 0.06, 0], c: 0xc9a46a }] },
    { id: 'aphid', name: 'aphid', tier: 0, r: 0.1, h: 0.12, place: 'cluster', weight: 2, mobile: { speed: 0.8, flee: false }, parts: [
      { s: 'sph', d: [0.09], k: [1.2, 0.9, 1], p: [0, 0.08, 0], c: 0x8fd14f }] },
    // tier 1
    { id: 'gpebble', name: 'pebble', tier: 1, r: 0.5, h: 0.4, place: 'any', weight: 3, colors: [0x9a9a9a, 0xb8aa95, 0x7d7d85, 0xc9b8a0], parts: [
      { s: 'ico', d: [0.5], k: [1, 0.6, 0.9], p: [0, 0.2, 0], c: '$' }] },
    { id: 'beetle', name: 'beetle', tier: 1, r: 0.45, h: 0.35, place: 'any', weight: 3, mobile: { speed: 1.6, flee: true }, colors: [0x2e8b57, 0x2d5fa8, 0x8b1e1e, 0x5a2d82], parts: [
      { s: 'sph', d: [0.36], k: [1.3, 0.6, 1], p: [0, 0.22, 0], c: '$' }, { s: 'sph', d: [0.15], p: [0.45, 0.2, 0], c: 0x1a1a1a }] },
    { id: 'berry', name: 'berry', tier: 1, r: 0.32, h: 0.6, place: 'cluster', weight: 3, colors: [0xd8282f, 0x3b4fb8, 0x7b2d82], parts: [
      { s: 'sph', d: [0.3], p: [0, 0.3, 0], c: '$' }, { s: 'cone', d: [0.08, 0.1, 5], p: [0, 0.62, 0], c: 0x3f8a3a }] },
    { id: 'leaf', name: 'leaf', tier: 1, r: 0.65, h: 0.08, place: 'any', weight: 3, colors: [0x5fae4f, 0xd98a2b, 0xc0392b, 0xe0b030], parts: [
      { s: 'cyl', d: [0.6, 0.6, 0.04, 6], k: [1.4, 1, 0.7], p: [0, 0.03, 0], c: '$' }] },
    { id: 'clover', name: 'clover', tier: 1, r: 0.55, h: 0.9, place: 'cluster', weight: 3, parts: [
      { s: 'cyl', d: [0.03, 0.03, 0.72, 5], p: [0, 0.36, 0], c: 0x4f9d43 }, { s: 'sph', d: [0.22], k: [1, 0.3, 1], p: [0.2, 0.74, 0], c: 0x5fae4f },
      { s: 'sph', d: [0.22], k: [1, 0.3, 1], p: [-0.1, 0.74, 0.18], c: 0x5fae4f }, { s: 'sph', d: [0.22], k: [1, 0.3, 1], p: [-0.1, 0.74, -0.18], c: 0x5fae4f }] },
    // tier 2
    { id: 'snail', name: 'snail', tier: 2, r: 1.0, h: 1.2, place: 'any', weight: 2, mobile: { speed: 0.45, flee: false }, colors: [0xa0703a, 0xc9a46a, 0x8a5a33], parts: [
      { s: 'sph', d: [0.6], p: [-0.1, 0.65, 0], c: '$' }, { s: 'box', d: [1.7, 0.3, 0.45], p: [0.1, 0.15, 0], c: 0xc2b08a },
      { s: 'cyl', d: [0.04, 0.04, 0.45, 5], p: [0.85, 0.5, 0.1], c: 0xc2b08a }, { s: 'cyl', d: [0.04, 0.04, 0.45, 5], p: [0.85, 0.5, -0.1], c: 0xc2b08a }] },
    { id: 'gmush', name: 'toadstool', tier: 2, r: 1.0, h: 1.6, place: 'cluster', weight: 3, colors: [0xd8382f, 0xf2d24b, 0xb06bd6], parts: [
      { s: 'cyl', d: [0.25, 0.3, 1, 8], p: [0, 0.5, 0], c: 0xf3ead8 }, { s: 'cyl', d: [0.15, 1, 0.5, 10], p: [0, 1.2, 0], c: '$' }] },
    { id: 'acorn', name: 'acorn', tier: 2, r: 0.7, h: 1.4, place: 'any', weight: 3, parts: [
      { s: 'sph', d: [0.55], k: [1, 1.3, 1], p: [0, 0.7, 0], c: 0xb07a3a }, { s: 'cyl', d: [0.62, 0.55, 0.3, 9], p: [0, 1.25, 0], c: 0x6e4a2a }] },
    { id: 'cap', name: 'bottle cap', tier: 2, r: 1.1, h: 0.45, place: 'any', weight: 2, colors: [0xd8282f, 0xc0c0c8, 0x2e8b57, 0xf2b134], parts: [
      { s: 'cyl', d: [1, 1, 0.4, 12], p: [0, 0.2, 0], c: '$' }] },
    { id: 'worm', name: 'worm', tier: 2, r: 1.0, h: 0.35, place: 'any', weight: 2, mobile: { speed: 0.7, flee: true }, parts: [
      { s: 'cyl', d: [0.17, 0.17, 2, 8], p: [0, 0.18, 0], r: [0, 0, PI / 2], c: 0xe89aa0 }] },
    // tier 3
    { id: 'dandelion', name: 'dandelion', tier: 3, r: 1.5, h: 6, place: 'any', weight: 3, parts: [
      { s: 'cyl', d: [1.5, 1.5, 0.06, 7], p: [0, 0.05, 0], c: 0x4f9d43 }, { s: 'cyl', d: [0.08, 0.08, 5, 5], p: [0, 2.5, 0], c: 0x5fae4f },
      { s: 'ico', d: [1], p: [0, 5.5, 0], c: 0xf8f8f0 }] },
    { id: 'stone', name: 'stone', tier: 3, r: 2.5, h: 2, place: 'any', weight: 3, colors: [0x8d8d95, 0xa59a8a], parts: [
      { s: 'ico', d: [2.5], k: [1, 0.6, 0.9], p: [0, 0.9, 0], c: '$' }] },
    { id: 'block', name: 'toy block', tier: 3, r: 2.2, h: 3, place: 'any', weight: 2, colors: [0xe8505b, 0x3c8dde, 0xf2d24b, 0x52b06a], parts: [
      { s: 'box', d: [3, 3, 3], p: [0, 1.5, 0], r: [0, 0.3, 0], c: '$' }] },
    { id: 'apple', name: 'apple', tier: 3, r: 2.1, h: 4.2, place: 'any', weight: 2, colors: [0xd8282f, 0x8fc93a], parts: [
      { s: 'sph', d: [2], p: [0, 2, 0], c: '$' }, { s: 'cyl', d: [0.12, 0.12, 0.8, 5], p: [0, 4.2, 0], c: 0x6e4a2a }] },
    { id: 'marble', name: 'marble', tier: 3, r: 1.8, h: 3.6, place: 'any', weight: 1, colors: [0x6fc3df, 0xe87fb0, 0x9be08a], parts: [
      { s: 'sph', d: [1.8], p: [0, 1.8, 0], c: '$' }] },
    // tier 4
    { id: 'pot', name: 'flower pot', tier: 4, r: 4.5, h: 9, place: 'any', weight: 3, parts: [
      { s: 'cyl', d: [4.5, 3.5, 7, 12], p: [0, 3.5, 0], c: 0xc0603a }, { s: 'cyl', d: [4.3, 4.3, 0.3, 12], p: [0, 7, 0], c: 0x5a3a22 },
      { s: 'ico', d: [2.2], p: [0, 8.6, 0], c: 0xe8505b }] },
    { id: 'wcan', name: 'watering can', tier: 4, r: 5, h: 8, place: 'any', weight: 2, colors: [0x52b06a, 0x3c8dde], parts: [
      { s: 'cyl', d: [3.4, 3.4, 6, 12], p: [0, 3, 0], c: '$' }, { s: 'cyl', d: [0.45, 0.6, 6, 7], p: [4.2, 4.5, 0], r: [0, 0, -1.0], c: '$' },
      { s: 'torus', d: [1.8, 0.3], p: [-1.5, 6.6, 0], c: '$' }] },
    { id: 'shoe', name: 'garden boot', tier: 4, r: 5, h: 7, place: 'any', weight: 2, parts: [
      { s: 'box', d: [3.2, 7, 3], p: [-1.4, 3.5, 0], c: 0x2e5a3a }, { s: 'box', d: [7.5, 2.4, 3.2], p: [0.5, 1.2, 0], c: 0x2e5a3a },
      { s: 'box', d: [7.6, 0.5, 3.3], p: [0.5, 0.25, 0], c: 0x1a1a1a }] },
  ],
  landmark: { id: 'gnome', name: 'Garden Gnome', tier: 5, r: 8, h: 26, parts: [
    { s: 'cyl', d: [5, 7, 10, 12], p: [0, 5, 0], c: 0x3c6dde }, { s: 'sph', d: [3.6], p: [0, 12, 0], c: 0xf1c7a0 },
    { s: 'cone', d: [4.2, 10, 12], p: [0, 18.5, 0], c: 0xd8282f }, { s: 'cone', d: [3, 6, 10], p: [0, 9.2, 2.2], r: [PI, 0, 0], c: 0xf5f5f5 }] },
  tierLines: [null, 'Pebbles and beetles. Big league stuff.', 'Snails and bottle caps now.', 'Apples. Whole apples. Delicious.', 'Flower pots. The gardener will notice this.'],
};

// ---------------------------------------------------------------------------
const ALIEN = {
  id: 'alien', name: 'Alien Outpost', place: 'the outpost',  sky: 0x1a1236, fog: 0x2a1d50,
  ground: { base: '#6a4a9a', dark: '#553a80', crater: '#3f2a63', glow: '#7ff3e0' },
  fence: { color: 0x58e6ff, door: 0xff4fd8, label: 'FIELD', emissive: true },
  rival: { color: 0x7dff6a, name: 'Rogue hole' },
  lowGravity: true,
  kinds: [
    { id: 'shard', name: 'crystal shard', tier: 0, r: 0.12, h: 0.5, place: 'cluster', weight: 4, parts: [
      { s: 'cone', d: [0.1, 0.5, 5], p: [0, 0.25, 0], c: 0x5ff0ff, e: 1 }] },
    { id: 'pod', name: 'spore pod', tier: 0, r: 0.18, h: 0.3, place: 'cluster', weight: 3, colors: [0x3fd0b0, 0xb07bff, 0xff7bd0], parts: [
      { s: 'sph', d: [0.18], k: [1, 0.8, 1], p: [0, 0.14, 0], c: '$' }] },
    { id: 'critter', name: 'space critter', tier: 0, r: 0.2, h: 0.32, place: 'any', weight: 3, mobile: { speed: 2, flee: true }, parts: [
      { s: 'sph', d: [0.16], p: [0, 0.17, 0], c: 0x8fff5a }, { s: 'sph', d: [0.06], p: [0.12, 0.27, 0], c: 0xffffff }] },
    { id: 'canister', name: 'canister', tier: 0, r: 0.15, h: 0.45, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [0.14, 0.14, 0.45, 8], p: [0, 0.22, 0], c: 0xc8ccd8 }, { s: 'cyl', d: [0.15, 0.15, 0.08, 8], p: [0, 0.3, 0], c: 0xff8c42 }] },
    // tier 1
    { id: 'crystals', name: 'crystal cluster', tier: 1, r: 0.6, h: 1.2, place: 'cluster', weight: 3, parts: [
      { s: 'cone', d: [0.25, 1.2, 5], p: [0, 0.6, 0], c: 0xff5ff0, e: 1 }, { s: 'cone', d: [0.18, 0.8, 5], p: [0.3, 0.38, 0.1], r: [0, 0, -0.4], c: 0xff5ff0, e: 1 },
      { s: 'cone', d: [0.18, 0.9, 5], p: [-0.25, 0.42, -0.1], r: [0, 0, 0.4], c: 0xc05fff, e: 1 }] },
    { id: 'minirover', name: 'mini rover', tier: 1, r: 0.5, h: 0.6, place: 'any', weight: 2, mobile: { speed: 1.5, flee: false }, parts: [
      { s: 'box', d: [0.8, 0.3, 0.6], p: [0, 0.35, 0], c: 0xe6e6ee }, wheel(0.28, 0.32, 0.15), wheel(-0.28, 0.32, 0.15), wheel(0.28, -0.32, 0.15), wheel(-0.28, -0.32, 0.15),
      { s: 'cyl', d: [0.02, 0.02, 0.4, 4], p: [-0.25, 0.7, 0], c: 0x888888 }] },
    { id: 'antenna', name: 'antenna', tier: 1, r: 0.3, h: 2.2, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [0.04, 0.07, 2, 6], p: [0, 1, 0], c: 0x9aa0b0 }, { s: 'sph', d: [0.12], p: [0, 2.05, 0], c: 0xff4040, e: 1 }] },
    { id: 'cargo', name: 'cargo crate', tier: 1, r: 0.55, h: 0.9, place: 'any', weight: 3, colors: [0xff8c42, 0xe6e6ee, 0x58b0ff], parts: [
      { s: 'box', d: [0.9, 0.9, 0.9], p: [0, 0.45, 0], c: '$' }] },
    // tier 2
    { id: 'rover', name: 'rover', tier: 2, r: 1.3, h: 1.6, place: 'any', weight: 2, mobile: { speed: 2.2, flee: true }, parts: [
      { s: 'box', d: [2.2, 0.7, 1.5], p: [0, 0.7, 0], c: 0xe6e6ee }, { s: 'box', d: [1, 0.6, 1.2], p: [0.4, 1.3, 0], c: 0x88ccee },
      wheel(0.8, 0.75, 0.3), wheel(-0.8, 0.75, 0.3), wheel(0.8, -0.75, 0.3), wheel(-0.8, -0.75, 0.3)] },
    { id: 'dish', name: 'satellite dish', tier: 2, r: 1.2, h: 2.6, place: 'any', weight: 3, parts: [
      { s: 'cyl', d: [0.12, 0.15, 1.4, 6], p: [0, 0.7, 0], c: 0x9aa0b0 }, { s: 'cyl', d: [1.1, 0.2, 0.35, 12], p: [0, 1.7, 0], r: [0, 0, 0.5], c: 0xf0f0f5 }] },
    { id: 'lpod', name: 'landing pod', tier: 2, r: 1.1, h: 2.4, place: 'any', weight: 2, colors: [0xf0f0f5, 0xffb347], parts: [
      { s: 'cyl', d: [0.7, 1.1, 1.6, 10], p: [0, 0.8, 0], c: '$' }, { s: 'sph', d: [0.7], p: [0, 1.7, 0], c: 0x88ccee }] },
    { id: 'tank', name: 'fuel tank', tier: 2, r: 1.0, h: 2.3, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [1, 1, 2.2, 12], p: [0, 1.1, 0], c: 0xf0f0f5 }, { s: 'cyl', d: [1.02, 1.02, 0.3, 12], p: [0, 1.5, 0], c: 0xff8c42 }] },
    // tier 3
    { id: 'hab', name: 'dome habitat', tier: 3, r: 3, h: 3, place: 'any', weight: 4, parts: [
      { s: 'dome', d: [3], p: [0, 0, 0], c: 0xcfe8f0 }, { s: 'box', d: [1.2, 1.6, 1], p: [0, 0.8, 2.7], c: 0x9aa0b0 }] },
    { id: 'srocket', name: 'small rocket', tier: 3, r: 1.6, h: 7, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [0.8, 0.8, 4.5, 10], p: [0, 2.7, 0], c: 0xf0f0f5 }, { s: 'cone', d: [0.8, 1.8, 10], p: [0, 5.85, 0], c: 0xe8505b },
      { s: 'box', d: [2.6, 1.2, 0.15], p: [0, 0.8, 0], c: 0xe8505b }, { s: 'box', d: [0.15, 1.2, 2.6], p: [0, 0.8, 0], c: 0xe8505b }] },
    { id: 'comm', name: 'comm tower', tier: 3, r: 1.8, h: 10, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [0.3, 0.7, 9, 6], p: [0, 4.5, 0], c: 0x9aa0b0 }, { s: 'box', d: [2.4, 0.3, 2.4], p: [0, 7, 0], c: 0x777788 },
      { s: 'sph', d: [0.4], p: [0, 9.2, 0], c: 0xff4040, e: 1 }] },
    // tier 4
    { id: 'bigdome', name: 'big dome', tier: 4, r: 5.5, h: 5.5, place: 'any', weight: 3, parts: [
      { s: 'dome', d: [5.5], p: [0, 0, 0], c: 0xbfe3ff }, { s: 'torus', d: [5.5, 0.35], p: [0, 0.3, 0], r: [PI / 2, 0, 0], c: 0x9aa0b0 }] },
    { id: 'lrocket', name: 'launch rocket', tier: 4, r: 4, h: 22, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [2, 2, 14, 12], p: [0, 8, 0], c: 0xf0f0f5 }, { s: 'cone', d: [2, 5, 12], p: [0, 17.5, 0], c: 0xe8505b },
      { s: 'cyl', d: [0.8, 0.8, 10, 8], p: [2.7, 5, 0], c: 0xd0d0d8 }, { s: 'cyl', d: [0.8, 0.8, 10, 8], p: [-2.7, 5, 0], c: 0xd0d0d8 }] },
  ],
  landmark: { id: 'station', name: 'Space Station', tier: 5, r: 9, h: 15, parts: [
    { s: 'torus', d: [7, 1.2], p: [0, 9, 0], r: [PI / 2, 0, 0], c: 0xd0d4e0 }, { s: 'cyl', d: [2, 2, 6, 12], p: [0, 9, 0], c: 0xb0b4c0 },
    { s: 'cyl', d: [0.5, 0.8, 9, 6], p: [4.5, 4.5, 0], c: 0x8a8ea0 }, { s: 'cyl', d: [0.5, 0.8, 9, 6], p: [-4.5, 4.5, 0], c: 0x8a8ea0 },
    { s: 'box', d: [14, 0.12, 3.5], p: [0, 13, 0], c: 0x2a4ab0, e: 1 }] },
  tierLines: [null, 'Crystal clusters. Shiny and crunchy.', 'Rovers now. Houston, this sucks.', 'Domes and rockets. Mission control is sweating.', 'Launch rockets. Nobody is going home.'],
};

// Footprint half-extents of a model (x and z), from its parts. Long thin things
// (benches, logs, canoes…) fit through a hole by their width, end first, so their
// "fit" comes from the width (with some allowance for length), not the length.
function footprint(parts) {
  let hx = 0, hz = 0;
  for (const q of parts) {
    const p = q.p || [0, 0, 0], r = q.r || [0, 0, 0], k = q.k || [1, 1, 1], d = q.d;
    let ex, ez;
    if (q.s === 'box' || q.s === 'gable') { ex = d[0] / 2; ez = d[2] / 2; }
    else if (q.s === 'cyl') { const rad = Math.max(d[0], d[1]), len = d[2] / 2; ex = rad; ez = rad; if (Math.abs(Math.sin(r[2])) > 0.7) ex = len; if (Math.abs(Math.sin(r[0])) > 0.7) ez = len; }
    else if (q.s === 'cone') { ex = ez = d[0]; }
    else if (q.s === 'plane') { ex = d[0] / 2; ez = d[1] / 2; }
    else { ex = d[0] * k[0]; ez = d[0] * k[2]; }
    if (Math.abs(Math.sin(r[1])) > 0.7) [ex, ez] = [ez, ex];
    hx = Math.max(hx, Math.abs(p[0]) + ex); hz = Math.max(hz, Math.abs(p[2]) + ez);
  }
  return { hx, hz };
}
function fitLongThings(kinds) {
  for (const k of kinds) {
    if (!k.parts || k.wall || k.pylon || k.crate || k.mobile || k.prize) continue; // not animals (tall) or vehicles (boxy)
    const { hx, hz } = footprint(k.parts), major = Math.max(hx, hz), minor = Math.min(hx, hz);
    if (major < 0.3 || major / Math.max(minor, 0.01) < 2.4 || (k.h || 0) > major * 2.5) continue; // genuinely long and thin, and not tall
    const auto = Math.max(minor * 1.3, major * 0.5);
    const cur = k.fitR ?? k.r;
    if (auto < cur * 0.92) { k.fitR = +auto.toFixed(2); k.long = hx >= hz ? 'x' : 'z'; k.minor = +minor.toFixed(2); }
  }
}

export const THEMES = { city: CITY, nature: NATURE, garden: GARDEN, alien: ALIEN };
export const THEME_IDS = ['city', 'nature', 'garden', 'alien'];

// Shared kinds added to every theme at load time.
export function sharedKinds(theme) {
  const fc = theme.fence;
  return [
    { id: 'barrier', name: 'energy barrier', tier: 6, r: 1.75, h: 1.9, fitR: 999, wall: true, barrier: true, parts: [
      { s: 'plane', d: [3.5, 1.8], p: [0, 1.0, 0], fx: 'plasma', c: 0x6fd8ff },
      { s: 'box', d: [3.5, 0.1, 0.22], p: [0, 0.05, 0], c: 0x2a2f38 }, { s: 'box', d: [3.3, 0.04, 0.24], p: [0, 0.11, 0], c: 0x6fd8ff, e: 1 }] },
    { id: 'pylon', name: 'barrier pylon', tier: 1, r: 0.3, h: 2.3, fitR: 0.45, pylon: true, parts: [
      { s: 'box', d: [0.6, 0.25, 0.6], p: [0, 0.12, 0], c: 0x2a2f38 }, { s: 'cyl', d: [0.14, 0.2, 2.0, 8], p: [0, 1.15, 0], c: 0x3a404c },
      { s: 'torus', d: [0.2, 0.05], p: [0, 1.7, 0], r: [PI / 2, 0, 0], c: 0x6fd8ff, e: 1 }, { s: 'torus', d: [0.2, 0.05], p: [0, 0.9, 0], r: [PI / 2, 0, 0], c: 0x6fd8ff, e: 1 },
      { s: 'sph', d: [0.16], p: [0, 2.2, 0], c: 0x9fe8ff, e: 1 }] },
    theme.crate ? { id: 'crate', tier: 2, r: 1.0, h: 1.6, fitR: 1.1, crate: true, ...theme.crate } : { id: 'crate', name: 'heavy crate', tier: 2, r: 1.0, h: 1.6, fitR: 1.1, crate: true, parts: [
      { s: 'box', d: [1.9, 1.6, 1.9], p: [0, 0.8, 0], c: 0xc98a3e }, { s: 'box', d: [1.94, 0.25, 1.94], p: [0, 0.8, 0], c: 0x7a5233 },
      { s: 'box', d: [1.94, 1.64, 0.25], p: [0, 0.8, 0], c: 0x7a5233 }] },
  ];
}

// ============================================================================
// NATURE: outdoor-resort buildings, farm animals and camp props (Nov 20 update).
// Kinds with scatter:false only appear inside vignettes (small grouped scenes).
// ============================================================================
const WOOD = 0x9a6a3e, WOOD_D = 0x6e4a2a, STONE = 0x8f8a84, LIT = 0xffd99a;
const logWall = (w, h, d, y0) => {
  const parts = [{ s: 'box', d: [w, h, d], p: [0, y0 + h / 2, 0], c: WOOD }];
  for (let y = y0 + 0.35; y < y0 + h - 0.1; y += 0.45) parts.push({ s: 'box', d: [w + 0.1, 0.1, d + 0.1], p: [0, y, 0], c: WOOD_D });
  return parts;
};
NATURE.kinds = NATURE.kinds.filter((k) => k.id !== 'barn' && k.id !== 'cabin');
NATURE.kinds.push(
  { id: 'cabin', name: 'log cabin', tier: 3, r: 2.6, h: 4.6, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'box', d: [4.8, 0.3, 4.0], p: [0, 0.15, 0], c: STONE }, ...logWall(4.3, 2.2, 3.5, 0.3),
    { s: 'gable', d: [5.3, 1.9, 4.5], p: [0, 2.5, 0], c: 0x4f4038 },
    { s: 'box', d: [0.9, 1.5, 0.08], p: [0, 1.05, 1.79], c: 0x4a3020 },
    { s: 'box', d: [0.75, 0.6, 0.06], p: [-1.4, 1.55, 1.79], c: LIT, e: 1 }, { s: 'box', d: [0.75, 0.6, 0.06], p: [1.4, 1.55, 1.79], c: LIT, e: 1 },
    { s: 'box', d: [4.3, 0.15, 1.2], p: [0, 0.38, 2.35], c: 0x8a6a48 },
    { s: 'cyl', d: [0.07, 0.07, 1.9, 6], p: [-2.0, 1.3, 2.85], c: WOOD_D }, { s: 'cyl', d: [0.07, 0.07, 1.9, 6], p: [2.0, 1.3, 2.85], c: WOOD_D },
    { s: 'box', d: [4.5, 0.1, 1.4], p: [0, 2.28, 2.4], r: [0.18, 0, 0], c: 0x4f4038 },
    { s: 'box', d: [0.6, 2.6, 0.6], p: [1.45, 3.1, -0.9], c: STONE }] },
  { id: 'lodge', name: 'lodge', tier: 4, r: 5, h: 8.5, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'box', d: [9.4, 0.4, 6.8], p: [0, 0.2, 0], c: STONE }, ...logWall(9, 3.2, 6.2, 0.4),
    { s: 'box', d: [6.4, 2.2, 5.2], p: [0, 4.7, -0.3], c: WOOD }, { s: 'box', d: [6.5, 0.1, 5.3], p: [0, 4.4, -0.3], c: WOOD_D }, { s: 'box', d: [6.5, 0.1, 5.3], p: [0, 5.0, -0.3], c: WOOD_D },
    { s: 'gable', d: [7.0, 2.4, 9.8], p: [0, 3.55, 0], r: [0, PI / 2, 0], c: 0x4f4038 }, { s: 'gable', d: [7.2, 2.4, 5.9], p: [0, 5.8, -0.3], c: 0x4f4038 },
    { s: 'box', d: [2.2, 1.6, 0.06], p: [0, 4.7, 2.31], c: LIT, e: 1 },
    { s: 'box', d: [1.4, 2.2, 0.08], p: [0, 1.5, 3.11], c: 0x4a3020 },
    { s: 'box', d: [1.2, 1.0, 0.06], p: [-2.8, 2.0, 3.11], c: LIT, e: 1 }, { s: 'box', d: [1.2, 1.0, 0.06], p: [2.8, 2.0, 3.11], c: LIT, e: 1 },
    { s: 'box', d: [9, 0.2, 1.8], p: [0, 0.5, 4.0], c: 0x8a6a48 },
    { s: 'cyl', d: [0.1, 0.1, 2.8, 6], p: [-4.2, 1.9, 4.7], c: WOOD_D }, { s: 'cyl', d: [0.1, 0.1, 2.8, 6], p: [4.2, 1.9, 4.7], c: WOOD_D }, { s: 'cyl', d: [0.1, 0.1, 2.8, 6], p: [0, 1.9, 4.7], c: WOOD_D },
    { s: 'box', d: [1.0, 7.2, 1.0], p: [-3.6, 4.0, -2.4], c: STONE }] },
  { id: 'lookout', name: 'lookout tower', tier: 3, r: 2.4, h: 12, fitR: 2.6, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.16, 0.22, 8.2, 6], p: [-1.5, 4.1, -1.5], r: [0.06, 0, -0.06], c: WOOD_D }, { s: 'cyl', d: [0.16, 0.22, 8.2, 6], p: [1.5, 4.1, -1.5], r: [0.06, 0, 0.06], c: WOOD_D },
    { s: 'cyl', d: [0.16, 0.22, 8.2, 6], p: [-1.5, 4.1, 1.5], r: [-0.06, 0, -0.06], c: WOOD_D }, { s: 'cyl', d: [0.16, 0.22, 8.2, 6], p: [1.5, 4.1, 1.5], r: [-0.06, 0, 0.06], c: WOOD_D },
    { s: 'box', d: [3.2, 0.12, 0.12], p: [0, 3, 1.45], r: [0, 0, 0.6], c: WOOD }, { s: 'box', d: [3.2, 0.12, 0.12], p: [0, 3, -1.45], r: [0, 0, -0.6], c: WOOD },
    { s: 'box', d: [4.0, 0.2, 4.0], p: [0, 8.2, 0], c: 0x8a6a48 }, { s: 'box', d: [3.2, 1.9, 3.2], p: [0, 9.25, 0], c: WOOD },
    { s: 'box', d: [3.24, 0.6, 3.24], p: [0, 9.5, 0], c: LIT, e: 1 },
    { s: 'cone', d: [3.0, 1.6, 4], p: [0, 11.0, 0], r: [0, PI / 4, 0], c: 0x4f4038 }] },
  { id: 'outhouse', name: 'outhouse', tier: 2, r: 0.75, h: 2.5, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'box', d: [1.2, 2.0, 1.2], p: [0, 1.0, 0], c: WOOD }, { s: 'gable', d: [1.5, 0.5, 1.5], p: [0, 2.0, 0], c: 0x4f4038 },
    { s: 'box', d: [0.7, 1.6, 0.05], p: [0, 0.85, 0.61], c: WOOD_D }, { s: 'cyl', d: [0.07, 0.07, 0.04, 8], p: [0, 1.45, 0.65], r: [PI / 2, 0, 0], c: LIT, e: 1 }] },
  { id: 'ptable', name: 'picnic table', tier: 1, r: 0.9, h: 0.8, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'box', d: [1.8, 0.08, 0.8], p: [0, 0.75, 0], c: 0xa07448 }, { s: 'box', d: [1.8, 0.06, 0.28], p: [0, 0.45, 0.62], c: 0xa07448 }, { s: 'box', d: [1.8, 0.06, 0.28], p: [0, 0.45, -0.62], c: 0xa07448 },
    { s: 'box', d: [0.08, 0.75, 1.5], p: [-0.7, 0.37, 0], c: WOOD_D }, { s: 'box', d: [0.08, 0.75, 1.5], p: [0.7, 0.37, 0], c: WOOD_D }] },
  { id: 'campfire', name: 'campfire', tier: 1, r: 0.55, h: 0.7, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'torus', d: [0.45, 0.11], p: [0, 0.08, 0], r: [PI / 2, 0, 0], c: STONE },
    { s: 'cyl', d: [0.07, 0.07, 0.8, 6], p: [0, 0.12, 0], r: [0, 0.5, PI / 2], c: WOOD_D }, { s: 'cyl', d: [0.07, 0.07, 0.8, 6], p: [0, 0.14, 0], r: [0, -0.7, PI / 2], c: WOOD_D },
    { s: 'cone', d: [0.24, 0.6, 6], p: [0, 0.42, 0], c: 0xff8a2a, e: 1 }, { s: 'cone', d: [0.13, 0.4, 6], p: [0.03, 0.36, 0.02], c: 0xffe08a, e: 1 }] },
  { id: 'woodpile', name: 'woodpile', tier: 1, r: 0.75, h: 0.65, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.17, 0.17, 1.4, 7], p: [0, 0.17, -0.18], r: [0, 0, PI / 2], c: 0x8a5a33 }, { s: 'cyl', d: [0.17, 0.17, 1.4, 7], p: [0, 0.17, 0.18], r: [0, 0, PI / 2], c: 0x9a6a3e },
    { s: 'cyl', d: [0.17, 0.17, 1.4, 7], p: [0, 0.46, 0], r: [0, 0, PI / 2], c: 0x8a5a33 }] },
  { id: 'post', name: 'fence post', tier: 0, r: 0.12, h: 0.95, fitR: 0.2, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.07, 0.085, 0.95, 6], p: [0, 0.47, 0], c: 0x8a6a48 }, { s: 'cone', d: [0.09, 0.08, 6], p: [0, 0.99, 0], c: 0x8a6a48 }] },
  { id: 'rail', name: 'wooden fence', tier: 1, r: 1.1, h: 0.95, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.07, 0.085, 0.95, 6], p: [-1.05, 0.47, 0], c: 0x7a5a3a }, { s: 'cyl', d: [0.07, 0.085, 0.95, 6], p: [1.05, 0.47, 0], c: 0x7a5a3a },
    { s: 'box', d: [2.2, 0.09, 0.06], p: [0, 0.42, 0], c: 0x9a7a52 }, { s: 'box', d: [2.2, 0.09, 0.06], p: [0, 0.78, 0], c: 0x9a7a52 }] },
  { id: 'lantern', name: 'trail lamp', tier: 1, r: 0.2, h: 2.1, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.06, 0.08, 1.9, 6], p: [0, 0.95, 0], c: WOOD_D }, { s: 'box', d: [0.26, 0.3, 0.26], p: [0, 1.95, 0], c: LIT, e: 1 },
    { s: 'cone', d: [0.22, 0.15, 4], p: [0, 2.17, 0], r: [0, PI / 4, 0], c: 0x3a3430 }] },
  { id: 'sign', name: 'trail sign', tier: 0, r: 0.25, h: 1.3, fitR: 0.3, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.05, 0.06, 1.3, 6], p: [0, 0.65, 0], c: WOOD_D }, { s: 'box', d: [0.62, 0.24, 0.05], p: [0.12, 1.1, 0], c: 0xa07448 },
    { s: 'box', d: [0.5, 0.2, 0.05], p: [-0.1, 0.8, 0], r: [0, 0.4, 0], c: 0xa07448 }] },
  { id: 'canoe', name: 'canoe', tier: 2, r: 1.4, h: 0.5, place: 'any', weight: 1, scatter: false, colors: [0xc0503a, 0x3f7a5a, 0xd9a03a], parts: [
    { s: 'sph', d: [0.45], k: [3.1, 0.6, 1], p: [0, 0.12, 0], c: '$' }, { s: 'box', d: [0.06, 0.04, 0.8], p: [0, 0.4, 0], c: WOOD_D }] },
  { id: 'cooler', name: 'cooler', tier: 0, r: 0.22, h: 0.32, place: 'any', weight: 1, scatter: false, colors: [0xc0392b, 0x2e6da4], parts: [
    { s: 'box', d: [0.44, 0.26, 0.28], p: [0, 0.13, 0], c: '$' }, { s: 'box', d: [0.46, 0.06, 0.3], p: [0, 0.29, 0], c: 0xf2f2f2 }] },
  { id: 'basket', name: 'picnic basket', tier: 0, r: 0.2, h: 0.35, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.2, 0.16, 0.22, 8], p: [0, 0.11, 0], c: 0xc9a05a }, { s: 'torus', d: [0.14, 0.02], p: [0, 0.24, 0], c: 0x8a5a33 }] },
  { id: 'blanket', name: 'picnic blanket', tier: 1, r: 0.8, h: 0.05, place: 'any', weight: 1, scatter: false, colors: [0xc0392b, 0x2e6da4, 0xd9a03a], parts: [
    { s: 'box', d: [1.6, 0.03, 1.2], p: [0, 0.02, 0], c: '$' }, { s: 'box', d: [1.62, 0.035, 0.18], p: [0, 0.02, 0.3], c: 0xf2efe8 }, { s: 'box', d: [0.18, 0.035, 1.22], p: [0.4, 0.02, 0], c: 0xf2efe8 }] },
  { id: 'hay', name: 'hay bale', tier: 1, r: 0.55, h: 1.0, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.5, 0.5, 1.1, 10], p: [0, 0.5, 0], r: [0, 0, PI / 2], c: 0xd9b85a }] },
  { id: 'sheep', name: 'sheep', tier: 1, r: 0.45, h: 0.75, place: 'any', weight: 1, scatter: false, mobile: { speed: 0.8, flee: true }, parts: [
    { s: 'ico', d: [0.34], k: [1.35, 1, 1], p: [0, 0.48, 0], c: 0xf2efe8 }, { s: 'box', d: [0.2, 0.22, 0.18], p: [0.46, 0.58, 0], c: 0x2b2622 },
    { s: 'box', d: [0.5, 0.3, 0.26], p: [0, 0.15, 0], c: 0x2b2622 }] },
  { id: 'goat', name: 'goat', tier: 1, r: 0.42, h: 0.8, place: 'any', weight: 1, scatter: false, mobile: { speed: 1.1, flee: true }, colors: [0xf2efe8, 0x8a5a33, 0x9a948a], parts: [
    { s: 'box', d: [0.6, 0.32, 0.26], p: [0, 0.5, 0], c: '$' }, { s: 'box', d: [0.2, 0.24, 0.18], p: [0.38, 0.68, 0], c: '$' },
    { s: 'cone', d: [0.03, 0.16, 4], p: [0.36, 0.86, 0.06], r: [0, 0, 0.5], c: 0x5a4a3e }, { s: 'cone', d: [0.03, 0.16, 4], p: [0.36, 0.86, -0.06], r: [0, 0, 0.5], c: 0x5a4a3e },
    { s: 'box', d: [0.5, 0.34, 0.22], p: [0, 0.17, 0], c: 0x3a3430 }] },
  { id: 'cow', name: 'cow', tier: 2, r: 1.1, h: 1.5, place: 'any', weight: 1, scatter: false, mobile: { speed: 0.7, flee: true }, colors: [0xf2efe8, 0x7a4a2a, 0x2b2622], parts: [
    { s: 'box', d: [1.7, 0.85, 0.8], p: [0, 1.0, 0], c: '$' }, { s: 'box', d: [0.5, 0.5, 0.82], p: [-0.3, 1.05, 0], c: 0x2b2622 },
    { s: 'box', d: [0.45, 0.45, 0.42], p: [1.05, 1.25, 0], c: '$' }, { s: 'box', d: [0.2, 0.18, 0.36], p: [1.3, 1.12, 0], c: 0xe8b0a0 },
    { s: 'box', d: [1.4, 0.6, 0.6], p: [0, 0.3, 0], c: 0x3a3430 }] },
  { id: 'chicken', name: 'chicken', tier: 0, r: 0.15, h: 0.32, place: 'any', weight: 1, scatter: false, mobile: { speed: 1.3, flee: true }, colors: [0xf5f2ea, 0xb0703a], parts: [
    { s: 'sph', d: [0.12], k: [1.2, 1, 1], p: [0, 0.16, 0], c: '$' }, { s: 'sph', d: [0.07], p: [0.11, 0.27, 0], c: '$' },
    { s: 'cone', d: [0.025, 0.06, 4], p: [0.18, 0.27, 0], r: [0, 0, -PI / 2], c: 0xf2a020 }, { s: 'box', d: [0.06, 0.05, 0.02], p: [0.1, 0.34, 0], c: 0xd02a20 }] },
  { id: 'fruittree', name: 'apple tree', tier: 2, r: 0.9, h: 2.8, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.12, 0.16, 1.4, 6], p: [0, 0.7, 0], c: 0x6e4a2a }, { s: 'ico', d: [0.95], p: [0, 2.0, 0], c: 0x5a9a48 },
    { s: 'sph', d: [0.1], p: [0.6, 2.0, 0.5], c: 0xd0342a }, { s: 'sph', d: [0.1], p: [-0.5, 1.8, 0.55], c: 0xd0342a }, { s: 'sph', d: [0.1], p: [0.2, 2.5, -0.65], c: 0xd0342a }] },
  { id: 'logbench', name: 'log bench', tier: 1, r: 0.7, h: 0.5, place: 'any', weight: 1, scatter: false, parts: [
    { s: 'cyl', d: [0.18, 0.18, 1.4, 7], p: [0, 0.38, 0], r: [0, 0, PI / 2], c: 0x8a5a33 }, { s: 'box', d: [0.14, 0.3, 0.3], p: [-0.5, 0.15, 0], c: WOOD_D }, { s: 'box', d: [0.14, 0.3, 0.3], p: [0.5, 0.15, 0], c: WOOD_D }] },
);
NATURE.tierLines[3] = 'Cabins and lookout towers. Check-out time.';
NATURE.tierLines[4] = 'The lodge. Whole vacations, gone.';
NATURE.scatterMul = 0.62;

// Vignettes: small hand-designed scenes placed by the generator. Positions are
// relative to the scene centre; yaw 0 means the scene "faces" +z (south, toward the camera).
const ring = (n, rad, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return [Math.cos(a) * rad, Math.sin(a) * rad, a]; });
const penned = (kind, n, rad, rng, s = 1) => Array.from({ length: n }, () => {
  const a = rng.range(0, 6.28), d = rng.range(0, rad * 0.75);
  return { k: kind, x: Math.cos(a) * d, z: Math.sin(a) * d, s, home: rad };
});
function fenceSquare(side, gateSide = 's') {
  const items = [], n = Math.round(side / 2.2), L = n * 2.2;
  for (const sd of ['n', 's', 'e', 'w']) for (let i = 0; i < n; i++) {
    if (sd === gateSide && i === Math.floor(n / 2)) continue; // a gate gap
    const a = -L / 2 + 1.1 + i * 2.2;
    if (sd === 'n') items.push({ k: 'rail', x: a, z: -L / 2, yaw: 0 });
    if (sd === 's') items.push({ k: 'rail', x: a, z: L / 2, yaw: 0 });
    if (sd === 'e') items.push({ k: 'rail', x: L / 2, z: a, yaw: Math.PI / 2 });
    if (sd === 'w') items.push({ k: 'rail', x: -L / 2, z: a, yaw: Math.PI / 2 });
  }
  return items;
}
NATURE.vignettes = [
  { id: 'campsite', r: 5.5, weight: 3, build: (rng) => [
    { k: 'campfire', x: 0, z: 0 },
    ...ring(3, 1.7, rng.range(0, 6)).map(([x, z, a]) => ({ k: rng.chance(0.5) ? 'logbench' : 'log', x, z, yaw: -a + Math.PI / 2, s: 0.8 })),
    ...ring(2, 3.6, rng.range(0, 6)).map(([x, z]) => ({ k: 'tent', x, z, s: 0.9, yaw: Math.atan2(-x, -z) })),
    { k: 'cooler', x: 2.2, z: 2.6, yaw: 0.3 }, { k: 'lantern', x: -2.6, z: 1.9 }, { k: 'woodpile', x: -0.6, z: -3.4, yaw: 0.2 }] },
  { id: 'pen', r: 6.5, weight: 3, build: (rng) => {
    const animal = rng.pick(['sheep', 'sheep', 'goat', 'cow']);
    return [...fenceSquare(8.8, rng.pick(['n', 's', 'e', 'w'])), ...penned(animal, animal === 'cow' ? 3 : 6, 3.2, rng),
      { k: 'hay', x: 2.4, z: -2.6, yaw: 0.4 }, { k: 'hay', x: 2.4, z: -1.3, yaw: 0.2 }];
  } },
  { id: 'homestead', r: 8.5, weight: 2, build: (rng) => [
    { k: 'cabin', x: 0, z: -2, yaw: 0 }, { k: 'woodpile', x: 3.6, z: -2.4, yaw: Math.PI / 2 }, { k: 'outhouse', x: -4.6, z: -3.6, yaw: 0.3 },
    { k: 'ptable', x: -3.2, z: 2.6, yaw: 0.2 }, { k: 'sign', x: 2.2, z: 5.6 },
    ...penned('chicken', 5, 2.4, rng).map((it) => ({ ...it, x: it.x + 3.6, z: it.z + 2.4, homeX: 3.6, homeZ: 2.4 })),
    ...[-5.4, -3.8, -2.2, 0.8, 2.4, 4.0, 5.6].map((x) => ({ k: 'post', x, z: 6.4 }))] },
  { id: 'picnic', r: 4.6, weight: 2, build: (rng) => [
    { k: 'blanket', x: 0, z: 0, yaw: rng.range(-0.3, 0.3) }, { k: 'basket', x: 0.3, z: -0.2 },
    { k: 'ptable', x: -2.6, z: -1.2, yaw: 0.3 }, { k: 'ptable', x: 2.6, z: -1.4, yaw: -0.2 }, { k: 'lantern', x: 0, z: -3.2 }, { k: 'cooler', x: 1.2, z: 1.3 }] },
  { id: 'orchard', r: 7.5, weight: 2, build: (rng) => {
    const out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push({ k: 'fruittree', x: i * 4.2 + rng.range(-0.3, 0.3), z: j * 4.2 + rng.range(-0.3, 0.3), s: rng.range(0.85, 1.1) });
    out.push({ k: 'hay', x: 2.1, z: 0, yaw: 0.2 });
    return out;
  } },
  { id: 'lookout', r: 4.5, weight: 1, minW: 50, build: () => [{ k: 'lookout', x: 0, z: 0, yaw: 0.2 }, { k: 'sign', x: 2.6, z: 2.4 }, { k: 'logbench', x: -2.6, z: 2.6, yaw: 0.4 }] },
  { id: 'lodge', r: 11, weight: 1, minW: 70, build: (rng) => [
    { k: 'lodge', x: 0, z: -2, yaw: 0 }, ...[-5, -1.8, 1.8, 5].map((x) => ({ k: 'lantern', x, z: 5.4 })),
    { k: 'logbench', x: -3.4, z: 6.4 }, { k: 'logbench', x: 3.4, z: 6.4 }, { k: 'canoe', x: 7.6, z: 2, yaw: 1.4 }, { k: 'canoe', x: 8.8, z: 2.4, yaw: 1.5 },
    { k: 'ptable', x: -7.4, z: 3, yaw: 0.4 }, { k: 'campfire', x: 0, z: 8.2 }, { k: 'sign', x: 0, z: 10.2 }] },
];
NATURE.trail = { post: 'post', lamp: 'lantern', sign: 'sign', postGap: 2.6, lampGap: 18 };

// ============================================================================
// ANT'S GARDEN rebuild (Nov 20): recognisable bugs, plants and lost picnic
// things at bug scale, plus grouped scenes (anthill, flower bed, fairy ring…).
// ============================================================================
{
  const keep = Object.fromEntries(GARDEN.kinds.map((k) => [k.id, k]));
  const G = 0x5a9a3a, GD = 0x3f7a2a, BLK = 0x1a1612, cones = (n, sc, col) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.4, lean = 0.12 + (i % 3) * 0.08;
    return { s: 'cone', d: [0.055 * sc, (1.05 + (i % 3) * 0.22) * sc, 4], p: [Math.cos(a) * 0.1 * sc, (0.5 + (i % 3) * 0.1) * sc, Math.sin(a) * 0.1 * sc], r: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], c: col };
  });
  const studs = (xs, zs, y, r, h) => xs.flatMap((x) => zs.map((z) => ({ s: 'cyl', d: [r, r, h, 10], p: [x, y, z], c: '$' })));
  keep.ant.weight = 6; keep.sand.weight = 1; keep.gmush.place = 'cluster';
  GARDEN.kinds = [
    keep.sand, keep.ant,
    { id: 'crumb', name: 'cookie crumb', tier: 0, r: 0.15, h: 0.16, place: 'cluster', weight: 3, colors: [0xd9a55a, 0xc58a3e, 0xe0b46a], parts: [
      { s: 'ico', d: [0.14], k: [1, 0.65, 1], p: [0, 0.08, 0], c: '$' }, { s: 'sph', d: [0.035], p: [0.05, 0.13, 0.03], c: 0x4a2a14 }, { s: 'sph', d: [0.03], p: [-0.06, 0.12, -0.02], c: 0x4a2a14 }] },
    { id: 'seed', name: 'sunflower seed', tier: 0, r: 0.12, h: 0.12, place: 'any', weight: 2, parts: [
      { s: 'sph', d: [0.1], k: [1.7, 0.6, 1], p: [0, 0.06, 0], c: 0x2b2622 }, { s: 'box', d: [0.3, 0.02, 0.025], p: [0, 0.11, 0], c: 0xd9d2c0 }] },
    { id: 'sprout', name: 'sprout', tier: 0, r: 0.15, h: 0.38, place: 'cluster', weight: 3, parts: [
      { s: 'cone', d: [0.03, 0.36, 4], p: [0, 0.18, 0], c: G }, { s: 'cone', d: [0.03, 0.3, 4], p: [0.06, 0.14, 0.03], r: [0, 0, -0.4], c: GD }, { s: 'cone', d: [0.03, 0.3, 4], p: [-0.05, 0.14, -0.03], r: [0, 0, 0.4], c: G }] },
    { id: 'ladybug', name: 'ladybug', tier: 0, r: 0.22, h: 0.2, place: 'cluster', weight: 3, mobile: { speed: 0.6, flee: true }, colors: [0xd8281e, 0xe8701e], parts: [
      { s: 'dome', d: [0.2], k: [1.15, 0.8, 1], p: [0, 0, 0], c: '$' }, { s: 'sph', d: [0.08], p: [0.21, 0.06, 0], c: BLK },
      { s: 'box', d: [0.4, 0.012, 0.018], p: [-0.01, 0.162, 0], c: BLK },
      { s: 'ico', d: [0.04], k: [1, 0.4, 1], p: [0.06, 0.145, 0.08], c: BLK }, { s: 'ico', d: [0.04], k: [1, 0.4, 1], p: [-0.08, 0.14, -0.08], c: BLK },
      { s: 'ico', d: [0.04], k: [1, 0.4, 1], p: [0.07, 0.145, -0.09], c: BLK }, { s: 'ico', d: [0.04], k: [1, 0.4, 1], p: [-0.07, 0.14, 0.09], c: BLK }] },
    // a fallen petal: the small snack (daisies themselves tower over the bugs, as they would for an ant)
    { id: 'petal', name: 'fallen petal', tier: 0, r: 0.16, h: 0.04, place: 'cluster', weight: 3, colors: [0xf8f6ee, 0xff8fc8, 0xf2c21b, 0xe8505b], parts: [
      { s: 'sph', d: [0.15, 8, 3], k: [1.1, 0.12, 0.6], p: [0, 0.02, 0], c: '$' }] },
    // tier 1
    keep.gpebble, keep.berry, keep.clover,
    { id: 'beetle', name: 'beetle', tier: 1, r: 0.45, h: 0.38, place: 'any', weight: 3, mobile: { speed: 1.4, flee: true }, colors: [0x2e8b57, 0x2d5fa8, 0x8b1e1e, 0x6a3fa0], parts: [
      { s: 'sph', d: [0.32], k: [1.25, 0.6, 0.95], p: [-0.03, 0.2, 0], c: '$' }, { s: 'box', d: [0.62, 0.012, 0.02], p: [-0.03, 0.39, 0], c: BLK },
      { s: 'sph', d: [0.13], p: [0.38, 0.15, 0], c: BLK },
      { s: 'box', d: [0.04, 0.03, 0.78], p: [-0.18, 0.07, 0], c: BLK }, { s: 'box', d: [0.04, 0.03, 0.78], p: [0.02, 0.07, 0], c: BLK }, { s: 'box', d: [0.04, 0.03, 0.74], p: [0.2, 0.07, 0], c: BLK },
      { s: 'cyl', d: [0.012, 0.012, 0.32, 4], p: [0.55, 0.26, 0.08], r: [0.3, 0, -1.0], c: BLK }, { s: 'cyl', d: [0.012, 0.012, 0.32, 4], p: [0.55, 0.26, -0.08], r: [-0.3, 0, -1.0], c: BLK }] },
    { id: 'spider', name: 'spider', tier: 1, r: 0.5, h: 0.4, place: 'any', weight: 2, mobile: { speed: 1.6, flee: false }, parts: [
      { s: 'sph', d: [0.21], k: [1.2, 0.9, 1], p: [-0.18, 0.22, 0], c: 0x2b2420 }, { s: 'sph', d: [0.12], p: [0.1, 0.16, 0], c: 0x2b2420 },
      { s: 'sph', d: [0.06], k: [1, 0.4, 1], p: [-0.18, 0.4, 0], c: 0xd9a03a },
      ...[-0.75, -0.25, 0.25, 0.75].map((a) => ({ s: 'box', d: [0.035, 0.035, 1.05], p: [0.05, 0.13, 0], r: [0.18, a, 0], c: 0x2b2420 }))] },
    { id: 'grasshopper', name: 'grasshopper', tier: 1, r: 0.55, h: 0.45, place: 'any', weight: 2, mobile: { speed: 2.6, flee: true }, parts: [
      { s: 'sph', d: [0.14], k: [2.6, 1, 1], p: [0, 0.22, 0], c: 0x6aa83a }, { s: 'sph', d: [0.11], p: [0.38, 0.27, 0], c: 0x6aa83a },
      { s: 'sph', d: [0.035], p: [0.45, 0.31, 0.06], c: BLK }, { s: 'sph', d: [0.035], p: [0.45, 0.31, -0.06], c: BLK },
      { s: 'box', d: [0.55, 0.05, 0.05], p: [-0.1, 0.32, 0.13], r: [0, 0, 0.55], c: 0x4f8a2a }, { s: 'box', d: [0.55, 0.05, 0.05], p: [-0.1, 0.32, -0.13], r: [0, 0, 0.55], c: 0x4f8a2a },
      { s: 'box', d: [0.04, 0.2, 0.3], p: [0.18, 0.1, 0], c: 0x4f8a2a },
      { s: 'cyl', d: [0.01, 0.01, 0.45, 4], p: [0.32, 0.45, 0.05], r: [0.2, 0, 1.0], c: 0x4f8a2a }, { s: 'cyl', d: [0.01, 0.01, 0.45, 4], p: [0.32, 0.45, -0.05], r: [-0.2, 0, 1.0], c: 0x4f8a2a }] },
    { id: 'caterpillar', name: 'caterpillar', tier: 1, r: 0.6, h: 0.32, place: 'cluster', weight: 2, mobile: { speed: 0.35, flee: false }, parts: [
      ...[-0.45, -0.22, 0, 0.22].map((x, i) => ({ s: 'sph', d: [0.13, 7, 4], p: [x, 0.13 + (i % 2) * 0.03, 0], c: i % 2 ? 0x7ac04a : 0x5a9a38 })),
      { s: 'sph', d: [0.15, 7, 5], p: [0.46, 0.17, 0], c: 0x3f7a2a },
      { s: 'cyl', d: [0.012, 0.012, 0.18, 4], p: [0.52, 0.34, 0.05], r: [0.3, 0, -0.3], c: BLK }, { s: 'cyl', d: [0.012, 0.012, 0.18, 4], p: [0.52, 0.34, -0.05], r: [-0.3, 0, -0.3], c: BLK }] },
    { id: 'daisy', name: 'daisy', tier: 2, r: 0.9, h: 2.5, place: 'cluster', weight: 2, parts: scaleParts([
      { s: 'cyl', d: [0.015, 0.015, 0.45, 4], p: [0, 0.22, 0], c: G }, { s: 'cyl', d: [0.17, 0.17, 0.02, 10], p: [0, 0.46, 0], c: 0xf8f6ee },
      { s: 'sph', d: [0.065, 8, 5], k: [1, 0.5, 1], p: [0, 0.48, 0], c: 0xf2c21b }, { s: 'sph', d: [0.05, 6, 3], k: [1.6, 0.2, 0.6], p: [0.06, 0.2, 0], r: [0, 0, -0.4], c: GD }], 5.2) },
    { id: 'tulip', name: 'tulip', tier: 2, r: 1.05, h: 4.7, place: 'cluster', weight: 2, colors: [0xe8505b, 0xff8fc8, 0xf2c21b, 0x9b6bd6], parts: scaleParts([
      { s: 'cyl', d: [0.03, 0.03, 1.05, 5], p: [0, 0.52, 0], c: G }, { s: 'sph', d: [0.14, 8, 5], k: [0.6, 2.4, 0.25], p: [0.1, 0.38, 0], r: [0, 0, -0.3], c: GD },
      { s: 'cyl', d: [0.17, 0.1, 0.32, 7], p: [0, 1.17, 0], c: '$' }], 3.5) },
    { id: 'tuft', name: 'grass tuft', tier: 1, r: 0.4, h: 1.6, place: 'cluster', weight: 5, colors: [0x5a9a3a, 0x6aaa42, 0x4f8a32], parts: cones(5, 1, '$') },
    { id: 'cookie', name: 'cookie', tier: 1, r: 0.55, h: 0.2, place: 'any', weight: 1, parts: [
      { s: 'cyl', d: [0.55, 0.55, 0.16, 12], p: [0, 0.08, 0], c: 0xc98a4a },
      ...[[0.2, 0.1], [-0.18, 0.2], [0.05, -0.25], [-0.22, -0.12]].map(([x, z]) => ({ s: 'sph', d: [0.06], k: [1, 0.6, 1], p: [x, 0.16, z], c: 0x3a2010 }))] },
    { id: 'leaf', name: 'leaf', tier: 1, r: 0.65, h: 0.1, place: 'any', weight: 3, colors: [0x5fae4f, 0xd98a2b, 0xc0392b, 0xe0b030], parts: [
      { s: 'sph', d: [0.45], k: [1.45, 0.07, 0.75], p: [0, 0.04, 0], c: '$' }, { s: 'box', d: [1.2, 0.02, 0.03], p: [0, 0.07, 0], c: 0x6a4a2a },
      { s: 'cyl', d: [0.015, 0.015, 0.25, 4], p: [0.72, 0.04, 0], r: [0, 0, PI / 2], c: 0x6a4a2a }] },
    // tier 2
    keep.snail, keep.gmush, keep.acorn,
    { id: 'cap', name: 'bottle cap', tier: 2, r: 1.05, h: 0.42, place: 'any', weight: 2, colors: [0xd8281e, 0x2d5fa8, 0x2e8b57, 0xf2b134], parts: [
      { s: 'cyl', d: [1, 1, 0.38, 22], p: [0, 0.19, 0], c: '$' }, { s: 'torus', d: [0.97, 0.05], p: [0, 0.38, 0], r: [PI / 2, 0, 0], c: 0xd8d8d8 },
      { s: 'cyl', d: [0.78, 0.78, 0.02, 20], p: [0, 0.39, 0], c: 0xf2f2f2 }, { s: 'cyl', d: [0.36, 0.36, 0.025, 14], p: [0, 0.4, 0], c: '$' }] },
    { id: 'butterfly', name: 'butterfly', tier: 2, r: 0.9, h: 1.0, place: 'cluster', weight: 2, mobile: { speed: 1.2, flee: true }, colors: [0xf08a24, 0x3a8ae0, 0xf2d24b, 0xe85aa0], parts: [
      { s: 'cyl', d: [0.04, 0.04, 0.6, 5], p: [0, 0.55, 0], r: [0, 0, PI / 2], c: 0x2b2420 },
      { s: 'sph', d: [0.42], k: [1, 0.07, 1.3], p: [0.08, 0.62, 0.45], r: [0.55, 0, 0], c: '$' }, { s: 'sph', d: [0.42], k: [1, 0.07, 1.3], p: [0.08, 0.62, -0.45], r: [-0.55, 0, 0], c: '$' },
      { s: 'sph', d: [0.28], k: [1, 0.07, 1.1], p: [-0.22, 0.58, 0.3], r: [0.45, 0, 0], c: '$' }, { s: 'sph', d: [0.28], k: [1, 0.07, 1.1], p: [-0.22, 0.58, -0.3], r: [-0.45, 0, 0], c: '$' },
      { s: 'sph', d: [0.08], k: [1, 0.3, 1], p: [0.1, 0.72, 0.5], r: [0.55, 0, 0], c: 0x1a1612 }, { s: 'sph', d: [0.08], k: [1, 0.3, 1], p: [0.1, 0.72, -0.5], r: [-0.55, 0, 0], c: 0x1a1612 }] },
    { id: 'fern', name: 'fern', tier: 2, r: 1.0, h: 0.9, place: 'cluster', weight: 3, parts: Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return { s: 'sph', d: [0.55, 8, 4], k: [1.7, 0.06, 0.32], p: [Math.cos(a) * 0.62, 0.32, -Math.sin(a) * 0.62], r: [0, a, 0.38], c: i % 2 ? 0x4f8a32 : 0x5f9a3a };
    }) },
    { id: 'brick', name: 'toy brick', tier: 2, r: 1.0, h: 0.85, place: 'any', weight: 2, colors: [0xd8281e, 0x2d5fa8, 0xf2c21b, 0x2e8b57], parts: [
      { s: 'box', d: [1.8, 0.65, 0.9], p: [0, 0.325, 0], c: '$' }, ...studs([-0.675, -0.225, 0.225, 0.675], [-0.225, 0.225], 0.72, 0.16, 0.15)] },
    { id: 'worm', name: 'worm', tier: 2, r: 1.0, h: 0.3, place: 'any', weight: 1, mobile: { speed: 0.6, flee: true }, parts:
      Array.from({ length: 7 }, (_, i) => ({ s: 'sph', d: [0.15, 7, 4], p: [-0.9 + i * 0.3, 0.14, Math.sin(i * 0.9) * 0.18], c: i === 6 ? 0xd9808a : 0xe89aa0 })) },
    { id: 'anthill', name: 'anthill', tier: 2, r: 1.3, h: 1.0, place: 'any', weight: 1, scatter: false, parts: [
      { s: 'cone', d: [1.3, 1.0, 12], p: [0, 0.5, 0], c: 0x9a7048 }, { s: 'sph', d: [0.12], k: [1, 0.4, 1], p: [0, 0.98, 0], c: 0x2b1a10 },
      { s: 'ico', d: [0.12], p: [0.9, 0.08, 0.5], c: 0xb08a5a }, { s: 'ico', d: [0.1], p: [-0.7, 0.07, 0.8], c: 0xb08a5a }, { s: 'ico', d: [0.1], p: [0.2, 0.07, -1.1], c: 0xb08a5a }] },
    // tier 3
    keep.dandelion, keep.stone, keep.marble,
    { ...keep.apple, parts: [...keep.apple.parts, { s: 'sph', d: [0.5], k: [1.3, 0.08, 0.6], p: [0.45, 4.25, 0], r: [0, 0, 0.4], c: G }] },
    { id: 'tallgrass', name: 'tall grass', tier: 3, r: 1.4, h: 6.5, place: 'cluster', weight: 4, colors: [0x5a9a3a, 0x6aaa42, 0x4f8a32], parts: cones(6, 4.2, '$') },
    { id: 'sunflower', name: 'sunflower', tier: 3, r: 1.4, h: 8, place: 'any', weight: 1, scatter: false, parts: [
      { s: 'cyl', d: [0.12, 0.16, 6.8, 6], p: [0, 3.4, 0], c: G }, { s: 'sph', d: [0.55], k: [1.6, 0.08, 0.7], p: [0.7, 2.6, 0], r: [0, 0, 0.3], c: GD },
      { s: 'sph', d: [0.55], k: [1.6, 0.08, 0.7], p: [-0.7, 3.8, 0], r: [0, 0, -0.3], c: GD },
      { s: 'cyl', d: [1.35, 1.35, 0.15, 18], p: [0, 7.2, 0.2], r: [1.15, 0, 0], c: 0xf2c21b }, { s: 'cyl', d: [0.72, 0.72, 0.2, 14], p: [0, 7.24, 0.3], r: [1.15, 0, 0], c: 0x5a3a1a }] },
    { id: 'bigbrick', name: 'giant toy brick', tier: 3, r: 2.2, h: 2.0, place: 'any', weight: 2, colors: [0xd8281e, 0x2d5fa8, 0xf2c21b, 0x2e8b57], parts: [
      { s: 'box', d: [4, 1.5, 2], p: [0, 0.75, 0], c: '$' }, ...studs([-1.5, -0.5, 0.5, 1.5], [-0.5, 0.5], 1.65, 0.34, 0.3)] },
    // tier 4
    { id: 'pot', name: 'flower pot', tier: 4, r: 4.6, h: 12, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [4.2, 3.2, 6, 16], p: [0, 3, 0], c: 0xc0603a }, { s: 'cyl', d: [4.6, 4.6, 1.0, 16], p: [0, 6.3, 0], c: 0xb0552f },
      { s: 'cyl', d: [4.2, 4.2, 0.2, 16], p: [0, 6.7, 0], c: 0x4a3020 },
      { s: 'cyl', d: [0.14, 0.14, 4.4, 5], p: [-1.1, 8.9, 0.3], c: G }, { s: 'cyl', d: [0.14, 0.14, 3.6, 5], p: [1.0, 8.5, -0.4], c: G },
      { s: 'cyl', d: [0.85, 0.5, 1.5, 7], p: [-1.1, 11.4, 0.3], c: 0xe8505b }, { s: 'cyl', d: [0.85, 0.5, 1.5, 7], p: [1.0, 10.6, -0.4], c: 0xff8fc8 },
      { s: 'sph', d: [0.9], k: [0.5, 2, 0.2], p: [0, 8.2, 0.6], r: [0, 0, 0.4], c: GD }] },
    { id: 'wcan', name: 'watering can', tier: 4, r: 5, h: 8, place: 'any', weight: 2, colors: [0x52b06a, 0x3c8dde, 0xe8a03a], parts: [
      { s: 'cyl', d: [3.1, 3.3, 5, 16], p: [0, 2.5, 0], c: '$' }, { s: 'cyl', d: [1.2, 1.2, 0.6, 12], p: [-0.8, 5.2, 0], c: 0xd0d0d0 },
      { s: 'cyl', d: [0.35, 0.5, 6.5, 8], p: [4.4, 3.6, 0], r: [0, 0, -1.05], c: '$' }, { s: 'cyl', d: [0.95, 0.45, 0.5, 12], p: [7.15, 5.25, 0], r: [0, 0, -1.05], c: 0xd0d0d0 },
      { s: 'torus', d: [2.0, 0.25], p: [-0.4, 5.6, 0], c: '$' }] },
    { id: 'trowel', name: 'garden trowel', tier: 4, r: 4.8, h: 1.2, place: 'any', weight: 2, parts: [
      { s: 'sph', d: [1.8], k: [1.5, 0.12, 0.9], p: [-1.4, 0.3, 0], c: 0xb8bcc4 }, { s: 'cyl', d: [0.15, 0.15, 1.3, 6], p: [1.3, 0.4, 0], r: [0, 0, PI / 2], c: 0x9a9ea6 },
      { s: 'cyl', d: [0.5, 0.5, 0.3, 10], p: [2.0, 0.45, 0], r: [0, 0, PI / 2], c: 0xc8ccd4 }, { s: 'cyl', d: [0.45, 0.4, 3, 10], p: [3.6, 0.45, 0], r: [0, 0, PI / 2], c: 0x8a5a33 }] },
    { id: 'teacup', name: 'teacup', tier: 4, r: 4.2, h: 4, place: 'any', weight: 2, colors: [0xf5f2ea, 0xbfd9ea, 0xf2c4c4], parts: [
      { s: 'cyl', d: [4.2, 3.4, 0.35, 20], p: [0, 0.18, 0], c: 0xf5f2ea }, { s: 'cyl', d: [3, 2.2, 3.2, 20], p: [0, 2.0, 0], c: '$' },
      { s: 'cyl', d: [2.88, 2.88, 0.05, 20], p: [0, 3.45, 0], c: 0x8a4a1a }, { s: 'torus', d: [3, 0.08], p: [0, 3.6, 0], r: [PI / 2, 0, 0], c: 0xd9b048 },
      { s: 'torus', d: [0.9, 0.22], p: [3.1, 2.1, 0], c: '$' }] },
  ];
  GARDEN.tierLines = [null, 'Beetles and spiders. The bugs are panicking.', 'Bottle caps and butterflies now.', 'Apples. Whole apples. Delicious.', 'Teacups and flower pots. The gardener will notice this.'];
  GARDEN.scatterMul = 1.1;
  // the heavy thing you drag onto pressure plates: a spool of thread at bug scale
  GARDEN.crate = { name: 'thread spool', colors: [0xd8281e, 0x2d5fa8, 0x8a3fb0], parts: [
    { s: 'cyl', d: [0.95, 0.95, 0.22, 16], p: [0, 0.11, 0], c: 0xc9a06a }, { s: 'cyl', d: [0.95, 0.95, 0.22, 16], p: [0, 1.49, 0], c: 0xc9a06a },
    { s: 'cyl', d: [0.72, 0.72, 1.16, 16], p: [0, 0.8, 0], c: '$' }, { s: 'cyl', d: [0.2, 0.2, 0.02, 8], p: [0, 1.61, 0], c: 0x4a3020 }] };
  GARDEN.densityBoost = 1.25;
  const line = (n, x0, z0, x1, z1, extra) => Array.from({ length: n }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / Math.max(1, n - 1), z: z0 + ((z1 - z0) * i) / Math.max(1, n - 1), ...extra }));
  GARDEN.vignettes = [
    { id: 'anthill', r: 7, weight: 3, build: (rng) => {
      const a = rng.range(0, 6.28), ex = Math.cos(a) * 6, ez = Math.sin(a) * 6, yaw = Math.atan2(-ez, ex);
      return [{ k: 'anthill', x: 0, z: 0 },
        ...penned('ant', 8, 2.6, rng),
        ...line(7, Math.cos(a) * 1.6, Math.sin(a) * 1.6, ex * 0.85, ez * 0.85, { k: 'ant', yaw, mobileOff: true }),
        { k: 'cookie', x: ex, z: ez }, { k: 'crumb', x: ex + 0.7, z: ez - 0.4 }, { k: 'crumb', x: ex - 0.5, z: ez + 0.6 }, { k: 'crumb', x: ex + 0.2, z: ez + 0.8 }];
    } },
    { id: 'flowerbed', r: 5.5, weight: 3, build: (rng) => {
      const out = [];
      // tall flowers on a loose grid so they don't grow through each other; petals underneath
      for (const [x, z] of [[-3, -2.2], [0, -2.6], [3, -2.2], [-1.5, 0.4], [1.6, 0.2], [-3.2, 2.6], [0.2, 2.8], [3.3, 2.4]]) out.push({ k: rng.next() < 0.5 ? 'tulip' : 'daisy', x: x + rng.range(-0.3, 0.3), z: z + rng.range(-0.3, 0.3) });
      for (let i = 0; i < 10; i++) out.push({ k: 'petal', x: rng.range(-4, 4), z: rng.range(-3.5, 3.5) });
      out.push({ k: 'clover', x: 3.4, z: 2.4 }, { k: 'clover', x: -3.6, z: -2.2 }, { k: 'tuft', x: -4.2, z: 2.6 }, { k: 'tuft', x: 4.2, z: -2.8 }, { k: 'fern', x: 0, z: -4.2 });
      out.push(...penned('ladybug', 2, 3.5, rng), { k: 'butterfly', x: rng.range(-2, 2), z: rng.range(-2, 2), home: 4 });
      return out;
    } },
    { id: 'fairyring', r: 4.6, weight: 2, build: (rng) => [
      ...ring(7, 3.2, rng.range(0, 6)).map(([x, z]) => ({ k: 'gmush', x, z, s: rng.range(0.55, 0.8) })),
      { k: 'snail', x: 0, z: 0 }, { k: 'sprout', x: 1, z: 0.8 }, { k: 'sprout', x: -0.9, z: -0.7 }] },
    { id: 'toys', r: 6, weight: 2, build: (rng) => [
      { k: 'bigbrick', x: 0, z: -1, yaw: rng.range(-0.4, 0.4) }, { k: 'brick', x: 3.2, z: 1.6, yaw: 0.6 }, { k: 'brick', x: -3, z: 1.4, yaw: -0.3 }, { k: 'brick', x: -0.6, z: 2.6, yaw: 1.4 },
      { k: 'marble', x: 3.8, z: -2.6, s: 0.6 }, { k: 'cap', x: -3.8, z: -2.6 }] },
    { id: 'picnicspill', r: 5, weight: 2, build: (rng) => [
      { k: 'cookie', x: 0, z: 0 }, ...ring(6, 1.4, rng.range(0, 6)).map(([x, z]) => ({ k: 'crumb', x, z })),
      { k: 'berry', x: 2.4, z: 1 }, { k: 'berry', x: 2.9, z: 1.6 }, { k: 'berry', x: -2.6, z: -1.2 }, { k: 'cap', x: -2.2, z: 2.4 },
      ...ring(6, 2.4, 0.3).map(([x, z]) => ({ k: 'ant', x, z, yaw: Math.atan2(z, -x), mobileOff: true }))] },
    { id: 'sunflowers', r: 6, weight: 2, build: (rng) => [
      ...[-3.5, 0, 3.5].map((x) => ({ k: 'sunflower', x, z: -1.5 + rng.range(-0.4, 0.4), yaw: 0 })),
      { k: 'fern', x: -1.8, z: 1.8 }, { k: 'fern', x: 1.8, z: 2 }, { k: 'tuft', x: 4.8, z: 1.2 }, { k: 'caterpillar', x: 0.4, z: 2.6, home: 2.5 }] },
  ];
}

// ============================================================================
// In-between sizes (round 2): fill the biggest jumps between size tiers so the
// next thing to eat is never too far away.
// ============================================================================
{
  const w = (x, z, rr = 0.3, y = rr) => ({ s: 'cyl', d: [rr, rr, 0.2, 10], p: [x, y, z], r: [Math.PI / 2, 0, 0], c: 0x222222 });
  CITY.kinds.push(
    { id: 'hotdog', name: 'hot dog cart', tier: 1, r: 0.8, h: 1.9, place: 'walk', weight: 3, parts: [
      { s: 'box', d: [1.4, 0.8, 0.8], p: [0, 0.75, 0], c: 0xe8e4dc }, { s: 'cyl', d: [0.95, 0.95, 0.05, 12], p: [0, 1.85, 0], c: 0xe8505b },
      { s: 'cyl', d: [0.03, 0.03, 0.9, 4], p: [0, 1.4, 0], c: 0x888888 }, w(0.45, 0.42, 0.22), w(-0.45, 0.42, 0.22)] },
    { id: 'busstop', name: 'bus shelter', tier: 2, r: 1.5, h: 2.5, place: 'walk', weight: 2, parts: [
      { s: 'box', d: [3.6, 0.12, 1.4], p: [0, 2.4, 0], c: 0x3a3f48 }, { s: 'box', d: [3.4, 2.2, 0.06], p: [0, 1.2, -0.6], c: 0x9cc6e0 },
      { s: 'box', d: [0.1, 2.3, 1.3], p: [-1.75, 1.15, 0], c: 0x3a3f48 }, { s: 'box', d: [0.1, 2.3, 1.3], p: [1.75, 1.15, 0], c: 0x3a3f48 },
      { s: 'box', d: [2.4, 0.08, 0.4], p: [0, 0.5, -0.3], c: 0x9a6236 }] },
    { id: 'van', name: 'delivery van', tier: 2, r: 1.9, h: 2.2, place: 'road', weight: 3, mobile: { speed: 3.4, road: true }, colors: [0xf5f5f5, 0x3c8dde, 0xe8505b, 0x52b06a], parts: [
      { s: 'box', d: [3.6, 1.6, 1.6], p: [0, 1.1, 0], c: '$' }, { s: 'box', d: [0.9, 0.7, 1.62], p: [1.3, 1.5, 0], c: 0xcfe3f0 },
      { s: 'box', d: [2.2, 0.35, 1.62], p: [-0.5, 1.2, 0], c: 0xf2b134 }, w(1.2, 0.75), w(1.2, -0.75), w(-1.2, 0.75), w(-1.2, -0.75)] },
    { id: 'fountain', name: 'fountain', tier: 3, r: 2.1, h: 2.4, place: 'block', weight: 2, parts: [
      { s: 'cyl', d: [2.0, 2.15, 0.6, 18], p: [0, 0.3, 0], c: 0xb9b4a8 }, { s: 'cyl', d: [1.82, 1.82, 0.06, 18], p: [0, 0.58, 0], c: 0x6fb8e0 },
      { s: 'cyl', d: [0.25, 0.32, 1.5, 10], p: [0, 1.0, 0], c: 0xb9b4a8 }, { s: 'cyl', d: [0.85, 0.4, 0.3, 14], p: [0, 1.75, 0], c: 0xb9b4a8 },
      { s: 'cone', d: [0.35, 0.6, 8], p: [0, 2.2, 0], c: 0x9fd4f0 }] },
    { id: 'townhouse', name: 'townhouse', tier: 3, r: 3.6, h: 7, place: 'block', weight: 2, colors: [0xc0705a, 0xd8c3a5, 0x8fa8b8, 0xb89a7a], parts: [
      { s: 'box', d: [4.6, 6.4, 5], p: [0, 3.2, 0], c: '$' }, { s: 'box', d: [4.64, 0.8, 5.04], p: [0, 2.2, 0], c: 0x9cc6e0 },
      { s: 'box', d: [4.64, 0.8, 5.04], p: [0, 4.6, 0], c: 0x9cc6e0 }, { s: 'box', d: [4.9, 0.4, 5.3], p: [0, 6.6, 0], c: 0x555555 },
      { s: 'box', d: [1.0, 1.6, 0.1], p: [0, 0.8, 2.52], c: 0x5a3a22 }, { s: 'box', d: [1.4, 0.15, 0.8], p: [0, 1.7, 2.8], c: 0x555555 }] },
  );
  NATURE.kinds.push(
    { id: 'well', name: 'stone well', tier: 2, r: 1.5, h: 2.6, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [1.1, 1.2, 0.9, 12], p: [0, 0.45, 0], c: 0x9a948a }, { s: 'cyl', d: [0.9, 0.9, 0.05, 12], p: [0, 0.88, 0], c: 0x2a4a6a },
      { s: 'box', d: [0.12, 1.8, 0.12], p: [-1.0, 1.5, 0], c: 0x6e4a2a }, { s: 'box', d: [0.12, 1.8, 0.12], p: [1.0, 1.5, 0], c: 0x6e4a2a },
      { s: 'gable', d: [2.6, 0.7, 1.4], p: [0, 2.3, 0], c: 0x5a4a3e }, { s: 'cyl', d: [0.12, 0.12, 0.25, 6], p: [0, 1.6, 0], c: 0x7a5a3a }] },
    { id: 'youngoak', name: 'young oak', tier: 3, r: 2.0, h: 4.4, place: 'cluster', weight: 3, colors: [0x4f9d43, 0x5fae4f, 0x3f8a3a], parts: [
      { s: 'cyl', d: [0.25, 0.35, 1.9, 7], p: [0, 0.95, 0], c: 0x6e4a2a }, { s: 'ico', d: [1.6], p: [0, 2.9, 0], c: '$' }, { s: 'ico', d: [1.0], p: [0.8, 3.5, 0.3], c: '$' }] },
    { id: 'willow', name: 'willow tree', tier: 3, r: 3.5, h: 7.5, place: 'cluster', weight: 3, parts: [
      { s: 'cyl', d: [0.55, 0.8, 3.6, 8], p: [0, 1.8, 0], c: 0x6e4a2a }, { s: 'ico', d: [3.0], k: [1, 0.7, 1], p: [0, 5.0, 0], c: 0x7aa04a },
      ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return { s: 'cone', d: [0.75, 3.2, 6], p: [Math.cos(a) * 2.4, 3.3, Math.sin(a) * 2.4], r: [Math.PI, 0, 0], c: 0x6a9a42 }; })] },
  );
  GARDEN.kinds.push(
    { id: 'baseball', name: 'baseball', tier: 3, r: 3.2, h: 6.4, place: 'any', weight: 2, parts: [
      { s: 'sph', d: [3.2], p: [0, 3.0, 0], c: 0xf2efe6 }, { s: 'torus', d: [2.95, 0.09], p: [0.9, 3.0, 0], r: [0, Math.PI / 2 - 0.35, 0], c: 0xd0342a },
      { s: 'torus', d: [2.95, 0.09], p: [-0.9, 3.0, 0], r: [0, Math.PI / 2 + 0.35, 0], c: 0xd0342a }] },
  );
  ALIEN.kinds.push(
    { id: 'solar', name: 'solar array', tier: 2, r: 1.6, h: 1.6, place: 'any', weight: 3, parts: [
      { s: 'cyl', d: [0.08, 0.1, 1.0, 6], p: [0, 0.5, 0], c: 0x9aa0b0 }, { s: 'box', d: [3.0, 0.08, 1.6], p: [0, 1.15, 0], r: [0.5, 0, 0], c: 0x2a4ab0, e: 1 },
      { s: 'box', d: [3.06, 0.05, 0.06], p: [0, 1.2, 0.05], r: [0.5, 0, 0], c: 0xc8ccd8 }] },
    { id: 'radar', name: 'radar tower', tier: 3, r: 3.4, h: 7, place: 'any', weight: 2, parts: [
      { s: 'cyl', d: [1.2, 1.6, 3, 8], p: [0, 1.5, 0], c: 0xb0b4c0 }, { s: 'cyl', d: [0.4, 0.5, 2.2, 8], p: [0, 4.1, 0], c: 0x9aa0b0 },
      { s: 'cyl', d: [3.2, 0.6, 0.9, 16], p: [0, 5.6, 0], r: [0.6, 0, 0], c: 0xf0f0f5 }, { s: 'sph', d: [0.3], p: [0, 6.6, 0.6], c: 0xff4040, e: 1 }] },
    { id: 'drone', name: 'probe drone', tier: 1, r: 0.8, h: 1.2, place: 'any', weight: 3, mobile: { speed: 1.8, flee: true }, parts: [
      { s: 'sph', d: [0.38], p: [0, 0.75, 0], c: 0xd0d4e0 }, { s: 'torus', d: [0.62, 0.06], p: [0, 0.75, 0], r: [Math.PI / 2, 0, 0], c: 0x8a8ea0 },
      { s: 'sph', d: [0.12], p: [0.33, 0.8, 0], c: 0xff4040, e: 1 }, { s: 'cyl', d: [0.03, 0.03, 0.5, 4], p: [0, 0.35, 0], c: 0x8a8ea0 }] },
    { id: 'cargostack', name: 'cargo stack', tier: 3, r: 2.3, h: 4, place: 'any', weight: 3, colors: [0xff8c42, 0xe6e6ee, 0x58b0ff], parts: [
      { s: 'box', d: [2.3, 1.4, 2.3], p: [0, 0.7, 0], c: '$' }, { s: 'box', d: [2.0, 1.3, 2.0], p: [0.1, 2.05, 0], r: [0, 0.35, 0], c: 0xe6e6ee },
      { s: 'box', d: [1.7, 1.2, 1.7], p: [-0.1, 3.3, 0.1], r: [0, 0.8, 0], c: '$' }] },
  );
}

// ---- last: district and cage-prize objects, then the long-thing fit ---------
// (must come after every block above: the garden's list is rebuilt from scratch earlier)
CITY.kinds.push(...CITY_DISTRICT_KINDS, ...PRIZE_KINDS.city);
NATURE.kinds.push(...NATURE_DISTRICT_KINDS, ...PRIZE_KINDS.nature);
GARDEN.kinds.push(...GARDEN_DISTRICT_KINDS, ...PRIZE_KINDS.garden);
ALIEN.kinds.push(...ALIEN_DISTRICT_KINDS, ...PRIZE_KINDS.alien);
for (const T of [CITY, NATURE, GARDEN, ALIEN]) fitLongThings(T.kinds);
