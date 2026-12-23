import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { floatGeo, prop } from './library';
import { clothTex, gunSteelTex, woodTex, normalOf } from './tex';

/** Weapon models. Local space: muzzle towards -Z, +Y up. Coordinates below use f = forward (= -z). */

export type GunKind = 'akm' | 'g3' | 'pkm' | 'svd' | 'rpg7' | 'm16' | 'm4' | 'm249' | 'm1014';
type MatKey = 'steel' | 'worn' | 'poly' | 'wood' | 'green' | 'brass' | 'dark' | 'tan';
type Grp = 'body' | 'mag' | 'bolt';
type P2 = [number, number];

export interface GunMeta {
  muzzle: P2;
  eject: [number, number, number];
  sightY: number;
  /** left-hand hold point (f, y) */
  lh: P2;
  adsZ: number;
  optic: '' | 'dot' | 'acog' | 'pso';
  /** sights mounted off the centre line */
  sightX?: number;
  /** where the left hand goes for the magazine */
  magAt: P2;
}

export interface GunModel extends GunMeta {
  g: THREE.Group;
  body: THREE.Group;
  mag: THREE.Group;
  bolt: THREE.Group;
  leftArm: THREE.Group;
  muzzleObj: THREE.Object3D;
}

/** World-scale box projection so extrusions, boxes and tubes share one texel density. */
function boxUV(g: THREE.BufferGeometry, k = 5) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    if (az > ax && az > ay) {
      uv[i * 2] = p.getX(i) * k;
      uv[i * 2 + 1] = p.getY(i) * k;
    } else {
      uv[i * 2] = p.getZ(i) * k;
      uv[i * 2 + 1] = (ax > ay ? p.getY(i) : p.getX(i)) * k;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

class GB {
  parts: Record<Grp, Map<string, THREE.BufferGeometry[]>> = { body: new Map(), mag: new Map(), bolt: new Map() };
  grp: Grp = 'body';

  push(mat: MatKey, geo: THREE.BufferGeometry) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    boxUV(g);
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
    const m = this.parts[this.grp];
    if (!m.has(mat)) m.set(mat, []);
    m.get(mat)!.push(g);
    return this;
  }
  /** rounded box centred at x,y,f */
  box(mat: MatKey, w: number, h: number, l: number, x: number, y: number, f: number, rx = 0, rz = 0, r = 0.0025) {
    const rr = Math.min(r, w * 0.45, h * 0.45, l * 0.45);
    const g = new RoundedBoxGeometry(w, h, l, 1, rr);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, -f);
    return this.push(mat, g);
  }
  /** side profile [f,y] extruded across the width */
  ext(mat: MatKey, pts: P2[], w: number, bev = 0.003, x = 0) {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    const d = Math.max(0.001, w - bev * 2);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bev > 0, bevelSize: bev * 0.8, bevelThickness: bev, bevelSegments: 2, bevelOffset: -bev * 0.8, curveSegments: 6 });
    g.translate(0, 0, -d / 2);
    g.rotateY(Math.PI / 2);
    g.translate(x, 0, 0);
    return this.push(mat, g);
  }
  tube(mat: MatKey, r: number, f0: number, f1: number, y = 0, x = 0, r2 = r, seg = 16, open = false) {
    const g = new THREE.CylinderGeometry(r2, r, f1 - f0, seg, 1, open);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, -(f0 + f1) / 2);
    return this.push(mat, g);
  }
  /** half-round cover (top half) */
  cover(mat: MatKey, w: number, h: number, f0: number, f1: number, y: number) {
    const g = new THREE.CylinderGeometry(1, 1, f1 - f0, 16, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateY(Math.PI / 2);
    g.scale(w / 2, h, 1);
    g.translate(0, y, -(f0 + f1) / 2);
    g.computeVertexNormals();
    return this.push(mat, g);
  }
  cross(mat: MatKey, r: number, w: number, x: number, y: number, f: number) {
    const g = new THREE.CylinderGeometry(r, r, w, 12);
    g.rotateZ(Math.PI / 2);
    g.translate(x, y, -f);
    return this.push(mat, g);
  }
  wire(mat: MatKey, pts: [number, number, number][], r: number) {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y, f]) => new THREE.Vector3(x, y, -f)), false, 'catmullrom', 0.2);
    return this.push(mat, new THREE.TubeGeometry(c, pts.length * 5, r, 6));
  }
  ring(mat: MatKey, R: number, r: number, x: number, y: number, f: number, arc = Math.PI * 2, rot = 0) {
    const g = new THREE.TorusGeometry(R, r, 8, 24, arc);
    g.rotateZ(rot);
    g.translate(x, y, -f);
    return this.push(mat, g);
  }
  rail(f0: number, f1: number, y: number, mat: MatKey = 'poly', x = 0, side = 0) {
    const n = Math.floor((f1 - f0) / 0.01);
    if (side) this.box(mat, 0.006, 0.02, f1 - f0, x, y, (f0 + f1) / 2);
    else this.box(mat, 0.021, 0.006, f1 - f0, x, y, (f0 + f1) / 2);
    for (let i = 0; i < n; i++) {
      const f = f0 + 0.005 + i * 0.01;
      if (side) this.box(mat, 0.004, 0.02, 0.0055, x + side * 0.0045, y, f, 0, 0, 0.0008);
      else this.box(mat, 0.021, 0.004, 0.0055, x, y + 0.0045, f, 0, 0, 0.0008);
    }
    return this;
  }
  trigger() {
    this.wire('steel', [[0, -0.032, -0.036], [0, -0.058, -0.03], [0, -0.064, -0.005], [0, -0.058, 0.03], [0, -0.032, 0.036]], 0.0026);
    this.wire('worn', [[0, -0.032, -0.002], [0, -0.044, 0.002], [0, -0.054, 0.008]], 0.0028);
    return this;
  }
  grip(mat: MatKey, w = 0.03) {
    return this.ext(mat, [[-0.082, -0.03], [-0.036, -0.03], [-0.04, -0.05], [-0.062, -0.122], [-0.1, -0.116], [-0.078, -0.055]], w, 0.008);
  }
  /** curved box magazine */
  curvedMag(mat: MatKey, f0: number, y0: number, len: number, depth: number, curve: number, w: number, ribs = true) {
    const N = 8;
    const c = (s: number): P2 => [f0 + curve * (0.25 * s + 0.75 * s * s), y0 - len * s];
    const poly = (o0: number, o1: number, s1 = 1): P2[] => {
      const a: P2[] = [];
      const b: P2[] = [];
      for (let i = 0; i <= N; i++) {
        const s = (i / N) * s1;
        const [f, y] = c(s);
        a.push([f + o1, y + s * curve * 0.35]);
        b.push([f + o0, y - s * curve * 0.2]);
      }
      return [...a, ...b.reverse()];
    };
    this.ext(mat, poly(-depth / 2, depth / 2), w, 0.003);
    if (ribs) for (const o of [-0.3, 0, 0.3]) this.ext(mat, poly(o * depth - 0.003, o * depth + 0.003, 0.95), w + 0.004, 0.0015);
    const [bf, by] = c(1);
    this.box(mat, w + 0.004, 0.007, depth + 0.006, 0, by + curve * 0.07, bf, 0.25);
    return this;
  }
}

