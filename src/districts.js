// Districts: the city map is stitched together from areas that each have their
// own floor, objects and layout (corner store aisles, office desk grids, a
// construction yard…). Every block between the roads belongs to one district.
//
// A district definition:
//   id, name           — name is painted on the floor of one of its blocks
//   rank               — 0 = placed near the start (small food) … 3 = far (big food)
//   floor              — how the ground of its blocks is painted (see renderkit groundTexture)
//   build(rng, R, ctx) — returns items { k, x, z, yaw?, s?, home? } inside rect R
//                        R = { x0, z0, x1, z1, w, h, cx, cz }; ctx = { first, far }
//
// New kinds used only by districts carry scatter: false, so the generic
// scatter never sprinkles shelves onto the street.

const PI = Math.PI;
const wheel = (x, z, rr = 0.22, y = rr) => ({ s: 'cyl', d: [rr, rr, 0.14, 10], p: [x, y, z], r: [PI / 2, 0, 0], c: 0x222222 });
const K = (o) => ({ scatter: false, place: 'district', weight: 0, ...o });

export const CITY_DISTRICT_KINDS = [
  // ---- corner store ----
  K({ id: 'can', name: 'soda can', tier: 0, r: 0.09, h: 0.18, colors: [0xe8303b, 0x3c8dde, 0x52b06a, 0xc9ccd2, 0xf2b134], parts: [
    { s: 'cyl', d: [0.07, 0.07, 0.17, 8], p: [0, 0.085, 0], c: '$' }, { s: 'cyl', d: [0.06, 0.07, 0.015, 8], p: [0, 0.175, 0], c: 0xd8dade }] }),
  K({ id: 'chips', name: 'bag of chips', tier: 0, r: 0.14, h: 0.3, colors: [0xf2c12e, 0xff7a1a, 0x8a4fd0, 0x3c8dde], parts: [
    { s: 'box', d: [0.24, 0.3, 0.09], p: [0, 0.15, 0], c: '$' }, { s: 'box', d: [0.24, 0.03, 0.1], p: [0, 0.29, 0], c: 0xffffff }] }),
  K({ id: 'bottle', name: 'bottle', tier: 0, r: 0.08, h: 0.3, colors: [0x6fb8e0, 0x4f9d43, 0x8a5a33], parts: [
    { s: 'cyl', d: [0.06, 0.06, 0.2, 8], p: [0, 0.1, 0], c: '$' }, { s: 'cyl', d: [0.025, 0.05, 0.08, 6], p: [0, 0.24, 0], c: '$' },
    { s: 'cyl', d: [0.027, 0.027, 0.03, 6], p: [0, 0.29, 0], c: 0xe8303b }] }),
  K({ id: 'cereal', name: 'cereal box', tier: 0, r: 0.15, h: 0.34, colors: [0xe8303b, 0xf2c12e, 0x52b06a], parts: [
    { s: 'box', d: [0.24, 0.34, 0.09], p: [0, 0.17, 0], c: '$' }, { s: 'box', d: [0.16, 0.12, 0.092], p: [0, 0.2, 0], c: 0xffffff }] }),
  K({ id: 'basket', name: 'shopping basket', tier: 0, r: 0.24, h: 0.3, parts: [
    { s: 'box', d: [0.46, 0.22, 0.32], p: [0, 0.11, 0], c: 0xd8282f }, { s: 'box', d: [0.04, 0.12, 0.3], p: [0, 0.28, 0], c: 0x333333 }] }),
  K({ id: 'atm', name: 'cash machine', tier: 1, r: 0.35, h: 1.5, parts: [
    { s: 'box', d: [0.6, 1.5, 0.5], p: [0, 0.75, 0], c: 0x8a929e }, { s: 'box', d: [0.4, 0.3, 0.04], p: [0, 1.15, 0.26], c: 0x58c0ff, e: 1 },
    { s: 'box', d: [0.62, 0.12, 0.52], p: [0, 1.5, 0], c: 0x2f5fd0 }] }),
  K({ id: 'fridge', name: 'drinks fridge', tier: 1, r: 0.6, h: 1.9, parts: [
    { s: 'box', d: [1.0, 1.9, 0.7], p: [0, 0.95, 0], c: 0xf0f2f4 }, { s: 'box', d: [0.86, 1.5, 0.04], p: [0, 1.0, 0.36], c: 0x9fe0ff, e: 1 },
    { s: 'box', d: [0.8, 0.08, 0.05], p: [0, 0.6, 0.38], c: 0xe8303b }, { s: 'box', d: [0.8, 0.08, 0.05], p: [0, 1.1, 0.38], c: 0x52b06a },
    { s: 'box', d: [1.02, 0.2, 0.72], p: [0, 1.85, 0], c: 0xe8303b }] }),
  K({ id: 'shelf', name: 'store shelf', tier: 1, r: 0.9, fitR: 0.75, h: 1.4, parts: [
    { s: 'box', d: [2.0, 1.4, 0.5], p: [0, 0.7, 0], c: 0xb8bec8 },
    { s: 'box', d: [1.9, 0.26, 0.54], p: [0, 0.35, 0], c: 0xf2c12e }, { s: 'box', d: [1.9, 0.26, 0.54], p: [0, 0.75, 0], c: 0xe8303b },
    { s: 'box', d: [1.9, 0.26, 0.54], p: [0, 1.15, 0], c: 0x3c8dde }] }),
  K({ id: 'checkout', name: 'checkout counter', tier: 1, r: 0.85, fitR: 0.8, h: 1.2, parts: [
    { s: 'box', d: [1.6, 0.9, 0.6], p: [0, 0.45, 0], c: 0xd9b27c }, { s: 'box', d: [1.0, 0.03, 0.4], p: [-0.25, 0.915, 0], c: 0x222222 },
    { s: 'box', d: [0.35, 0.3, 0.3], p: [0.55, 1.05, 0], c: 0x4a4d55 }, { s: 'box', d: [0.3, 0.12, 0.02], p: [0.55, 1.1, 0.16], c: 0x7dff9a, e: 1 }] }),

  // ---- electronics megastore ----
  K({ id: 'phonebox', name: 'phone box', tier: 0, r: 0.1, h: 0.06, colors: [0xf5f5f5, 0x2b2b2b], parts: [
    { s: 'box', d: [0.14, 0.05, 0.22], p: [0, 0.025, 0], c: '$' }, { s: 'box', d: [0.1, 0.006, 0.16], p: [0, 0.053, 0], c: 0x58c0ff }] }),
  K({ id: 'gadget', name: 'boxed gadget', tier: 0, r: 0.18, h: 0.22, colors: [0x3c8dde, 0xf5f5f5, 0xff8c42, 0x2b2b2b], parts: [
    { s: 'box', d: [0.32, 0.22, 0.26], p: [0, 0.11, 0], c: '$' }, { s: 'box', d: [0.33, 0.05, 0.27], p: [0, 0.14, 0], c: 0x58c0ff }] }),
  K({ id: 'laptop', name: 'laptop', tier: 0, r: 0.24, h: 0.3, parts: [
    { s: 'box', d: [0.42, 0.03, 0.3], p: [0, 0.015, 0], c: 0xc9ccd2 }, { s: 'box', d: [0.42, 0.28, 0.02], p: [0, 0.16, -0.16], r: [-0.25, 0, 0], c: 0xc9ccd2 },
    { s: 'box', d: [0.36, 0.22, 0.005], p: [0, 0.165, -0.145], r: [-0.25, 0, 0], c: 0x58c0ff, e: 1 }] }),
  K({ id: 'speaker', name: 'speaker', tier: 0, r: 0.22, h: 0.55, parts: [
    { s: 'box', d: [0.32, 0.55, 0.3], p: [0, 0.275, 0], c: 0x2b2b2b }, { s: 'cyl', d: [0.1, 0.1, 0.03, 10], p: [0, 0.36, 0.16], r: [PI / 2, 0, 0], c: 0x777777 },
    { s: 'cyl', d: [0.05, 0.05, 0.03, 8], p: [0, 0.15, 0.16], r: [PI / 2, 0, 0], c: 0x777777 }] }),
  K({ id: 'tv', name: 'TV', tier: 1, r: 0.55, fitR: 0.5, h: 1.0, colors: [0x5a7dff, 0x9b6bd6, 0x2ec4b6, 0xff6b8a], parts: [
    { s: 'box', d: [0.12, 0.3, 0.12], p: [0, 0.15, 0], c: 0x2b2b2b }, { s: 'box', d: [0.5, 0.04, 0.3], p: [0, 0.02, 0], c: 0x2b2b2b },
    { s: 'box', d: [1.1, 0.66, 0.06], p: [0, 0.62, 0], c: 0x1a1a1a }, { s: 'box', d: [1.0, 0.56, 0.01], p: [0, 0.62, 0.035], c: '$', e: 1 }] }),
  K({ id: 'dtable', name: 'display table', tier: 1, r: 0.8, fitR: 0.75, h: 0.85, parts: [
    { s: 'box', d: [1.4, 0.8, 0.8], p: [0, 0.4, 0], c: 0xf0f2f4 }, { s: 'box', d: [1.44, 0.05, 0.84], p: [0, 0.82, 0], c: 0x3c8dde },
    { s: 'box', d: [0.36, 0.02, 0.24], p: [-0.35, 0.86, 0], c: 0xc9ccd2 }, { s: 'box', d: [0.14, 0.02, 0.22], p: [0.3, 0.86, 0], c: 0x2b2b2b }] }),
  K({ id: 'bigtv', name: 'giant TV', tier: 2, r: 1.05, fitR: 0.95, h: 1.8, parts: [
    { s: 'box', d: [0.2, 0.5, 0.2], p: [0, 0.25, 0], c: 0x2b2b2b }, { s: 'box', d: [0.9, 0.06, 0.45], p: [0, 0.03, 0], c: 0x2b2b2b },
    { s: 'box', d: [2.1, 1.22, 0.08], p: [0, 1.12, 0], c: 0x1a1a1a }, { s: 'box', d: [1.98, 1.1, 0.01], p: [0, 1.12, 0.045], c: 0x58c0ff, e: 1 },
    { s: 'box', d: [1.0, 0.5, 0.012], p: [-0.3, 1.25, 0.05], c: 0xff6b8a, e: 1 }] }),

  // ---- office ----
  K({ id: 'plant', name: 'office plant', tier: 0, r: 0.24, h: 0.8, parts: [
    { s: 'cyl', d: [0.16, 0.12, 0.3, 8], p: [0, 0.15, 0], c: 0xd8d2c4 }, { s: 'ico', d: [0.26], p: [0, 0.55, 0], c: 0x4f9d43 }] }),
  K({ id: 'monitor', name: 'computer monitor', tier: 0, r: 0.25, h: 0.45, parts: [
    { s: 'box', d: [0.5, 0.32, 0.04], p: [0, 0.3, 0], c: 0x1a1a1a }, { s: 'box', d: [0.44, 0.26, 0.01], p: [0, 0.3, 0.025], c: 0x58c0ff, e: 1 },
    { s: 'box', d: [0.06, 0.14, 0.06], p: [0, 0.07, 0], c: 0x333333 }, { s: 'box', d: [0.22, 0.02, 0.16], p: [0, 0.01, 0], c: 0x333333 }] }),
  K({ id: 'cooler', name: 'water cooler', tier: 0, r: 0.24, h: 1.3, parts: [
    { s: 'box', d: [0.36, 0.9, 0.36], p: [0, 0.45, 0], c: 0xf0f2f4 }, { s: 'cyl', d: [0.15, 0.15, 0.38, 10], p: [0, 1.1, 0], c: 0x8fd4f5 }] }),
  K({ id: 'chair', name: 'office chair', tier: 1, r: 0.32, h: 0.95, colors: [0x2b2b2b, 0x2f5fd0, 0xc0392b], parts: [
    { s: 'cyl', d: [0.26, 0.26, 0.08, 10], p: [0, 0.48, 0], c: '$' }, { s: 'box', d: [0.46, 0.5, 0.08], p: [0, 0.78, -0.22], c: '$' },
    { s: 'cyl', d: [0.03, 0.03, 0.4, 6], p: [0, 0.24, 0], c: 0x555555 }, { s: 'box', d: [0.5, 0.04, 0.08], p: [0, 0.04, 0], c: 0x333333 },
    { s: 'box', d: [0.08, 0.04, 0.5], p: [0, 0.04, 0], c: 0x333333 }] }),
  K({ id: 'cabinet', name: 'filing cabinet', tier: 1, r: 0.35, h: 1.3, parts: [
    { s: 'box', d: [0.5, 1.3, 0.6], p: [0, 0.65, 0], c: 0x8a929e }, { s: 'box', d: [0.16, 0.04, 0.02], p: [0, 1.1, 0.31], c: 0x333333 },
    { s: 'box', d: [0.16, 0.04, 0.02], p: [0, 0.7, 0.31], c: 0x333333 }, { s: 'box', d: [0.16, 0.04, 0.02], p: [0, 0.3, 0.31], c: 0x333333 }] }),
  K({ id: 'copier', name: 'photocopier', tier: 1, r: 0.5, h: 1.1, parts: [
    { s: 'box', d: [0.8, 0.9, 0.6], p: [0, 0.45, 0], c: 0xdcdfe4 }, { s: 'box', d: [0.7, 0.18, 0.55], p: [0, 1.0, 0], c: 0xb8bec8 },
    { s: 'box', d: [0.2, 0.06, 0.04], p: [0.25, 0.95, 0.3], c: 0x7dff9a, e: 1 }] }),
  K({ id: 'desk', name: 'office desk', tier: 1, r: 0.8, fitR: 0.75, h: 1.2, parts: [
    { s: 'box', d: [1.5, 0.06, 0.75], p: [0, 0.74, 0], c: 0xc79a62 }, { s: 'box', d: [0.06, 0.72, 0.7], p: [-0.7, 0.36, 0], c: 0x8a929e },
    { s: 'box', d: [0.06, 0.72, 0.7], p: [0.7, 0.36, 0], c: 0x8a929e },
    { s: 'box', d: [0.5, 0.32, 0.04], p: [0, 1.0, -0.2], c: 0x1a1a1a }, { s: 'box', d: [0.44, 0.26, 0.01], p: [0, 1.0, -0.175], c: 0x58c0ff, e: 1 },
    { s: 'box', d: [0.4, 0.02, 0.14], p: [0, 0.78, 0.1], c: 0x333333 }] }),
  K({ id: 'mtable', name: 'meeting table', tier: 2, r: 1.3, fitR: 1.15, h: 0.8, parts: [
    { s: 'box', d: [2.6, 0.08, 1.2], p: [0, 0.74, 0], c: 0x7a5233 }, { s: 'box', d: [2.0, 0.7, 0.3], p: [0, 0.35, 0], c: 0x5a3a22 }] }),

  // ---- construction site ----
  K({ id: 'bricks', name: 'brick pile', tier: 0, r: 0.3, h: 0.4, parts: [
    { s: 'box', d: [0.5, 0.36, 0.36], p: [0, 0.18, 0], c: 0xb5513a }, { s: 'box', d: [0.52, 0.08, 0.38], p: [0, 0.4, 0], c: 0xc9b98f }] }),
  K({ id: 'barrel', name: 'barrel', tier: 0, r: 0.27, h: 0.8, parts: [
    { s: 'cyl', d: [0.26, 0.26, 0.8, 10], p: [0, 0.4, 0], c: 0xff7a1a }, { s: 'cyl', d: [0.265, 0.265, 0.1, 10], p: [0, 0.3, 0], c: 0xffffff },
    { s: 'cyl', d: [0.265, 0.265, 0.1, 10], p: [0, 0.55, 0], c: 0xffffff }] }),
  K({ id: 'potty', name: 'portable toilet', tier: 1, r: 0.5, h: 2.2, parts: [
    { s: 'box', d: [0.9, 2.0, 0.9], p: [0, 1.0, 0], c: 0x3c8dde }, { s: 'box', d: [1.0, 0.15, 1.0], p: [0, 2.07, 0], c: 0xf0f2f4 },
    { s: 'box', d: [0.5, 1.6, 0.02], p: [0, 0.9, 0.46], c: 0x2f6fbe }] }),
  K({ id: 'sand', name: 'sand pile', tier: 1, r: 0.9, h: 0.8, parts: [
    { s: 'cone', d: [0.9, 0.8, 10], p: [0, 0.4, 0], c: 0xd9b26f }] }),
  K({ id: 'pipes', name: 'pipe stack', tier: 2, r: 1.0, fitR: 0.9, h: 0.9, parts: [
    { s: 'cyl', d: [0.25, 0.25, 2.0, 10], p: [0, 0.25, -0.26], r: [0, 0, PI / 2], c: 0x8a929e }, { s: 'cyl', d: [0.25, 0.25, 2.0, 10], p: [0, 0.25, 0.26], r: [0, 0, PI / 2], c: 0x8a929e },
    { s: 'cyl', d: [0.25, 0.25, 2.0, 10], p: [0, 0.68, 0], r: [0, 0, PI / 2], c: 0x8a929e }, { s: 'box', d: [0.1, 0.1, 1.0], p: [0.7, 0.05, 0], c: 0x7a5233 },
    { s: 'box', d: [0.1, 0.1, 1.0], p: [-0.7, 0.05, 0], c: 0x7a5233 }] }),
  K({ id: 'beams', name: 'steel beams', tier: 2, r: 1.25, fitR: 1.05, h: 0.6, parts: [
    { s: 'box', d: [2.5, 0.2, 0.3], p: [0, 0.1, -0.35], c: 0xc0392b }, { s: 'box', d: [2.5, 0.2, 0.3], p: [0, 0.1, 0.35], c: 0xc0392b },
    { s: 'box', d: [2.5, 0.2, 0.3], p: [0, 0.32, 0], c: 0xc0392b }, { s: 'box', d: [2.5, 0.06, 0.1], p: [0, 0.45, 0], c: 0x8a2a1f }] }),
  K({ id: 'mixer', name: 'cement mixer', tier: 2, r: 1.0, fitR: 0.95, h: 1.6, parts: [
    { s: 'box', d: [1.4, 0.3, 0.8], p: [0, 0.35, 0], c: 0x4a4d55 }, wheel(0.45, 0.42, 0.2), wheel(-0.45, 0.42, 0.2), wheel(0.45, -0.42, 0.2), wheel(-0.45, -0.42, 0.2),
    { s: 'cyl', d: [0.35, 0.5, 1.0, 10], p: [0, 1.05, 0], r: [0, 0, 1.0], c: 0xf2b134 }, { s: 'cyl', d: [0.5, 0.5, 0.06, 10], p: [-0.18, 0.98, 0], r: [0, 0, 1.0], c: 0xd08a1a }] }),
  K({ id: 'digger', name: 'excavator', tier: 2, r: 1.8, fitR: 1.6, h: 2.6, parts: [
    { s: 'box', d: [2.4, 0.5, 0.45], p: [0, 0.25, -0.55], c: 0x2b2b2b }, { s: 'box', d: [2.4, 0.5, 0.45], p: [0, 0.25, 0.55], c: 0x2b2b2b },
    { s: 'box', d: [1.9, 0.7, 1.5], p: [-0.1, 0.85, 0], c: 0xf2b134 }, { s: 'box', d: [0.8, 0.9, 0.9], p: [0.3, 1.65, -0.3], c: 0xf2b134 },
    { s: 'box', d: [0.7, 0.7, 0.02], p: [0.3, 1.7, 0.16], c: 0x9cc6e0 },
    { s: 'box', d: [1.6, 0.25, 0.25], p: [1.4, 1.6, 0.35], r: [0, 0, 0.5], c: 0xf2b134 }, { s: 'box', d: [0.25, 1.0, 0.25], p: [2.1, 1.2, 0.35], r: [0, 0, -0.2], c: 0xf2b134 },
    { s: 'box', d: [0.5, 0.35, 0.5], p: [2.2, 0.55, 0.35], c: 0x555555 }] }),
  K({ id: 'crane', name: 'tower crane', tier: 3, r: 3.2, fitR: 2.4, h: 14, parts: [
    { s: 'box', d: [1.8, 0.6, 1.8], p: [0, 0.3, 0], c: 0x8a929e }, { s: 'box', d: [0.8, 12, 0.8], p: [0, 6.5, 0], c: 0xf2b134 },
    { s: 'box', d: [0.84, 0.12, 0.84], p: [0, 3, 0], c: 0x2b2b2b }, { s: 'box', d: [0.84, 0.12, 0.84], p: [0, 6, 0], c: 0x2b2b2b },
    { s: 'box', d: [0.84, 0.12, 0.84], p: [0, 9, 0], c: 0x2b2b2b },
    { s: 'box', d: [9, 0.5, 0.6], p: [2.2, 12.8, 0], c: 0xf2b134 }, { s: 'box', d: [1.2, 1.0, 1.2], p: [-1.9, 12.3, 0], c: 0x8a929e },
    { s: 'box', d: [0.9, 0.9, 0.9], p: [0.6, 11.8, 0], c: 0xffffff }, { s: 'box', d: [0.04, 5, 0.04], p: [5.5, 10.3, 0], c: 0x2b2b2b },
    { s: 'box', d: [0.5, 0.3, 0.5], p: [5.5, 7.7, 0], c: 0xc0392b }] }),

  // ---- park ----
  K({ id: 'flowerbed', name: 'flower bed', tier: 1, r: 0.6, h: 0.4, parts: [
    { s: 'cyl', d: [0.6, 0.62, 0.18, 12], p: [0, 0.09, 0], c: 0x8a5a33 }, { s: 'sph', d: [0.12, 6, 4], p: [0.25, 0.25, 0.1], c: 0xff6b8a },
    { s: 'sph', d: [0.12, 6, 4], p: [-0.2, 0.25, 0.2], c: 0xf2d24b }, { s: 'sph', d: [0.12, 6, 4], p: [0, 0.25, -0.25], c: 0xff6b8a },
    { s: 'sph', d: [0.12, 6, 4], p: [-0.25, 0.25, -0.1], c: 0xffffff }, { s: 'ico', d: [0.18], p: [0.05, 0.2, 0.05], c: 0x4f9d43 }] }),
  K({ id: 'picnic', name: 'picnic table', tier: 1, r: 0.8, fitR: 0.75, h: 0.8, parts: [
    { s: 'box', d: [1.5, 0.06, 0.7], p: [0, 0.72, 0], c: 0xb57a45 }, { s: 'box', d: [1.5, 0.05, 0.25], p: [0, 0.42, 0.55], c: 0xb57a45 },
    { s: 'box', d: [1.5, 0.05, 0.25], p: [0, 0.42, -0.55], c: 0xb57a45 }, { s: 'box', d: [0.08, 0.7, 1.3], p: [0.6, 0.35, 0], c: 0x8a5a33 },
    { s: 'box', d: [0.08, 0.7, 1.3], p: [-0.6, 0.35, 0], c: 0x8a5a33 }] }),
  K({ id: 'slide', name: 'slide', tier: 1, r: 0.9, fitR: 0.8, h: 1.7, parts: [
    { s: 'box', d: [0.6, 1.4, 0.6], p: [-0.6, 0.7, 0], c: 0x3c8dde }, { s: 'box', d: [0.7, 0.06, 0.7], p: [-0.6, 1.42, 0], c: 0xf2d24b },
    { s: 'box', d: [1.6, 0.06, 0.5], p: [0.25, 0.75, 0], r: [0, 0, -0.75], c: 0xe8505b }] }),
  K({ id: 'swings', name: 'swing set', tier: 2, r: 1.1, fitR: 1.0, h: 2.0, parts: [
    { s: 'box', d: [2.2, 0.1, 0.1], p: [0, 1.95, 0], c: 0xe8505b }, { s: 'box', d: [0.1, 2.0, 0.1], p: [1.05, 1.0, 0.45], r: [0.22, 0, 0], c: 0xe8505b },
    { s: 'box', d: [0.1, 2.0, 0.1], p: [1.05, 1.0, -0.45], r: [-0.22, 0, 0], c: 0xe8505b }, { s: 'box', d: [0.1, 2.0, 0.1], p: [-1.05, 1.0, 0.45], r: [0.22, 0, 0], c: 0xe8505b },
    { s: 'box', d: [0.1, 2.0, 0.1], p: [-1.05, 1.0, -0.45], r: [-0.22, 0, 0], c: 0xe8505b },
    { s: 'box', d: [0.4, 0.05, 0.2], p: [0.45, 0.5, 0], c: 0xf2d24b }, { s: 'box', d: [0.4, 0.05, 0.2], p: [-0.45, 0.5, 0], c: 0xf2d24b },
    { s: 'box', d: [0.02, 1.4, 0.02], p: [0.45, 1.22, 0], c: 0x555555 }, { s: 'box', d: [0.02, 1.4, 0.02], p: [-0.45, 1.22, 0], c: 0x555555 }] }),

  // ---- parking lot / gas station ----
  K({ id: 'cart', name: 'shopping cart', tier: 0, r: 0.32, h: 0.95, parts: [
    { s: 'box', d: [0.6, 0.4, 0.42], p: [0, 0.6, 0], c: 0xc9ccd2 }, { s: 'box', d: [0.04, 0.3, 0.42], p: [-0.32, 0.85, 0], c: 0xe8303b },
    { s: 'box', d: [0.55, 0.04, 0.38], p: [0, 0.18, 0], c: 0x8a929e }, { s: 'cyl', d: [0.05, 0.05, 0.04, 6], p: [0.22, 0.05, 0.16], r: [PI / 2, 0, 0], c: 0x222222 },
    { s: 'cyl', d: [0.05, 0.05, 0.04, 6], p: [-0.22, 0.05, 0.16], r: [PI / 2, 0, 0], c: 0x222222 }] }),
  K({ id: 'pump', name: 'gas pump', tier: 1, r: 0.4, h: 1.6, colors: [0xe8303b, 0x2f9e5a], parts: [
    { s: 'box', d: [0.6, 1.5, 0.45], p: [0, 0.75, 0], c: '$' }, { s: 'box', d: [0.62, 0.4, 0.47], p: [0, 1.3, 0], c: 0xf5f5f5 },
    { s: 'box', d: [0.3, 0.16, 0.02], p: [0, 1.32, 0.24], c: 0x7dff9a, e: 1 }, { s: 'box', d: [0.8, 0.15, 0.7], p: [0, 0.07, 0], c: 0xb8bec8 }] }),
  K({ id: 'icebox', name: 'ice chest', tier: 1, r: 0.45, h: 1.2, parts: [
    { s: 'box', d: [0.9, 1.2, 0.6], p: [0, 0.6, 0], c: 0xf5f5f5 }, { s: 'box', d: [0.92, 0.3, 0.62], p: [0, 0.8, 0], c: 0x3c8dde }] }),
  K({ id: 'pcar', name: 'parked car', tier: 2, r: 1.1, fitR: 1.05, h: 1.3, colors: [0xe8505b, 0x3c8dde, 0xf2d24b, 0xf5f5f5, 0x2b2b2b, 0x52b06a, 0xff8c42, 0x8a929e], parts: [
    { s: 'box', d: [2.2, 0.6, 1.0], p: [0, 0.48, 0], c: '$' }, { s: 'box', d: [1.2, 0.45, 0.92], p: [-0.1, 0.98, 0], c: 0xcfe3f0 },
    wheel(0.7, 0.48), wheel(0.7, -0.48), wheel(-0.7, 0.48), wheel(-0.7, -0.48)] }),

  // ---- residential ----
  K({ id: 'gnome', name: 'garden gnome', tier: 0, r: 0.12, h: 0.4, parts: [
    { s: 'cyl', d: [0.08, 0.11, 0.2, 8], p: [0, 0.1, 0], c: 0x3c8dde }, { s: 'sph', d: [0.07], p: [0, 0.25, 0], c: 0xf1c7a0 },
    { s: 'cone', d: [0.08, 0.18, 8], p: [0, 0.37, 0], c: 0xe8303b }] }),
  K({ id: 'trampoline', name: 'trampoline', tier: 2, r: 1.0, fitR: 0.95, h: 0.7, parts: [
    { s: 'cyl', d: [1.0, 1.0, 0.06, 16], p: [0, 0.62, 0], c: 0x3c8dde }, { s: 'cyl', d: [0.85, 0.85, 0.02, 16], p: [0, 0.655, 0], c: 0x1a1a1a },
    { s: 'cyl', d: [0.04, 0.04, 0.6, 6], p: [0.8, 0.3, 0], c: 0x8a929e }, { s: 'cyl', d: [0.04, 0.04, 0.6, 6], p: [-0.8, 0.3, 0], c: 0x8a929e },
    { s: 'cyl', d: [0.04, 0.04, 0.6, 6], p: [0, 0.3, 0.8], c: 0x8a929e }, { s: 'cyl', d: [0.04, 0.04, 0.6, 6], p: [0, 0.3, -0.8], c: 0x8a929e }] }),
];

