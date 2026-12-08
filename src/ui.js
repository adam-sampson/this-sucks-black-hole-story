// DOM overlay: HUD, toasts, tips, menus and dialogs.
const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.toastsEl = $('toasts');
    this.handlers = {};
    this.lastHud = {};
    this.screens = ['scrTitle', 'scrTutorials', 'scrCampaign', 'scrExpedition', 'scrSettings', 'scrPause', 'scrStuck', 'scrResult'];
    $('tipOk').onclick = () => { this.hideTip(); this.tipDismiss?.(); };
    $('pauseBtn').onclick = () => this.pause();
    $('dashBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.handlers.dash?.(); });
    document.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => this.show('scrTitle')));
  }
  on(name, fn) { this.handlers[name] = fn; }

  show(id) {
    for (const s of this.screens) $(s).classList.toggle('hidden', s !== id);
    $('hud').classList.toggle('hidden', !!id && id !== 'scrPause' && id !== 'scrStuck' && id !== 'scrResult');
  }
  showHud() { for (const s of this.screens) $(s).classList.add('hidden'); $('hud').classList.remove('hidden'); }
  hideAll() { for (const s of this.screens) $(s).classList.add('hidden'); }

  // edge arrows: [{x, y, a (radians), t: 'goal'|'switch'|'danger'|'prey'}]
  setPointers(list) {
    const host = $('ptrs'); if (!host) return;
    this.ptrPool = this.ptrPool || [];
    while (this.ptrPool.length < list.length) { const d = document.createElement('div'); d.className = 'ptr'; d.innerHTML = '<i></i><b></b>'; host.appendChild(d); this.ptrPool.push(d); }
    const icons = { goal: '★', switch: '⏻', danger: '!', prey: '◎', rival: '●' };
    this.ptrPool.forEach((d, i) => {
      const p = list[i];
      if (!p) { if (d.style.display !== 'none') d.style.display = 'none'; return; }
      d.style.display = '';
      d.className = `ptr ${p.t}`;
      d.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      d.firstChild.style.transform = `rotate(${p.a.toFixed(3)}rad)`;
      if (d.lastChild.textContent !== icons[p.t]) d.lastChild.textContent = icons[p.t];
    });
  }
  clearPointers() { this.setPointers([]); }
  setGoal(text) { $('goalText').textContent = text; }
  setDashVisible(v) { $('dashBtn').classList.toggle('hidden', !v); }
  setHud(h) {
    const L = this.lastHud;
    const pct = `${Math.round(h.prog * 100)}%`;
    if (L.pct !== pct) { $('goalBar').style.width = pct; L.pct = pct; }
    if (L.label !== h.progLabel) { $('goalLabel').textContent = h.progLabel; L.label = h.progLabel; }
    const t = Math.floor(h.time), ts = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (L.ts !== ts) { $('timer').textContent = ts; L.ts = ts; }
    const size = `${h.size < 10 ? h.size.toFixed(1) : Math.round(h.size)} m`;
    if (L.size !== size) { $('sizeVal').textContent = size; L.size = size; }
    if (L.pull !== h.pull) { $('pullVal').textContent = h.pull; L.pull = h.pull; }
    if (h.next !== undefined && L.next !== h.next) { $('nextVal').textContent = h.next || 'Everything!'; L.next = h.next; }
    const np = `${Math.round((h.nextP ?? 1) * 100)}%`;
    if (L.np !== np) { $('nextBar').style.width = np; L.np = np; }
    const dash = Math.round(h.dash * 100);
    if (L.dash !== dash) { const b = $('dashBtn'); b.style.setProperty('--c', `${dash}%`); b.classList.toggle('ready', dash >= 100); L.dash = dash; }
  }

  toast(text, style = '') {
    const el = document.createElement('div');
    el.className = `toast glass ${style}`;
    el.textContent = text;
    this.toastsEl.appendChild(el);
    while (this.toastsEl.children.length > 3) this.toastsEl.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 2600);
  }
  clearToasts() { this.toastsEl.innerHTML = ''; }

  // sticky tips stay until the game says they're done (tipDone) or you tap Got it
  tip(text, opt = {}) {
    $('tipText').textContent = text;
    $('tip').classList.remove('hidden', 'done');
    clearTimeout(this.tipTimer);
    this.tipDismiss = opt.onDismiss || null;
    if (!opt.sticky) this.tipTimer = setTimeout(() => this.hideTip(), 9000);
    $('gesture').classList.toggle('hidden', !opt.gesture);
    $('gesture').classList.toggle('keys', !matchMedia('(pointer: coarse)').matches);
  }
  tipDone() { // a tick, then it slides away
    $('tip').classList.add('done'); $('gesture').classList.add('hidden');
    clearTimeout(this.tipTimer); this.tipTimer = setTimeout(() => this.hideTip(), 1100);
  }
  hideTip() { $('tip').classList.add('hidden'); $('gesture').classList.add('hidden'); }
  pulseHud(which) {
    const el = which === 'next' ? $('nextBox') : document.querySelector('.goalbox');
    if (!el || el.classList.contains('pulse')) return;
    el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 7000);
  }

  pause() { this.handlers.pause?.(); }
  showStuck(text) { $('stuckText').textContent = text; this.show('scrStuck'); $('hud').classList.remove('hidden'); this.handlers.stuck?.(); }

  showResult(r) {
    $('resTitle').textContent = r.title;
    $('resStars').innerHTML = r.win ? [1, 2, 3].map((i) => `<span class="${i <= r.stars ? '' : 'off'}">★</span>`).join('') : '<span class="off">★★★</span>';
    $('resLine').textContent = r.line;
    $('resCreative').classList.toggle('hidden', !r.creative);
    const t = Math.floor(r.time);
    $('resTime').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    $('resEaten').textContent = `${Math.round(r.eaten * 100)}%`;
    $('resSize').textContent = r.size ? `${r.size.toFixed(1)} m` : '–';
    $('rNext').classList.toggle('hidden', !r.win || !!r.noNext);
    $('rNext').textContent = r.nextLabel || 'Next';
    this.hideTip();
    this.show('scrResult');
    this.handlers.result?.(r);
  }

  chips(elId, options, value, onPick) {
    const el = $(elId);
    el.innerHTML = '';
    for (const [val, label] of options) {
      const b = document.createElement('button');
      b.className = `chip${val === value ? ' on' : ''}`;
      b.textContent = label;
      b.onclick = () => { onPick(val); this.chips(elId, options, val, onPick); };
      el.appendChild(b);
    }
  }
}