/* ───────────────────────── Weapon definitions ───────────────────────── */

const DEFS: Record<GunKind, (b: GB) => GunMeta> = {
  akm(b) {
    b.ext('steel', [[-0.1, -0.032], [0.19, -0.032], [0.2, -0.02], [0.2, 0.022], [-0.1, 0.022]], 0.035, 0.0025);
    b.cover('steel', 0.034, 0.018, -0.098, 0.13, 0.021);
    for (const f of [-0.07, -0.03, 0.01, 0.05]) b.cover('steel', 0.036, 0.0192, f, f + 0.006, 0.021);
    for (const [f, y] of [[-0.085, -0.018], [0.03, -0.02], [0.17, -0.02], [0.185, 0.005], [-0.02, -0.022]] as P2[]) b.cross('worn', 0.0028, 0.037, 0, y, f);
    // selector lever
    b.ext('steel', [[-0.03, 0.004], [0.075, 0.0], [0.078, 0.008], [-0.03, 0.016]], 0.003, 0.0008, 0.0195);
    // rear sight
    b.ext('steel', [[0.13, 0.02], [0.215, 0.02], [0.215, 0.044], [0.19, 0.05], [0.13, 0.04]], 0.026, 0.002);
    b.ext('worn', [[0.125, 0.048], [0.205, 0.046], [0.205, 0.05], [0.125, 0.054]], 0.012, 0.001);
    b.box('steel', 0.007, 0.011, 0.005, -0.0057, 0.058, 0.13, 0, 0, 0.0008);
    b.box('steel', 0.007, 0.011, 0.005, 0.0057, 0.058, 0.13, 0, 0, 0.0008);
    // furniture
    b.ext('wood', [[0.205, -0.026], [0.24, -0.03], [0.33, -0.03], [0.4, -0.022], [0.4, 0.016], [0.205, 0.016]], 0.046, 0.009);
    b.ext('wood', [[0.22, 0.022], [0.385, 0.022], [0.385, 0.045], [0.36, 0.052], [0.24, 0.052], [0.22, 0.046]], 0.036, 0.008);
    b.box('steel', 0.047, 0.05, 0.012, 0, 0, 0.405);
    b.tube('steel', 0.0105, 0.385, 0.44, 0.036);
    b.box('steel', 0.022, 0.036, 0.03, 0, 0.024, 0.445);
    // barrel group
    b.tube('steel', 0.0085, 0.2, 0.64, 0.01);
    b.tube('worn', 0.0028, 0.4, 0.62, -0.006);
    b.ext('steel', [[0.545, 0.0], [0.595, 0.0], [0.585, 0.034], [0.555, 0.034]], 0.018, 0.002);
    for (const x of [-0.0125, 0.0125]) b.ext('steel', [[0.56, 0.03], [0.58, 0.03], [0.578, 0.066], [0.572, 0.074], [0.562, 0.07]], 0.0035, 0.001, x);
    b.box('worn', 0.0026, 0.034, 0.0024, 0, 0.05, 0.57, 0, 0, 0.0006);
    b.tube('steel', 0.0125, 0.632, 0.675, 0.01, 0, 0.0115);
    b.wire('worn', [[-0.012, -0.002, 0.44], [-0.022, -0.012, 0.44], [-0.012, -0.018, 0.44]], 0.0016);
    b.grip('wood').trigger();
    b.ext('wood', [[-0.098, 0.014], [-0.098, -0.03], [-0.15, -0.045], [-0.34, -0.108], [-0.348, 0.0], [-0.3, 0.012], [-0.17, 0.004]], 0.037, 0.01);
    b.ext('steel', [[-0.338, -0.11], [-0.346, -0.108], [-0.354, 0.0], [-0.346, 0.002]], 0.036, 0.002);
    b.grp = 'mag';
    b.curvedMag('steel', 0.09, -0.028, 0.2, 0.062, 0.075, 0.026);
    b.grp = 'bolt';
    b.box('worn', 0.008, 0.013, 0.07, 0.0155, 0.026, 0.055);
    b.cross('worn', 0.0045, 0.026, 0.028, 0.026, 0.085);
    return { muzzle: [0.68, 0.01], eject: [0.03, 0.03, 0.06], sightY: 0.0672, lh: [0.3, -0.018], adsZ: -0.33, optic: '', magAt: [0.11, -0.13] };
  },

  g3(b) {
    b.ext('steel', [[-0.11, -0.012], [0.2, -0.012], [0.2, 0.04], [0.18, 0.05], [-0.11, 0.05]], 0.038, 0.007);
    b.ext('steel', [[0.055, -0.045], [0.14, -0.045], [0.14, -0.005], [0.055, -0.005]], 0.034, 0.003);
    b.ext('poly', [[-0.105, -0.034], [0.04, -0.034], [0.05, -0.008], [-0.105, -0.008]], 0.034, 0.003);
    b.box('steel', 0.0395, 0.004, 0.26, 0, 0.022, 0.05);
    b.tube('steel', 0.0125, 0.16, 0.44, 0.052);
    b.cross('poly', 0.006, 0.03, -0.022, 0.052, 0.36);
    b.ext('poly', [[0.2, -0.022], [0.44, -0.014], [0.44, 0.032], [0.2, 0.036]], 0.044, 0.01);
    for (let i = 0; i < 9; i++) b.box('dark', 0.0455, 0.012, 0.004, 0, 0.006, 0.225 + i * 0.022, 0, 0, 0.001);
    b.tube('steel', 0.009, 0.44, 0.66, 0.012);
    b.tube('steel', 0.0125, 0.66, 0.71, 0.012);
    b.box('steel', 0.016, 0.03, 0.022, 0, 0.035, 0.5);
    b.ring('steel', 0.0125, 0.0022, 0, 0.076, 0.5);
    b.box('steel', 0.0022, 0.02, 0.0022, 0, 0.066, 0.5, 0, 0, 0.0005);
    b.tube('steel', 0.011, -0.075, -0.05, 0.062);
    b.ring('steel', 0.008, 0.0028, 0, 0.076, -0.045);
    b.grip('poly').trigger();
    b.ext('poly', [[-0.11, 0.05], [-0.11, -0.012], [-0.16, -0.02], [-0.35, -0.085], [-0.36, 0.045], [-0.16, 0.052]], 0.04, 0.009);
    b.ext('dark', [[-0.35, -0.088], [-0.365, -0.086], [-0.374, 0.044], [-0.358, 0.048]], 0.038, 0.003);
    b.grp = 'mag';
    b.ext('steel', [[0.062, -0.02], [0.13, -0.02], [0.142, -0.17], [0.072, -0.165]], 0.024, 0.003);
    b.ext('steel', [[0.08, -0.05], [0.112, -0.05], [0.122, -0.155], [0.09, -0.152]], 0.028, 0.002);
    b.grp = 'bolt';
    b.box('worn', 0.006, 0.016, 0.06, 0.0165, 0.03, 0.08);
    return { muzzle: [0.71, 0.012], eject: [0.03, 0.035, 0.08], sightY: 0.076, lh: [0.31, -0.01], adsZ: -0.2, optic: '', magAt: [0.1, -0.13] };
  },

  pkm(b) {
    b.ext('steel', [[-0.12, -0.034], [0.2, -0.034], [0.2, 0.03], [-0.12, 0.03]], 0.05, 0.003);
    b.ext('steel', [[-0.1, 0.03], [0.14, 0.03], [0.13, 0.055], [-0.09, 0.05]], 0.058, 0.005);
    for (const f of [-0.06, -0.01, 0.04, 0.09]) b.box('steel', 0.06, 0.004, 0.012, 0, 0.054, f);
    b.box('worn', 0.1, 0.008, 0.05, 0.01, 0.018, 0.05);
    b.ext('steel', [[0.14, 0.03], [0.22, 0.03], [0.22, 0.05], [0.15, 0.062]], 0.024, 0.002);
    b.box('steel', 0.007, 0.012, 0.005, -0.0058, 0.07, 0.155, 0, 0, 0.0008);
    b.box('steel', 0.007, 0.012, 0.005, 0.0058, 0.07, 0.155, 0, 0, 0.0008);
    b.tube('steel', 0.0125, 0.2, 0.78, 0.02);
    for (let i = 0; i < 6; i++) b.tube('steel', 0.0145, 0.24 + i * 0.045, 0.265 + i * 0.045, 0.02);
    b.tube('steel', 0.011, 0.2, 0.52, -0.012);
    b.box('steel', 0.026, 0.05, 0.03, 0, 0.004, 0.53);
    b.tube('steel', 0.015, 0.78, 0.84, 0.02, 0, 0.019);
    b.box('steel', 0.012, 0.04, 0.02, 0, 0.045, 0.74);
    b.box('steel', 0.0026, 0.022, 0.0026, 0, 0.0685, 0.74, 0, 0, 0.0005);
    for (const x of [-0.011, 0.011]) b.box('steel', 0.003, 0.03, 0.012, x, 0.066, 0.74, 0, 0, 0.001);
    b.wire('steel', [[0.02, 0.035, 0.24], [0.05, 0.075, 0.25], [0.05, 0.08, 0.36]], 0.004);
    b.tube('wood', 0.013, 0.27, 0.37, 0.082, 0.05);
    for (const x of [-0.022, 0.022]) b.tube('steel', 0.006, 0.3, 0.58, -0.034, x);
    b.grip('wood').trigger();
    b.ext('wood', [[-0.12, 0.028], [-0.12, 0.0], [-0.34, -0.005], [-0.345, 0.028]], 0.036, 0.008);
    b.ext('wood', [[-0.12, -0.034], [-0.15, -0.05], [-0.34, -0.12], [-0.345, -0.088], [-0.16, -0.025]], 0.036, 0.008);
    b.ext('wood', [[-0.325, -0.12], [-0.36, -0.12], [-0.362, 0.03], [-0.325, 0.028]], 0.038, 0.008);
    b.grp = 'mag';
    b.ext('green', [[-0.01, -0.17], [0.16, -0.17], [0.16, -0.036], [-0.01, -0.036]], 0.085, 0.006, -0.01);
    b.box('green', 0.09, 0.006, 0.175, -0.01, -0.06, 0.075);
    for (let i = 0; i < 6; i++) {
      b.tube('brass', 0.0055, 0.02, 0.075, 0.004 - i * 0.011, 0.048 + Math.sin(i * 0.7) * 0.008);
      b.tube('worn', 0.004, 0.075, 0.095, 0.004 - i * 0.011, 0.048 + Math.sin(i * 0.7) * 0.008, 0.001);
    }
    b.grp = 'bolt';
    b.cross('worn', 0.006, 0.035, 0.038, -0.012, 0.09);
    return { muzzle: [0.85, 0.02], eject: [-0.04, 0.01, 0.05], sightY: 0.0795, lh: [0.24, -0.045], adsZ: -0.32, optic: '', magAt: [0.08, -0.15] };
  },

  svd(b) {
    b.ext('steel', [[-0.1, -0.03], [0.17, -0.03], [0.18, 0.02], [-0.1, 0.02]], 0.034, 0.0025);
    b.cover('steel', 0.033, 0.022, -0.098, 0.12, 0.02);
    b.ext('wood', [[0.18, -0.03], [0.42, -0.018], [0.42, 0.04], [0.2, 0.046]], 0.044, 0.011);
    for (let i = 0; i < 6; i++) b.box('dark', 0.046, 0.008, 0.018, 0, 0.012, 0.23 + i * 0.03);
    b.tube('steel', 0.0082, 0.18, 0.78, 0.012);
    b.box('steel', 0.018, 0.034, 0.03, 0, 0.026, 0.45);
    b.box('steel', 0.012, 0.045, 0.02, 0, 0.034, 0.7);
    b.tube('steel', 0.0115, 0.78, 0.85, 0.012);
    // thumbhole stock
    b.ext('wood', [[-0.095, 0.015], [-0.095, -0.03], [-0.12, -0.115], [-0.16, -0.125], [-0.34, -0.115], [-0.35, 0.0], [-0.16, 0.008]], 0.034, 0.009);
    b.ext('dark', [[-0.13, -0.03], [-0.115, -0.06], [-0.14, -0.095], [-0.28, -0.085], [-0.28, -0.04], [-0.17, -0.02]], 0.036, 0.001);
    b.ext('dark', [[-0.34, -0.117], [-0.352, -0.116], [-0.362, 0.0], [-0.35, 0.003]], 0.034, 0.003);
    b.ext('steel', [[-0.13, 0.008], [-0.27, 0.0], [-0.27, 0.02], [-0.14, 0.026]], 0.038, 0.007);
    b.trigger();
    // PSO-style scope, offset mount
    b.box('steel', 0.012, 0.05, 0.09, -0.02, 0.03, 0.02);
    b.box('steel', 0.03, 0.012, 0.07, -0.008, 0.055, 0.02);
    b.tube('steel', 0.0155, -0.1, 0.14, 0.078);
    b.tube('steel', 0.0155, 0.14, 0.18, 0.078, 0, 0.022);
    b.tube('steel', 0.022, 0.18, 0.21, 0.078);
    b.tube('dark', 0.02, -0.15, -0.1, 0.078, 0, 0.017);
    b.box('steel', 0.034, 0.03, 0.04, 0, 0.085, 0.02);
    b.tube('steel', 0.009, 0.01, 0.03, 0.108);
    b.grp = 'mag';
    b.ext('steel', [[0.06, -0.02], [0.135, -0.02], [0.15, -0.095], [0.072, -0.09]], 0.025, 0.003);
    b.grp = 'bolt';
    b.box('worn', 0.008, 0.013, 0.07, 0.015, 0.025, 0.055);
    b.cross('worn', 0.0045, 0.026, 0.028, 0.025, 0.085);
    return { muzzle: [0.86, 0.012], eject: [0.03, 0.03, 0.06], sightY: 0.078, lh: [0.3, -0.016], adsZ: -0.3, optic: 'pso', magAt: [0.1, -0.09] };
  },

  rpg7(b) {
    b.tube('steel', 0.021, -0.42, 0.32, 0.03);
    b.tube('steel', 0.021, -0.5, -0.42, 0.03, 0, 0.021);
    b.tube('steel', 0.05, -0.62, -0.5, 0.03, 0, 0.023);
    b.tube('wood', 0.034, -0.2, 0.1, 0.03, 0, 0.033);
    b.tube('steel', 0.035, -0.205, -0.19, 0.03);
    b.tube('steel', 0.0345, 0.09, 0.105, 0.03);
    b.ext('steel', [[-0.06, -0.002], [0.05, -0.002], [0.04, -0.035], [-0.05, -0.035]], 0.024, 0.003);
    b.grip('wood').trigger();
    b.ext('wood', [[-0.2, 0.0], [-0.165, 0.0], [-0.175, -0.09], [-0.21, -0.086]], 0.028, 0.007);
    b.box('steel', 0.006, 0.05, 0.008, 0, 0.068, 0.28);
    b.box('steel', 0.004, 0.012, 0.004, 0, 0.096, 0.28);
    b.box('steel', 0.022, 0.04, 0.006, 0, 0.068, 0.06);
    b.box('steel', 0.006, 0.012, 0.006, -0.007, 0.092, 0.06);
    b.box('steel', 0.006, 0.012, 0.006, 0.007, 0.092, 0.06);
    b.grp = 'mag';
    b.tube('worn', 0.016, 0.3, 0.4, 0.03);
    b.tube('green', 0.02, 0.4, 0.46, 0.03, 0, 0.042);
    b.tube('green', 0.042, 0.46, 0.53, 0.03);
    b.tube('green', 0.042, 0.53, 0.66, 0.03, 0, 0.012);
    b.tube('worn', 0.009, 0.66, 0.7, 0.03, 0, 0.005);
    return { muzzle: [0.4, 0.03], eject: [0.05, 0, 0], sightY: 0.101, lh: [0.09, -0.008], adsZ: -0.28, optic: '', magAt: [0.45, 0.02] };
  },

  m16(b) {
    arReceiver(b);
    // full-length railed handguard
    b.tube('poly', 0.0265, 0.165, 0.46, 0.008, 0, 0.0255, 10);
    b.rail(0.165, 0.46, 0.037);
    b.rail(0.18, 0.45, 0.008, 'poly', 0.028, 1);
    b.rail(0.18, 0.45, 0.008, 'poly', -0.028, -1);
    b.box('steel', 0.05, 0.05, 0.008, 0, 0.008, 0.465);
    b.tube('steel', 0.0088, 0.46, 0.72, 0.008);
    b.ext('steel', [[0.475, 0.0], [0.52, 0.0], [0.5, 0.05], [0.486, 0.05]], 0.012, 0.002);
    b.box('steel', 0.0022, 0.014, 0.0022, 0, 0.055, 0.492, 0, 0, 0.0005);
    b.tube('steel', 0.011, 0.72, 0.765, 0.008);
    for (const r of [0.6, 2.2, 3.8, 5.4]) b.box('dark', 0.003, 0.003, 0.028, Math.cos(r) * 0.011, 0.008 + Math.sin(r) * 0.011, 0.743, 0, 0, 0.0005);
    // fixed stock
    b.ext('poly', [[-0.1, 0.022], [-0.1, -0.016], [-0.16, -0.025], [-0.34, -0.09], [-0.345, 0.02], [-0.16, 0.026]], 0.038, 0.008);
    b.ext('dark', [[-0.335, -0.092], [-0.35, -0.09], [-0.356, 0.018], [-0.34, 0.022]], 0.036, 0.003);
    // ACOG-type sight: open so the picture is visible through it
    b.box('poly', 0.022, 0.012, 0.09, 0, 0.052, 0.045);
    b.tube('poly', 0.0195, 0.0, 0.1, 0.082, 0, 0.0225, 20, true);
    b.tube('dark', 0.0175, 0.0, 0.1, 0.082, 0, 0.0205, 20, true);
    b.ring('poly', 0.0205, 0.0028, 0, 0.082, 0.0);
    b.ring('poly', 0.0238, 0.0028, 0, 0.082, 0.1);
    b.tube('poly', 0.003, 0.01, 0.08, 0.106);
    return { muzzle: [0.77, 0.008], eject: [0.03, 0.02, 0.055], sightY: 0.082, lh: [0.33, -0.016], adsZ: -0.16, optic: 'acog', magAt: [0.085, -0.12] };
  },

  m4(b) {
    arReceiver(b);
    b.tube('poly', 0.0265, 0.165, 0.36, 0.008, 0, 0.0255, 10);
    b.rail(0.165, 0.36, 0.037);
    b.rail(0.175, 0.35, 0.008, 'poly', 0.028, 1);
    b.rail(0.175, 0.35, 0.008, 'poly', -0.028, -1);
    b.tube('steel', 0.0088, 0.36, 0.56, 0.008);
    b.box('steel', 0.016, 0.03, 0.03, 0, 0.02, 0.385);
    b.ext('steel', [[0.375, 0.03], [0.4, 0.03], [0.394, 0.06], [0.382, 0.06]], 0.01, 0.002);
    b.tube('steel', 0.011, 0.56, 0.605, 0.008);
    // vertical grip + light
    b.tube('dark', 0.013, 0.31, 0.385, 0.006, -0.05);
    b.tube('dark', 0.015, 0.385, 0.4, 0.006, -0.05);
    b.box('poly', 0.014, 0.016, 0.03, -0.038, 0.006, 0.33);
    // collapsible stock
    b.tube('steel', 0.0145, -0.24, -0.1, 0.006);
    b.ext('poly', [[-0.18, 0.026], [-0.18, -0.012], [-0.24, -0.028], [-0.3, -0.085], [-0.318, -0.083], [-0.318, 0.022], [-0.29, 0.03]], 0.038, 0.008);
    b.ext('dark', [[-0.312, -0.086], [-0.324, -0.084], [-0.326, 0.02], [-0.314, 0.024]], 0.036, 0.003);
    // red-dot tube
    b.box('poly', 0.026, 0.014, 0.05, 0, 0.052, 0.05);
    b.tube('poly', 0.021, 0.005, 0.095, 0.083, 0, 0.021, 22, true);
    b.tube('dark', 0.019, 0.005, 0.095, 0.083, 0, 0.019, 22, true);
    b.ring('poly', 0.0205, 0.0026, 0, 0.083, 0.005);
    b.ring('poly', 0.0205, 0.0026, 0, 0.083, 0.095);
    b.tube('poly', 0.008, 0.03, 0.05, 0.1, 0.018);
    return { muzzle: [0.61, 0.008], eject: [0.03, 0.02, 0.055], sightY: 0.083, lh: [0.27, -0.016], adsZ: -0.17, optic: 'dot', magAt: [0.085, -0.12] };
  },

  m249(b) {
    b.ext('steel', [[-0.12, -0.034], [0.2, -0.034], [0.21, 0.028], [-0.12, 0.028]], 0.05, 0.003);
    b.ext('steel', [[-0.08, 0.028], [0.13, 0.028], [0.12, 0.05], [-0.07, 0.047]], 0.056, 0.005);
    b.rail(-0.05, 0.11, 0.053);
    b.box('steel', 0.09, 0.008, 0.05, -0.02, 0.016, 0.05);
    b.ext('poly', [[0.2, -0.036], [0.4, -0.03], [0.4, 0.004], [0.2, 0.004]], 0.05, 0.009);
    b.tube('steel', 0.0115, 0.2, 0.74, 0.018);
    b.ext('steel', [[0.21, 0.02], [0.42, 0.02], [0.42, 0.036], [0.21, 0.038]], 0.04, 0.006);
    for (let i = 0; i < 7; i++) b.box('dark', 0.042, 0.005, 0.014, 0, 0.034, 0.235 + i * 0.027);
    b.tube('steel', 0.0085, 0.4, 0.55, -0.008);
    b.box('steel', 0.024, 0.044, 0.026, 0, 0.004, 0.56);
    b.tube('steel', 0.0135, 0.74, 0.79, 0.018);
    b.box('steel', 0.01, 0.036, 0.016, 0, 0.042, 0.66);
    b.box('steel', 0.0026, 0.022, 0.0026, 0, 0.0675, 0.66, 0, 0, 0.0005);
    b.box('steel', 0.024, 0.014, 0.016, 0, 0.062, -0.02);
    b.box('steel', 0.007, 0.01, 0.005, -0.0058, 0.0705, -0.02, 0, 0, 0.0008);
    b.box('steel', 0.007, 0.01, 0.005, 0.0058, 0.0705, -0.02, 0, 0, 0.0008);
    b.wire('steel', [[0.02, 0.03, 0.22], [0.045, 0.06, 0.23], [0.045, 0.07, 0.32]], 0.004);
    b.tube('poly', 0.012, 0.24, 0.33, 0.072, 0.045);
    for (const x of [-0.02, 0.02]) b.tube('steel', 0.0055, 0.36, 0.6, -0.034, x);
    b.grip('poly').trigger();
    b.ext('poly', [[-0.12, 0.028], [-0.12, -0.03], [-0.18, -0.035], [-0.34, -0.1], [-0.35, 0.024], [-0.18, 0.03]], 0.04, 0.009);
    b.ext('dark', [[-0.34, -0.102], [-0.353, -0.1], [-0.36, 0.022], [-0.346, 0.026]], 0.04, 0.003);
    b.grp = 'mag';
    b.ext('green', [[-0.005, -0.16], [0.14, -0.16], [0.145, -0.036], [-0.005, -0.036]], 0.1, 0.01, -0.012);
    b.box('green', 0.05, 0.02, 0.05, -0.045, -0.03, 0.06);
    for (let i = 0; i < 6; i++) {
      b.tube('brass', 0.0048, 0.025, 0.07, 0.012 - i * 0.01, -0.052 - Math.sin(i * 0.7) * 0.008);
      b.tube('worn', 0.0035, 0.07, 0.085, 0.012 - i * 0.01, -0.052 - Math.sin(i * 0.7) * 0.008, 0.001);
    }
    b.grp = 'bolt';
    b.cross('worn', 0.006, 0.03, 0.036, 0.004, 0.1);
    return { muzzle: [0.8, 0.018], eject: [0.04, -0.01, 0.05], sightY: 0.0785, lh: [0.29, -0.034], adsZ: -0.3, optic: '', magAt: [0.07, -0.14] };
  },

  m1014(b) {
    b.ext('steel', [[-0.1, -0.03], [0.16, -0.03], [0.17, 0.03], [-0.07, 0.034], [-0.1, 0.02]], 0.038, 0.007);
    b.rail(-0.05, 0.13, 0.038);
    b.tube('steel', 0.0125, 0.16, 0.66, 0.016);
    b.tube('steel', 0.0132, 0.16, 0.6, -0.014);
    b.box('steel', 0.034, 0.05, 0.016, 0, 0.0, 0.56);
    b.ext('poly', [[0.17, -0.034], [0.37, -0.03], [0.38, 0.004], [0.35, 0.02], [0.17, 0.02]], 0.05, 0.01);
    for (let i = 0; i < 8; i++) b.box('dark', 0.0515, 0.026, 0.004, 0, -0.014, 0.2 + i * 0.02, 0, 0, 0.001);
    b.ext('steel', [[0.635, 0.028], [0.655, 0.028], [0.65, 0.066], [0.64, 0.066]], 0.006, 0.001);
    b.box('steel', 0.02, 0.018, 0.012, 0, 0.052, -0.02);
    b.ring('steel', 0.0055, 0.0026, 0, 0.066, -0.02);
    b.grip('poly').trigger();
    b.tube('steel', 0.0135, -0.24, -0.1, 0.0);
    b.ext('poly', [[-0.17, 0.02], [-0.17, -0.02], [-0.3, -0.1], [-0.325, -0.098], [-0.325, 0.018]], 0.038, 0.008);
    b.ext('dark', [[-0.318, -0.1], [-0.332, -0.098], [-0.334, 0.018], [-0.32, 0.022]], 0.038, 0.003);
    b.box('dark', 0.006, 0.05, 0.1, -0.023, 0.004, 0.02);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.CylinderGeometry(0.0098, 0.0098, 0.055, 10);
      g.translate(-0.034, 0.008, 0.025 - i * 0.022 - 0.01);
      b.push('tan', g);
      const h = new THREE.CylinderGeometry(0.0102, 0.0102, 0.012, 10);
      h.translate(-0.034, -0.022, 0.025 - i * 0.022 - 0.01);
      b.push('brass', h);
    }
    b.grp = 'bolt';
    b.box('worn', 0.006, 0.018, 0.07, 0.018, 0.012, 0.07);
    b.cross('worn', 0.005, 0.024, 0.03, 0.012, 0.1);
    return { muzzle: [0.67, 0.016], eject: [0.03, 0.02, 0.07], sightY: 0.066, lh: [0.28, -0.022], adsZ: -0.24, optic: '', magAt: [0.08, -0.05] };
  },
};

