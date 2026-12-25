// Wind only, made on the fly. No audio files.
let ctx, gain, low, surf; export const sound = { on: false, talking: false, sea: false };
export function toggleSound() {
  if (!ctx) { ctx = new AudioContext(); const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.2 * Math.min(1, i / 9000, (n - i) / 9000); } const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; low = ctx.createBiquadFilter(); low.type = 'lowpass'; gain = ctx.createGain(); gain.gain.value = 0; s.connect(low).connect(gain).connect(ctx.destination); surf = ctx.createGain(); surf.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; s.connect(lp).connect(surf).connect(ctx.destination); s.start(); }
  ctx.resume(); return sound.on = !sound.on;
}
export function wind(v, tunnel) { if (!ctx) return; const k = Math.min(1, Math.abs(v) / 30), t = ctx.currentTime, q = sound.on ? sound.talking ? .3 : 1 : 0; gain.gain.setTargetAtTime(q * (.07 + k * (tunnel ? .75 : .5)), t, .25); surf.gain.setTargetAtTime(sound.sea && !tunnel ? q * (.16 + .42 * Math.pow(.5 + .5 * Math.sin(t * .75 + Math.sin(t * .21) * 2), 3)) : 0, t, .3); low.frequency.setTargetAtTime(tunnel ? 260 + k * 700 : 380 + k * 1500, t, .25); }
