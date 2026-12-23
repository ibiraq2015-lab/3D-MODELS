import * as THREE from 'three';
import type { Box, Colliders } from './core';
import { FARM, SHIN, THIGH, UARM, limbQuat, type SegName, type Soldier } from './soldier';

/**
 * Position-based (Verlet) ragdoll. When a soldier dies the current pose is
 * sampled into point masses joined by distance constraints, then the body
 * meshes are driven from those points.
 */
const P = { pel: 0, nek: 1, hed: 2, sL: 3, sR: 4, eL: 5, eR: 6, hL: 7, hR: 8, pL: 9, pR: 10, kL: 11, kR: 12, aL: 13, aR: 14 } as const;
const N = 15;
const RAD = [0.12, 0.09, 0.11, 0.08, 0.08, 0.055, 0.055, 0.045, 0.045, 0.1, 0.1, 0.065, 0.065, 0.075, 0.075];
const W = [0.6, 0.8, 1.3, 1, 1, 1.5, 1.5, 1.9, 1.9, 0.8, 0.8, 1.2, 1.2, 1.4, 1.4];

const LINKS: [number, number][] = [
  [P.pel, P.nek], [P.nek, P.sL], [P.nek, P.sR], [P.sL, P.sR], [P.pel, P.pL], [P.pel, P.pR], [P.pL, P.pR],
  [P.sL, P.pL], [P.sR, P.pR], [P.sL, P.pR], [P.sR, P.pL], [P.nek, P.hed],
  [P.sL, P.eL], [P.eL, P.hL], [P.sR, P.eR], [P.eR, P.hR],
  [P.pL, P.kL], [P.kL, P.aL], [P.pR, P.kR], [P.kR, P.aR],
];
/** minimum distances keep joints from folding through themselves */
const MIN: [number, number, number][] = [
  [P.hed, P.sL, 0.2], [P.hed, P.sR, 0.2], [P.hed, P.pel, 0.55], [P.pL, P.aL, 0.36], [P.pR, P.aR, 0.36], [P.sL, P.hL, 0.2], [P.sR, P.hR, 0.2],
  [P.kL, P.kR, 0.15], [P.aL, P.aR, 0.14], [P.hL, P.pel, 0.17], [P.hR, P.pel, 0.17], [P.hL, P.nek, 0.17], [P.hR, P.nek, 0.17], [P.kL, P.nek, 0.42], [P.kR, P.nek, 0.42], [P.eL, P.pel, 0.2], [P.eR, P.pel, 0.2],
];

const v = new THREE.Vector3();
const right = new THREE.Vector3();
const upv = new THREE.Vector3();
const fwd = new THREE.Vector3();
const dir = new THREE.Vector3();
const m4 = new THREE.Matrix4();

export class Ragdoll {
  g = new THREE.Group();
  asleep = false;
  age = 0;
  private x: THREE.Vector3[] = [];
  private o: THREE.Vector3[] = [];
  private len: number[] = [];
  private seg: Record<SegName, THREE.Object3D>;
  private near: Box[] = [];
  private nearT = 0;
  private still = 0;
  private acc = 0;

