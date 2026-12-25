// App icons: the site's own Earth with the orange mountain in front. Run: node tools/icons.mjs
import sharp from 'sharp'; import fs from 'fs';
const N = 1024, { data: E, info: { width: W, height: H } } = await sharp('public/earth/day.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
async function draw(out, size, R, mask) {
  const b = Buffer.alloc(N * N * 3), la = 24 * Math.PI / 180, lo = 38 * Math.PI / 180, cx = N / 2, cy = N * (mask ? .47 : .46), L = [-.5, .55, .67];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x - cx) / R, v = (cy - y) / R, r = Math.hypot(u, v), o = (y * N + x) * 3; let c = [6, 10, 18]; const g = Math.exp(-Math.max(0, r - 1) * 11) * (.45 + .55 * Math.max(0, (v - u) * .7 / Math.max(r, .01))); if (r >= 1) c = [6 + 60 * g, 10 + 130 * g, 18 + 225 * g];
    if (r < 1.004) { const z = Math.sqrt(Math.max(0, 1 - r * r)), Y = v * Math.cos(la) + z * Math.sin(la), Z = z * Math.cos(la) - v * Math.sin(la), lat = Math.asin(Math.max(-1, Math.min(1, Y))), lon = lo + Math.atan2(u, Z); const px = ((Math.floor((lon / (2 * Math.PI) + .5) * W) % W) + W) % W, py = Math.min(H - 1, Math.floor((.5 - lat / Math.PI) * H)), i = (py * W + px) * 3, d = Math.max(.1, u * L[0] + v * L[1] + z * L[2]) * 1.75, f = Math.pow(1 - z, 3); const s = [E[i] * d + 70 * f, E[i + 1] * d + 130 * f, E[i + 2] * d + 220 * f], k = Math.min(1, Math.max(0, (1.004 - r) * 120)); c = c.map((q, j) => q * (1 - k) + s[j] * k); }
    for (let j = 0; j < 3; j++) b[o + j] = Math.min(255, c[j]);
  }
  const k = mask ? .72 : .92, m = `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc35a"/><stop offset="1" stop-color="#ff9a1f"/></linearGradient><clipPath id="r"><rect width="${N}" height="${N}" rx="${mask ? 0 : 224}"/></clipPath></defs><g transform="translate(${N / 2 * (1 - k)} ${N * (mask ? .2 : .06)}) scale(${k * N / 32})"><path d="M2.4 27 12 12.5l4.8 7.2 3-3.8L29.6 27z" fill="url(#a)" stroke="#060a12" stroke-width="1" stroke-linejoin="round"/></g></svg>`;
  let img = sharp(b, { raw: { width: N, height: N, channels: 3 } }).composite([{ input: Buffer.from(m) }]).png(); img = sharp(await img.toBuffer()); if (!mask) img = img.ensureAlpha().composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}"><rect width="${N}" height="${N}" rx="224"/></svg>`), blend: 'dest-in' }]);
  await sharp(await img.png().toBuffer()).resize(size).png({ palette: true, quality: 92 }).toFile(out);
}
fs.mkdirSync('public/icons', { recursive: true });
await Promise.all([draw('public/icons/icon-192.png', 192, 430), draw('public/icons/icon-512.png', 512, 430), draw('public/icons/mask-512.png', 512, 330, true)]);
