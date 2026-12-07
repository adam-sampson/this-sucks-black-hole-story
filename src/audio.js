// Tiny synthesized sounds (no audio files). Starts after the first tap/click.
let ctx = null, master = null, enabled = true, lastPop = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}
export function setSound(on) { enabled = on; }
export function soundOn() { return enabled; }

function tone(freq, dur, { type = 'sine', vol = 0.5, slide = 0, delay = 0 } = {}) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

// size 0..1: smaller objects pop higher
export function sfxEat(size) {
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastPop < 0.035) return;
  lastPop = now;
  const f = 900 * Math.pow(0.35, Math.min(1, size)) + Math.random() * 60;
  tone(f, 0.12 + size * 0.25, { type: 'sine', vol: 0.25 + size * 0.3, slide: 0.45 });
}
export const sfxDash = () => tone(220, 0.25, { type: 'sawtooth', vol: 0.12, slide: 3 });
export const sfxClick = () => { tone(500, 0.06, { type: 'square', vol: 0.12 }); tone(750, 0.08, { type: 'square', vol: 0.1, delay: 0.06 }); };
export const sfxWin = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.3, delay: i * 0.12 }));
export const sfxLose = () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.3, delay: i * 0.14 }));
export const sfxGrowl = () => { tone(70, 0.9, { type: 'sawtooth', vol: 0.16, slide: 0.8 }); tone(105, 0.7, { type: 'square', vol: 0.06, slide: 0.7, delay: 0.05 }); };
export const sfxWarn = () => tone(180, 0.3, { type: 'square', vol: 0.1, slide: 0.7 });
export const sfxSplash = () => tone(1200, 0.3, { type: 'triangle', vol: 0.15, slide: 0.2 });
export const sfxGrow = () => tone(330, 0.4, { type: 'triangle', vol: 0.18, slide: 1.6 });
