// Real rides from GPX files. Everything happens in the browser; only the shortened line is ever saved.
const RAD = Math.PI / 180, km = (a, b) => { const x = (b[1] - a[1]) * RAD * Math.cos((a[0] + b[0]) / 2 * RAD), y = (b[0] - a[0]) * RAD; return Math.hypot(x, y) * 6371; };
export function readGpx(text) {
  const x = new DOMParser().parseFromString(text, 'application/xml'); if (x.querySelector('parsererror') || x.documentElement.localName !== 'gpx') throw Error('هالملف مش GPX. من Strava افتح الرحلة، وبعدها Export GPX.');
  const all = (n, r = x) => [...r.getElementsByTagNameNS('*', n)], pt = p => { const e = all('ele', p)[0]; return [+p.getAttribute('lat'), +p.getAttribute('lon'), e ? +e.textContent : NaN]; }, ok = p => Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && (p[0] || p[1]);
  let segs = all('trkseg').map(s => all('trkpt', s).map(pt).filter(ok)); if (!segs.some(s => s.length > 1)) segs = all('rte').map(s => all('rtept', s).map(pt).filter(ok)); segs = segs.filter(s => s.length > 1); if (!segs.length) throw Error('الملف ما فيه مسار. تأكد إنه الرحلة نفسها مش بس نقاط.');
  const t = all('trkpt')[0] && all('time', all('trkpt')[0])[0], d = t && new Date(t.textContent), two = n => String(n).padStart(2, '0');
  return { segs, date: d && !isNaN(d) ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` : '', ...measure(segs) };
}
function measure(segs) {
  let dist = 0, up = 0; for (const s of segs) { let ref = null; for (let i = 0; i < s.length; i++) { if (i) dist += km(s[i - 1], s[i]); let e = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(s.length - 1, i + 3); k++) if (!isNaN(s[k][2])) { e += s[k][2]; n++; } if (!n) continue; e /= n; if (ref == null || e < ref) ref = e; else if (e > ref + 4) { up += e - ref; ref = e; } } }
  return { km: Math.round(dist * 10) / 10, up: Math.round(up) };
}
// The hidden circle is never centred on the real start: each device shifts it by its own secret, so the circle does not point at your door.
function shift() { let v; try { v = JSON.parse(localStorage.getItem('moh-hide')); } catch { } if (!v?.f) { const r = crypto.getRandomValues(new Uint32Array(2)); v = { a: r[0] / 2 ** 32 * 6.2832, f: .25 + r[1] / 2 ** 32 * .45 }; try { localStorage.setItem('moh-hide', JSON.stringify(v)); } catch { } } return v; }
export function shorten(g, hide) {
  const { a, f } = shift(), first = g.segs[0][0], lastS = g.segs[g.segs.length - 1], last = lastS[lastS.length - 1], c = [first, last].map(p => [p[0] + Math.sin(a) * f * hide / 111.2, p[1] + Math.cos(a) * f * hide / (111.2 * Math.max(.05, Math.cos(p[0] * RAD)))]);
  const out = []; for (const s of g.segs) { let cur = []; const cut = () => { if (cur.length > 1) out.push(cur); cur = []; }; s.forEach((p, i) => { // long gaps between points must not jump across the circle either
    const near = q => c.some(k => km(q, k) < hide), prev = s[i - 1]; if (near(p)) return cut(); if (cur.length && prev) { const n = Math.min(200, Math.ceil(km(prev, p) / (hide / 4))); for (let j = 1; j < n; j++) if (near([prev[0] + (p[0] - prev[0]) * j / n, prev[1] + (p[1] - prev[1]) * j / n])) { cut(); break; } } cur.push(p); }); cut(); }
  if (!out.length) throw Error('المسار أقصر من المسافة المخفية. اختار مسافة أقل.');
  const pts = out.flat(), size = km([Math.min(...minmax(pts, 0)), Math.min(...minmax(pts, 1))], [Math.max(...minmax(pts, 0)), Math.max(...minmax(pts, 1))]); let eps = Math.max(.004, size / 900), r; do { r = out.map(s => simplify(s, eps)); eps *= 1.5; } while (r.reduce((n, s) => n + s.length, 0) > 500);
  return { p: r.map(encode), km: g.km, up: g.up };
}
const minmax = (pts, k) => { let a = 1e9, b = -1e9; for (const p of pts) { if (p[k] < a) a = p[k]; if (p[k] > b) b = p[k]; } return [a, b]; };
function simplify(s, eps) { // Douglas-Peucker without recursion
  const keep = new Uint8Array(s.length), st = [[0, s.length - 1]]; keep[0] = keep[s.length - 1] = 1; const c = Math.cos(s[0][0] * RAD) * 111.2;
  while (st.length) { const [a, b] = st.pop(), ax = s[a][1] * c, ay = s[a][0] * 111.2, dx = s[b][1] * c - ax, dy = s[b][0] * 111.2 - ay, l = dx * dx + dy * dy; let m = eps, k = -1; for (let i = a + 1; i < b; i++) { const px = s[i][1] * c - ax, py = s[i][0] * 111.2 - ay, t = l ? Math.min(1, Math.max(0, (px * dx + py * dy) / l)) : 0, d = Math.hypot(px - t * dx, py - t * dy); if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return s.filter((_, i) => keep[i]);
}
export function encode(s) { let o = '', a = 0, b = 0; const w = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; for (const p of s) { const x = Math.round(p[0] * 1e4), y = Math.round(p[1] * 1e4); w(x - a); w(y - b); a = x; b = y; } return o; }
export function decode(t) { const r = []; let i = 0, a = 0, b = 0; const n = () => { let v = 0, s = 0, c; do { c = t.charCodeAt(i++) - 63; v |= (c & 31) << s; s += 5; } while (c >= 32 && i < t.length); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < t.length) { a += n(); b += n(); r.push([a / 1e4, b / 1e4]); } return r; }
export const lines = t => (t?.p || []).map(decode).filter(s => s.length > 1);
// Where the pin goes: the point furthest from the start and the end, so it never lands near home.
export function farthest(t) { const s = lines(t), a = s[0][0], z = s[s.length - 1].at(-1); let b = a, m = -1; for (const p of s.flat()) { const d = Math.min(km(p, a), km(p, z)); if (d > m) { m = d; b = p; } } return b; }
export const stats = t => [`${t.km.toLocaleString('en')}\u00a0كم`, t.up > 0 && `صعود\u00a0${t.up.toLocaleString('en')}\u00a0م`].filter(Boolean).join('، ');
// A small drawing of the ride. at(f) lights it up to that fraction and moves the dot.
export function drawing(t, w = 168, h = 112) {
  const segs = lines(t), all = segs.flat(), [a0, a1] = minmax(all, 0), [b0, b1] = minmax(all, 1), c = Math.cos((a0 + a1) / 2 * RAD), pad = 12, k = Math.min((w - pad * 2) / Math.max(1e-6, (b1 - b0) * c), (h - pad * 2) / Math.max(1e-6, a1 - a0)), ox = (w - (b1 - b0) * c * k) / 2, oy = (h - (a1 - a0) * k) / 2;
  const P = segs.map(s => s.map(p => [ox + (p[1] - b0) * c * k, oy + (a1 - p[0]) * k])), el = (n, o) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const q in o) e.setAttribute(q, o[q]); return e; }, d = s => 'M' + s.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, class: 'trk', 'aria-hidden': 'true' }), base = el('path', { d: P.map(d).join(''), class: 'b' }), done = el('path', { class: 'd' }), dot = el('circle', { r: 4.5 }); svg.append(base, done, dot);
  let total = 0; const L = P.map(s => s.map((p, i) => i ? total += Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : total)); let was = -1;
  const at = f => { f = Math.min(1, Math.max(0, f)); if (Math.abs(f - was) < .002) return; was = f; const g = f * total, out = []; let q = P[0][0]; for (let s = 0; s < P.length; s++) { if (L[s][0] > g) break; const o = [P[s][0]]; q = P[s][0]; for (let i = 1; i < P[s].length; i++) { if (L[s][i] <= g) { o.push(q = P[s][i]); continue; } const u = (g - L[s][i - 1]) / (L[s][i] - L[s][i - 1] || 1), a = P[s][i - 1], b = P[s][i]; o.push(q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); break; } out.push(d(o)); } done.setAttribute('d', out.join('')); dot.setAttribute('cx', q[0].toFixed(1)); dot.setAttribute('cy', q[1].toFixed(1)); }; at(0);
  return { svg, at };
}
