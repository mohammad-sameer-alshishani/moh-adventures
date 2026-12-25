// Bakes the mountains: layered ridges, water erosion, then the road cut into them. Run: npm run bake, or npm run bake -- coast cliff
import fs from 'fs'; import zlib from 'zlib'; import sharp from 'sharp';
import { ROUTES, SIZE, LENGTH, RX, RZ, T0, T1, roadY, setRoute } from '../src/world/path.js';
const N = 1024, CELL = SIZE / N, args = process.argv.slice(2), shadeDir = args.find(a => a.startsWith('--shade='))?.slice(8), ids = args.filter(a => ROUTES[a]);
let seed = 1234567; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const perm = new Uint8Array(512), GX = new Float64Array(256), GY = new Float64Array(256);
function noise() { const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = rnd() * 6.28318; GX[i] = Math.cos(a); GY[i] = Math.sin(a); } }
const mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
function perlin(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, X0 = X & 255, X1 = (X + 1) & 255, Y0 = Y & 255, Y1 = (Y + 1) & 255;
  const a = perm[perm[X0] + Y0], b = perm[perm[X1] + Y0], c = perm[perm[X0] + Y1], d = perm[perm[X1] + Y1], U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10);
  const A = GX[a] * u + GY[a] * v, B = GX[b] * (u - 1) + GY[b] * v, C = GX[c] * u + GY[c] * (v - 1), D = GX[d] * (u - 1) + GY[d] * (v - 1), p = A + (B - A) * U; return (p + (C + (D - C) * U - p) * V) * 1.45;
}
function fbm(x, y, o) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * perlin(x, y); const q = x * 1.62 - y * 1.21 + 7.3; y = x * 1.21 + y * 1.62 + 3.1; x = q; a *= .5; } return s; }
function ridged(x, y, o) { let s = 0, a = .55, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(perlin(x, y)); n *= n; s += n * a * w; w = Math.min(1, n * 1.5); const q = x * 1.62 - y * 1.21 + 5.7; y = x * 1.21 + y * 1.62 + 9.2; x = q; a *= .5; } return s; }

// How each road's land rises around it. d: distance to the road, L: true on the left side, tun: 1 over the tunnel.
const SHAPE = {
  canyon({ x, z, b, d, y, F, R, tun, rim }) {
    let w = 12 + 25 * sm(-.25, .5, perlin(b / 175, 3.3)) + 95 * (1 - sm(120, 560, b)) + 210 * sm(T1 + 260, LENGTH - 120, b); w = mix(w, -60, tun);
    const e = d - w + fbm(x / 74, z / 74, 5) * 21, q = Math.min(1, Math.max(0, e / 40)), k = 1 - Math.pow(1 - q, 2.3), H = 112 + 90 * fbm(x / 430 + 9, z / 430, 3);
    return y + F * 4 * sm(9, 34, d) + 4 * sm(-10, 3, e) + H * (k + .034 * Math.sin(k * 25.13)) + sm(30, 950, e) * (R - .22) * 340 + rim * 70;
  },
  cliff({ x, z, d, y, L, F, R, tun, rim }) {
    const hill = tun * (105 + 80 * R) * Math.exp(-((d / 210) ** 2)), q = Math.max(0, d - 9 + fbm(x / 60, z / 60, 4) * 9 * sm(10, 40, d));
    if (!L) return y + 330 * (1 - Math.exp(-q / 175)) + (R - .3) * 330 * sm(40, 420, d) + F * 30 * sm(14, 90, d) + (ridged(x / 105 + 2.7, z / 105 + 6.1, 5) - .42) * 46 * sm(10, 58, d) + rim * 90 + hill;
    return y - 185 * (1 - Math.exp(-q / 62)) * (1 - .85 * tun * Math.exp(-((d / 240) ** 2))) + F * 30 * sm(20, 130, d) + sm(330, 1150, d) * (R * 700 + 40) + rim * 90 + hill;
  },
  coast({ x, z, d, y, L, F, R, tun, rim }) {
    const hill = tun * (92 + 95 * R + F * 40) * Math.exp(-((d / 250) ** 2));
    if (!L) return y + F * 24 * sm(9, 100, d) + sm(12, 820, d) * (R * 430 + 26) + hill + rim * 90;
    const bay = sm(-.3, .45, perlin(z / 300 + 4.7, 1.9)), shore = 27 + 62 * bay + fbm(x / 85, z / 85, 5) * 24 + 150 * tun, t = d / shore, f = fbm(x / 34, z / 34, 5);
    let v = t < 1 ? y * Math.pow(1 - sm(.12, 1, t), mix(.9, 2, bay)) : -(d - shore) * mix(.2, .055, bay); v += f * 9 * sm(.2, .6, t) * (1 - sm(1.4, 3, t)) * (1.1 - bay * .8) + hill;
    v += 62 * sm(.36, .5, perlin(x / 46 + 3.1, z / 46 + 8.4)) * sm(shore + 6, shore + 40, d) * (1 - sm(shore + 130, shore + 230, d)) * (1 - bay * .75); return Math.max(-38, v);
  }
};
let hitS = 0, hitD = 0, avgY = 0, avgSide = 0;
function nearestTo(x, z, X, Z, n) { let b = 0, m = 1e12; for (let s = 0; s <= n; s += 12) { const a = X[s] - x, c = Z[s] - z, d = a ** 2 + c ** 2; if (d < m) { m = d; b = s; } } for (let s = Math.max(0, b - 12), e = Math.min(n, b + 12); s <= e; s++) { const a = X[s] - x, c = Z[s] - z, d = a ** 2 + c ** 2; if (d < m) { m = d; b = s; } } hitS = b; hitD = m; }
function average(x, z, X, Z, Y, TX, TZ, n) { let W = 0, y = 0, side = 0; for (let q = 0; q < n; q++) { const ax = x - X[q], az = z - Z[q], dd = ax * ax + az * az, w = 1 / ((dd + 200) * (dd + 200)); W += w; y += w * Y[q]; side += w * (TX[q] * az - TZ[q] * ax) / (12 * Math.sqrt(dd + 1)); } avgY = y / W; avgSide = side / W; }
for (const id of ids.length ? ids : Object.keys(ROUTES)) { setRoute(id); seed = 1234567; noise(); await bake(id); }