function arReceiver(b: GB) {
  // upper
  b.ext('poly', [[-0.1, -0.004], [0.165, -0.004], [0.165, 0.032], [-0.095, 0.032]], 0.036, 0.004);
  b.rail(-0.09, 0.165, 0.035);
  // lower + magwell
  b.ext('poly', [[-0.1, -0.03], [0.04, -0.032], [0.045, -0.062], [0.115, -0.066], [0.125, -0.004], [-0.1, -0.004]], 0.032, 0.0035);
  b.box('steel', 0.004, 0.014, 0.056, 0.0185, 0.014, 0.055);
  b.ext('poly', [[-0.045, 0.012], [-0.01, 0.018], [-0.01, 0.004], [-0.045, 0.004]], 0.01, 0.002, 0.021);
  b.tube('poly', 0.0065, -0.075, -0.05, 0.016, 0.022);
  for (const [f, y] of [[-0.09, -0.012], [0.135, -0.01], [-0.02, -0.02]] as P2[]) b.cross('worn', 0.0036, 0.036, 0, y, f);
  b.box('steel', 0.038, 0.006, 0.016, 0, -0.012, -0.045);
  b.box('steel', 0.036, 0.008, 0.018, 0, 0.028, -0.1);
  b.grip('poly').trigger();
  const prev = b.grp;
  b.grp = 'mag';
  b.curvedMag('steel', 0.082, -0.05, 0.135, 0.058, 0.03, 0.023);
  b.grp = 'bolt';
  b.box('worn', 0.003, 0.011, 0.05, 0.0165, 0.014, 0.056);
  b.grp = prev;
}

