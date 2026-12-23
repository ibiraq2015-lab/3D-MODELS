import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { normalOf, soldierAtlas } from './tex';
import { gunMeta, worldGun, type GunKind } from './guns';

export type ManKind = 'iraqi' | 'desert' | 'cts' | 'recon' | 'insurgent' | 'militia';

export interface SoldierLook {
  /** imported body; falls back to the built-in one if it is not loaded */
  model?: ManKind;
  tint?: number;
  /** Iraqi flag on the left shoulder */
  patch?: boolean;
  uniform: number;
  uniformB?: number;
  vest: number;
  skin: number;
  head: 'helmet' | 'wrap' | 'cap';
  headColor: number;
  gun?: GunKind;
  beard?: boolean;
  check?: boolean;
  /** heavier modern kit: plates, headset, knee pads */
  modern?: boolean;
  launcher?: boolean;
}

export type SegName = 'pelvis' | 'chest' | 'head' | 'uaL' | 'uaR' | 'faL' | 'faR' | 'thL' | 'thR' | 'shL' | 'shR' | 'ftL' | 'ftR';

export interface Pose {
  /** walk cycle phase */
  phase: number;
  speed: number;
  crouch: number;
  /** 0 relaxed carry, 1 aiming */
  aim: number;
  pitch: number;
  lean: number;
}

export interface Soldier {
  g: THREE.Group;
  upper: THREE.Group;
  seg: Record<SegName, THREE.Object3D>;
  skin?: THREE.SkinnedMesh;
  gun: THREE.Mesh;
  gunKind: GunKind;
  muzzle: THREE.Object3D;
  flinch: number;
  pose(p: Pose): void;
}

export const THIGH = 0.43;
export const SHIN = 0.42;
export const UARM = 0.29;
export const FARM = 0.27;

/* ───────────────────────── Geometry helpers ───────────────────────── */

const CELL = { cloth: 0, web: 1, skin: 2, head: 3, boot: 4, black: 5, face: 6, hand: 7 };
type Cell = keyof typeof CELL;

function atlasUV(g0: THREE.BufferGeometry, cell: Cell): THREE.BufferGeometry {
  const g = g0.index ? g0.toNonIndexed() : g0;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const i = CELL[cell];
  const cx = (i % 4) / 4;
  const cy = 1 - (Math.floor(i / 4) + 1) / 4;
  for (let k = 0; k < uv.count; k++) {
    const u = Math.min(0.985, Math.max(0.015, uv.getX(k)));
    const v = Math.min(0.985, Math.max(0.015, uv.getY(k)));
    uv.setXY(k, cx + u / 4, cy + v / 4);
  }
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
  return g;
}

type Ring = [y: number, rx: number, rz: number, cz?: number, cx?: number];
/** Skin a stack of super-ellipse rings. p=2 round, higher = boxier. */
function loft(rings: Ring[], p = 2.3, seg = 18, wrinkle = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = rings.length;
  for (let i = 0; i < n; i++) {
    const [y, rx, rz, cz = 0, cx = 0] = rings[i];
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), -1 / p);
      const w = 1 + (wrinkle && i > 0 && i < n - 1 ? wrinkle * Math.sin(i * 2.4 + Math.sin(a * 2 + i) * 1.8) : 0);
      pos.push(cx + c * k * rx * w, y, cz + s * k * rz * w);
      uv.push(j / seg, i / (n - 1));
    }
  }
  const up = rings[n - 1][0] > rings[0][0];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j;
      const b = a + seg + 1;
      if (up) idx.push(a, b, a + 1, b, b + 1, a + 1);
      else idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // weld the seam normals
  const nn = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    const a = i * (seg + 1);
    const b = a + seg;
    const x = nn.getX(a) + nn.getX(b);
    const y = nn.getY(a) + nn.getY(b);
    const z = nn.getZ(a) + nn.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    nn.setXYZ(a, x / l, y / l, z / l);
    nn.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
