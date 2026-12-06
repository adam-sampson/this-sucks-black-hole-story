// Object gallery: every model in every theme, rendered alone and labelled,
// so unclear shapes are easy to spot. Built to dist/gallery.html.
import * as THREE from 'three';
import { THEMES, THEME_IDS, sharedKinds, TIER_WEIGHT } from './themes.js';
import { partGeometry } from './renderkit.js';
import { fitROf } from './gen.js';
import { CFG } from './config.js';

const SIZE = 240;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE); renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a7a, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(3, 6, 4); scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const cam = new THREE.PerspectiveCamera(32, 1, 0.01, 500);

function shoot(kind) {
  const g = new THREE.Group();
  for (const part of kind.parts) {
    const col = part.c === '$' ? (kind.colors || [0xcccccc])[0] : part.c;
    g.add(new THREE.Mesh(partGeometry(part), new THREE.MeshStandardMaterial({ color: col, flatShading: true, roughness: 0.75, emissive: part.e ? col : 0, emissiveIntensity: part.e ? 0.6 : 0, side: THREE.DoubleSide })));
  }
  scene.add(g);
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const rad = Math.max(s.x, s.y, s.z) * 0.62 + 0.01;
  ground.scale.setScalar(rad * 2.2); ground.position.set(c.x, 0, c.z);
  const d = rad / Math.sin((cam.fov * Math.PI) / 360);
  cam.position.set(c.x + d * 0.45, c.y + d * 0.62, c.z + d * 0.65); cam.lookAt(c);
  scene.background = new THREE.Color(0xf4f1ea);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(g); g.traverse((m) => m.material?.dispose());
  return url;
}

const tabs = document.getElementById('tabs'), grid = document.getElementById('grid'), count = document.getElementById('count');
const cache = {};
function show(tid) {
  const T = THEMES[tid];
  for (const b of tabs.children) b.classList.toggle('on', b.dataset.t === tid);
  const kinds = [...T.kinds, T.landmark, ...sharedKinds(T)].filter(Boolean).sort((a, b) => fitROf(a) - fitROf(b));
  grid.innerHTML = '';
  count.textContent = `${kinds.length} objects · sorted by the size you need to swallow them`;
  for (const k of kinds) {
    const key = `${tid}:${k.id}`;
    cache[key] ||= shoot(k);
    const fit = fitROf(k), needs = k.wall ? 'Never: anti-gravity barrier' : k.id === 'pylon' ? 'Swallow once the barrier is off' : `Swallow at ${((fit / CFG.fitRatio) * 2).toFixed(1)} m`;
    const el = document.createElement('figure');
    el.innerHTML = `<img alt="" src="${cache[key]}"><figcaption><b>${k.name}</b><span>Tier ${Math.min(k.tier, 5)}${k.scatter === false ? ' · scenes only' : ''}${k.mobile ? ' · moves' : ''}</span><span>${needs}</span></figcaption>`;
    el.querySelector('img').alt = k.name;
    grid.appendChild(el);
  }
}
for (const tid of THEME_IDS) {
  const b = document.createElement('button'); b.textContent = THEMES[tid].name; b.dataset.t = tid;
  b.onclick = () => { location.hash = tid; }; tabs.appendChild(b);
}
const route = () => show(THEME_IDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : THEME_IDS[0]);
addEventListener('hashchange', route);
route();
