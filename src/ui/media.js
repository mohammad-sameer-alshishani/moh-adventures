export const MAX_VIDEO = 45 * 1048576;
// HEIC, WebP and PNG keep the same block behind an 'Exif', 'EXIF' or 'eXIf' marker
function findExif(b, set) { for (let i = 10; i < b.length - 20; i++) { const ii = b[i] === 73 && b[i + 1] === 73 && b[i + 2] === 42 && b[i + 3] === 0, mm = b[i] === 77 && b[i + 1] === 77 && b[i + 2] === 0 && b[i + 3] === 42; if (!ii && !mm) continue; if (/exif/i.test(String.fromCharCode(...b.subarray(i - 10, i)))) { set(new DataView(b.buffer)); return i; } } return -1; }
export async function readExif(file) { // only what we need: date and GPS
  let d = new DataView(await file.slice(0, 262144).arrayBuffer()); const out = {}; try {
    let o = 2; if (d.getUint16(0) !== 0xFFD8) { o = file.size < 6e7 ? findExif(new Uint8Array(await file.arrayBuffer()), v => { d = v; }) : -1; if (o < 0) return out; } else while (o < d.byteLength - 10) { const mk = d.getUint16(o), len = d.getUint16(o + 2); if (mk === 0xFFE1 && d.getUint32(o + 4) === 0x45786966) { o += 10; break; } if ((mk & 0xFF00) !== 0xFF00 || mk === 0xFFDA) return out; o += 2 + len; }
    const le = d.getUint16(o) === 0x4949, u16 = p => d.getUint16(p, le), u32 = p => d.getUint32(p, le); if (u16(o + 2) !== 42) return out;
    const ifd = p => { const m = {}; const n = u16(p); for (let i = 0; i < n && i < 200; i++) { const e = p + 2 + i * 12; m[u16(e)] = e; } return m; }, main = ifd(o + u32(o + 4));
    const str = e => { const n = u32(e + 4), p = n > 4 ? o + u32(e + 8) : e + 8; let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(d.getUint8(p + i)); return s; };
    if (main[0x8769]) { const x = ifd(o + u32(main[0x8769] + 8)); if (x[0x9003]) { const m = str(x[0x9003]).match(/^(\d{4}):(\d\d):(\d\d)(?: (\d\d))?/); if (m) { out.date = `${m[1]}-${m[2]}-${m[3]}`; if (m[4]) out.hour = +m[4]; } } }
    if (main[0x8825]) { const g = ifd(o + u32(main[0x8825] + 8)), deg = e => { const p = o + u32(e + 8), r = i => u32(p + i * 8) / (u32(p + i * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; }; if (g[2] && g[4]) { const a = deg(g[2]) * (str(g[1])[0] === 'S' ? -1 : 1), b = deg(g[4]) * (str(g[3])[0] === 'W' ? -1 : 1); if (Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a || b)) { out.lat = a; out.lng = b; } } }
  } catch { } return out;
}
const enc = (c, q) => new Promise((ok, no) => c.toBlob(b => { if (b?.type === 'image/webp') return ok(b); c.toBlob(j => j ? ok(j) : no(Error('encode')), 'image/jpeg', q); }, 'image/webp', q));
const draw = (src, w, h, max) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; };
// One size of the picture. Its canvas is emptied at once: forty big ones waiting to be cleaned up are too much for a phone.
const sized = async (src, w, h, max, q) => { const c = draw(src, w, h, max), r = { w: c.width, h: c.height }; try { r.blob = await enc(c, q); return r; } finally { c.width = c.height = 0; } };
// Redrawing the picture drops every hidden tag in it, GPS included.
export async function processImage(file) {
  let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw Error(/hei[cf]/i.test(file.name + file.type) ? 'صورة HEIC ما بتنفتح بهالمتصفح. حوّلها JPG، أو ارفعها من الآيفون مباشرة.' : 'هالملف مش صورة بنقدر نفتحها.'); }
  try { const big = await sized(b, b.width, b.height, 2400, .85), small = await sized(b, b.width, b.height, 1280, .8); return { kind: 'image', w: big.w, h: big.h, full: big.blob, small: small.blob }; } finally { b.close(); }
}
export function scrubLocation(bytes) { // phones write coordinates like +31.9539+035.9106/ inside videos; blank the digits in place
  let n = 0; const dig = c => c >= 48 && c <= 57; for (let i = 0; i < bytes.length - 16; i++) { if (bytes[i] !== 43 && bytes[i] !== 45) continue; let j = i + 1; const run = () => { const s = j; while (j < bytes.length && dig(bytes[j])) j++; return j - s; }; if (run() !== 2 || bytes[j++] !== 46 || run() < 2 || (bytes[j] !== 43 && bytes[j] !== 45)) continue; j++; if (run() !== 3 || bytes[j++] !== 46 || run() < 2) continue; if (bytes[j] === 43 || bytes[j] === 45) { j++; run(); if (bytes[j] === 46) { j++; run(); } } for (let k = i; k < j; k++) if (dig(bytes[k])) bytes[k] = 48; n++; i = j; } return n;
}
export async function processVideo(file) {
  if (file.size > MAX_VIDEO) throw Error(`الفيديو ${Math.round(file.size / 1048576)} ميجا، والحد 45. قصّره، أو ارفعه على يوتيوب وحط رابطه هون.`);
  const by = new Uint8Array(await file.arrayBuffer()); scrubLocation(by); const ext = /webm/.test(file.type) ? 'webm' : 'mp4', full = new Blob([by], { type: 'video/' + ext }), url = URL.createObjectURL(full), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
  try { await new Promise((ok, no) => { const t = setTimeout(() => no(Error('t')), 15000); v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); }; v.onseeked = () => { clearTimeout(t); ok(); }; v.onerror = () => { clearTimeout(t); no(Error('v')); }; v.src = url; }); return { kind: 'video', ext, w: v.videoWidth, h: v.videoHeight, full, small: (await sized(v, v.videoWidth, v.videoHeight, 1280, .8)).blob }; }
  catch { throw Error('المتصفح ما قدر يشغل هالفيديو. جرب MP4 عادي (H.264).'); } finally { v.removeAttribute('src'); URL.revokeObjectURL(url); }
}
export const youtubeId = s => { try { const u = new URL(s.trim()); const host = u.hostname.replace(/^(www|m)\./, ''); const id = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] : null; return /^[\w-]{11}$/.test(id || '') ? id : null; } catch { return null; } };
export const parseCoords = s => { const m = s.match(/(-?\d{1,3}(?:\.\d+)?)\s*[,،\s]\s*(-?\d{1,3}(?:\.\d+)?)/); if (!m) return null; const a = +m[1], b = +m[2]; return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null; };