// ---------------------------------------------------------------- builders --
const pick = (rng, a) => a[Math.floor(rng.next() * a.length)];
const jitter = (rng, a) => (rng.next() - 0.5) * 2 * a;

function cornerStore(rng, R) {
  const out = [];
  // drinks fridges along the back wall
  for (let x = R.x0 + 0.7; x <= R.x1 - 0.7; x += 1.1) out.push({ k: 'fridge', x, z: R.z1 - 0.45, yaw: PI });
  // checkout by the front, baskets beside it, a cash machine on the far side
  out.push({ k: 'checkout', x: R.x0 + 1.2, z: R.z0 + 0.7, yaw: 0 });
  for (let i = 0; i < 3; i++) out.push({ k: 'basket', x: R.x0 + 2.4 + i * 0.12, z: R.z0 + 0.5 + i * 0.05, yaw: 0.1 * i });
  out.push({ k: 'atm', x: R.x1 - 0.5, z: R.z0 + 0.5, yaw: 0 });
  // shelf rows with aisles, snacks spilling into the aisles
  const snacks = ['can', 'chips', 'bottle', 'cereal'];
  for (let z = R.z0 + 2.3; z <= R.z1 - 2.0; z += 2.3) {
    for (let x = R.x0 + 1.3; x <= R.x1 - 1.3; x += 2.2) out.push({ k: 'shelf', x, z, yaw: 0 });
    for (let i = 0; i < Math.round(R.w * 0.9); i++) out.push({ k: pick(rng, snacks), x: R.x0 + 0.4 + rng.next() * (R.w - 0.8), z: z + 1.15 + jitter(rng, 0.45) });
  }
  for (let i = 0; i < Math.round(R.w * 0.6); i++) out.push({ k: pick(rng, snacks), x: R.x0 + 0.4 + rng.next() * (R.w - 0.8), z: R.z0 + 1.3 + jitter(rng, 0.3) });
  return out;
}

