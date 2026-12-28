import * as THREE from 'three';
import { SIZE, LENGTH, T0, T1, ROUTE, at, setRoute } from './path.js';
import { U, mat, bakeQuad } from './sky.js';

export const L = { uH: { value: null }, uN: { value: null }, uI: { value: null }, uSh: { value: null }, uD: { value: null } };
// The three lit pictures nearest to the rider in the tunnel: middle, half of the width as a vector, half of the height. The floor traces rays to them.
export const PICS = { pA: { value: null }, pB: { value: null }, pD: { value: null }, pC: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, pR: { value: [0, 1, 2].map(() => new THREE.Vector3(1, 0, 0)) }, pH: { value: [0, 0, 0] } };
const col = () => ({ value: new THREE.Color() });
export const PAL = { gA: col(), gB: col(), dirt: col(), rA: col(), rB: col(), rC: col(), uSnow: { value: 900 }, uStrata: { value: 0 }, uGrass: { value: 1 } };
export const SCENES = {
  mountain: { gA: '#4c5a2a', gB: '#85803f', dirt: '#80705a', rA: '#8d857b', rB: '#4d4843', rC: '#6f665c', snow: 400, strata: 0, grass: .8, trees: 5200, bush: 1500 },
  forest: { gA: '#33451f', gB: '#5c6430', dirt: '#5b5142', rA: '#7f7b71', rB: '#403e39', rC: '#5f5c50', snow: 640, strata: 0, grass: 1, trees: 15000, bush: 2200 },
  desert: { gA: '#cf9a61', gB: '#dcae78', dirt: '#c98f58', rA: '#bb7347', rB: '#853f27', rC: '#d79c68', snow: 5000, strata: 1, grass: .06, trees: 0, bush: 900 }
};
let H, N, lo, hi;
// Downloads one road's mountains. Nothing changes on screen until everything has arrived.
export async function loadLand(base, id, step) {
  const dir = base + `world/${id}/`, r = await fetch(dir + 'height.dat'); if (!r.ok) throw Error('height ' + id);
  const maps = Promise.all(['info', 'near'].map(f => new THREE.TextureLoader().loadAsync(dir + f + '.webp'))); maps.catch(() => {});
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(buf);
  N = dv.getUint32(0, true); lo = dv.getFloat32(4, true); hi = dv.getFloat32(8, true); step?.();
  const b = new Uint8Array(buf, 12), q = new Uint16Array(N * N), M = N * N, H2 = new Float32Array(M);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const z = b[k] << 8 | b[M + k], d = (z >> 1) ^ -(z & 1); q[k] = (i ? q[k - 1] : j ? q[k - N] : 0) + d; H2[k] = lo + q[k] / 65535 * (hi - lo); }
  const nm = new Uint16Array(M * 4), C = 2 * SIZE / N, hf = THREE.DataUtils.toHalfFloat;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = (H2[i ? k - 1 : k] - H2[i < N - 1 ? k + 1 : k]) / C, z = (H2[j ? k - N : k] - H2[j < N - 1 ? k + N : k]) / C, l = 1 / Math.sqrt(x * x + z * z + 1); nm[k * 4] = hf(x * l); nm[k * 4 + 1] = hf(l); nm[k * 4 + 2] = hf(z * l); nm[k * 4 + 3] = 15360; }
  const ht = new THREE.DataTexture(H2, N, N, THREE.RedFormat, THREE.FloatType); ht.needsUpdate = true;
  const nt = new THREE.DataTexture(nm, N, N, THREE.RGBAFormat, THREE.HalfFloatType); nt.magFilter = nt.minFilter = THREE.LinearFilter; nt.needsUpdate = true;
  const [it, nr] = await maps; setRoute(id); H = H2; for (const u of [L.uH, L.uN, L.uI, L.uD]) u.old = u.value; for (const t of [it, nr]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; } nr.generateMipmaps = false; nr.minFilter = THREE.LinearFilter; L.uI.value = it; L.uD.value = nr; L.uH.value = ht; L.uN.value = nt; for (const u of [L.uH, L.uN, L.uI, L.uD]) { u.old?.dispose(); u.old = null; } U.uTT.value.set(T0, T1); U.uSea.value = ROUTE.sea ? 0 : -1e4; U.uFill.value = ROUTE.fill || 0; step?.();
}
export function hAt(x, z) {
  const m = v => { v = ((v / SIZE + .5) % 2 + 2) % 2; return (1 - Math.abs(v - 1)) * N - .5; }, u = m(x), v = m(z), i = Math.min(N - 2, Math.max(0, Math.floor(u))), j = Math.min(N - 2, Math.max(0, Math.floor(v))), a = u - i, b = v - j, k = j * N + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
}
const slope = (x, z) => { const dx = hAt(x + 3, z) - hAt(x - 3, z), dz = hAt(x, z + 3) - hAt(x, z - 3); return 1 / Math.sqrt(1 + (dx * dx + dz * dz) / 36); };
export const HGL = `uniform highp sampler2D uH; uniform sampler2D uN,uI,uSh,uD; const float SIZE=${SIZE}.;
vec2 mir(vec2 u){ return 1.-abs(mod(u,2.)-1.); }
float hAt(vec2 p){ ivec2 S=textureSize(uH,0); vec2 t=mir(p/SIZE+.5)*float(S.x)-.5,f=fract(t); ivec2 i=ivec2(floor(t)),m=S-1;
#define HH(a,b) texelFetch(uH,clamp(i+ivec2(a,b),ivec2(0),m),0).r
 return mix(mix(HH(0,0),HH(1,0),f.x),mix(HH(0,1),HH(1,1),f.x),f.y); }
float shadowAt(vec2 p){ vec2 g=p/SIZE+.5; return any(greaterThan(abs(g-.5),vec2(.498)))?1.:texture2D(uSh,g).r; }
vec3 nAt(vec2 p){ vec2 g=p/SIZE+.5; vec3 n=texture2D(uN,mir(g)).xyz; n.xz*=1.-2.*mod(floor(g),2.); return normalize(n); }
`;
const TUN = `#define T0 uTT.x
#define T1 uTT.y
vec3 lamps(float s,float u,float h,vec3 n){ vec3 c=vec3(0.); float k=floor((s-T0)/22.); for(float i=-1.;i<1.5;i++){ float l=T0+(k+i+.5)*22.; if(l<T0||l>T1) continue; vec3 v=vec3(-u,5.9-h,l-s); float d=dot(v,v); c+=(max(dot(n,v)/sqrt(d),0.)*.85+.12)*vec3(1.,.74,.48)*21./(d+7.); } return c; }
float dayIn(float s){ float d=min(s-T0,T1-s); return d<0.?1.:exp(-d/11.); }
`;

