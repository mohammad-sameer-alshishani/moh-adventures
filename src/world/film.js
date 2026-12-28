import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
// What a camera on the road would see: things close to it smear with speed, and the sun sends shafts of light past whatever stands in its way.
// It runs before the bike is drawn, so the cockpit and its numbers stay sharp.
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class FilmPass extends Pass {
  constructor() {
    super(); this.quad = new FullScreenQuad(); const q = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.a = q(); this.b = q(); this.enabled = false; this.v = new THREE.Vector3(); this.on = true;
    // only the light itself and not its glitter on the water, a quarter of the size; anything standing before it stays black
    this.pick = new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, c: { value: new THREE.Vector2() }, asp: { value: 1 }, low: { value: 1 }, hz: { value: -1 } }, fragmentShader: 'uniform sampler2D t; uniform vec2 c; uniform float asp,low,hz; varying vec2 u; void main(){ vec3 x=min(texture2D(t,u).rgb,vec3(6.)); float l=max(x.r,max(x.g,x.b)); vec2 d=(u-c)*vec2(asp,1.); gl_FragColor=vec4(x*smoothstep(low,low*1.9,l)*exp(-dot(d,d)*5.)*smoothstep(hz-.01,hz+.03,u.y),1.); }' });
    // marched towards the light, twice: a few long steps, then the gaps between them
    this.march = new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, c: { value: new THREE.Vector2() }, st: { value: 1 } }, fragmentShader: 'uniform sampler2D t; uniform vec2 c; uniform float st; varying vec2 u; void main(){ vec2 d=(c-u)*st; vec3 s=vec3(0.); float w=1.,n=0.; for(int i=0;i<12;i++){ vec2 p=u+d*float(i)/12.; s+=texture2D(t,p).rgb*w*step(0.,p.y)*step(p.y,1.); n+=w; w*=.93; } gl_FragColor=vec4(s/n,1.); }' });
    // each point is followed back along the ride. How far away it is comes from tracing its ray to the road, and in the tunnel to the walls and the roof.
    this.mix = new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, rays: { value: null }, rk: { value: 0 }, inv: { value: new THREE.Matrix4() }, vp: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, mv: { value: new THREE.Vector3() }, rt: { value: new THREE.Vector3() }, tun: { value: 0 }, blur: { value: 0 } },
      fragmentShader: `uniform sampler2D t,rays; uniform float rk,tun,blur; uniform mat4 inv,vp; uniform vec3 eye,mv,rt; varying vec2 u;
      void main(){ vec3 c; if(blur>.5){ vec4 f=inv*vec4(u*2.-1.,1.,1.); vec3 d=normalize(f.xyz/f.w-eye); float k=d.y<-.004?1.5/-d.y:400.; if(tun>.5) k=min(k,min(4.8/max(abs(dot(d,rt)),.001),d.y>0.?5./max(d.y,.001):400.)); k=min(k,400.);
        vec4 q=vp*vec4(eye+d*k-mv,1.); vec2 m=(q.xy/q.w*.5+.5-u); float l=length(m); m*=min(1.,.05/max(l,1e-5)); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; c=vec3(0.); for(int i=0;i<8;i++) c+=texture2D(t,clamp(u+m*((float(i)+.5+j)/8.-.5),vec2(.001),vec2(.999))).rgb; c/=8.; }
        else c=texture2D(t,u).rgb; if(rk>0.) c+=texture2D(rays,u).rgb*rk; gl_FragColor=vec4(c,1.); }` });
  }
  setSize(w, h) { const x = Math.max(2, w >> 2), y = Math.max(2, h >> 2); this.a.setSize(x, y); this.b.setSize(x, y); }
  // o: { move: metres per second as a vector, right, tunnel, light: where it shines from (null: nowhere), power, low }
  aim(camera, o) {
    const m = this.mix.uniforms, sp = o.move.length(); m.blur.value = sp > 5 ? 1 : 0; m.mv.value.copy(o.move).multiplyScalar(1 / 115); m.rt.value.copy(o.right); m.tun.value = o.tunnel ? 1 : 0; m.eye.value.copy(camera.position); m.vp.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); m.inv.value.copy(m.vp.value).invert(); let k = 0;
    if (o.light && o.power > .01) { const v = this.v.copy(o.light), front = v.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0; v.project(camera); const off = Math.max(Math.abs(v.x), Math.abs(v.y)); if (front && off < 1.7) { k = o.power * Math.min(1, (1.7 - off) / .7); const c = this.pick.uniforms.c.value.set(v.x * .5 + .5, v.y * .5 + .5); this.march.uniforms.c.value.copy(c); this.pick.uniforms.asp.value = camera.aspect; this.pick.uniforms.low.value = o.low; this.pick.uniforms.hz.value = o.tunnel ? -1 : v.copy(o.light).sub(camera.position).setY(0).normalize().multiplyScalar(9000).add(camera.position).project(camera).y * .5 + .5; } }
    m.rk.value = k; this.enabled = this.on && (k > .01 || m.blur.value > 0);
  }
  draw(r, m, to) { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r); }
  render(r, write, read) {
    const m = this.mix.uniforms; if (m.rk.value > .01) { this.pick.uniforms.t.value = read.texture; this.draw(r, this.pick, this.a); this.march.uniforms.t.value = this.a.texture; this.march.uniforms.st.value = .9; this.draw(r, this.march, this.b); this.march.uniforms.t.value = this.b.texture; this.march.uniforms.st.value = .9 / 12; this.draw(r, this.march, this.a); m.rays.value = this.a.texture; }
    m.t.value = read.texture; this.draw(r, this.mix, this.renderToScreen ? null : write);
  }
}
