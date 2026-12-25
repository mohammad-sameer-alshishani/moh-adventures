import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createEarth } from './world/earth.js';
import { createRide } from './world/ride.js';
import { UI } from './ui/ui.js';
import { store, loadEntries, resolveMedia } from './ui/store.js';
import { lines } from './ui/track.js';
import { inApp, onShared, takeShared } from './ui/app.js';
import { loadKey } from './ui/github.js';
import '@fontsource/rakkas/arabic-400.css'; import '@fontsource/rakkas/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css'; import '@fontsource/ibm-plex-sans-arabic/latin-400.css'; import '@fontsource/ibm-plex-sans-arabic/arabic-600.css'; import '@fontsource/ibm-plex-sans-arabic/latin-600.css';
import './style.css';

const BASE = import.meta.env.BASE_URL, canvas = document.getElementById('c'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820, quality = !phone;
const input = { throttle: 0, kick: 0, lx: 0, ly: 0 }, wait = ms => new Promise(r => setTimeout(r, ms));
let beasts = [], mode = 'earth', earth, ride, entry = null, busy = false, down = null, moved = 0, white = 0, whiteTo = 0, sepia = 0;

const ui = new UI({ open: go, home, jump: k => { ride.jump(k); }, hold: v => { ride.st.hold = v; }, board: i => i < 0 ? null : beasts[i], closed: () => { if (ride) ride.st.hold = false; if (mode === 'earth') setHash(''); }, gas: v => { input.throttle = v; }, calm, onEntries: () => earth?.setPins(store.entries.filter(e => e.lat != null)) });

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { ui.fail('متصفحك ما قدر يشغل الـ 3D. جرب Chrome أو Edge، وتأكد إن تسريع الهاردوير شغال.'); throw Error('no webgl'); }
const camera = new THREE.PerspectiveCamera(42, 1, .25, 7000);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 2 : 4 }));
const rp = new RenderPass(new THREE.Scene(), camera), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .6, 1);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, white: { value: 0 }, sepia: { value: 0 }, wc: { value: new THREE.Color('#eef2f6').convertLinearToSRGB() } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tDiffuse; uniform float t,white,sepia; uniform vec3 wc; varying vec2 u; void main(){ vec3 c=texture2D(tDiffuse,u).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l)*vec3(1.09,.97,.8)+vec3(.035,.02,.0),sepia*.62); vec2 p=u-.5; c*=1.-dot(p,p)*(.42+sepia*.5); float g=fract(sin(dot(u*vec2(1213.,917.)+fract(t),vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*(.014+sepia*.035); gl_FragColor=vec4(mix(c,wc,white),1.); }' });
[rp, bloom, new OutputPass(), grade].forEach(p => composer.addPass(p));

const maxDpr = Math.min(devicePixelRatio || 1, phone ? 1.6 : 2); let dpr = maxDpr;
function size() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h); }
addEventListener('resize', size);

if (inApp) window.mohBack = () => ui.back(mode === 'ride');
let up; const awakeEarth = new Promise(r => { up = r; });
async function start() {
  let n = 0; const step = () => ui.progress(++n / 11); size();
  await loadEntries(BASE); step(); if (inApp) { onShared(l => ui.shared(l)); await loadKey().catch(e => console.warn('key', e)); takeShared().then(l => l && ui.shared(l)).catch(console.warn); } earth = await createEarth(renderer, BASE, step); earth.setPins(store.entries.filter(e => e.lat != null)); rp.scene = earth.scene; step();
  await document.fonts.load('48px Rakkas', 'مغامرات').catch(() => {}); ui.ready(); loop(); up(); const e = fromHash(); if (e) { await wait(calm ? 0 : 900); go(e, false); }
}
const rideReady = road => ride ? ride.route(road) : (rideReady.p ??= createRide(renderer, quality, BASE, () => {}, store.bike, road, store.colour).then(r => ride = r).catch(e => { rideReady.p = null; throw e; }));

const setHash = (id, push) => { const u = location.pathname + location.search + (id ? '#' + id : ''); if (location.hash.slice(1) !== id) history[push ? 'pushState' : 'replaceState'](null, '', u); };
const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)); if (!id) return null; const e = store.entries.find(e => e.id === id); if (!e) { ui.toast('هالرابط لرحلة مش موجودة. يمكن انحذفت.', true); setHash(''); } return e; };
addEventListener('popstate', () => { if (!earth || busy) return; document.querySelectorAll('dialog[open]:not(.studio)').forEach(d => d.close()); const e = fromHash(); if (e) { if (e !== entry) go(e, false); } else if (mode === 'ride') home(false); });
async function go(e, push = true, to) {
  await awakeEarth; if (busy) return; if (e.type === 'creature') { if (mode === 'earth') setHash(e.id, false); return ui.creature(e); } setHash(e.id, push && mode === 'earth');
  busy = true; const back = mode === 'ride'; ui.enter(e); let slow; const real = lines(e.track); if (!back) earth.dive(e, real); whiteTo = 0; await wait(calm ? 0 : back ? 0 : real.length ? 3500 : 1500); whiteTo = 1; await wait(calm ? 80 : 750);
  slow = setTimeout(() => ui.wait(true), 500);
  try { await rideReady(e.road); beasts = store.entries.filter(x => x.type === 'creature' && x.ride === e.id).slice(0, 9); ride.load(e, resolveMedia, beasts); entry = e; mode = 'ride'; rp.scene = ride.scene; await renderer.compileAsync(ride.scene, camera); } catch (err) { console.error(err); clearTimeout(slow); ui.wait(false); whiteTo = 0; busy = false; mode = 'earth'; setHash(''); rp.scene = earth.scene; earth.reset(); ui.home(); return ui.toast('ما قدرنا نحمل المكان. تأكد من النت وجرب مرة ثانية.', true); }
  clearTimeout(slow); ui.wait(false); sepia = e.type === 'memory' ? 1 : 0; input.lx = input.ly = 0; await wait(120); whiteTo = 0; ui.riding(e); if (to) { ride.jump(to); ui.setCruise(true); } busy = false; warm = 0;
}
async function home(clear = true) { if (busy || mode === 'earth') return; if (clear) setHash(''); busy = true; ui.leave(); whiteTo = 1; await wait(calm ? 60 : 480); ride.stop(); mode = 'earth'; entry = null; sepia = 0; earth.reset(); rp.scene = earth.scene; whiteTo = 0; ui.home(); busy = false; warm = 0; }

canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!down) { if (mode === 'ride' && e.pointerType === 'mouse') { canvas.style.cursor = ride.pick(ndc(e), camera) >= 0 || ride.pickBoard(ndc(e), camera) >= 0 ? 'pointer' : ''; } return; }
  const dx = e.clientX - down.x, dy = e.clientY - down.y; down = { x: e.clientX, y: e.clientY }; moved += Math.abs(dx) + Math.abs(dy);
  if (mode === 'earth') earth.drag(dx, dy); else { input.lx = clamp(input.lx - dx * .0032, -1.6, 1.6); input.ly = clamp(input.ly - dy * .003, -1, 1); }
});
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ndc = e => new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
canvas.addEventListener('pointerup', e => { if (down && moved < 8 && mode === 'ride' && !busy) { const i = ride.pick(ndc(e), camera); if (i >= 0) ui.view(entry.media, i); else { const b = ride.pickBoard(ndc(e), camera); if (b >= 0) { ride.st.hold = true; ui.creature(beasts[b]); } } } down = null; });
canvas.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'earth') earth.zoom(e.deltaY); else if (!busy) input.kick += clamp(e.deltaY, -120, 120) * .03; }, { passive: false });
const held = new Set(); const gas = () => { input.throttle = (held.has('u') ? 1 : 0) - (held.has('d') ? 1 : 0); }; const MAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
addEventListener('keydown', e => { if (ui.modal() || mode !== 'ride' || e.target.closest?.('input,textarea,select')) return; const k = MAP[e.code]; if (k) { e.preventDefault(); held.add(k); gas(); } if (e.key === 'Escape') home(); });
addEventListener('keyup', e => { if (MAP[e.code] && held.delete(MAP[e.code])) gas(); }); addEventListener('blur', () => { held.clear(); gas(); });

const clock = new THREE.Clock(); let resized = false, T = 0, warm = 0, ups = 0; const times = [];
function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, .05); if (document.hidden || ui.adding) return; T += dt; // the phone's whole strength goes to preparing the photos if (resized) { resized = false; size(); } // before drawing, or the screen flashes black
  white += (whiteTo - white) * (calm ? 1 : 1 - Math.exp(-dt * (whiteTo ? 6 : 2.4))); grade.uniforms.white.value = white < .004 ? 0 : white; grade.uniforms.t.value = calm ? 0 : T; grade.uniforms.sepia.value = sepia;
  if (mode === 'earth') { earth.update(dt, T, camera, !!down, calm); renderer.toneMappingExposure = 1; bloom.strength = .32; ui.pins(earth.pins().map(p => earth.project(p, camera, innerWidth, innerHeight))); }
  else { if (!down && ride.st.v > 3) { input.lx *= Math.exp(-dt * 1.2); input.ly *= Math.exp(-dt * 1.2); } if (ui.modal()) input.throttle = 0; else if (ui.cruise) { if (held.has('d')) { ui.setCruise(false); input.throttle = -1; } else input.throttle = 1; } ride.update(dt, T, camera, input, calm); renderer.toneMappingExposure = ride.st.exposure; bloom.strength = .22; ui.hud(ride.st, ride.inTunnel()); }
  composer.render(dt);
  if (++warm > 50) { times.push(raw); if (times.length === 50) { const f = times.sort((a, b) => a - b)[25], low = Math.min(maxDpr, .9); times.length = 0; if (f > .025 && dpr > low) { dpr = Math.max(low, dpr * .86); resized = true; } else if (f < .0125 && dpr < maxDpr && ups < 3) { ups++; dpr = Math.min(maxDpr, dpr * 1.12); resized = true; } } }
}
const loop = () => renderer.setAnimationLoop(frame);
start().catch(e => { console.error(e); ui.fail('ما قدرنا نحمل الموقع. تأكد من النت وحدّث الصفحة.'); });
if (import.meta.env.DEV) window.__moh = { go, home, ui, store, get ride() { return ride; }, get earth() { return earth; }, camera, renderer, get dpr() { return dpr; }, frame, grade, shot(w, h) { const o = dpr; dpr = 1; camera.aspect = w / h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); composer.setPixelRatio(1); composer.setSize(w, h); ride.update(0.0001, T, camera, input, calm); composer.render(0); const u = canvas.toDataURL('image/webp', .9); dpr = o; size(); return u; } };
