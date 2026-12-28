import * as THREE from 'three';
import { mat } from './sky.js';
// The birds. The body is a rough cage of a few corners, smoothed by subdivision (Catmull and Clark's); the wings and the tail are groomed feather by feather.
// Forward is +Z. Each feather hangs on a bone of the wing by its root, so a beat moves it the way it moves on a real bird.

// cage: { v: [[x,y,z, r,g,b],…], f: [[a,b,c,d],…] }. Every round splits each face around its middle and pulls the corners in.
export function subdivide({ v, f }, times = 2) {
  for (let r = 0; r < times; r++) {
    const D = v[0].length, avg = (...p) => Array.from({ length: D }, (_, i) => p.reduce((s, q) => s + q[i], 0) / p.length), mid = f.map(q => avg(...q.map(i => v[i]))), E = new Map(), key = (a, b) => a < b ? a + '_' + b : b + '_' + a, out = [], nf = [], at = v.map(() => ({ f: [], e: [], rim: [] }));
    f.forEach((q, k) => q.forEach((a, i) => { const b = q[(i + 1) % q.length], n = key(a, b); if (!E.has(n)) E.set(n, { a, b, f: [] }); E.get(n).f.push(k); at[a].f.push(k); }));
    for (const e of E.values()) { const m = avg(v[e.a], v[e.b]); at[e.a].e.push(m); at[e.b].e.push(m); if (e.f.length < 2) { at[e.a].rim.push(m); at[e.b].rim.push(m); } e.p = e.f.length > 1 ? avg(v[e.a], v[e.b], mid[e.f[0]], mid[e.f[1]]) : m; }
    v.forEach((p, i) => { const q = at[i], n = q.f.length; if (q.rim.length > 1) { const m = avg(q.rim[0], q.rim[1]); out.push(p.map((x, k) => x * .5 + m[k] * .5)); } else { const F = avg(...q.f.map(k => mid[k])), M = avg(...q.e); out.push(p.map((x, k) => (F[k] + 2 * M[k] + (n - 3) * x) / n)); } });
    const f0 = out.length; out.push(...mid); for (const e of E.values()) { e.i = out.length; out.push(e.p); }
    f.forEach((q, k) => q.forEach((a, i) => nf.push([a, E.get(key(a, q[(i + 1) % q.length])).i, f0 + k, E.get(key(q[(i + q.length - 1) % q.length], a)).i]))); v = out; f = nf;
  }
  return { v, f };
}
const hex = h => new THREE.Color(h).toArray(), mixc = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), W = [.5, .075, .2], S = [.06, .05, .1]; // wrist, shoulder
// Square rings along a line, joined into a cage and shut at both ends.
const tubeCage = rings => { const v = [], f = []; rings.forEach(([x, y, z, w, h, c], j) => { for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) v.push([x + a * w, y + b * h, z, ...hex(c)]); if (j) for (let i = 0; i < 4; i++) f.push([(j - 1) * 4 + i, (j - 1) * 4 + (i + 1) % 4, j * 4 + (i + 1) % 4, j * 4 + i]); }); const n = v.length - 4; f.unshift([3, 2, 1, 0]); f.push([n, n + 1, n + 2, n + 3]); return { v, f }; };