function megastore(rng, R) {
  const out = [];
  // giant TV wall at the back, rows of TVs and display tables, boxed stock on the floor
  for (let x = R.x0 + 1.2; x <= R.x1 - 1.2; x += 2.3) out.push({ k: 'bigtv', x, z: R.z1 - 0.5, yaw: PI });
  let row = 0;
  for (let z = R.z0 + 1.2; z <= R.z1 - 2.4; z += 2.2, row++) {
    if (row % 2 === 0) for (let x = R.x0 + 0.8; x <= R.x1 - 0.8; x += 1.3) out.push({ k: 'tv', x, z, yaw: PI }); // screens toward the camera
    else for (let x = R.x0 + 1.2; x <= R.x1 - 1.2; x += 2.4) {
      out.push({ k: 'dtable', x, z, yaw: 0 });
      out.push({ k: pick(rng, ['laptop', 'phonebox', 'gadget']), x: x + jitter(rng, 0.5), z: z + 0.75 });
    }
    for (let i = 0; i < Math.round(R.w * 0.5); i++) out.push({ k: pick(rng, ['gadget', 'phonebox', 'gadget', 'speaker']), x: R.x0 + 0.4 + rng.next() * (R.w - 0.8), z: z + 1.1 + jitter(rng, 0.25) });
  }
  out.push({ k: 'speaker', x: R.x0 + 0.3, z: R.z1 - 1.5 }, { k: 'speaker', x: R.x1 - 0.3, z: R.z1 - 1.5 });
  return out;
}

