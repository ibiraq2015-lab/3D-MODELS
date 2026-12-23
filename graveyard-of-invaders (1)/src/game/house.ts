import * as THREE from 'three';
import { Batch, type Colliders, type Game, rand } from './core';
import { floatGeo, prop } from './library';
import { std } from './models';
import { concreteTex, sandTex } from './tex';

/** Enterable two-storey-high town house: living room, kitchen, bedroom, two doors, open windows and roof stairs. */

const H = 3.05;
const T = 0.26;

interface Hole {
  at: number;
  w: number;
  y0: number;
  y1: number;
}

let mats: Record<'plaster' | 'inner' | 'dado' | 'floor' | 'slab' | 'wood' | 'frame' | 'cushion' | 'cloth' | 'brass', THREE.MeshStandardMaterial> | null = null;
function materials() {
  if (mats) return mats;
  const stripes = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#7c1f22';
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = ['#1f2a44', '#d9c08a', '#3d1012', '#b98436'][i % 4];
      x.fillRect(0, i * 16 + 3, 128, i % 2 ? 3 : 7);
      x.fillStyle = '#e6d6ae';
      for (let k = 0; k < 8; k++) {
        x.save();
        x.translate(k * 16 + 8, i * 16 + 12);
        x.rotate(Math.PI / 4);
        x.fillRect(-2, -2, 4, 4);
        x.restore();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const m = (map: THREE.Texture, color = 0xffffff) => new THREE.MeshStandardMaterial({ map, color, roughness: 0.95 });
  mats = {
    plaster: m(sandTex(0xb5a687, 'plasterA')),
    inner: m(sandTex(0xd2cdb8, 'plasterB')),
    dado: m(sandTex(0x7f9c98, 'plasterC')),
    floor: m(concreteTex(0xa89c86)),
    slab: m(concreteTex(0x9b9384)),
    wood: std(0x5a3d25, 0.75, 0.02),
    frame: std(0x3d6a70, 0.6, 0.15),
    cushion: m(stripes()),
    cloth: std(0xb9ab8c, 0.95, 0, { side: THREE.DoubleSide }),
    brass: std(0xb58a3c, 0.35, 0.8),
  };
  return mats;
}

export interface House {
  x: number;
  z: number;
  /** good standing spots inside, world space */
  spots: THREE.Vector3[];
}

/** Clone a prop into the scene, resting on the floor, and give it a box collider. */
export function placeProp(g: Game, name: string, x: number, y: number, z: number, ry = 0, solid = true, shrink = 0.95): THREE.Object3D | null {
  const src = prop(name);
  if (!src) return null;
  const o = src.clone(true);
  o.position.set(x, y, z);
  o.rotation.y = ry;
  o.traverse((q) => {
    q.castShadow = true;
    q.receiveShadow = true;
  });
  g.scene.add(o);
  o.updateMatrixWorld(true);
  if (solid) {
    const b = new THREE.Box3().setFromObject(o);
    g.col.boxes.push({ minX: b.min.x + 0.03, maxX: b.max.x - 0.03, minY: y, maxY: y + (b.max.y - y) * shrink, minZ: b.min.z + 0.03, maxZ: b.max.z - 0.03 });
  }
  return o;
}

/** Large building: sample its roofline from above and build a matching stack of boxes. */
export function placeBuilding(g: Game, name: string, x: number, z: number, ry: number, scale = 1, cell = 2, snap = 0.5): THREE.Object3D | null {
  const o = placeProp(g, name, x, 0, z, ry, false);
  if (!o) return null;
  o.scale.setScalar(scale);
  o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o);
  const ms: THREE.Mesh[] = [];
  o.traverse((q) => {
    if (!(q as THREE.Mesh).isMesh) return;
    const m = new THREE.Mesh(floatGeo(q as THREE.Mesh), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.updateMatrixWorld();
    ms.push(m);
  });
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const nx = Math.max(1, Math.round((box.max.x - box.min.x) / cell));
  const nz = Math.max(1, Math.round((box.max.z - box.min.z) / cell));
  const cx = (box.max.x - box.min.x) / nx;
  const cz = (box.max.z - box.min.z) / nz;
  for (let j = 0; j < nz; j++) {
    let run = 0;
    let h0 = -1;
    for (let i = 0; i <= nx; i++) {
      let h = -2;
      if (i < nx) {
        ray.set(new THREE.Vector3(box.min.x + (i + 0.5) * cx, box.max.y + 1, box.min.z + (j + 0.5) * cz), down);
        h = ray.intersectObjects(ms, false)[0]?.point.y ?? 0;
        h = Math.round(h / snap) * snap;
      }
      if (h !== h0) {
        if (h0 > 0.2) g.col.add(box.min.x + ((run + i) / 2) * cx, 0, box.min.z + (j + 0.5) * cz, (i - run) * cx, h0, cz);
        run = i;
        h0 = h;
      }
    }
  }
  ms.forEach((m) => m.geometry.dispose());
  return o;
}

/**
 * cx,cz: centre. f: +1 when the street is towards -x, -1 when it is towards +x.
 * Local u runs from the street (-W/2) to the back (+W/2).
 */
export function addHouse(g: Game, b: Batch, cx: number, cz: number, f: 1 | -1, W = 12.4, D = 12.6, ruined = false, night = false): House {
  const M = materials();
  const col: Colliders = g.col;
  const X = (u: number) => cx + f * u;
  const wu = W / 2;
  const wd = D / 2;
  const box = (m: THREE.Material, u0: number, u1: number, y0: number, y1: number, z0: number, z1: number, tile = 2.4, solid = false) => {
    b.box(m, Math.abs(u1 - u0), y1 - y0, z1 - z0, X((u0 + u1) / 2), (y0 + y1) / 2, cz + (z0 + z1) / 2, 0, tile);
    if (solid) col.add(X((u0 + u1) / 2), y0, cz + (z0 + z1) / 2, Math.abs(u1 - u0), y1 - y0, z1 - z0);
  };
  /** one wall with openings. alongZ: wall runs in z at fixed u, otherwise runs in u at fixed z */
  const wall = (alongZ: boolean, at: number, a0: number, a1: number, holes: Hole[], outside: -1 | 0 | 1) => {
    const seg = (s0: number, s1: number, y0: number, y1: number) => {
      if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
      const put = (m: THREE.Material, o0: number, o1: number, ya: number, yb: number, solid: boolean) => (alongZ ? box(m, at + o0, at + o1, ya, yb, s0, s1, 2.4, solid) : box(m, s0, s1, ya, yb, at + o0, at + o1, 2.4, solid));
      if (alongZ) col.add(X(at), y0, cz + (s0 + s1) / 2, T, y1 - y0, s1 - s0);
      else col.add(X((s0 + s1) / 2), y0, cz + at, s1 - s0, y1 - y0, T);
      const h = T / 2;
      const skin = (o0: number, o1: number) => {
        // painted lower band, as in most Iraqi homes
        const k = 1.15;
        if (y0 < k) put(M.dado, o0, o1, y0, Math.min(y1, k), false);
        if (y1 > k) put(M.inner, o0, o1, Math.max(y0, k), y1, false);
      };
      if (outside === 0) {
        skin(-h, 0);
        skin(0, h);
      } else if (outside < 0) {
        put(M.plaster, -h, 0, y0, y1, false);
        skin(0, h);
      } else {
        put(M.plaster, 0, h, y0, y1, false);
        skin(-h, 0);
      }
    };
    let s = a0;
    for (const o of [...holes].sort((p, q) => p.at - q.at)) {
      const l = o.at - o.w / 2;
      const r = o.at + o.w / 2;
      seg(s, l, 0, H);
      seg(l, r, 0, o.y0);
      seg(l, r, o.y1, H);
      // frame
      const fr = (p0: number, p1: number, y0: number, y1: number) => (alongZ ? box(M.frame, at - T / 2 - 0.02, at + T / 2 + 0.02, y0, y1, p0, p1, 0) : box(M.frame, p0, p1, y0, y1, at - T / 2 - 0.02, at + T / 2 + 0.02, 0));
      fr(l, l + 0.07, o.y0, o.y1);
      fr(r - 0.07, r, o.y0, o.y1);
      fr(l, r, o.y1 - 0.07, o.y1);
      if (o.y0 > 0.1) fr(l - 0.08, r + 0.08, o.y0 - 0.06, o.y0);
      if (o.y0 > 0.1 && !ruined) {
        // simple iron bars, wide enough to shoot through
        for (let k = 1; k < 4; k++) {
          const p = l + (k * o.w) / 4;
          if (alongZ) box(M.brass, at - 0.012, at + 0.012, o.y0, o.y1, p - 0.012, p + 0.012, 0);
          else box(M.brass, p - 0.012, p + 0.012, o.y0, o.y1, at - 0.012, at + 0.012, 0);
        }
      }
      s = r;
    }
    seg(s, a1, 0, H);
  };
  const door = (at: number, w = 1.3): Hole => ({ at, w, y0: 0, y1: 2.25 });
  const win = (at: number, w = 1.5): Hole => ({ at, w, y0: 0.95, y1: 2.1 });
  const mid = 0.7;

  wall(true, -wu, -wd, wd, [door(-1.9), win(-4.6, 1.4), win(1.6, 1.7)], -1);
  wall(true, wu, -wd, wd, [door(3.6), win(-3.2)], 1);
  wall(false, -wd, -wu + T / 2, wu - T / 2, [win(-3.2), win(3.8)], -1);
  wall(false, wd, -wu + T / 2, wu - T / 2, [win(4.2)], 1);
  wall(true, mid, -wd + T / 2, wd - T / 2, [door(-3.4, 1.25), door(2.2, 1.25)], 0);
  wall(false, 0, mid + T / 2, wu - T / 2, [door(4.4, 1.2)], 0);

  // floor
  b.box(M.floor, W + 0.5, 0.06, D + 0.5, cx, 0.03, cz, 0, 2.2);
  box(M.slab, -wu - 1.1, -wu - 0.1, 0, 0.12, -2.9, -0.9, 2);

  // stairs along the +z wall of the living room, up to the roof
  const s0 = -5.0;
  const run = 0.33;
  const n = 11;
  const sz0 = wd - T / 2 - 1.15;
  const sz1 = wd - T / 2;
  const top = H + 0.25;
  for (let i = 0; i < n; i++) {
    const y = ((i + 1) * top) / n;
    box(M.slab, s0 + i * run, s0 + (i + 1) * run, 0, y, sz0, sz1, 1.6, true);
  }
  const hole0 = s0 + 0.5;
  const hole1 = s0 + n * run;
  // roof slab in four pieces around the stairwell
  box(M.slab, -wu, wu, H, top, -wd, sz0 - 0.05, 3, true);
  box(M.slab, -wu, hole0, H, top, sz0 - 0.05, wd, 3, true);
  box(M.slab, hole1, wu, H, top, sz0 - 0.05, wd, 3, true);
  // parapet with a gap broken out when ruined
  const ph = 0.95;
  const par = (alongZ: boolean, at: number, a0: number, a1: number) => (alongZ ? box(M.plaster, at - 0.1, at + 0.1, top, top + ph, a0, a1, 2.4, true) : box(M.plaster, a0, a1, top, top + ph, at - 0.1, at + 0.1, 2.4, true));
  if (ruined) {
    par(true, -wu + 0.1, -wd, -1.2);
    par(true, -wu + 0.1, 1.4, wd);
  } else par(true, -wu + 0.1, -wd, wd);
  par(true, wu - 0.1, -wd, wd);
  par(false, -wd + 0.1, -wu, wu);
  par(false, wd - 0.1, -wu, wu);
  b.add(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 16), std(0xb9b5aa, 0.5, 0.35), X(4.6), top + 0.9, cz - 4.4);
  col.add(X(4.6), top, cz - 4.4, 1.2, 1.5, 1.2);

  // ── living room: floor cushions round a carpet and a low table
  const cush = (u: number, z: number, w: number, d: number, back: 'z' | 'u') => {
    box(M.cushion, u - w / 2, u + w / 2, 0.06, 0.26, z - d / 2, z + d / 2, 0.7);
    if (back === 'z') box(M.cushion, u - w / 2, u + w / 2, 0.26, 0.68, z - d / 2 - 0.02, z - d / 2 + 0.2, 0.7);
    else box(M.cushion, u + w / 2 - 0.2, u + w / 2 + 0.02, 0.26, 0.68, z - d / 2, z + d / 2, 0.7);
  };
  cush(-2.4, -wd + 0.62, 4.6, 0.8, 'z');
  cush(mid - 0.62, -0.7, 0.8, 3.2, 'u');
  if (!placeProp(g, 'carpet', X(-2.6), 0.065, cz - 2.6, Math.PI / 2, false)) box(M.cushion, -4, -1.2, 0.06, 0.07, -3.5, -1.6, 0.9);
  box(M.wood, -3.1, -2.0, 0.34, 0.4, -3.0, -2.3, 0);
  for (const [u, z] of [[-3.0, -2.9], [-2.1, -2.9], [-3.0, -2.4], [-2.1, -2.4]]) box(M.wood, u - 0.03, u + 0.03, 0.06, 0.34, z - 0.03, z + 0.03, 0);
  // brass tea tray and glasses
  b.add(new THREE.CylinderGeometry(0.2, 0.18, 0.02, 20), M.brass, X(-2.55), 0.41, cz - 2.65);
  b.add(new THREE.SphereGeometry(0.075, 12, 9), M.brass, X(-2.55), 0.49, cz - 2.65);
  for (const a of [0.6, 2.4, 4.4]) b.add(new THREE.CylinderGeometry(0.02, 0.016, 0.06, 8), std(0x9a4a1c, 0.15, 0.1), X(-2.55) + Math.cos(a) * 0.13, 0.45, cz - 2.65 + Math.sin(a) * 0.13);

  // ── kitchen (rear, +z): the cabinet run is modelled facing +z
  const kz = wd - T / 2;
  if (placeProp(g, 'kitchen', X((mid + wu) / 2 - 0.35), 0.06, cz + kz - 0.62, Math.PI, true, 0.45)) {
    placeProp(g, 'fridge', X(wu - 0.62), 0.06, cz + kz - 2.1 + 0.2, f > 0 ? -Math.PI / 2 : Math.PI / 2, true);
  }
  if (Math.random() < 0.5) placeProp(g, 'counter', X(4.9), 0.06, cz + 1.05, 0, true);
  // table and two chairs
  const tb = (u: number, z: number, w: number, d: number, h: number) => {
    box(M.wood, u - w / 2, u + w / 2, h - 0.05, h, z - d / 2, z + d / 2, 0);
    for (const a of [-1, 1]) for (const c of [-1, 1]) box(M.wood, u + a * (w / 2 - 0.06) - 0.035, u + a * (w / 2 - 0.06) + 0.035, 0.06, h - 0.05, z + c * (d / 2 - 0.06) - 0.035, z + c * (d / 2 - 0.06) + 0.035, 0);
  };
  tb(2.2, 1.1, 1.2, 0.8, 0.78);
  col.add(X(2.2), 0, cz + 1.1, 1.2, 0.78, 0.8);
  tb(1.35, 1.1, 0.42, 0.42, 0.48);
  box(M.wood, 1.14, 1.19, 0.48, 0.98, 0.89, 1.31, 0);

  // ── bedroom (rear, -z)
  placeProp(g, 'bed', X(wu - 1.0), 0.06, cz - wd + 1.35, 0, true);
  placeProp(g, 'bed', X(2.0), 0.06, cz - wd + 1.35, 0, true);
  placeProp(g, 'chest', X(3.75), 0.06, cz - wd + 0.5, Math.PI / 2, true);
  placeProp(g, 'carpet', X(3.7), 0.065, cz - 2.2, 0, false);
  // wardrobe, tall enough to hide behind
  box(M.wood, wu - 0.85, wu - 0.18, 0.06, 2.05, -1.75, -0.4, 0, true);
  box(M.brass, wu - 0.88, wu - 0.85, 1.0, 1.15, -1.1, -1.06, 0);

  // curtains pushed aside at the front window
  for (const z of [0.6, 2.35]) b.add(new THREE.PlaneGeometry(0.34, 1.5, 6, 1), M.cloth, X(-wu + T / 2 + 0.07), 1.55, cz + z, 0, Math.PI / 2, 0);

  // ceiling lamp
  b.add(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), std(0x111111, 0.8, 0.1), X(-2.6), H - 0.25, cz - 1.2);
  b.add(new THREE.SphereGeometry(0.07, 12, 9), std(0xfff0c8, 0.5, 0, { emissive: 0xffc46a, emissiveIntensity: night ? 5 : 1.6 }), X(-2.6), H - 0.55, cz - 1.2);

  if (ruined) for (let i = 0; i < 9; i++) b.box(M.slab, rand(0.15, 0.5), rand(0.08, 0.25), rand(0.15, 0.5), X(rand(-5, 0)), 0.12, cz + rand(-4, 3), rand(3), 1, rand(-0.3, 0.3), rand(-0.3, 0.3));

  return {
    x: cx,
    z: cz,
    spots: [new THREE.Vector3(X(-4.6), 0, cz + 1.6), new THREE.Vector3(X(-1.2), 0, cz + 2.9), new THREE.Vector3(X(3.2), 0, cz + 2.7), new THREE.Vector3(X(3.2), 0, cz - 2.4), new THREE.Vector3(X(-4.9), 0, cz - 4.4)],
  };
}

