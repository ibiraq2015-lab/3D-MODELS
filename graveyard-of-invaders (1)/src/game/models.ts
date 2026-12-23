import * as THREE from 'three';
import { metalTex } from './tex';
import { prop } from './library';
import { buildAbrams } from './armour';
import type { Batch } from './core';

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function std(color: number, rough = 0.85, metal = 0.05, extra?: Partial<THREE.MeshStandardMaterialParameters>, key?: string): THREE.MeshStandardMaterial {
  const k = key ?? `${color}_${rough}_${metal}_${extra ? JSON.stringify(Object.keys(extra)) + (extra.emissive ?? '') + (extra.emissiveIntensity ?? '') : ''}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    matCache.set(k, m);
  }
  return m;
}

const boxG = new THREE.BoxGeometry(1, 1, 1);
const cylG = new THREE.CylinderGeometry(1, 1, 1, 18);
const cyl6 = new THREE.CylinderGeometry(1, 1, 1, 18);
const sphG = new THREE.SphereGeometry(1, 20, 14);
const hemiG = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const coneG = new THREE.ConeGeometry(1, 1, 18);

function add(p: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  p.add(m);
  return m;
}

/* ───────────────────────── Aircraft ───────────────────────── */

function wing(pts: [number, number][], thick: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

export interface Jet {
  g: THREE.Group;
  glow: THREE.Mesh[];
}

export type JetKind = 'f15' | 'mig25' | 'f16' | 'a10' | 'f117' | 'mig29';

interface JetSpec {
  color: number;
  camo?: number;
  len: number;
  rad: number;
  wide: number;
  span: number;
  sweep: number;
  rootChord: number;
  tipChord: number;
  wingZ: number;
  tails: 1 | 2;
  engines: 1 | 2;
  nose: number;
  tailH: number;
}

const JETS: Record<string, JetSpec> = {
  f15: { color: 0x4b5057, len: 13, rad: 0.95, wide: 1.5, span: 13, sweep: 4.2, rootChord: 5.4, tipChord: 1.6, wingZ: -1.5, tails: 2, engines: 2, nose: 5, tailH: 2.8 },
  mig25: { color: 0xa39069, camo: 0x6d6a45, len: 15, rad: 1.05, wide: 1.7, span: 13.5, sweep: 4.8, rootChord: 5.8, tipChord: 2.2, wingZ: -1, tails: 2, engines: 2, nose: 6, tailH: 3.1 },
  mig29: { color: 0x9a8c6c, camo: 0x5f6b4a, len: 12, rad: 0.85, wide: 1.6, span: 11, sweep: 3.6, rootChord: 4.8, tipChord: 1.4, wingZ: -1, tails: 2, engines: 2, nose: 4.6, tailH: 2.6 },
  f16: { color: 0x7b828b, camo: 0x5a6068, len: 10.5, rad: 0.8, wide: 1.0, span: 9.4, sweep: 3.4, rootChord: 4.6, tipChord: 1.2, wingZ: -0.8, tails: 1, engines: 1, nose: 4.2, tailH: 3 },
};

export function buildJet(kind: JetKind): Jet {
  const g = new THREE.Group();
  const glow: THREE.Mesh[] = [];
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.5), fog: false });
  const real = kind === 'f15' ? prop('jet_f15') : undefined;
  if (real) {
    g.add(real.clone(true));
    g.traverse((o) => (o.castShadow = true));
    for (const x of [-0.62, 0.62]) {
      const gl = add(g, cylG, glowMat, x, 0.02, 7.75, 0.42, 0.06, 0.42, Math.PI / 2, 0, 0);
      gl.castShadow = false;
      glow.push(gl);
    }
    return { g, glow };
  }
  const canopy = std(0x1b2a3a, 0.15, 0.6, { emissive: 0x0a1622, emissiveIntensity: 0.6 });
  const dark = std(0x1d1f22, 0.6, 0.5);

  if (kind === 'f117') {
    const black = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.55, metalness: 0.3, flatShading: true, side: THREE.DoubleSide });
    const N = [0, 0, -9.5], L = [-6.6, 0, 5.2], R = [6.6, 0, 5.2], T = [0, 0, 3.6], A = [0, 1.55, -1.6], A2 = [0, 1.0, 2.2], B = [0, -0.5, 0];
    const tris = [N, L, A, N, A, R, A, L, A2, A, A2, R, L, T, A2, A2, T, R, N, B, L, N, R, B, B, T, L, B, R, T];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, black);
    body.castShadow = true;
    g.add(body);
    const fin = wing([[0, 0], [2.4, 2.2], [2.4, 3.2], [0, 2]], 0.1);
    const f1 = new THREE.Mesh(fin, black);
    f1.position.set(-0.3, 0.6, 3);
    f1.rotation.z = Math.PI / 2 + 0.75;
    const f2 = new THREE.Mesh(fin, black);
    f2.position.set(0.3, 0.6, 3);
    f2.rotation.z = Math.PI / 2 - 0.75;
    g.add(f1, f2);
    add(g, boxG, std(0x3a2d14, 0.2, 0.7, { emissive: 0x4a3510, emissiveIntensity: 0.5 }), 0, 1.05, -2.6, 0.9, 0.5, 1.8, 0.25, 0, 0);
    const gl = add(g, boxG, glowMat, 0, 0.25, 4.1, 2.4, 0.12, 0.3);
    gl.castShadow = false;
    glow.push(gl);
    return { g, glow };
  }

  if (kind === 'a10') {
    const body = std(0x5b6269, 0.8, 0.2, { map: metalTex(0x5b6269) }, 'a10body');
    const side = new THREE.MeshStandardMaterial({ color: 0x5b6269, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide });
    add(g, cylG, body, 0, 0, 0, 0.85, 11, 0.95, Math.PI / 2, 0, 0);
    add(g, coneG, body, 0, 0, -7, 0.85, 3, 0.95, -Math.PI / 2, 0, 0);
    add(g, coneG, body, 0, 0.1, 7, 0.85, 3, 0.9, Math.PI / 2, 0, 0);
    add(g, cylG, dark, 0, -0.5, -8.3, 0.16, 1.4, 0.16, Math.PI / 2, 0, 0);
    add(g, sphG, canopy, 0, 0.75, -4, 0.55, 0.55, 1.5);
    const w = wing([[0, -1.6], [8.6, -1.2], [8.6, 0.7], [0, 1.5]], 0.28);
    const wr = new THREE.Mesh(w, side);
    wr.position.set(0, -0.4, -0.6);
    const wl = wr.clone();
    wl.scale.x = -1;
    g.add(wr, wl);
    const st = wing([[0, -0.9], [2.9, -0.8], [2.9, 0.6], [0, 0.9]], 0.16);
    const sr = new THREE.Mesh(st, side);
    sr.position.set(0, 0.1, 7.4);
    const sl = sr.clone();
    sl.scale.x = -1;
    g.add(sr, sl);
    for (const sx of [-1, 1]) {
      add(g, boxG, body, sx * 2.9, 1.0, 7.6, 0.14, 2.0, 1.7);
      add(g, cylG, body, sx * 1.55, 1.25, 3.4, 0.75, 3.2, 0.75, Math.PI / 2, 0, 0);
      add(g, cylG, dark, sx * 1.55, 1.25, 1.75, 0.66, 0.2, 0.66, Math.PI / 2, 0, 0);
      const gl = add(g, cylG, glowMat, sx * 1.55, 1.25, 5.05, 0.45, 0.1, 0.45, Math.PI / 2, 0, 0);
      gl.castShadow = false;
      glow.push(gl);
      for (const px of [3, 5, 6.8]) add(g, cylG, dark, sx * px, -0.75, -0.4, 0.13, 2.2, 0.13, Math.PI / 2, 0, 0);
    }
    return { g, glow };
  }

  const s = JETS[kind];
  const body = std(s.color, 0.7, 0.3, { map: metalTex(s.color, s.camo) }, 'jet' + kind);
  const side = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide, map: metalTex(s.color, s.camo) });
  const half = s.len / 2;
  {
    const L = s.len + s.nose;
    const prof: [number, number][] = [[0.62, 0], [0.86, 0.08], [1, 0.22], [1, 0.52], [0.93, 0.62], [0.78, 0.72], [0.6, 0.81], [0.4, 0.895], [0.2, 0.96], [0.07, 0.99], [0.001, 1]];
    const lg = new THREE.LatheGeometry(prof.map(([r, t]) => new THREE.Vector2(r, t * L)), 28);
    lg.rotateX(-Math.PI / 2);
    const f = add(g, lg, body, 0, 0, half, s.rad * s.wide, s.rad, 1);
    f.receiveShadow = true;
    // intake shoulders blending into the wing roots
    for (const sx of [-1, 1]) add(g, sphG, body, sx * s.rad * s.wide * 0.72, -0.08, 0.6, s.rad * 0.72, s.rad * 0.74, s.len * 0.42);
    add(g, cylG, dark, 0, 0, -half - s.nose - 0.5, 0.03, 1.3, 0.03, Math.PI / 2, 0, 0);
  }
  add(g, sphG, canopy, 0, s.rad * 0.72, -half + 0.6, 0.55, 0.55, kind === 'f15' ? 2.6 : 1.9);
  add(g, boxG, body, 0, s.rad * 0.5, 0.5, s.rad * 1.2, s.rad * 0.7, s.len * 0.7);
  const w = wing([[s.rad * 0.6, 0], [s.span / 2, s.sweep], [s.span / 2, s.sweep + s.tipChord], [s.rad * 0.6, s.rootChord]], 0.2);
  const wr = new THREE.Mesh(w, side);
  wr.position.set(0, 0, s.wingZ - 1);
  wr.castShadow = true;
  const wl = wr.clone();
  wl.scale.x = -1;
  g.add(wr, wl);
  const st = wing([[s.rad * 0.5, 0], [s.span * 0.3, 1.9], [s.span * 0.3, 3.0], [s.rad * 0.5, 2.6]], 0.14);
  const sr = new THREE.Mesh(st, side);
  sr.position.set(0, 0, half - 2.6);
  const sl = sr.clone();
  sl.scale.x = -1;
  g.add(sr, sl);
  const fin = wing([[0, 0], [s.tailH, 2.0], [s.tailH, 3.1], [0, 3.2]], 0.14);
  if (s.tails === 2) {
    for (const sx of [-1, 1]) {
      const f = new THREE.Mesh(fin, side);
      f.position.set(sx * s.rad * s.wide * 0.72, s.rad * 0.6, half - 3.6);
      f.rotation.z = Math.PI / 2 - sx * (kind === 'f15' ? 0 : 0.12);
      f.castShadow = true;
      g.add(f);
    }
  } else {
    const f = new THREE.Mesh(fin, side);
    f.position.set(0, s.rad * 0.7, half - 3.6);
    f.rotation.z = Math.PI / 2;
    g.add(f);
  }
  const ex = s.engines === 2 ? [-s.rad * s.wide * 0.48, s.rad * s.wide * 0.48] : [0];
  for (const x of ex) {
    add(g, cylG, dark, x, 0, half + 0.5, s.rad * 0.62, 1.2, s.rad * 0.62, Math.PI / 2, 0, 0);
    const gl = add(g, cylG, glowMat, x, 0, half + 1.12, s.rad * 0.5, 0.06, s.rad * 0.5, Math.PI / 2, 0, 0);
    gl.castShadow = false;
    glow.push(gl);
  }
  if (s.engines === 2) for (const sx of [-1, 1]) add(g, boxG, dark, sx * s.rad * s.wide * 0.92, -0.1, -half + 3.4, 0.5, s.rad * 1.1, 2.4);
  else add(g, boxG, dark, 0, -s.rad * 0.9, -half + 2.6, 1.1, 0.5, 2.2);
  for (const sx of [-1, 1]) {
    add(g, cylG, std(0xd8d8d0, 0.5, 0.3), sx * s.span * 0.3, -0.35, s.wingZ + 2, 0.11, 2.6, 0.11, Math.PI / 2, 0, 0);
    add(g, cylG, std(0x596250, 0.6, 0.3), sx * s.span * 0.42, -0.3, s.wingZ + 3.1, 0.09, 2.4, 0.09, Math.PI / 2, 0, 0);
  }
  return { g, glow };
}

export interface Heli {
  g: THREE.Group;
  rotor: THREE.Group;
  tail: THREE.Group;
}

export function buildHeli(color = 0x4c5340): Heli {
  const g = new THREE.Group();
  const body = std(color, 0.85, 0.15, { map: metalTex(color) }, 'heli' + color);
  const dark = std(0x1c1d1f, 0.6, 0.4);
  const glass = std(0x1b2a3a, 0.15, 0.6, { emissive: 0x0a1622, emissiveIntensity: 0.5 });
  add(g, boxG, body, 0, 0, -0.5, 1.2, 1.6, 6.4);
  add(g, boxG, body, 0, -0.2, -4.4, 1.0, 1.1, 1.6);
  add(g, boxG, glass, 0, 0.55, -3.1, 0.9, 0.8, 1.5, 0.35, 0, 0);
  add(g, boxG, glass, 0, 0.9, -1.7, 0.95, 0.8, 1.5, 0.2, 0, 0);
  add(g, cylG, body, 0, 0.3, 5.4, 0.32, 6.2, 0.32, Math.PI / 2, 0, 0);
  add(g, boxG, body, 0, 1.4, 8.3, 0.14, 2.4, 1.1, -0.5, 0, 0);
  add(g, boxG, body, 0, 0.5, 8.1, 2.8, 0.12, 0.8);
  add(g, boxG, body, 0, 1.3, 0, 1.3, 1.0, 2.6);
  for (const sx of [-1, 1]) {
    add(g, cylG, body, sx * 1.05, 0.9, 0.3, 0.42, 2.4, 0.42, Math.PI / 2, 0, 0);
    add(g, boxG, body, sx * 1.6, -0.1, -0.3, 2.2, 0.14, 1.0);
    add(g, boxG, dark, sx * 1.6, -0.45, -0.3, 0.5, 0.5, 1.5);
    add(g, cylG, dark, sx * 2.5, -0.4, -0.3, 0.2, 1.8, 0.2, Math.PI / 2, 0, 0);
    add(g, cylG, dark, sx * 1.0, -1.25, -1.6, 0.34, 0.24, 0.34, 0, 0, Math.PI / 2);
    add(g, boxG, dark, sx * 0.85, -0.9, -1.6, 0.1, 0.7, 0.14, 0, 0, sx * 0.3);
  }
  add(g, cylG, dark, 0, -1.0, -4.2, 0.07, 1.6, 0.07, Math.PI / 2, 0, 0);
  add(g, cylG, dark, 0, 2.0, 0, 0.12, 0.7, 0.12);
  const rotor = new THREE.Group();
  rotor.position.set(0, 2.35, 0);
  for (let i = 0; i < 4; i++) {
    const b = add(rotor, boxG, dark, 0, 0, 0, 14.6, 0.05, 0.42, 0, (i * Math.PI) / 4, 0);
    if (i > 1) b.visible = false;
  }
  g.add(rotor);
  const tail = new THREE.Group();
  tail.position.set(0.25, 2.1, 8.7);
  add(tail, boxG, dark, 0, 0, 0, 0.05, 2.6, 0.2);
  add(tail, boxG, dark, 0, 0, 0, 0.05, 0.2, 2.6);
  g.add(tail);
  return { g, rotor, tail };
}

export function buildDrone(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xb9b5a6, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide, emissive: 0x30302a, emissiveIntensity: 0.5 });
  const w = wing([[0, -1.6], [1.25, 0.9], [1.25, 1.3], [0, 1.2]], 0.07);
  const wr = new THREE.Mesh(w, body);
  const wl = wr.clone();
  wl.scale.x = -1;
  g.add(wr, wl);
  add(g, cylG, body, 0, 0.02, -0.2, 0.2, 3.0, 0.2, Math.PI / 2, 0, 0);
  add(g, coneG, body, 0, 0.02, -2.0, 0.2, 0.7, 0.2, -Math.PI / 2, 0, 0);
  for (const sx of [-1, 1]) add(g, boxG, body, sx * 1.25, 0.1, 1.05, 0.04, 0.6, 0.5);
  add(g, boxG, std(0x222222, 0.6, 0.3), 0, 0.02, 1.4, 0.9, 0.05, 0.08);
  g.scale.setScalar(scale);
  return g;
}

/* ───────────────────────── Armour ───────────────────────── */

export interface Tank {
  g: THREE.Group;
  turret: THREE.Group;
  gun: THREE.Group;
  muzzle: THREE.Object3D;
  mats: THREE.MeshStandardMaterial[];
}

/** Forward = -Z. */
/** Imported hull / turret / gun hierarchy, with its own materials so each vehicle can burn or glow alone. */
function importedTank(kind: string, colorOverride?: number): Tank | null {
  const src = prop(kind);
  const g = src?.clone(true) as THREE.Group | undefined;
  const turret = g?.getObjectByName('turret') as THREE.Group | undefined;
  const gun = g?.getObjectByName('gun') as THREE.Group | undefined;
  const muzzle = g?.getObjectByName('muzzle');
  if (!g || !turret || !gun || !muzzle) return null;
  const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const a = m.material as THREE.MeshStandardMaterial;
    let c = own.get(a);
    if (!c) {
      c = a.clone();
      if (colorOverride !== undefined) {
        c.color.setHex(colorOverride);
        c.map = null;
      }
      own.set(a, c);
    }
    m.material = c;
    m.castShadow = true;
    m.receiveShadow = true;
  });
  return { g, turret, gun, muzzle, mats: [...own.values()] };
}

export function buildTank(kind: 'm1' | 't72' | 'bmp', colorOverride?: number): Tank {
  if (kind === 'm1') return buildAbrams(colorOverride);
  const imp = importedTank(kind, colorOverride);
  if (imp) return imp;
  const g = new THREE.Group();
  const col = colorOverride ?? (kind === 't72' ? 0x8c8259 : 0x7f7a55);
  const body = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, metalness: 0.2, map: metalTex(0xb4b4b4) });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.8, metalness: 0.3 });
  const mats = [body, dark];
  const turret = new THREE.Group();
  const gun = new THREE.Group();
  const muzzle = new THREE.Object3D();
  if (kind === 't72') {
    add(g, boxG, body, 0, 0.95, 0.1, 3.2, 0.65, 6.2);
    add(g, boxG, body, 0, 0.92, -3.2, 3.2, 0.18, 1.5, 0.5, 0, 0);
    for (const sx of [-1, 1]) {
      add(g, boxG, dark, sx * 1.4, 0.45, 0, 0.58, 0.9, 6.8);
      for (let i = 0; i < 6; i++) add(g, cyl6, dark, sx * 1.7, 0.42, -2.6 + i * 1.05, 0.42, 0.1, 0.42, 0, 0, Math.PI / 2);
      add(g, cylG, body, sx * 0.8, 1.35, 3.1, 0.3, 1.2, 0.3, 0, 0, Math.PI / 2);
    }
    add(g, cylG, body, 0, 1.3, 3.5, 0.12, 2.8, 0.12, 0, 0, Math.PI / 2);
    turret.position.set(0, 1.25, -0.3);
    add(turret, hemiG, body, 0, 0, 0, 1.5, 0.85, 1.65);
    add(turret, boxG, dark, 0.5, 0.75, 0.1, 0.5, 0.25, 0.5);
    add(turret, boxG, dark, -0.75, 0.5, -1.1, 0.3, 0.3, 0.3);
    add(turret, boxG, dark, 0.5, 1.0, 0.1, 0.08, 0.1, 1.1);
    gun.position.set(0, 0.35, -1.3);
    add(gun, cylG, body, 0, 0, -2.6, 0.085, 5.2, 0.085, Math.PI / 2, 0, 0);
    add(gun, cylG, body, 0, 0, -3.0, 0.13, 0.9, 0.13, Math.PI / 2, 0, 0);
    muzzle.position.set(0, 0, -5.3);
  } else {
    add(g, boxG, body, 0, 1.0, 0.3, 2.9, 0.9, 6.0);
    add(g, boxG, body, 0, 0.9, -3.0, 2.9, 0.16, 1.9, 0.38, 0, 0);
    for (const sx of [-1, 1]) {
      add(g, boxG, dark, sx * 1.25, 0.4, 0, 0.5, 0.8, 6.4);
      for (let i = 0; i < 6; i++) add(g, cyl6, dark, sx * 1.52, 0.38, -2.5 + i * 1.0, 0.36, 0.08, 0.36, 0, 0, Math.PI / 2);
    }
    turret.position.set(0, 1.45, 0);
    add(turret, cylG, body, 0, 0.25, 0, 0.85, 0.5, 0.85);
    add(turret, boxG, dark, 0.3, 0.6, 0.2, 0.3, 0.2, 0.4);
    gun.position.set(0, 0.25, -0.7);
    add(gun, cylG, dark, 0, 0, -1.4, 0.045, 2.8, 0.045, Math.PI / 2, 0, 0);
    add(gun, boxG, dark, 0, 0.3, -0.3, 0.16, 0.16, 1.2);
    muzzle.position.set(0, 0, -2.9);
  }
  gun.add(muzzle);
  turret.add(gun);
  g.add(turret);
  return { g, turret, gun, muzzle, mats };
}

export function buildPickup(color = 0xd8d2c4): { g: THREE.Group; gun: THREE.Group; muzzle: THREE.Object3D } {
  const g = new THREE.Group();
  const body = std(color, 0.6, 0.3, { map: metalTex(0xc8c8c8) }, 'pickup' + color);
  const dark = std(0x1a1a1a, 0.7, 0.3);
  const glass = std(0x121a22, 0.2, 0.6);
  add(g, boxG, body, 0, 0.75, 0, 1.9, 0.5, 5.0);
  add(g, boxG, body, 0, 1.35, -0.5, 1.8, 0.75, 1.7);
  add(g, boxG, glass, 0, 1.4, -1.38, 1.6, 0.5, 0.06, -0.3, 0, 0);
  add(g, boxG, body, 0, 1.0, -1.9, 1.85, 0.25, 1.2);
  for (const sx of [-1, 1]) {
    add(g, boxG, body, sx * 0.9, 1.15, 1.5, 0.08, 0.4, 2.0);
    for (const z of [-1.6, 1.6]) add(g, cylG, dark, sx * 0.95, 0.42, z, 0.42, 0.3, 0.42, 0, 0, Math.PI / 2);
  }
  add(g, boxG, body, 0, 1.15, 2.46, 1.85, 0.4, 0.08);
  const gun = new THREE.Group();
  gun.position.set(0, 1.9, 1.3);
  add(g, cylG, dark, 0, 1.4, 1.3, 0.06, 1.0, 0.06);
  add(gun, boxG, dark, 0, 0, -0.2, 0.2, 0.22, 0.9);
  add(gun, cylG, dark, 0, 0, -1.2, 0.035, 1.4, 0.035, Math.PI / 2, 0, 0);
  add(gun, boxG, dark, 0, -0.1, 0.5, 0.5, 0.5, 0.06);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -1.9);
  gun.add(muzzle);
  g.add(gun);
  // gunner
  add(g, boxG, std(0x30302c, 0.9, 0), 0, 1.6, 2.0, 0.45, 0.9, 0.3);
  add(g, sphG, std(0x2a2a2a, 0.9, 0), 0, 2.2, 2.0, 0.13, 0.14, 0.13);
  return { g, gun, muzzle };
}

export function buildCram(): { g: THREE.Group; mount: THREE.Group; barrels: THREE.Group } {
  const g = new THREE.Group();
  const tan = std(0xa89a78, 0.8, 0.2);
  const white = std(0xd9d6cc, 0.6, 0.1);
  const dark = std(0x202124, 0.5, 0.6);
  add(g, boxG, tan, 0, 0.5, 0, 4.4, 1.0, 6.4);
  add(g, boxG, dark, 0, 0.2, 0, 4.8, 0.4, 2.0);
  add(g, cylG, tan, 0, 1.3, 0, 1.2, 0.7, 1.2);
  const mount = new THREE.Group();
  mount.position.y = 1.7;
  add(mount, boxG, tan, 0, 0.9, 0.2, 1.7, 1.8, 1.9);
  add(mount, cylG, white, 0, 2.6, 0.2, 0.75, 1.9, 0.75);
  add(mount, sphG, white, 0, 3.55, 0.2, 0.75, 0.75, 0.75);
  add(mount, boxG, dark, 0, 1.0, -1.0, 0.8, 0.8, 0.9);
  const barrels = new THREE.Group();
  barrels.position.set(0, 1.0, -1.4);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(barrels, cylG, dark, Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.9, 0.035, 1.9, 0.035, Math.PI / 2, 0, 0);
  }
  add(barrels, cylG, dark, 0, 0, -1.3, 0.16, 0.12, 0.16, Math.PI / 2, 0, 0);
  mount.add(barrels);
  g.add(mount);
  return { g, mount, barrels };
}

/* ───────────────────────── Static props (batched) ───────────────────────── */

const frondG = (() => {
  const g = new THREE.PlaneGeometry(0.9, 3.4, 1, 3);
  g.translate(0, 1.7, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setZ(i, -Math.pow(y / 3.4, 2) * 1.3);
    p.setX(i, p.getX(i) * (1 - (y / 3.4) * 0.8));
  }
  g.computeVertexNormals();
  return g;
})();
const trunkG = new THREE.CylinderGeometry(0.16, 0.26, 1, 6);
let palmMats: { trunk: THREE.Material; leaf: THREE.Material } | null = null;

export function addPalm(b: Batch, x: number, z: number, h: number, dead = false) {
  if (!palmMats) palmMats = { trunk: std(0x6a5438, 1, 0), leaf: new THREE.MeshStandardMaterial({ color: 0x4d6a2c, roughness: 0.9, side: THREE.DoubleSide }) };
  const lean = (Math.random() - 0.5) * 0.16;
  b.add(trunkG, palmMats.trunk, x, h / 2, z, lean, 0, lean, 1, h, 1);
  if (dead) return;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    b.add(frondG, palmMats.leaf, x + lean * h * 0.5, h - 0.1, z - lean * h * 0.5, 0.75 + Math.random() * 0.7, a, 0, 1, 0.8 + Math.random() * 0.4, 1);
  }
}

/** Burnt-out or parked sedan as static geometry. */
export function addCar(b: Batch, x: number, z: number, ry: number, color: number, burnt = false) {
  const body = std(burnt ? 0x1d1a17 : color, burnt ? 1 : 0.5, burnt ? 0.1 : 0.4);
  const dark = std(0x121212, 0.8, 0.2);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  b.box(body, 1.8, 0.55, 4.3, x, 0.62, z, ry);
  const [cx, cz] = at(0, 0.2);
  b.box(burnt ? body : dark, 1.6, 0.5, 2.1, cx, 1.14, cz, ry);
  for (const [lx, lz] of [[-0.9, -1.4], [0.9, -1.4], [-0.9, 1.4], [0.9, 1.4]]) {
    const [wx, wz] = at(lx, lz);
    b.box(dark, 0.25, 0.62, 0.62, wx, 0.33, wz, ry);
  }
}
