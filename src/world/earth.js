import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
const R = 10;
export const toVec = (lat, lng, r = R) => { const a = lat * Math.PI / 180, b = lng * Math.PI / 180; return new THREE.Vector3(Math.cos(a) * Math.cos(b) * r, Math.sin(a) * r, -Math.cos(a) * Math.sin(b) * r); };
export async function createEarth(renderer, base, step) {
  const L = new THREE.TextureLoader(), get = async (n, srgb) => { const t = await L.loadAsync(base + 'earth/' + n + '.webp'); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.wrapS = THREE.RepeatWrapping; step(); return t; };
  const [day, night, topo, water, clouds, stars] = await Promise.all([get('day', 1), get('night', 1), get('topo'), get('water'), get('clouds'), get('stars', 1)]);
  const scene = new THREE.Scene(), sun = { value: new THREE.Vector3(1, .3, .6).normalize() }, spin = { value: 0 }, dim = { value: 0 };
  const VS = 'varying vec2 vUv; varying vec3 n,w; void main(){ vUv=uv; n=normalize(position); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }';
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 192, 128), new THREE.ShaderMaterial({
    uniforms: { day: { value: day }, night: { value: night }, topo: { value: topo }, water: { value: water }, cl: { value: clouds }, sun, spin, dim }, vertexShader: VS,
    fragmentShader: `uniform sampler2D day,night,topo,water,cl; uniform vec3 sun; uniform float spin,dim; varying vec2 vUv; varying vec3 n,w; void main(){ vec3 N=normalize(n),E=normalize(vec3(-N.z,0.,N.x)*-1.),T=cross(N,E); vec2 e=vec2(1./2048.,1./1024.); float hx=texture2D(topo,vUv+vec2(e.x,0.)).r-texture2D(topo,vUv-vec2(e.x,0.)).r,hy=texture2D(topo,vUv+vec2(0.,e.y)).r-texture2D(topo,vUv-vec2(0.,e.y)).r;
      vec3 Nb=normalize(N-(E*hx+T*hy)*2.6); vec3 V=normalize(cameraPosition-w); float nl=dot(N,sun),d=smoothstep(-.06,.28,nl)*max(dot(Nb,sun)*1.05+.06,0.); vec3 c=texture2D(day,vUv).rgb; c=pow(c,vec3(1.06))*vec3(1.04,1.,.97); float wa=texture2D(water,vUv).r; float sh=texture2D(cl,vUv+vec2(spin,0.)+vec2(.0022,.0012)).r;
      vec3 H=normalize(V+sun); float sp=pow(max(dot(N,H),0.),70.)*wa*.75+pow(max(dot(N,H),0.),9.)*wa*.10; vec3 o=c*d*2.7*(1.-sh*.55)+vec3(1.,.86,.66)*sp*smoothstep(0.,.2,nl)*(1.-sh*.7)*1.5;
      vec3 ni=texture2D(night,vUv).rgb; float g=dot(ni,vec3(.33)); o+=vec3(1.,.72,.4)*pow(g,1.35)*3.4*smoothstep(.08,-.12,nl)*(1.-sh*.6); o+=c*vec3(.02,.035,.07)*.6;
      float f=pow(1.-max(dot(N,V),0.),3.2); o=mix(o,vec3(.32,.58,1.)*(smoothstep(-.25,.5,nl)*1.7),f*.75); o+=vec3(1.,.38,.13)*exp(-pow((nl-.03)*9.,2.))*.09; o=mix(o,vec3(dot(o,vec3(.3,.59,.11)))*vec3(.045,.06,.09)+o*.05,dim); gl_FragColor=vec4(o,1.); }`
  }));
  const cl = new THREE.Mesh(new THREE.SphereGeometry(R * 1.0085, 160, 100), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { cl: { value: clouds }, sun, spin }, vertexShader: VS, fragmentShader: 'uniform sampler2D cl; uniform vec3 sun; uniform float spin; varying vec2 vUv; varying vec3 n,w; void main(){ vec3 N=normalize(n); vec2 u=vUv+vec2(spin,0.); float a=texture2D(cl,u).r,b=texture2D(cl,u+vec2(-.0016,.001)).r; float nl=dot(N,sun); vec3 V=normalize(cameraPosition-w); float d=smoothstep(-.1,.35,nl); vec3 c=mix(vec3(1.,.55,.32),vec3(1.),smoothstep(0.,.3,nl))*(d*(.82+clamp((a-b)*2.2,-.4,.4))*1.75)+vec3(.012,.018,.035); gl_FragColor=vec4(c,smoothstep(.03,.95,a)*.95*smoothstep(0.,.22,dot(N,V))); }' }));
  const air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.16, 96, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { sun }, vertexShader: VS, fragmentShader: `uniform vec3 sun; varying vec3 n,w; void main(){ vec3 V=normalize(w-cameraPosition); float b=dot(-cameraPosition,V); vec3 q=cameraPosition+V*b; float h=(length(q)-${R}.)/${(R * .16).toFixed(2)}; float a=exp(-max(h,0.)*7.5)*smoothstep(1.,.55,h); float l=dot(normalize(q),sun); vec3 c=mix(vec3(1.,.42,.16),vec3(.26,.54,1.),smoothstep(-.12,.28,l))*smoothstep(-.32,.45,l); gl_FragColor=vec4(c*a*1.35,1.); }` }));
  const bg = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.MeshBasicMaterial({ map: stars, side: THREE.BackSide, color: new THREE.Color(.75, .78, .9) })); bg.rotation.set(.5, 1.2, .3);
  scene.add(bg, globe, cl, air);
  const pinG = new THREE.Group(), trace = new THREE.Group(); scene.add(pinG, trace); let pins = []; const ink = new LineMaterial({ color: new THREE.Color(2.6, 1.25, .16), linewidth: 4.5, transparent: true, depthTest: false }), halo = new LineMaterial({ color: new THREE.Color(.9, .28, .02), linewidth: 15, transparent: true, opacity: .28, depthTest: false });
  const wipe = () => { trace.children.forEach(l => l.geometry.dispose()); trace.clear(); pinG.visible = true; };
  const st = { yaw: 0, pitch: .3, vy: 0, vp: 0, zoom: 1, dive: null, t: 0, idle: 0, off: 1 }, dir = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3(), right = new THREE.Vector3();
  return {
    scene, st, pins: () => pins,
    setPins(list) {
      pinG.clear(); pins = list.map(e => { const d = toVec(e.lat, e.lng, 1), g = new THREE.Group(), c = new THREE.Color(e.type === 'memory' ? '#8fd0ff' : e.type === 'creature' ? '#9be26a' : '#ffb02e'); const core = new THREE.Mesh(new THREE.SphereGeometry(.055, 16, 12), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.4) })), ring = new THREE.Mesh(new THREE.RingGeometry(.1, .125, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, side: THREE.DoubleSide, depthWrite: false })); g.add(core, ring); g.position.copy(d).multiplyScalar(R * 1.012); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); pinG.add(g); return { e, d, ring }; });
      if (pins.length) { q.set(0, 0, 0); pins.forEach(p => q.add(p.d)); if (q.length() < .1) q.copy(pins[0].d); q.normalize(); st.yaw = Math.atan2(q.x, q.z) + .25; st.pitch = Math.asin(q.y) * .8; sun.value.copy(q).applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.02); sun.value.y += .22; sun.value.normalize(); }
    },
    drag(dx, dy) { if (st.dive) return; st.vy = -dx * .0042 * st.zoom; st.vp = dy * .0036 * st.zoom; st.yaw += st.vy; st.pitch += st.vp; st.idle = 0; },
    zoom(d) { st.zoom = Math.min(1.25, Math.max(.45, st.zoom * Math.exp(d * .0011))); },
    // segs: the real ride. The camera drops over it while the line draws itself.
    dive(e, segs) {
      st.dive = toVec(e.lat, e.lng, 1); st.t = st.ink = 0; st.alt = .9; wipe(); if (!segs?.length) return; const box = new THREE.Box3(), all = segs.map(s => s.map(p => toVec(p[0], p[1], 1))); all.flat().forEach(p => box.expandByPoint(p)); box.getCenter(st.dive).normalize(); st.alt = Math.min(9, Math.max(.6, box.getSize(v).length() * R * 2.5)); pinG.visible = false;
      for (const s of all) { const g = new LineGeometry(); g.setPositions(s.flatMap(p => [p.x * R * 1.0012, p.y * R * 1.0012, p.z * R * 1.0012])); g.instanceCount = 0; for (const m of [halo, ink]) { const l = new Line2(g, m); l.userData.n = s.length - 1; l.frustumCulled = false; l.renderOrder = m === ink ? 6 : 5; trace.add(l); } }
    }, reset() { st.dive = null; st.t = 0; wipe(); },
    update(dt, t, camera, down, calm) {
      st.idle += dt; if (!down) { st.yaw += st.vy; st.pitch += st.vp; const k = Math.exp(-dt * 3.5); st.vy *= k; st.vp *= k; if (!calm && st.idle > 5) st.yaw += dt * .018; } st.pitch = Math.max(-1.35, Math.min(1.35, st.pitch));
      const tall = camera.aspect < 1, far = (tall ? 41 : 27.5) * st.zoom + (1 - st.zoom) * 9; st.t = st.dive ? Math.min(1, st.t + dt / (calm ? .01 : 2.3)) : 0; const e = st.t * st.t * (3 - 2 * st.t);
      dir.set(Math.sin(st.yaw) * Math.cos(st.pitch), Math.sin(st.pitch), Math.cos(st.yaw) * Math.cos(st.pitch)); if (st.dive) dir.lerp(st.dive, Math.min(1, e * 1.6)).normalize();
      camera.fov = 42; camera.up.set(0, 1, 0); camera.position.copy(dir).multiplyScalar(R + (far - R) * Math.pow(1 - e, 1.5) + (st.dive ? st.alt * (tall ? 1.7 : 1) : .9)); right.set(dir.z, 0, -dir.x).normalize(); const sh = tall ? 0 : 4.3 * (1 - e) * st.zoom; q.copy(right).multiplyScalar(sh); if (tall) q.set(0, -3.2 * (1 - e), 0); camera.position.add(q); camera.lookAt(q); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      if (trace.children.length) { st.ink = calm ? 1 : Math.min(1, st.ink + dt / 2.9); const n = trace.children.reduce((a, l) => a + l.userData.n, 0) / 2; let k = Math.max(0, st.ink - .32) / .68 * n; trace.children.forEach((l, i) => { l.geometry.instanceCount = Math.max(0, Math.min(l.userData.n, Math.ceil(k))); l.visible = k > 0; if (i % 2) k -= l.userData.n; }); }
      dim.value = trace.children.length ? Math.min(1, st.ink / .5) : 0;
      if (!calm) spin.value = t * .00035; pins.forEach((p, i) => { const k = calm ? .5 : (t * .55 + i * .31) % 1; p.ring.scale.setScalar(.6 + k * 2.2); p.ring.material.opacity = 1 - k; });
    },
    project(p, camera, w, h) { v.copy(p.d).multiplyScalar(R * 1.012); const front = q.copy(camera.position).sub(v).dot(p.d) > .6; v.project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, front: front && !st.dive }; }
  };
}