function office(rng, R, ctx) {
  // a far, full-size block may be a whole office tower instead of an open-plan floor
  if (ctx.far && R.w >= 9 && R.h >= 9 && rng.next() < 0.45) return [{ k: 'tower', x: R.cx, z: R.cz, yaw: 0 }];
  const out = [];
  for (let z = R.z0 + 1.9; z <= R.z1 - 1.1; z += 2.5) {
    for (let x = R.x0 + 1.3; x <= R.x1 - 1.3; x += 2.0) {
      out.push({ k: 'desk', x, z, yaw: PI }); // monitors face the camera; chairs sit on the camera side
      out.push({ k: 'chair', x: x + jitter(rng, 0.15), z: z - 0.75, yaw: jitter(rng, 0.4) });
    }
  }
  if (R.w >= 7 && R.h >= 7 && rng.next() < 0.6) out.push({ k: 'mtable', x: R.cx, z: R.z1 - 1.0, yaw: 0 });
  const edge = [['plant', R.x0 + 0.3, R.z0 + 0.3], ['plant', R.x1 - 0.3, R.z0 + 0.3], ['plant', R.x0 + 0.3, R.z1 - 0.3], ['plant', R.x1 - 0.3, R.z1 - 0.3],
    ['cooler', R.x1 - 0.3, R.cz], ['copier', R.x0 + 0.5, R.cz], ['cabinet', R.x0 + 0.35, R.cz + 1.1], ['cabinet', R.x0 + 0.35, R.cz - 1.1]];
  for (const [k, x, z] of edge) out.push({ k, x, z, yaw: 0 });
  for (let i = 0; i < Math.round(R.w * 0.4); i++) out.push({ k: pick(rng, ['monitor', 'plant']), x: R.x0 + 0.5 + rng.next() * (R.w - 1), z: R.z0 + 0.5 + rng.next() * (R.h - 1) });
  return out;
}

function construction(rng, R, ctx) {
  const out = [];
  if (ctx.first && R.w >= 8 && R.h >= 8) out.push({ k: 'crane', x: R.x0 + 1.5, z: R.z0 + 1.5, yaw: rng.next() * PI * 2 });
  const big = ['pipes', 'beams', 'mixer', 'digger', 'sand', 'potty'];
  const n = Math.max(2, Math.round(R.w * R.h / 22));
  for (let i = 0; i < n; i++) out.push({ k: pick(rng, big), x: R.x0 + 1.5 + rng.next() * (R.w - 3), z: R.z0 + 1.5 + rng.next() * (R.h - 3), yaw: Math.round(rng.next() * 4) * PI / 2 + jitter(rng, 0.2) });
  for (let i = 0; i < Math.round(R.w * R.h / 5); i++) out.push({ k: pick(rng, ['bricks', 'barrel', 'cone', 'cone', 'bricks']), x: R.x0 + 0.4 + rng.next() * (R.w - 0.8), z: R.z0 + 0.4 + rng.next() * (R.h - 0.8) });
  // cones mark the site edge
  for (let x = R.x0 + 0.3; x <= R.x1 - 0.3; x += 1.4) out.push({ k: 'cone', x, z: R.z0 + 0.2 }, { k: 'cone', x, z: R.z1 - 0.2 });
  return out;
}

