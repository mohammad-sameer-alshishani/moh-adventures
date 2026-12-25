import * as THREE from 'three';
import { U, makeSky, setTime, bakeNoise } from './sky.js';
import { loadLand, makeTerrain, makeRoad, makePlants, bakeShadow, setScene, hAt, PAL } from './land.js';
import { ROUTES, ROUTE, ROUTE_ID, at, T0, T1, START, END } from './path.js';
import { makeSea } from './sea.js';
import { makeBike } from './bike.js';
import { makeBoards } from './boards.js';

const label = (g, w, h, text, sub) => { g.fillStyle = '#16181a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff10'; for (let x = 0; x < w; x += 64) g.fillRect(x, h * .08, 34, h * .05), g.fillRect(x, h * .87, 34, h * .05); g.fillStyle = '#ffb443'; g.beginPath(); g.arc(w / 2, h * .44, h * .15, 0, 7); g.fill(); g.fillStyle = '#16181a'; g.beginPath(); g.moveTo(w / 2 - h * .045, h * .36); g.lineTo(w / 2 + h * .08, h * .44); g.lineTo(w / 2 - h * .045, h * .52); g.fill(); g.fillStyle = '#fff6e6'; g.font = `600 ${h * .07}px "IBM Plex Sans Arabic"`; g.textAlign = 'center'; g.direction = 'rtl'; g.fillText(text, w / 2, h * .73, w * .84); };

