import * as THREE from 'three';
import { U, makeSky, setTime, bakeNoise } from './sky.js';
import { loadLand, makeTerrain, makeRoad, makePlants, bakeShadow, setScene, hAt, PAL } from './land.js';
import { ROUTES, ROUTE, ROUTE_ID, at, T0, T1, START, END } from './path.js';
import { makeSea } from './sea.js';
import { makeBike } from './bike.js';
import { makeBoards } from './boards.js';
import { makeGallery } from './gallery.js';
import { makeEngine } from './engine.js';
import { groom, feathers } from './bird.js';
const BACK = 4.5; // m/s, the fastest it rolls backwards

export async function createRide(renderer, quality, base, step, kind, first, colour) {
  const known = r => ROUTES[r] ? r : 'pass'; bakeNoise(renderer); step(); await loadLand(base, known(first), step); let loaded = ROUTE_ID;
  const scene = new THREE.Scene(), sky = makeSky(), land = makeTerrain(quality), sea = makeSea(), plants = makePlants(renderer, quality); let road = makeRoad(); step();
  scene.add(sky, land, road, plants, sea);

  // birds riding the thermals over the valley: the same bird with fewer feathers, drawn sixteen times in one go
  const birds = new THREE.InstancedMesh(groom(false), feathers(new THREE.Vector4(0, 0, 0, 1)), 16);
  birds.frustumCulled = false; scene.add(birds); const bm = new THREE.Object3D();
  // and one eagle that keeps the rider company for a while, then climbs away
  const beat = new THREE.Vector4(0, 0, 0, 1), eagle = new THREE.Mesh(groom(true), feathers(beat)), E = { p: new THREE.Vector3(), v: new THREE.Vector3(1, 0, 0), was: new THREE.Vector3(), far: 1, w: 0, turn: 0, on: false }, eT = new THREE.Vector3(), eF = new THREE.Vector3(), eR = new THREE.Vector3(), eU = new THREE.Vector3(), eM = new THREE.Matrix4(), eQ = new THREE.Quaternion(); eagle.frustumCulled = false; eagle.visible = false; scene.add(eagle);
  function fly1(dt, t, calm) { // called with o: the rider's place on the road
    const away = U.uNight.value || st.intro > .1 || (st.s > T0 - 110 && st.s < T1 + 10) || (t + 10) % 75 > 45; E.far += ((away ? 1 : 0) - E.far) * (1 - Math.exp(-dt * (away ? .5 : .8))); eagle.visible = E.far < .97 && !U.uNight.value && !(st.s > T0 && st.s < T1); if (!eagle.visible) { E.on = false; return; }
    const slow = Math.max(0, 1 - Math.abs(st.v) / 12), R = 3 + 9 * slow; E.w += dt * (.35 + .3 * slow); const l = hAt(o.x + o.tz * 40, o.z - o.tx * 40), r = hAt(o.x - o.tz * 40, o.z + o.tx * 40), side = (l < r ? -1 : 1) * (6.5 + Math.cos(E.w) * R), ahead = 19 + 5 * slow + Math.sin(E.w) * R;
    eT.set(o.x + o.tx * ahead - o.tz * side, 0, o.z + o.tz * ahead + o.tx * side); eT.y = Math.max(o.y + o.ty * ahead + 4.6 + 1.2 * slow + Math.sin(E.w * .7) * .9, hAt(eT.x, eT.z) + 3) + E.far * 60;
    if (!E.on) { E.on = true; E.p.copy(eT); } E.was.copy(E.p); E.p.addScaledVector(eF.set(o.tx, o.ty, o.tz), st.v * dt).lerp(eT, 1 - Math.exp(-dt * 1.4)); if (dt > 0) E.v.lerp(eT.copy(E.p).sub(E.was).divideScalar(dt), 1 - Math.exp(-dt * 5));
    // it looks where it flies, and leans into its turns: the pose is turned towards the new one along the shortest arc
    eF.copy(E.v); if (eF.lengthSq() < .5) eF.set(o.tx, 0, o.tz); eF.y *= .6; eF.normalize(); eR.set(eF.z, 0, -eF.x).normalize(); eU.set(0, 0, 1).applyQuaternion(eagle.quaternion); const bend = eU.x * eF.z - eU.z * eF.x; E.turn += (Math.max(-.75, Math.min(.75, bend * 5)) - E.turn) * (1 - Math.exp(-dt * 2)); eU.crossVectors(eF, eR); eQ.setFromRotationMatrix(eM.makeBasis(eR, eU, eF)).multiply(bq.setFromAxisAngle(Z, E.turn)); eagle.quaternion.slerp(eQ, 1 - Math.exp(-dt * 3.5)); eagle.position.copy(E.p);
    const work = away || Math.sin(t * .55) > .62 ? 1 : 0; beat.y += ((calm ? .04 : work ? .62 : .035) - beat.y) * (1 - Math.exp(-dt * 2.2)); beat.x += dt * (1.6 + 9 * Math.min(1, beat.y * 1.7)); beat.z += (.25 * (1 - work) + .1 * Math.sin(t * .8) - beat.z) * (1 - Math.exp(-dt * 2)); beat.w += (sunny(E.p) - beat.w) * (1 - Math.exp(-dt * 3));
  }
  // fireflies, only at night
  const fp = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) fp.set([Math.random() * 60, Math.random() * 3.2, Math.random() * 60], i * 3);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const flies = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, y: { value: 0 } }, vertexShader: 'uniform float uTime,y; varying float a; void main(){ vec3 p=position; vec2 c=cameraPosition.xz; p.xz=c+mod(p.xz+vec2(sin(uTime*.3+p.y*9.),cos(uTime*.25+p.x))*1.5-c+30.,60.)-30.; p.y+=y+.3+sin(uTime+p.x)*.3; a=pow(max(sin(uTime*1.4+position.x*5.),0.),3.); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=90./-v.z; }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.4,1.7,.4)*smoothstep(.5,0.,d)*a,1.); }' })); flies.frustumCulled = false; scene.add(flies);

  // the bike is lit by the same sun and reflects the same sky
  // It lives in a scene of its own, drawn over the road with a lens that can focus on things a hand away: looking down or back never cuts it.
  const bike = makeBike(kind, colour), boards = makeBoards(), near = new THREE.Scene(), eye = new THREE.PerspectiveCamera(50, 1, .025, 40), engine = makeEngine(); scene.add(boards.group); near.add(bike.group, ...bike.lights);
  // its shadow: a sharp one from the sun and a soft one right under it
  const base0 = new THREE.Group(), blob = document.createElement('canvas'); blob.width = 64; blob.height = 128; { const g = blob.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, '#000c'); q.addColorStop(.55, '#0007'); q.addColorStop(1, '#0000'); g.scale(1, 2); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), soft = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false })), hard = new THREE.Mesh(flat, new THREE.ShadowMaterial({ transparent: true, opacity: 0, depthWrite: false })); soft.scale.set(1.05, 1, 2.5); soft.position.set(0, .012, -.42); hard.scale.set(9, 1, 9); hard.position.y = .008; hard.receiveShadow = true; soft.renderOrder = -2; hard.renderOrder = -1; base0.add(soft, hard); near.add(base0);
  { const l = bike.sun; l.castShadow = true; l.shadow.mapSize.setScalar(quality ? 2048 : 1024); Object.assign(l.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 2, far: 22 }); l.shadow.bias = -.0006; l.shadow.normalBias = .006; l.shadow.radius = 2.5; }
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), eg = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); eg.position.y = -2; es.add(eg); let env;
  function reflect() { env?.dispose(); es.add(sky); eg.material.color.copy(PAL.gB.value).convertSRGBToLinear(); const a = U.uAmb.value, s = U.uSunCol.value, k = U.uSun.value.y; eg.material.color.r *= a.x + s.x * k; eg.material.color.g *= a.y + s.y * k; eg.material.color.b *= a.z + s.z * k; const c = eg.material.color, y = c.r * .3 + c.g * .59 + c.b * .11, grey = q => c.setRGB(c.r + (y - c.r) * q, c.g + (y - c.g) * q, c.b + (y - c.b) * q); grey(.4); bike.mu.uGnd.value.copy(c).multiplyScalar(.5); grey(.65); c.multiplyScalar(.24); env = pm.fromScene(es, 0, .1, 100); scene.add(sky); near.environment = env.texture;
    const m = Math.max(s.x, s.y, s.z); bike.sun.color.setRGB(s.x / m, s.y / m, s.z / m); bike.sunK = m * 2.4; bike.fill.color.setRGB(a.x, a.y, a.z); bike.fill.groundColor.copy(eg.material.color).multiplyScalar(2); }
  let lightK = 1, fly = false; const sunny = p => { const s = U.uSun.value; for (let t = 6; t < 900; t *= 1.22) if (p.y + s.y * t < hAt(p.x + s.x * t, p.z + s.z * t)) return 0; return 1; };
  const bf = new THREE.Vector3(), br = new THREE.Vector3(), bu = new THREE.Vector3(), bmx = new THREE.Matrix4(), bq = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);

  const gallery = makeGallery(quality ? 2400 : 2000, () => st.exposure); scene.add(gallery.group);
  const FRESH = { s: START, v: 0, keep: 0, rest: 0, intro: 1, roll: 0, steer: 0, board: -1, shot: null, aim: 0, hold: false, lx: 0, ly: 0 }, st = { ...FRESH, exposure: 1, tall: 0, engine };
  const o = {}, a = {}, cam0 = new THREE.Vector3(), look0 = new THREE.Vector3(), cam1 = new THREE.Vector3(), eye0 = new THREE.Vector3(), look1 = new THREE.Vector3(), ray = new THREE.Raycaster();
  const ease = t => t * t * (3 - 2 * t), FL = new THREE.Vector3(), FM = { move: new THREE.Vector3(), right: new THREE.Vector3() };
  return {
    scene, near, eye, st, count: gallery.count,
    async route(id) { // swap the whole landscape
      id = known(id); if (id === loaded) return; await loadLand(base, id); loaded = id; land.userData.rebuild(); scene.remove(road); road.traverse(m => { m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); }); road = makeRoad(); scene.add(road);
    },
    load(e, resolve, creatures) { const P = setScene(e.scene), t = setTime(e.time, ROUTE.az[e.time] ?? ROUTE.az.day); sea.visible = !!ROUTE.sea; st.exposure = t.exp; plants.userData.plant(P); bakeShadow(renderer, plants.userData.trees(), quality); gallery.load(e, resolve); reflect(); boards.set(creatures, resolve); fly = t.night > 0 && e.scene !== 'desert'; birds.visible = !t.night; Object.assign(st, FRESH, { s: START }); engine.stop(); },
    stop() { gallery.clear(); boards.clear(); engine.stop(); },
    pickBoard(ndc, camera) { ray.setFromCamera(ndc, camera); return boards.pick(ray); },
    jump(k) { st.lx = st.ly = 0; st.s = { road: START, tunnel: T0 - 45, end: END }[k]; st.v = st.keep = 0; st.intro = 0; st.aim = 0; },
    pick(ndc, camera) { if (!gallery.count()) return -1; ray.setFromCamera(ndc, camera); return gallery.pick(ray); },
    // For the film pass: how the rider moves, and where the strong light is. Inside the tunnel that is its far end.
    film(camera) {
      at(st.s, o); FM.move.set(o.tx, o.ty, o.tz).multiplyScalar(st.intro > .02 ? 0 : st.v); FM.right.set(-o.tz, 0, o.tx); FM.tunnel = st.s > T0 && st.s < T1; const y = U.uSun.value.y;
      if (FM.tunnel) { at(T1 + 2, a); FL.set(a.x, a.y + 3, a.z); const d = T1 - st.s; FM.power = .55 * Math.max(0, 1 - d / 120); FM.low = .55; } else { FL.copy(camera.position).addScaledVector(U.uSun.value, 3000); FM.power = U.uNight.value ? 0 : .14 + .16 * Math.max(0, 1 - y / .5); FM.low = 2.7; } FM.light = FL; return FM;
    },
    inTunnel: () => st.s > T0 && st.s < T1, deep: () => Math.min(1, Math.max(0, Math.min(st.s - T0, T1 - st.s) / 14)),
    update(dt, t, camera, input, calm) {
      U.uTime.value = t; if (calm) st.intro = 0; else if (st.intro > 0) st.intro = Math.max(0, st.intro - dt / 7 * (input.throttle > 0 ? 4 : 1));
      const pics = gallery.count(), inT = st.s > T0 - 30 && st.s < T1 - 10 && pics, look = inT ? gallery.focus(st.s) : null; st.shot = look && look.i; const max = !inT ? 31 : look && look.d > 4 && look.d < 19 ? input.throttle > 0 ? 9 : 4.2 : 11; // slows by itself in front of every photo
      let th = st.intro > .02 ? 0 : input.throttle;
      // Gas: speeds up while held, and the bike keeps the speed it was let go at. Brakes: slow down while held, and from a standstill it is walked backwards.
      if (th > 0) { st.v = st.v < 0 ? Math.min(0, st.v + dt * 14) : st.v + dt * 9 * th * Math.max(0, 1 - st.v / max); st.keep = Math.max(0, st.v); }
      else if (th < 0) { if (st.v > 0) { st.v = Math.max(0, st.v - dt * 13); st.rest = .3; } else if ((st.rest -= dt) <= 0) st.v = Math.max(-BACK, st.v - dt * 3.4); st.keep = 0; }
      else if (st.keep && !st.hold && st.intro <= .02) { const want = st.keep > 0 ? Math.min(st.keep, max) : Math.max(st.keep, -BACK); st.v += Math.max(-dt * 13, Math.min(dt * 7, (want - st.v) * (1 - Math.exp(-dt * 2.6)))); }
      if (st.keep && Math.abs(st.keep) < .01 && Math.abs(st.v) < .5) st.v = st.keep = 0;
      if (input.kick) { st.v += input.kick * .9; if (st.keep) st.keep = Math.max(0, st.keep + input.kick * .9); input.kick = 0; }
      if (st.v > max) st.v += (max - st.v) * (1 - Math.exp(-dt * 1.3)); st.v -= st.v * dt * (th || st.keep ? .02 : st.v < 0 ? 5 : .32); st.v = Math.min(36, Math.max(-7, st.v)); if (st.hold) st.v *= Math.exp(-dt * 2.4); if (th === 0 && (!st.keep || st.hold) && Math.abs(st.v) < .15) st.v = 0; const s0 = st.s;
      if (st.s > END - 60 && st.v > 0) st.v = Math.min(st.v, Math.max(0, (END - st.s) * .5)); st.s = Math.min(END, Math.max(START - 60, st.s + st.v * dt)); if (st.s <= START - 60 && st.v < 0) { st.v = 0; st.keep = Math.max(0, st.keep); }
      at(st.s, o); at(st.s + 16, a); const curve = o.tx * a.tz - o.tz * a.tx, u = 1.75 - (pics ? 2 : 0) * ease(Math.min(1, Math.max(0, Math.min((st.s - T0 + 40) / 60, (T1 + 50 - st.s) / 60))));
      st.roll += ((calm ? 0 : Math.max(-.22, Math.min(.22, curve * st.v * .034))) - st.roll) * (1 - Math.exp(-dt * 3)); const k = 1 - Math.exp(-dt * 6); st.lx += (input.lx - st.lx) * k; st.ly += (input.ly - st.ly) * k;
      const aim = look && !calm ? look.side * Math.min(.62, Math.atan2(2.35, look.d) * (camera.aspect < 1 ? .95 : .6)) * ease(Math.min(1, (24 - Math.min(24, look.d)) / 9)) * Math.max(0, 1 - Math.abs(st.lx) * 1.4 - Math.abs(st.ly)) : 0; st.aim += (aim - st.aim) * (1 - Math.exp(-dt * 2.6)); // and the rider glances at it
      const bob = calm ? 0 : (Math.sin(t * 11) * .006 + Math.sin(t * 23) * .003) * Math.min(1, Math.abs(st.v) / 14);
      cam1.set(o.x - o.tz * u, o.y + 1.5 + bob, o.z + o.tx * u);
      // The head: a turn moves the eyes sideways over the shoulder, looking down moves them forward over the tank.
      const down = Math.max(0, -st.ly), side = Math.sin(st.lx), gone = ease(Math.min(1, Math.max(0, (Math.max(Math.abs(st.lx), down * 1.25) - .3) / .6))); st.tall = camera.aspect < 1 ? 1 - gone : 0;
      const turn = (1 - Math.cos(st.lx)) / 2, hx = side * (.15 + .22 * Math.min(1, down)), hz = turn * .13 - .07 * Math.sin(Math.min(1.5, down)) * Math.max(0, Math.cos(st.lx)), hy = turn * .17 - .02 * down * (1 - turn); eye0.set(cam1.x - o.tz * hx - o.tx * hz, cam1.y + hy, cam1.z + o.tx * hx - o.tz * hz);
      const yaw = Math.atan2(a.tz * .55 + o.tz * .45, a.tx * .55 + o.tx * .45) + st.lx + st.aim, pt = Math.max(-1.42, Math.min(1.25, Math.atan(o.ty * .8 * Math.cos(st.lx) - .015) + st.ly)); look1.set(eye0.x + Math.cos(yaw) * Math.cos(pt) * 20, eye0.y + Math.sin(pt) * 20, eye0.z + Math.sin(yaw) * Math.cos(pt) * 20);
      if (st.intro > 0) { const e = ease(1 - st.intro), r = 1 - e, w = ROUTE.sea ? -45 : 260, sea = ROUTE.sea ? 300 * r : 0; cam0.set(cam1.x - o.tx * 330 * r + o.tz * w * r, 0, cam1.z - o.tz * 330 * r - o.tx * w * r); cam0.y = Math.max(cam1.y + (ROUTE.sea ? 230 : 640) * Math.pow(r, 1.7), hAt(cam0.x, cam0.z) + 1.4 + 40 * Math.min(1, r * 3)); look0.set(cam1.x + o.tx * (40 + 420 * r) + o.tz * sea, cam1.y + 10 * r, cam1.z + o.tz * (40 + 420 * r) - o.tx * sea); const q = Math.min(1, r * 2.2); camera.position.copy(cam0); look1.lerp(look0, ease(q)); } else camera.position.copy(eye0);
      camera.up.set(0, 1, 0); camera.lookAt(look1); camera.rotateZ(st.roll * -.62 * Math.cos(st.lx)); camera.fov = (camera.aspect < 1 ? 74 : 58) + Math.max(0, st.v) * .22; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const inside = camera.position.y < o.y + 6 && st.s > T0 - 4 && st.s < T1 + 4; U.uHead.value = (U.uNight.value ? 5.5 : inside ? 2 : 0) * (st.intro > .3 ? 0 : 1); U.uHeadP.value.copy(camera.position); U.uHeadD.value.set(a.tx * .5 + o.tx * .5, o.ty - .055, a.tz * .5 + o.tz * .5).normalize();
      { const pull = th > 0 ? 1 : th < 0 ? -1 : st.keep > 0 ? st.v < Math.min(st.keep, max) - .6 ? .85 : .22 + .3 * Math.max(0, st.v) / 31 : 0; engine.on ||= st.intro < .12; engine.update(dt, st.v, st.v < 0 ? 0 : pull); bike.brake(th < 0 && st.v >= 0 || st.hold); bike.roll(st.s - s0); }
      const show = 1 - Math.min(1, st.intro / .14); bike.group.visible = base0.visible = near.visible = show > 0; if (show) {
        bf.set(o.tx, o.ty * .8, o.tz).normalize(); br.set(-o.tz, 0, o.tx); bu.crossVectors(br, bf); bmx.makeBasis(br, bu, bf.clone().negate()); bike.group.quaternion.setFromRotationMatrix(bmx).multiply(bq.setFromAxisAngle(Z, -st.roll * 1.05)); const tall = st.tall; eye.copy(camera, false); eye.near = .025; eye.far = 40; eye.updateProjectionMatrix();
        bike.group.position.copy(cam1).addScaledVector(bu, (.035 - .135 * tall) - (1 - ease(show)) * .5 + (calm ? 0 : Math.sin(t * 61) * .0007 * Math.min(1, Math.abs(st.v) / 6))).addScaledVector(bf, .36 * tall); bike.top.position.set(0, .135 * tall, .36 * tall);
        base0.position.set(cam1.x, o.y, cam1.z).addScaledVector(bf, .36 * tall); base0.quaternion.setFromRotationMatrix(bmx); hard.material.opacity = U.uNight.value ? 0 : .62 * lightK; soft.material.opacity = 1 - .25 * lightK;
        st.steer += (Math.max(-.2, Math.min(.2, curve * 1.1)) - st.steer) * (1 - Math.exp(-dt * 4)); bike.bars.rotation.set(0, -st.steer, 0); bike.pose(dt, { v: st.v, s: st.s, gear: engine.gear, brake: th < 0 && st.v > .5, still: st.intro <= .02 });
        const deep = inside ? Math.min(1, Math.max(0, Math.min(st.s - T0, T1 - st.s) / 14)) : 0; lightK += ((inside ? 0 : sunny(cam1)) - lightK) * (1 - Math.exp(-dt * 7)); bike.sun.intensity = bike.sunK * lightK * .4; bike.sun.position.copy(U.uSun.value).multiplyScalar(10).add(cam1); bike.sun.target.position.copy(cam1);
        const ph = ((st.s - T0) / 22 % 1 + 1) % 1; bike.lamp.intensity = deep * (.5 + 1.3 * Math.exp(-(((ph - .5) * 5) ** 2))); bike.lamp.target.position.copy(cam1); bike.lamp.position.copy(cam1).addScaledVector(bf, (.5 - ph) * 22).add(bu.multiplyScalar(4.6)); bike.fill.intensity = (1 - deep) * (U.uNight.value ? 5 : 1.9) + deep * .55; { const m = bike.mu; m.uR.value.copy(br); m.uB.value.set(o.tx, 0, o.tz); m.uS.value = st.s; m.uLat.value = u; m.uIn.value = st.s > T0 && st.s < T1 ? 1 : 0; m.uLitK.value = lightK; } near.environmentIntensity = 1 - deep * .9; bike.face.color.setScalar(U.uNight.value ? .75 : 1.5 - deep * .7);
        bike.speed(Math.round(Math.abs(st.v) * 3.6), ((st.s - START + 60) / 1000).toFixed(1), t, engine.gear, engine.rpm / 1000);
      }
      st.board = boards.update(st.s);
      gallery.update(st.s);
      for (let i = 0; i < 16; i++) { const w = t * .16 + i * .23, r = 46 + (i % 5) * 9; bm.position.set(o.x + o.tz * 120 + o.tx * 190 + Math.cos(w) * r, o.y + 55 + (i % 4) * 5 + Math.sin(w * 2) * 5, o.z - o.tx * 120 + o.tz * 190 + Math.sin(w) * r); bm.rotation.set(0, -w, .3); bm.scale.setScalar(1.15); bm.updateMatrix(); birds.setMatrixAt(i, bm.matrix); } birds.instanceMatrix.needsUpdate = true;
      fly1(dt, t, calm); flies.visible = fly && !inside; flies.material.uniforms.y.value = o.y; land.userData.update(camera); if (sea.visible) sea.position.set(camera.position.x, 0, camera.position.z); plants.userData.update(camera);
    }
  };
}
