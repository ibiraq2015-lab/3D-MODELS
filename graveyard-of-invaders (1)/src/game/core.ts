import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { normalOf, softTex } from './tex';
import { sfx } from './audio';
import type { MissionDef } from '../data/content';

export interface Settings {
  sens: number;
  volume: number;
  quality: 'low' | 'high' | 'ultra';
  difficulty: 0 | 1 | 2;
}

export interface Marker {
  x: number;
  y: number;
  label: string;
  dist: number;
  kind: 'obj' | 'enemy' | 'friend' | 'lock' | 'lead' | 'threat' | 'target';
  edge: boolean;
}

export interface Hud {
  mode: string;
  hp: number;
  hpMax: number;
  weapon: string;
  ammo: number;
  reserve: number;
  reload: number;
  fireMode: string;
  slots: { key: string; label: string; count: number; cd: number }[];
  objective: string;
  objDetail: string;
  subtitle: { who: string; text: string; until: number } | null;
  feed: { id: number; text: string; t: number; kind: string }[];
  hitT: number;
  hitKind: number;
  dmg: { ang: number; t: number }[];
  heading: number;
  markers: Marker[];
  blips: { x: number; y: number; k: number }[];
  radarRange: number;
  speed: number;
  alt: number;
  throttle: number;
  roll: number;
  pitch: number;
  warn: string;
  heat: number;
  overheated: boolean;
  kills: number;
  score: number;
  shots: number;
  hits: number;
  headshots: number;
  vision: boolean;
  ads: number;
  scope: boolean;
  heal: number;
  lowHp: boolean;
  noseX: number;
  noseY: number;
  prompt: string;
  promptProg: number;
  banner: { title: string; sub: string; until: number } | null;
  wave: string;
  progress: number;
  base: number;
  spread: number;
  gunX: number;
  gunY: number;
  lock: number;
  flash: number;
  time: number;
  dead: boolean;
}

export interface GameResult {
  win: boolean;
  reason: string;
  kills: number;
  shots: number;
  hits: number;
  headshots: number;
  time: number;
  score: number;
  hp: number;
}

export interface ModeImpl {
  update(dt: number): void;
  dispose?(): void;
}

export const rand = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export function angDiff(a: number, b: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* ───────────────────────── Input ───────────────────────── */

export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  mdx = 0;
  mdy = 0;
  mouse = [false, false, false];
  mousePressed = [false, false, false];
  down(code: string) {
    return this.keys.has(code);
  }
  hit(code: string) {
    return this.pressed.has(code);
  }
  endFrame() {
    this.pressed.clear();
    this.mdx = 0;
    this.mdy = 0;
    this.mousePressed[0] = this.mousePressed[1] = this.mousePressed[2] = false;
  }
  reset() {
    this.keys.clear();
    this.mouse[0] = this.mouse[1] = this.mouse[2] = false;
    this.endFrame();
  }
}

/* ───────────────────────── Colliders ───────────────────────── */

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  off?: boolean;
}

export interface RayHit {
  t: number;
  nx: number;
  ny: number;
  nz: number;
}

export class Colliders {
  boxes: Box[] = [];
  ground = true;
  /** set by resolve() when the head met a ceiling */
  bumped = false;