/* ───────────────────────── Materials ───────────────────────── */

const mats: Record<string, THREE.MeshStandardMaterial> = {};
function mat(k: string): THREE.MeshStandardMaterial {
  const hit = mats[k];
  if (hit) return hit;
  const s = gunSteelTex();
  const w = woodTex();
  const mk = (color: number, rough: number, metal: number, map: THREE.Texture, n = 0.35) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map, roughnessMap: map === s ? s : null, normalMap: normalOf(map, 1.2), normalScale: new THREE.Vector2(n, n) });
  const m =
    k === 'steel' ? mk(0x4a4d52, 0.62, 0.85, s)
    : k === 'worn' ? mk(0xb9bbbd, 0.5, 0.95, s)
    : k === 'poly' ? mk(0x33353a, 0.85, 0.25, s, 0.5)
    : k === 'wood' ? mk(0xb8a48e, 0.5, 0.0, w, 0.5)
    : k === 'green' ? mk(0x454f2f, 0.85, 0.15, s)
    : k === 'brass' ? mk(0xd6a24a, 0.45, 0.95, s)
    : k === 'tan' ? mk(0xa3292a, 0.7, 0.0, s)
    : mk(0x17181a, 0.95, 0.1, s);
  if (k === 'dark') m.side = THREE.DoubleSide;
  if (k === 'poly') m.side = THREE.DoubleSide;
  mats[k] = m;
  return m;
}

