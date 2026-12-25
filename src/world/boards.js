import * as THREE from 'three';
import { at, T0, T1, START, END } from './path.js';
import { mat } from './sky.js';
import { L, HGL } from './land.js';
// Trail signs: one for every creature seen on this ride.
const W = 2.9, H = 2.35, u = 6.35;
const VS = 'varying vec2 vUv; varying vec3 vW,vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }';
const FS = HGL + 'uniform sampler2D map; varying vec2 vUv; varying vec3 vW,vN; void main(){ vec3 c=texture2D(map,vUv).rgb; vec3 n=normalize(vN); gl_FragColor=vec4(fogged(lit(c*.62,n,shadowAt(vW.xz),1.,vW)+c*mix(.3,.02,uNight),vW),1.); }';
const WF = HGL + 'varying vec2 vUv; varying vec3 vW,vN; void main(){ vec3 n=normalize(vN); vec4 r=texture2D(uRock,vec2(dot(vW.xz,vec2(.7,.7))*1.6,vW.y*.16)); vec3 c=mix(vec3(.075,.042,.022),vec3(.2,.125,.07),r.r); gl_FragColor=vec4(fogged(lit(c,n,shadowAt(vW.xz),.8,vW),vW),1.); }';
function paint(c, title, img) {
  const g = c.getContext('2d'), w = c.width, h = c.height, p = h * .8; g.fillStyle = '#12201a'; g.fillRect(0, 0, w, h);
  if (img) { const k = Math.max(w / img.width, p / img.height), a = img.width * k, b = img.height * k; g.drawImage(img, (w - a) / 2, (p - b) / 2, a, b); }
  else { g.fillStyle = '#23392e'; g.fillRect(0, 0, w, p); g.fillStyle = '#e9e2cf'; for (const [x, y, r, s] of [[0, .1, .15, 1.2], [-.2, -.1, .068, .72], [-.075, -.22, .072, .72], [.075, -.22, .072, .72], [.2, -.1, .068, .72]]) { g.beginPath(); g.ellipse(w / 2 + x * p, p / 2 + y * p, r * p * s, r * p, 0, 0, 7); g.fill(); } }
  g.fillStyle = '#12201a'; g.fillRect(0, p, w, h - p); g.fillStyle = '#f7efdc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; let z = h * .125; do g.font = `400 ${z}px Rakkas,serif`; while (g.measureText(title).width > w * .92 && (z -= 4) > 20); g.fillText(title, w / 2, p + (h - p) * .52, w * .94);
}
export function makeBoards() {
  const group = new THREE.Group(), ray = []; let list = [], turn = 0; const wood = mat({ uniforms: { ...L }, vertexShader: VS, fragmentShader: WF }), box = new THREE.BoxGeometry(1, 1, 1);
  const clear = () => { turn++; list.forEach(b => { b.tex.dispose(); b.face.material.dispose(); }); list = []; ray.length = 0; group.clear(); };
  return {
    group, clear,
    set(cs, resolve) {
      clear(); const my = turn, a = START + 190, b = T0 - 130, first = Math.min(cs.length, 6), rest = cs.length - first, o = {};
      cs.forEach((e, i) => {
        const s = i < first ? a + (b - a) * (first === 1 ? .22 : i / (first - 1)) : T1 + 90 + (END - T1 - 170) * (rest === 1 ? .4 : (i - first) / (rest - 1)); at(s, o);
        const g = new THREE.Group(), cv = document.createElement('canvas'); cv.width = 1160; cv.height = 940; paint(cv, e.title); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat({ uniforms: { ...L, map: { value: tex } }, vertexShader: VS, fragmentShader: FS })); face.position.set(0, .95 + H / 2, .065); face.userData.i = i; g.add(face);
        const beam = (x, y, w, h, d = .12, z = 0) => { const m = new THREE.Mesh(box, wood); m.position.set(x, y, z); m.scale.set(w, h, d); g.add(m); }; for (const k of [-1, 1]) beam(k * (W / 2 + .07), 1.45, .15, 4.3, .15); beam(0, .95 + H + .06, W + .5, .13, .2); beam(0, .9, W + .1, .1, .14); beam(0, .95 + H / 2, W, H, .06);
        g.position.set(o.x - o.tz * u, o.y - .2, o.z + o.tx * u); const q = .42; g.rotation.y = Math.atan2(o.tz * Math.sin(q) - o.tx * Math.cos(q), -o.tx * Math.sin(q) - o.tz * Math.cos(q)); group.add(g); ray.push(face); list.push({ s, face, tex });
        const m = e.media?.find(m => m.thumb || m.kind === 'image'); if (m) { const r = resolve(m), im = new Image(); im.onload = () => { if (my === turn) { paint(cv, e.title, im); tex.needsUpdate = true; } }; im.src = r.thumb || r.src; }
      });
    },
    update: s => list.findIndex(b => b.s - s < 46 && b.s - s > 1),
    pick(r) { const h = r.intersectObjects(ray)[0]; return h && h.distance < 60 ? h.object.userData.i : -1; }
  };
}