export function groom(full = true) {
  const pos = [], nor = [], col = [], aF = [], id = []; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const put = (geo, root) => { const k = pos.length / 3, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(geo.v.flatMap(p => p.slice(0, 3)), 3)); g.setIndex(geo.f.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])); g.computeVertexNormals(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); geo.v.forEach((p, i) => { col.push(...p.slice(3, 6)); aF.push(...(geo.t?.[i] || [0, 0]), root, 0); }); for (const i of g.index.array) id.push(i + k); };
  const lv = full ? 2 : 1;
  // body, neck, head and the hooked beak
  put(subdivide(tubeCage([[0, .004, -.4, .03, .016, '#221a13'], [0, 0, -.24, .1, .075, '#352a20'], [0, -.012, -.04, .15, .125, '#3a2e23'], [0, -.006, .13, .14, .118, '#3d3125'], [0, .016, .25, .088, .09, '#5e4932'], [0, .036, .335, .072, .076, '#94714a'], [0, .044, .42, .07, .07, '#866541'], [0, .036, .475, .042, .046, '#5c4630'], [0, .028, .505, .02, .03, '#c99a22'], [0, .014, .545, .012, .022, '#3a3630'], [0, -.012, .56, .005, .008, '#141210']]), lv), 0);
  for (const s of [-1, 1]) {
    if (full) { put(subdivide(tubeCage([[s * .042, .06, .432, .009, .009, '#0c0803'], [s * .046, .06, .45, .009, .009, '#0c0803']]), 1), 0); put(subdivide(tubeCage([[s * .05, -.1, -.24, .02, .016, '#c99a22'], [s * .052, -.1, -.12, .026, .022, '#4a3220'], [s * .05, -.07, .0, .04, .04, '#3f2b1b']]), 2), 0); }
    // the arm under the feathers, in two pieces that turn at the wrist
    const arm = (l, root) => { const c = subdivide(tubeCage(l.map(([x, y, z, w, h, q]) => [0, y, x, w, h, q, z])), lv); c.v = c.v.map((p, i) => { const x = p[2], j = l.findIndex((q, n) => n && x <= q[0]), k = j < 1 ? l.length - 1 : j, a = l[k - 1], b = l[k], u = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return [s * x, p[1], a[2] + (b[2] - a[2]) * u - p[0], ...p.slice(3)]; }); if (s < 0) c.f = c.f.map(q => [...q].reverse()); put(c, s * root); };
    arm([[.03, .045, .08, .07, .05, '#4a321f'], [.2, .06, .11, .045, .03, '#5a3e25'], [.4, .07, .18, .034, .022, '#5f4227'], [.52, .075, .2, .028, .018, '#5a3e25']], .3); arm([[.49, .075, .2, .028, .018, '#5a3e25'], [.6, .076, .2, .018, .012, '#3a2819'], [.7, .076, .175, .006, .005, '#24180f']], .7);
  }
  // One feather: a quill with a vane on each side, arched, narrow at the root and round at the tip.
  const feather = (x, y, z, ang, len, wid, c0, c1, root, { curl = .05, slot = 0, lift = 0, side = 1, band } = {}) => {
    const n = full ? 7 : 3, g = { v: [], f: [], t: [] }, dx = Math.cos(ang) * side, dz = Math.sin(ang), a = hex(c0), b = hex(c1), tone = .82 + rnd() * .36, tw = (rnd() - .5) * .05;
    for (let j = 0; j <= n; j++) { const t = j / n, w = wid * Math.min(1, .28 + t * 4) * Math.sqrt(Math.max(.02, 1 - Math.max(0, (t - .7) / .3) ** 2.4)) * (1 - slot * THREE.MathUtils.smoothstep(t, .35, .55)), cy = y + lift * t - curl * t * t * len; let c = mixc(a, b, t ** 1.5); if (band && t > band[0] && t < band[1]) c = hex('#8d8272');
      for (const u of [-1, 0, 1]) { const q = u * w * (u > 0 ? .62 : 1) * side; g.v.push([x * side + dx * t * len - dz * q, cy - (u ? .16 * w : 0) + tw * u * w, z + dz * t * len + dx * q, ...c.map(e => e * tone)]); g.t.push([u, t]); } }
    for (let j = 0; j < n; j++) for (let u = 0; u < 2; u++) { const p = j * 3 + u; g.f.push(side > 0 ? [p, p + 1, p + 4, p + 3] : [p + 3, p + 4, p + 1, p]); } put(g, root * side);
  };
  const D = Math.PI / 180;
  for (const side of [-1, 1]) {
    const along = k => k < .5 ? [S[0] + (W[0] - S[0]) * k * 2, S[1] + (W[1] - S[1]) * k * 2, S[2] - .02 + (W[2] - S[2]) * (k * 2) ** 1.3] : [W[0] + (k - .5) * .42, W[1], W[2] - (k - .5) ** 2 * .12]; // where a feather sits, from the shoulder to the end of the hand
    for (let i = 0; i < 14; i++) { const k = i / 14 * .5, [x, y, z] = along(k + .02), a = (-96 + k * 26) * D; feather(x, y - .002 - i * .0002, z, a, .33 + .05 * Math.sin(k * 6), .038, '#66584a', '#1f1812', Math.min(x, .44), { curl: .1, side }); }
    for (let i = 0; i < 10; i++) { const k = i / 9, [x, y, z] = along(.52 + k * .46), a = (-80 + 84 * k ** .8) * D; feather(x, y + k * .004, z, a, .4 + .2 * Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) - .06 * k * k, .036 - .006 * k, '#463a2e', '#0c0a09', .7, { curl: -.12 * k + .04, slot: .42 * Math.min(1, k * 1.8), side }); }
    if (full) for (const [n, len, wid, y0, c0, c1, e] of [[24, .19, .03, .007, '#45382b', '#6d5a45', 3], [24, .12, .026, .013, '#4c3c2c', '#80694c', 0], [26, .075, .021, .018, '#514030', '#88704f', 2], [22, .17, .03, -.01, '#75675a', '#4c4035', 1], [22, .1, .026, -.017, '#5d4c3b', '#7a654b', 2]]) for (let i = 0; i < n; i++) { const k = (i + (e % 2) * .5) / n * .97, [x, y, z] = along(k), a = (-95 + (k < .5 ? k * 30 : 15 + (k - .5) * 130)) * D; feather(x, y + y0, z + (Math.abs(y0) > .012 ? .018 : 0), a + (rnd() - .5) * .09, len * (1 - .25 * k) * (.92 + rnd() * .16), wid, c0, c1, x < .47 ? Math.min(x, .44) : .7, { curl: y0 > 0 ? .12 : -.1, side }); }
  }
  for (let i = 0; i < 12; i++) { const k = (i - 5.5) / 5.5; feather(k * .028, .008 - Math.abs(k) * .006, -.3, (-90 + k * 27) * D, .34 - Math.abs(k) * .03, .034, '#5b4630', '#17100a', 0, { curl: .03, band: [.42, .72] }); }
  if (full) for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.5, q = .1 - r * .012; feather(Math.sin(a) * q, Math.cos(a) * q * .8 - .004, .16 - r * .085, -Math.PI / 2 + a * -.12, .12, .026, '#43352a', '#76603f', 0, { curl: .16 }); } // the back
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(aF, 4)); g.setIndex(id); return g;
}