const FLAT: Record<string, number> = { steel: 0x2e3033, worn: 0x85888b, poly: 0x26282b, wood: 0x6e3c1c, green: 0x4b5633, brass: 0xb98a3a, dark: 0x101113, tan: 0x8c2624 };

const built = new Map<GunKind, { b: GB; meta: GunMeta }>();

/** Hold, sight and muzzle positions measured on the imported weapons. */
const REAL: Record<GunKind, GunMeta> = {
  akm: { muzzle: [0.533, 0.017], eject: [0.03, 0.045, 0.06], sightY: 0.0785, lh: [0.258, -0.002], adsZ: -0.28, optic: '', magAt: [0.123, -0.12] },
  g3: { muzzle: [0.648, 0.02], eject: [0.03, 0.04, 0.1], sightY: 0.069, lh: [0.29, 0.002], adsZ: -0.26, optic: '', magAt: [0.111, -0.1] },
  m16: { muzzle: [0.651, 0.005], eject: [0.03, 0.01, 0.06], sightY: 0.043, lh: [0.28, -0.012], adsZ: -0.24, optic: '', magAt: [0.07, -0.07] },
  pkm: { muzzle: [0.782, 0.025], eject: [-0.04, 0.02, 0.1], sightY: 0.086, lh: [0.3, -0.018], adsZ: -0.3, optic: '', magAt: [0.146, -0.13] },
  svd: { muzzle: [0.889, -0.031], eject: [0.03, -0.01, 0.1], sightY: 0.032, lh: [0.33, -0.044], adsZ: -0.3, optic: 'pso', magAt: [0.136, -0.08] },
  rpg7: { muzzle: [0.2, 0.094], eject: [0.05, 0, 0], sightY: 0.2, sightX: -0.035, lh: [0.09, 0.05], adsZ: -0.44, optic: '', magAt: [0.3, 0.05] },
  m4: { muzzle: [0.505, 0.019], eject: [0.03, 0.02, 0.05], sightY: 0.08, lh: [0.2, -0.01], adsZ: -0.24, optic: '', magAt: [0.076, -0.12] },
  m249: { muzzle: [0.633, 0.037], eject: [0.04, 0.0, 0.08], sightY: 0.087, lh: [0.23, -0.02], adsZ: -0.28, optic: '', magAt: [0.11, -0.1] },
  m1014: { muzzle: [0.6, 0.02], eject: [0.03, 0.02, 0.1], sightY: 0.047, lh: [0.26, -0.026], adsZ: -0.26, optic: '', magAt: [0.1, -0.05] },
};

