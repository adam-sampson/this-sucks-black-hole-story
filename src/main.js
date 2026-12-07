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
import { TUTORIALS, buildTutorial, buildExpedition } from './levels.js';
import { randomSeed } from './rng.js';
import { initAudio, setSound } from './audio.js';
import { THEMES, THEME_IDS } from './themes.js';
import { GOALS, GOAL_IDS } from './gen.js';
import { setStyle } from './style.js';

// ---- save data (safe if storage is blocked) --------------------------------
const SAVE_KEY = 'bhs-save-v1';
const save = (() => {
  let data = { stars: {}, settings: { quality: 'auto', sound: true }, exp: { theme: 'random', goal: 'random', size: 'medium' } };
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
let current = null; // { type: 'tutorial', idx } | { type: 'expedition', params }
function startLevel(spec) {
  current = spec;
  ui.clearToasts(); ui.hideTip();
  const level = spec.type === 'tutorial' ? buildTutorial(TUTORIALS[spec.idx]) : buildExpedition(spec.params);
  game.load(level);
  input.enabled = true;
  ui.showHud();
  ui.toast(level.name, '');
  window.__bhs.level = level;
}
function toMenu(id = 'scrTitle') {
  game.running = false;
  input.enabled = false;
  input.reset();
  if (id === 'scrTutorials') renderTutorials();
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
  ui.chips('chDiff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], st.difficulty || 'normal', (v) => { st.difficulty = v; save.write(); game.difficulty = v; });
}

document.getElementById('goTutorial').onclick = () => toMenu('scrTutorials');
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
document.getElementById('pQuit').onclick = () => toMenu(current?.type === 'tutorial' ? 'scrTutorials' : 'scrTitle');

ui.on('stuck', () => { game.paused = true; input.reset(); });
document.getElementById('sRestart').onclick = () => startLevel(current);
document.getElementById('sKeep').onclick = () => { game.paused = false; ui.showHud(); };
document.getElementById('sQuit').onclick = () => toMenu('scrTitle');

ui.on('dash', () => game.tryDash());
ui.on('result', (r) => {
  input.enabled = false;
  if (current?.type === 'tutorial' && r.win) {
    const id = TUTORIALS[current.idx].id;
    save.data.stars[id] = Math.max(save.data.stars[id] || 0, r.stars);
    save.write();
  }
});
// result buttons
const origShowResult = ui.showResult.bind(ui);
ui.showResult = (r) => {
  if (current?.type === 'tutorial') {
    const last = current.idx >= TUTORIALS.length - 1;
    r.nextLabel = last ? 'Try Expedition' : 'Next level';
  } else r.nextLabel = 'New map';
  origShowResult(r);
};
document.getElementById('rNext').onclick = () => {
  if (current?.type === 'tutorial') {
    if (current.idx < TUTORIALS.length - 1) startLevel({ type: 'tutorial', idx: current.idx + 1 });
    else { renderExpedition(); toMenu('scrExpedition'); }
  } else {
    const seed = randomSeed();
    document.getElementById('seedIn').value = seed;
    startLevel({ type: 'expedition', params: { ...current.params, seed } });
  }
};
document.getElementById('rRetry').onclick = () => startLevel(current);
document.getElementById('rMenu').onclick = () => toMenu(current?.type === 'tutorial' ? 'scrTutorials' : 'scrTitle');

addEventListener('pointerdown', initAudio, { capture: true });
addEventListener('keydown', initAudio, { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.running && !game.paused) ui.pause(); });

// ---- automatic graphics quality --------------------------------------------
const autoQ = { decided: save.data.settings.quality !== 'auto', frames: 0, time: 0 };
function watchFps(dt) {
  if (autoQ.decided || !game.running || game.paused) return;
  autoQ.frames++; autoQ.time += dt;
  if (autoQ.time >= 4) {
    const fps = autoQ.frames / autoQ.time;
    autoQ.frames = 0; autoQ.time = 0;
    if (fps < 40 && quality === 'high') { applyQuality('low'); ui.toast('Switched to faster graphics.'); }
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
