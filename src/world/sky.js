import * as THREE from 'three';
import { AIR, bakeAir } from './air.js';
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), f = x => ({ value: x });
// One set of light uniforms shared by every material in the ride, so everything sits in the same air.
export const U = {
  uSun: v3(0, 1, 0), uSunCol: v3(), uZen: v3(), uHor: v3(), uGlow: v3(), uAmb: v3(), uBounce: v3(),
  uFog: f(.0006), uNight: f(0), uTime: f(0), uCloud: f(.5), uHeadP: v3(), uHeadD: v3(0, 0, -1), uHead: f(0),
  uNoise: f(null), uRock: f(null), uGround: f(null), uTT: { value: new THREE.Vector2() }, uSea: f(-1e4), uFill: f(0), ...AIR
};
export const COMMON = /* glsl */`
uniform vec3 uSun,uSunCol,uZen,uHor,uGlow,uAmb,uBounce,uHeadP,uHeadD; uniform float uFog,uNight,uTime,uCloud,uHead,uSea,uFill; uniform float uAir; uniform vec2 uTT; uniform sampler2D uNoise,uRock,uGround,uAirT;
vec3 skyBase(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uHor,uZen,pow(1.-exp(-y*3.4),.75)); if(uAir>0.) c=mix(c,textureLod(uAirT,vec2(dot(d.xz,uSun.xz)/(length(d.xz)*length(uSun.xz)+1e-5)*.5+.5,sqrt(y)),0.).rgb,uAir); float m=max(dot(d,uSun),0.); return c+uGlow*(pow(m,5.)*.3+pow(m,40.)*.7)*exp(-y*2.2); }
vec3 fogged(vec3 c,vec3 w){ vec3 v=w-cameraPosition; float l=length(v); v/=max(l,.001); float hf=exp(-max(w.y-110.,0.)*.004); float k=1.-exp(-pow(l*uFog*mix(.5,1.35,hf),1.3)); return mix(c,skyBase(normalize(vec3(v.x,abs(v.y)*.4+.03,v.z))),k); }
vec3 headLight(vec3 w,vec3 n){ vec3 v=w-uHeadP; float l=length(v); v/=max(l,.01); float c=dot(v,uHeadD); return uHead*vec3(1.,.92,.78)*(smoothstep(.80,.985,c)+smoothstep(.55,.9,c)*.12)*(max(dot(n,-v),0.)*.75+.25)/(1.+l*.06+l*l*.0011); }
vec3 lit(vec3 a,vec3 n,float sh,float ao,vec3 w){ float cs=mix(1.,smoothstep(.28,.62,texture2D(uNoise,w.xz*.00042+uTime*.0011).r),uCloud*.65);
 return a*(uSunCol*max(dot(n,uSun),0.)*sh*cs+(uAmb*(n.y*.5+.5)+uBounce*(.5-.35*n.y))*ao+headLight(w,n)); }
vec4 tri(sampler2D t,vec3 p,vec3 b){ vec4 x=texture2D(t,p.zy),y=texture2D(t,p.xz),z=texture2D(t,p.xy); vec2 dx=x.gb*2.-1.,dy=y.gb*2.-1.,dz=z.gb*2.-1.; return vec4(x.r*b.x+y.r*b.y+z.r*b.z, vec3(0.,dx.y,dx.x)*b.x+vec3(dy.x,0.,dy.y)*b.y+vec3(dz.x,dz.y,0.)*b.z); }
vec3 blend3(vec3 n){ vec3 b=pow(abs(n),vec3(4.)); return b/(b.x+b.y+b.z); }
`;
export const mat = o => new THREE.ShaderMaterial({ ...o, uniforms: { ...U, ...o.uniforms }, fragmentShader: COMMON + o.fragmentShader });

export const TIMES = {
  sunrise: { el: 11, sun: [5.4, 3.3, 1.8], zen: [.12, .25, .5], hor: [.86, .56, .42], glow: [1.7, .75, .28], amb: [.36, .44, .66], bounce: [.3, .2, .14], fog: .00075, exp: .95, night: 0, cloud: .75 },
  day: { el: 44, sun: [3.5, 3.25, 2.85], zen: [.06, .17, .48], hor: [.42, .58, .78], glow: [.5, .45, .35], amb: [.24, .34, .54], bounce: [.17, .15, .11], fog: .00042, exp: .84, night: 0, cloud: .55 },
  sunset: { el: 8, sun: [3.75, 1.98, .94], zen: [.12, .17, .4], hor: [.95, .46, .27], glow: [2.2, .8, .2], amb: [.36, .36, .58], bounce: [.34, .18, .11], fog: .0008, exp: .84, night: 0, cloud: .85 },
  night: { el: 38, sun: [.2, .27, .44], zen: [.006, .013, .036], hor: [.032, .052, .098], glow: [.05, .06, .09], amb: [.034, .05, .095], bounce: [.012, .015, .022], fog: .0006, exp: 1.3, night: 1, cloud: .4 }
};
export function setTime(name, az = 2.5) {
  const t = TIMES[name] || TIMES.day, e = t.el * Math.PI / 180;
  U.uSun.value.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e));
  for (const [k, u] of [['sun', 'uSunCol'], ['zen', 'uZen'], ['hor', 'uHor'], ['glow', 'uGlow'], ['amb', 'uAmb'], ['bounce', 'uBounce']]) U[u].value.fromArray(t[k]);
  U.uFog.value = t.fog; U.uNight.value = t.night; U.uCloud.value = t.cloud; U.uAir.value = t.night ? 0 : t.el > 30 ? .85 : .4;
  // With a low sun the light is worked out for a few minutes later than the shadows are, when the air turns it orange.
  if (!t.night) { const l = c => c[0] * .3 + c[1] * .59 + c[2] * .11, h = l(t.hor), z = l(t.zen); bakeAir(t.el > 30 ? e : e * .2, y => h + (z - h) * Math.pow(1 - Math.exp(-y * 3.4), .75), t.el > 30 ? 1 : 2.4); } return t;
}

