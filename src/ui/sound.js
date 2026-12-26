// The engine is a real recording (motor.js plays it); the wind and the sea are made on the fly.
import motorUrl from './motor.js?url&no-inline';
import { store } from './store.js';
export const sound = { on: false, talking: false, sea: false, quiet: false }; let ctx, rig, last = 0, riding = false, rest = 0; const KEY = 'moh-sound';
const kept = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const muted = () => kept() === '0';
// Pink noise whose end melts into its start, so the loop has no gap and no click.
function noise(c, secs) {
  const n = Math.round(c.sampleRate * secs), x = Math.round(c.sampleRate * 1.5), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const a = new Float32Array(n + x), d = b.getChannelData(ch); let p = 0, q = 0, r = 0, sum = 0; for (let i = -9000; i < n + x; i++) { const w = Math.random() * 2 - 1; p = .99765 * p + w * .099046; q = .963 * q + w * .2965164; r = .57 * r + w * 1.0526913; if (i >= 0) a[i] = p + q + r + w * .1848; }
    for (let i = 0; i < n; i++) { const k = i / x; d[i] = k < 1 ? a[i] * Math.sin(k * Math.PI / 2) + a[n + i] * Math.cos(k * Math.PI / 2) : a[i]; sum += d[i] * d[i]; } const g = .22 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] *= g;
  }
  const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s;
}
// What a rock tunnel answers: a few early slaps, then a long dark tail.
function echo(c) {
  const n = Math.round(c.sampleRate * 1.9), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, k = .5 * Math.exp(-t * 2.2) + .05; l += ((Math.random() * 2 - 1) - l) * k; d[i] = l * Math.exp(-t * 3.1) * Math.min(1, t / .012); } for (const t of [.017, .029, .043, .061]) d[Math.round((t + ch * .003) * c.sampleRate)] += .5 * Math.exp(-t * 14); }
  const v = c.createConvolver(); v.buffer = b; return v;
}
export function build(c, url) {
  const G = v => { const g = c.createGain(); g.gain.value = v; return g; }, F = (type, f, q = .5, g = 0) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.gain.value = g; return x; };
  const a = noise(c, 11), b = noise(c, 17), out = c.createDynamicsCompressor(), body = F('lowpass', 300), bodyG = G(0), air = F('bandpass', 900, .4), airG = G(0), sea = F('lowpass', 700), seaG = G(0); out.threshold.value = -14; out.ratio.value = 3; out.attack.value = .004; out.release.value = .18;
  a.connect(F('highpass', 170)).connect(body).connect(bodyG).connect(out); b.connect(air).connect(airG).connect(out); b.connect(F('highpass', 110)).connect(sea).connect(seaG).connect(out); out.connect(c.destination); a.start(); b.start();
  // the engine: heard straight, and again from the rock when inside the tunnel
  const eng = G(0), tone = F('highshelf', 1300, .5, 5), wet = G(0); let node = null; eng.connect(tone).connect(out); tone.connect(wet).connect(echo(c)).connect(out);
  const get = async (again = 4) => { try { const r = await fetch(url); if (!r.ok) throw Error('sound ' + r.status); const file = await r.arrayBuffer(); await c.audioWorklet.addModule(motorUrl); node = new AudioWorkletNode(c, 'moh-motor', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { file } }); node.connect(eng); } catch (e) { console.warn('motor', e); if (again) setTimeout(get, 6000, again - 1); } }; if (c.audioWorklet) get();
  const to = (p, x, t, tau) => p.setTargetAtTime(x, t, tau);
  return (t, m, level, atSea) => {
    const s = Math.abs(m.v), k = Math.min(1, s / 30), go = Math.min(1, s / 2.5), w = go * (.03 + .42 * k * k), slow = .4;
    to(bodyG.gain, level * w * (m.tunnel ? 1.2 : 1), t, slow); to(airG.gain, level * go * k * k * (m.tunnel ? .25 : .5), t, slow); to(body.frequency, (m.tunnel ? 380 : 480) + k * 520, t, slow); to(air.frequency, 650 + k * 1100, t, slow);
    to(seaG.gain, atSea && !m.tunnel ? level * (.5 + .11 * Math.sin(t * .62 + Math.sin(t * .17) * 2)) * (1 - .55 * k) : 0, t, 1.1);
    to(eng.gain, level * (m.rpm > 60 ? .95 : 0), t, .06); to(tone.gain, 3 + 3.5 * m.load, t, .1); to(wet.gain, m.tunnel ? .55 : 0, t, .25);
    if (node) { to(node.parameters.get('rpm'), m.rpm, t, .03); to(node.parameters.get('load'), m.load, t, .03); }
  };
}
export function setSound(on) {
  sound.on = on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { }
  if (on && !ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); rig = build(ctx, store.base + 'sound/engine.bin'); document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : wake()); for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, wake, { capture: true, passive: true }); } if (on) ctx.resume(); last = 0;
}
const OFF = { v: 0, rpm: 0, load: 0, tunnel: false };
// Phones let sound start only when a finger is lifted, not when it lands, so every press asks again until it really runs.
function wake() { if (ctx && sound.on && riding && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => { }); }
// m: speed, rpm and load of the ride right now; nothing when nobody is riding. With nothing to play the sound card is let go, to save the battery
export function motor(m) { if (!ctx) return; const use = !!m && sound.on; if (use !== riding) { riding = use; clearTimeout(rest); if (use) wake(); else rest = setTimeout(() => ctx.suspend(), 1500); } if (ctx.state !== 'running') return; const t = ctx.currentTime; if (t - last < .03 && m) return; last = t; rig(t, m || OFF, sound.on && m ? sound.talking ? .3 : sound.quiet ? .25 : 1 : 0, sound.sea); }
