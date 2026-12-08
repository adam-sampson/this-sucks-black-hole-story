// ============================================================================
// THIS SUCKS: A BLACK HOLE STORY
// How the code is organised (read this first if you come back months later):
//   config.js    every tuning number (speed, growth, pull, ratings…)
//   themes.js    the four themes as data: objects, colours, landmark, lines
//   gen.js       seeded level generator + "can this be won?" check
//   levels.js    tutorial levels and Expedition settings
//   game.js      one running level: hole, physics, goals, rival, gates
//   renderkit.js hole cut-out shader, hole visuals, labels, ground painting
//   input.js     keyboard / mouse / touch joystick
//   ui.js        HUD, menus, dialogs      messages.js  the game's jokes
//   audio.js     tiny synth sound effects
// Built into one self-contained HTML file with a pinned Three.js (0.170.0).
// ============================================================================
import * as THREE from 'three';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { TUTORIALS, buildTutorial, buildExpedition, CAMPAIGN, buildCampaign, campaignId } from './levels.js';
import { randomSeed } from './rng.js';
import { initAudio, setSound, playMusic, setMusic } from './audio.js';
import { THEMES, THEME_IDS } from './themes.js';
import { GOALS, GOAL_IDS } from './gen.js';
import { setStyle } from './style.js';

// ---- save data (safe if storage is blocked) --------------------------------
const SAVE_KEY = 'bhs-save-v1';
const save = (() => {
  let data = { stars: {}, settings: { quality: 'auto', sound: true, music: true, reduceMotion: false, bigText: false }, exp: { theme: 'random', goal: 'random', size: 'medium' } };
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) data = { ...data, ...JSON.parse(raw) }; } catch { /* private mode */ }
  return { data, write() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* ignore */ } } };
})();

// ---- renderer ---------------------------------------------------------------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const ui = new UI();
const input = new Input(canvas, document.getElementById('joy'), document.querySelector('#joy .knob'));
const game = new Game(renderer, ui, input);
// accessibility: reduced motion (no flashing pulses or camera shake) and larger text
function applyAccess() {
  const st = save.data.settings;
  document.documentElement.classList.toggle('reduce-motion', !!st.reduceMotion);
  document.documentElement.classList.toggle('big-text', !!st.bigText);
  game.reduceMotion = !!st.reduceMotion;
}
applyAccess();
game.difficulty = save.data.settings.difficulty || 'normal';

let quality = save.data.settings.quality === 'low' ? 'low' : 'high';
function applyQuality(q) {
  quality = q;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : 1));
  renderer.shadowMap.enabled = q === 'high';
  game.quality = q;
  if (game.scene) game.setQuality(q);
  resize();
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  game.resize(w, h);
}
addEventListener('resize', resize);
applyQuality(quality);
setSound(save.data.settings.sound);

// ---- level flow -------------------------------------------------------------
let current = null; // { type: 'tutorial', idx } | { type: 'campaign', n } | { type: 'expedition', params }
function startLevel(spec) {
  current = spec;
  ui.clearToasts(); ui.hideTip();
  const level = spec.type === 'tutorial' ? buildTutorial(TUTORIALS[spec.idx])
    : spec.type === 'campaign' ? buildCampaign(CAMPAIGN.find((c) => c.n === spec.n))
    : buildExpedition(spec.params, save.data.settings.difficulty || 'normal');
  game.load(level);
  input.enabled = true;
  ui.showHud();
  ui.toast(level.name, '');
  window.__bhs.level = level;
}
function toMenu(id = 'scrTitle') {
  playMusic('menu');
  game.running = false;
  input.enabled = false;
  input.reset();
  if (id === 'scrTutorials') renderTutorials();
  if (id === 'scrCampaign') renderCampaign();
  ui.show(id);
}

function renderTutorials() {
  const el = document.getElementById('tutList');
  el.innerHTML = '';
  TUTORIALS.forEach((t, i) => {
    const s = save.data.stars[t.id] || 0;
    const b = document.createElement('button');
    b.className = 'levelcard';
    b.innerHTML = `<div class="num">${i + 1}</div><div><div class="t">${t.name}</div><div class="d">${t.blurb}</div></div><div class="stars">${'★'.repeat(s)}<span style="opacity:.2">${'★'.repeat(3 - s)}</span></div>`;
    b.onclick = () => startLevel({ type: 'tutorial', idx: i });
    el.appendChild(b);
  });
}