function park(rng, R) {
  const out = [];
  // trees around the edge, leaving gaps for paths
  const ring = [];
  for (let x = R.x0 + 0.7; x <= R.x1 - 0.7; x += 2.2) ring.push([x, R.z0 + 0.7], [x, R.z1 - 0.7]);
  for (let z = R.z0 + 2.9; z <= R.z1 - 2.9; z += 2.2) ring.push([R.x0 + 0.7, z], [R.x1 - 0.7, z]);
  for (const [x, z] of ring) if (Math.abs(x - R.cx) > 1.2 && Math.abs(z - R.cz) > 1.2) out.push({ k: 'ctree', x, z });
  if (R.w >= 9 && R.h >= 9 && rng.next() < 0.5) out.push({ k: 'fountain', x: R.cx, z: R.cz });
  else {
    out.push({ k: 'swings', x: R.cx - 1.4, z: R.cz - 0.6, yaw: 0 }, { k: 'slide', x: R.cx + 1.6, z: R.cz + 0.8, yaw: PI / 2 });
  }
  out.push({ k: 'picnic', x: R.x0 + 2.2, z: R.z1 - 2.2, yaw: 0.3 }, { k: 'flowerbed', x: R.x1 - 2.1, z: R.z0 + 2.1 }, { k: 'flowerbed', x: R.x0 + 2.1, z: R.z0 + 2.1 });
  out.push({ k: 'bench', x: R.cx, z: R.z0 + 1.7, yaw: 0 }, { k: 'bench', x: R.x1 - 2.2, z: R.z1 - 1.7, yaw: PI });
  for (let i = 0; i < 2; i++) out.push({ k: 'person', x: R.cx + jitter(rng, 2), z: R.cz + jitter(rng, 2), home: 4 });
  if (rng.next() < 0.7) out.push({ k: 'dog', x: R.cx + jitter(rng, 2), z: R.cz + jitter(rng, 2), home: 4 });
  return out;
}

function parking(rng, R, ctx) {
  const out = [];
  if (ctx.first) { // the district's first block is a gas station
    for (let x = R.cx - 2.2; x <= R.cx + 2.2; x += 2.2) out.push({ k: 'pump', x, z: R.cz - 0.6, yaw: 0 }, { k: 'pump', x, z: R.cz + 0.6, yaw: PI });
    out.push({ k: 'icebox', x: R.x0 + 0.6, z: R.z1 - 0.5, yaw: PI }, { k: 'kiosk', x: R.x1 - 1.0, z: R.z1 - 1.0 });
    for (let i = 0; i < 4; i++) out.push({ k: pick(rng, ['barrel', 'trash', 'cone']), x: R.x0 + 0.4 + rng.next() * (R.w - 0.8), z: R.z0 + 0.4 + rng.next() * 1.2 });
    out.push({ k: 'pcar', x: R.cx - 1.1, z: R.cz + 2.6, yaw: 0 });
    return out;
  }
  // two facing rows of stalls with a driving aisle between
  for (const [z, yaw] of [[R.z0 + 1.3, PI / 2], [R.z1 - 1.3, -PI / 2]]) {
    for (let x = R.x0 + 0.9; x <= R.x1 - 0.9; x += 1.6) if (rng.next() < 0.75) out.push({ k: 'pcar', x, z, yaw: yaw + jitter(rng, 0.05) });
  }
  for (let i = 0; i < Math.round(R.w * 0.5); i++) out.push({ k: 'cart', x: R.x0 + 0.5 + rng.next() * (R.w - 1), z: R.cz + jitter(rng, 1.4), yaw: rng.next() * PI * 2 });
  return out;
}

function residential(rng, R, ctx) {
  const out = [];
  if (ctx.far && R.w >= 9 && R.h >= 9 && rng.next() < 0.35) return [{ k: 'apts', x: R.cx, z: R.cz, yaw: 0 }];
  const big = R.w >= 8 && R.h >= 8;
  const home = big && (!ctx.shared.town || rng.next() < 0.55) ? 'townhouse' : 'house'; if (home === 'townhouse') ctx.shared.town = true; // the first full-size block always gets one // a townhouse bridges houses (2.8 m) and towers (5 m)
  out.push({ k: home, x: R.cx - (big ? 1.4 : 0), z: R.cz - (big ? 1.2 : 0), yaw: PI });
  if (big) {
    out.push({ k: rng.next() < 0.5 ? 'trampoline' : 'shed', x: R.x1 - 1.4, z: R.z1 - 1.4, yaw: 0 });
    out.push({ k: 'mailbox', x: R.x0 + 0.4, z: R.z1 - 0.4 }, { k: 'bike', x: R.x1 - 1.0, z: R.z0 + 0.8, yaw: rng.next() * PI });
    for (let i = 0; i < 3; i++) out.push({ k: 'gnome', x: R.x0 + 0.6 + rng.next() * (R.w - 1.2), z: R.z1 - 0.5 - rng.next() * 2 });
    out.push({ k: 'ctree', x: R.x0 + 0.7, z: R.z0 + 0.7 });
  }
  return out;
}

// floor: base colour plus a pattern the ground painter knows
export const DISTRICTS = {
  city: [
    { id: 'store', name: 'CORNER STORE', rank: 0, floor: { base: '#ece6d6', pattern: 'tiles', line: '#d6cdb8', edge: '#b9ad92' }, build: cornerStore },
    { id: 'park', name: 'PARK', rank: 0, floor: { base: '#8cc265', pattern: 'park', line: '#e2d3a8', edge: '#6c9e4b' }, build: park },
    { id: 'lot', name: 'PARKING', rank: 1, floor: { base: '#5f636c', pattern: 'stalls', line: '#f1f1f1', edge: '#43464d' }, build: parking },
    { id: 'mega', name: 'MEGASTORE', rank: 1, floor: { base: '#e6edf4', pattern: 'shiny', line: '#c9d6e4', edge: '#3c8dde' }, build: megastore },
    { id: 'build', name: 'CONSTRUCTION', rank: 2, floor: { base: '#c7a878', pattern: 'dirt', line: '#a98a5c', edge: '#f2b134' }, build: construction },
    { id: 'office', name: 'OFFICES', rank: 2, floor: { base: '#8e99aa', pattern: 'carpet', line: '#7d889a', edge: '#5d6878' }, build: office },
    { id: 'homes', name: 'HOMES', rank: 3, always: true, floor: { base: '#86b85e', pattern: 'lawn', line: '#93c46a', edge: '#c9c1ac' }, build: residential },
  ],
};

// ============================================================================
// REGION DISTRICTS (themes without a road grid: Nature, Ant's Garden, Alien)
// The map is split into 3–5 compact regions. Each region's district has:
//   palette   — { kindId: weight } the generic scatter draws from inside it
//   vignettes — which small scenes may appear in it
//   floor     — how its ground is painted (pattern names in renderkit paintRegion)
//   build(rng, ctx) — a signature layout; ctx gives region helpers:
//       ctx.center {x,z}, ctx.inner (how far the centre is from the edge),
//       ctx.point(margin) → a random spot at least `margin` inside the region, or null
//       ctx.pond(x, z, r) → turns a circle into water (Lakeshore only)
// ============================================================================