/* ---- ground ---- */
export function makeTerrain(quality) {
  const uP = { value: [new THREE.Vector3(), new THREE.Vector3()] }, uT = { value: [new THREE.Vector2(), new THREE.Vector2()] };
  const make = defines => mat({ defines,
    uniforms: { ...L, ...PAL, uP, uT, uChunk: { value: SIZE / 16 } },
    vertexShader: HGL + 'attribute vec2 aOff; uniform float uChunk; varying vec3 vW; void main(){ vec2 p=aOff+position.xz*uChunk; vW=vec3(p.x,hAt(p)+position.y*30.,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: HGL + `uniform vec3 gA,gB,dirt,rA,rB,rC,uP[2]; uniform vec2 uT[2]; uniform float uSnow,uStrata,uGrass; varying vec3 vW;
    // only reads the sides of the rock that actually face us, and only where there is rock
    vec4 tg(vec3 p,vec3 b,vec3 dx,vec3 dy){ vec4 o=vec4(0.); if(b.x>.03){ vec4 x=textureGrad(uRock,p.zy,dx.zy,dy.zy); vec2 d=x.gb*2.-1.; o+=vec4(x.r,0.,d.y,d.x)*b.x; } if(b.y>.03){ vec4 y=textureGrad(uRock,p.xz,dx.xz,dy.xz); vec2 d=y.gb*2.-1.; o+=vec4(y.r,d.x,0.,d.y)*b.y; } if(b.z>.03){ vec4 z=textureGrad(uRock,p.xy,dx.xy,dy.xy); vec2 d=z.gb*2.-1.; o+=vec4(z.r,d.x,d.y,0.)*b.z; } return o; }
    void main(){ vec3 dX=dFdx(vW),dY=dFdy(vW);
      #ifdef PORTAL
      for(int i=0;i<2;i++){ vec3 r=vW-uP[i]; float a=dot(r.xz,uT[i]),b=dot(r.xz,vec2(-uT[i].y,uT[i].x)); if(a>-7.&&a<22.&&abs(b)<5.9&&r.y<7.4) discard; }
      #endif
      vec2 g=vW.xz/SIZE+.5; vec3 n0=nAt(vW.xz),inf=texture2D(uI,mir(g)).rgb; bool out_=any(greaterThan(abs(g-.5),vec2(.5))); float rd=out_?120.:texture2D(uD,mir(g)).r*127.5;
      float m1=texture2D(uNoise,vW.xz*.0013).r,m2=texture2D(uNoise,vW.xz*.0067+.3).a,m3=texture2D(uNoise,vW.xz*.043+.7).r;
      vec3 b=blend3(n0); b=max(b-.03,0.); b/=b.x+b.y+b.z; vec4 mid=vec4(.5,0.,0.,0.),r0=mid,r1=mid,r2=mid,r3=mid,g1=vec4(.5,.5,.5,1.),g2=g1; float far=length(vW-cameraPosition),lim=uStrata>.5?.99:.95;
      if(n0.y<lim){ r0=tg(vW*.0052+.1,b,dX*.0052,dY*.0052); r1=tg(vW*.021,b,dX*.021,dY*.021); if(far<1100.) r2=mix(tg(vW*.085+.3,b,dX*.085,dY*.085),mid,smoothstep(800.,1100.,far)); if(far<170.) r3=mix(tg(vW*.42+.7,b,dX*.42,dY*.42),mid,smoothstep(110.,170.,far)); }
      if(n0.y>.62){ g1=textureGrad(uGround,vW.xz*.31,dX.xz*.31,dY.xz*.31); g2=textureGrad(uGround,vW.xz*.047+.4,dX.xz*.047,dY.xz*.047); }
      float rock=smoothstep(.86,.70,n0.y+(m3-.5)*.22+(r1.x-.5)*.16); if(uStrata>.5) rock=smoothstep(.93,.82,n0.y+(m3-.5)*.12);
      float rh=clamp((r0.x*.28+r1.x*.32+r2.x*.25+r3.x*.15-.5)*1.7+.5,0.,1.2); vec3 rc=mix(rB,rA,smoothstep(.25,.72,rh+(m2-.5)*.4)); 
      float st=vW.y*.085+m2*2.6+m1*3.; float band=texture2D(uNoise,vec2(st*.13,.37)).r*.6+texture2D(uNoise,vec2(st*.61,.11)).r*.4; rc=mix(rc,mix(rB,rC,smoothstep(.36,.62,band)),mix(.18,.7,uStrata)); rc*=.42+1.*rh;
      float gh=g1.r*.5+g2.r*.5; vec3 gc=mix(gA,gB,smoothstep(.32,.68,m2*.6+m3*.4+(m1-.5)*.6)); gc*=.62+.72*gh; float bare=smoothstep(.5,.78,inf.g+(m3-.5)*.5)*.75+smoothstep(.66,.8,m3+(1.-n0.y)*.4)*.5; gc=mix(gc,dirt*(.6+.75*gh),clamp(bare,0.,1.)*(1.-uStrata*.5));
      float verge=smoothstep(13.,5.,rd+(m3-.5)*9.); gc=mix(gc,dirt*vec3(.95,.97,1.)*(.55+.8*g1.r),verge*.9); rock*=1.-verge*.8;
      vec3 a=mix(gc,rc,rock); vec3 n=normalize(n0-mix(vec3(g1.g*2.-1.,0.,g1.b*2.-1.)*.42+vec3(g2.g*2.-1.,0.,g2.b*2.-1.)*.35,(r0.yzw*.7+r1.yzw*.95+r2.yzw*.85+r3.yzw*.5),rock)*vec3(-1.));
      if(uSea>-1e3){ float el=vW.y-uSea+(m3-.5)*2.4; float sd=smoothstep(5.5,2.2,el)*smoothstep(.72,.9,n0.y); a=mix(a,vec3(.80,.70,.53)*(.72+.45*g1.r),sd); rock*=1.-sd; n=normalize(mix(n,n0,sd*.6)); a*=mix(1.,.55,smoothstep(1.5,.3,el)); }
      float sn=smoothstep(-30.,50.,vW.y-uSnow+(m2-.5)*240.+(m3-.5)*60.)*smoothstep(.56,.74,n0.y+(rh-.5)*.2); a=mix(a,vec3(.86,.9,.96),sn); n=normalize(mix(n,n0,sn*.7));
      float op=pow(out_?.8:inf.r,mix(1.4,.55,uFill)); float ao=op*mix(.72+.42*gh,.45+.9*rh,rock); 
      vec3 al=a*a*1.05+a*.04; gl_FragColor=vec4(fogged(lit(al,n,shadowAt(vW.xz),ao,vW)+al*uFill*(uSunCol*vec3(.15,.105,.07)*(.35+.65*abs(n.x))*ao),vW),1.); }`
  });
  const m = make({}), mp = make({ PORTAL: 1 });
  const grid = n => {
    const p = [], ix = [], w = n + 3; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const e = i < 0 || j < 0 || i > n || j > n; p.push(Math.min(1, Math.max(0, i / n)), e ? -1 : 0, Math.min(1, Math.max(0, j / n))); }
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(2048), 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g;
  };
  const group = new THREE.Group(), lods = (quality ? [64, 32, 16, 64] : [64, 24, 12, 64]).map((n, i) => { const me = new THREE.Mesh(grid(n), i === 3 ? mp : m); me.frustumCulled = false; me.renderOrder = i === 3 ? 0 : i; group.add(me); return me.geometry; });
  const C = SIZE / 16; let chunks = [];
  const rebuild = group.userData.rebuild = () => { chunks = []; [T0, T1].forEach((s, i) => { const p = at(s); uP.value[i].set(p.x, p.y, p.z); uT.value[i].set(p.tx, p.tz).multiplyScalar(i ? -1 : 1); });
  for (let j = -8; j < 24; j++) for (let i = ROUTE.sea ? 0 : -8; i < 24; i++) { const x = i * C - SIZE / 2, z = j * C - SIZE / 2; let a = 1e9, b = -1e9; for (let v = 0; v <= 8; v++) for (let u = 0; u <= 8; u++) { const h = hAt(x + u * C / 8, z + v * C / 8); a = Math.min(a, h); b = Math.max(b, h); } chunks.push({ x, z, portal: uP.value.some(p => p.x > x - 25 && p.x < x + C + 25 && p.z > z - 25 && p.z < z + C + 25), box: new THREE.Box3(new THREE.Vector3(x, a - 40, z), new THREE.Vector3(x + C, b + 30, z + C)) }); } }; rebuild();
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), near = quality ? 480 : 330, far = quality ? 1700 : 1000;
  group.userData.update = cam => {
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const n = [0, 0, 0, 0], seen = [];
    for (const c of chunks) if (fr.intersectsBox(c.box)) { c.d = c.box.distanceToPoint(cam.position); seen.push(c); }
    seen.sort((a, b) => a.d - b.d); // nearest first, so hidden mountains are never shaded
    for (const c of seen) { const d = c.d, l = c.portal ? 3 : d < near ? 0 : d < far ? 1 : 2, at = lods[l].attributes.aOff; at.array[n[l] * 2] = c.x; at.array[n[l] * 2 + 1] = c.z; n[l]++; }
    lods.forEach((g, i) => { g.instanceCount = n[i]; g.attributes.aOff.needsUpdate = true; });
  };
  return group;
}

/* ---- road, tunnel, roadside ---- */
function strip(s0, s1, ds, prof, wob) {
  const p = [], l = [], n = [], ix = [], o = {}, W = prof.length, R = Math.round((s1 - s0) / ds);
  for (let r = 0; r <= R; r++) { const s = s0 + (s1 - s0) * r / R; at(s, o); prof.forEach(([u, h, nu, nh], i) => { const k = wob ? wob(s, i) : 0, a = u + (nu || 0) * k, b = h + (nh || 0) * k; p.push(o.x - o.tz * a, o.y + b, o.z + o.tx * a); l.push(a, b, s); n.push(nu || 0, nh ?? 1); }); }
  for (let r = 0; r < R; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i; ix.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(l, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(n, 2)); g.setIndex(ix); return g;
}
const LV = 'attribute vec3 aL; attribute vec2 aN; varying vec3 vW,vL; varying vec2 vN; void main(){ vW=position; vL=aL; vN=aN; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }';
const stone = (color, extra = {}) => mat({
  uniforms: { ...L, uC: { value: new THREE.Color(color).convertLinearToSRGB() }, uE: { value: extra.scale || .25 }, uRef: { value: extra.reflect || 0 }, uMix: { value: extra.mix ?? 1 }, ...PAL }, side: extra.side || THREE.FrontSide,
  vertexShader: `varying vec3 vW,vN,vO; void main(){ mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  vec4 w=m*vec4(position,1.); vW=w.xyz; vO=position; vN=normalize(mat3(m)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: HGL + `uniform vec3 uC,rA,rB; uniform float uE,uRef,uMix; varying vec3 vW,vN,vO; void main(){ vec3 n0=normalize(vN); if(!gl_FrontFacing) n0=-n0; vec4 r=tri(uRock,vW*uE,blend3(n0)),q=tri(uRock,vW*uE*4.,blend3(n0)); float h=r.x*.6+q.x*.4; vec3 a=uMix<.5?mix(rB,rA,smoothstep(.3,.7,h)):uC; a*=.6+.7*h; vec3 n=normalize(n0+(r.yzw*.5+q.yzw*.35));
  vec3 c=lit(a*a,n,shadowAt(vW.xz),.55+.6*h,vW); if(uRef>.5&&vO.y>.72&&vO.y<.86) c+=headLight(vW,n0)*vec3(9.,3.,.6); gl_FragColor=vec4(fogged(c,vW),1.); }`
});
const kept = {}, once = (k, f) => kept[k] ??= f();
export function makeRoad() {
  const g = new THREE.Group(); const RAILS = ROUTE.rails(LENGTH, T0, T1); g.renderOrder = -2;
  const road = new THREE.Mesh(strip(2, LENGTH - 2, 1.5, [[-5.6, -.75], [-4.5, -.08], [-3.9, .02], [-1.8, .05], [0, .07], [1.8, .05], [3.9, .02], [4.5, -.08], [5.6, -.75]]), once('road', () => mat({
    uniforms: { ...L, ...PAL, ...PICS }, side: THREE.DoubleSide, vertexShader: LV,
    fragmentShader: HGL + TUN + `uniform vec3 dirt,pC[3],pR[3]; uniform float pH[3]; uniform sampler2D pA,pB,pD; varying vec3 vW,vL; varying vec2 vN;
    #define PIC(i,T) if(pH[i]>0.){ vec3 N=vec3(-pR[i].z,0.,pR[i].x); float q=dot(pC[i]-vW,N)/dot(R,N); if(q>0.){ vec3 h=vW+R*q-pC[i]; vec2 k=vec2(dot(h,pR[i])/dot(pR[i],pR[i]),h.y/pH[i]); float e=.02+q*soft; c+=textureLod(T,clamp(k*.5+.5,0.,1.),2.+soft*14.).rgb*smoothstep(1.+e,1.-e,abs(k.x))*smoothstep(1.+e,1.-e,abs(k.y)); } }
    // A ray from the eye bounces off the wet floor: does it meet a photo or a lamp?
    vec3 traced(vec3 R,vec3 T,float s,float u,float soft){ vec3 c=vec3(0.); PIC(0,pA) PIC(1,pB) PIC(2,pD) if(R.y>.01){ float q=6.02/R.y,z=s+dot(R,T)*q-T0,x=u+dot(R,vec3(-T.z,0.,T.x))*q,e=.05+q*soft; z=abs(fract(z/22.)-.5)*22.; c+=vec3(5.,3.3,1.8)*smoothstep(.18+e,.18-e*.5,abs(x))*smoothstep(.85+e*2.,.85-e*2.,z)*step(q,150.)*.18/(.18+e*.5); } return c; }
    void main(){ float u=vL.x,s=vL.z; vec4 a=texture2D(uGround,vec2(u,s)*.9),b=texture2D(uGround,vec2(u,s)*.13); float m=texture2D(uNoise,vec2(u*.03,s*.011)).r,fi=texture2D(uNoise,vec2(u,s)*.23).b;
      float g=.105+.05*(a.r-.5)+.05*(m-.5)+.04*(b.r-.5); g*=1.-.16*(exp(-pow((abs(abs(u)-1.85)-.8)*2.2,2.))); vec4 ck=texture2D(uRock,vec2(u,s)*.09); g*=mix(.8,1.,smoothstep(.17,.3,ck.r)); vec3 c=vec3(g,g*.985,g*.96);
      float wear=smoothstep(.28,.5,fi+a.r*.25); float dash=step(fract(s/12.),.38)*smoothstep(.09,.06,abs(u)); float ed=smoothstep(.08,.05,abs(abs(u)-3.55)); c=mix(c,vec3(.62,.6,.55),max(dash,ed)*wear*.9);
      float e=smoothstep(3.75,4.15,abs(u)+(fi-.5)*.9); c=mix(c,(s>T0-4.&&s<T1+4.)?vec3(.085,.08,.074)*(.6+.8*a.r):dirt*dirt*(.5+.9*a.r),e);
      vec3 n=normalize(vec3(-(a.g*2.-1.)*.25,1.,-(a.b*2.-1.)*.25)); float in_=(s>T0&&s<T1)?1.:0.,d=dayIn(s);
      vec3 o=lit(c,n,shadowAt(vW.xz),.95,vW); vec3 V=normalize(cameraPosition-vW),R=reflect(-V,normalize(n+vec3(0.,1.5,0.))); float F=pow(1.-max(dot(V,vec3(0,1,0)),0.),5.); o+=skyBase(R)*F*.22*(1.-e); o=fogged(o,vW);
      vec3 t=c*(lamps(s,u,0.,vec3(0.,1.,0.))*1.6+headLight(vW,n)*1.4+vec3(.03,.025,.02)); t+=c*(uAmb+uSunCol*.2)*d;
      if(in_>.5){ vec3 da=dFdx(vW)*dFdy(vL.x)-dFdy(vW)*dFdx(vL.x); float ds=dFdx(vL.z)*dFdy(vL.x)-dFdy(vL.z)*dFdx(vL.x); vec3 T=normalize(da*sign(ds)); float wet=smoothstep(.34,.56,m*.6+fi*.3+(1.-a.r)*.2)*(1.-e*.6),soft=mix(.05,.008,wet),Fr=.05+.95*pow(1.-max(V.y,0.),4.); vec2 j=(a.gb-.5)*mix(.16,.022,wet); vec3 r=vec3(0.);
        for(int i=0;i<3;i++){ vec3 nn=normalize(vec3(j.x,1.,j.y)*vec3(1.,1.,1.)+vec3(b.g-.5,0.,b.b-.5)*soft*float(i)*1.6); vec3 Q=reflect(-V,nn); Q.y=abs(Q.y); r+=traced(Q,T,s,u,soft); } t+=(min(r/3.,vec3(4.))+vec3(1.,.66,.34)*.05)*Fr*mix(.55,1.5,wet); } gl_FragColor=vec4(mix(o,t,in_),1.); }`
  }))); road.frustumCulled = false; g.add(road);
  const arch = []; for (const h of [-1.2, .6, 1.5, 2.4]) arch.push([-5.2, h, 1, 0]); for (let i = 1; i < 20; i++) { const a = Math.PI * (1 - i / 20); arch.push([Math.cos(a) * 5.2, 2.4 + Math.sin(a) * 4.2, -Math.cos(a), -Math.sin(a)]); } for (const h of [2.4, 1.5, .6, -1.2]) arch.push([5.2, h, -1, 0]);
  const wob = (s, i) => { const e = Math.min(1, Math.max(0, Math.min(s - T0, T1 - s) / 8)); return e * (Math.sin(s * .5 + i * .8) * .025); };
  const tube = new THREE.Mesh(strip(T0 - 4, T1 + 4, 1, arch, wob), once('tube', () => mat({
    uniforms: { ...PAL }, side: THREE.DoubleSide, vertexShader: LV,
    fragmentShader: TUN + `varying vec3 vW,vL; varying vec2 vN; void main(){ vec3 b=vec3(abs(vN.x)+.001,abs(vN.y)+.001,.001); b=pow(b,vec3(4.)); b/=b.x+b.y+b.z; vec3 P=vec3(vL.x,vL.y,vL.z); vec4 r=tri(uRock,P*.05,b),q=tri(uGround,P*.62,b),z=tri(uGround,P*.17+.4,b); float h=q.x*.55+z.x*.45; float rg=abs(fract(P.z/11.+.5)-.5)*11.; float groove=smoothstep(.03,.09,rg); float drip=texture2D(uNoise,vec2(P.z*.055,P.y*.012+P.x*.012)).g*texture2D(uNoise,vec2(P.z*.011,.4)).r;
      vec3 n=normalize(vec3(vN.x,vN.y,0.)+r.yzw*.28+q.yzw*.5+z.yzw*.45+vec3(0.,0.,(fract(P.z/11.)<.5?1.:-1.)*(1.-smoothstep(.0,.16,rg))*.6)); vec3 a=vec3(.235,.222,.205)*(.45+1.05*h)*mix(.35,1.,groove)*mix(1.,.42,smoothstep(.16,.42,drip)); a=mix(a,vec3(.05,.047,.043)*(.5+h),smoothstep(1.02,.94,P.y)*smoothstep(4.9,5.,abs(P.x))); float dn=dayIn(vL.z); 
      vec3 c=a*(lamps(vL.z,vL.x,vL.y,n)*1.7+headLight(vW,n)*1.2+vec3(.035,.028,.024))+a*(uAmb*.8+uSunCol*.1)*dn; c*=mix(.5,1.,smoothstep(-.4,1.1,vL.y)); gl_FragColor=vec4(c,1.); }`
  }))); tube.frustumCulled = false; g.add(tube);

  const m4 = new THREE.Object3D(), o = {}, lampG = new THREE.InstancedMesh(new THREE.BoxGeometry(.35, .1, 1.7), once('lamp', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.3, 1.8) })), Math.floor((T1 - T0) / 22));
  for (let i = 0; i < lampG.count; i++) { at(T0 + (i + .5) * 22, o); m4.position.set(o.x, o.y + 6.1, o.z); m4.rotation.y = Math.atan2(o.tx, o.tz); m4.updateMatrix(); lampG.setMatrixAt(i, m4.matrix); } lampG.frustumCulled = false; g.add(lampG);

  const sh = new THREE.Shape(); sh.moveTo(-15, -2); sh.lineTo(-13.4, 8.2); sh.lineTo(-7, 11); sh.lineTo(7, 11); sh.lineTo(13.4, 8.2); sh.lineTo(15, -2); const ho = new THREE.Path(); ho.moveTo(-5.15, -2); ho.lineTo(-5.15, 2.4); for (let i = 1; i <= 24; i++) { const a = Math.PI * (1 - i / 24); ho.lineTo(Math.cos(a) * 5.15, 2.4 + Math.sin(a) * 4.15); } ho.lineTo(5.15, -2); sh.lineTo(5.15, -2); for (let i = 24; i >= 0; i--) { const a = Math.PI * (1 - i / 24); sh.lineTo(Math.cos(a) * 5.15, 2.4 + Math.sin(a) * 4.15); } sh.lineTo(-5.15, -2);
  const pg = new THREE.ExtrudeGeometry(sh, { depth: 4.5, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 2 }), pm = once('portal', () => stone('#6e675e', { side: THREE.DoubleSide, scale: .16 }));
  for (const [s, f] of [[T0 - 4.2, 0], [T1 + 4.2, Math.PI]]) { at(s, o); const w = new THREE.Mesh(pg, pm); w.position.set(o.x, o.y, o.z); w.rotation.y = Math.atan2(o.tx, o.tz) + f; g.add(w); }

  const spots = []; for (let s = 40; s < LENGTH - 40; s += 24) if (s < T0 - 12 || s > T1 + 12) spots.push([s, 4.75], [s, -4.75]);
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 1, .09).translate(0, .4, 0), once('post', () => stone('#c9c6bf', { reflect: 1, scale: .8 })), spots.length); spots.forEach(([s, u], i) => { at(s, o); m4.position.set(o.x - o.tz * u, o.y - .15, o.z + o.tx * u); m4.rotation.y = Math.atan2(o.tx, o.tz); m4.updateMatrix(); posts.setMatrixAt(i, m4.matrix); }); posts.frustumCulled = false; g.add(posts);
  const rm = once('rail', () => stone('#8f9496', { side: THREE.DoubleSide, scale: .5 })), legs = [];
  for (const [a, b] of RAILS) { const q = strip(a, b, 2, [[-5.1, .42], [-5.02, .5], [-5.1, .6], [-5.02, .7], [-5.1, .78]]); q.computeVertexNormals(); const r = new THREE.Mesh(q, rm); r.frustumCulled = false; g.add(r); for (let s = a; s <= b; s += 4) legs.push(s); }
  if (!legs.length) return g; const lg = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, 1.3, .14), rm, legs.length); legs.forEach((s, i) => { at(s, o); m4.position.set(o.x + o.tz * 5.18, o.y + .12, o.z - o.tx * 5.18); m4.rotation.y = Math.atan2(o.tx, o.tz); m4.updateMatrix(); lg.setMatrixAt(i, m4.matrix); }); lg.frustumCulled = false; g.add(lg);
  return g;
}

