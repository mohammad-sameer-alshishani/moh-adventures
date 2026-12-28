import * as THREE from 'three';
// The colour of the sky, worked out instead of picked: sunlight that air scatters on its way to the eye (Rayleigh), after the long way through the
// atmosphere has taken its blue, with a little ozone. Worked out once for each hour into a small picture that every material reads.
const W = 48, H = 32, RG = 6360, RT = 6420, HR = 8, B = [5.8e-3, 13.5e-3, 33.1e-3], O = [.65e-3, 1.881e-3, .085e-3], STEPS = 24, LIGHT = 8; // kilometres
const data = new Uint16Array(W * H * 4), tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter;
export const AIR = { uAirT: { value: tex }, uAir: { value: 0 } };
const out = (y, dy, r) => { const b = y * dy, c = y * y - r * r; return -b + Math.sqrt(Math.max(0, b * b - c)); }; // how far to the edge of the air
const ozone = h => Math.max(0, 1 - Math.abs(h - 25) / 15);
// el: how high the sun is, in radians. like(y): the brightness wanted at each height, so the exposure of every hour stays as it was.
// dust: how much thicker the air is on the way in from the sun, which is what turns a low sun orange.
export function bakeAir(el, like, dust = 1) {
  const sx = Math.cos(el), sy = Math.sin(el), c = new Float32Array(W * H * 3); let had = 0, want = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = Math.max(.002, (j / (H - 1)) ** 2), f = i / (W - 1) * 2 - 1, r = Math.sqrt(1 - y * y), dx = r * f, dz = r * Math.sqrt(Math.max(0, 1 - f * f)), T = out(RG + .9, y, RT), mu = dx * sx + y * sy, ph = .0597 * (1 + mu * mu); let odR = 0, odO = 0; const s = [0, 0, 0], k = (j * W + i) * 3;
    for (let q = 0; q < STEPS; q++) {
      const a = (q / STEPS) ** 2 * T, b = ((q + 1) / STEPS) ** 2 * T, t = (a + b) / 2, d = b - a, px = dx * t, py = RG + .9 + y * t, pz = dz * t, R = Math.hypot(px, py, pz), h = R - RG, den = Math.exp(-h / HR); odR += den * d; odO += ozone(h) * d;
      const m = (px * sx + py * sy) / R, L = out(R, m, RT); let lr = 0, lo = 0; for (let n = 0; n < LIGHT; n++) { const u = (n + .5) / LIGHT * L, g = Math.sqrt(R * R + u * u + 2 * R * u * m) - RG; lr += Math.exp(-Math.max(0, g) / HR) * L / LIGHT; lo += ozone(g) * L / LIGHT; }
      for (let n = 0; n < 3; n++) { const tr = Math.exp(-B[n] * (odR - den * d / 2 + lr * dust) - O[n] * (odO + lo)); s[n] += B[n] * den * d * (ph * tr + .022 * Math.exp(-B[n] * (odR + lr * .35))); } // the last part: light that was scattered more than once
    }
    for (let n = 0; n < 3; n++) c[k + n] = s[n]; const w = y * Math.sqrt(y) + .02; had += (s[0] * .3 + s[1] * .59 + s[2] * .11) * w; want += like(y) * w;
  }
  const g = want / had, hf = THREE.DataUtils.toHalfFloat; for (let k = 0; k < W * H; k++) { for (let n = 0; n < 3; n++) data[k * 4 + n] = hf(Math.min(60, c[k * 3 + n] * g)); data[k * 4 + 3] = 15360; } tex.needsUpdate = true;
}