export const NATURE_DISTRICT_KINDS = [
  K({ id: 'reeds', name: 'reeds', tier: 0, r: 0.2, h: 0.9, parts: [
    { s: 'cyl', d: [0.02, 0.03, 0.9, 4], p: [0, 0.45, 0], c: 0x6f8f3a }, { s: 'cyl', d: [0.02, 0.03, 0.75, 4], p: [0.08, 0.37, 0.05], r: [0.15, 0, 0.1], c: 0x6f8f3a },
    { s: 'cyl', d: [0.04, 0.04, 0.18, 6], p: [0, 0.85, 0], c: 0x6b4a2a }, { s: 'cyl', d: [0.02, 0.03, 0.7, 4], p: [-0.07, 0.35, -0.04], r: [-0.15, 0, -0.1], c: 0x7f9f4a }] }),
  K({ id: 'duck', name: 'duck', tier: 0, r: 0.2, h: 0.3, mobile: { speed: 0.9, flee: true }, parts: [
    { s: 'sph', d: [0.16], k: [1.3, 0.8, 1], p: [0, 0.14, 0], c: 0xf5f5f5 }, { s: 'sph', d: [0.09], p: [0.15, 0.27, 0], c: 0x2e7d4f },
    { s: 'box', d: [0.08, 0.03, 0.05], p: [0.25, 0.26, 0], c: 0xf2a31b }] }),
  K({ id: 'lily', name: 'lily pad', tier: 0, r: 0.25, h: 0.05, parts: [
    { s: 'cyl', d: [0.25, 0.25, 0.03, 8], p: [0, 0.03, 0], c: 0x4f9d43 }, { s: 'sph', d: [0.06], p: [0.05, 0.08, 0.03], c: 0xff9fc8 }] }),
  K({ id: 'dock', name: 'wooden dock', tier: 3, r: 2.6, fitR: 2.2, h: 0.8, parts: [
    { s: 'box', d: [5, 0.15, 1.6], p: [0, 0.5, 0], c: 0xb5834d }, { s: 'box', d: [5, 0.04, 0.06], p: [0, 0.58, -0.5], c: 0x8a5a33 },
    { s: 'box', d: [5, 0.04, 0.06], p: [0, 0.58, 0.5], c: 0x8a5a33 },
    { s: 'cyl', d: [0.1, 0.1, 0.9, 6], p: [2.3, 0.45, 0.7], c: 0x6b4a2a }, { s: 'cyl', d: [0.1, 0.1, 0.9, 6], p: [2.3, 0.45, -0.7], c: 0x6b4a2a },
    { s: 'cyl', d: [0.1, 0.1, 0.9, 6], p: [0, 0.45, 0.7], c: 0x6b4a2a }, { s: 'cyl', d: [0.1, 0.1, 0.9, 6], p: [0, 0.45, -0.7], c: 0x6b4a2a }] }),
  K({ id: 'corn', name: 'corn stalk', tier: 1, r: 0.35, h: 1.9, parts: [
    { s: 'cyl', d: [0.04, 0.06, 1.8, 5], p: [0, 0.9, 0], c: 0x7aa83a }, { s: 'box', d: [0.6, 0.03, 0.12], p: [0.2, 1.0, 0], r: [0, 0, -0.5], c: 0x8cbf45 },
    { s: 'box', d: [0.6, 0.03, 0.12], p: [-0.2, 1.3, 0], r: [0, 0, 0.5], c: 0x8cbf45 }, { s: 'cyl', d: [0.07, 0.07, 0.3, 6], p: [0.08, 1.45, 0], c: 0xf2c21b }] }),
  K({ id: 'tractor', name: 'tractor', tier: 3, r: 1.8, fitR: 1.5, h: 2.2, parts: [
    { s: 'box', d: [2.0, 0.8, 1.0], p: [0.2, 0.9, 0], c: 0xd8282f }, { s: 'box', d: [0.9, 1.0, 0.95], p: [-0.6, 1.7, 0], c: 0xd8282f },
    { s: 'box', d: [0.8, 0.6, 0.97], p: [-0.6, 1.8, 0], c: 0x9cc6e0 },
    { s: 'cyl', d: [0.65, 0.65, 0.35, 12], p: [-0.7, 0.65, 0.65], r: [PI / 2, 0, 0], c: 0x222222 }, { s: 'cyl', d: [0.65, 0.65, 0.35, 12], p: [-0.7, 0.65, -0.65], r: [PI / 2, 0, 0], c: 0x222222 },
    { s: 'cyl', d: [0.38, 0.38, 0.25, 10], p: [0.95, 0.38, 0.55], r: [PI / 2, 0, 0], c: 0x222222 }, { s: 'cyl', d: [0.38, 0.38, 0.25, 10], p: [0.95, 0.38, -0.55], r: [PI / 2, 0, 0], c: 0x222222 },
    { s: 'cyl', d: [0.07, 0.07, 0.8, 6], p: [0.8, 1.6, 0], c: 0x333333 }] }),
  K({ id: 'barn', name: 'red barn', tier: 4, r: 4.6, fitR: 4.2, h: 7, parts: [
    { s: 'box', d: [7, 4.2, 6], p: [0, 2.1, 0], c: 0xb8322a }, { s: 'gable', d: [7.4, 2.6, 6.4], p: [0, 4.2, 0], c: 0x5a4a44 },
    { s: 'box', d: [2.4, 3.0, 0.1], p: [0, 1.5, 3.01], c: 0xf0e6d6 }, { s: 'box', d: [2.0, 2.6, 0.12], p: [0, 1.4, 3.02], c: 0x8a2a22 },
    { s: 'box', d: [0.9, 0.9, 0.1], p: [0, 4.6, 3.01], c: 0xf0e6d6 }] }),
];

export const GARDEN_DISTRICT_KINDS = [
  K({ id: 'carrot', name: 'carrot top', tier: 1, r: 0.42, h: 0.9, parts: [
    { s: 'cone', d: [0.16, 0.3, 6], p: [0, 0.1, 0], r: [PI, 0, 0], c: 0xff8c1a }, { s: 'cyl', d: [0.02, 0.03, 0.7, 4], p: [0, 0.55, 0], r: [0.2, 0, 0.1], c: 0x4f9d43 },
    { s: 'cyl', d: [0.02, 0.03, 0.75, 4], p: [0, 0.55, 0], r: [-0.2, 0, -0.15], c: 0x5fb24f }, { s: 'ico', d: [0.22], p: [0, 0.85, 0], c: 0x5fb24f }] }),
  K({ id: 'lettuce', name: 'lettuce', tier: 2, r: 1.0, fitR: 0.9, h: 0.9, colors: [0x8ccf55, 0x6fbf45], parts: [
    { s: 'dome', d: [0.95], k: [1, 0.8, 1], p: [0, 0, 0], c: '$' }, { s: 'ico', d: [0.55], p: [0, 0.6, 0], c: 0xb6e37a }] }),
  K({ id: 'tomato', name: 'tomato plant', tier: 3, r: 1.6, fitR: 1.4, h: 3.4, parts: [
    { s: 'cyl', d: [0.05, 0.06, 3.4, 5], p: [0, 1.7, 0], c: 0xc79a62 }, { s: 'ico', d: [0.9], p: [0, 1.8, 0], c: 0x3f8a3a },
    { s: 'ico', d: [0.7], p: [0.5, 1.1, 0.3], c: 0x3f8a3a }, { s: 'sph', d: [0.25, 8, 5], p: [0.6, 1.5, 0.6], c: 0xe8303b },
    { s: 'sph', d: [0.22, 8, 5], p: [-0.5, 1.2, 0.5], c: 0xe8303b }, { s: 'sph', d: [0.24, 8, 5], p: [0.1, 2.3, -0.7], c: 0xff6b3a }] }),
  K({ id: 'pumpkin', name: 'pumpkin', tier: 4, r: 4.2, fitR: 4.0, h: 4.5, parts: [
    { s: 'sph', d: [3.6, 14, 8], k: [1, 0.72, 1], p: [0, 2.4, 0], c: 0xf28c1a }, { s: 'cyl', d: [0.3, 0.4, 1.0, 6], p: [0, 5.0, 0], c: 0x6b8a3a },
    { s: 'box', d: [7.3, 4.6, 0.25], p: [0, 2.4, 0], c: 0xd8761a }] }),
  K({ id: 'bark', name: 'bark chip', tier: 0, r: 0.16, h: 0.06, colors: [0x7a5233, 0x8a5a33, 0x5a3a22], parts: [
    { s: 'box', d: [0.3, 0.05, 0.16], p: [0, 0.025, 0], c: '$' }] }),
  K({ id: 'twig', name: 'twig', tier: 1, r: 0.6, fitR: 0.5, h: 0.12, parts: [
    { s: 'cyl', d: [0.04, 0.05, 1.2, 5], p: [0, 0.06, 0], r: [0, 0, PI / 2], c: 0x7a5233 }, { s: 'cyl', d: [0.025, 0.03, 0.4, 4], p: [0.2, 0.06, 0.14], r: [0, -0.8, PI / 2], c: 0x7a5233 }] }),
  K({ id: 'glog', name: 'fallen log', tier: 4, r: 4.4, fitR: 3.8, h: 2.4, parts: [
    { s: 'cyl', d: [1.15, 1.2, 8.8, 12], p: [0, 1.15, 0], r: [0, 0, PI / 2], c: 0x7a5233 }, { s: 'cyl', d: [0.95, 0.95, 0.05, 12], p: [4.42, 1.15, 0], r: [0, 0, PI / 2], c: 0xd9b27c },
    { s: 'cyl', d: [0.95, 0.95, 0.05, 12], p: [-4.42, 1.15, 0], r: [0, 0, PI / 2], c: 0xd9b27c }, { s: 'ico', d: [0.5], p: [1.5, 2.2, 0.3], c: 0x5f9c43 }] }),
];

export const ALIEN_DISTRICT_KINDS = [
  K({ id: 'padlight', name: 'pad beacon', tier: 0, r: 0.15, h: 0.25, parts: [
    { s: 'cyl', d: [0.12, 0.15, 0.12, 8], p: [0, 0.06, 0], c: 0x4a4d55 }, { s: 'sph', d: [0.08], p: [0, 0.17, 0], c: 0xffd23f, e: 1 }] }),
  K({ id: 'megacrystal', name: 'giant crystal', tier: 4, r: 4.0, fitR: 3.6, h: 9, parts: [
    { s: 'cone', d: [1.6, 9, 6], p: [0, 4.5, 0], c: 0x7ff3e0, e: 1 }, { s: 'cone', d: [1.0, 5.5, 6], p: [1.8, 2.5, 0.6], r: [0, 0, -0.45], c: 0xff5ff0, e: 1 },
    { s: 'cone', d: [1.1, 6, 6], p: [-1.7, 2.7, -0.5], r: [0.2, 0, 0.45], c: 0x9f7fff, e: 1 }, { s: 'cone', d: [0.8, 4, 6], p: [0.3, 1.8, 1.8], r: [0.5, 0, 0], c: 0x7ff3e0, e: 1 },
    { s: 'dome', d: [2.6], k: [1, 0.35, 1], p: [0, 0, 0], c: 0x3f2a63 }] }),
];

const pickW = (rng, pal) => { let t = 0; for (const k in pal) t += pal[k]; let r = rng.next() * t; for (const k in pal) { r -= pal[k]; if (r <= 0) return k; } return Object.keys(pal)[0]; };