/* ---- plants and stones ---- */
let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function paint(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const branchTex = () => paint(256, 512, (g, w, h) => {
  g.lineCap = 'round'; const needle = (x, y, a, l) => { g.strokeStyle = `hsl(${92 + rnd() * 40} ${14 + rnd() * 17}% ${11 + rnd() * 21}%)`; g.lineWidth = 1 + rnd() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
  const twig = (x, y, a, l, d) => { g.strokeStyle = '#43321f'; g.lineWidth = d ? 2.4 : 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); const n = l / (d ? 1.7 : 3); for (let i = 0; i < n; i++) { const t = i / n, X = x + Math.cos(a) * l * t, Y = y + Math.sin(a) * l * t; for (const k of [-1, 1]) needle(X, Y, a + k * (.5 + rnd() * .6), 8 + rnd() * 9); } needle(x + Math.cos(a) * l, y + Math.sin(a) * l, a, 14); };
  for (let i = 0; i < 13; i++) { const t = i / 13, y = h - 12 - t * (h - 70), l = (1 - t) * 96 + 16; for (const k of [-1, 1]) twig(w / 2, y, -Math.PI / 2 + k * (.95 + rnd() * .25), l * (.8 + rnd() * .3), 1); } twig(w / 2, h, -Math.PI / 2, h - 34, 0);
});
const leafTex = () => paint(256, 256, (g, w, h) => { for (let b = 0; b < 15; b++) { const a = -Math.PI / 2 + (b / 14 - .5) * 2.3, l = 130 + rnd() * 90; g.strokeStyle = '#4b3c28'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2 + Math.cos(a) * l, h + Math.sin(a) * l); g.stroke(); for (let i = 0; i < 26; i++) { const t = .25 + rnd() * .75, x = w / 2 + Math.cos(a) * l * t, y = h + Math.sin(a) * l * t; g.save(); g.translate(x, y); g.rotate(a + (rnd() - .5) * 2.6); g.fillStyle = `hsl(${70 + rnd() * 28} ${18 + rnd() * 20}% ${22 + rnd() * 26}%)`; g.beginPath(); g.ellipse(8, 0, 9, 3.4, 0, 0, 7); g.fill(); g.restore(); } } });
const bladeTex = () => paint(256, 128, (g, w, h) => { for (let i = 0; i < 46; i++) { const x = 14 + rnd() * (w - 28), b = (rnd() - .5) * 60, t = h * (.45 + rnd() * .53), v = 120 + rnd() * 110; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(x - 2.4, h); g.quadraticCurveTo(x + b * .2, h - t * .6, x + b, h - t); g.quadraticCurveTo(x + b * .3 + 2, h - t * .5, x + 2.4, h); g.fill(); } });
function cards(list) { const p = [], u = [], n = [], ix = []; for (const { o, d, s, w, l, droop, nn } of list) { for (let k = 0; k <= 2; k++) { const t = k / 2, c = o.clone().addScaledVector(d, l * t); c.y -= droop * t * t * l; for (const e of [-1, 1]) { const q = c.clone().addScaledVector(s, e * w / 2); p.push(q.x, q.y, q.z); u.push((e + 1) / 2, t); n.push(nn.x, nn.y, nn.z); } } const b = p.length / 3 - 6; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }
function coniferGeo() {
  const V = THREE.Vector3, list = []; for (let i = 0; i < 24; i++) { const t = i / 23, y = .09 + t * .85, r = (Math.pow(1 - t, .8) * .21 + .022) * (.8 + rnd() * .4), n = t > .85 ? 4 : 6; for (let k = 0; k < n; k++) { const a = i * 2.4 + k / n * 6.283 + rnd() * .5, d = new V(Math.cos(a), .16 + t * .5, Math.sin(a)).normalize(); list.push({ o: new V(0, y, 0), d, s: new V(-Math.sin(a), (rnd() - .5) * .7, Math.cos(a)).normalize(), w: r * .92, l: r * (.85 + rnd() * .3), droop: .3 + .35 * (1 - t), nn: new V(Math.cos(a), .75, Math.sin(a)).normalize() }); } }
  list.push({ o: new V(0, .86, 0), d: new V(0, 1, 0), s: new V(1, 0, 0), w: .05, l: .14, droop: 0, nn: new V(0, 1, 0) }); return cards(list);
}
function bushGeo() { const V = THREE.Vector3, l = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, e = .25 + (i % 4) * .33, d = new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); l.push({ o: new V(0, -.05, 0), d, s: new V(-Math.sin(a), 0, Math.cos(a)), w: 1, l: .85 + rnd() * .3, droop: .1, nn: d.clone().add(new V(0, .6, 0)).normalize() }); } return cards(l); }
const VEG_F = HGL + `uniform sampler2D uTex; uniform vec3 uTint; varying vec2 vUv; varying vec3 vW,vN; varying float vA; varying vec3 vT; void main(){ vec4 t=texture2D(uTex,vUv); vec2 z=vUv*vec2(textureSize(uTex,0)); float lod=max(0.,.5*log2(max(dot(dFdx(z),dFdx(z)),dot(dFdy(z),dFdy(z))))); float a=(t.a*(1.+lod*.22)-.5)/max(fwidth(t.a),.0001)+.5; if(a<.35) discard; vec3 c=t.rgb/max(t.a,.3)*uTint*vT; vec3 n=normalize(vN); float back=pow(max(dot(normalize(vW-cameraPosition),uSun),0.),3.);
  vec3 o=lit(c,n,shadowAt(vW.xz)*.85+.0,vA,vW)+c*uSunCol*shadowAt(vW.xz)*(back*.55+.12)*vA; gl_FragColor=vec4(fogged(o,vW),min(a,1.)); }`;