async function bake(id) {
const X_ = RX, Z_ = RZ, LEN = LENGTH; // local copies, much faster in the big loops
const ps = []; for (let s = 6; s < LEN - 6; s += 48) ps.push(s); const PN = ps.length, col = f => Float64Array.from(ps, f), PX = col(s => X_[s]), PZ = col(s => Z_[s]), PY = col(s => roadY(s)), PTX = col(s => X_[s + 6] - X_[s - 6]), PTZ = col(s => Z_[s + 6] - Z_[s - 6]);
const dir = `public/world/${id}/`, sea = ROUTES[id].sea; fs.mkdirSync(dir, { recursive: true });
const h = new Float32Array(N * N), D = new Float32Array(N * N), Sn = new Float32Array(N * N);
console.time(id + ' shape'); const atZ = []; for (let s = 0; s <= LENGTH; s++) atZ[Math.round(RZ[s]) + 2000] = RX[s]; // these three roads only ever head one way, so left, right and "how far along" are simple
  const sZ = []; for (let s = 0; s <= LENGTH; s++) sZ[Math.round(RZ[s]) + 2000] = s; for (const [a, end] of [[atZ, RX[LENGTH]], [sZ, LENGTH]]) for (let i = 0, l = end; i < 4000; i++) l = a[i] ??= l;
  const wide = atZ.map((_, i) => { let a = 0, w = 0; for (let k = -360; k <= 360; k += 12) { const g = Math.exp(-((k / 150) ** 2)); a += g * atZ[Math.min(3999, Math.max(0, i + k))]; w += g; } return a / w; });
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i + .5) * CELL - SIZE / 2, z = (j + .5) * CELL - SIZE / 2, k = j * N + i;
  nearestTo(x, z, X_, Z_, LEN); const b = hitS, m = hitD;
  const d = Math.sqrt(m), a = Math.max(0, b - 5), c = Math.min(LEN, b + 5); let W = 0, Y = 0, side = 0;
  for (let q = 0; q < PN; q++) { const ax = x - PX[q], az = z - PZ[q], dd = ax * ax + az * az, w = 1 / ((dd + 200) * (dd + 200)), tx = PTX[q], tz = PTZ[q]; W += w; Y += w * PY[q]; side += w * (tx * az - tz * ax) / (12 * Math.sqrt(dd + 1)); }
  Y /= W; side = Math.max(-1, Math.min(1, side / W * 2)) * .5 + .5;
  D[k] = d; Sn[k] = b;
  const wx = x + fbm(x / 520, z / 520, 4) * 170, wz = z + fbm(x / 520 + 31, z / 520 + 17, 4) * 170;
  const R = ridged(wx / 820 + 4.2, wz / 820 + 1.7, 9), F = fbm(wx / 260, wz / 260, 7), y = mix(roadY(b), Y, sm(20, 90, d));
  const up = sm(12, mix(760, 520, side), d), rim = sm(900, 1500, Math.hypot(x, z));
  let v = y + F * 34 * sm(8, 120, d) + (R - .28) * mix(430, 560, side) * Math.pow(up, 1.15) + rim * 120;
  v -= (1 - side) * 62 * sm(8, 170, d) * (1 - sm(260, 620, d));
  const tun = sm(T0 - 14, T0 + 95, b) * (1 - sm(T1 - 95, T1 + 14, b));
  v += tun * (118 + 90 * R + F * 60) * Math.exp(-((d / 330) ** 2));
  if (SHAPE[id]) { // far from the road, follow its overall direction instead of every bend, or the bends leave straight cuts in the hills
    const q = Math.round(z) + 2000, L = x < atZ[q], n = d * (L ? -1 : 1), d2 = Math.abs(mix(n, (x - wide[q]) * .92, sm(30, 170, d))), b2 = mix(b, sZ[q], sm(14, 60, d)), t2 = sm(T0 - 34, T0 + 40, b2) * (1 - sm(T1 - 40, T1 + 34, b2));
    v = SHAPE[id]({ x, z, b: b2, d: d2, y: mix(roadY(b), Y, sm(14, 60, d)), F, R, tun: t2, rim, L });
  }
  h[k] = v;
}
console.timeEnd(id + ' shape');

