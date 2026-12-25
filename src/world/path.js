// The roads. Shared by the terrain baker (node) and the site, so both agree on every metre.
export const SIZE = 3000, START = 420;
const ease = (s, L) => { const t = Math.min(1, Math.max(0, s / L)); return t * t * (3 - 2 * t); };
// p: control points. tun: where the tunnel starts and ends. y: road height. rails: guard rail on the left. az: where the sun stands. sea: water on the left.
export const ROUTES = {
  pass: {
    p: [[-1290, 1180], [-1050, 1050], [-820, 900], [-650, 690], [-700, 450], [-560, 220], [-310, 120], [-120, -20], [60, -150], [300, -320], [470, -430], [640, -410], [810, -520], [900, -720], [980, -900]],
    tun: [[-120, -20], [300, -320]], y: (s, L) => 100 + 95 * ease(s, L) + 7 * Math.sin(s / 190) + 2.5 * Math.sin(s / 71), rails: L => [[640, 1010], [1180, 1560], [2150, 2480], [L - 230, L - 60]], az: { sunrise: 2.62, sunset: 2.45, day: 2.05 }
  },
  canyon: {
    p: [[-60, 1500], [-120, 1400], [60, 1230], [-110, 1040], [90, 850], [250, 660], [70, 480], [-130, 330], [-60, 120], [40, -80], [-20, -300], [-190, -480], [-20, -680], [170, -850], [10, -1050], [-90, -1230], [-40, -1420], [0, -1500]],
    tun: [[-60, 120], [-20, -300]], y: (s, L) => 90 + 46 * ease(s, L) + 3 * Math.sin(s / 170) + 1.4 * Math.sin(s / 63), rails: () => [], az: { sunrise: -1.2, sunset: 2.2, day: -2.05 }, fill: 1
  },
  cliff: {
    p: [[80, 1500], [40, 1400], [190, 1210], [40, 1010], [-70, 830], [90, 640], [190, 460], [60, 260], [-90, 90], [-150, -110], [-60, -330], [110, -500], [10, -710], [-130, -890], [30, -1080], [130, -1260], [60, -1420], [40, -1500]],
    tun: [[-90, 90], [-60, -330]], y: (s, L) => 195 + 105 * ease(s, L) + 6 * Math.sin(s / 210) + 2 * Math.sin(s / 77), rails: (L, a, b) => [[60, a - 24], [b + 24, L - 60]], az: { sunrise: -2.7, sunset: -2.45, day: -2.05 }, view: true
  },
  coast: {
    p: [[260, 1500], [180, 1400], [30, 1190], [170, 960], [50, 740], [210, 520], [180, 290], [60, 80], [-20, -140], [10, -360], [120, -560], [20, -790], [150, -1010], [60, -1230], [0, -1420], [-20, -1500]],
    tun: [[60, 80], [10, -360]], y: (s, L) => 36 + 9 * Math.sin(s / 260 + .6) + 4 * Math.sin(s / 97), rails: (L, a, b) => [[a - 150, a - 24], [b + 24, b + 110]], az: { sunrise: -2.75, sunset: -2.35, day: -2.5 }, sea: true, view: true
  }
};
export let LENGTH = 0, RX, RZ, T0 = 0, T1 = 0, END = 0, ROUTE, ROUTE_ID = '';

export function setRoute(id) {
  if (!ROUTES[id]) id = 'pass'; if (id === ROUTE_ID) return id; ROUTE_ID = id; ROUTE = ROUTES[id];
  const P = ROUTE.p, xs = [], zs = [], raw = [0];
  for (let i = 1; i < P.length - 2; i++) {
    const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let k = 0; k < 400; k++) {
      const t = k / 400, t2 = t * t, t3 = t2 * t;
      const f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      xs.push(f(0)); zs.push(f(1));
      const n = xs.length; if (n > 1) raw.push(raw[n - 2] + Math.hypot(xs[n - 1] - xs[n - 2], zs[n - 1] - zs[n - 2]));
    }
  }
  LENGTH = Math.floor(raw[raw.length - 1]); RX = new Float32Array(LENGTH + 1); RZ = new Float32Array(LENGTH + 1);
  for (let s = 0, i = 0; s <= LENGTH; s++) {
    while (i < raw.length - 2 && raw[i + 1] < s) i++;
    const f = (s - raw[i]) / (raw[i + 1] - raw[i]);
    RX[s] = xs[i] + (xs[i + 1] - xs[i]) * f; RZ[s] = zs[i] + (zs[i + 1] - zs[i]) * f;
  }
  const nearest = ([x, z]) => { let b = 0, m = 1e9; for (let s = 0; s <= LENGTH; s++) { const d = (RX[s] - x) ** 2 + (RZ[s] - z) ** 2; if (d < m) { m = d; b = s; } } return b; };
  T0 = nearest(ROUTE.tun[0]) + 25; T1 = nearest(ROUTE.tun[1]) - 25; END = LENGTH - 130; return id;
}
export const roadY = s => ROUTE.y(s, LENGTH);
export function at(s, o = {}) {
  s = Math.min(LENGTH - 1.001, Math.max(0, s)); const i = Math.floor(s), f = s - i;
  o.x = RX[i] + (RX[i + 1] - RX[i]) * f; o.z = RZ[i] + (RZ[i + 1] - RZ[i]) * f; o.y = roadY(s);
  const a = Math.max(0, i - 4), b = Math.min(LENGTH, i + 5), ax = RX[b] - RX[a], az = RZ[b] - RZ[a], l = Math.hypot(ax, az);
  o.tx = ax / l; o.tz = az / l; o.ty = (roadY(s + 2) - roadY(s - 2)) / 4;
  return o;
}
setRoute('pass');
