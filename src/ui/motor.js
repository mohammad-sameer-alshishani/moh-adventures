// Plays a real motorcycle. public/sound/engine.bin holds short pieces cut from a road recording of a BMW S1000R, one for every step of the revs,
// some with the gas open and some with it shut. In every piece one engine cycle (two turns of the crank) has the same length,
// so the player can follow any rpm, jump between pieces on the beat, and never cancel one with another.
// The file: 4 bytes with the length of the header, the header (sr, and per piece: samples in a cycle, cycles, place, loudness), then 4 bits a sample (IMA ADPCM).
const IX = [-1, -1, -1, -1, 2, 4, 6, 8], ST = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
function open(buf) {
  const n = new DataView(buf).getUint32(0, true), all = new Uint8Array(buf); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(all[4 + i]); const head = JSON.parse(s);
  const read = ([L, cycles, at, g]) => { const len = L * cycles, d = new Float32Array(len + 4); let v = 0, k = 30; for (let i = 0; i < len; i++) { const c = all[4 + n + at + (i >> 1)] >> (i & 1 ? 4 : 0) & 15, q = ST[k]; let x = q >> 3; if (c & 4) x += q; if (c & 2) x += q >> 1; if (c & 1) x += q >> 2; v = Math.max(-32768, Math.min(32767, v + (c & 8 ? -x : x))); k = Math.max(0, Math.min(88, k + IX[c & 7])); d[i] = v / 32768 * g; } return { L, cycles, d, rpm: head.sr * 120 / L }; };
  return { up: head.up.map(read), down: head.down.map(read) };
}
class Motor {
  constructor(sr, buf) { this.sr = sr; this.bank = open(buf); this.ph = 0; this.rpm = 0; this.load = 0; this.gas = false; this.loud = 0; this.drift = 0; this.slow = 0; this.live = []; this.last = -1; }
  // the piece nearest to these revs; now and then its neighbour, so a steady speed never turns into a loop
  near(rpm) { const l = this.gas ? this.bank.up : this.bank.down, x = Math.log(rpm) + (Math.random() - .5) * .05; let b = l[0], m = 9; for (const p of l) { const d = Math.abs(Math.log(p.rpm) - x); if (d < m) { m = d; b = p; } } return b; }
  start(fast) {
    const p = this.near(this.rpm), pace = this.rpm / 120, fade = Math.max(.5, (fast ? .045 : .075) * pace), room = p.cycles - 2, len = Math.max(1, Math.min(room - fade, (this.rpm < 1700 ? .5 : .24) * (.8 + Math.random() * .5) * pace)); // in cycles
    const free = Math.max(1, Math.floor(room - len - fade)); let c = Math.floor(Math.random() * free); if (c === this.last && free > 1) c = (c + 1) % free; this.last = c; for (const g of this.live) if (g.end > this.ph) { g.end = this.ph; g.fade = fade; }
    this.live.push({ p, gas: this.gas, from: c - Math.floor(this.ph), born: this.ph, rise: this.live.length ? fade : 0, end: this.ph + len, fade });
  }
  // rpm and load are where the engine should be at the end of this block
  render(out, rpm, load) {
    for (let i = 0; i < out.length; i++) {
      this.rpm += (rpm - this.rpm) * .0012; this.load += (load - this.load) * .0018; if (this.rpm < 300) { out[i] = 0; this.live.length = 0; continue; }
      if (!(i & 31)) {
        this.drift += (Math.random() - .5) * .002 - this.drift * .004; this.slow += (Math.random() - .5) * .0011 - this.slow * .001; const was = this.gas; if (this.load > .2) this.gas = true; else if (this.load < .1) this.gas = false;
        const g = this.live[this.live.length - 1], off = g && Math.abs(Math.log(this.rpm / g.p.rpm)); if (!g || this.ph >= g.end) this.start(false); else if (this.ph > g.born + g.rise && (was !== this.gas || g.gas !== this.gas || off > .1 && off < 9 && this.near(this.rpm) !== g.p)) this.start(true);
      }
      this.ph += this.rpm / 120 / this.sr * (1 + this.drift * (this.rpm < 1800 ? 1.2 : .3) + this.slow); let y = 0;
      for (let k = this.live.length - 1; k >= 0; k--) {
        const g = this.live[k], ph = this.ph; if (ph >= g.end + g.fade) { this.live.splice(k, 1); continue; } let w = ph < g.born + g.rise ? .5 - .5 * Math.cos((ph - g.born) / g.rise * Math.PI) : 1; if (ph > g.end) w *= .5 + .5 * Math.cos((ph - g.end) / g.fade * Math.PI);
        const x = (g.from + ph) * g.p.L, a = Math.floor(x), f = x - a, d = g.p.d, p0 = d[a - 1] || 0, p1 = d[a] || 0, p2 = d[a + 1] || 0, p3 = d[a + 2] || 0, m = (p2 - p0) / 2, q = (p3 - p1) / 2; y += w * (((2 * (p1 - p2) + m + q) * f + 3 * (p2 - p1) - 2 * m - q) * f * f + m * f + p1);
      }
      const high = Math.min(1, Math.max(0, (this.rpm - 1200) / 7300)), want = (.5 + .5 * high) * (this.gas ? .8 + .3 * this.load : .62) * (1 + this.slow * 9); this.loud += (want - this.loud) * .0009; out[i] = y * this.loud;
    }
  }
}
if (typeof registerProcessor === 'function') registerProcessor('moh-motor', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 14000, automationRate: 'k-rate' }, { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor(o) { super(); this.m = new Motor(sampleRate, o.processorOptions.file); }
  process(_, outs, p) { this.m.render(outs[0][0], p.rpm[0], p.load[0]); return true; }
}); else globalThis.Motor = Motor;