console.time(id + ' erode');
const flow = new Float32Array(N * N), U = CELL; for (let k = 0; k < h.length; k++) h[k] /= U;
const br = []; { const r = 3; let w = 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const q = Math.hypot(x, y); if (q < r) { br.push([y * N + x, 1 - q / r]); w += 1 - q / r; } } br.forEach(b => b[1] /= w); }
for (let n = 0; n < 420000; n++) {
  let x = 4 + rnd() * (N - 9), y = 4 + rnd() * (N - 9), dx = 0, dy = 0, sp = 1, water = 1, sed = 0;
  for (let l = 0; l < 64; l++) { if (sea && h[(y | 0) * N + (x | 0)] < 0) break;
    const X = x | 0, Y = y | 0, u = x - X, v = y - Y, k = Y * N + X, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1];
    const gX = (b - a) * (1 - v) + (d - c) * v, gY = (c - a) * (1 - u) + (d - b) * u, H = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    dx = dx * .08 - gX * .92; dy = dy * .08 - gY * .92; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L; x += dx; y += dy;
    if (x < 4 || y < 4 || x > N - 5 || y > N - 5) break;
    flow[k] += water; const X2 = x | 0, Y2 = y | 0, u2 = x - X2, v2 = y - Y2, q = Y2 * N + X2;
    const dh = h[q] * (1 - u2) * (1 - v2) + h[q + 1] * u2 * (1 - v2) + h[q + N] * (1 - u2) * v2 + h[q + N + 1] * u2 * v2 - H;
    const cap = Math.max(-dh, .012) * sp * water * 2.4;
    if (sed > cap || dh > 0) { const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .25; sed -= dep; h[k] += dep * (1 - u) * (1 - v); h[k + 1] += dep * u * (1 - v); h[k + N] += dep * (1 - u) * v; h[k + N + 1] += dep * u * v; }
    else { const er = Math.min((cap - sed) * .22, -dh * .6, .35); for (const [o, w] of br) h[k + o] -= er * w; sed += er; }
    sp = Math.min(2.6, Math.sqrt(Math.max(0, sp * sp - dh * 3))); water *= .985; if (sp < .01) break;
  }
}
for (let k = 0; k < h.length; k++) h[k] *= U;
console.timeEnd(id + ' erode');