function average(t: THREE.Texture | null): number {
  if (!t?.image) return 0x333333;
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(t.image as CanvasImageSource, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data;
  const s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 64;
  return (Math.round(s[0]) << 16) | (Math.round(s[1]) << 8) | Math.round(s[2]);
}

/** Swap a procedural weapon for an imported model. Nodes: body / mag / bolt, materials: surface class or tex_*. */
export function importGun(kind: GunKind, root: THREE.Object3D) {
  const b = new GB();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let n: THREE.Object3D | null = m;
    while (n && !/^(body|mag|bolt)/.test(n.name)) n = n.parent;
    const grp = (/^(body|mag|bolt)/.exec(n?.name ?? '')?.[0] ?? 'body') as Grp;
    const mt = m.material as THREE.MeshStandardMaterial;
    const tex = mt.name.startsWith('tex_');
    const key = tex ? `${kind}:${mt.name}` : mt.name;
    let g = floatGeo(m);
    if (g.index) g = g.toNonIndexed();
    if (tex) {
      if (!mats[key]) {
        mt.envMapIntensity = 1.1;
        mats[key] = mt;
        FLAT[key] = average(mt.map);
      }
    } else boxUV(g);
    const map = b.parts[grp];
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(g);
  });
  if (kind === 'm249') {
    b.grp = 'mag';
    b.box('green', 0.1, 0.12, 0.13, -0.004, -0.092, 0.115, 0, 0, 0.012);
    b.box('green', 0.05, 0.03, 0.05, -0.03, -0.03, 0.115, 0, 0, 0.004);
  }
  if (!b.parts.body.size) return;
  built.set(kind, { b, meta: REAL[kind] });
  worldGeo.delete(kind);
}
function get(kind: GunKind) {
  let r = built.get(kind);
  if (!r) {
    const b = new GB();
    const meta = DEFS[kind](b);
    r = { b, meta };
    built.set(kind, r);
  }
  return r;
}

export function gunMeta(kind: GunKind): GunMeta {
  return get(kind).meta;
}

const worldGeo = new Map<GunKind, THREE.BufferGeometry>();
let worldMat: THREE.MeshStandardMaterial | null = null;
/** Single-mesh version used by soldiers and for weapons lying on the ground. */
export function worldGun(kind: GunKind): THREE.Mesh {
  let geo = worldGeo.get(kind);
  if (!geo) {
    const list: THREE.BufferGeometry[] = [];
    const { b } = get(kind);
    const c = new THREE.Color();
    for (const grp of Object.values(b.parts)) {
      grp.forEach((gs, k) => {
        c.setHex(FLAT[k]);
        for (const g0 of gs) {
          const g = g0.clone();
          const n = g.attributes.position.count;
          const col = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) {
            col[i * 3] = c.r;
            col[i * 3 + 1] = c.g;
            col[i * 3 + 2] = c.b;
          }
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          list.push(g);
        }
      });
    }
    geo = mergeGeometries(list, false)!;
    geo.userData.shared = true;
    worldGeo.set(kind, geo);
  }
  if (!worldMat) worldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 });
  const m = new THREE.Mesh(geo, worldMat);
  m.castShadow = true;
  return m;
}

