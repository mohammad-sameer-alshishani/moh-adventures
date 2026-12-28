import * as THREE from 'three';
// Inverse kinematics for the rider's arms and legs: only the shoulder and the hand are given (or the hip and the foot), and the elbow or the knee finds its own place.
const v = () => new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
// a, c: both ends. l1, l2: the two bones. pole: the side the joint bends to. Writes the joint to out, and returns how much a limb that is too short has to stretch.
const n0 = v(), p0 = v();
export function solve(a, c, l1, l2, pole, out) {
  n0.copy(c).sub(a); const L = Math.max(1e-4, n0.length()), k = Math.max(1, L / ((l1 + l2) * .998)), A = l1 * k, B = l2 * k, x = Math.min(A, Math.max(-A, (A * A - B * B + L * L) / (2 * L))); n0.divideScalar(L); p0.copy(pole).addScaledVector(n0, -pole.dot(n0)).normalize();
  out.copy(a).addScaledVector(n0, x).addScaledVector(p0, Math.sqrt(Math.max(0, A * A - x * x))); return k;
}
// One limb out of parts [[geometry, material], …] made in its resting place, with joints at a, b, c. Between the two bones sits a third that turns half as much, so the cloth does not pinch.
export function jointed(parts, a, b, c, soft = .085) {
  const g = new THREE.Group(), bones = [0, 1, 2].map(() => new THREE.Bone()), r1 = b.clone().sub(a), r2 = c.clone().sub(b), l1 = r1.length(), l2 = r2.length(); r1.normalize(); r2.normalize(); g.userData.keep = true;
  const Q1 = new THREE.Quaternion().setFromUnitVectors(Z, r1), Q2 = new THREE.Quaternion().setFromUnitVectors(Z, r2), n = r1.clone().add(r2).normalize(), pole = b.clone().sub(a.clone().lerp(c, l1 / (l1 + l2))), e = v(), d1 = v(), d2 = v(), t1 = new THREE.Quaternion(), t2 = new THREE.Quaternion();
  bones[0].position.copy(a); bones[0].quaternion.copy(Q1); bones[1].position.copy(b); bones[2].position.copy(b); bones[2].quaternion.copy(Q2); g.add(...bones); g.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), one = new THREE.Matrix4();
  for (const [geo, m] of parts) {
    const p = geo.attributes.position, I = new Uint16Array(p.count * 4), W = new Float32Array(p.count * 4), q = v(); for (let i = 0; i < p.count; i++) { const x = Math.min(1, Math.max(-1, q.fromBufferAttribute(p, i).sub(b).dot(n) / soft)); I.set([0, 1, 2, 0], i * 4); W.set([Math.max(0, -x), 1 - Math.abs(x), Math.max(0, x), 0], i * 4); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); const o = new THREE.SkinnedMesh(geo, m); o.userData.keep = true; o.castShadow = o.receiveShadow = true; g.add(o); o.bind(sk, one);
  }
  return {
    group: g, end: bones[2],
    to(a, c) {
      const k = solve(a, c, l1, l2, pole, e); t1.setFromUnitVectors(r1, d1.copy(e).sub(a).normalize()); t2.setFromUnitVectors(r2, d2.copy(c).sub(e).normalize());
      bones[0].position.copy(a); bones[0].quaternion.copy(t1).multiply(Q1); bones[0].scale.z = k; bones[2].position.copy(e); bones[2].quaternion.copy(t2).multiply(Q2); bones[2].scale.z = k; bones[1].position.copy(e); bones[1].quaternion.copy(t1).slerp(t2, .5);
    }
  };
}
// Where the rider's feet go: on the pegs while riding, the left one on the road at a stop, and one after the other when the bike is walked backwards.
export function makeFeet(legs, ground) {
  const st = legs.map(() => ({ k: 0, tip: 0 })), T = v(), G = v(); let gear = 0, kick = 0;
  return (dt, { v: speed, s, gear: now, brake, still }) => {
    if (now !== gear) { gear = now; kick = .22; } kick = Math.max(0, kick - dt); const walk = speed < -.05 && still;
    legs.forEach((l, i) => {
      const q = st[i], on = still && (walk || (l.side < 0 && speed < .7)); q.k += ((on ? 1 : 0) - q.k) * (1 - Math.exp(-dt * 6)); const f = ((-s / .7 + i * .5) % 1 + 1) % 1, sw = Math.max(0, (f - .6) / .4), z = walk ? f < .6 ? .12 - f / .6 * .42 : -.3 + sw * .42 : -.1;
      q.z ??= z; q.z += (z - q.z) * (1 - Math.exp(-dt * (walk ? 30 : 5))); G.set(l.side * .39, ground + .102 + (walk ? Math.sin(sw * Math.PI) * .07 : 0), q.z); const e = q.k * q.k * (3 - 2 * q.k); T.copy(l.ankle).lerp(G, e); T.x += l.side * .07 * Math.sin(e * Math.PI); T.y += .03 * Math.sin(e * Math.PI);
      q.tip += ((l.side < 0 ? kick > 0 ? .3 : 0 : brake ? -.2 : 0) * (1 - e) - q.tip) * (1 - Math.exp(-dt * 16)); l.leg.to(l.hip, T); l.foot.position.copy(T); l.foot.rotation.set(q.tip, 0, 0);
    });
  };
}
