import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { jointed } from './limbs.js';
// Everything on the bike that is not the cockpit: tank, seat, tail, wheels, engine, exhaust, and the rider. Seen when looking down, to the side or back.
// Same space as bike.js: the eye is the origin, -Z is forward, the road is 1.5 m below.
export const V = (x, y, z) => new THREE.Vector3(x, y, z), GROUND = -1.5;
const lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;

// ---- shapes ----
// A skin over rings of points. Shut rings close on themselves; caps fill both ends.
export function skin(rings, { shut = true, caps = shut, ru = 1, rv = 1 } = {}) {
  const R = rings.length, N = rings[0].length, C = shut ? N + 1 : N, pos = [], uv = [], id = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const p = rings[j][i % N]; pos.push(p.x, p.y, p.z); uv.push(i / (C - 1) * ru, j / (R - 1) * rv); }
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i, b = a + C; id.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(), end = j => { const c = rings[j].reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / N), k = pos.length / 3; pos.push(c.x, c.y, c.z); uv.push(.5, .5); for (const p of rings[j]) { pos.push(p.x, p.y, p.z); uv.push(.5, .5); } for (let i = 0; i < N; i++) { const a = k + 1 + i, b = k + 1 + (i + 1) % N; j ? id.push(k, a, b) : id.push(k, b, a); } };
  if (caps) { end(0); end(R - 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals();
  if (shut) { const n = g.attributes.normal, a = V(0, 0, 0), b = V(0, 0, 0); for (let j = 0; j < R; j++) { const p = j * C, q = p + C - 1; a.fromBufferAttribute(n, p).add(b.fromBufferAttribute(n, q)).normalize(); n.setXYZ(p, a.x, a.y, a.z); n.setXYZ(q, a.x, a.y, a.z); } }
  return g;
}
// Fills in between a few hand-placed rings.
export const smooth = (rings, m) => { const c = rings[0].map((_, i) => new THREE.CatmullRomCurve3(rings.map(r => r[i]), false, 'centripetal')); return Array.from({ length: m + 1 }, (_, j) => c.map(k => k.getPoint(j / m))); };
// A limb: ovals strung along a path. r: [half width, half height] at every point. folds bends the surface a little, like cloth.
export function limb(path, r, { n = 20, m = 24, up = V(0, 1, 0), pow = 1, folds = 0, seed = 1, ru = 2, rv = 4 } = {}) {
  const c = new THREE.CatmullRomCurve3(path, false, 'centripetal'), rc = new THREE.CatmullRomCurve3(r.map(([a, b], i) => V(a, b, i)), false, 'catmullrom', .5), rings = [];
  for (let j = 0; j <= m; j++) {
    const t = j / m, p = c.getPoint(t), d = c.getTangent(t), x = V(0, 0, 0).crossVectors(d, up).normalize(), y = V(0, 0, 0).crossVectors(x, d), q = rc.getPoint(t), ring = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a), f = 1 + folds * (Math.sin(t * 31 * seed + 2.2 * Math.sin(a + seed)) * .5 + Math.sin(t * 57 + a * 2 + seed * 3) * .3) * Math.sin(t * Math.PI); ring.push(p.clone().addScaledVector(x, Math.sign(ca) * Math.abs(ca) ** pow * Math.abs(q.x) * f).addScaledVector(y, Math.sign(sa) * Math.abs(sa) ** pow * Math.abs(q.y) * f)); }
    rings.push(ring);
  }
  return skin(rings, { ru, rv });
}
// One mesh per material instead of hundreds, so a phone can draw the whole bike easily.
export function pack(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map(), gone = [];
  root.traverse(o => { if (!o.isMesh || o.userData.keep || o.material.transparent) return; for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.keep) return; let g = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)); for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.morphAttributes = {}; if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); gone.push(o); });
  gone.forEach(o => { o.removeFromParent(); o.geometry.dispose(); });
  for (const [m, l] of by) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = m.userData.shade !== false; o.receiveShadow = true; root.add(o); l.forEach(g => g.dispose()); } return root;
}
const paper = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.direction = 'ltr'; g.textAlign = 'center'; g.textBaseline = 'middle'; f(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const weave = (base, thread, k) => { const t = paper(256, 256, g => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.strokeStyle = thread; for (let i = -256; i < 256; i += 4) { g.globalAlpha = .16 + Math.random() * .3; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke(); } for (let i = 0; i < 2600; i++) { g.globalAlpha = Math.random() * .22; g.fillStyle = Math.random() < .5 ? '#000' : '#fff'; g.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(k, k); return t; };
const word = (t, colour, style = 'italic 800') => paper(1024, 256, (g, w, h) => { let z = 190; do g.font = `${style} ${z}px "IBM Plex Sans Arabic",Arial,sans-serif`; while (g.measureText(t).width > w * .94 && (z -= 6)); g.fillStyle = colour; g.fillText(t, w / 2, h / 2 + 8); });

export function makeWheel(k, { r, w, rim, disc, side }) { // k: materials. The axle is X.
  const g = new THREE.Group(), turn = l => new THREE.LatheGeometry(l.map(p => new THREE.Vector2(p[0], p[1])), 64).rotateZ(Math.PI / 2), add = (geo, m, x = 0) => { const o = new THREE.Mesh(geo, m); o.position.x = x; g.add(o); return o; };
  add(turn([[rim - .004, -w * .36], [rim + .018, -w * .46], [r - .055, -w * .5], [r - .03, -w * .46], [r - .013, -w * .33], [r - .003, -w * .16], [r, 0], [r - .003, w * .16], [r - .013, w * .33], [r - .03, w * .46], [r - .055, w * .5], [rim + .018, w * .46], [rim - .004, w * .36]]), k.tyre);
  add(turn([[rim - .018, -w * .3], [rim + .006, -w * .37], [rim, -w * .3], [rim - .022, -w * .1], [rim - .022, w * .1], [rim, w * .3], [rim + .006, w * .37], [rim - .018, w * .3]]), k.rim); for (const s of [-1, 1]) add(new THREE.TorusGeometry(rim + .002, .0028, 6, 64).rotateY(Math.PI / 2), k.stripe, s * w * .38);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const a = i / 5 * TAU, b = a + s * .2, p = V(0, Math.cos(a) * .036, Math.sin(a) * .036), q = V(0, Math.cos(b) * (rim - .012), Math.sin(b) * (rim - .012)); add(limb([p, p.clone().lerp(q, .5), q], [[.018, .012], [.013, .009], [.016, .013]], { n: 10, m: 5, up: V(1, 0, 0) }), k.rim); }
  add(new THREE.CylinderGeometry(.034, .034, w * .8, 24).rotateZ(Math.PI / 2), k.metal);
  if (disc) { add(new THREE.RingGeometry(disc * .62, disc, 56).rotateY(Math.PI / 2), k.steel, side * w * .56); add(new THREE.CylinderGeometry(disc * .64, disc * .64, .006, 40).rotateZ(Math.PI / 2), k.metal, side * w * .55); }
  for (const c of g.children) c.material.side = THREE.DoubleSide; return pack(g);
}

// The bike below the handlebar. Returns what moves: both wheels, and the brake light.
export function makeBody(g, bars, pivot, m, outer, fine) {
  const D = THREE.DoubleSide, M = (color, metalness, roughness, o = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, side: D, ...o }), add = (geo, mt, pos, rot, p = g) => { const o = new THREE.Mesh(geo, mt); if (pos) o.position.copy(pos); if (rot) o.rotation.set(...rot); p.add(o); return o; };
  const tube = (pts, r, mt, seg = 32, p = g) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 10), mt, null, null, p), rod = (a, b, r, mt, p = g, r1 = r) => { const o = add(new THREE.CylinderGeometry(r1, r, a.distanceTo(b), 18), mt, a.clone().lerp(b, .5), null, p); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return o; };
  const box = (w, h, d, mt, pos, rot, p = g) => add(new THREE.BoxGeometry(w, h, d), mt, pos, rot, p);
  const dark = M('#141517', .1, .55, { bumpMap: fine, bumpScale: .4 }), alloy = M('#4b4f54', .85, .42), steel = M('#b9bfc4', 1, .24), black = M('#1b1d1f', .75, .4), can = M('#26282a', .85, .33), rail = M('#9aa0a5', .9, .32), seat = M('#1c1c1d', 0, .68, { bumpMap: fine, bumpScale: 1.4 }), thread = M('#2f6fe0', 0, .7), tyre = M('#17181a', 0, .9, { bumpMap: fine, bumpScale: 2 });
  const k = { tyre, rim: M('#0f1011', .5, .35), stripe: M('#2467e6', .1, .4), metal: alloy, steel };

  // tank: broad shoulders in front, narrow where the knees hold it
  const T = [[-.668, .07, -.6, 1], [-.65, .125, -.525, 1], [-.61, .172, -.482, 1], [-.54, .204, -.46, 1], [-.44, .216, -.453, .95], [-.33, .2, -.47, .85], [-.22, .166, -.512, .78], [-.12, .13, -.575, .76], [-.04, .104, -.645, .78]];
  const half = q => [[0, .006], [.3, .001], [.62, -.014], [.88, -.046], [1, -.092], [.97, -.142], [.9 * q, -.198], [.8 * q, -.262], [.76 * q, -.36]], tank = smooth(T.map(([z, w, y, q]) => { const h = half(q); return [...h.slice(1).reverse().map(p => V(-p[0] * w, y + p[1], z)), ...h.map(p => V(p[0] * w, y + p[1], z))]; }), 40).map(r => { const c = new THREE.CatmullRomCurve3(r, false, 'centripetal'); return Array.from({ length: 65 }, (_, i) => c.getPoint(i / 64)); });
  add(skin(tank, { shut: false }), m.paint);
  // printed patches that follow the skin under them. u runs front to back, v runs from the left bottom over the top to the right bottom
  const patch = (rows, u0, u1, v0, v1, map, lift = .0012) => { const R = rows.length - 1, N = rows[0].length - 1, at = (u, v) => { const x = Math.min(R - .001, Math.max(0, u * R)), y = Math.min(N - .001, Math.max(0, v * N)), i = x | 0, j = y | 0; return rows[i][j].clone().lerp(rows[i + 1][j], x - i).lerp(rows[i][j + 1].clone().lerp(rows[i + 1][j + 1], x - i), y - j); }, mid = rows[R >> 1][N >> 1].clone(); mid.y -= .2; const out = [];
    for (let j = 0; j <= 8; j++) out.push(Array.from({ length: 25 }, (_, i) => { const u = lerp(u0, u1, i / 24), v = lerp(v0, v1, j / 8), p = at(u, v), n = V(0, 0, 0).crossVectors(at(u + .02, v).sub(at(u - .02, v)), at(u, v + .02).sub(at(u, v - .02))).normalize(); if (n.dot(V(p.x, p.y - mid.y, 0)) < 0) n.negate(); return p.addScaledVector(n, lift); }));
    const o = skin(out.reverse(), { shut: false }), s = add(o, new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: .35, clearcoat: 1, clearcoatRoughness: .1, side: D, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); s.renderOrder = 5; return s; };
  const brand = word('SUZUKI', '#f3f5f7'), fam = word('GIXXER', '#f3f5f7'), sf = word('SF 250', '#8fb4ff'); patch(tank, .66, .27, .775, .845, brand); patch(tank, .27, .66, .225, .155, brand);
  // filler cap, sunk into the top
  const cap = V(0, -.4475, -.43); add(new THREE.CylinderGeometry(.049, .05, .008, 48), black, cap); add(new THREE.TorusGeometry(.0445, .0036, 10, 48).rotateX(Math.PI / 2), steel, cap.clone().add(V(0, .004, 0))); add(new THREE.CylinderGeometry(.0385, .04, .009, 40), alloy, cap.clone().add(V(0, .003, 0))); box(.03, .005, .012, black, cap.clone().add(V(0, .009, .012))); for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(.0028, .0028, .003, 6), steel, cap.clone().add(V(Math.cos(i * 1.047) * .0445, .008, Math.sin(i * 1.047) * .0445)));

  // seat: the rider's, a step, then the passenger's
  const S = [[-.12, .085, -.668, .03], [-.06, .115, -.672, .04], [.03, .142, -.69, .045], [.14, .162, -.7, .05], [.25, .162, -.688, .05], [.31, .146, -.65, .055], [.35, .132, -.604, .055], [.42, .126, -.58, .045], [.52, .112, -.568, .04], [.62, .09, -.56, .035], [.69, .056, -.56, .025]];
  const ring = ([z, w, y, h]) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * TAU, c = Math.cos(a), s = Math.sin(a); return V(Math.sign(c) * Math.abs(c) ** .55 * w, y - h + Math.sign(s) * Math.abs(s) ** .6 * h - (s > 0 ? .012 * (1 - c * c) : 0), z); }), sr = smooth(S.map(ring), 44); add(skin(sr, { ru: 6, rv: 10 }), seat);
  for (const s of [3, 11]) tube(sr.filter((_, i) => i > 1 && i < 43).map(r => r[s].clone().add(V(0, .0012, 0))), .0011, thread, 90); for (const j of [21, 25, 30, 35]) tube(sr[j].slice(2, 13).map(p => p.clone().add(V(0, .0006, 0))), .0011, thread, 40);

  // tail
  for (const s of [-1, 1]) {
    const row = (l) => l.map(p => V(p[0] * s, p[1], p[2])), up = row([[.126, -.7, -.06], [.158, -.716, .08], [.17, -.71, .24], [.152, -.636, .38], [.13, -.603, .5], [.098, -.585, .64], [.05, -.572, .78], [.012, -.572, .81]]), dn = row([[.12, -.86, -.04], [.15, -.85, .08], [.158, -.8, .24], [.14, -.742, .38], [.118, -.695, .5], [.088, -.655, .64], [.046, -.622, .78], [.012, -.618, .81]]), md = up.map((p, i) => p.clone().lerp(dn[i], .45).add(V(s * .016, 0, 0)));
    const rows = smooth([up, md, dn], 10).map(r => { const c = new THREE.CatmullRomCurve3(r, false, 'centripetal'); return Array.from({ length: 49 }, (_, i) => c.getPoint(i / 48)); }); add(skin(rows, { shut: false }), m.paint);
    tube(row([[.122, -.62, .39], [.146, -.598, .45], [.139, -.57, .57], [.104, -.553, .68], [.068, -.566, .73]]), .0088, rail);
    rod(V(s * .05, -.7, .74), V(s * .115, -.715, .78), .006, dark); add(new THREE.CapsuleGeometry(.014, .035, 6, 14), M('#ff9a1f', 0, .3, { emissive: '#5a2500' }), V(s * .13, -.718, .785), [Math.PI / 2, 0, s * .2]);
  }
  add(skin(smooth([[V(-.08, -.582, .655), V(-.04, -.558, .655), V(0, -.552, .655), V(.04, -.558, .655), V(.08, -.582, .655)], [V(-.056, -.572, .74), V(-.028, -.555, .74), V(0, -.55, .74), V(.028, -.555, .74), V(.056, -.572, .74)], [V(-.028, -.572, .806), V(-.014, -.566, .81), V(0, -.565, .812), V(.014, -.566, .81), V(.028, -.572, .806)]], 10), { shut: false }), m.paint); // cowl over the tail light
  add(skin(smooth([[V(-.12, -.8, .16), V(0, -.82, .16), V(.12, -.8, .16)], [V(-.09, -.7, .5), V(0, -.71, .5), V(.09, -.7, .5)], [V(-.04, -.64, .8), V(0, -.64, .8), V(.04, -.64, .8)]], 8), { shut: false }), dark);
  const stop = add(new THREE.CapsuleGeometry(.0155, .07, 8, 18).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a0a08', roughness: .25, emissive: '#ff1a10', emissiveIntensity: .7 }), V(0, -.594, .808)); stop.userData.keep = true;
  const plate = paper(512, 320, (c, w, h) => { c.fillStyle = '#f4f5f2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#15181c'; c.lineWidth = 12; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#15181c'; c.font = '800 118px Arial,sans-serif'; c.fillText('MOH', w / 2, 108); c.fillText('250', w / 2, 226); });
  rod(V(0, -.64, .72), V(0, -.92, .86), .02, dark); box(.17, .012, .1, dark, V(0, -.79, .8), [.9, 0, 0]); box(.18, .115, .006, dark, V(0, -.95, .872), [-.35, 0, 0]); add(new THREE.PlaneGeometry(.17, .106), new THREE.MeshStandardMaterial({ map: plate, roughness: .5 }), V(0, -.9485, .877), [-.35, 0, 0]);

  // back wheel, swingarm, chain
  const ra = V(0, GROUND + .306, .25), rear = makeWheel(k, { r: .306, w: .15, rim: .216, disc: .11, side: 1 }), hub = new THREE.Group(); hub.userData.keep = true; hub.position.copy(ra); hub.add(rear); g.add(hub);
  for (const s of [-1, 1]) { add(limb([V(s * .1, -1.08, -.24), V(s * .118, -1.13, .02), V(s * .112, ra.y, ra.z + .03)], [[.02, .04], [.018, .036], [.016, .03]], { n: 14, m: 10, pow: .6 }), black); add(new THREE.CylinderGeometry(.017, .017, .03, 6).rotateZ(Math.PI / 2), steel, V(s * .128, ra.y, ra.z)); }
  const sp = (r, c) => { for (const q of [-1, 1]) tube([V(-.1, c.y + q * r, c.z), V(-.1, lerp(c.y, -1.05, .5) + q * lerp(r, .035, .5), lerp(c.z, -.3, .5)), V(-.1, -1.05 + q * .035, -.3)], .0055, black, 20); }; sp(.082, ra); add(new THREE.CylinderGeometry(.084, .084, .006, 42).rotateZ(Math.PI / 2), steel, V(-.1, ra.y, ra.z)); add(limb([V(-.112, -1.0, -.26), V(-.114, -1.075, .0), V(-.112, -1.1, .2)], [[.008, .02], [.008, .022], [.008, .014]], { n: 10, m: 10, pow: .6 }), dark);
  add(skin(Array.from({ length: 13 }, (_, i) => { const a = lerp(-.55, 1.15, i / 12), r = .33; return [-.085, -.06, 0, .06, .085].map((x, j) => V(x, ra.y + Math.cos(a) * (r - (j % 4 ? 0 : .03)), ra.z - Math.sin(a) * (r - (j % 4 ? 0 : .03)))); }), { shut: false }), dark); tube([V(0, -.76, -.02), V(0, -1.0, -.12)], .034, thread, 8);

  // engine between the panels
  add(limb([V(0, -.98, -.62), V(0, -1.06, -.46), V(0, -1.08, -.3), V(0, -1.04, -.14)], [[.1, .08], [.135, .13], [.14, .135], [.1, .1]], { n: 24, m: 12, pow: .6 }), alloy); for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.092, .104, .04, 40).rotateZ(-s * Math.PI / 2), black, V(s * .155, -1.07, -.32)); add(new THREE.CylinderGeometry(.052, .06, .02, 32).rotateZ(-s * Math.PI / 2), alloy, V(s * .18, -1.07, -.32)); for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(.006, .006, .012, 6).rotateZ(Math.PI / 2), steel, V(s * .172, -1.07 + Math.cos(i * .9) * .088, -.32 + Math.sin(i * .9) * .088)); }
  for (let i = 0; i < 8; i++) box(.2 - i * .004, .008, .19, alloy, V(0, -.93 + i * .022, -.47 - i * .01), [.35, 0, 0]); box(.17, .09, .16, black, V(0, -.73, -.55), [.35, 0, 0]);
  for (const s of [-1, 1]) { add(limb([V(s * .05, -.55, -.72), V(s * .15, -.72, -.5), V(s * .15, -.9, -.28), V(s * .12, -1.12, -.22)], [[.018, .03], [.016, .032], [.016, .03], [.016, .03]], { n: 12, m: 16, pow: .6 }), black); box(.012, .2, .1, alloy, V(s * .158, -1.02, -.1), [.3, 0, 0]); }
  // exhaust, on the right
  tube([V(0, -.78, -.62), V(.02, -.95, -.74), V(.04, -1.2, -.68), V(.07, -1.3, -.42), V(.11, -1.27, -.12), V(.17, -1.17, .06)], .021, steel, 60); add(limb([V(.175, -1.17, .04), V(.196, -1.12, .13), V(.212, -1.045, .3), V(.222, -.985, .46), V(.224, -.97, .5)], [[.028, .03], [.046, .056], [.05, .066], [.045, .058], [.036, .046]], { n: 22, m: 20, pow: .8 }), can); add(limb([V(.232, -1.095, .16), V(.246, -1.03, .3), V(.252, -.98, .42)], [[.012, .03], [.014, .04], [.01, .03]], { n: 14, m: 10, pow: .7 }), steel); for (const q of [-1, 1]) { rod(V(.224, -.972 + q * .02, .48), V(.226, -.955 + q * .02, .53), .0165, steel); rod(V(.226, -.9565 + q * .02, .5262), V(.2262, -.9545 + q * .02, .5315), .0125, M('#050505', 0, 1)); }

  // pegs and pedals
  for (const s of [-1, 1]) { rod(V(s * .16, -1.1, .02), V(s * .285, -1.095, .03), .0115, alloy); rod(V(s * .19, -1.1, .022), V(s * .285, -1.095, .03), .0145, m.rubber); tube([V(s * .165, -1.1, -.02), V(s * .185, -1.12, -.13), V(s * .2, -1.1, -.2)], .006, steel, 14); rod(V(s * .19, -1.098, -.195), V(s * .245, -1.095, -.195), .008, m.rubber); }

  // side panels, from the edge of the cockpit down to the belly
  for (const s of [-1, 1]) {
    const cols = Array.from({ length: 31 }, (_, i) => { const p = outer(lerp(.6, 1, i / 30)), z = p.z, b = lerp(-1.02, -1.3, Math.min(1, Math.max(0, (z + 1.25) / .35))), f = (t, x, dz = 0) => V(s * p.x * x, lerp(p.y, b, t), z + dz * (z + 1.1)); return [f(0, 1), f(.1, 1.045), f(.32, 1.03, -.02), f(.58, .93, -.08), f(.74, .84, -.14), f(.9, .66, -.2), f(1, .42, -.24)]; });
    const rows = smooth(cols[0].map((_, j) => cols.map(c => c[j])), 26); add(skin(rows.slice(0, 18), { shut: false }), m.paint); add(skin(rows.slice(17), { shut: false }), dark);
    const along = rows[0].map((_, i) => rows.map(r => r[i])), [l, r] = s > 0 ? [.9, .36] : [.36, .9]; patch(along, l, r, .2, .36, fam, .0016); patch(along, lerp(l, r, .5), r, .4, .48, sf, .0016); const vent = cols.slice(13, 22).map(c => c[2].clone().lerp(c[3], .75).add(V(s * .003, 0, 0))); tube(vent, .006, dark); tube(vent.map(p => p.clone().add(V(-s * .004, -.035, .012))), .006, dark);
  }

  // fork and front wheel turn with the handlebar
  const P = (x, y, z) => V(x, y, z).sub(pivot), fa = V(0, GROUND + .292, -1.12), front = makeWheel(k, { r: .292, w: .11, rim: .216, disc: .145, side: 1 }), fh = new THREE.Group(); fh.userData.keep = true; fh.position.copy(P(0, fa.y, fa.z)); fh.add(front); bars.add(fh);
  for (const s of [-1, 1]) { const a = V(s * .098, -.44, -.75), b = V(s * .098, fa.y + .02, fa.z + .03), q = a.clone().lerp(b, .5); rod(a.clone().sub(pivot), q.clone().sub(pivot), .0205, can, bars); rod(q.clone().sub(pivot), b.clone().sub(pivot), .027, black, bars); }
  add(skin(Array.from({ length: 17 }, (_, i) => { const a = lerp(-.95, 1.0, i / 16), r = .316; return [-.074, -.055, 0, .055, .074].map((x, j) => P(x, fa.y + Math.cos(a) * (r - (j % 4 ? 0 : .035)), fa.z - Math.sin(a) * (r - (j % 4 ? 0 : .035)))); }), { shut: false }), m.paint, null, null, bars);

  return { rear: hub, front: fh, stop };
}