  /** vel: body velocity. hit: impulse applied around `at`. */
  constructor(private scene: THREE.Scene, s: Soldier, private col: Colliders, vel: THREE.Vector3, hit: THREE.Vector3, at: THREE.Vector3 | null, blast = false) {
    s.g.updateMatrixWorld(true);
    this.seg = s.seg;
    const wp = (m: THREE.Object3D, lx = 0, ly = 0, lz = 0) => new THREE.Vector3(lx, ly, lz).applyMatrix4(m.matrixWorld);
    const q = s.seg;
    const pts: THREE.Vector3[] = [];
    pts[P.pel] = wp(q.pelvis);
    pts[P.nek] = wp(q.chest, 0, 0.44, 0);
    pts[P.hed] = wp(q.head, 0, 0.11, 0);
    pts[P.sL] = wp(q.uaL);
    pts[P.sR] = wp(q.uaR);
    pts[P.eL] = wp(q.faL);
    pts[P.eR] = wp(q.faR);
    pts[P.hL] = wp(q.faL, 0, -FARM, 0);
    pts[P.hR] = wp(q.faR, 0, -FARM, 0);
    pts[P.pL] = wp(q.thL);
    pts[P.pR] = wp(q.thR);
    pts[P.kL] = wp(q.shL);
    pts[P.kR] = wp(q.shR);
    pts[P.aL] = wp(q.ftL);
    pts[P.aR] = wp(q.ftR);
    const DT = 1 / 60;
    for (let i = 0; i < N; i++) {
      this.x[i] = pts[i];
      const k = at ? Math.exp(-pts[i].distanceToSquared(at) * 5) : 0.55;
      v.copy(vel).addScaledVector(hit, 0.16 + k * 0.84);
      if (blast) v.add(new THREE.Vector3((Math.random() - 0.5) * 2.6, Math.random() * 1.6, (Math.random() - 0.5) * 2.6));
      const l = v.length();
      if (l > 11) v.multiplyScalar(11 / l);
      this.o[i] = pts[i].clone().addScaledVector(v, -DT);
    }
    this.len = LINKS.map(([a, b]) => {
      if ((a === P.sL && b === P.eL) || (a === P.sR && b === P.eR)) return UARM;
      if ((a === P.eL && b === P.hL) || (a === P.eR && b === P.hR)) return FARM;
      if ((a === P.pL && b === P.kL) || (a === P.pR && b === P.kR)) return THIGH;
      if ((a === P.kL && b === P.aL) || (a === P.kR && b === P.aR)) return SHIN;
      return pts[a].distanceTo(pts[b]);
    });
    (Object.keys(this.seg) as SegName[]).forEach((k) => this.g.add(this.seg[k]));
    if (s.skin) this.g.add(s.skin);
    scene.add(this.g);
    scene.remove(s.g);
    this.apply();
  }

  /** Nudge from a nearby explosion or a stray round. */
  push(p: THREE.Vector3, power: number, radius: number) {
    this.asleep = false;
    this.still = 0;
    for (let i = 0; i < N; i++) {
      v.copy(this.x[i]).sub(p);
      const d = v.length();
      if (d > radius) continue;
      v.normalize();
      v.y += 0.5;
      this.o[i].addScaledVector(v, (-power * (1 - d / radius)) / 60);
    }
  }

  get pos() {
    return this.x[P.pel];
  }

  update(dt: number) {
    this.age += dt;
    if (this.asleep) return;
    this.nearT -= dt;
    if (this.nearT <= 0) {
      this.nearT = 0.4;
      const c = this.x[P.pel];
      this.near = this.col.boxes.filter((b) => !b.off && c.x > b.minX - 3 && c.x < b.maxX + 3 && c.z > b.minZ - 3 && c.z < b.maxZ + 3 && c.y > b.minY - 3 && c.y < b.maxY + 3);
    }
    this.acc = Math.min(this.acc + dt, 0.05);
    while (this.acc >= 1 / 60) {
      this.acc -= 1 / 60;
      this.step(1 / 60);
    }
    this.apply();
  }

  private step(h: number) {
    let move = 0;
    for (let i = 0; i < N; i++) {
      const x = this.x[i];
      const o = this.o[i];
      const vx = (x.x - o.x) * 0.988;
      const vy = (x.y - o.y) * 0.992;
      const vz = (x.z - o.z) * 0.988;
      o.copy(x);
      x.x += vx;
      x.y += vy - 11.5 * h * h;
      x.z += vz;
      move += Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
    }
    for (let it = 0; it < 7; it++) {
      for (let k = 0; k < LINKS.length; k++) this.link(LINKS[k][0], LINKS[k][1], this.len[k], false);
      for (const [a, b, d] of MIN) this.link(a, b, d, true);
      if (it % 2 === 0) this.hinges();
      this.collide();
    }
    if (move / N < 0.0011) this.still += h;
    else this.still = Math.max(0, this.still - h * 0.5);
    if (this.still > 0.7 || this.age > 14) this.asleep = true;
  }

  private link(a: number, b: number, d: number, min: boolean) {
    const A = this.x[a];
    const B = this.x[b];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const dz = B.z - A.z;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
    if (min && l >= d) return;
    const wa = W[a];
    const wb = W[b];
    const k = ((l - d) / l / (wa + wb)) * (min ? 0.6 : 1);
    A.x += dx * k * wa;
    A.y += dy * k * wa;
    A.z += dz * k * wa;
    B.x -= dx * k * wb;
    B.y -= dy * k * wb;
    B.z -= dz * k * wb;
  }

  private frame() {
    right.copy(this.x[P.sL]).sub(this.x[P.sR]).normalize();
    upv.copy(this.x[P.nek]).sub(this.x[P.pel]).normalize();
    fwd.crossVectors(right, upv).normalize();
    right.crossVectors(upv, fwd);
  }