  /** x,z centre; y = bottom. */
  add(x: number, y: number, z: number, w: number, h: number, d: number): Box {
    const b: Box = { minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2 };
    this.boxes.push(b);
    return b;
  }

  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, out: RayHit): boolean {
    let best = max;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    const ix = 1 / (dx || 1e-9);
    const iy = 1 / (dy || 1e-9);
    const iz = 1 / (dz || 1e-9);
    const bs = this.boxes;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (b.off) continue;
      let t1 = (b.minX - ox) * ix;
      let t2 = (b.maxX - ox) * ix;
      let tmin = Math.min(t1, t2);
      let tmax = Math.max(t1, t2);
      let axis = 0;
      t1 = (b.minY - oy) * iy;
      t2 = (b.maxY - oy) * iy;
      const ymin = Math.min(t1, t2);
      if (ymin > tmin) {
        tmin = ymin;
        axis = 1;
      }
      tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (b.minZ - oz) * iz;
      t2 = (b.maxZ - oz) * iz;
      const zmin = Math.min(t1, t2);
      if (zmin > tmin) {
        tmin = zmin;
        axis = 2;
      }
      tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax >= tmin && tmin > 0 && tmin < best) {
        best = tmin;
        nx = ny = nz = 0;
        if (axis === 0) nx = dx > 0 ? -1 : 1;
        else if (axis === 1) ny = dy > 0 ? -1 : 1;
        else nz = dz > 0 ? -1 : 1;
      }
    }
    if (this.ground && dy < 0) {
      const t = -oy / dy;
      if (t > 0 && t < best) {
        best = t;
        nx = 0;
        ny = 1;
        nz = 0;
      }
    }
    out.t = best;
    out.nx = nx;
    out.ny = ny;
    out.nz = nz;
    return best < max;
  }

  private tmp: RayHit = { t: 0, nx: 0, ny: 0, nz: 0 };
  /** Line of sight between two points. */
  los(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    let dx = bx - ax;
    let dy = by - ay;
    let dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    dx /= len;
    dy /= len;
    dz /= len;
    const g = this.ground;
    this.ground = false;
    const hit = this.raycast(ax, ay, az, dx, dy, dz, len, this.tmp);
    this.ground = g;
    return !hit;
  }

  /** Push a vertical cylinder out of boxes. Returns floor height under it. */
  resolve(pos: THREE.Vector3, r: number, h: number, step = 0.45): number {
    let floor = 0;
    this.bumped = false;
    const bs = this.boxes;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        if (b.off) continue;
        if (pos.x + r <= b.minX || pos.x - r >= b.maxX || pos.z + r <= b.minZ || pos.z - r >= b.maxZ) continue;
        if (pos.y + h <= b.minY) continue;
        // something overhead: stop rising instead of being pushed out sideways
        if (b.minY - pos.y > h * 0.55) {
          pos.y = Math.max(0, b.minY - h);
          this.bumped = true;
          continue;
        }
        if (pos.y >= b.maxY - step) {
          if (b.maxY > floor) floor = b.maxY;
          continue;
        }
        const cx = clamp(pos.x, b.minX, b.maxX);
        const cz = clamp(pos.z, b.minZ, b.maxZ);
        let dx = pos.x - cx;
        let dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          dx /= d;
          dz /= d;
          pos.x = cx + dx * r;
          pos.z = cz + dz * r;
        } else {
          const pl = pos.x - b.minX;
          const pr = b.maxX - pos.x;
          const pn = pos.z - b.minZ;
          const pf = b.maxZ - pos.z;
          const m = Math.min(pl, pr, pn, pf);
          if (m === pl) pos.x = b.minX - r;
          else if (m === pr) pos.x = b.maxX + r;
          else if (m === pn) pos.z = b.minZ - r;
          else pos.z = b.maxZ + r;
        }
      }
    }
    return floor;
  }
}

export function raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number): number {
  const mx = ox - cx;
  const my = oy - cy;
  const mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return -1;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t < 0 ? 0 : t;
}

/* ───────────────────────── Static batching ───────────────────────── */

export function tileUV(geo: THREE.BoxGeometry, w: number, h: number, d: number, tile: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
  }
}

export class Batch {
  private map = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');

  add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.m4.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(this.m4);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    let arr = this.map.get(mat);
    if (!arr) this.map.set(mat, (arr = []));
    arr.push(g);
  }

  /** y is the centre. tile>0 = world-space UV tiling. */
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, tile = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile > 0) tileUV(g, w, h, d, tile);
    this.add(g, mat, x, y, z, rx, ry, rz);
  }

  build(parent: THREE.Object3D, cast = true, receive = true): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    this.map.forEach((geos, mat) => {
      const merged = mergeGeometries(geos, false);
      if (!merged) return;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast;
      m.receiveShadow = receive;
      m.matrixAutoUpdate = false;
      parent.add(m);
      out.push(m);
      geos.forEach((g) => g.dispose());
    });
    this.map.clear();
    return out;
  }
}

/* ───────────────────────── Particles / FX ───────────────────────── */

class PSys {
  n: number;
  pos: Float32Array;
  col: Float32Array;
  size: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  max: Float32Array;
  s0: Float32Array;
  s1: Float32Array;
  a0: Float32Array;
  grav: Float32Array;
  drag: Float32Array;
  next = 0;
  points: THREE.Points;
  mat: THREE.ShaderMaterial;
  geo: THREE.BufferGeometry;