// uBeat: phase of the beat, its strength, how far the wing tips are folded, and light from the sun (0 in the shade)
export const feathers = beat => mat({
  side: THREE.DoubleSide, uniforms: { uBeat: { value: beat } },
  vertexShader: `uniform vec4 uBeat; uniform float uTime; attribute vec3 aC; attribute vec4 aF; varying vec3 vW,vN,vC; varying vec3 vF;
  void turn(inout vec3 p,inout vec3 n,vec2 o,float a){ float c=cos(a),s=sin(a); mat2 m=mat2(c,s,-s,c); p.xy=m*(p.xy-o)+o; n.xy=m*n.xy; }
  void main(){ vec3 p=position,n=normal; float ph=uBeat.x,am=uBeat.y; mat4 M=modelMatrix;
  #ifdef USE_INSTANCING
  M=M*instanceMatrix; ph=uTime*6.+instanceMatrix[3].y; am=.5*smoothstep(.2,.7,sin(uTime*.5+float(gl_InstanceID)*1.7))+.03;
  #endif
  float s=sign(aF.z),r=abs(aF.z); if(r>.01){ p.x*=s; n.x*=s; float hand=smoothstep(.46,.56,r); p.y+=aF.y*aF.y*(.05-am*cos(ph)*.16)*(.35+hand);
    turn(p,n,vec2(${W[0]},${W[1]}),(am*.8*sin(ph-1.)-uBeat.z*.5-.06)*hand); turn(p,n,vec2(${S[0]},${S[1]}),(.12+am*sin(ph))*smoothstep(.0,.1,r)); p.x*=s; n.x*=s; }
  else p.y+=-am*sin(ph)*.05; 
  vec4 w=M*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(M)*n); vC=aC; vF=vec3(aF.xy,length(w.xyz-cameraPosition)); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec4 uBeat; varying vec3 vW,vN,vC; varying vec3 vF; void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 a=vC; float q=smoothstep(30.,8.,vF.z)*step(.001,vF.y);
    a*=mix(1.,.8+.4*smoothstep(-.4,.6,sin(vF.y*110.-abs(vF.x)*26.)),q*.5); a=mix(a,vec3(.34,.26,.17),q*smoothstep(.09,.03,abs(vF.x))*.6); a*=1.-.35*smoothstep(.7,1.,abs(vF.x))*q; // barbs, the quill, and the dark line where one feather lies over the next
    vec3 c=lit(a,n,uBeat.w,.9,vW); c+=a*uSunCol*max(dot(-n,uSun),0.)*.3*uBeat.w; vec3 V=normalize(cameraPosition-vW); c+=uSunCol*pow(1.-max(dot(n,V),0.),4.)*.05*uBeat.w; gl_FragColor=vec4(fogged(c,vW),1.); }`
});
