// The game's voice. Lines are picked per event; {name} and {n} are filled in.
// Keep it cheerfully destructive and family-friendly.
export const LINES = {
  eatCrate: ['This sucks. That crate had one job. So did you.', 'This sucks. You ate the crate you needed.'],
  stuck: ['This sucks. There may be no way forward.'],
  creativeWin: ["That shouldn't have worked. It sucked anyway."],
  eatenByRival: ['You got sucked. Happens to the best of holes.', 'This sucks. You were the snack.'],
  win: ['That really sucked. Nicely done.', 'Total suckcess.', 'You sucked. In the good way.'],
  leverWeak: ['Not enough pull. This lever needs {n}.', 'Too weak. Come back at Pull {n}.'],
  leverOpen: ['Clunk. The barrier powers down.', 'Switch thrown. The field is off.'],
  plateOn: ['Plate pressed. Heavy things are useful.', 'Click. The plate is down.'],
  doorOpen: ['The vault barrier is down. It sucks to be that vault.', 'Barrier down. Go on in.'],
  rivalFlee: ["It's running. Now it sucks to be them.", 'The tables have turned. Chase it!'],
  rivalNear: ['Something bigger is coming. Run!', 'Bigger hole nearby. This could suck.'],
  rivalEaten: ['You swallowed the rival. Hole-ception.'],
  landmark: ['{name}: swallowed. This sucks for tourism.'],
  fenceEaten: ['You swallowed a pylon. The barrier collapsed.'],
  barrierHit: ['Anti-gravity barrier. Find its switch.'],
  vaultEnter: ['Inside the vault. Breach complete.'],
  splash: ['Splash! This sucks.', 'Sprinkler attack!'],
  dash: ['Zoom.'],
};

export function line(key, vars = {}) {
  const arr = LINES[key] || [key];
  let s = arr[Math.floor(Math.random() * arr.length)];
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