/* ───────────────────────── Hands ───────────────────────── */

export interface ArmLook {
  sleeve: number;
  sleeveB: number;
  glove: number;
  bare: boolean;
}

type P3 = [number, number, number];
const v3 = ([x, y, f]: P3) => new THREE.Vector3(x, y, -f);

function limb(a: P3, b: P3, r1: number, r2: number, seg = 10): THREE.BufferGeometry {
  const A = v3(a);
  const B = v3(b);
  const d = B.clone().sub(A);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r2, r1, len, seg, 1, true);
  g.translate(0, len / 2, 0);
  tmpQ.setFromUnitVectors(UP, d.normalize());
  g.applyMatrix4(tmpM.compose(A, tmpQ, new THREE.Vector3(1, 1, 1)));
  return g;
}
function ball(p: P3, rx: number, ry = rx, rz = rx, w = 12, h = 9): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(p[0], p[1], -p[2]);
  return g;
}
function chain(out: THREE.BufferGeometry[], pts: P3[], r: number, taper = 0.88) {
  let rr = r;
  out.push(ball(pts[0], rr, rr, rr, 9, 7));
  for (let i = 1; i < pts.length; i++) {
    const r2 = rr * taper;
    out.push(limb(pts[i - 1], pts[i], rr, r2, 9), ball(pts[i], r2 * 1.02, r2 * 1.02, r2 * 1.02, 9, 7));
    rr = r2;
  }
}
/** Sleeve with folds. */
function sleeve(a: P3, b: P3, r1: number, r2: number): THREE.BufferGeometry {
  const A = v3(a);
  const B = v3(b);
  const d = B.clone().sub(A);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r2, r1, len, 22, 22, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / len + 0.5;
    const ang = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + 0.05 * Math.sin(y * 34 + Math.sin(ang * 2) * 2.2) + 0.035 * Math.sin(ang * 3 + y * 11) + (y < 0.06 ? 0.08 : 0);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  g.translate(0, len / 2, 0);
  tmpQ.setFromUnitVectors(UP, d.normalize());
  g.applyMatrix4(tmpM.compose(A, tmpQ, new THREE.Vector3(1, 1, 1)));
  return g;
}

function merged(list: THREE.BufferGeometry[], k: number): THREE.BufferGeometry {
  const l = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    boxUV(n, k);
    return n;
  });
  return mergeGeometries(l, false)!;
}

const armMats = new Map<string, [THREE.Material, THREE.Material, THREE.Material]>();
function armMat(l: ArmLook) {
  const key = `${l.sleeve}_${l.glove}`;
  let m = armMats.get(key);
  if (!m) {
    const cloth = clothTex(l.sleeve, l.sleeveB);
    const gl = clothTex(l.glove, l.glove);
    m = [
      new THREE.MeshStandardMaterial({ map: cloth, normalMap: normalOf(cloth, 1.4), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.95 }),
      l.bare
        ? new THREE.MeshStandardMaterial({ color: l.glove, roughness: 0.55 })
        : new THREE.MeshStandardMaterial({ map: gl, normalMap: normalOf(gl, 1.4), normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.6, metalness: 0.2 }),
    ];
    armMats.set(key, m);
  }
  return m;
}

function rightArm(l: ArmLook, gripless: boolean): THREE.Group {
  const g = new THREE.Group();
  const [cl, gl, dk] = armMat(l);
  const h: THREE.BufferGeometry[] = [];
  const dy = gripless ? -0.01 : 0;
  h.push(ball([0.012, -0.074 + dy, -0.092], 0.021, 0.046, 0.027));
  h.push(ball([0.02, -0.056 + dy, -0.075], 0.014, 0.024, 0.026));
  [-0.06, -0.081, -0.101].forEach((y, i) => {
    const s = -0.006 * i;
    chain(h, [[0.021, y + dy, -0.076 + s], [0.0235, y + dy, -0.045 + s], [0.008, y + dy - 0.001, -0.026 + s], [-0.016, y + dy - 0.002, -0.034 + s], [-0.0205, y + dy - 0.002, -0.056 + s]], 0.0108 - i * 0.0006, 0.95);
  });
  chain(h, [[0.022, -0.044, -0.066], [0.0245, -0.04, -0.03], [0.016, -0.046, 0.004], [0.004, -0.049, 0.012]], 0.0102, 0.94);
  chain(h, [[0.01, -0.046, -0.104], [-0.012, -0.036, -0.094], [-0.0235, -0.036, -0.066], [-0.0235, -0.04, -0.042]], 0.0118, 0.94);
  h.push(limb([0.014, -0.078, -0.1], [0.032, -0.11, -0.17], 0.026, 0.03, 14));
  g.add(new THREE.Mesh(merged(h, 9), gl));
  g.add(new THREE.Mesh(merged([sleeve([0.029, -0.105, -0.158], [0.12, -0.27, -0.52], 0.036, 0.056)], 4), cl));
  g.add(new THREE.Mesh(merged([limb([0.026, -0.1, -0.148], [0.031, -0.108, -0.166], 0.034, 0.0345, 14)], 6), l.bare ? cl : dk));
  return g;
}

/** Left arm whose origin is the hold point under the handguard. */
function leftArm(l: ArmLook, hw = 0.024): THREE.Group {
  const g = new THREE.Group();
  const [cl, gl, dk] = armMat(l);
  const h: THREE.BufferGeometry[] = [];
  h.push(ball([-0.004, -0.021, -0.012], 0.033, 0.0145, 0.05));
  h.push(ball([-0.02, -0.02, -0.03], 0.021, 0.017, 0.03));
  [-0.03, -0.0085, 0.013, 0.034].forEach((f, i) => {
    const e = i === 3 ? 0.9 : 1;
    chain(h, [[0.016, -0.019, f], [hw + 0.0085, -0.008, f + 0.003], [hw + 0.0095, 0.012 * e, f + 0.006], [hw + 0.001, 0.027 * e, f + 0.008]], 0.0106 - (i === 0 ? 0.0012 : 0), 0.94);
  });
  chain(h, [[-0.022, -0.017, -0.026], [-hw - 0.01, -0.002, -0.004], [-hw - 0.009, 0.013, 0.02], [-hw - 0.003, 0.021, 0.04]], 0.012, 0.93);
  h.push(limb([-0.014, -0.025, -0.04], [-0.044, -0.06, -0.12], 0.025, 0.03, 14));
  g.add(new THREE.Mesh(merged(h, 9), gl));
  g.add(new THREE.Mesh(merged([sleeve([-0.04, -0.055, -0.108], [-0.19, -0.26, -0.44], 0.036, 0.056)], 4), cl));
  g.add(new THREE.Mesh(merged([limb([-0.034, -0.049, -0.094], [-0.041, -0.057, -0.112], 0.0335, 0.035, 14), ball([-0.047, -0.026, -0.1], 0.013, 0.007, 0.013)], 6), dk));
  return g;
}