export async function createRide(renderer, quality, base, step, kind, first, colour) {
  const known = r => ROUTES[r] ? r : 'pass'; bakeNoise(renderer); step(); await loadLand(base, known(first), step); let loaded = ROUTE_ID;
  const scene = new THREE.Scene(), sky = makeSky(), land = makeTerrain(quality), sea = makeSea(), plants = makePlants(renderer, quality); let road = makeRoad(); step();
  scene.add(sky, land, road, plants, sea);

  // birds riding the thermals over the valley
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .5, -.35, .04, 0, 0, 0, -.45, 0, 0, .5, 0, 0, -.45, .35, .04, 0, -.35, .04, .12, -1.5, 0, -.25, -.35, .04, -.2, .35, .04, .12, .35, .04, -.2, 1.5, 0, -.25], 3));
  const birds = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, c: U.uHor }, vertexShader: 'uniform float uTime; void main(){ vec3 p=position; float f=sin(uTime*7.+instanceMatrix[3].x*.7)*step(0.,sin(uTime*.6+instanceMatrix[3].z*.3)); p.y+=abs(p.x)*f*.45; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor=vec4(c*.12+.006,1.); }' }), 16);
  birds.frustumCulled = false; scene.add(birds); const bm = new THREE.Object3D();
  // fireflies, only at night
  const fp = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) fp.set([Math.random() * 60, Math.random() * 3.2, Math.random() * 60], i * 3);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const flies = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, y: { value: 0 } }, vertexShader: 'uniform float uTime,y; varying float a; void main(){ vec3 p=position; vec2 c=cameraPosition.xz; p.xz=c+mod(p.xz+vec2(sin(uTime*.3+p.y*9.),cos(uTime*.25+p.x))*1.5-c+30.,60.)-30.; p.y+=y+.3+sin(uTime+p.x)*.3; a=pow(max(sin(uTime*1.4+position.x*5.),0.),3.); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=90./-v.z; }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.4,1.7,.4)*smoothstep(.5,0.,d)*a,1.); }' })); flies.frustumCulled = false; scene.add(flies);

  // the bike is lit by the same sun and reflects the same sky
  const bike = makeBike(kind, colour), boards = makeBoards(); scene.add(bike.group, ...bike.lights, boards.group);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), eg = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); eg.position.y = -2; es.add(eg); let env;
  function reflect() { env?.dispose(); es.add(sky); eg.material.color.copy(PAL.gB.value).convertSRGBToLinear(); const a = U.uAmb.value, s = U.uSunCol.value, k = U.uSun.value.y; eg.material.color.r *= a.x + s.x * k; eg.material.color.g *= a.y + s.y * k; eg.material.color.b *= a.z + s.z * k; const c = eg.material.color, y = c.r * .3 + c.g * .59 + c.b * .11, grey = q => c.setRGB(c.r + (y - c.r) * q, c.g + (y - c.g) * q, c.b + (y - c.b) * q); grey(.4); bike.mu.uGnd.value.copy(c).multiplyScalar(.5); grey(.65); c.multiplyScalar(.7); env = pm.fromScene(es, 0, .1, 100); scene.add(sky); scene.environment = env.texture;
    const m = Math.max(s.x, s.y, s.z); bike.sun.color.setRGB(s.x / m, s.y / m, s.z / m); bike.sunK = m * 2.4; bike.fill.color.setRGB(a.x, a.y, a.z); bike.fill.groundColor.copy(eg.material.color); }
  let lightK = 1; const sunny = p => { const s = U.uSun.value; for (let t = 6; t < 900; t *= 1.22) if (p.y + s.y * t < hAt(p.x + s.x * t, p.z + s.z * t)) return 0; return 1; };
  const bf = new THREE.Vector3(), br = new THREE.Vector3(), bu = new THREE.Vector3(), bmx = new THREE.Matrix4(), bq = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);

  const gallery = new THREE.Group(); scene.add(gallery);
  const steel = new THREE.MeshBasicMaterial({ color: '#0d0c0b' }), wash = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.6, 3) });
  let frames = [];
  function clearFrames() { frames.forEach(f => { f.video?.pause(); f.video?.removeAttribute('src'); f.tex?.dispose(); f.pic.material.dispose(); f.pic.geometry.dispose(); f.box.geometry.dispose(); }); frames = []; gallery.clear(); }
  function hang(media, resolve) {
    clearFrames(); const n = Math.min(media.length, 40); if (!n) return; const a = T0 + 34, b = T1 - 34, gap = Math.min(24, (b - a) / Math.max(1, n - 1)), first = (a + b) / 2 - gap * (n - 1) / 2, o = {};
    for (let i = 0; i < n; i++) {
      const m = media[i], s = first + gap * i, side = i % 2 ? -1 : 1, ar = Math.min(2, Math.max(.6, (m.w || 3) / (m.h || 2))), h = Math.min(2.95, 4.4 / ar), w = h * ar; at(s, o);
      const g = new THREE.Group(), pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#201c18' })), box = new THREE.Mesh(new THREE.BoxGeometry(w + .2, h + .2, .1), steel), bar = new THREE.Mesh(new THREE.BoxGeometry(w * .6, .05, .08), wash);
      pic.position.z = .06; bar.position.set(0, h / 2 + .28, .3); g.add(box, pic, bar);
      const ang = side > 0 ? .42 : .6, u = side * (4.72 - Math.sin(ang) * w / 2 - .1); g.position.set(o.x - o.tz * u, o.y + 1 + h / 2, o.z + o.tx * u);
      const nx = o.tz * side * Math.cos(ang) - o.tx * Math.sin(ang), nz = -o.tx * side * Math.cos(ang) - o.tz * Math.sin(ang); g.rotation.y = Math.atan2(nx, nz);
      gallery.add(g); pic.userData.i = i; frames.push({ m, s, pic, box, src: resolve(m) });
    }
  }
  const loader = new THREE.TextureLoader();
  function near(f, on) {
    if (on && !f.asked) {
      f.asked = true; const show = t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; f.tex = t; f.pic.material.map = t; f.pic.material.color.setScalar(1.25); f.pic.material.needsUpdate = true; };
      if (f.src.thumb) loader.load(f.src.thumb, show, undefined, () => { f.asked = 'failed'; });
      else if (f.m.kind === 'image') loader.load(f.src.src, show, undefined, () => { f.asked = 'failed'; });
      else { const c = document.createElement('canvas'); c.width = 1024; c.height = 576; label(c.getContext('2d'), 1024, 576, f.m.caption || 'فيديو'); show(new THREE.CanvasTexture(c)); }
    }
    if (f.m.kind === 'video' && Math.abs(f.s - st.s) < 60 && on && !f.video) {
      const v = f.video = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, src: f.src.src }); v.play().then(() => { const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; f.tex?.dispose(); f.tex = t; f.pic.material.map = t; f.pic.material.needsUpdate = true; }).catch(() => {});
    } else if (f.video) Math.abs(f.s - st.s) < 60 ? f.video.paused && f.video.play().catch(() => {}) : f.video.pause();
  }

  const st = { s: START, v: 0, intro: 1, roll: 0, steer: 0, board: -1, hold: false, lx: 0, ly: 0, exposure: 1, ready: false, day: null };
  const o = {}, a = {}, cam0 = new THREE.Vector3(), look0 = new THREE.Vector3(), cam1 = new THREE.Vector3(), look1 = new THREE.Vector3(), ray = new THREE.Raycaster();
  const ease = t => t * t * (3 - 2 * t);
  return {
    scene, st, count: () => frames.length,
    async route(id) { // swap the whole landscape
      id = known(id); if (id === loaded) return; await loadLand(base, id); loaded = id; land.userData.rebuild(); scene.remove(road); road.traverse(m => { m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); road = makeRoad(); scene.add(road);
    },
    load(e, resolve, creatures) { const P = setScene(e.scene), t = setTime(e.time, ROUTE.az[e.time] ?? ROUTE.az.day); sea.visible = !!ROUTE.sea; st.exposure = t.exp; plants.userData.plant(P); bakeShadow(renderer, plants.userData.trees(), quality); hang(e.media || [], resolve); reflect(); boards.set(creatures, resolve); flies.visible = t.night > 0 && e.scene !== 'desert'; birds.visible = !t.night; Object.assign(st, { s: START, v: 0, intro: 1, roll: 0, steer: 0, board: -1, hold: false }); },
    stop() { clearFrames(); boards.clear(); },
    pickBoard(ndc, camera) { ray.setFromCamera(ndc, camera); return boards.pick(ray); },
    jump(k) { st.s = { road: START, tunnel: T0 - 45, end: END }[k]; st.v = 0; st.intro = 0; },
    pick(ndc, camera) { if (!frames.length) return -1; ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(frames.map(f => f.pic))[0]; return h && h.distance < 60 ? h.object.userData.i : -1; },
    inTunnel: () => st.s > T0 && st.s < T1,
    update(dt, t, camera, input, calm) {
      U.uTime.value = t; if (calm) st.intro = 0; else if (st.intro > 0) st.intro = Math.max(0, st.intro - dt / 7 * (input.throttle > 0 ? 4 : 1));
      const inT = st.s > T0 - 30 && st.s < T1 - 10 && frames.length, max = inT ? 11 : 31; let th = st.intro > .02 ? 0 : input.throttle;
      if (th > 0) st.v += dt * 9 * th * Math.max(0, 1 - st.v / max); if (th < 0) st.v += dt * 16 * th; st.v += input.kick * .9; input.kick = 0;
      if (st.v > max) st.v += (max - st.v) * (1 - Math.exp(-dt * 1.3)); st.v -= st.v * dt * (th > 0 ? .02 : .32); st.v = Math.min(36, Math.max(-7, st.v)); if (st.hold) st.v *= Math.exp(-dt * 2.4); if (th === 0 && Math.abs(st.v) < .15) st.v = 0;
      if (st.s > END - 60 && st.v > 0) st.v = Math.min(st.v, Math.max(0, (END - st.s) * .5)); st.s = Math.min(END, Math.max(START - 60, st.s + st.v * dt));
      at(st.s, o); at(st.s + 16, a); const curve = o.tx * a.tz - o.tz * a.tx, u = 1.75 - (frames.length ? 2 : 0) * ease(Math.min(1, Math.max(0, Math.min((st.s - T0 + 40) / 60, (T1 + 50 - st.s) / 60))));
      st.roll += ((calm ? 0 : Math.max(-.22, Math.min(.22, curve * st.v * .034))) - st.roll) * (1 - Math.exp(-dt * 3)); const k = 1 - Math.exp(-dt * 6); st.lx += (input.lx - st.lx) * k; st.ly += (input.ly - st.ly) * k;
      const bob = calm ? 0 : (Math.sin(t * 11) * .006 + Math.sin(t * 23) * .003) * Math.min(1, Math.abs(st.v) / 14);
      cam1.set(o.x - o.tz * u, o.y + 1.5 + bob, o.z + o.tx * u);
      const yaw = Math.atan2(a.tz * .55 + o.tz * .45, a.tx * .55 + o.tx * .45) + st.lx * 1.25, pt = o.ty * .8 - .015 - st.ly * .5; look1.set(cam1.x + Math.cos(yaw) * 20, cam1.y + Math.tan(pt) * 20, cam1.z + Math.sin(yaw) * 20);
      if (st.intro > 0) { const e = ease(1 - st.intro), r = 1 - e, w = ROUTE.sea ? -45 : 260, sea = ROUTE.sea ? 300 * r : 0; cam0.set(cam1.x - o.tx * 330 * r + o.tz * w * r, 0, cam1.z - o.tz * 330 * r - o.tx * w * r); cam0.y = Math.max(cam1.y + (ROUTE.sea ? 230 : 640) * Math.pow(r, 1.7), hAt(cam0.x, cam0.z) + 1.4 + 40 * Math.min(1, r * 3)); look0.set(cam1.x + o.tx * (40 + 420 * r) + o.tz * sea, cam1.y + 10 * r, cam1.z + o.tz * (40 + 420 * r) - o.tx * sea); const q = Math.min(1, r * 2.2); camera.position.copy(cam0); look1.lerp(look0, ease(q)); } else camera.position.copy(cam1);
      camera.up.set(0, 1, 0); camera.lookAt(look1); camera.rotateZ(st.roll * -.62); camera.fov = (camera.aspect < 1 ? 74 : 58) + Math.max(0, st.v) * .22; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const inside = camera.position.y < o.y + 6 && st.s > T0 - 4 && st.s < T1 + 4; U.uHead.value = (U.uNight.value ? 5.5 : inside ? 2 : 0) * (st.intro > .3 ? 0 : 1); U.uHeadP.value.copy(camera.position); U.uHeadD.value.set(a.tx * .5 + o.tx * .5, o.ty - .055, a.tz * .5 + o.tz * .5).normalize();
      const show = 1 - Math.min(1, st.intro / .14); bike.group.visible = show > 0; if (show) {
        bf.set(o.tx, o.ty * .8, o.tz).normalize(); br.set(-o.tz, 0, o.tx); bu.crossVectors(br, bf); bmx.makeBasis(br, bu, bf.clone().negate()); bike.group.quaternion.setFromRotationMatrix(bmx).multiply(bq.setFromAxisAngle(Z, -st.roll * 1.05)); const tall = camera.aspect < 1;
        bike.group.position.copy(cam1).addScaledVector(bu, (tall ? -.1 : .035) - (1 - ease(show)) * .5 + (calm ? 0 : Math.sin(t * 61) * .0007 * Math.min(1, Math.abs(st.v) / 6))).addScaledVector(bf, tall ? .36 : 0);
        st.steer += (Math.max(-.2, Math.min(.2, curve * 1.1)) - st.steer) * (1 - Math.exp(-dt * 4)); bike.bars.rotation.set(0, -st.steer, 0);
        const deep = inside ? Math.min(1, Math.max(0, Math.min(st.s - T0, T1 - st.s) / 14)) : 0; lightK += ((inside ? 0 : sunny(cam1)) - lightK) * (1 - Math.exp(-dt * 7)); bike.sun.intensity = bike.sunK * lightK * .4; bike.sun.position.copy(U.uSun.value).multiplyScalar(10).add(cam1); bike.sun.target.position.copy(cam1);
        const ph = ((st.s - T0) / 22 % 1 + 1) % 1; bike.lamp.intensity = deep * (.5 + 1.3 * Math.exp(-(((ph - .5) * 5) ** 2))); bike.lamp.target.position.copy(cam1); bike.lamp.position.copy(cam1).addScaledVector(bf, (.5 - ph) * 22).add(bu.multiplyScalar(4.6)); bike.fill.intensity = (1 - deep) * (U.uNight.value ? 5 : 1.9) + deep * .55; { const m = bike.mu; m.uR.value.copy(br); m.uB.value.set(o.tx, 0, o.tz); m.uS.value = st.s; m.uLat.value = u; m.uIn.value = st.s > T0 && st.s < T1 ? 1 : 0; m.uLitK.value = lightK; } scene.environmentIntensity = 1 - deep * .9; bike.face.color.setScalar(U.uNight.value ? .75 : 1.5 - deep * .7);
        bike.speed(Math.round(Math.abs(st.v) * 3.6), ((st.s - START + 60) / 1000).toFixed(1), t);
      }
      st.board = boards.update(st.s);
      frames.forEach(f => near(f, Math.abs(f.s - st.s) < 170));
      for (let i = 0; i < 16; i++) { const w = t * .16 + i * .23, r = 46 + (i % 5) * 9; bm.position.set(o.x + o.tz * 120 + o.tx * 190 + Math.cos(w) * r, o.y + 55 + (i % 4) * 5 + Math.sin(w * 2) * 5, o.z - o.tx * 120 + o.tz * 190 + Math.sin(w) * r); bm.rotation.set(0, -w, .3); bm.scale.setScalar(.8); bm.updateMatrix(); birds.setMatrixAt(i, bm.matrix); } birds.instanceMatrix.needsUpdate = true;
      flies.material.uniforms.y.value = o.y; land.userData.update(camera); if (sea.visible) sea.position.set(camera.position.x, 0, camera.position.z); plants.userData.update(camera);
    }
  };
}