export const REGION_DISTRICTS = {
  nature: [
    { id: 'meadow', name: 'MEADOW', rank: 0, start: true, vignettes: ['picnic'],
      floor: { tint: '#9ccc62', alpha: 0.55, pattern: 'flowers', dot: '#fff4a8', edge: '#b99a6a' },
      palette: { flower: 6, rabbit: 3, sbush: 3, pebble: 2, mush: 1, bush: 3, stump: 1, logbench: 1, fox: 1, deer: 1, youngoak: 1, boulder: 1 },
      build(rng, ctx) { const out = []; for (let i = 0; i < 6; i++) { const p = ctx.point(2); if (!p) break; for (let j = 0; j < 8; j++) out.push({ k: 'flower', x: p.x + jitter(rng, 1.4), z: p.z + jitter(rng, 1.4) }); } return out; } },
    { id: 'farm', name: 'FARMSTEAD', rank: 1, vignettes: ['pen', 'homestead', 'orchard'],
      floor: { tint: '#c8c46a', alpha: 0.5, pattern: 'rows', dot: '#a99a4a', edge: '#8a6a3a' },
      palette: { chicken: 4, hay: 3, sheep: 2, goat: 2, cow: 2, fruittree: 2, corn: 3, well: 1, post: 2, rail: 1, sbush: 1, cabin: 1, tractor: 1 },
      build(rng, ctx) {
        const out = [];
        if (ctx.inner >= 7) out.push({ k: 'barn', x: ctx.center.x, z: ctx.center.z - 1, yaw: 0 });
        const f = ctx.point(5); // a little cornfield
        if (f) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push({ k: 'corn', x: f.x - 2 + i * 1.3, z: f.z - 2 + j * 1.3, yaw: rng.next() * 6 });
        const t = ctx.point(3); if (t) out.push({ k: 'tractor', x: t.x, z: t.z, yaw: rng.next() * 6 });
        return out;
      } },
    { id: 'camp', name: 'CAMPGROUND', rank: 1, vignettes: ['campsite', 'picnic', 'lodge'],
      floor: { tint: '#a9b86a', alpha: 0.45, pattern: 'patches', dot: '#b99a6a', edge: '#8a6a3a' },
      palette: { tent: 3, campfire: 2, ptable: 2, woodpile: 2, cooler: 3, basket: 2, lantern: 2, outhouse: 1, logbench: 2, sign: 1, pine: 2, lodge: 1, cabin: 1 },
      build(rng, ctx) { // a ring of tents round a fire
        const out = []; const c = ctx.point(5); if (!c) return out;
        out.push({ k: 'campfire', x: c.x, z: c.z });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + jitter(rng, 0.2); out.push({ k: 'tent', x: c.x + Math.cos(a) * 3.6, z: c.z + Math.sin(a) * 3.6, yaw: -a - PI / 2 }); }
        for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + 0.5; out.push({ k: 'logbench', x: c.x + Math.cos(a) * 1.6, z: c.z + Math.sin(a) * 1.6, yaw: -a }); }
        return out;
      } },
    { id: 'forest', name: 'DEEP FOREST', rank: 2, vignettes: ['lookout'],
      floor: { tint: '#3f7a3a', alpha: 0.6, pattern: 'needles', dot: '#2f5a2a', edge: '#5f9c43' },
      palette: { pine: 6, bigpine: 2, oak: 2, mush: 4, stump: 2, log: 2, fox: 2, deer: 2, bear: 1, boulder: 1, sbush: 2, rockform: 1 },
      build(rng, ctx) { const out = []; for (let i = 0; i < 4; i++) { const p = ctx.point(3); if (!p) break; for (let j = 0; j < 5; j++) out.push({ k: 'pine', x: p.x + jitter(rng, 2.5), z: p.z + jitter(rng, 2.5) }); } return out; } },
    { id: 'lake', name: 'LAKESHORE', rank: 2, vignettes: [],
      floor: { tint: '#a8c87a', alpha: 0.45, pattern: 'sand', dot: '#d9c99a', edge: '#b99a6a' },
      palette: { reeds: 5, duck: 3, lily: 2, rock: 2, boulder: 2, willow: 2, canoe: 2, pebble: 2, rockform: 1, fox: 1 },
      build(rng, ctx) {
        const out = []; const r = Math.min(ctx.inner - 3, 7);
        if (r < 3) return out;
        const c = ctx.center; ctx.pond(c.x, c.z, r);
        for (let i = 0; i < 16; i++) { const a = rng.next() * PI * 2; out.push({ k: 'reeds', x: c.x + Math.cos(a) * (r + 0.4), z: c.z + Math.sin(a) * (r + 0.4) }); }
        for (let i = 0; i < 5; i++) { const a = rng.next() * PI * 2, d = rng.next() * r * 0.7; out.push({ k: 'lily', x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, water: true }); }
        for (let i = 0; i < 3; i++) { const a = rng.next() * PI * 2, d = rng.next() * r * 0.6; out.push({ k: 'duck', x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, water: true, home: r * 0.7 }); }
        const a = rng.next() * PI * 2; // a dock reaching into the water
        out.push({ k: 'dock', x: c.x + Math.cos(a) * (r - 1.6), z: c.z + Math.sin(a) * (r - 1.6), yaw: -a, water: true });
        out.push({ k: 'canoe', x: c.x + Math.cos(a + 0.5) * (r + 1.8), z: c.z + Math.sin(a + 0.5) * (r + 1.8), yaw: -a });
        return out;
      } },
  ],
  garden: [
    { id: 'picnic', name: 'PICNIC BLANKET', rank: 0, start: true, vignettes: ['picnicspill', 'anthill'],
      floor: { tint: '#6aa84f', alpha: 0.35, pattern: 'blanket', dot: '#e8505b', edge: '#c0392b' },
      palette: { crumb: 6, seed: 3, ant: 4, petal: 1, cookie: 3, berry: 3, cap: 2, acorn: 1, apple: 2, marble: 1, baseball: 1, teacup: 1, sand: 1 },
      build(rng, ctx) { const out = []; for (let i = 0; i < 5; i++) { const p = ctx.point(2); if (!p) break; for (let j = 0; j < 7; j++) out.push({ k: pickW(rng, { crumb: 3, seed: 1, berry: 1 }), x: p.x + jitter(rng, 1.2), z: p.z + jitter(rng, 1.2) }); } const t = ctx.point(5); if (t) out.push({ k: 'teacup', x: t.x, z: t.z }); return out; } },
    { id: 'flowers', name: 'FLOWER BED', rank: 1, vignettes: ['flowerbed', 'sunflowers', 'fairyring'],
      floor: { tint: '#5a3a22', alpha: 0.5, pattern: 'soil', dot: '#3f2a18', edge: '#6aa84f' },
      palette: { petal: 6, daisy: 2, tulip: 2, sprout: 3, ladybug: 3, butterfly: 2, clover: 3, dandelion: 2, sunflower: 2, tuft: 2, tallgrass: 1, stone: 1, baseball: 1, pot: 1 },
      build(rng, ctx) { const out = []; for (let i = 0; i < 3; i++) { const p = ctx.point(3); if (!p) break; const k = i % 2 ? 'tulip' : 'daisy'; for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) out.push({ k, x: p.x - 2.3 + a * 2.3, z: p.z - 1.1 + b * 2.3 }); } return out; } },
    { id: 'veg', name: 'VEGETABLE PATCH', rank: 2, vignettes: [],
      floor: { tint: '#6b4a2a', alpha: 0.55, pattern: 'furrows', dot: '#4f3520', edge: '#8a6440' },
      palette: { carrot: 4, lettuce: 3, tomato: 2, snail: 2, caterpillar: 2, worm: 2, sprout: 2, leaf: 1, stone: 1, baseball: 1 }, // the pumpkin is placed once, by the layout below
      build(rng, ctx) { // straight planting rows
        const out = []; const c = ctx.point(6); if (!c) return out;
        const rows = [['carrot', 1.0], ['lettuce', 2.1], ['tomato', 3.4], ['carrot', 1.0], ['lettuce', 2.1]];
        let z = c.z - 5;
        for (const [k, step] of rows) { for (let x = c.x - 5; x <= c.x + 5; x += step) out.push({ k, x, z }); z += step + 0.6; }
        const p = ctx.point(5); if (p) out.push({ k: 'pumpkin', x: p.x, z: p.z });
        return out;
      } },
    { id: 'woodpile', name: 'WOODPILE CORNER', rank: 3, vignettes: ['toys'],
      floor: { tint: '#7a6a5a', alpha: 0.45, pattern: 'chips', dot: '#5a3a22', edge: '#8a6440' },
      palette: { bark: 5, twig: 3, gpebble: 3, beetle: 3, spider: 2, brick: 2, bigbrick: 1, stone: 2, gmush: 2, fern: 2, leaf: 2, wcan: 1, trowel: 1, baseball: 1 }, // the fallen log is placed once, by the layout below
      build(rng, ctx) { const out = []; const p = ctx.point(5); if (p) out.push({ k: 'glog', x: p.x, z: p.z, yaw: rng.next() * PI }); for (let i = 0; i < 25; i++) { const q = ctx.point(0.5); if (q) out.push({ k: 'bark', x: q.x, z: q.z }); } return out; } },
  ],
  alien: [
    { id: 'crystal', name: 'CRYSTAL FIELD', rank: 0, start: true, vignettes: [],
      floor: { tint: '#3f2a63', alpha: 0.55, pattern: 'veins', dot: '#7ff3e0', edge: '#7ff3e0' },
      palette: { shard: 6, critter: 4, crystals: 4, megacrystal: 1 },
      build(rng, ctx) { const out = []; if (ctx.inner >= 6) out.push({ k: 'megacrystal', x: ctx.center.x, z: ctx.center.z }); for (let i = 0; i < 5; i++) { const p = ctx.point(2); if (!p) break; for (let j = 0; j < 6; j++) out.push({ k: j < 2 ? 'crystals' : 'shard', x: p.x + jitter(rng, 1.5), z: p.z + jitter(rng, 1.5) }); } return out; } },
    { id: 'habitat', name: 'HABITAT RING', rank: 1, vignettes: [],
      floor: { tint: '#8a7ab0', alpha: 0.45, pattern: 'ring', dot: '#c9c4d6', edge: '#c9c4d6' },
      palette: { pod: 5, minirover: 3, rover: 2, lpod: 2, hab: 2, bigdome: 1 },
      build(rng, ctx) { // domes round a big central dome
        const out = []; const c = ctx.center; if (ctx.inner < 8) return out;
        out.push({ k: 'bigdome', x: c.x, z: c.z });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + 0.3; out.push({ k: 'hab', x: c.x + Math.cos(a) * 9.5, z: c.z + Math.sin(a) * 9.5 }); }
        return out;
      } },
    { id: 'pad', name: 'LANDING PAD', rank: 2, vignettes: [],
      floor: { tint: '#5a5e6a', alpha: 0.6, pattern: 'plates', dot: '#ffd23f', edge: '#ffd23f' },
      palette: { padlight: 5, cargo: 4, drone: 2, tank: 2, cargostack: 2, srocket: 2, lrocket: 1 },
      build(rng, ctx) {
        const out = []; const c = ctx.center; if (ctx.inner < 7) return out;
        ctx.mark('pad', c.x, c.z, 5.5);
        out.push({ k: 'lrocket', x: c.x, z: c.z });
        for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; out.push({ k: 'padlight', x: c.x + Math.cos(a) * 5.8, z: c.z + Math.sin(a) * 5.8 }); }
        for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + 0.6; out.push({ k: 'tank', x: c.x + Math.cos(a) * 8, z: c.z + Math.sin(a) * 8 }); }
        return out;
      } },
    { id: 'lab', name: 'SCIENCE LAB', rank: 1, vignettes: [],
      floor: { tint: '#4a5a7a', alpha: 0.5, pattern: 'grid', dot: '#7fb2ff', edge: '#7fb2ff' },
      palette: { canister: 5, antenna: 3, dish: 2, solar: 3, comm: 1, radar: 1 },
      build(rng, ctx) { // rows of solar panels and a line of dishes
        const out = []; const c = ctx.point(6); if (!c) return out;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.push({ k: 'solar', x: c.x - 3.6 + i * 3.6, z: c.z - 3 + j * 3, yaw: 0 });
        const d = ctx.point(4); if (d) for (let i = 0; i < 3; i++) out.push({ k: 'dish', x: d.x - 2.6 + i * 2.6, z: d.z, yaw: 0.4 });
        const r = ctx.point(5); if (r) out.push({ k: 'radar', x: r.x, z: r.z });
        return out;
      } },
  ],
};

