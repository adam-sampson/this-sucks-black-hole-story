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
export function setSound(on) { enabled = on; if (musicGain && ctx) musicGain.gain.linearRampToValueAtTime(on && musicOn ? 0.55 : 0, ctx.currentTime + 0.3); }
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

// ---- more effects ----
export const sfxSwitch = () => { tone(140, 0.12, { type: 'square', vol: 0.18, slide: 0.6 }); tone(1800, 0.05, { type: 'square', vol: 0.05, delay: 0.02 }); tone(660, 0.18, { type: 'triangle', vol: 0.15, delay: 0.1 }); };
export const sfxPlate = () => { tone(90, 0.25, { type: 'sine', vol: 0.3, slide: 0.7 }); tone(880, 0.25, { type: 'triangle', vol: 0.12, delay: 0.12 }); };
export const sfxPowerDown = () => { tone(520, 0.8, { type: 'sawtooth', vol: 0.12, slide: 0.15 }); tone(260, 0.9, { type: 'sine', vol: 0.15, slide: 0.2, delay: 0.05 }); };
export const sfxVault = () => [392, 494, 587, 784].forEach((f, i) => tone(f, 0.35, { type: 'sine', vol: 0.18, delay: i * 0.08 }));
export const sfxBadge = () => [784, 988, 1175].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.14, delay: i * 0.07 }));

// ---------------------------------------------------------------- music --
// A soft generated loop per theme: pad chords, a little arpeggio, a bass note,
// and a ticking pulse that joins in while the rival is chasing you. No files.
let musicOn = true, musicGain = null, mTimer = null, mTheme = null, mNext = 0, mStep = 0, mIntensity = 0;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SONGS = {
  //       tempo  chords (midi roots + intervals), 16 steps per chord; wave types; arp pattern (chord-tone indices, -1 = rest)
  city:   { bpm: 96, chords: [[48, 4, 7, 11], [45, 3, 7, 10], [50, 3, 7, 10], [43, 4, 7, 10]], pad: 'triangle', lead: 'sine', arp: [0, -1, 2, -1, 3, -1, 2, 1] },
  nature: { bpm: 84, chords: [[43, 4, 7, 14], [40, 3, 7, 12], [36, 4, 7, 14], [38, 4, 7, 12]], pad: 'sine', lead: 'sine', arp: [0, -1, -1, 2, -1, 3, -1, -1] },
  garden: { bpm: 112, chords: [[41, 4, 7, 12], [46, 4, 7, 12], [41, 4, 7, 12], [36, 4, 7, 10]], pad: 'triangle', lead: 'triangle', arp: [0, 2, 1, 3, 0, 2, 3, -1] },
  alien:  { bpm: 76, chords: [[38, 3, 7, 14], [34, 4, 7, 11], [43, 3, 7, 10], [45, 4, 7, 13]], pad: 'sawtooth', lead: 'sine', arp: [0, -1, 3, -1, -1, 2, -1, 1] },
  menu:   { bpm: 72, chords: [[45, 3, 7, 12], [41, 4, 7, 11], [36, 4, 7, 14], [43, 4, 7, 10]], pad: 'sine', lead: 'sine', arp: [0, -1, -1, -1, 2, -1, -1, -1] },
};
function note(freq, t, dur, { type = 'sine', vol = 0.1, cutoff = 0, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq; o.detune.value = detune;
  let out = o;
  if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); out = f; }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.05);
}
function tick(t, vol) { // a soft noise hat for the chase pulse
  const len = 0.05, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(musicGain); s.start(t);
}
function schedule() {
  if (!ctx || !musicGain || !mTheme) return;
  const S = SONGS[mTheme] || SONGS.menu, stepDur = 60 / S.bpm / 2; // eighth notes
  while (mNext < ctx.currentTime + 0.35) {
    const chord = S.chords[Math.floor(mStep / 16) % S.chords.length], root = chord[0], tones = [0, ...chord.slice(1)];
    const t = mNext, s16 = mStep % 16;
    if (s16 === 0) { // pad and bass at each chord change
      for (const iv of tones.slice(1)) note(midi(root + 12 + iv), t, stepDur * 16.5, { type: S.pad, vol: 0.035, cutoff: S.pad === 'sawtooth' ? 900 : 0, detune: (Math.random() - 0.5) * 8 });
      note(midi(root), t, stepDur * 7, { type: 'sine', vol: 0.09 });
    }
    if (s16 === 8) note(midi(root), t, stepDur * 6, { type: 'sine', vol: 0.06 });
    const a = S.arp[mStep % S.arp.length];
    if (a >= 0) note(midi(root + 24 + tones[a % tones.length]), t, stepDur * 1.6, { type: S.lead, vol: 0.045 + 0.02 * mIntensity });
    if (mIntensity > 0.3 && mStep % 2 === 0) tick(t, 0.05 * mIntensity);
    if (mIntensity > 0.6 && s16 % 4 === 0) note(midi(root - 12 + 24), t, stepDur * 0.9, { type: 'triangle', vol: 0.05 * mIntensity });
    mNext += stepDur; mStep++;
  }
}
export function playMusic(theme) {
  if (!ctx) return;
  if (!musicGain) { musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master); }
  if (mTheme !== theme) { mTheme = theme; mStep = 0; mNext = ctx.currentTime + 0.1; }
  musicGain.gain.cancelScheduledValues(ctx.currentTime);
  musicGain.gain.linearRampToValueAtTime(musicOn && enabled ? 0.55 : 0, ctx.currentTime + 1.2);
  if (!mTimer) mTimer = setInterval(schedule, 100);
}
export function setMusic(on) { musicOn = on; if (musicGain && ctx) musicGain.gain.linearRampToValueAtTime(on && enabled ? 0.55 : 0, ctx.currentTime + 0.4); }
export function musicIsOn() { return musicOn; }
export function setMusicIntensity(x) { mIntensity = Math.max(0, Math.min(1, x)); }