export function makePlants(renderer, quality) {
  const g = new THREE.Group(), bt = branchTex(), lt = leafTex(), geo = coniferGeo(), bark = new THREE.CylinderGeometry(.004, .016, .95, 6).translate(0, .47, 0);
  const inst = (src, n) => { const q = new THREE.InstancedBufferGeometry(); q.index = src.index; for (const k of ['position', 'normal', 'uv']) q.setAttribute(k, src.attributes[k]); q.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); q.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage)); q.instanceCount = 0; return q; };
  const VV = `attribute vec4 aI; attribute vec2 aR; varying vec2 vUv; varying vec3 vW,vN,vT; varying float vA; void main(){ float hv=fract(sin(aI.x*12.9+aI.z*4.1)*437.58); vT=mix(vec3(.58,.72,.66),vec3(1.12,1.,.72),hv); float c=cos(aR.x),s=sin(aR.x); mat2 r=mat2(c,s,-s,c); vec3 p=position; vA=mix(.5,1.,clamp(length(p.xz)*4.2+p.y*.35,0.,1.)); p.xz=r*p.xz; vN=vec3(r*normal.xz,normal.y).xzy; p*=aI.w; float w=sin(uTime*1.3+aI.x*.21+aI.z*.17)*.012*p.y+sin(uTime*3.7+aI.x+p.y*2.)*.006*length(p.xz); p.x+=w; vW=aI.xyz+p; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
  const veg = (src, n, tex, tint, vs = VV) => { const m = mat({ uniforms: { ...L, uTex: { value: tex }, uTint: { value: new THREE.Color(tint) } }, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: 'uniform float uTime;\n' + vs, fragmentShader: VEG_F }); const me = new THREE.Mesh(inst(src, n), m); me.frustumCulled = false; g.add(me); return me; };
  // far trees: photograph the detailed tree once and reuse it as a cut-out
  const rt = new THREE.WebGLRenderTarget(256, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), sc = new THREE.Scene(), oc = new THREE.OrthographicCamera(-.27, .27, 1.02, -.02, -2, 2);
  const im = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: bt }, b: { value: 0 } }, vertexShader: 'varying vec2 u; varying float a; void main(){ u=uv; a=mix(.45,1.05,clamp(length(position.xz)*4.2+position.z*1.6,0.,1.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D t; uniform float b; varying vec2 u; varying float a; void main(){ if(b>.5){ gl_FragColor=vec4(.055,.035,.02,1.); return; } vec4 c=texture2D(t,u); if(c.a<.4) discard; gl_FragColor=vec4(c.rgb*a,1.); }' }), im2 = im.clone(); im2.uniforms.b.value = 1;
  sc.add(new THREE.Mesh(geo, im), new THREE.Mesh(bark, im2)); const oldA = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, oc); renderer.setRenderTarget(null); renderer.setClearColor(0, oldA);
  const cross = cards([0, 1].map(k => ({ o: new THREE.Vector3(0, -.02, 0), d: new THREE.Vector3(0, 1, 0), s: new THREE.Vector3(k ? 0 : 1, 0, k ? 1 : 0), w: .54, l: 1.04, droop: 0, nn: new THREE.Vector3(0, .8, .6) })));
  const FARV = VV.replace('vA=mix(.5,1.,clamp(length(p.xz)*4.2+p.y*.35,0.,1.));', 'vA=mix(.6,1.,p.y);').replace('vN=vec3(r*normal.xz,normal.y).xzy;', 'vec3 tc=normalize(cameraPosition-aI.xyz); vec3 sd=vec3(r*vec2(position.x,position.z),0.); vN=normalize(vec3(tc.x,.7,tc.z)+vec3(sd.x,0.,sd.y)*3.);');
  const MAXN = quality ? 1300 : 420, near = veg(geo, MAXN, bt, '#ffffff'), far = veg(cross, 15000, rt.texture, '#ffffff', FARV), bush = veg(bushGeo(), 2300, lt, '#ffffff');
  const trunk = new THREE.Mesh(inst(bark, MAXN), mat({ uniforms: L, vertexShader: 'attribute vec4 aI; varying vec3 vW,vN; void main(){ vN=normal; vW=aI.xyz+position*aI.w; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }', fragmentShader: HGL + 'varying vec3 vW,vN; void main(){ gl_FragColor=vec4(fogged(lit(vec3(.075,.05,.032)*(.5+texture2D(uRock,vec2(atan(vN.x,vN.z),vW.y*.4)).r),normalize(vN),shadowAt(vW.xz),.7,vW),vW),1.); }' })); trunk.frustumCulled = false; g.add(trunk);

  const NG = quality ? 34000 : 9000, W = quality ? 92 : 56, gg = inst(cards([0, 1].map(k => ({ o: new THREE.Vector3(0, 0, 0), d: new THREE.Vector3(0, 1, 0), s: new THREE.Vector3(k ? 0 : 1, 0, k ? 1 : 0), w: 1.5, l: .75, droop: 0, nn: new THREE.Vector3(0, 1, 0) }))), NG);
  for (let i = 0; i < NG; i++) gg.attributes.aI.setXYZW(i, rnd() * W, rnd(), rnd() * W, .5 + rnd() * .75), gg.attributes.aR.setXY(i, rnd() * 6.283, rnd()); gg.instanceCount = NG;
  const grass = new THREE.Mesh(gg, mat({
    uniforms: { ...L, ...PAL, uTex: { value: bladeTex() } }, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: 'uniform sampler2D uNoise; uniform float uTime,uGrass,uSnow,uSea,uFill; uniform vec3 gA,gB;' + HGL + `attribute vec4 aI; attribute vec2 aR; varying vec2 vUv; varying vec3 vW,vN,vC; varying float vA; const float W=${W}.; void main(){ vec2 c=cameraPosition.xz,q=c+mod(aI.xz-c+W*.5,W)-W*.5; vec3 n=nAt(q); float rd=texture2D(uD,mir(q/SIZE+.5)).r*127.5; float m2=texture2D(uNoise,q*.0067+.3).a,m3=texture2D(uNoise,q*.043+.7).r; float d=distance(q,c);
      float k=smoothstep(4.9,9.5,rd+(aR.y-.5)*2.)*smoothstep(.72,.86,n.y)*smoothstep(W*.5,W*.34,d)*step(aI.y,uGrass*(1.35-smoothstep(.45,.72,m3)*1.1)); float h=hAt(q); k*=(1.-smoothstep(-40.,20.,h-uSnow))*step(uSea+3.5,h); if(uSea>-1e3) k*=smoothstep(8.,17.,rd); float a=aR.x; vec3 p=position; p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz; p*=aI.w*k*(.7+.7*m2); p.x+=(sin(uTime*1.9+q.x*.35+q.y*.2)+sin(uTime*4.1+q.x*1.3)*.35)*.09*uv.y*uv.y*k; vW=vec3(q.x,h-.05,q.y)+p; vN=n; vUv=uv; vA=mix(.35,1.05,uv.y)*mix(1.,texture2D(uI,mir(q/SIZE+.5)).r,.7); vC=mix(gA,gB,clamp(smoothstep(.32,.68,m2*.6+m3*.4)+(aR.y-.5)*.7,0.,1.)); vC=vC*vC*1.25; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: HGL + 'uniform sampler2D uTex; varying vec2 vUv; varying vec3 vW,vN,vC; varying float vA; void main(){ vec4 t=texture2D(uTex,vUv); float a=(t.a-.45)/max(fwidth(t.a),.0001)+.5; if(a<.3) discard; vec3 c=vC*(t.r/max(t.a,.4))*1.7; float s=shadowAt(vW.xz),b=pow(max(dot(normalize(vW-cameraPosition),uSun),0.),3.); vec3 o=lit(c,normalize(vN+vec3(0.,.4,0.)),s,vA,vW)*mix(.7,1.1,vA)+c*uSunCol*s*b*.5*vA; gl_FragColor=vec4(fogged(o,vW),min(a,1.)); }'
  })); grass.frustumCulled = false; g.add(grass);

  const rg = new THREE.IcosahedronGeometry(1, 6); { const p = rg.attributes.position, v = new THREE.Vector3(); const nn = (x, y, z) => Math.sin(x * 2.1 + Math.sin(y * 1.7)) * Math.cos(z * 2.3 + Math.sin(x * 1.3)); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let r = 1 + nn(v.x, v.y, v.z) * .2 + nn(v.x * 2.7 + 3, v.y * 2.7, v.z * 2.7) * .09; for (const [a, b, c, d] of [[.7, .5, .5, .72], [-.6, .6, -.5, .7], [.1, .95, .2, .66], [-.4, .1, .9, .74], [.8, -.1, -.6, .76]]) { const q = v.x * a + v.y * b + v.z * c; if (q * r > d) r = d / q; } v.multiplyScalar(r); p.setXYZ(i, v.x, v.y * .75, v.z); } rg.computeVertexNormals(); }
  const rocks = new THREE.InstancedMesh(rg, stone('#888', { mix: 0, scale: .33 }), quality ? 520 : 220); rocks.frustumCulled = false; g.add(rocks);

  let trees = [], bushes = [], last = new THREE.Vector3(1e9, 0, 0);
  const st = { trees };
  g.userData.plant = P => {
    seed = 4242; trees = []; bushes = []; const o = {}, dm = new THREE.Object3D(); let rds = []; for (let s = 0; s < LENGTH; s += 10) rds.push([at(s, o).x, o.z, s]);
    const rd = (x, z) => { let m = 1e9, b = 0; for (const [a, c, s] of rds) { const d = (a - x) ** 2 + (c - z) ** 2; if (d < m) { m = d; b = s; } } return [Math.sqrt(m), b]; }, open = (x, z, s, d) => { if (!ROUTE.view || d > 300) return false; at(s, o); return (x - o.x) * -o.tz + (z - o.z) * o.tx < 0; }; // keep the view side clear
    const clump = (x, z) => .5 + .5 * Math.sin(x * .013 + Math.sin(z * .017) * 2) * Math.cos(z * .011 + Math.sin(x * .009) * 2);
    for (let i = 0; i < P.trees * 9 && trees.length < P.trees; i++) { const close = i % 3 === 0; let x, z; if (close) { at(rnd() * LENGTH, o); const u = (rnd() - .5) * 2, r = Math.sign(u) * (11 + Math.pow(Math.abs(u), 1.6) * 210); x = o.x - o.tz * r; z = o.z + o.tx * r; } else { x = (rnd() - .5) * SIZE; z = (rnd() - .5) * SIZE; } if (Math.abs(x) > 1480 || Math.abs(z) > 1480) continue; if (rnd() > Math.pow(clump(x, z), P.trees > 9000 ? .5 : 1.5)) continue; const y = hAt(x, z); if (y > P.snow - 10 || (ROUTE.sea && y < 5) || slope(x, z) < .76) continue; const [d, s] = rd(x, z); if (d < 11 || (open(x, z, s, d) && (d < 150 || ROUTE.sea)) || (d < 24 && Math.min(Math.abs(s - T0), Math.abs(s - T1)) < 40)) continue; trees.push([x, y - .3, z, 8 + rnd() * rnd() * 13, rnd() * 6.283]); }
    for (let i = 0; i < P.bush * 4 && bushes.length < P.bush; i++) { at(rnd() * LENGTH, o); const u = (rnd() - .5) * 2, r = Math.sign(u) * (7.5 + Math.pow(Math.abs(u), 2) * 150), x = o.x - o.tz * r, z = o.z + o.tx * r; if (slope(x, z) < .74 || (ROUTE.sea && hAt(x, z) < 4)) continue; const [d, s] = rd(x, z); if (d < 7.3 || (s > T0 - 20 && s < T1 + 20 && d < 20)) continue; bushes.push([x, hAt(x, z), z, .5 + rnd() * rnd() * 1.5, rnd() * 6]); }
    bushes.forEach((t, i) => { bush.geometry.attributes.aI.setXYZW(i, t[0], t[1], t[2], t[3]); bush.geometry.attributes.aR.setXY(i, t[4], 0); }); bush.geometry.instanceCount = bushes.length; bush.geometry.attributes.aI.needsUpdate = bush.geometry.attributes.aR.needsUpdate = true; bush.material.uniforms.uTint.value.set(P.strata ? '#d9c79a' : '#c8d29c');
    for (let i = 0; i < rocks.count; i++) { at(300 + rnd() * (LENGTH - 300), o); const u = (rnd() - .5) * 2, r = Math.sign(u) * (8 + u * u * 95), x = o.x - o.tz * r, z = o.z + o.tx * r, [d, s] = rd(x, z), k = (.25 + rnd() * rnd() * rnd() * 3.4) * (d < 7.5 || slope(x, z) < .7 || (s > T0 - 25 && s < T1 + 25 && d < 22) ? 0 : d < 11 ? .45 : 1); dm.position.set(x, hAt(x, z) + k * .12, z); dm.rotation.set(rnd() * .7, rnd() * 6, rnd() * .7); dm.scale.set(k * (1 + rnd() * .6), k, k * (1 + rnd() * .5)); dm.updateMatrix(); rocks.setMatrixAt(i, dm.matrix); } rocks.instanceMatrix.needsUpdate = true;
    st.trees = trees; last.set(1e9, 0, 0);
  };
  g.userData.trees = () => st.trees;
  g.userData.update = cam => {
    if (cam.position.distanceToSquared(last) < 36) return; last.copy(cam.position); const R = quality ? 150 : 85; let a = 0, b = 0; const nI = near.geometry.attributes.aI, nR = near.geometry.attributes.aR, fI = far.geometry.attributes.aI, fR = far.geometry.attributes.aR, tI = trunk.geometry.attributes.aI;
    for (const t of trees) { const dx = t[0] - last.x, dy = t[1] - last.y, dz = t[2] - last.z; if (a < MAXN && dx * dx + dy * dy + dz * dz < R * R) { nI.setXYZW(a, t[0], t[1], t[2], t[3]); tI.setXYZW(a, t[0], t[1], t[2], t[3]); nR.setXY(a++, t[4], 0); } else { fI.setXYZW(b, t[0], t[1], t[2], t[3]); fR.setXY(b++, t[4], 0); } }
    near.geometry.instanceCount = trunk.geometry.instanceCount = a; far.geometry.instanceCount = b; for (const q of [nI, nR, fI, fR, tI]) q.needsUpdate = true;
  };
  return g;
}

