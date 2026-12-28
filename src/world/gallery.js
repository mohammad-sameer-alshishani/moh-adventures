import * as THREE from 'three';
import { at, T0, T1 } from './path.js';
import { countOf, day } from '../ui/store.js';
import { PICS } from './land.js';
// The photo tunnel: a lit gate with its name on it, the story on the first wall, then every photo, big and lit.
const MAXN = 40, AMBER = '#ffb443', DARK = '#15110d';
const text = (g, t, x, y, size, max, font = 'Rakkas,serif', weight = 400) => { do g.font = `${weight} ${size}px ${font}`; while (g.measureText(t).width > max && (size -= 4) > 20); g.fillText(t, x, y, max); return size; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; return [c, g]; };
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const panel = (g, w, h) => { g.fillStyle = DARK; g.fillRect(0, 0, w, h); g.strokeStyle = AMBER; g.lineWidth = h * .018; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); };
function gateSign(e) { const [c, g] = canvas(1536, 420); panel(g, 1536, 420); g.fillStyle = AMBER; text(g, 'نفق الصور', 768, 165, 210, 1400); g.fillStyle = '#fff6e6'; text(g, `${countOf(e.media)} من ${e.title}`, 768, 325, 82, 1360, '"IBM Plex Sans Arabic"', 600); return texture(c); }
function roadSign(e) { const [c, g] = canvas(768, 640); panel(g, 768, 640); g.fillStyle = AMBER; text(g, 'نفق الصور', 384, 175, 170, 660); g.fillStyle = '#fff6e6'; text(g, countOf(e.media), 384, 345, 92, 640, '"IBM Plex Sans Arabic"', 600); text(g, 'بعد 100 متر', 384, 490, 76, 640, '"IBM Plex Sans Arabic"', 600); return texture(c); }
function play(caption) { const [c, g] = canvas(1024, 576); g.fillStyle = '#16181a'; g.fillRect(0, 0, 1024, 576); g.fillStyle = AMBER; g.beginPath(); g.arc(512, 250, 88, 0, 7); g.fill(); g.fillStyle = '#16181a'; g.beginPath(); g.moveTo(486, 205); g.lineTo(560, 250); g.lineTo(486, 295); g.fill(); g.fillStyle = '#fff6e6'; text(g, caption, 512, 430, 46, 860, '"IBM Plex Sans Arabic"', 600); return texture(c); }
function storyWall(e) {
  const W = 1500, H = 1000, [c, g] = canvas(W, H); panel(g, W, H); g.fillStyle = AMBER; const z = text(g, e.title, W / 2, 190, 190, W * .86); const meta = [e.place, day(e.date)].filter(Boolean).join('، '); g.fillStyle = '#d9d3c8'; if (meta) text(g, meta, W / 2, 210 + z * .72, 58, W * .84, '"IBM Plex Sans Arabic"');
  g.fillStyle = '#fff6e6'; g.font = '600 74px "IBM Plex Sans Arabic"'; const lines = []; let l = ''; for (const w of (e.story || '').split(/\n\s*\n/)[0].split(/\s+/).filter(Boolean)) { if (g.measureText(l + ' ' + w).width > W * .82 && l) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) lines.push(l);
  if (lines.length > 4) { lines.length = 4; lines[3] += '…'; } lines.forEach((t, i) => g.fillText(t, W / 2, 690 + (i - (lines.length - 1) / 2) * 116 + 20, W * .86)); return texture(c);
}

