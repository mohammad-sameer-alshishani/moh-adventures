// One engine for both the clock and the sound, with six gears. No three.js in here, so node can test it.
const TOP = [0, 45, 70, 98, 130, 165, 205], RED = 10600, IDLE = 1250; // TOP: km/h in each gear at the red line
export function makeEngine() {
  const e = { rpm: 0, gear: 0, load: 0, on: false, shift: 0, since: 0 }; let pause = 0;
  e.stop = () => { e.on = false; e.rpm = e.load = e.gear = e.shift = e.since = 0; };
  // v in m/s, pull from -1 (brakes) to 1 (full gas)
  e.update = (dt, v, pull) => {
    if (!e.on) return e; e.since += dt; const k = Math.max(0, v) * 3.6, at = g => RED * k / TOP[g]; pause -= dt;
    if (k < 1.5 && pull <= 0 || v < -.05) e.gear = 0; else if (!e.gear) e.gear = 1; // rolling backwards is done with the feet, in neutral
    else if (e.shift <= 0 && pause <= 0) {
      const up = 3600 + 5300 * Math.max(0, pull), low = 2100 + 1900 * Math.max(0, pull);
      if (e.gear < 6 && at(e.gear) > up) { e.gear++; e.shift = .16; pause = .5; } else if (e.gear > 1 && at(e.gear) < low) { e.gear--; e.shift = -.16; pause = .3; }
    }
    if (e.shift > 0) e.shift = Math.max(0, e.shift - dt); else if (e.shift < 0) e.shift = Math.min(0, e.shift + dt);
    const slip = e.gear === 1 && pull > 0 ? 3400 - k * 30 : 0, want = e.gear ? Math.max(IDLE + 100, slip, at(e.gear)) : IDLE;
    const load = e.shift > 0 ? 0 : e.shift < 0 ? .55 : e.gear ? Math.max(0, pull) : 0; // the gas is closed for a moment between gears, and blipped on the way down
    e.rpm += (want - e.rpm) * (1 - Math.exp(-dt * (e.gear ? 11 : 3.5))); e.load += (load - e.load) * (1 - Math.exp(-dt * 14)); return e;
  };
  return e;
}
