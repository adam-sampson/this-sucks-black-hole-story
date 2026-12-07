// Tutorial levels (fixed seeds, scripted tips) and Expedition settings.
import { CFG } from './config.js';
import { generate, GOAL_IDS } from './gen.js';
import { THEME_IDS } from './themes.js';
import { makeRng } from './rng.js';

export const TUTORIALS = [
  {
    id: 't1', name: 'Backyard', blurb: 'Move, swallow, grow.',
    opts: { theme: 'nature', goal: 'devour', W: 46, seed: 'backyard-1', devourTarget: 0.6, parTime: 150, cages: 0, noRiver: true, densityMul: 1.1, vignettes: ['homestead', 'pen', 'campsite', 'picnic', 'orchard'] },
    tips: [
      { when: 'start', text: 'Drag anywhere (or use WASD / arrow keys) to move. Swallow anything smaller than you.' },
      { when: 'time', at: 9, text: 'Your gravity pulls nearby light things toward you. Bigger hole, longer reach.' },
      { when: 'size', at: 1.6, text: 'Growing! Things that wobble at your rim are still too big. Come back later.' },
      { when: 'time', at: 25, text: 'Bottom left shows what you can swallow next, and how close you are.' },
    ],
  },
  {
    id: 't2', name: 'Picnic Lock', blurb: 'Levers and pressure plates.',
    opts: { theme: 'garden', goal: 'breach', W: 50, seed: 'picnic-2', gate: 'both', parTime: 240, cages: 0, leverP: 0.42, crateP: 0.55, noHazards: true },
    tips: [
      { when: 'start', text: 'The picnic vault is sealed by an anti-gravity barrier. It has two locks: a switch inside, and a pressure plate outside.' },
      { when: 'nearLever', text: 'Your gravity reaches through the barrier. Get close to the switch: it flips when your Pull matches its number.' },
      { when: 'nearPlate', text: 'Drag a heavy crate onto the plate with your pull. Careful: if you get big enough, you might eat it!' },
      { when: 'doorOpen', text: 'The barrier is down, and its pylons are just snacks now. Get to the glowing vault marker.' },
    ],
  },
  {
    id: 't3', name: 'The Big Oak', blurb: 'Grow big enough for a giant.',
    opts: { theme: 'nature', goal: 'biggame', W: 58, seed: 'oak-3', parTime: 300, cages: 1 },
    tips: [
      { when: 'start', text: 'See the giant oak marked GOAL? Grow until you can swallow it.' },
      { when: 'nearLever', text: 'Caged snacks! Pull the lever to open the cage.' },
      { when: 'size', at: 6, text: 'The size you need is shown at the top. Keep eating!' },
    ],
  },
];

export function buildTutorial(t) {
  const L = generate({ ...t.opts, name: t.name, tips: t.tips });
  L.name = t.name; L.tutorialId = t.id;
  return L;
}

export function buildExpedition({ theme, goal, size, seed }) {
  const rng = makeRng(seed);
  const th = theme === 'random' ? THEME_IDS[Math.floor(rng.next() * THEME_IDS.length)] : theme;
  const gl = goal === 'random' ? GOAL_IDS[Math.floor(rng.next() * GOAL_IDS.length)] : goal;
  const W = CFG.mapSizes[size] || CFG.mapSizes.medium;
  const L = generate({ theme: th, goal: gl, W, seed, parTime: CFG.parTimes[size] || 420 });
  L.name = `Expedition · ${seed}`;
  L.expedition = { theme, goal, size, seed };
  return L;
}