/** Walk-through warehouse: 16 × 30 m, open at both ends, with racks and crates to fight around. */
export function addWarehouse(g: Game, b: Batch, cx: number, cz: number): THREE.Vector3[] | null {
  const o = placeProp(g, 'warehouse', cx, 0, cz, 0, false);
  if (!o) return null;
  const M = materials();
  const c = g.col;
  const HW = 8;
  const HD = 14.75;
  for (const s of [-1, 1]) {
    c.add(cx + s * HW, 0, cz, 0.35, 4.2, HD * 2);
    for (const e of [-1, 1]) c.add(cx + s * 6.3, 0, cz + e * HD, 3.4, 5.2, 0.35);
    c.add(cx, 4.1, cz + s * HD, 9.2, 1.6, 0.35);
    c.add(cx + s * 5.6, 4.0, cz, 4.8, 0.3, HD * 2);
  }
  c.add(cx, 5.0, cz, 6.6, 0.4, HD * 2);
  b.box(M.floor, HW * 2 + 0.3, 0.05, HD * 2 + 0.6, cx, 0.03, cz, 0, 3);
  const steel = std(0x4a5a66, 0.55, 0.5);
  const orange = std(0xa8552a, 0.6, 0.35);
  const wood = std(0x8a6a42, 0.9, 0);
  const olive = std(0x4b5636, 0.85, 0.05);
  const card = std(0x9c7c52, 0.95, 0);
  const crate = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material, solid = true) => {
    b.box(m, w, h, d, cx + x, y + h / 2, cz + z);
    for (const e of [-1, 1]) {
      b.box(wood, w + 0.03, 0.07, 0.07, cx + x, y + 0.08, cz + z + (e * d) / 2);
      b.box(wood, w + 0.03, 0.07, 0.07, cx + x, y + h - 0.08, cz + z + (e * d) / 2);
      b.box(wood, 0.07, h, 0.07, cx + x + (e * w) / 2, y + h / 2, cz + z + d / 2);
    }
    if (solid) c.add(cx + x, y, cz + z, w, h, d);
  };
  // pallet racking along the walls
  for (const s of [-1, 1]) for (const z of [-9.4, -3.4, 5.6]) {
    const x = s * 6.75;
    for (const dz of [-2.4, 0, 2.4]) for (const dx of [-0.5, 0.5]) b.box(steel, 0.08, 3.1, 0.08, cx + x + dx, 1.55, cz + z + dz);
    for (const y of [0.3, 1.5, 2.7]) {
      for (const dx of [-0.5, 0.5]) b.box(orange, 0.06, 0.11, 4.9, cx + x + dx, y, cz + z);
      b.box(wood, 1.05, 0.04, 4.8, cx + x, y + 0.08, cz + z);
      for (let k = 0; k < 4; k++) if (Math.random() < 0.78) b.box(Math.random() < 0.5 ? card : olive, rand(0.6, 0.9), rand(0.4, 0.85), rand(0.7, 1), cx + x, y + 0.1 + 0.35, cz + z - 1.8 + k * 1.2, rand(-0.1, 0.1));
    }
    c.add(cx + x, 0, cz + z, 1.1, 2.9, 4.95);
  }
  // cover down the middle
  crate(-2.2, 0.05, -9.5, 1.7, 1.15, 1.3, olive);
  crate(-2.3, 1.2, -9.5, 1.1, 0.7, 1.0, card);
  crate(2.6, 0.05, -5.6, 1.4, 1.1, 1.9, wood);
  crate(-3.1, 0.05, -1.4, 2.0, 1.25, 1.2, olive);
  crate(1.4, 0.05, 2.2, 1.6, 1.1, 1.3, card);
  crate(3.2, 0.05, 2.4, 1.2, 2.1, 1.3, olive);
  crate(-2.6, 0.05, 6.8, 1.5, 1.15, 1.8, wood);
  crate(2.4, 0.05, 10.2, 1.9, 1.15, 1.2, olive);
  for (const [x, z] of [[4.4, -11.6], [4.9, -11.2], [-4.6, 11.4], [-4.2, 11.9], [-4.9, 12.1]]) {
    b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 18), Math.random() < 0.5 ? orange : steel, cx + x, 0.5, cz + z);
    c.add(cx + x, 0, cz + z, 0.55, 0.92, 0.55);
  }
  return [[-4.6, -7], [4.5, -2.6], [-1, 0.6], [4.4, 6.4], [-4.7, 3.4], [0.4, 9.2], [0, -12]].map(([x, z]) => new THREE.Vector3(cx + x, 0, cz + z));
}
