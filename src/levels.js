// Tutorial levels (fixed seeds, scripted tips) and Expedition settings.
import { CFG } from './config.js';
import { generate, GOAL_IDS } from './gen.js';
import { THEME_IDS } from './themes.js';
import { makeRng } from './rng.js';

// Tutorial tips. when: what makes a tip appear. done: what completes it (the tip
// stays until then and ticks itself off). mark: what the bouncing marker points at
// (food · lever · plate · crate · beacon · landmark) or a HUD box to pulse (hud:next · hud:goal).
// gesture: show the animated drag hand / arrow keys until you move.
export const TUTORIALS = [
  {
    id: 't1', name: 'Learning to Suck', blurb: 'Move, swallow, grow.',
    opts: { theme: 'nature', goal: 'devour', W: 46, seed: 'backyard-1', devourTarget: 0.6, parTime: 150, cages: 0, noRiver: true, densityMul: 1.1, vignettes: ['homestead', 'pen', 'campsite', 'picnic', 'orchard'] },
    tips: [
      { when: 'start', text: 'Drag anywhere (or use WASD / arrow keys) to move.', done: 'moved', gesture: true },
      { when: 'after', text: 'Swallow anything smaller than you. Try the little flowers and pebbles.', done: 'ate:6', mark: 'food' },
      { when: 'after', text: 'Your gravity pulls light things toward you. The bigger you get, the farther it reaches.', done: 'time:7' },
      { when: 'size', at: 1.6, text: 'Growing! Things that wobble at your rim are still too big. Come back for them later.', done: 'time:7' },
      { when: 'after', text: 'This box shows what you can swallow next, and how close you are.', done: 'time:7', mark: 'hud:next' },
    ],
  },
  {
    id: 't2', name: 'Picnic Lock', blurb: 'Levers and pressure plates.',
    opts: { theme: 'garden', goal: 'breach', W: 50, seed: 'picnic-2', gate: 'both', parTime: 240, cages: 0, leverP: 0.42, crateP: 0.55, noHazards: true },
    tips: [
      { when: 'start', text: 'The picnic vault is sealed by an anti-gravity barrier with two locks: a switch inside, and a pressure plate outside. Eat to grow, then head for the switch.', done: 'nearLever', mark: 'lever' },
      { when: 'after', text: 'Your gravity reaches through the barrier. The switch flips when your Pull (bottom left) matches its number.', done: 'lever', mark: 'lever' },
      { when: 'after', text: 'Now the plate. Drag a heavy crate onto it with your pull. Careful: get big enough and you might eat the crate!', done: 'plate', mark: 'crate' },
      { when: 'doorOpen', text: 'The barrier is down, and its pylons are just snacks now. Get to the glowing vault marker.', done: 'never', mark: 'beacon' },
    ],
  },
  {
    id: 't3', name: 'The Big Oak', blurb: 'Grow big enough for a giant.',
    opts: { theme: 'nature', goal: 'biggame', W: 58, seed: 'oak-3', parTime: 300, cages: 1 },
    tips: [
      { when: 'start', text: 'See the giant oak? Grow until you can swallow it.', done: 'time:7', mark: 'landmark' },
      { when: 'nearLever', text: 'Caged snacks! Pull the switch to open the cage.', done: 'lever', mark: 'lever' },
      { when: 'size', at: 6, text: 'The size you need is shown at the top. Keep eating!', done: 'time:7', mark: 'hud:goal' },
    ],
  },
];

// ---------------------------------------------------------------- campaign --
// Dials per stage, from the escalation table in the review plan. Expedition's
// Easy / Normal / Hard setting reuses them (Easy = early, Hard = late).
export const STAGES = {
  early: { label: 'Early', startFood: 1.3, gapMax: 1.45, leverP: 0.62, crateP: 0.5, crateFitP: 0.92, rivalP: 0.42, rivalDifficulty: 'easy', parMul: 1.3, noHazards: true },
  middle: { label: 'Middle', startFood: 1.0, gapMax: 1.55, leverP: 0.72, crateP: 0.6, crateFitP: 0.87, rivalP: 0.5, rivalDifficulty: 'normal', parMul: 1.1 },
  late: { label: 'Late', startFood: 0.7, gapMax: 1.65, leverP: 0.82, crateP: 0.66, crateFitP: 0.82, rivalP: 0.58, rivalDifficulty: 'hard', parMul: 0.9 },
};
const PAR = (W) => Math.round(150 + (W - 46) * 4.2); // seconds, before the stage multiplier

