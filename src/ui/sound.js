// Wind and sea, made on the fly. No audio files.
export const sound = { on: false, talking: false, sea: false }; let ctx, rig, last = 0; const KEY = 'moh-sound';
export const wanted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
// Pink noise whose end melts into its start, so the loop has no gap and no click.
function noise(c, secs) {
  const n = Math.round(c.sampleRate * secs), x = Math.round(c.sampleRate * 1.5), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const a = new Float32Array(n + x), d = b.getChannelData(ch); let p = 0, q = 0, r = 0, sum = 0; for (let i = -9000; i < n + x; i++) { const w = Math.random() * 2 - 1; p = .99765 * p + w * .099046; q = .963 * q + w * .2965164; r = .57 * r + w * 1.0526913; if (i >= 0) a[i] = p + q + r + w * .1848; }
    for (let i = 0; i < n; i++) { const k = i / x; d[i] = k < 1 ? a[i] * Math.sin(k * Math.PI / 2) + a[n + i] * Math.cos(k * Math.PI / 2) : a[i]; sum += d[i] * d[i]; } const g = .22 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] *= g;
  }
  const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s;
}
export function build(c) {
  const G = v => { const g = c.createGain(); g.gain.value = v; return g; }, F = (type, f, q = .5) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const a = noise(c, 11), b = noise(c, 17), out = G(.75), body = F('lowpass', 300), bodyG = G(0), air = F('bandpass', 900, .4), airG = G(0), sea = F('lowpass', 700), seaG = G(0);
  a.connect(F('highpass', 45)).connect(body).connect(bodyG).connect(out); b.connect(air).connect(airG).connect(out); b.connect(F('highpass', 110)).connect(sea).connect(seaG).connect(out); out.connect(c.destination); a.start(); b.start();
  // One steady pull: louder and brighter with speed, silent only when the bike stands still.
  return (t, v, tunnel, level, atSea) => {
    const s = Math.abs(v), k = Math.min(1, s / 30), go = Math.min(1, s / 2.5), to = (p, x, tau) => p.setTargetAtTime(x, t, tau), w = go * (.3 + .7 * k), slow = .55;
    to(bodyG.gain, level * w * (tunnel ? 1.5 : 1.15), slow); to(airG.gain, level * go * k * (tunnel ? .3 : .62), slow); to(body.frequency, (tunnel ? 240 : 280) + k * 420, slow); to(air.frequency, 650 + k * 1100, slow);
    to(seaG.gain, atSea && !tunnel ? level * (.62 + .13 * Math.sin(t * .62 + Math.sin(t * .17) * 2)) * (1 - .45 * k) : 0, 1.1);
  };
}
export function setSound(on) {
  sound.on = on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { }
  if (on && !ctx) { ctx = new AudioContext({ latencyHint: 'playback' }); rig = build(ctx); document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : ctx.resume()); } if (on) ctx.resume(); last = 0;
}
export function wind(v, tunnel) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; if (t - last < .08 && v) return; last = t; rig(t, v, tunnel, sound.on ? sound.talking ? .3 : 1 : 0, sound.sea); }