// campaign: level 4 is open from the start; each win unlocks the next
const campaignOpen = (n) => n === CAMPAIGN[0].n || (save.data.stars[campaignId(n - 1)] || 0) > 0;
const GOAL_ICON = { devour: 'Devour', biggame: 'Big Game', breach: 'Breach', predator: 'Predator' };
function renderCampaign() {
  const el = document.getElementById('campList');
  el.innerHTML = '';
  let stage = null;
  for (const c of CAMPAIGN) {
    if (c.stage !== stage) {
      stage = c.stage;
      const h = document.createElement('div'); h.className = 'stagehead';
      h.textContent = { early: 'Early · Small Fry', middle: 'Middle · Getting Heavy', late: 'Late · Supermassive' }[stage];
      el.appendChild(h);
    }
    const s = save.data.stars[campaignId(c.n)] || 0, open = campaignOpen(c.n);
    const b = document.createElement('button');
    b.className = 'levelcard' + (open ? '' : ' locked');
    b.disabled = !open;
    b.innerHTML = `<div class="num">${c.n}</div><div><div class="t">${c.name}</div><div class="d">${THEMES[c.opts.theme].name} · ${GOAL_ICON[c.opts.goal]} · ${open ? c.blurb : 'Win level ' + (c.n - 1) + ' to unlock'}</div></div><div class="stars">${open ? '★'.repeat(s) + `<span style="opacity:.2">${'★'.repeat(3 - s)}</span>` : '🔒'}</div>`;
    if (open) b.onclick = () => startLevel({ type: 'campaign', n: c.n });
    el.appendChild(b);
  }
  if (!TUTORIALS.some((t) => save.data.stars[t.id])) { // new players: point them at the tutorials first
    const tip = document.createElement('button'); tip.className = 'levelcard tipcard';
    tip.innerHTML = '<div class="num">?</div><div><div class="t">New here?</div><div class="d">The three tutorial levels teach moving, switches and growing. They take about 10 minutes.</div></div>';
    tip.onclick = () => toMenu('scrTutorials');
    el.prepend(tip);
  }
  const total = CAMPAIGN.reduce((a, c) => a + (save.data.stars[campaignId(c.n)] || 0), 0);
  document.getElementById('campStars').textContent = `${total} / ${CAMPAIGN.length * 3} ★`;
}