function ell(x: number, y: number, z: number, rx: number, ry: number, rz: number, w = 14, h = 10): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  g.computeVertexNormals();
  return g;
}
function rbox(x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0, r = 0.012): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
  g.rotateX(rx);
  g.rotateY(ry);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

const geoCache = new Map<string, Record<SegName, THREE.BufferGeometry>>();

function geometry(l: SoldierLook): Record<SegName, THREE.BufferGeometry> {
  const key = `${l.head}_${!!l.modern}_${!!l.launcher}_${!!l.beard}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const mod = !!l.modern;
  const A = (c: Cell, ...g: THREE.BufferGeometry[]) => g.map((x) => atlasUV(x, c));
  const M = (...l2: THREE.BufferGeometry[][]) => {
    const g = mergeGeometries(l2.flat(), false)!;
    g.userData.shared = true;
    return g;
  };

  /* pelvis: origin at hip centre */
  const pelvis = M(
    A('cloth', loft([[-0.12, 0.1, 0.085], [-0.07, 0.158, 0.115], [0, 0.165, 0.12], [0.06, 0.15, 0.108], [0.12, 0.146, 0.1]], 2.4, 20, 0.02)),
    A('web', loft([[0.055, 0.162, 0.119], [0.057, 0.168, 0.125], [0.095, 0.166, 0.122], [0.097, 0.158, 0.116]], 2.4, 20)),
    A('black', rbox(0, 0.076, 0.124, 0.05, 0.036, 0.014)),
    A('web', rbox(0.165, 0.02, 0.02, 0.05, 0.12, 0.09), rbox(-0.16, 0.03, -0.05, 0.06, 0.1, 0.08), rbox(0.06, 0.04, -0.135, 0.12, 0.1, 0.06)),
    mod ? A('black', rbox(-0.19, -0.1, 0.02, 0.035, 0.15, 0.07, 0.1), rbox(-0.19, -0.02, 0.0, 0.03, 0.06, 0.035)) : A('head', ell(-0.17, 0.0, -0.1, 0.05, 0.07, 0.03)),
  );

  /* chest: origin at waist, shoulders at y .39 */
  const torso: Ring[] = [[-0.02, 0.146, 0.1], [0.06, 0.15, 0.105], [0.14, 0.162, 0.112, 0.004], [0.24, 0.178, 0.122, 0.006], [0.32, 0.182, 0.118], [0.38, 0.165, 0.1, -0.006], [0.42, 0.115, 0.082, -0.01], [0.45, 0.066, 0.064, -0.006]];
  const chestParts: THREE.BufferGeometry[][] = [A('cloth', loft(torso, 2.5, 24, 0.018)), A('skin', loft([[0.42, 0.055, 0.056, -0.002], [0.47, 0.05, 0.053, 0.004], [0.52, 0.049, 0.054, 0.008], [0.56, 0.046, 0.052, 0.006]], 2, 14)), A('cloth', loft([[0.43, 0.075, 0.075, -0.004], [0.47, 0.066, 0.068, 0], [0.475, 0.056, 0.058, 0]], 2, 16))];
  if (mod) {
    chestParts.push(
      A('web', loft([[0.04, 0.165, 0.125, 0.004], [0.05, 0.176, 0.137, 0.004], [0.2, 0.182, 0.142, 0.006], [0.31, 0.176, 0.135, 0.006], [0.335, 0.15, 0.118, 0.004]], 3.4, 24)),
      A('web', rbox(0, 0.225, 0.142, 0.25, 0.25, 0.034, -0.05), rbox(0, 0.22, -0.132, 0.27, 0.29, 0.04)),
      A('web', rbox(-0.082, 0.12, 0.172, 0.072, 0.13, 0.036, -0.03), rbox(0, 0.12, 0.175, 0.072, 0.13, 0.036, -0.03), rbox(0.082, 0.12, 0.172, 0.072, 0.13, 0.036, -0.03)),
      A('web', rbox(-0.082, 0.175, 0.182, 0.076, 0.035, 0.03, -0.2), rbox(0, 0.175, 0.185, 0.076, 0.035, 0.03, -0.2), rbox(0.082, 0.175, 0.182, 0.076, 0.035, 0.03, -0.2)),
      A('black', rbox(-0.085, 0.29, 0.158, 0.05, 0.075, 0.03), rbox(0.13, 0.27, 0.13, 0.05, 0.1, 0.035, 0, 0.5)),
      A('web', rbox(0.04, 0.29, 0.165, 0.09, 0.05, 0.022), rbox(0, 0.17, -0.17, 0.2, 0.2, 0.07), rbox(0.11, 0.37, 0.0, 0.055, 0.03, 0.2, 0, 0, -0.25), rbox(-0.11, 0.37, 0.0, 0.055, 0.03, 0.2, 0, 0, 0.25)),
    );
    const ant = new THREE.CylinderGeometry(0.0035, 0.005, 0.34, 6);
    ant.translate(0.14, 0.45, -0.1);
    chestParts.push(A('black', ant));
  } else {
    chestParts.push(
      A('web', rbox(-0.11, 0.13, 0.128, 0.068, 0.15, 0.05, -0.04), rbox(-0.036, 0.13, 0.137, 0.068, 0.15, 0.05, -0.04), rbox(0.04, 0.13, 0.137, 0.068, 0.15, 0.05, -0.04), rbox(0.113, 0.13, 0.128, 0.068, 0.15, 0.05, -0.04)),
      A('web', rbox(-0.11, 0.2, 0.135, 0.072, 0.035, 0.05, -0.2), rbox(-0.036, 0.2, 0.144, 0.072, 0.035, 0.05, -0.2), rbox(0.04, 0.2, 0.144, 0.072, 0.035, 0.05, -0.2), rbox(0.113, 0.2, 0.135, 0.072, 0.035, 0.05, -0.2)),
      A('web', loft([[0.095, 0.158, 0.114, 0.003], [0.097, 0.166, 0.121, 0.003], [0.137, 0.172, 0.124, 0.004], [0.139, 0.162, 0.114, 0.004]], 2.5, 22)),
      A('web', rbox(0.095, 0.32, 0.095, 0.035, 0.2, 0.012, -0.32, 0, 0.1), rbox(-0.095, 0.32, 0.095, 0.035, 0.2, 0.012, -0.32, 0, -0.1), rbox(0.1, 0.41, -0.005, 0.036, 0.014, 0.15, 0, 0, -0.4), rbox(-0.1, 0.41, -0.005, 0.036, 0.014, 0.15, 0, 0, 0.4)),
      A('web', rbox(0.06, 0.28, -0.118, 0.035, 0.26, 0.012, 0.05, 0, 0.35), rbox(-0.06, 0.28, -0.118, 0.035, 0.26, 0.012, 0.05, 0, -0.35)),
    );
    // collar + placket
    chestParts.push(A('cloth', rbox(0.045, 0.415, 0.072, 0.075, 0.035, 0.014, -0.7, 0.4, 0.3), rbox(-0.045, 0.415, 0.072, 0.075, 0.035, 0.014, -0.7, -0.4, -0.3)));
  }
  if (l.launcher) {
    chestParts.push(A('head', rbox(0, 0.22, -0.18, 0.26, 0.34, 0.12, 0.05)));
    for (const x of [-0.08, 0, 0.08]) {
      const c = new THREE.ConeGeometry(0.036, 0.2, 12);
      c.translate(x, 0.48, -0.18);
      chestParts.push(A('head', c));
    }
  }
  const chest = M(...chestParts);

  /* head: origin at base of skull (y .53 of chest) – centre .1 above */
  const HY = 0.1;
  const headParts: THREE.BufferGeometry[][] = [
    A('face', ell(0, HY + 0.012, 0, 0.076, 0.108, 0.094, 26, 20)),
    A('skin', ell(0, HY - 0.052, 0.03, 0.053, 0.045, 0.058, 16, 12), ell(0, HY - 0.006, 0.0945, 0.0095, 0.0085, 0.0125, 10, 8), ell(0.0085, HY - 0.008, 0.09, 0.006, 0.006, 0.008, 8, 6), ell(-0.0085, HY - 0.008, 0.09, 0.006, 0.006, 0.008, 8, 6), rbox(0, HY + 0.014, 0.0915, 0.0105, 0.042, 0.014, -0.3, 0, 0, 0.005), ell(0.075, HY + 0.002, -0.006, 0.008, 0.024, 0.015, 8, 8), ell(-0.075, HY + 0.002, -0.006, 0.008, 0.024, 0.015, 8, 8)),
  ];
  if (l.beard) headParts.push(A('black', ell(0, HY - 0.066, 0.034, 0.056, 0.042, 0.062, 14, 10)));
  if (l.head === 'helmet') {
    const pts: [number, number][] = [[0.001, 0.142], [0.04, 0.138], [0.076, 0.118], [0.1, 0.082], [0.109, 0.04], [0.112, 0.008], [0.117, -0.004], [0.11, -0.004]];
    const h = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 26);
    h.scale(0.98, 1, 1.14);
    // drop at the sides and back like a real shell
    const p = h.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const z = p.getZ(i);
      if (y < 0.06) p.setY(i, y - Math.max(0, (0.05 - z) * (mod ? 0.18 : 0.26)) * (1 - y / 0.06) + (z > 0.09 ? 0.012 * (1 - y / 0.06) : 0));
    }
    h.computeVertexNormals();
    h.translate(0, HY + 0.028, -0.004);
    headParts.push(A('head', h));
    headParts.push(A('web', loft([[HY + 0.068, 0.112, 0.128, -0.004], [HY + 0.07, 0.115, 0.131, -0.004], [HY + 0.09, 0.108, 0.124, -0.004], [HY + 0.092, 0.104, 0.12, -0.004]], 2, 24)));
    headParts.push(A('black', rbox(0.079, HY - 0.05, 0.02, 0.006, 0.12, 0.012, 0.35, 0, -0.14, 0.002), rbox(-0.079, HY - 0.05, 0.02, 0.006, 0.12, 0.012, 0.35, 0, 0.14, 0.002), rbox(0, HY - 0.1, 0.055, 0.075, 0.012, 0.03, 0, 0, 0, 0.004)));
    if (mod) {
      headParts.push(A('black', rbox(0, HY + 0.095, 0.128, 0.045, 0.045, 0.02, -0.25), rbox(0.086, HY - 0.004, -0.004, 0.03, 0.07, 0.055), rbox(-0.086, HY - 0.004, -0.004, 0.03, 0.07, 0.055)));
      // goggles pushed up on the shell
      headParts.push(A('black', rbox(0, HY + 0.108, 0.105, 0.15, 0.05, 0.035, -0.55, 0, 0, 0.016)));
    }
  } else if (l.head === 'wrap') {
    // wrapped scarf: crown, face covering and neck folds with an eye opening
    const crown = ell(0, HY + 0.045, -0.006, 0.09, 0.105, 0.108, 24, 16);
    const p = crown.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) - HY;
      const z = p.getZ(i);
      const w = 1 + 0.03 * Math.sin(y * 150 + Math.atan2(p.getX(i), z) * 2.2);
      p.setX(i, p.getX(i) * w);
      p.setZ(i, z * w - (y < 0.045 && z > 0 ? 0.045 : 0));
    }
    crown.computeVertexNormals();
    headParts.push(A('head', crown));
    headParts.push(A('head', loft([[HY - 0.17, 0.115, 0.115, 0.0], [HY - 0.145, 0.108, 0.11, 0.005], [HY - 0.12, 0.092, 0.1, 0.01], [HY - 0.09, 0.086, 0.1, 0.012], [HY - 0.05, 0.084, 0.104, 0.008], [HY - 0.015, 0.086, 0.107, 0.002], [HY - 0.01, 0.078, 0.095, 0.0]], 2.1, 24, 0.05)));
    headParts.push(A('head', rbox(0.06, HY - 0.23, -0.1, 0.1, 0.2, 0.02, 0.15, 0.2, 0.2)));
  } else {
    headParts.push(A('head', loft([[HY + 0.04, 0.081, 0.1], [HY + 0.05, 0.084, 0.103], [HY + 0.095, 0.086, 0.104], [HY + 0.112, 0.08, 0.096], [HY + 0.12, 0.05, 0.06], [HY + 0.121, 0.001, 0.001]], 2.1, 24)));
    headParts.push(A('head', rbox(0, HY + 0.045, 0.118, 0.13, 0.01, 0.075, 0.22, 0, 0, 0.004)));
    headParts.push(A('black', loft([[HY - 0.02, 0.0775, 0.095, -0.012], [HY + 0.03, 0.08, 0.098, -0.006], [HY + 0.05, 0.08, 0.098, -0.002]], 2, 20)));
  }
  const head = M(...headParts);

  /* arms: origin at joint, extend along -Y */
  const ua = (s: number) =>
    M(
      A('cloth', ell(0, -0.005, 0, 0.07, 0.068, 0.068), loft([[0, 0.064, 0.064], [-0.06, 0.06, 0.06], [-0.13, 0.054, 0.055], [-0.21, 0.048, 0.049], [-UARM - 0.01, 0.045, 0.046]], 2.1, 16, 0.05), ell(0, -UARM, 0, 0.045, 0.045, 0.046)),
      A('web', rbox(s * 0.058, -0.09, 0, 0.014, 0.06, 0.055)),
      mod ? A('black', rbox(0, -UARM, -0.036, 0.07, 0.08, 0.03)) : [],
    );
  const fa = () =>
    M(
      A('cloth', loft([[0, 0.045, 0.046], [-0.05, 0.047, 0.046], [-0.12, 0.041, 0.04], [-0.19, 0.035, 0.034], [-0.225, 0.036, 0.035], [-0.23, 0.028, 0.028]], 2.1, 16, 0.045)),
      A(mod ? 'black' : 'hand', loft([[-0.215, 0.026, 0.024], [-0.255, 0.027, 0.022], [-0.28, 0.036, 0.021], [-0.32, 0.04, 0.02], [-0.345, 0.036, 0.018]], 2.6, 12), ell(0.0, -0.345, 0.024, 0.037, 0.022, 0.024), ell(0.0, -0.33, 0.045, 0.034, 0.018, 0.016), ell(0.034, -0.29, 0.02, 0.013, 0.03, 0.014)),
    );
  const th = () =>
    M(
      A('cloth', ell(0, -0.01, 0, 0.09, 0.08, 0.095), loft([[0, 0.092, 0.098], [-0.08, 0.09, 0.095], [-0.17, 0.081, 0.085], [-0.27, 0.07, 0.074], [-0.36, 0.063, 0.067], [-THIGH, 0.06, 0.064]], 2.2, 18, 0.04), ell(0, -THIGH, 0, 0.06, 0.058, 0.064)),
      A('cloth', rbox(0.082, -0.24, 0, 0.022, 0.13, 0.1)),
    );
  const sh = () =>
    M(
      A('cloth', loft([[0, 0.06, 0.063], [-0.07, 0.062, 0.064, -0.004], [-0.15, 0.063, 0.067, -0.01], [-0.23, 0.058, 0.06, -0.008], [-0.29, 0.059, 0.06, -0.004], [-0.315, 0.056, 0.057, -0.002], [-0.318, 0.045, 0.046]], 2.1, 16, 0.045)),
      A('boot', loft([[-0.3, 0.044, 0.047], [-0.35, 0.044, 0.049], [-SHIN - 0.02, 0.045, 0.054]], 2.3, 14)),
      mod ? A('black', rbox(0, -0.012, 0.056, 0.105, 0.13, 0.04, 0.05, 0, 0, 0.018)) : [],
    );
  const ft = () =>
    M(
      A('boot', loft([[-0.078, 0.047, 0.135, 0.055], [-0.055, 0.049, 0.137, 0.055], [-0.035, 0.047, 0.125, 0.045], [-0.01, 0.044, 0.09, 0.018], [0.03, 0.043, 0.058, 0.002]], 2.8, 18)),
      A('black', loft([[-0.09, 0.047, 0.138, 0.055], [-0.088, 0.051, 0.141, 0.055], [-0.07, 0.051, 0.141, 0.055]], 2.8, 18), rbox(0, -0.022, 0.08, 0.03, 0.012, 0.09, 0.42)),
    );
  const r: Record<SegName, THREE.BufferGeometry> = { pelvis, chest, head, uaL: ua(1), uaR: ua(-1), faL: fa(), faR: fa(), thL: th(), thR: th(), shL: sh(), shR: sh(), ftL: ft(), ftR: ft() };
  geoCache.set(key, r);
  return r;
}

/* ───────────────────────── IK ───────────────────────── */

const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const vC = new THREE.Vector3();
const mB = new THREE.Matrix4();

/** Orient so local -Y runs along `dir` and local +Z stays near `ref`. */
export function limbQuat(q: THREE.Quaternion, dir: THREE.Vector3, ref: THREE.Vector3) {
  vC.copy(dir).multiplyScalar(-1).normalize();
  vA.crossVectors(vC, ref);
  if (vA.lengthSq() < 1e-6) vA.set(1, 0, 0);
  vA.normalize();
  vB.crossVectors(vA, vC);
  mB.makeBasis(vA, vC, vB);
  return q.setFromRotationMatrix(mB);
}

const D = new THREE.Vector3();
const J = new THREE.Vector3();
/** Two-bone solve. Writes the joint position to `out`. */
function solve(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3) {
  D.copy(t).sub(a);
  let d = D.length();
  const max = (l1 + l2) * 0.999;
  if (d > max) {
    D.multiplyScalar(max / d);
    t.copy(a).add(D);
    d = max;
  }
  D.divideScalar(d || 1);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d || 1);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  J.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
  return out.copy(a).addScaledVector(D, x).addScaledVector(J, h);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ───────────────────────── Imported bodies ───────────────────────── */

const SEGS: SegName[] = ['pelvis', 'chest', 'head', 'uaL', 'uaR', 'faL', 'faR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR'];
const men = new Map<ManKind, { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; order: SegName[]; inv: THREE.Matrix4[] }>();
const tints = new Map<string, THREE.MeshStandardMaterial>();

/** Skinned body whose thirteen joints use the same convention as the built-in segments. */
export function importMan(kind: ManKind, root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.envMapIntensity = 0.8;
    mat.normalScale.set(1, 1);
    m.geometry.userData.shared = true;
    men.set(kind, { geo: m.geometry, mat, order: m.skeleton.bones.map((b) => b.name as SegName), inv: m.skeleton.boneInverses });
  });
}

let flagMat: THREE.MeshStandardMaterial | null = null;
function flag(): THREE.Mesh {
  if (!flagMat) {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 64;
    const x = c.getContext('2d')!;
    ['#b5141f', '#f2f0ea', '#111111'].forEach((k, i) => {
      x.fillStyle = k;
      x.fillRect(0, (i * 64) / 3, 96, 22);
    });
    x.fillStyle = '#0b6b34';
    x.font = 'bold 15px sans-serif';
    x.textAlign = 'center';
    x.fillText('الله أكبر', 48, 37);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    flagMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.05), flagMat);
  m.position.set(0.066, -0.1, 0);
  m.rotation.y = Math.PI / 2;
  return m;
}

/** Soldier faces +Z, origin at the feet. */
export function buildSoldier(look: SoldierLook): Soldier {
  const kind: GunKind = look.launcher ? 'rpg7' : look.gun ?? 'akm';
  const atlas = soldierAtlas({ uniform: look.uniform, uniformB: look.uniformB ?? look.uniform, vest: look.vest, skin: look.skin, headColor: look.headColor, beard: !!look.beard, check: look.check });
  let mat = atlas.userData.mat as THREE.MeshStandardMaterial | undefined;
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: atlas, normalMap: normalOf(atlas, 1.1), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
    atlas.userData.mat = mat;
  }
  const man = look.model ? men.get(look.model) : undefined;
  const geo = man ? null : geometry(look);
  const g = new THREE.Group();
  const upper = new THREE.Group();
  const seg = {} as Record<SegName, THREE.Object3D>;
  SEGS.forEach((k) => {
    const m = geo ? new THREE.Mesh(geo[k], mat) : new THREE.Bone();
    m.castShadow = true;
    m.receiveShadow = true;
    seg[k] = m;
    if (k === 'chest' || k === 'head' || k.startsWith('ua') || k.startsWith('fa')) upper.add(m);
    else g.add(m);
  });
  seg.head.position.set(0, 0.52, 0.004);
  g.add(upper);
  let skin: THREE.SkinnedMesh | undefined;
  if (man) {
    let mm = man.mat;
    if (look.tint) {
      const key = `${look.model}_${look.tint}`;
      mm = tints.get(key) ?? man.mat.clone();
      mm.color.setHex(look.tint);
      tints.set(key, mm);
    }
    skin = new THREE.SkinnedMesh(man.geo, mm);
    skin.bind(new THREE.Skeleton(man.order.map((k) => seg[k] as THREE.Bone), man.inv), new THREE.Matrix4());
    skin.castShadow = true;
    skin.receiveShadow = true;
    skin.frustumCulled = false;
    g.add(skin);
    if (look.patch) seg.uaL.add(flag());
  }
  const gun = worldGun(kind);
  gun.rotation.order = 'YXZ';
  upper.add(gun);
  const meta = gunMeta(kind);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, meta.muzzle[1], -meta.muzzle[0]);
  gun.add(muzzle);

  const FWD = new THREE.Vector3(0, 0, 1);
  const hip = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const shl = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const elb = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const rpg = kind === 'rpg7';

  const s: Soldier = {
    g, upper, seg, skin, gun, gunKind: kind, muzzle, flinch: 0,
    pose(p) {
      const run = Math.min(1, Math.max(0, (p.speed - 3) / 2.5));
      const mv = Math.min(1, p.speed / 1.2);
      const bob = Math.abs(Math.sin(p.phase)) * 0.035 * mv;
      const hy = lerp(0.925 - mv * 0.03, 0.55, p.crouch) + bob;
      const sway = Math.sin(p.phase) * 0.018 * mv;
      seg.pelvis.position.set(sway, hy, 0);
      seg.pelvis.rotation.set(run * 0.12, Math.sin(p.phase) * 0.1 * mv, Math.cos(p.phase) * 0.03 * mv);
      const stride = Math.min(0.46, 0.12 + p.speed * 0.085) * mv;
      for (const side of [1, -1] as const) {
        const ph = p.phase + (side > 0 ? 0 : Math.PI);
        hip.set(side * 0.09 + sway, hy - 0.02, 0);
        const lift = Math.max(0, Math.sin(ph)) * (0.09 + run * 0.16) * mv;
        let fz = Math.cos(ph) * -stride;
        let fy = 0.09 + lift;
        if (mv < 0.05) fz = side > 0 ? 0.13 : -0.12;
        // kneeling when crouched and still
        const kn = p.crouch * (1 - mv);
        fz = lerp(fz, side > 0 ? 0.24 : -0.36, kn);
        fy = lerp(fy, side > 0 ? 0.09 : 0.13, kn);
        foot.set(side * (0.11 + p.crouch * 0.03), fy, fz);
        pole.set(side * 0.12, kn > 0.5 && side < 0 ? -0.5 : 0, 1);
        solve(hip, foot, THIGH, SHIN, pole, knee);
        const T = side > 0 ? seg.thL : seg.thR;
        const S = side > 0 ? seg.shL : seg.shR;
        const F = side > 0 ? seg.ftL : seg.ftR;
        T.position.copy(hip);
        limbQuat(T.quaternion, dir.copy(knee).sub(hip), FWD);
        S.position.copy(knee);
        limbQuat(S.quaternion, dir.copy(foot).sub(knee), FWD);
        F.position.copy(foot);
        F.rotation.set(lift * 3.2 + kn * (side < 0 ? 0.9 : 0), side * 0.12, 0);
      }
      upper.position.set(sway * 0.6, hy + 0.1, 0);
      upper.rotation.set(p.lean + run * 0.28 - p.pitch * 0.7 + p.crouch * 0.1 - s.flinch * 0.35, -Math.sin(p.phase) * 0.09 * mv + s.flinch * 0.25, 0);
      seg.head.rotation.set(-p.lean * 0.6 - run * 0.22 - p.pitch * 0.3 + p.aim * 0.06, 0, p.aim * -0.09);

      // weapon: relaxed low-ready → shouldered
      const a = p.aim;
      const br = Math.sin(p.phase * 2) * 0.012 * mv;
      if (rpg) {
        gun.position.set(-0.17, lerp(0.33, 0.405, a), lerp(0.14, 0.16, a));
        gun.rotation.set(lerp(-0.35, 0, a), Math.PI, 0);
      } else {
        gun.position.set(lerp(-0.07, -0.1, a), lerp(0.24, 0.425, a) + br, lerp(0.3, 0.34, a));
        gun.rotation.set(lerp(-0.62, 0.0, a), Math.PI + lerp(0.62, 0.02, a), 0);
      }
      gun.updateMatrix();
      // right hand on the grip
      shl.set(-0.19, 0.375, 0);
      hand.set(0.012, -0.075, 0.075).applyMatrix4(gun.matrix);
      if (rpg) pole.set(-0.35, -1, -0.15);
      else pole.set(-0.75, -0.8, -0.25);
      solve(shl, hand, UARM, FARM + 0.02, pole, elb);
      seg.uaR.position.copy(shl);
      limbQuat(seg.uaR.quaternion, dir.copy(elb).sub(shl), FWD);
      seg.faR.position.copy(elb);
      limbQuat(seg.faR.quaternion, dir.copy(hand).sub(elb), pole.set(0.8, 0.2, 0.3));
      // left hand slides back along the fore-end until it is reachable
      shl.set(0.175, 0.37, 0.045);
      let f = meta.lh[0];
      for (let i = 0; i < 6; i++) {
        hand.set(-0.01, meta.lh[1] - 0.012, -f).applyMatrix4(gun.matrix);
        if (hand.distanceTo(shl) < UARM + FARM + 0.02 || f < 0.12) break;
        f -= 0.035;
      }
      pole.set(0.55, -1, -0.1);
      solve(shl, hand, UARM, FARM + 0.04, pole, elb);
      seg.uaL.position.copy(shl);
      limbQuat(seg.uaL.quaternion, dir.copy(elb).sub(shl), FWD);
      seg.faL.position.copy(elb);
      limbQuat(seg.faL.quaternion, dir.copy(hand).sub(elb), pole.set(-0.2, 1, 0.2));
    },
  };
  s.pose({ phase: 0, speed: 0, crouch: 0, aim: 0, pitch: 0, lean: 0 });
  return s;
}
