import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metalTex, normalOf } from './tex';

/** Original vehicle models, built from profiles for this game. Forward is -Z. */

type V = [number, number];

class Kit {
  private lists = new Map<string, THREE.BufferGeometry[]>();
  constructor(private o: THREE.Vector3 = new THREE.Vector3()) {}
  private put(m: string, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const n = g.index ? g.toNonIndexed() : g;
    n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z).sub(this.o), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    // box-projected UVs at one tile per 1.6 m
    const p = n.attributes.position;
    const q = n.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const a = Math.abs(q.getX(i));
      const b = Math.abs(q.getY(i));
      const c = Math.abs(q.getZ(i));
      uv[i * 2] = (a > b && a > c ? p.getZ(i) : p.getX(i)) / 1.6;
      uv[i * 2 + 1] = (b > a && b > c ? p.getZ(i) : p.getY(i)) / 1.6;
    }
    n.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!this.lists.has(m)) this.lists.set(m, []);
    this.lists.get(m)!.push(n);
    return this;
  }
  box(m: string, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, r = 0.025) {
    return this.put(m, new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * 0.4, h * 0.4, d * 0.4)), x, y, z, rx, ry, rz);
  }
  /** cylinder along an axis */
  cyl(m: string, r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'z', r2 = r, seg = 20) {
    return this.put(m, new THREE.CylinderGeometry(r2, r, len, seg), x, y, z, axis === 'z' ? -Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
  }
  /** side profile [z,y] extruded across the width */
  side(m: string, pts: V[], w: number, x = 0, bev = 0.02) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, bevelOffset: -bev });
    g.translate(0, 0, -(w - bev * 2) / 2);
    g.rotateY(-Math.PI / 2);
    return this.put(m, g, x);
  }
  /** plan outline [x,z] with separate bottom and top outlines, for sloped turret armour */
  slab(m: string, lo: V[], hi: V[], y0: number, y1: number) {
    const pos: number[] = [];
    const n = lo.length;
    const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = [lo[i][0], y0, lo[i][1]];
      const b = [lo[j][0], y0, lo[j][1]];
      const c = [hi[j][0], y1, hi[j][1]];
      const d = [hi[i][0], y1, hi[i][1]];
      tri(a, b, c);
      tri(a, c, d);
    }
    const mid = (l: V[]) => [l.reduce((s, v) => s + v[0], 0) / n, l.reduce((s, v) => s + v[1], 0) / n];
    const mt = mid(hi);
    const mb = mid(lo);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri([hi[i][0], y1, hi[i][1]], [hi[j][0], y1, hi[j][1]], [mt[0], y1, mt[1]]);
      tri([lo[j][0], y0, lo[j][1]], [lo[i][0], y0, lo[i][1]], [mb[0], y0, mb[1]]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return this.put(m, g);
  }
  build(mats: Record<string, THREE.Material>): THREE.Group {
    const g = new THREE.Group();
    this.lists.forEach((l, k) => {
      const mesh = new THREE.Mesh(mergeGeometries(l, false)!, mats[k]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    });
    return g;
  }
}