export function bakeShadow(renderer, trees, quality) {
  const n = quality ? 2048 : 1024, rt = L.uSh.rt ??= new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), s = U.uSun.value;
  bakeQuad(renderer, rt, `varying vec2 vUv; uniform highp sampler2D uH; uniform vec3 S; uniform float sea; void main(){ float h=max(texture2D(uH,vUv).r,sea)+1.5,k=1.,l=length(S.xz),t=7.; vec2 d=S.xz/max(l,.001); float e=S.y/max(l,.001); for(int i=0;i<76;i++){ vec2 u=vUv+d*t/${SIZE}.; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; vec2 q=u*1024.-.5,f=fract(q); u=(floor(q)+.5)/1024.; const float x=1./1024.; float g=h+e*t-mix(mix(texture2D(uH,u).r,texture2D(uH,u+vec2(x,0.)).r,f.x),mix(texture2D(uH,u+vec2(0.,x)).r,texture2D(uH,u+x).r,f.x),f.y); k=min(k,g/(t*.05+2.5)+.5); if(k<=0.) break; t+=3.+t*.045; } gl_FragColor=vec4(vec3(clamp(k,0.,1.)),1.); }`, { uH: L.uH, S: { value: s }, sea: U.uSea }, null);
  if (trees.length) {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2); g.index = p.index; g.setAttribute('position', p.attributes.position); const a = new Float32Array(trees.length * 3); trees.forEach((t, i) => a.set([t[0], t[2], t[3]], i * 3)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 3)); g.instanceCount = trees.length;
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, blending: THREE.MultiplyBlending, uniforms: { S: { value: s } }, vertexShader: `attribute vec3 aT; uniform vec3 S; varying vec2 v; void main(){ v=position.xy; vec2 d=-normalize(S.xz+.0001),q=vec2(-d.y,d.x); float L=min(aT.z*length(S.xz)/S.y,38.)*.5; vec2 p=aT.xy+d*(position.y*(L+aT.z*.12)+L*.8)+q*position.x*aT.z*.2; gl_Position=vec4(p/${SIZE / 2}.,0.,1.); }`, fragmentShader: 'varying vec2 v; void main(){ float w=mix(1.,.35,v.y*.5+.5); float a=smoothstep(1.,.3,length(vec2(v.x/w,v.y))); gl_FragColor=vec4(vec3(1.-a*.8),1.); }' });
    const me = new THREE.Mesh(g, m), sc = new THREE.Scene(), ac = renderer.autoClear; me.frustumCulled = false; sc.add(me); renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(null); renderer.autoClear = ac; g.dispose(); m.dispose();
  }
  L.uSh.value = rt.texture;
}
export function setScene(name) { const P = SCENES[name] || SCENES.mountain; for (const k of ['gA', 'gB', 'dirt', 'rA', 'rB', 'rC']) PAL[k].value.set(P[k]).convertLinearToSRGB(); PAL.uSnow.value = P.snow; PAL.uStrata.value = P.strata; PAL.uGrass.value = P.grass; return P; }
