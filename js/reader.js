// 讀者角色：走路、操作、拿書、坐下
import * as THREE from 'three';
import { V } from './world.js';
import { route } from './nav.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let blob; const T3 = THREE.Vector3, Q = THREE.Quaternion, M4 = new THREE.Matrix4();
const at = b => new T3().setFromMatrixPosition(b.matrixWorld);
const turn = (b, q) => { const p = b.parent.getWorldQuaternion(new Q()); b.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); b.updateMatrixWorld(true); };
const aim = (b, from, to, k) => turn(b, new Q().slerp(new Q().setFromUnitVectors(from, to), k));
const seg = (f, j) => { const p = at(f[j]); return [p, j < 2 ? at(f[j + 1]) : f[2].localToWorld(f[2].position.clone())]; };   // 指尖沒有下一節，沿用同樣的方向與長度
export class Reader {
  constructor(world, gltf, info) {
    this.w = world; this.info = info; this.root = new THREE.Group(); this.root.add(gltf.scene); world.scene.add(this.root);
    gltf.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; } if (/R_Hand$/.test(o.name)) this.hand = o; });
    const g = n => { let r; gltf.scene.traverse(o => { if (o.name.endsWith(n)) r = o; }); return r; }, f = [0, 1, 2, 3, 4].map(i => ['', 1, 2].map(j => g('R_Finger' + i + j))); this.bones = { arm: g('R_UpperArm'), f, all: [g('R_UpperArm'), ...f.flat()] };
    this.mix = new THREE.AnimationMixer(gltf.scene); this.act = {};
    for (const c of gltf.animations) { const a = this.act[c.name] = this.mix.clipAction(c); if (/^(use|low|take)$/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    if (!blob) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(20,16,10,.55)'); g.addColorStop(1, 'rgba(20,16,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); blob = new THREE.CanvasTexture(c); }
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(.95, .8), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); this.sh.rotation.x = -Math.PI / 2; this.sh.position.y = .012; this.sh.renderOrder = 2; this.root.add(this.sh);
    this.x = this.y = 0; this.a = 0; this.play('idle', 0); this.place(0, 0, 0, 1);
  }
  play(n, f = .3) { const a = this.act[n]; if (!a || this.cur === a && a.isRunning()) return; a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.play(); if (this.cur && this.cur !== a) f ? a.crossFadeFrom(this.cur, f, false) : this.cur.stop(); this.cur = a; this.name = n; }
  place(x, y, dx, dy) { this.x = x; this.y = y; if (dx != null) this.a = this.ta = Math.atan2(dx, -dy); this.path = null; this.sync(); }
  face(dx, dy) { this.ta = Math.atan2(dx, -dy); }
  go(x, y, done) { const p = route([this.x, this.y], [x, y]); if (!p) return false; this.path = p.slice(1); this.done = done; this.act.walk.timeScale = 1.45 * (this.pace || 1); this.play('walk', .22); return true; }
  halt() { this.path = null; if (this.name === 'walk') this.play('idle', .25); }
  hold(o, from) { if (this.prop && this.prop !== o) this.w.scene.remove(this.prop); this.prop = o; if (!o) return; const s = from || (o.parent ? o : null); this.pk = s ? 0 : 1; if (s) { this.p0 = s.position.clone(); this.q0 = s.quaternion.clone(); } this.w.scene.add(o); o.visible = true; }
  sync() { this.root.position.copy(V(this.x, this.y)); this.root.rotation.y = this.a; }
  update(dt) {
    if (this.path) {
      let left = this.info.speed * 1.45 * (this.pace || 1) * dt;
      while (left > 0 && this.path && this.path.length) { const [x, y] = this.path[0], d = Math.hypot(x - this.x, y - this.y); if (d > 1e-3) this.ta = Math.atan2(x - this.x, -(y - this.y)); if (d <= left) { this.x = x; this.y = y; left -= d; this.path.shift(); } else { this.x += (x - this.x) / d * left; this.y += (y - this.y) / d * left; left = 0; } }
      if (!this.path.length) { this.path = null; this.play('idle', .25); const f = this.done; this.done = null; f && f(); }
    }
    this.a += wrap(this.ta - this.a) * (1 - Math.exp(-dt * 9)); this.sync(); if (this.dirty) { for (const b of this.bones.all) b.quaternion.copy(b.userData.q); this.dirty = false; } this.mix.update(dt);
    this.grip(dt);
  }
  // 握住手上的東西：手指貼在一面、拇指扣住另一面，物件跟著手掌的方向走
  grip(dt) {
    const on = this.prop ? 1 : 0, still = this.name === 'idle' || this.name === 'walk' ? on : 0; this.gk = (this.gk || 0) + (on - (this.gk || 0)) * (1 - Math.exp(-dt * 16)); this.ak = (this.ak || 0) + (still - (this.ak || 0)) * (1 - Math.exp(-dt * 7));
    if (!this.hand || !on && this.gk < .01) return; const B = this.bones; for (const b of B.all) { b.userData.q ??= new Q(); b.userData.q.copy(b.quaternion); } this.dirty = true;
    this.root.updateMatrixWorld(true); const fw = new T3(Math.sin(this.a), 0, Math.cos(this.a)); turn(B.arm, new Q().setFromAxisAngle(fw, -.20 * this.ak));
    const K = new T3(), W = at(this.hand), base = [1, 2, 3, 4].map(i => at(B.f[i][0])); base.forEach(p => K.addScaledVector(p, .25)); const F = K.clone().sub(W).normalize(), A = base[0].clone().sub(base[3]); A.addScaledVector(F, -A.dot(F)).normalize(); const N = new T3().crossVectors(A, F), h = p => p.clone().sub(K).dot(N);
    for (let i = 1; i < 5; i++) for (let j = 0; j < 3; j++) { const [p, q] = seg(B.f[i], j), d = q.sub(p).normalize(); const t = d.clone().addScaledVector(N, -d.dot(N)).addScaledVector(F, .5).normalize().addScaledVector(N, j ? .02 : -.02).normalize(); aim(B.f[i][j], d, t, this.gk); }
    if (!on) return; const o = this.prop, tab = this.tab, [th, dp] = tab ? [.009, .17] : [.0182, .199]; let off = -1; for (let i = 1; i < 5; i++) for (const b of B.f[i]) off = Math.max(off, h(at(b))); off += .0125;
    const c = K.clone().addScaledVector(F, dp / 2 - .004).addScaledVector(N, off + th / 2), m = tab ? M4.makeBasis(F, A.clone().negate(), N) : M4.makeBasis(N, A, F), q = new Q().setFromRotationMatrix(m);
    const top = off + th + .0115; for (let j = 0; j < 3; j++) { const [p, e] = seg(B.f[0], j), d = e.sub(p), L = d.length(); d.normalize(); const n = Math.max(j === 2 ? -.25 : -.9, Math.min(j === 0 ? .86 : .9, (top + (j === 0 ? .002 : 0) - h(p)) / L)), t = F.clone().addScaledVector(A, j === 0 ? -.05 : -.45).normalize().multiplyScalar(Math.sqrt(1 - n * n)).addScaledVector(N, n); aim(B.f[0][j], d, t.normalize(), this.gk); }
    if (this.pk < 1) { this.pk = Math.min(1, this.pk + dt / .22); const k = this.pk * this.pk * (3 - 2 * this.pk); o.position.lerpVectors(this.p0, c, k); o.quaternion.slerpQuaternions(this.q0, q, k); } else { o.position.copy(c); o.quaternion.copy(q); }
  }
  show(on) { this.root.visible = on; }
  remove() { this.w.scene.remove(this.root); if (this.prop) this.w.scene.remove(this.prop); }
}