function paint(color: number, second?: number) {
  const map = metalTex(color, second);
  return new THREE.MeshStandardMaterial({ map, normalMap: normalOf(map, 0.9), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, metalness: 0.18, side: THREE.DoubleSide });
}
const plain = (c: number, r = 0.8, m = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

function running(k: Kit, wheels: number, z0: number, step: number, r: number, x: number, trackLen: number, trackH: number) {
  for (const s of [-1, 1]) {
    k.side('rubber', [[-trackLen / 2 + 0.5, 0.02], [trackLen / 2 - 0.55, 0.02], [trackLen / 2, trackH * 0.6], [trackLen / 2 - 0.2, trackH], [-trackLen / 2 + 0.2, trackH], [-trackLen / 2, trackH * 0.62]], 0.62, s * x, 0.03);
    for (let i = 0; i < wheels; i++) {
      const z = z0 + i * step;
      k.cyl('rubber', r, 0.16, s * (x + 0.3), r + 0.05, z, 'x');
      k.cyl('paint', r * 0.74, 0.2, s * (x + 0.31), r + 0.05, z, 'x');
      k.cyl('dark', r * 0.2, 0.24, s * (x + 0.32), r + 0.05, z, 'x', r * 0.16, 10);
    }
    for (let i = 0; i < Math.round(trackLen / 0.17); i++) k.box('dark', 0.64, 0.035, 0.1, s * x, 0.02, -trackLen / 2 + 0.55 + i * 0.17 * ((trackLen - 1.1) / trackLen), 0, 0, 0, 0.01);
  }
}

export function buildAbrams(color = 0xb39a6b): { g: THREE.Group; turret: THREE.Group; gun: THREE.Group; muzzle: THREE.Object3D; mats: THREE.MeshStandardMaterial[] } {
  const mats = { paint: paint(color), dark: plain(0x25231f, 0.8, 0.3), rubber: plain(0x1b1a18, 0.95, 0.05), glass: plain(0x203038, 0.12, 0.7), cloth: plain(0x6f6a4a, 0.98, 0) };
  const g = new THREE.Group();
  const h = new Kit();
  // hull: long shallow glacis, flat deck, raised engine compartment
  h.side('paint', [[-3.95, 0.86], [-3.55, 0.42], [3.5, 0.42], [3.9, 0.7], [3.86, 1.42], [1.5, 1.42], [1.3, 1.3], [-1.75, 1.3], [-3.9, 1.0]], 2.18);
  h.side('paint', [[-3.75, 0.98], [-1.75, 1.28], [1.3, 1.28], [1.5, 1.4], [3.72, 1.4], [3.72, 1.12], [-3.7, 0.9]], 3.42, 0, 0.03);
  running(h, 7, -2.62, 0.86, 0.33, 1.42, 7.5, 0.98);
  for (const s of [-1, 1]) {
    // armoured skirts in separate panels
    for (let i = 0; i < 6; i++) h.box('paint', 0.07, 0.6, i < 3 ? 1.08 : 1.12, s * 1.78, 0.93, -3.0 + i * 1.14, 0, 0, 0, 0.02);
    for (let i = 0; i < 6; i++) h.box('dark', 0.03, 0.05, 0.14, s * 1.825, 1.13, -3.0 + i * 1.14);
    h.box('glass', 0.22, 0.13, 0.12, s * 1.25, 1.16, -3.35, 0.1);
    h.box('dark', 0.3, 0.05, 0.26, s * 1.25, 1.07, -3.35);
    h.cyl('dark', 0.05, 0.18, s * 0.75, 0.62, -3.9, 'z');
    h.box('dark', 0.26, 0.16, 0.1, s * 1.35, 1.12, 3.86);
  }
  h.box('dark', 0.95, 0.06, 0.5, 0, 1.23, -2.15, 0.14);
  for (const x of [-0.28, 0, 0.28]) h.box('glass', 0.2, 0.07, 0.07, x, 1.31, -1.9);
  for (let i = 0; i < 9; i++) h.box('dark', 2.5, 0.03, 0.1, 0, 1.425, 1.85 + i * 0.2);
  for (let i = 0; i < 7; i++) h.box('dark', 2.0, 0.045, 0.05, 0, 0.72 + i * 0.09, 3.9);
  g.add(h.build(mats));

  const pivot = new THREE.Vector3(0, 1.44, -0.25);
  const t = new Kit(pivot);
  // turret: wedge cheeks, sloped sides, long bustle
  const lo: V[] = [[-0.62, -2.35], [0.62, -2.35], [1.72, -1.25], [1.72, 1.35], [1.45, 2.55], [-1.45, 2.55], [-1.72, 1.35], [-1.72, -1.25]];
  const hi: V[] = [[-0.55, -1.95], [0.55, -1.95], [1.42, -1.0], [1.45, 1.35], [1.25, 2.45], [-1.25, 2.45], [-1.45, 1.35], [-1.42, -1.0]];
  t.cyl('dark', 1.2, 0.12, 0, 1.46, 0, 'y', 1.2, 32);
  t.slab('paint', lo, hi, 1.52, 2.32);
  t.slab('paint', hi.map(([x, z]) => [x * 0.98, z * 0.985] as V), hi.map(([x, z]) => [x * 0.86, z * 0.88] as V), 2.32, 2.38);
  // gunner's sight housing, commander's station, loader's hatch
  t.box('paint', 0.5, 0.3, 0.62, 0.72, 2.5, -0.98);
  t.box('glass', 0.34, 0.17, 0.03, 0.72, 2.52, -1.3);
  t.cyl('paint', 0.46, 0.16, 0.6, 2.45, 0.15, 'y', 0.42, 24);
  for (let i = 0; i < 6; i++) t.box('glass', 0.17, 0.08, 0.05, 0.6 + Math.sin((i / 6) * 6.28) * 0.42, 2.5, 0.15 + Math.cos((i / 6) * 6.28) * 0.42, 0, (i / 6) * 6.28, 0);
  t.cyl('paint', 0.3, 0.08, 0.6, 2.58, 0.15, 'y', 0.28, 20);
  t.cyl('paint', 0.4, 0.1, -0.62, 2.42, 0.2, 'y', 0.38, 24);
  t.cyl('dark', 0.02, 0.36, -0.62, 2.62, -0.24, 'y');
  t.box('dark', 0.07, 0.1, 0.75, -0.62, 2.82, -0.45);
  t.cyl('dark', 0.014, 0.6, -0.62, 2.83, -1.08, 'z');
  t.box('green' in mats ? 'paint' : 'cloth', 0.13, 0.12, 0.2, -0.75, 2.78, -0.36);
  t.box('dark', 0.09, 0.13, 0.95, 0.6, 2.8, -0.35);
  t.cyl('dark', 0.022, 1.05, 0.6, 2.82, -1.25, 'z');
  // smoke launchers
  for (const s of [-1, 1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) t.cyl('dark', 0.045, 0.2, s * (1.66 + r * 0.02), 1.82 + r * 0.14, -0.55 + i * 0.13, 'x', 0.045, 10);
  // bustle rack with stowage
  for (const y of [1.78, 2.02, 2.24]) t.box('dark', 2.7, 0.025, 0.025, 0, y, 3.05);
  for (const x of [-1.34, -0.67, 0, 0.67, 1.34]) t.box('dark', 0.025, 0.48, 0.025, x, 2.01, 3.05);
  for (const s of [-1, 1]) t.box('dark', 0.025, 0.025, 0.55, s * 1.34, 2.24, 2.78);
  t.cyl('cloth', 0.17, 1.1, -0.6, 1.98, 2.78, 'x').cyl('cloth', 0.15, 0.95, 0.62, 1.94, 2.8, 'x').box('cloth', 0.5, 0.26, 0.3, 0.05, 2.28, 2.8, 0, 0.2, 0, 0.08);
  for (const s of [-1, 1]) t.box('paint', 0.22, 0.34, 1.1, s * 1.72, 1.9, 1.35);
  t.cyl('dark', 0.012, 2.3, -1.15, 3.5, 2.2, 'y', 0.006, 6).cyl('dark', 0.012, 2.0, 1.15, 3.35, 2.2, 'y', 0.006, 6);
  t.cyl('dark', 0.05, 0.42, 0, 2.62, 2.25, 'y');
  const turret = new THREE.Group();
  turret.position.copy(pivot);
  turret.add(...t.build(mats).children);
  const gp = new THREE.Vector3(0, 1.94, -2.45);
  const c = new Kit(gp);
  c.side('paint', [[-2.62, 1.72], [-2.1, 1.62], [-2.0, 2.24], [-2.5, 2.16]], 0.86);
  c.cyl('paint', 0.145, 0.75, 0, 1.94, -2.95, 'z', 0.125);
  c.cyl('paint', 0.095, 4.6, 0, 1.94, -5.1, 'z', 0.082, 24);
  c.cyl('paint', 0.155, 0.95, 0, 1.94, -5.0, 'z', 0.155, 24);
  c.cyl('paint', 0.105, 0.14, 0, 1.94, -7.34, 'z');
  c.cyl('dark', 0.06, 0.02, 0, 1.94, -7.42, 'z');
  c.cyl('dark', 0.022, 0.35, 0.3, 1.98, -2.75, 'z');
  const gun = new THREE.Group();
  gun.position.copy(gp).sub(pivot);
  gun.add(...c.build(mats).children);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -5.0);
  gun.add(muzzle);
  turret.add(gun);
  g.add(turret);
  return { g, turret, gun, muzzle, mats: Object.values(mats) };
}

/** Six-wheel truck with a forty-tube 122 mm rocket launcher. */
export function buildGrad(color = 0x6b6a45, elev = 0.62): THREE.Group {
  const mats = { paint: paint(color, 0x8b7d52), dark: plain(0x23221f, 0.8, 0.3), rubber: plain(0x1a1918, 0.96, 0.02), glass: plain(0x1c2a30, 0.1, 0.7) };
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.box('dark', 0.12, 0.2, 7.0, s * 0.45, 0.95, 0.1);
    for (const z of [-2.55, 1.35, 2.75]) {
      k.cyl('rubber', 0.6, 0.36, s * 1.0, 0.6, z, 'x', 0.6, 26);
      k.cyl('paint', 0.33, 0.39, s * 1.0, 0.6, z, 'x', 0.33, 18);
      k.cyl('dark', 0.1, 0.44, s * 1.0, 0.6, z, 'x', 0.1, 10);
      for (let i = 0; i < 16; i++) k.box('rubber', 0.38, 0.05, 0.1, s * 1.0, 0.6 + Math.sin((i / 16) * 6.283) * 0.6, z + Math.cos((i / 16) * 6.283) * 0.6, -(i / 16) * 6.283 + Math.PI / 2, 0, 0, 0.01);
    }
    k.side('paint', [[-3.35, 1.1], [-3.2, 1.3], [-1.95, 1.3], [-1.75, 1.05], [-1.75, 0.98], [-1.95, 1.2], [-3.2, 1.2], [-3.35, 1.02]], 0.5, s * 0.98);
    k.box('glass', 0.2, 0.2, 0.06, s * 0.78, 1.18, -3.68);
    k.box('paint', 0.3, 0.45, 1.0, s * 0.95, 0.85, -0.35);
    k.box('dark', 0.05, 0.28, 0.2, s * 1.32, 2.15, -2.15);
  }
  // bonnet, grille and cab
  k.side('paint', [[-3.6, 1.05], [-3.6, 1.68], [-2.1, 1.86], [-2.1, 1.05]], 1.25);
  for (let i = 0; i < 7; i++) k.box('dark', 0.07, 0.5, 0.05, -0.45 + i * 0.15, 1.36, -3.62);
  k.box('dark', 2.3, 0.2, 0.18, 0, 0.88, -3.8);
  k.side('paint', [[-2.1, 1.05], [-2.1, 1.86], [-1.85, 2.62], [-0.72, 2.66], [-0.66, 1.05]], 2.2, 0, 0.05);
  k.box('glass', 1.9, 0.62, 0.03, 0, 2.22, -2.0, 0.32);
  k.box('paint', 0.07, 0.66, 0.05, 0, 2.22, -2.02, 0.32);
  for (const s of [-1, 1]) {
    k.box('glass', 0.03, 0.5, 0.72, s * 1.1, 2.2, -1.35);
    k.box('dark', 0.03, 0.05, 0.16, s * 1.12, 1.75, -0.95);
  }
  k.box('paint', 2.1, 0.12, 4.0, 0, 1.18, 1.75);
  k.cyl('rubber', 0.55, 0.3, 0.45, 1.85, -0.3, 'z', 0.55, 24);
  k.cyl('paint', 0.72, 0.3, 0, 1.4, 2.0, 'y', 0.66, 28);
  for (const s of [-1, 1]) k.box('paint', 0.12, 0.75, 1.1, s * 0.72, 1.85, 2.0);
  const g = k.build(mats);
  // launcher pack
  const l = new Kit();
  for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) {
    const x = (c - 4.5) * 0.158;
    const y = r * 0.162;
    l.cyl('paint', 0.071, 3.0, x, y, 0, 'z', 0.071, 14);
    l.cyl('dark', 0.058, 0.02, x, y, -1.505, 'z', 0.058, 12);
  }
  for (const z of [-1.2, -0.2, 0.8]) l.box('paint', 1.66, 0.74, 0.07, 0, 0.243, z);
  l.box('dark', 0.24, 0.24, 0.3, -0.98, 0.1, 0.4);
  const pack = l.build(mats);
  pack.position.set(0, 2.15, 2.1);
  pack.rotation.x = elev;
  g.add(pack);
  return g;
}