// Numbered levels after the three tutorials. Difficulty rises in a sawtooth:
// a new idea arrives in an easy level, gets combined, and a breather follows a spike.
// role: 'new' (introduces something) · 'mix' (combines) · 'spike' · 'breather'
export const CAMPAIGN = [
  { n: 4, name: 'Main Street Suck-Through', stage: 'early', role: 'breather', blurb: 'A city block of snacks. Start small.', opts: { theme: 'city', goal: 'devour', W: 58, devourTarget: 0.6 } },
  { n: 5, name: 'Petal to the Vault', stage: 'early', role: 'new', blurb: 'One switch, one vault.', opts: { theme: 'garden', goal: 'breach', W: 62, gate: 'lever' } },
  { n: 6, name: 'Pine and Dine', stage: 'early', role: 'mix', blurb: 'Grow big enough for the giant pine.', opts: { theme: 'nature', goal: 'biggame', W: 64 } },
  { n: 7, name: 'First Contact', stage: 'early', role: 'new', blurb: 'Something else is eating out here.', opts: { theme: 'alien', goal: 'predator', W: 62, rivalP: 0.48 } },
  { n: 8, name: 'Heavy Lifting', stage: 'early', role: 'spike', blurb: 'Drag a crate onto the plate.', opts: { theme: 'city', goal: 'breach', W: 68, gate: 'plate' } },
  { n: 9, name: 'Eat Your Greens', stage: 'middle', role: 'breather', blurb: 'Eat your vegetables. All of them.', opts: { theme: 'garden', goal: 'devour', W: 68, devourTarget: 0.55 } },
  { n: 10, name: 'Dome Alone', stage: 'middle', role: 'mix', blurb: 'A switch and a plate.', opts: { theme: 'alien', goal: 'breach', W: 72, gate: 'both' } },
  { n: 11, name: 'Grizzly Business', stage: 'middle', role: 'new', blurb: 'A hungrier rival in the woods.', opts: { theme: 'nature', goal: 'predator', W: 78, rivalP: 0.58 } },
  { n: 12, name: 'Skyline Snack', stage: 'middle', role: 'mix', blurb: 'Eat the city up to its tallest tower.', opts: { theme: 'city', goal: 'biggame', W: 78 } },
  { n: 13, name: 'Beetle Brawl', stage: 'middle', role: 'spike', blurb: 'A rival under the leaves.', opts: { theme: 'garden', goal: 'predator', W: 84, rivalP: 0.6 } },
  { n: 14, name: "S'more Suction", stage: 'middle', role: 'breather', blurb: 'Clear out the campground.', opts: { theme: 'nature', goal: 'devour', W: 76, devourTarget: 0.55 } },
  { n: 15, name: 'Crystal Clear-Out', stage: 'middle', role: 'mix', blurb: 'Cages, crystals and one giant.', opts: { theme: 'alien', goal: 'biggame', W: 84, cages: 2 } },
  { n: 16, name: 'Withdrawal Symptoms', stage: 'late', role: 'new', blurb: 'Three locks, one vault.', opts: { theme: 'city', goal: 'breach', W: 96, gate: 'all' } },
  { n: 17, name: 'No Crumb Left Behind', stage: 'late', role: 'breather', blurb: 'Leave no crumb behind.', opts: { theme: 'garden', goal: 'devour', W: 88, devourTarget: 0.6 } },
  { n: 18, name: 'Escape Velocity', stage: 'late', role: 'spike', blurb: 'A hard rival on the landing pads.', opts: { theme: 'alien', goal: 'predator', W: 100, rivalP: 0.6 } },
  { n: 19, name: 'Ranger Danger', stage: 'late', role: 'mix', blurb: 'Three locks in the wild.', opts: { theme: 'nature', goal: 'breach', W: 106, gate: 'all' } },
  { n: 20, name: 'Event Horizon', stage: 'late', role: 'spike', blurb: 'The biggest rival yet. Past this point, there is no escape.', opts: { theme: 'city', goal: 'predator', W: 112, rivalP: 0.62 } },
];

export function buildCampaign(c) {
  const st = STAGES[c.stage];
  const { parMul, label, ...dials } = st;
  const L = generate({ ...dials, ...c.opts, seed: `campaign-${c.n}`, parTime: Math.round(PAR(c.opts.W) * parMul), name: c.name });
  L.name = `${c.n}. ${c.name}`; L.campaignN = c.n;
  return L;
}
export const campaignId = (n) => `c${n}`;

export function buildTutorial(t) {
  const L = generate({ ...t.opts, name: t.name, tips: t.tips });
  L.name = t.name; L.tutorialId = t.id;
  return L;
}

export function buildExpedition({ theme, goal, size, seed }, difficulty = 'normal') {
  const rng = makeRng(seed);
  const th = theme === 'random' ? THEME_IDS[Math.floor(rng.next() * THEME_IDS.length)] : theme;
  const gl = goal === 'random' ? GOAL_IDS[Math.floor(rng.next() * GOAL_IDS.length)] : goal;
  const W = CFG.mapSizes[size] || CFG.mapSizes.medium;
  // Easy uses the campaign's early dials, Hard the late ones; Normal keeps the defaults
  const st = difficulty === 'easy' ? STAGES.early : difficulty === 'hard' ? STAGES.late : null;
  const { parMul = 1, label, rivalDifficulty, ...dials } = st || {};
  const L = generate({ ...dials, theme: th, goal: gl, W, seed, parTime: Math.round((CFG.parTimes[size] || 420) * parMul) });
  L.name = `Expedition · ${seed}`;
  L.expedition = { theme, goal, size, seed };
  return L;
}
