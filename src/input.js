// Controls: keyboard (WASD/arrows, Space dash), mouse (hold to steer toward
// the cursor), touch (drag anywhere for a floating joystick).
import * as THREE from 'three';

export class Input {
  constructor(canvas, joyEl, knobEl) {
    this.canvas = canvas; this.joyEl = joyEl; this.knobEl = knobEl;
    this.keys = new Set();
    this.dashQueued = false;
    this.pauseQueued = false;
    this.touch = null;        // {id, ox, oy, x, y}
    this.mouse = null;        // {x, y}
    this.usedTouch = false;
    this.enabled = false;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.tmp = new THREE.Vector3();

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ' || k === 'shift') { this.dashQueued = true; e.preventDefault(); }
      if (k === 'escape' || k === 'p') this.pauseQueued = true;
      if (k.startsWith('arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => { this.keys.clear(); this.touch = null; this.mouse = null; this.hideJoy(); });

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic or lost pointer */ }
      if (e.pointerType === 'mouse') {
        if (e.button === 2) { this.dashQueued = true; return; }
        this.mouse = { x: e.clientX, y: e.clientY };
      } else {
        this.usedTouch = true;
        document.body.classList.add('touch');
        if (!this.touch) {
          this.touch = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
          this.showJoy();
        }
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.mouse && e.pointerType === 'mouse') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; }
      if (this.touch && e.pointerId === this.touch.id) { this.touch.x = e.clientX; this.touch.y = e.clientY; this.updateJoy(); }
    });
    const end = (e) => {
      if (e.pointerType === 'mouse') this.mouse = null;
      if (this.touch && e.pointerId === this.touch.id) { this.touch = null; this.hideJoy(); }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  showJoy() {
    const t = this.touch;
    this.joyEl.style.display = 'block';
    this.joyEl.style.left = `${t.ox}px`; this.joyEl.style.top = `${t.oy}px`;
    this.knobEl.style.transform = 'translate(-50%,-50%)';
  }
  updateJoy() {
    const t = this.touch;
    let dx = t.x - t.ox, dy = t.y - t.oy;
    const m = Math.hypot(dx, dy), max = 46;
    if (m > max) { dx = (dx / m) * max; dy = (dy / m) * max; }
    this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  hideJoy() { this.joyEl.style.display = 'none'; }

  // Returns a world-space direction {x, z} with length 0..1.
  move(camera, px, pz) {
    let x = 0, z = 0;
    const K = this.keys;
    if (K.has('w') || K.has('arrowup')) z -= 1;
    if (K.has('s') || K.has('arrowdown')) z += 1;
    if (K.has('a') || K.has('arrowleft')) x -= 1;
    if (K.has('d') || K.has('arrowright')) x += 1;
    if (x || z) { const m = Math.hypot(x, z); return { x: x / m, z: z / m }; }
    if (this.touch) {
      const dx = this.touch.x - this.touch.ox, dy = this.touch.y - this.touch.oy;
      const m = Math.hypot(dx, dy);
      if (m < 6) return { x: 0, z: 0 };
      const mag = Math.min(1, m / 46);
      return { x: (dx / m) * mag, z: (dy / m) * mag };
    }
    if (this.mouse) {
      const rect = this.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((this.mouse.x - rect.left) / rect.width) * 2 - 1, -((this.mouse.y - rect.top) / rect.height) * 2 + 1);
      this.ray.setFromCamera(ndc, camera);
      if (this.ray.ray.intersectPlane(this.plane, this.tmp)) {
        const dx = this.tmp.x - px, dz = this.tmp.z - pz;
        const m = Math.hypot(dx, dz);
        if (m < 0.3) return { x: 0, z: 0 };
        const mag = Math.min(1, m / 3);
        return { x: (dx / m) * mag, z: (dz / m) * mag };
      }
    }
    return { x: 0, z: 0 };
  }
  takeDash() { const d = this.dashQueued; this.dashQueued = false; return d; }
  takePause() { const p = this.pauseQueued; this.pauseQueued = false; return p; }
  reset() { this.keys.clear(); this.touch = null; this.mouse = null; this.dashQueued = false; this.pauseQueued = false; this.hideJoy(); }
}