  constructor(n: number, additive: boolean) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4));
    this.geo.setAttribute('psize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softTex() }, scale: { value: 600 } },
      vertexShader: `
        attribute vec4 pcolor; attribute float psize; uniform float scale; varying vec4 vColor;
        void main(){ vColor = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = min(psize * scale / max(-mv.z, 0.1), 900.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        uniform sampler2D map; varying vec4 vColor;
        void main(){ float a = texture2D(map, gl_PointCoord).a * vColor.a; if(a < 0.004) discard;
          gl_FragColor = vec4(vColor.rgb, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 11 : 10;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, r: number, g: number, b: number, a: number, grav = 0, drag = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.max[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.a0[i] = a;
    this.col[i * 4] = r;
    this.col[i * 4 + 1] = g;
    this.col[i * 4 + 2] = b;
    this.col[i * 4 + 3] = a;
    this.size[i] = s0;
    this.grav[i] = grav;
    this.drag[i] = drag;
  }

  update(dt: number) {
    const { pos, vel, life, max, size, col, s0, s1, a0, grav, drag, n } = this;
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        size[i] = 0;
        col[i * 4 + 3] = 0;
        continue;
      }
      const k = 1 - life[i] / max[i];
      const dr = Math.max(0, 1 - drag[i] * dt);
      vel[i * 3] *= dr;
      vel[i * 3 + 1] = vel[i * 3 + 1] * dr + grav[i] * dt;
      vel[i * 3 + 2] *= dr;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      size[i] = s0[i] + (s1[i] - s0[i]) * k;
      col[i * 4 + 3] = a0[i] * (k < 0.1 ? k * 10 : 1 - (k - 0.1) / 0.9);
    }
    this.geo.attributes.position.needsUpdate = true;
    (this.geo.attributes.pcolor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.psize as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface Tracer {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  left: number;
  speed: number;
  len: number;
  on: boolean;
}

export class Fx {
  smoke: PSys;
  fire: PSys;
  private tracers: Tracer[] = [];
  private lights: { l: THREE.PointLight; t: number; dur: number; i: number }[] = [];
  private decals: THREE.Mesh[] = [];
  private decalI = 0;
  private tracerMats: Record<string, THREE.MeshBasicMaterial>;
  private v = new THREE.Vector3();

  constructor(scene: THREE.Scene, quality: Settings['quality']) {
    this.smoke = new PSys(quality !== 'low' ? 2200 : 900, false);
    this.fire = new PSys(quality !== 'low' ? 2400 : 1100, true);
    scene.add(this.smoke.points, this.fire.points);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.tracerMats = {
      y: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.4, 1.2), fog: false }),
      r: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.2, 0.5), fog: false }),
      g: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 5, 1.4), fog: false }),
    };
    for (let i = 0; i < 90; i++) {
      const mesh = new THREE.Mesh(geo, this.tracerMats.y);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracers.push({ mesh, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, left: 0, speed: 0, len: 1, on: false });
    }
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight(0xffaa55, 0, 30, 1.6);
      scene.add(l);
      this.lights.push({ l, t: 0, dur: 0.1, i: 0 });
    }
    const dgeo = new THREE.PlaneGeometry(1, 1);
    const dmat = new THREE.MeshBasicMaterial({ map: softTex(), color: 0x0a0907, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.85 });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(dgeo, dmat);
      m.visible = false;
      scene.add(m);
      this.decals.push(m);
    }
  }

  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: 'y' | 'r' | 'g' = 'y', speed = 320, thick = 0.035, len = 7) {
    const t = this.tracers.find((q) => !q.on);
    if (!t) return;
    let dx = bx - ax;
    let dy = by - ay;
    let dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1.5) return;
    dx /= d;
    dy /= d;
    dz /= d;
    t.on = true;
    t.x = ax;
    t.y = ay;
    t.z = az;
    t.dx = dx;
    t.dy = dy;
    t.dz = dz;
    t.left = d;
    t.speed = speed;
    t.len = Math.min(len, d);
    t.mesh.material = this.tracerMats[color];
    t.mesh.scale.set(thick, thick, t.len);
    t.mesh.visible = true;
    this.v.set(ax + dx, ay + dy, az + dz);
    t.mesh.position.set(ax, ay, az);
    t.mesh.lookAt(this.v);
  }

  light(x: number, y: number, z: number, color: number, intensity: number, dist: number, dur = 0.08) {
    let best = this.lights[0];
    for (const l of this.lights) if (l.t <= 0) best = l;
    best.l.color.setHex(color);
    best.l.position.set(x, y, z);
    best.l.distance = dist;
    best.i = intensity;
    best.t = dur;
    best.dur = dur;
    best.l.intensity = intensity;
  }

  decal(x: number, y: number, z: number, nx: number, ny: number, nz: number, s = 0.22) {
    const m = this.decals[this.decalI];
    this.decalI = (this.decalI + 1) % this.decals.length;
    m.visible = true;
    m.position.set(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02);
    this.v.set(x + nx, y + ny, z + nz);
    m.lookAt(this.v);
    m.scale.setScalar(s);
  }

  impact(x: number, y: number, z: number, nx: number, ny: number, nz: number, r = 0.55, g = 0.48, b = 0.38) {
    for (let i = 0; i < 4; i++) {
      this.smoke.spawn(x, y, z, nx * rand(0.5, 2.5) + rand(-0.8, 0.8), ny * rand(0.5, 2.5) + rand(0.2, 1.2), nz * rand(0.5, 2.5) + rand(-0.8, 0.8), rand(0.4, 0.9), 0.15, rand(0.6, 1.1), r, g, b, 0.5, -1, 2);
    }
    for (let i = 0; i < 3; i++) {
      this.fire.spawn(x, y, z, nx * rand(2, 7) + rand(-3, 3), ny * rand(2, 7) + rand(0, 4), nz * rand(2, 7) + rand(-3, 3), rand(0.12, 0.3), 0.08, 0.02, 4, 2.4, 0.8, 1, -14, 0);
    }
  }

  blood(x: number, y: number, z: number) {
    for (let i = 0; i < 5; i++) this.smoke.spawn(x, y, z, rand(-1.2, 1.2), rand(0, 1.6), rand(-1.2, 1.2), rand(0.25, 0.5), 0.1, 0.5, 0.32, 0.03, 0.03, 0.6, -5, 1);
  }

  muzzle(x: number, y: number, z: number, dx: number, dy: number, dz: number, s = 1) {
    this.fire.spawn(x, y, z, dx * 3, dy * 3, dz * 3, 0.05, 0.5 * s, 0.9 * s, 4, 2.6, 1, 1);
    this.smoke.spawn(x, y, z, dx * 4 + rand(-0.5, 0.5), dy * 4 + rand(0, 1), dz * 4 + rand(-0.5, 0.5), rand(0.4, 0.8), 0.2 * s, 1.2 * s, 0.6, 0.6, 0.6, 0.18, 0.5, 2);
  }

  explosion(x: number, y: number, z: number, s = 1, dust: [number, number, number] = [0.42, 0.36, 0.28]) {
    for (let i = 0; i < 12; i++) {
      this.fire.spawn(x + rand(-1, 1) * s, y + rand(0, 1) * s, z + rand(-1, 1) * s, rand(-5, 5) * s, rand(1, 7) * s, rand(-5, 5) * s, rand(0.25, 0.6), 2.2 * s, 6 * s, 5, 2.4, 0.6, 0.9, 0, 3);
    }
    for (let i = 0; i < 16; i++) {
      const c = rand(0.05, 0.16);
      this.smoke.spawn(x + rand(-1.5, 1.5) * s, y + rand(0, 2) * s, z + rand(-1.5, 1.5) * s, rand(-3, 3) * s, rand(1.5, 6) * s, rand(-3, 3) * s, rand(1.8, 4), 2.5 * s, rand(7, 11) * s, c, c, c, 0.75, 0.6, 1.2);
    }
    for (let i = 0; i < 10; i++) {
      this.smoke.spawn(x + rand(-1, 1) * s, y + 0.3, z + rand(-1, 1) * s, rand(-9, 9) * s, rand(0.5, 3) * s, rand(-9, 9) * s, rand(1.2, 2.6), 2 * s, rand(6, 9) * s, dust[0], dust[1], dust[2], 0.5, 0, 2.2);
    }
    for (let i = 0; i < 22; i++) {
      this.fire.spawn(x, y + 0.5, z, rand(-16, 16) * s, rand(4, 22) * s, rand(-16, 16) * s, rand(0.5, 1.3), 0.3 * s, 0.05, 5, 2.8, 0.9, 1, -22, 0.4);
    }
    this.light(x, y + 2 * s, z, 0xffa040, 900 * s, 60 * s, 0.35);
  }

  smokeColumn(x: number, y: number, z: number, s = 1, dark = 0.06) {
    this.smoke.spawn(x + rand(-0.5, 0.5) * s, y, z + rand(-0.5, 0.5) * s, rand(-0.4, 0.4) + 1.2, rand(2.5, 4.5) * s, rand(-0.4, 0.4), rand(3.5, 6), 1.6 * s, rand(6, 9) * s, dark, dark, dark, 0.6, 0.2, 0.25);
  }

  flame(x: number, y: number, z: number, s = 1) {
    this.fire.spawn(x + rand(-0.5, 0.5) * s, y, z + rand(-0.5, 0.5) * s, rand(-0.3, 0.3), rand(1.5, 3.5) * s, rand(-0.3, 0.3), rand(0.3, 0.7), 1.3 * s, 0.3 * s, 3.4, 1.4, 0.3, 0.8);
  }

  update(dt: number, camera: THREE.PerspectiveCamera, height: number) {
    const scale = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.smoke.mat.uniforms.scale.value = scale;
    this.fire.mat.uniforms.scale.value = scale;
    this.smoke.update(dt);
    this.fire.update(dt);
    for (const t of this.tracers) {
      if (!t.on) continue;
      const step = t.speed * dt;
      t.left -= step;
      t.x += t.dx * step;
      t.y += t.dy * step;
      t.z += t.dz * step;
      if (t.left <= 0) {
        t.on = false;
        t.mesh.visible = false;
        continue;
      }
      t.mesh.position.set(t.x, t.y, t.z);
    }
    for (const l of this.lights) {
      if (l.t > 0) {
        l.t -= dt;
        l.l.intensity = l.t > 0 ? l.i * (l.t / l.dur) : 0;
      }
    }
  }
}

/* ───────────────────────── Environment ───────────────────────── */

export interface EnvOpts {
  top: number;
  horizon: number;
  fog: number;
  fogDensity: number;
  sunDir: [number, number, number];
  sunColor: number;
  sunInt: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  stars?: boolean;
  exposure?: number;
  shadowHalf?: number;
  sunGlow?: number;
  /** cloud cover 0..1 */
  clouds?: number;
  cloudColor?: number;
  /** strength of reflections / ambient from the sky */
  envInt?: number;
  /** shadow and highlight tint for the final grade */
  grade?: [number, number, number, number, number, number];
}

export interface Env {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  follow(p: THREE.Vector3): void;
  fog: THREE.FogExp2;
}

export function setupEnv(game: Game, o: EnvOpts): Env {
  const { scene, camera } = game;
  const fog = new THREE.FogExp2(o.fog, o.fogDensity);
  scene.fog = fog;
  scene.background = new THREE.Color(o.fog);
  const dir = new THREE.Vector3(...o.sunDir).normalize();
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(o.top) },
      horizon: { value: new THREE.Color(o.horizon) },
      sunDir: { value: dir },
      sunCol: { value: new THREE.Color(o.sunColor).multiplyScalar(o.sunGlow ?? 1) },
      clouds: { value: o.clouds ?? 0.45 },
      cloudCol: { value: new THREE.Color(o.cloudColor ?? o.horizon) },
      time: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 cloudCol; uniform float clouds; uniform float time; varying vec3 vDir;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5; float r = 0.0; for(int i=0;i<5;i++){ r += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= 0.5; } return r; }
      void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0);
        vec3 c = mix(horizon, top, pow(h, 0.45));
        float s = max(dot(d, sunDir), 0.0);
        c += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 40.0) * 0.5 + pow(s, 6.0) * 0.18);
        if (d.y > 0.005) {
          vec2 q = d.xz / (d.y + 0.16) * 1.5 + vec2(time * 0.006, time * 0.002);
          float n = fbm(q + fbm(q * 1.7) * 0.7);
          float n2 = fbm(q + sunDir.xz * 0.16 + fbm(q * 1.7) * 0.7);
          float cov = smoothstep(0.72 - clouds * 0.42, 0.95 - clouds * 0.25, n) * smoothstep(0.0, 0.16, d.y);
          float lit = clamp(0.55 + (n - n2) * 3.2, 0.12, 1.4);
          vec3 cc = cloudCol * lit + sunCol * pow(s, 8.0) * 0.35 * lit;
          c = mix(c, cc, cov * 0.85);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), skyMat);
  sky.scale.setScalar(camera.far * 0.9);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  let stars: THREE.Points | null = null;
  if (o.stars) {
    const n = 1400;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rand(Math.PI * 2);
      const y = rand(0.03, 1);
      const r = Math.sqrt(1 - y * y);
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = y;
      p[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    stars = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(1.0, 1.08, 1.3), size: 1.3, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: 0.9 }));
    stars.scale.setScalar(camera.far * 0.85);
    stars.frustumCulled = false;
    stars.renderOrder = -9;
    scene.add(stars);
  }
  // bake the sky into a reflection probe
  {
    const probe = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(50, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(o.hemiGround).lerp(new THREE.Color(o.fog), 0.35), side: THREE.DoubleSide }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.5;
    probe.add(dome, floor);
    const pm = new THREE.PMREMGenerator(game.renderer);
    const rt = pm.fromScene(probe, 0.02, 0.1, 100);
    scene.environment = rt.texture;
    scene.environmentIntensity = o.envInt ?? 0.55;
    game.overlayScene.environment = rt.texture;
    game.overlayScene.environmentIntensity = (o.envInt ?? 0.55) * 1.5;
    pm.dispose();
  }
  if (o.grade) game.setGrade(o.grade);
  const hemi = new THREE.HemisphereLight(o.hemiSky, o.hemiGround, o.hemiInt * 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(o.sunColor, o.sunInt);
  scene.add(sun, sun.target);
  const half = o.shadowHalf ?? 60;
  if (game.settings.quality !== 'low') {
    sun.castShadow = true;
    const sm = game.settings.quality === 'ultra' ? 4096 : 2048;
    sun.shadow.mapSize.set(sm, sm);
    sun.shadow.radius = 2.2;
    const c = sun.shadow.camera;
    c.left = -half;
    c.right = half;
    c.top = half;
    c.bottom = -half;
    c.near = 1;
    c.far = half * 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.06;
  }
  game.baseExposure = o.exposure ?? 1;
  game.renderer.toneMappingExposure = game.baseExposure;
  const snap = half / 16;
  return {
    sun,
    hemi,
    fog,
    follow(p) {
      sky.position.copy(camera.position);
      skyMat.uniforms.time.value = game.time;
      if (stars) stars.position.copy(camera.position);
      const x = Math.round(p.x / snap) * snap;
      const z = Math.round(p.z / snap) * snap;
      sun.target.position.set(x, 0, z);
      sun.position.set(x + dir.x * half * 2.5, dir.y * half * 2.5, z + dir.z * half * 2.5);
    },
  };
}

/* ───────────────────────── Surface detail ───────────────────────── */

/** Give every textured surface a normal map, and break up tiling on big ground planes. */
export function enhance(scene: THREE.Scene) {
  const seen = new Set<THREE.Material>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (Array.isArray(mat) || !mat.isMeshStandardMaterial || seen.has(mat)) return;
    seen.add(mat);
    if (mat.map && !mat.normalMap && (mat.map.image as HTMLCanvasElement | undefined)?.getContext) {
      const n = normalOf(mat.map, 1.6);
      n.repeat.copy(mat.map.repeat);
      n.anisotropy = 8;
      mat.map.anisotropy = 8;
      mat.normalMap = n;
      mat.normalScale.set(0.8, 0.8);
      mat.needsUpdate = true;
    }
    const pl = mesh.geometry as THREE.PlaneGeometry;
    if (pl.type === 'PlaneGeometry' && pl.parameters.width >= 600 && mat.map) {
      mat.envMapIntensity = 0.5;
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
            float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
            float gn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
            { vec2 q = vMapUv;
              float a = gn(q * 0.23) * 0.5 + gn(q * 0.071 + 7.0) * 0.6 + gn(q * 0.9 + 3.0) * 0.22;
              vec3 far = texture2D(map, q * 0.17 + 0.37).rgb;
              diffuseColor.rgb = mix(diffuseColor.rgb, far, 0.4) * mix(0.66, 1.22, clamp(a / 1.2, 0.0, 1.0));
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.8, 0.74), smoothstep(0.55, 0.8, gn(q * 0.13 + 19.0))); }`);
      };
      mat.needsUpdate = true;
    }
  });
}

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    res: { value: new THREE.Vector2(1, 1) },
    time: { value: 0 },
    lo: { value: new THREE.Vector3(0.97, 1.0, 1.06) },
    hi: { value: new THREE.Vector3(1.04, 1.0, 0.95) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float time; uniform vec3 lo; uniform vec3 hi; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    void main(){
      vec2 px = 1.0 / res; vec2 c = vUv - 0.5; float r2 = dot(c, c);
      vec2 ca = c * r2 * 0.006;
      vec3 col = vec3(texture2D(tDiffuse, vUv + ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ca).b);
      vec3 blur = (texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb) * 0.25;
      col += clamp((col - blur) * 0.45, -0.08, 0.08);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(lo, hi, smoothstep(0.08, 0.75, l));
      col = mix(vec3(l), col, 1.04);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.28);
      col *= 1.0 - smoothstep(0.2, 0.7, r2) * 0.32;
      col += (h(vUv * res) - 0.5) * 0.022;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

/* ───────────────────────── Game ───────────────────────── */

export interface GameOpts {
  mount: HTMLElement;
  mission: MissionDef;
  settings: Settings;
  onEnd(r: GameResult): void;
  onPause(p: boolean): void;
}

let feedId = 1;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  overlayScene = new THREE.Scene();
  overlayCam: THREE.PerspectiveCamera;
  composer: EffectComposer | null = null;
  bloom: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  input = new Input();
  fx: Fx;
  col = new Colliders();
  hud: Hud;
  settings: Settings;
  mission: MissionDef;
  mode: ModeImpl | null = null;
  paused = false;
  /** test hook: when set the caller drives step()/render() */
  manual = false;
  over = false;
  time = 0;
  shakeAmt = 0;
  baseExposure = 1;
  canvas: HTMLCanvasElement;
  locked = false;
  diff: number;
  width = 1;
  height = 1;
  private raf = 0;
  private last = 0;
  private opts: GameOpts;
  private cleanup: (() => void)[] = [];
  private endTimer = 0;
  private pending: GameResult | null = null;
  private tmpV = new THREE.Vector3();

  constructor(opts: GameOpts) {
    this.opts = opts;
    this.settings = opts.settings;
    this.mission = opts.mission;
    this.diff = [0.7, 1, 1.4][opts.settings.difficulty];
    const high = opts.settings.quality !== 'low';
    const ultra = opts.settings.quality === 'ultra';
    this.renderer = new THREE.WebGLRenderer({ antialias: !high, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, ultra ? 2 : 1.5) : 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = high;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    opts.mount.appendChild(this.canvas);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.1, 2000);
    this.overlayCam = new THREE.PerspectiveCamera(52, 1, 0.02, 20);
    this.scene.add(this.camera);
    this.fx = new Fx(this.scene, opts.settings.quality);
    if (high) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      if (ultra) {
        const ao = new GTAOPass(this.scene, this.camera, 256, 256);
        ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1, scale: 1.15, samples: 12, distanceFallOff: 1 });
        this.composer.addPass(ao);
      }
      const op = new RenderPass(this.overlayScene, this.overlayCam);
      op.clear = false;
      op.clearDepth = true;
      this.composer.addPass(op);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 1.0);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.gradePass = new ShaderPass(GRADE);
      this.composer.addPass(this.gradePass);
    }
    this.hud = {
      mode: opts.mission.mode, hp: 100, hpMax: 100, weapon: '', ammo: 0, reserve: 0, reload: 0, fireMode: '', slots: [], objective: '', objDetail: '',
      subtitle: null, feed: [], hitT: -9, hitKind: 0, dmg: [], heading: 0, markers: [], blips: [], radarRange: 60, speed: 0, alt: 0, throttle: 0, roll: 0, pitch: 0,
      warn: '', heat: 0, overheated: false, kills: 0, score: 0, shots: 0, hits: 0, headshots: 0, vision: false, ads: 0, scope: false, heal: 0, lowHp: false, noseX: 0.5, noseY: 0.5, prompt: '', promptProg: 0, banner: null,
      wave: '', progress: 0, base: 100, spread: 0, gunX: 0.5, gunY: 0.5, lock: 0, flash: 0, time: 0, dead: false,
    };
    this.bind();
    this.resize();
  }

  private on<K extends keyof DocumentEventMap>(target: Document | Window | HTMLElement, type: K | string, fn: (e: never) => void, o?: AddEventListenerOptions) {
    target.addEventListener(type as string, fn as EventListener, o);
    this.cleanup.push(() => target.removeEventListener(type as string, fn as EventListener, o));
  }

  private bind() {
    const inp = this.input;
    this.on(window, 'keydown', (e: KeyboardEvent) => {
      if (this.over) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.locked) document.exitPointerLock();
        else this.setPaused(!this.paused);
        return;
      }
      if (!e.repeat) inp.pressed.add(e.code);
      inp.keys.add(e.code);
    });
    this.on(window, 'keyup', (e: KeyboardEvent) => inp.keys.delete(e.code));
    this.on(window, 'blur', () => {
      inp.reset();
      if (!this.over) this.setPaused(true);
    });
    this.on(this.canvas, 'mousedown', (e: MouseEvent) => {
      if (this.paused || this.over) return;
      if (!this.locked) this.requestLock();
      inp.mouse[e.button] = true;
      inp.mousePressed[e.button] = true;
    });
    this.on(window, 'mouseup', (e: MouseEvent) => (inp.mouse[e.button] = false));
    this.on(window, 'mousemove', (e: MouseEvent) => {
      if (this.paused || this.over) return;
      const mx = clamp(e.movementX || 0, -250, 250);
      const my = clamp(e.movementY || 0, -250, 250);
      inp.mdx += mx;
      inp.mdy += my;
    });
    this.on(this.canvas, 'contextmenu', (e: Event) => e.preventDefault());
    this.on(document, 'pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked && !this.over) this.setPaused(true);
    });
    this.on(window, 'resize', () => this.resize());
  }

  setGrade(g: [number, number, number, number, number, number]) {
    if (!this.gradePass) return;
    this.gradePass.uniforms.lo.value.set(g[0], g[1], g[2]);
    this.gradePass.uniforms.hi.value.set(g[3], g[4], g[5]);
  }

  requestLock() {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* pointer lock unavailable – game still works with free mouse */
    }
  }

  resize() {
    const w = this.opts.mount.clientWidth || window.innerWidth;
    const h = this.opts.mount.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.overlayCam.aspect = w / h;
    this.overlayCam.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
      const pr = this.renderer.getPixelRatio();
      this.gradePass?.uniforms.res.value.set(w * pr, h * pr);
    }
  }

  start() {
    sfx.init();
    this.last = performance.now();
    this.requestLock();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      let dt = (now - this.last) / 1000;
      this.last = now;
      dt = Math.min(dt, 0.05);
      if (this.manual) return;
      if (!this.paused) this.step(dt);
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  step(dt: number) {
    this.time += dt;
    this.hud.time = this.time;
    if (!this.over || this.pending) this.mode?.update(dt);
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt;
      this.camera.position.x += rand(-s, s) * 0.12;
      this.camera.position.y += rand(-s, s) * 0.12;
      this.camera.rotation.z += rand(-s, s) * 0.012;
      this.camera.rotation.x += rand(-s, s) * 0.008;
      this.shakeAmt *= Math.exp(-6 * dt);
    }
    this.fx.update(dt, this.camera, this.height);
    this.hud.flash = Math.max(0, this.hud.flash - dt * 1.6);
    const h = this.hud;
    if (h.subtitle && h.subtitle.until < this.time) h.subtitle = null;
    if (h.banner && h.banner.until < this.time) h.banner = null;
    if (h.feed.length && h.feed[0].t < this.time - 5) h.feed.shift();
    while (h.dmg.length && h.dmg[0].t < this.time - 1.2) h.dmg.shift();
    this.input.endFrame();
    if (this.pending) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        const r = this.pending;
        this.pending = null;
        if (this.locked) document.exitPointerLock();
        this.opts.onEnd(r);
      }
    }
  }

  render() {
    if (this.gradePass) this.gradePass.uniforms.time.value = this.time % 10;
    if (this.composer) this.composer.render();
    else {
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
      this.renderer.clearDepth();
      this.renderer.render(this.overlayScene, this.overlayCam);
    }
  }

  setPaused(p: boolean) {
    if (this.over || this.paused === p) return;
    this.paused = p;
    this.input.reset();
    this.opts.onPause(p);
  }

  resume() {
    this.setPaused(false);
    this.requestLock();
  }

  shake(a: number) {
    this.shakeAmt = Math.min(2.5, Math.max(this.shakeAmt, a));
  }

  say(who: string, text: string, dur = 4.5) {
    this.hud.subtitle = { who, text, until: this.time + dur };
    sfx.radio();
  }

  banner(title: string, sub: string, dur = 3.5) {
    this.hud.banner = { title, sub, until: this.time + dur };
  }

  feed(text: string, kind = 'kill') {
    this.hud.feed.push({ id: feedId++, text, t: this.time, kind });
    if (this.hud.feed.length > 5) this.hud.feed.shift();
  }

  setObjective(text: string, detail = '') {
    if (this.hud.objective !== text) sfx.objective();
    this.hud.objective = text;
    this.hud.objDetail = detail;
  }

  hurtFrom(sx: number, sz: number, px: number, pz: number, yaw: number) {
    const a = Math.atan2(sx - px, -(sz - pz));
    this.hud.dmg.push({ ang: a + yaw, t: this.time });
    if (this.hud.dmg.length > 6) this.hud.dmg.shift();
    this.hud.flash = Math.min(1, this.hud.flash + 0.45);
  }

  /** Project a world position to a HUD marker (0..1 screen coords). */
  mark(pos: THREE.Vector3, label: string, kind: Marker['kind'], from?: THREE.Vector3): Marker {
    const v = this.tmpV.copy(pos).project(this.camera);
    let x = v.x * 0.5 + 0.5;
    let y = -v.y * 0.5 + 0.5;
    let edge = false;
    if (v.z > 1) {
      x = 1 - x;
      y = 1 - y;
      const dx = x - 0.5;
      const dy = y - 0.5;
      const m = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
      x = 0.5 + (dx / m) * 0.5;
      y = 0.5 + (dy / m) * 0.5;
      edge = true;
    }
    if (x < 0.04 || x > 0.96 || y < 0.08 || y > 0.9) edge = true;
    x = clamp(x, 0.04, 0.96);
    y = clamp(y, 0.08, 0.9);
    const m: Marker = { x, y, label, kind, edge, dist: pos.distanceTo(from ?? this.camera.position) };
    this.hud.markers.push(m);
    return m;
  }

  setFilter(css: string) {
    this.canvas.style.filter = css;
  }

  finish(win: boolean, reason: string, delay = 2.5) {
    if (this.over) return;
    this.over = true;
    this.hud.dead = !win;
    const h = this.hud;
    this.pending = { win, reason, kills: h.kills, shots: h.shots, hits: h.hits, headshots: h.headshots, time: this.time, score: Math.round(h.score), hp: Math.max(0, h.hp / h.hpMax) };
    this.endTimer = delay;
    if (win) this.banner('MISSION COMPLETE', reason, delay + 1);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.mode?.dispose?.();
    this.cleanup.forEach((f) => f());
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    });
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