const FULL = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function bakeQuad(renderer, target, fragmentShader, uniforms = {}, extra) {
  const m = new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), c = new THREE.Camera();
  q.frustumCulled = false; s.add(q); extra?.(s); const old = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(s, c); renderer.setRenderTarget(old); m.dispose(); q.geometry.dispose();
}
const TILE = /* glsl */`
varying vec2 vUv;
vec2 h2(vec2 p,float P){ p=mod(p,P); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float pn(vec2 p,float P){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); 
#define G(o) dot(h2(i+o,P)*2.-1.,f-o)
 return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y); }
float fb(vec2 u,float P,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*pn(u*P+float(i)*3.7,P); P*=2.; a*=.5; } return s; }
float rd(vec2 u,float P,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ float n=1.-abs(pn(u*P+float(i)*5.1,P))*2.; s+=a*n*n; P*=2.; a*=.5; } return s; }
vec2 vo(vec2 u,float P){ vec2 p=u*P,i=floor(p),f=p-i; float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); float d=length(o+h2(i+o,P)-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return vec2(a,b); }
`;
export function bakeNoise(renderer) {
  const rt = n => new THREE.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, depthBuffer: false });
  const go = (H, k) => { const t = rt(1024); bakeQuad(renderer, t, TILE + H + `void main(){ float e=1./1024.,h=H(vUv); vec2 d=vec2(H(vUv+vec2(e,0.))-h,H(vUv+vec2(0.,e))-h)*${k}; gl_FragColor=vec4(clamp(h,0.,1.),clamp(-d*.5+.5,0.,1.),1.); }`); return t.texture; };
  U.uRock.value = go('float H(vec2 u){ vec2 w=u+vec2(fb(u,4.,4),fb(u+.5,4.,4))*.09; vec2 v=vo(w,7.),v2=vo(w*1.+.37,19.); float c=smoothstep(0.,.16,v.y-v.x),c2=smoothstep(0.,.2,v2.y-v2.x); return .06+rd(w,5.,8)*.62+fb(w,11.,7)*.5+c*.07+c2*.03+.09; }', '30.');
  U.uGround.value = go('float H(vec2 u){ vec2 v=vo(u+fb(u,8.,3)*.02,34.); float p=smoothstep(.42,.1,v.x)*step(.6,h2(floor(u*34.),34.).x); return .42+fb(u,6.,8)*.62+fb(u,90.,3)*.25+p*.16; }', '20.');
  const t = rt(1024); bakeQuad(renderer, t, TILE + 'void main(){ gl_FragColor=vec4(fb(vUv,5.,8)*.9+.5,rd(vUv,6.,7),fb(vUv+.31,48.,5)*.9+.5,fb(vUv+.7,3.,9)*.9+.5); }'); U.uNoise.value = t.texture;
}
export function makeSky() {
  const m = mat({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d;
    float cl(vec2 p){ float w=uTime*.0016; float a=texture2D(uNoise,p*.05+w).r*.62+texture2D(uNoise,p*.13-w*.6+.3).a*.26+texture2D(uNoise,p*.41+w).r*.12; return a; }
    float hs(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
    void main(){ vec3 r=normalize(d); vec3 c=skyBase(r); float m=dot(r,uSun);
      if(uNight>.5){ vec3 q=r*150.,i=floor(q); float s=hs(i); vec3 o=q-i-.5; float b=smoothstep(.34,.0,length(o))*step(.993,s)*(.4+3.*fract(s*913.7)); float mw=pow(max(1.-abs(dot(r,normalize(vec3(.5,.35,-.6)))),0.),7.)*texture2D(uNoise,r.xz*.7+r.y*.4).g; c+=(vec3(.75,.85,1.)*b+vec3(.05,.055,.09)*mw)*smoothstep(0.,.2,r.y);
        c+=vec3(1.6,1.7,1.9)*smoothstep(.99965,.9998,m)*(.6+.6*texture2D(uNoise,r.xz*9.).r)+vec3(.05,.06,.09)*pow(max(m,0.),220.); }
      else c+=uSunCol*(smoothstep(.99985,.99996,m)*9.+pow(max(m,0.),900.)*.35);
      if(r.y>.0){ vec2 p=r.xz/(r.y+.11)*2.1; float th=mix(.62,.44,uCloud),k=cl(p),a=smoothstep(th,th+.2,k); float l=cl(p+uSun.xz*.34); float sh=clamp(.55+(k-l)*4.2,0.,1.)*mix(1.,.62,smoothstep(th+.08,th+.34,k)); 
        vec3 cc=mix(uAmb*.85+uHor*.25,uSunCol*.24+uHor*.42,sh)+uGlow*pow(max(m,0.),10.)*.9*(1.-a*.55); c=mix(c,cc,a*smoothstep(.0,.16,r.y)*.94); }
      gl_FragColor=vec4(c,1.); }`
  });
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 5), m); s.frustumCulled = false; s.renderOrder = 10; return s;
}
