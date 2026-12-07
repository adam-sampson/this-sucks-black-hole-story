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
  const home = big && (ctx.first || rng.next() < 0.55) ? 'townhouse' : 'house'; // a townhouse bridges houses (2.8 m) and towers (5 m)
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