for (let p = 0; p < 2; p++) { const c = h.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; h[k] = c[k] * .4 + (c[k - 1] + c[k + 1] + c[k - N] + c[k + N]) * .1 + (c[k - N - 1] + c[k - N + 1] + c[k + N - 1] + c[k + N + 1]) * .05; } }
for (let k = 0; k < h.length; k++) {
  const s = Sn[k], d = D[k], y = roadY(s), inT = s > T0 && s < T1;
  if (inT && SHAPE[id]) h[k] = Math.max(h[k], y + (s - T0 < 30 || T1 - s < 30 ? 14 : 21) - 1.3 * Math.max(0, d - 16));
  else if (inT) { if (d < 45) h[k] = Math.max(h[k], y + 13 + (s - T0 < 30 || T1 - s < 30 ? 0 : 8)); }
  else { const near = Math.min(Math.abs(s - T0), Math.abs(s - T1)), w = near < 60 ? 13 : { canyon: 9, cliff: 8, coast: 7 }[id] || 26; h[k] = mix(y - .35, h[k], sm(6.8, w + 6, d)); }
}

console.time(id + ' ao');
const ao = new Float32Array(N * N), dirs = [...Array(12)].map((_, i) => [Math.cos(i / 12 * 6.283), Math.sin(i / 12 * 6.283)]);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; let o = 0; for (const [a, b] of dirs) { let mx = 0; for (let r = 1.5; r < 64; r *= 1.55) { const X = Math.round(i + a * r), Y = Math.round(j + b * r); if (X < 0 || Y < 0 || X >= N || Y >= N) break; mx = Math.max(mx, (h[Y * N + X] - h[k]) / (r * CELL)); } o += 1 - mx / Math.sqrt(1 + mx * mx); } ao[k] = o / 12; }
console.timeEnd(id + ' ao');

let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
const q = new Uint16Array(N * N); for (let k = 0; k < q.length; k++) q[k] = Math.round((h[k] - lo) / (hi - lo) * 65535);
const bytes = Buffer.alloc(N * N * 2); // delta per row, high and low bytes split so it zips well
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, d = (q[k] - (i ? q[k - 1] : j ? q[k - N] : 0)) & 65535, z = ((d << 1) ^ (d & 32768 ? 65535 : 0)) & 65535; bytes[k] = z >> 8; bytes[N * N + k] = z & 255; }
const head = Buffer.alloc(12); head.writeUInt32LE(N, 0); head.writeFloatLE(lo, 4); head.writeFloatLE(hi, 8);
fs.writeFileSync(dir + 'height.dat', zlib.gzipSync(Buffer.concat([head, bytes]), { level: 9 }));
const info = Buffer.alloc(N * N * 3), near = Buffer.alloc(N * N), shade = Buffer.alloc(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i; info[k * 3] = ao[k] * 255; info[k * 3 + 1] = Math.min(255, Math.log1p(flow[k]) * 38); near[k] = Sn[k] > T0 + 1 && Sn[k] < T1 - 1 ? 255 : Math.min(255, D[k] * 2);
  const X = Math.min(N - 2, Math.max(1, i)), Y = Math.min(N - 2, Math.max(1, j)), K = Y * N + X, nx = (h[K - 1] - h[K + 1]) / (2 * CELL), nz = (h[K - N] - h[K + N]) / (2 * CELL), l = Math.hypot(nx, 1, nz), s = Math.max(0, (nx * -.6 + .55 + nz * -.58) / l);
  const c = sea && h[k] < 0 ? 40 : Math.min(255, (s * .8 + .2) * ao[k] * 280), r = D[k] < 5 && !(Sn[k] > T0 && Sn[k] < T1); shade[k * 3] = r ? 255 : c; shade[k * 3 + 1] = r ? 60 : c; shade[k * 3 + 2] = r ? 40 : c;
}
await sharp(info, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 88 }).toFile(dir + 'info.webp');
await sharp(near, { raw: { width: N, height: N, channels: 1 } }).webp({ quality: 92 }).toFile(dir + 'near.webp');
if (shadeDir) await sharp(shade, { raw: { width: N, height: N, channels: 3 } }).png().toFile(`${shadeDir}/${id}.png`);
console.log({ id, lo, hi, LENGTH, T0, T1 });
}