function renderExpedition() {
  const e = save.data.exp;
  ui.chips('chTheme', [['random', 'Random'], ...THEME_IDS.map((id) => [id, THEMES[id].name])], e.theme, (v) => { e.theme = v; save.write(); });
  ui.chips('chGoal', [['random', 'Random'], ...GOAL_IDS.map((id) => [id, GOALS[id].name])], e.goal, (v) => { e.goal = v; save.write(); });
  ui.chips('chSize', [['small', 'Small · 4 min'], ['medium', 'Medium · 7 min'], ['large', 'Large · 10 min']], e.size, (v) => { e.size = v; save.write(); });
  const seedIn = document.getElementById('seedIn');
  if (!seedIn.value) seedIn.value = randomSeed();
}
function renderSettings() {
  const st = save.data.settings;
  ui.chips('chQuality', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low (faster)']], st.quality, (v) => { st.quality = v; save.write(); autoQ.decided = v !== 'auto'; applyQuality(v === 'low' ? 'low' : 'high'); });
  ui.chips('chSound', [[true, 'On'], [false, 'Off']], st.sound, (v) => { st.sound = v; save.write(); setSound(v); });
  ui.chips('chMusic', [[true, 'On'], [false, 'Off']], st.music !== false, (v) => { st.music = v; save.write(); setMusic(v); });
  ui.chips('chMotion', [[false, 'Full'], [true, 'Reduced']], !!st.reduceMotion, (v) => { st.reduceMotion = v; save.write(); applyAccess(); });
  ui.chips('chText', [[false, 'Normal'], [true, 'Larger']], !!st.bigText, (v) => { st.bigText = v; save.write(); applyAccess(); });
  ui.chips('chDiff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], st.difficulty || 'normal', (v) => { st.difficulty = v; save.write(); game.difficulty = v; });
}

document.getElementById('goTutorial').onclick = () => toMenu('scrTutorials');
document.getElementById('goCampaign').onclick = () => toMenu('scrCampaign');
document.getElementById('goExpedition').onclick = () => { renderExpedition(); toMenu('scrExpedition'); };
document.getElementById('goSettings').onclick = () => { renderSettings(); toMenu('scrSettings'); };
document.getElementById('seedDice').onclick = () => { document.getElementById('seedIn').value = randomSeed(); };
document.getElementById('resetProg').onclick = () => { save.data.stars = {}; save.write(); ui.toast('Stars reset.'); };
document.getElementById('expStart').onclick = () => {
  const seed = (document.getElementById('seedIn').value || '').trim() || randomSeed();
  document.getElementById('seedIn').value = seed;
  startLevel({ type: 'expedition', params: { ...save.data.exp, seed } });
};

ui.on('pause', () => { if (!game.running) return; game.paused = true; input.reset(); ui.show('scrPause'); });
document.getElementById('pResume').onclick = () => { game.paused = false; ui.showHud(); };
document.getElementById('pRestart').onclick = () => startLevel(current);
document.getElementById('pQuit').onclick = () => toMenu(current?.type === 'tutorial' ? 'scrTutorials' : current?.type === 'campaign' ? 'scrCampaign' : 'scrTitle');

ui.on('stuck', () => { game.paused = true; input.reset(); });
document.getElementById('sRestart').onclick = () => startLevel(current);
document.getElementById('sKeep').onclick = () => { game.paused = false; ui.showHud(); };
document.getElementById('sQuit').onclick = () => toMenu('scrTitle');

ui.on('dash', () => game.tryDash());
ui.on('result', (r) => {
  input.enabled = false;
  if ((current?.type === 'tutorial' || current?.type === 'campaign') && r.win) {
    const id = current.type === 'tutorial' ? TUTORIALS[current.idx].id : campaignId(current.n);
    save.data.stars[id] = Math.max(save.data.stars[id] || 0, r.stars);
    save.write();
  }
});
// result buttons
const origShowResult = ui.showResult.bind(ui);
ui.showResult = (r) => {
  if (current?.type === 'tutorial') {
    const last = current.idx >= TUTORIALS.length - 1;
    r.nextLabel = last ? 'Start the campaign' : 'Next level';
  } else if (current?.type === 'campaign') {
    const next = CAMPAIGN.find((c) => c.n === current.n + 1);
    r.nextLabel = next ? (r.win || campaignOpen(next.n) ? 'Next level' : 'Campaign') : 'Campaign';
  } else r.nextLabel = 'New map';
  origShowResult(r);
};
document.getElementById('rNext').onclick = () => {
  if (current?.type === 'tutorial') {
    if (current.idx < TUTORIALS.length - 1) startLevel({ type: 'tutorial', idx: current.idx + 1 });
    else toMenu('scrCampaign');
  } else if (current?.type === 'campaign') {
    const next = CAMPAIGN.find((c) => c.n === current.n + 1);
    if (next && campaignOpen(next.n)) startLevel({ type: 'campaign', n: next.n }); else toMenu('scrCampaign');
  } else {
    const seed = randomSeed();
    document.getElementById('seedIn').value = seed;
    startLevel({ type: 'expedition', params: { ...current.params, seed } });
  }
};
document.getElementById('rRetry').onclick = () => startLevel(current);
const menuFor = () => (current?.type === 'tutorial' ? 'scrTutorials' : current?.type === 'campaign' ? 'scrCampaign' : 'scrTitle');
document.getElementById('rMenu').onclick = () => toMenu(menuFor());

// audio can only start after a tap or key press; then the menu music begins
const startAudio = () => { initAudio(); setMusic(save.data.settings.music !== false); if (!game.running) playMusic('menu'); };
addEventListener('pointerdown', startAudio, { capture: true });
addEventListener('keydown', startAudio, { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.running && !game.paused) ui.pause(); });

// ---- automatic graphics quality --------------------------------------------
// Skips the first 3 s of play (loading hitches), then judges 8 s by the MEDIAN
// frame time, so one stutter can't push a fast device to low quality.
const autoQ = { decided: save.data.settings.quality !== 'auto', warm: 0, dts: [] };
function watchFps(dt) {
  if (autoQ.decided || !game.running || game.paused) return;
  if ((autoQ.warm += dt) < 3) return;
  autoQ.dts.push(dt);
  if (autoQ.dts.reduce((a, b) => a + b, 0) >= 8) {
    const sorted = autoQ.dts.slice().sort((a, b) => a - b), fps = 1 / sorted[Math.floor(sorted.length / 2)];
    if (fps < 40 && quality === 'high') { applyQuality('low'); ui.toast('Switched to faster graphics. You can change this in Settings.'); }
    autoQ.decided = true;
  }
}

// ---- loop -------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game.scene) {
    game.update(dt);
    game.render();
    watchFps(dt);
  }
  requestAnimationFrame(frame);
}

// debug hooks for testing
window.__bhs = {
  game, startLevel, THREE, setStyle,
  grow(r) { game.player.r = r; },
  tp(x, z) { game.player.x = x; game.player.z = z; },
};

document.getElementById('loading').remove();
ui.show('scrTitle');
requestAnimationFrame(frame);