/* Imported hands: right on the grip, left under the fore-end, and a closed left fist. */
type Hand = 'right' | 'left' | 'fist';
const hands = new Map<Hand, { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[]>();
export function importArms(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let n: THREE.Object3D | null = m;
    while (n && !/^(right|left|fist)/.test(n.name)) n = n.parent;
    const k = /^(right|left|fist)/.exec(n?.name ?? '')?.[0] as Hand | undefined;
    if (!k) return;
    const geo = floatGeo(m);
    geo.userData.shared = true;
    if (!hands.has(k)) hands.set(k, []);
    hands.get(k)!.push({ geo, mat: m.material as THREE.MeshStandardMaterial });
  });
}
const sleeves = new Map<number, THREE.MeshStandardMaterial>();
function handMesh(k: Hand, l: ArmLook): THREE.Group | null {
  const h = hands.get(k);
  if (!h) return null;
  const g = new THREE.Group();
  for (const { geo, mat: m0 } of h) {
    let m = m0;
    if (m0.name === 'sleeve') {
      m = sleeves.get(l.sleeve) ?? m0.clone();
      m.color.setHex(l.sleeve);
      sleeves.set(l.sleeve, m);
    }
    g.add(new THREE.Mesh(geo, m));
  }
  return g;
}

export function buildViewGun(kind: GunKind, look: ArmLook): GunModel {
  const { b, meta } = get(kind);
  const g = new THREE.Group();
  const out: Record<Grp, THREE.Group> = { body: new THREE.Group(), mag: new THREE.Group(), bolt: new THREE.Group() };
  (Object.keys(out) as Grp[]).forEach((k) => {
    b.parts[k].forEach((gs, mk) => {
      const geo = mergeGeometries(gs, false);
      if (geo) out[k].add(new THREE.Mesh(geo, mat(mk)));
    });
    g.add(out[k]);
  });
  if (meta.optic === 'dot' || meta.optic === 'acog') {
    const dotM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.25, 0.15), transparent: true, depthTest: false, side: THREE.DoubleSide });
    const dot = new THREE.Mesh(meta.optic === 'dot' ? new THREE.CircleGeometry(0.0011, 12) : new THREE.RingGeometry(0.0016, 0.0024, 3, 1, Math.PI / 2), dotM);
    dot.position.set(0, meta.sightY, -0.05);
    dot.renderOrder = 6;
    dot.name = 'dot';
    out.body.add(dot);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 20), new THREE.MeshStandardMaterial({ color: 0x5a86a0, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.4, depthWrite: false }));
    lens.position.set(0, meta.sightY, -0.09);
    out.body.add(lens);
  }
  g.add(handMesh('right', look) ?? rightArm(look, kind === 'svd'));
  const la = handMesh('left', look) ?? leftArm(look, kind === 'rpg7' ? 0.03 : 0.024);
  la.position.set(0, meta.lh[1] - 0.008, -meta.lh[0]);
  g.add(la);
  const muzzleObj = new THREE.Object3D();
  muzzleObj.position.set(0, meta.muzzle[1], -meta.muzzle[0]);
  g.add(muzzleObj);
  return { ...meta, g, ...out, leftArm: la, muzzleObj };
}

/* ───────────────────────── Grenade & stim props ───────────────────────── */

export function buildGrenade(): THREE.Group {
  const imp = prop('grenade');
  if (imp) {
    const w = new THREE.Group();
    w.add(imp.clone(true));
    return w;
  }
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x46512f, roughness: 0.6, metalness: 0.25 });
  const st = new THREE.MeshStandardMaterial({ color: 0xa8abad, roughness: 0.35, metalness: 0.9 });
  const pts = [[0, -0.034], [0.014, -0.033], [0.026, -0.022], [0.031, -0.002], [0.028, 0.016], [0.016, 0.028], [0.01, 0.031], [0.01, 0.04], [0, 0.041]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 20), body));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0308, 0.0012, 6, 24), new THREE.MeshStandardMaterial({ color: 0xcaa53a, roughness: 0.6 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.006;
  g.add(band);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0095, 0.016, 10), st);
  cap.position.y = 0.047;
  const spoon = new THREE.Mesh(new RoundedBoxGeometry(0.011, 0.062, 0.003, 1, 0.001), st);
  spoon.position.set(0, 0.022, 0.031);
  spoon.rotation.x = 0.22;
  const pin = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0014, 6, 18), st);
  pin.position.set(0.02, 0.048, 0);
  pin.name = 'pin';
  g.add(cap, spoon, pin);
  return g;
}

function buildStim(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xd8d4c4, roughness: 0.4 });
  const green = new THREE.MeshStandardMaterial({ color: 0x3f8f4a, roughness: 0.5, emissive: 0x1d7a2c, emissiveIntensity: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x202225, roughness: 0.6 });
  const cy = (r: number, r2: number, h: number, y: number, m: THREE.Material) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 16), m);
    o.position.y = y;
    g.add(o);
    return o;
  };
  cy(0.0115, 0.0115, 0.09, 0, shell);
  cy(0.0119, 0.0119, 0.03, 0.005, green);
  cy(0.007, 0.0115, 0.018, -0.054, dark);
  cy(0.0011, 0.0011, 0.034, -0.078, new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.2 }));
  const pl = cy(0.0075, 0.0095, 0.026, 0.058, dark);
  pl.name = 'plunger';
  return g;
}

export interface UtilityArm {
  g: THREE.Group;
  grenade: THREE.Group;
  stim: THREE.Group;
}

/** Free left hand holding a grenade or auto-injector. Origin = centre of the fist. */
export function buildUtilityArm(l: ArmLook): UtilityArm {
  const g = new THREE.Group();
  const real = handMesh('fist', l);
  if (real) g.add(real);
  const [cl, gl, dk] = armMat(l);
  const h: THREE.BufferGeometry[] = [];
  if (!real) {
  h.push(ball([-0.03, -0.004, -0.012], 0.018, 0.04, 0.034));
  h.push(ball([-0.022, 0.0, -0.034], 0.026, 0.036, 0.018));
  [0.026, 0.006, -0.014, -0.033].forEach((y, i) => chain(h, [[-0.032, y, 0.012], [-0.018, y, 0.035], [0.008, y - 0.001, 0.037], [0.028, y - 0.002, 0.018]], 0.0108 - i * 0.0006, 0.95));
  chain(h, [[-0.022, 0.018, -0.036], [0.004, 0.032, -0.034], [0.026, 0.034, -0.012]], 0.0122, 0.93);
  h.push(limb([-0.028, -0.024, -0.03], [-0.05, -0.085, -0.085], 0.027, 0.031, 14));
  g.add(new THREE.Mesh(merged(h, 9), gl));
  g.add(new THREE.Mesh(merged([sleeve([-0.047, -0.077, -0.078], [-0.16, -0.36, -0.32], 0.037, 0.058)], 4), cl));
  g.add(new THREE.Mesh(merged([limb([-0.043, -0.066, -0.068], [-0.049, -0.082, -0.082], 0.034, 0.036, 14)], 6), dk));
  }
  const grenade = buildGrenade();
  grenade.position.set(0.002, 0.008, -0.002);
  const stim = buildStim();
  stim.position.set(0, -0.004, 0);
  stim.scale.setScalar(1.25);
  g.add(grenade, stim);
  g.visible = false;
  return { g, grenade, stim };
}