// The scene is graded like a film. These undo that for the photos, so what comes out on the screen is the photo itself, with its own colours.
const IN = new THREE.Matrix3().set(.59719, .35458, .04823, .076, .90834, .01566, .0284, .13383, .83777).invert(), OUT = new THREE.Matrix3().set(1.60475, -.53108, -.07367, -.10208, 1.10813, -.00605, -.00327, -.07276, 1.07602).invert();
const TRUE = 'uniform sampler2D map; uniform float ex; uniform mat3 mi,mo; varying vec2 u; void main(){ vec3 y=clamp(mo*(texture2D(map,u).rgb*.93+.002),0.,.955),A=1.-.983729*y,B=.0245786-.432951*y,C=-.000090537-.238081*y; gl_FragColor=vec4(max(mi*((-B+sqrt(max(B*B-4.*A*C,0.)))/(2.*A)),0.)*.6/ex,1.); }';
const SIDE = 4.36, HAND = 2.35; // the wall, and how far out of the rider's path the middle of a photo hangs
export function makeGallery(big = 2400, exposure = () => 1) {
  const group = new THREE.Group(), steel = new THREE.MeshBasicMaterial({ color: '#0d0c0b' }), wash = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 5.2, 3.2) }), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.5, 1.1) }), ball = new THREE.SphereGeometry(.085, 10, 8), unit = new THREE.BoxGeometry(1, 1, 1);
  const glow = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: .3 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float k; varying vec2 u; void main(){ vec2 a=1.-smoothstep(.1,1.,abs(u)); gl_FragColor=vec4(vec3(1.,.72,.42)*a.x*a.y*k,1.); }' });
  const mount = new THREE.MeshBasicMaterial({ color: new THREE.Color(.62, .6, .56) }), dim = new THREE.DataTexture(new Uint8Array([30, 25, 20, 255]), 1, 1); dim.needsUpdate = true; const real = () => new THREE.ShaderMaterial({ uniforms: { map: { value: dim }, ex: { value: 1 }, mi: { value: IN }, mo: { value: OUT } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: TRUE });
  let frames = [], extra = [], walls = [], o = {};
  const own = m => { extra.push(m); return m; }, box = (w, h, d, m = steel) => { const b = new THREE.Mesh(unit, m); b.scale.set(w, h, d); return b; };
  function clear() { frames.forEach(f => { f.dead = true; f.video?.pause(); f.video?.removeAttribute('src'); f.tex?.dispose(); f.full?.dispose(); f.pic.material.dispose(); f.pic.geometry.dispose(); }); walls = []; extra.forEach(m => { m.material.map?.dispose(); if (m.material !== glow) m.material.dispose(); m.geometry.dispose(); }); frames = []; extra = []; group.traverse(m => { if (m.isInstancedMesh) m.dispose(); }); group.clear(); }
  const sign = (w, h, tex, k = 1.5) => own(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(k, k, k) })));
  // One lit panel on the wall. It hangs on a hinge: it faces the rider who is coming, and folds back to let the bike pass.
  function wall(s, side, w, h, pic) {
    at(s, o); const g = new THREE.Group(), back = own(new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, h * 1.6), glow)), pool = own(new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, 4.6), glow)), bar = box(w * .7, .06, .1, wash), mat = box(w + .2, h + .2, .05, mount), edge = box(w + .36, h + .36, .1);
    pic.position.z = .062; mat.position.z = .032; back.position.z = -.07; bar.position.set(0, h / 2 + .36, .36); pool.rotation.x = -Math.PI / 2; pool.position.set(0, -h / 2 - .83, 1.6); g.add(back, edge, mat, pic, bar, pool);
    const q = { s, side, w, h, pic, g, x: o.x, y: o.y + .92 + h / 2, z: o.z, tx: o.tx, tz: o.tz }; walls.push(q); group.add(g); turn(q, 60); return q;
  }
  function turn(q, d) { const k = Math.max(0, d), a = Math.min(1.02, Math.max(.16, Math.atan2(k, HAND) * .8)); if (Math.abs(a - (q.a ?? 9)) < .002) return; q.a = a; const u = q.side * (SIDE - Math.sin(a) * q.w / 2), S = Math.sin(a), C = Math.cos(a); q.g.position.set(q.x - q.tz * u, q.y, q.z + q.tx * u); q.g.rotation.y = Math.atan2(q.tz * q.side * C - q.tx * S, -q.tx * q.side * C - q.tz * S); }
  // Decoded away from the drawing, so the ride does not stutter.
  async function fetchTex(url, m, max) { const b = await (await fetch(url)).blob(), k = m.w && m.h ? Math.min(1, max / Math.max(m.w, m.h)) : 1, i = await createImageBitmap(b, { imageOrientation: 'flipY', ...(k < 1 && { resizeWidth: Math.round(m.w * k), resizeHeight: Math.round(m.h * k), resizeQuality: 'high' }) }), t = new THREE.Texture(i); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.addEventListener('dispose', () => i.close()); t.needsUpdate = true; return t; }
  const put = (f, t) => { f.pic.material.uniforms.map.value = t || dim; };
  function near(f, on, s) {
    const d = Math.abs(f.s - s), url = f.src.thumb || (f.m.kind === 'image' && f.src.src);
    if (on && !f.asked) { f.asked = true; const show = t => { if (f.dead) return t.dispose(); f.tex = t; if (!f.full && !f.live) put(f, t); }; if (url) fetchTex(url, f.m, url === f.src.src ? big : 1280).then(show, () => { setTimeout(() => { f.asked = false; }, 5000); }); else show(play(f.m.caption || 'فيديو')); }
    if (!on && d > 240 && f.tex && !f.video) { f.tex.dispose(); f.tex = null; f.asked = false; put(f, null); } // far behind: give its memory back
    // the sharpest copy only for the photos right in front of the rider
    if (f.m.kind === 'image' && f.src.src && f.src.src !== f.src.thumb) { if (d < 48 && !f.want) { f.want = true; fetchTex(f.src.src, f.m, big).then(t => { if (f.dead || !f.want) return t.dispose(); f.full = t; put(f, t); }, () => { }); } else if (d > 75 && f.want) { f.want = false; if (f.full) { put(f, f.tex); f.full.dispose(); f.full = null; } } }
    const close = d < 60; if (f.m.kind !== 'video') return;
    if (close && on && !f.video) { const v = f.video = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, src: f.src.src }); v.play().then(() => { if (f.dead) return; const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; f.live = true; f.tex?.dispose(); f.tex = t; put(f, t); }).catch(() => { }); }
    else if (f.video) close ? f.video.paused && f.video.play().catch(() => { }) : f.video.pause();
  }
  return {
    group, clear, count: () => frames.length, storyAt: () => T0 + 20,
    load(e, resolve) {
      clear(); const media = e.media || [], n = Math.min(media.length, MAXN); if (!n) return;
      // the gate
      at(T0 - 4.45, o); const face = Math.atan2(o.tx, o.tz) + Math.PI, G = new THREE.Group(); G.position.set(o.x, o.y, o.z); G.rotation.y = face; const b = box(11.7, 3.3, .22), t = sign(11.4, 3.12, gateSign(e), 1.7); b.position.y = t.position.y = 8.75; t.position.z = .13; G.add(b, t);
      const N = 30, lights = new THREE.InstancedMesh(ball, bulb, N), m = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const f = i / (N - 1), leg = .17; let x, y; if (f < leg) { x = -5.45; y = f / leg * 2.4; } else if (f > 1 - leg) { x = 5.45; y = (1 - f) / leg * 2.4; } else { const a = Math.PI * (1 - (f - leg) / (1 - 2 * leg)); x = Math.cos(a) * 5.45; y = 2.4 + Math.sin(a) * 4.45; } lights.setMatrixAt(i, m.makeTranslation(x, y, .1)); } lights.frustumCulled = false; G.add(lights); group.add(G);
      // the sign on the way there
      at(T0 - 104, o); const R = new THREE.Group(); R.position.set(o.x - o.tz * 6.4, o.y - .2, o.z + o.tx * 6.4); R.rotation.y = Math.atan2(o.tx, o.tz) + Math.PI + .16; const r = sign(3, 2.5, roadSign(e), 1.1), rb = box(3.1, 2.6, .08); r.position.set(0, 2.85, .06); rb.position.y = 2.85; R.add(rb, r); for (const k of [-1, 1]) { const p = box(.1, 3, .1); p.position.set(k * 1.1, .4, -.02); R.add(p); } group.add(R);
      // the story, then the photos from there to the far end
      wall(T0 + 20, 1, 5, 3.33, sign(5, 3.33, storyWall(e), 1.35));
      const a = T0 + 46, gap = Math.min(27, (T1 - 26 - a) / Math.max(1, n - 1));
      for (let i = 0; i < n; i++) { const x = media[i], ar = Math.min(5, Math.max(.3, (x.w || 3) / (x.h || 2))), h = Math.min(3.7, 5.6 / ar), pic = new THREE.Mesh(new THREE.PlaneGeometry(h * ar, h), real()), s = a + gap * i, side = i % 2 ? 1 : -1; pic.userData.i = i; wall(s, side, h * ar, h, pic); frames.push({ m: x, s, side, pic, src: resolve(x) }); }
    },
    update(s) { const ex = exposure(); frames.forEach(f => { f.pic.material.uniforms.ex.value = ex; near(f, Math.abs(f.s - s) < 170, s); }); walls.forEach(q => { if (Math.abs(q.s - s) < 70) turn(q, q.s - s); });
      const l = walls.filter(q => q.s - s > -4 && q.s - s < 80).slice(0, 3); for (let i = 0; i < 3; i++) { const q = l[i]; PICS.pH.value[i] = q ? q.h / 2 : 0; PICS[['pA', 'pB', 'pD'][i]].value = q ? q.pic.material.uniforms?.map.value || q.pic.material.map : null; if (q) { PICS.pC.value[i].copy(q.g.position); PICS.pR.value[i].set(Math.cos(q.g.rotation.y), 0, -Math.sin(q.g.rotation.y)).multiplyScalar(q.w / 2); } } },
    // What the rider is looking at now: a photo, 'story', or nothing.
    focus(s) { if (!frames.length) return null; if (T0 + 20 - s > 2 && T0 + 20 - s < 27) return { i: 'story', d: T0 + 20 - s, side: 1 }; const i = frames.findIndex(f => f.s - s > 2.5); if (i < 0 || frames[i].s - s > 24) return null; return { i, d: frames[i].s - s, side: frames[i].side }; },
    pick(ray) { const h = ray.intersectObjects(frames.map(f => f.pic))[0]; return h && h.distance < 60 ? h.object.userData.i : -1; }
  };
}