  /** Knees may only bend forwards, elbows only backwards. */
  private hinges() {
    this.frame();
    const fix = (a: number, j: number, b: number, sign: number) => {
      const J = this.x[j];
      const A = this.x[a];
      const B = this.x[b];
      const d = ((J.x - (A.x + B.x) / 2) * fwd.x + (J.y - (A.y + B.y) / 2) * fwd.y + (J.z - (A.z + B.z) / 2) * fwd.z) * sign;
      if (d < 0.012) {
        const c = (0.012 - d) * 0.3 * sign;
        J.addScaledVector(fwd, c);
        A.addScaledVector(fwd, -c * 0.4);
        B.addScaledVector(fwd, -c * 0.5);
      }
    };
    fix(P.pL, P.kL, P.aL, 1);
    fix(P.pR, P.kR, P.aR, 1);
    fix(P.sL, P.eL, P.hL, -1);
    fix(P.sR, P.eR, P.hR, -1);
  }

  private collide() {
    for (let i = 0; i < N; i++) {
      const x = this.x[i];
      const o = this.o[i];
      const r = RAD[i];
      if (x.y < r) {
        x.y = r;
        o.x += (x.x - o.x) * 0.16;
        o.z += (x.z - o.z) * 0.16;
        if (o.y < x.y) o.y = x.y - (x.y - o.y) * 0.2;
        else o.y += (x.y - o.y) * 0.5;
      }
      for (const b of this.near) {
        if (b.off || x.x < b.minX - r || x.x > b.maxX + r || x.y < b.minY - r || x.y > b.maxY + r || x.z < b.minZ - r || x.z > b.maxZ + r) continue;
        const pen = [x.x - (b.minX - r), b.maxX + r - x.x, b.maxY + r - x.y, x.z - (b.minZ - r), b.maxZ + r - x.z];
        let m = 0;
        for (let k = 1; k < 5; k++) if (pen[k] < pen[m]) m = k;
        if (m === 0) x.x = b.minX - r;
        else if (m === 1) x.x = b.maxX + r;
        else if (m === 2) x.y = b.maxY + r;
        else if (m === 3) x.z = b.minZ - r;
        else x.z = b.maxZ + r;
        o.x += (x.x - o.x) * 0.16;
        o.y += (x.y - o.y) * 0.16;
        o.z += (x.z - o.z) * 0.16;
      }
    }
  }

  private apply() {
    const x = this.x;
    this.frame();
    const s = this.seg;
    // torso
    m4.makeBasis(right, upv, fwd);
    s.chest.quaternion.setFromRotationMatrix(m4);
    s.chest.position.copy(x[P.nek]).addScaledVector(upv, -0.44);
    const hipR = v.copy(x[P.pL]).sub(x[P.pR]).normalize();
    dir.crossVectors(hipR, upv).normalize();
    hipR.crossVectors(upv, dir);
    m4.makeBasis(hipR, upv, dir);
    s.pelvis.quaternion.setFromRotationMatrix(m4);
    s.pelvis.position.copy(x[P.pel]);
    // head
    dir.copy(x[P.nek]).sub(x[P.hed]);
    limbQuat(s.head.quaternion, dir, fwd);
    dir.normalize();
    s.head.position.copy(x[P.hed]).addScaledVector(dir, 0.11);
    const lim = (m: THREE.Object3D, a: number, b: number, ref: THREE.Vector3) => {
      m.position.copy(x[a]);
      limbQuat(m.quaternion, dir.copy(x[b]).sub(x[a]), ref);
    };
    const f = fwd.clone();
    lim(s.uaL, P.sL, P.eL, f);
    lim(s.uaR, P.sR, P.eR, f);
    lim(s.faL, P.eL, P.hL, f);
    lim(s.faR, P.eR, P.hR, f);
    lim(s.thL, P.pL, P.kL, f);
    lim(s.thR, P.pR, P.kR, f);
    lim(s.shL, P.kL, P.aL, f);
    lim(s.shR, P.kR, P.aR, f);
    for (const [ft, sh, a] of [[s.ftL, s.shL, P.aL], [s.ftR, s.shR, P.aR]] as [THREE.Object3D, THREE.Object3D, number][]) {
      ft.position.copy(x[a]);
      ft.quaternion.copy(sh.quaternion);
      ft.rotateX(0.35);
    }
  }

  dispose() {
    this.scene.remove(this.g);
  }
}