// The rider from the neck down. The arms are made with the hands, in bike.js.
export function makeRider(g, m, fine, bike = true) {
  const D = THREE.DoubleSide, add = (geo, mt) => { const o = new THREE.Mesh(geo, mt); g.add(o); return o; }, M = (o) => new THREE.MeshStandardMaterial({ metalness: 0, roughness: .9, side: D, ...o });
  const jean = M({ map: weave('#33445e', '#8ba1c4', 1), bumpMap: fine, bumpScale: 1.4 }), boot = M({ color: '#1f1a17', roughness: .55, bumpMap: fine, bumpScale: 1 }), sole = M({ color: '#0c0c0c' }), seam = M({ color: '#b98a45', roughness: .8 });
  const legs = bike ? { hip: V(.105, -.6, .13), mid: V(.2, -.585, -.09), knee: V(.262, -.62, -.29), calf: V(.262, -.83, -.17), ankle: V(.235, -1.03, .0) } : { hip: V(.1, -.62, .13), mid: V(.13, -.6, -.08), knee: V(.15, -.64, -.3), calf: V(.145, -.86, -.26), ankle: V(.14, -1.06, -.16) }, moving = [];
  for (const s of [-1, 1]) {
    const q = p => V(p.x * s, p.y, p.z), { hip, mid, knee, calf, ankle } = legs, shin = knee.clone().add(V(.004, -.055, .0));
    const leg = limb([q(hip), q(mid), q(knee), q(shin), q(calf), q(ankle)], [[.094, .098], [.084, .088], [.066, .07], [.064, .066], [.061, .064], [.054, .056]], { n: 26, m: 64, up: V(0, .8, .6), folds: .035, seed: s > 0 ? 1.1 : 1.45, ru: 5, rv: 12 }), foot = new THREE.Group(), shoe = (geo, mt) => foot.add(new THREE.Mesh(geo.translate(-q(ankle).x, -ankle.y, -ankle.z), mt));
    const o = V(1, 0, 0).multiplyScalar(s * .088), line = [q(hip).add(o), q(mid).add(o.clone().multiplyScalar(.95)), q(knee).add(o.clone().multiplyScalar(.74))]; const l = jointed([[leg, jean], [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 40, .0016, 6), seam]], q(hip), q(knee), q(ankle)); g.add(l.group); foot.position.copy(q(ankle)); foot.userData.keep = true; g.add(foot); moving.push({ leg: l, foot, side: s, hip: q(hip), ankle: q(ankle) });
    const a = q(ankle), f = (x, y, z) => a.clone().add(V(x * s, y, z)); shoe(limb([f(0, .06, .005), f(0, .0, .02), f(0, -.035, .018), f(.004, -.045, -.04), f(.008, -.058, -.115), f(.01, -.066, -.175), f(.01, -.07, -.205)], [[.057, .06], [.05, .054], [.043, .05], [.044, .042], [.047, .031], [.04, .024], [.018, .012]], { n: 22, m: 34, up: V(0, .55, -.83), ru: 3, rv: 5 }), boot);
    shoe(limb([f(0, -.088, .06), f(.002, -.09, .0), f(.006, -.092, -.1), f(.01, -.09, -.2)], [[.034, .012], [.038, .012], [.049, .011], [.024, .009]], { n: 16, m: 16, pow: .5 }), sole); for (let i = 0; i < 5; i++) { const y = f(.004, -.004 - i * .011, -.035 - i * .021); shoe(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([y.clone().add(V(-.026, -.004, .008)), y.clone().add(V(0, .012 - i * .0012, 0)), y.clone().add(V(.026, -.004, .008))]), 12, .0021, 6), sole); } pack(foot);
  }
  // the helmet is never seen from inside it, only its shadow on the road
  const top = new THREE.Group(); top.userData.keep = true; const wear = (geo, mt) => { const o = new THREE.Mesh(geo, mt); top.add(o); return o; };
  const helmet = wear(new THREE.SphereGeometry(.15, 20, 14).scale(.9, 1.05, 1.1).translate(0, .03, .03), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); helmet.renderOrder = -9;
  // jacket: from the belt to the collar, leaning a little forward
  const R = [[-.63, .16, .165, .125], [-.55, .15, .162, .12], [-.45, .125, .165, .118], [-.35, .1, .18, .122], [-.27, .085, .192, .12], [-.21, .08, .175, .1], [-.165, .082, .11, .078], [-.13, .078, .072, .066], [-.1, .072, .066, .062]].map(([y, z, w, d], j) => Array.from({ length: 36 }, (_, i) => { const a = i / 36 * TAU, c = Math.cos(a), s = Math.sin(a), f = 1 + .018 * Math.sin(a * 5 + j * 2.1) * (j < 6 ? 1 : 0); return V(Math.sign(c) * Math.abs(c) ** .8 * w * f, y + (s < 0 ? .0 : .02), z + Math.sign(s) * Math.abs(s) ** .85 * d * f); }));
  wear(skin(smooth(R, 40), { ru: 6, rv: 6 }), m.cloth); const zip = smooth(R, 40).slice(2, 38).map(r => r[27].clone().add(V(0, 0, -.002))); wear(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zip), 80, .0022, 6), m.metal); for (const s of [22, 32]) wear(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(smooth(R, 40).slice(4, 28).map(r => r[s].clone())), 60, .0016, 6), m.accent);
  add(limb([V(-.14, -.6, .155), V(0, -.602, .04), V(.14, -.6, .155)], [[.012, .02], [.012, .02], [.012, .02]], { n: 10, m: 20, pow: .5 }), boot);
  g.add(pack(top)); top.userData.legs = moving; return top; // the upper body is a part of its own: it stays under the eyes when the bike is drawn further ahead on an upright phone
}