// ============================================================================
// CAGE PRIZES: each theme's cage holds one glowing prize surrounded by treats.
// Eating the prize gives a big growth boost and a full dash charge.
// ============================================================================
export const PRIZE_KINDS = {
  city: [
    K({ id: 'gdonut', name: 'golden donut', tier: 2, r: 1.0, fitR: 0.95, h: 0.8, prize: true, parts: [
      { s: 'torus', d: [0.62, 0.34], p: [0, 0.36, 0], r: [PI / 2, 0, 0], c: 0xffc93c, e: 1 },
      { s: 'torus', d: [0.62, 0.3], p: [0, 0.48, 0], r: [PI / 2, 0, 0], k: [1, 1, 0.5], c: 0xff7ab8 },
      { s: 'box', d: [0.14, 0.04, 0.04], p: [0.5, 0.66, 0.2], r: [0, 0.6, 0], c: 0x58c0ff }, { s: 'box', d: [0.14, 0.04, 0.04], p: [-0.4, 0.66, -0.35], r: [0, -0.4, 0], c: 0x7dff9a },
      { s: 'box', d: [0.14, 0.04, 0.04], p: [-0.2, 0.66, 0.5], r: [0, 1.2, 0], c: 0xffffff }, { s: 'box', d: [0.14, 0.04, 0.04], p: [0.35, 0.66, -0.45], r: [0, 2.0, 0], c: 0xffd23f }] }),
    K({ id: 'donut', name: 'donut', tier: 1, r: 0.32, h: 0.25, colors: [0xff7ab8, 0x7a4a2a, 0xf5f5f5], parts: [
      { s: 'torus', d: [0.2, 0.11], p: [0, 0.11, 0], r: [PI / 2, 0, 0], c: 0xd99a55 }, { s: 'torus', d: [0.2, 0.09], p: [0, 0.15, 0], r: [PI / 2, 0, 0], k: [1, 1, 0.5], c: '$' }] }),
  ],
  nature: [
    K({ id: 'honeypot', name: 'honey pot', tier: 2, r: 0.9, h: 1.5, prize: true, parts: [
      { s: 'sph', d: [0.72, 14, 9], k: [1, 0.9, 1], p: [0, 0.68, 0], c: 0xd98a1a, e: 1 }, { s: 'cyl', d: [0.45, 0.5, 0.25, 14], p: [0, 1.32, 0], c: 0xc0761a },
      { s: 'cyl', d: [0.5, 0.5, 0.08, 14], p: [0, 1.36, 0], c: 0xfff0c0 }, { s: 'box', d: [0.08, 0.9, 0.08], p: [0.15, 1.6, 0], r: [0, 0, 0.3], c: 0x8a5a33 },
      { s: 'sph', d: [0.12, 8, 5], k: [1, 1.6, 1], p: [0.55, 1.0, 0.3], c: 0xffc93c, e: 1 }] }),
    K({ id: 'honeycomb', name: 'honeycomb', tier: 1, r: 0.35, h: 0.2, parts: [
      { s: 'cyl', d: [0.3, 0.3, 0.18, 6], p: [0, 0.09, 0], c: 0xf2b134 }, { s: 'cyl', d: [0.2, 0.2, 0.2, 6], p: [0, 0.1, 0], c: 0xffd23f, e: 1 }] }),
  ],
  garden: [
    K({ id: 'sugarpile', name: 'sugar cube pile', tier: 2, r: 1.0, h: 1.3, prize: true, parts: [
      { s: 'box', d: [0.6, 0.6, 0.6], p: [-0.3, 0.3, 0.1], r: [0, 0.3, 0], c: 0xffffff, e: 1 }, { s: 'box', d: [0.6, 0.6, 0.6], p: [0.35, 0.3, -0.2], r: [0, -0.2, 0], c: 0xffffff, e: 1 },
      { s: 'box', d: [0.6, 0.6, 0.6], p: [0.05, 0.3, 0.5], r: [0, 0.9, 0], c: 0xffffff, e: 1 }, { s: 'box', d: [0.6, 0.6, 0.6], p: [0, 0.9, 0.05], r: [0.2, 0.5, 0.1], c: 0xffffff, e: 1 }] }),
    K({ id: 'sugar', name: 'sugar cube', tier: 1, r: 0.3, h: 0.45, parts: [
      { s: 'box', d: [0.42, 0.42, 0.42], p: [0, 0.21, 0], c: 0xfafafa }] }),
  ],
  alien: [
    K({ id: 'powercore', name: 'power core', tier: 2, r: 0.9, h: 1.9, prize: true, parts: [
      { s: 'cyl', d: [0.7, 0.8, 0.25, 10], p: [0, 0.12, 0], c: 0x4a4d55 }, { s: 'sph', d: [0.5, 14, 9], p: [0, 1.0, 0], c: 0x7ff3e0, e: 1 },
      { s: 'torus', d: [0.62, 0.06], p: [0, 1.0, 0], c: 0xff5ff0, e: 1 }, { s: 'torus', d: [0.62, 0.06], p: [0, 1.0, 0], r: [PI / 2, 0, 0], c: 0xff5ff0, e: 1 },
      { s: 'cyl', d: [0.1, 0.1, 1.6, 6], p: [0.65, 0.9, 0], c: 0x8a929e }, { s: 'cyl', d: [0.1, 0.1, 1.6, 6], p: [-0.65, 0.9, 0], c: 0x8a929e }] }),
    K({ id: 'cell', name: 'energy cell', tier: 1, r: 0.25, h: 0.6, parts: [
      { s: 'cyl', d: [0.18, 0.18, 0.5, 8], p: [0, 0.25, 0], c: 0x7ff3e0, e: 1 }, { s: 'cyl', d: [0.2, 0.2, 0.08, 8], p: [0, 0.54, 0], c: 0x4a4d55 }] }),
  ],
};
