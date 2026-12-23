import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { importArms, importGun, type GunKind } from './guns';
import { importMan, type ManKind } from './soldier';

/** Imported CC-BY models. See src/data/credits.ts for authors. */
const files = import.meta.glob('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

async function bytes(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('data:')) {
    // decoded by hand so it also works when the game is opened straight from disk
    const b = atob(url.slice(url.indexOf(',') + 1));
    const u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u.buffer;
  }
  return (await fetch(url)).arrayBuffer();
}

/** Dequantise and bake a mesh into world space so it can be merged with anything else. */
export function floatGeo(m: THREE.Mesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'uv']) {
    const a = m.geometry.getAttribute(n);
    if (!a) continue;
    const s = a.itemSize;
    const out = new Float32Array(a.count * s);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < s; c++) out[i * s + c] = a.getComponent(i, c);
    g.setAttribute(n, new THREE.BufferAttribute(out, s));
  }
  if (m.geometry.index) g.setIndex(Array.from(m.geometry.index.array));
  g.applyMatrix4(m.matrixWorld);
  return g;
}

const props = new Map<string, THREE.Object3D>();
/** A prop or building template by file name (without extension). */
export const prop = (name: string) => props.get(name);

let job: Promise<void> | null = null;
export function loadModels(): Promise<void> {
  if (job) return job;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  job = Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      const name = path.split('/').pop()!.replace('.glb', '');
      try {
        const g = await loader.parseAsync(await bytes(url), '');
        g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry.userData.shared = true;
          // mud-plaster tone, to match the rest of the town
          if (name === 'hut') (m.material as THREE.MeshStandardMaterial).color.setHex(0xcdb898);
          const t = (m.material as THREE.MeshStandardMaterial).map;
          if (t) t.anisotropy = 8;
        });
        if (name.startsWith('gun_')) importGun(name.slice(4) as GunKind, g.scene);
        else if (name.startsWith('man_')) importMan(name.slice(4) as ManKind, g.scene);
        else if (name === 'fp_arms') importArms(g.scene);
        else props.set(name, g.scene);
      } catch (e) {
        // the built-in model stays in use
        console.warn('model', name, e);
      }
    }),
  ).then(() => undefined);
  return job;
}
