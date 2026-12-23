import * as THREE from 'three';
import { Game, ModeImpl, Batch, setupEnv, Env, rand, clamp, damp, lerp, angDiff, raySphere, RayHit, Box } from './core';
import { sfx } from './audio';
import { std, addPalm, addCar, buildJet, buildTank } from './models';
import { buildSoldier, type Soldier, type SoldierLook } from './soldier';
import { Ragdoll } from './ragdoll';
import { addHouse, addWarehouse, placeBuilding, placeProp, type House } from './house';
import { buildGrad } from './armour';
import { buildGrenade, buildUtilityArm, buildViewGun, worldGun, type ArmLook, type GunKind, type GunModel, type UtilityArm } from './guns';
import { sandTex, asphaltTex, concreteTex, facadeTex, sandbagTex, flashTex, rubbleTex, softTex } from './tex';

/* ───────────────────────── Weapons ───────────────────────── */

interface WDef {
  id: GunKind;
  name: string;
  mag: number;
  reserve: number;
  rpm: number;
  dmg: number;
  spread: number;
  recoil: number;
  auto: boolean;
  burst: number;
  pellets: number;
  reload: number;
  adsFov: number;
  snd: 'rifle' | 'm4' | 'lmg' | 'shotgun' | 'rocket';
  mode: string;
  /** walking-speed multiplier */
  move: number;
}

const W = (id: GunKind, name: string, mag: number, reserve: number, rpm: number, dmg: number, spread: number, recoil: number, mode: string, reload: number, adsFov: number, snd: WDef['snd'], move = 1, pellets = 1): WDef => ({
  id, name, mag, reserve, rpm, dmg, spread, recoil, auto: mode === 'AUTO' || mode === 'BELT', burst: mode === 'BURST' ? 3 : 0, pellets, reload, adsFov, snd, mode, move,
});

const WEAPONS: Record<GunKind, WDef> = {
  akm: W('akm', 'AKM', 30, 210, 600, 36, 0.02, 1.0, 'AUTO', 2.5, 50, 'rifle'),
  g3: W('g3', 'G3A3', 20, 120, 520, 48, 0.017, 1.35, 'AUTO', 2.6, 48, 'rifle', 0.97),
  pkm: W('pkm', 'PKM', 100, 300, 680, 38, 0.028, 0.75, 'BELT', 4.6, 54, 'lmg', 0.88),
  svd: W('svd', 'SVD', 10, 50, 260, 95, 0.02, 2.1, 'SEMI', 2.7, 15, 'rifle', 0.95),
  rpg7: W('rpg7', 'RPG-7', 1, 3, 60, 0, 0.012, 3.0, 'ROCKET', 3.2, 52, 'rocket', 0.9),
  m16: W('m16', 'M16A4', 30, 210, 850, 42, 0.012, 0.8, 'BURST', 2.3, 42, 'm4'),
  m1014: W('m1014', 'M1014', 7, 42, 210, 24, 0.055, 2.4, 'SEMI', 2.8, 60, 'shotgun', 1, 8),
  m4: W('m4', 'M4A1', 30, 240, 780, 36, 0.015, 0.72, 'AUTO', 2.2, 46, 'm4'),
  m249: W('m249', 'M249 SAW', 150, 300, 800, 32, 0.028, 0.6, 'BELT', 4.8, 54, 'lmg', 0.88),
};

interface Held {
  def: WDef;
  ammo: number;
  reserve: number;
  model: GunModel;
}

interface Drop {
  def: WDef | null;
  ammo: number;
  reserve: number;
  m: THREE.Object3D;
  vel: THREE.Vector3;
  spin: number;
  rest: boolean;
  t: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Piecewise keyframes: [time, x, y, z, rx, ry, rz] */
type Key = [number, number, number, number, number, number, number];
function keyed(keys: Key[], t: number, o: THREE.Object3D) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const k = smooth(a[0], b[0], t);
  o.position.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k));
  o.rotation.set(lerp(a[4], b[4], k), lerp(a[5], b[5], k), lerp(a[6], b[6], k));
}
const NADE_TIME = 0.95;
const NADE_RELEASE = 0.52;
const NADE_KEYS: Key[] = [
  [0, -0.34, -0.5, -0.32, 0.4, 0.2, 0.2],
  [0.2, -0.13, -0.13, -0.4, 0.15, 0.25, 0.1],
  [0.28, -0.12, -0.12, -0.39, 0.15, 0.25, 0.1],
  [0.42, -0.24, 0.05, -0.16, 1.05, 0.1, 0.35],
  [0.54, -0.1, 0.05, -0.62, -0.75, 0.0, -0.1],
  [0.68, -0.05, -0.2, -0.6, -1.35, 0.0, -0.2],
  [0.95, -0.2, -0.65, -0.35, -1.0, 0.0, 0],
];
const STIM_TIME = 1.5;
const STIM_HIT = 0.72;
const STIM_KEYS: Key[] = [
  [0, -0.36, -0.55, -0.32, 0.3, 0.3, 0.2],
  [0.3, -0.1, -0.1, -0.36, 0.2, 0.35, 0.15],
  [0.58, -0.09, -0.07, -0.35, 0.25, 0.4, 0.25],
  [0.72, 0.045, -0.125, -0.4, 0.1, 0.1, 0.95],
  [1.08, 0.05, -0.135, -0.4, 0.1, 0.1, 1.0],
  [1.5, -0.3, -0.6, -0.3, 0.3, 0.2, 0.2],
];
const MAX_STIMS = 3;

const boxG = new THREE.BoxGeometry(1, 1, 1);
const cylG = new THREE.CylinderGeometry(1, 1, 1, 10);

/* ───────────────────────── Actors ───────────────────────── */

interface Actor {
  s: Soldier;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  team: 0 | 1;
  alive: boolean;
  deadT: number;
  kind: 'rifle' | 'rpg' | 'sniper';
  mode: 'hold' | 'rush' | 'advance' | 'follow';
  home: THREE.Vector3;
  goal: THREE.Vector3;
  aware: boolean;
  losT: number;
  hasLos: boolean;
  nextShot: number;
  burst: number;
  walk: number;
  speed: number;
  stuck: number;
  sideT: number;
  side: number;
  fixed: boolean;
  zone: number;
  pref: number;
  fall: number;
  target: Actor | null;
  thinkT: number;
  crouch: number;
  aim: number;
  vx: number;
  vz: number;
  gun: GunKind;
  label: string;
}

interface Rocket {
  m: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  own: boolean;
}

interface Grenade {
  m: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
}

interface Building {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

interface Cache {
  pos: THREE.Vector3;
  state: 0 | 1 | 2;
  fuse: number;
  mesh: THREE.Object3D;
  box: Box;
}

const LOOKS: Record<string, SoldierLook[]> = {
  basraFoe: [
    { model: 'iraqi', tint: 0xffdca0, uniform: 0x7d7450, uniformB: 0x5b5a38, vest: 0x5e5a3c, skin: 0xa07a5e, head: 'helmet', headColor: 0x4f5238, gun: 'g3', beard: true },
    { uniform: 0x74704e, uniformB: 0x74704e, vest: 0x4d4b33, skin: 0x8d6a50, head: 'wrap', headColor: 0xcfc8b6, check: true, gun: 'akm', beard: true },
    { uniform: 0x6b6a4a, uniformB: 0x4b4d33, vest: 0x55523a, skin: 0x967156, head: 'cap', headColor: 0x5b5a3e, gun: 'g3' },
  ],
  basraAlly: [
    { model: 'iraqi', uniform: 0x4f5c38, uniformB: 0x4f5c38, vest: 0x3c482b, skin: 0xa07a5e, head: 'helmet', headColor: 0x3d4a2c, gun: 'akm' },
    { model: 'iraqi', tint: 0xd9dccb, uniform: 0x566038, uniformB: 0x566038, vest: 0x41492e, skin: 0x8d6a50, head: 'cap', headColor: 0x2f3a26, gun: 'akm' },
  ],
  fallFoe: [
    { model: 'insurgent', uniform: 0x5a5040, uniformB: 0x5a5040, vest: 0x2a2a2a, skin: 0x8d6a50, head: 'wrap', headColor: 0x2c2c2e, gun: 'akm' },
    { model: 'militia', uniform: 0x3f4650, uniformB: 0x3f4650, vest: 0x4a4334, skin: 0x99755a, head: 'cap', headColor: 0x26282c, gun: 'akm', beard: true },
    { uniform: 0x2f3034, uniformB: 0x2f3034, vest: 0x4a4030, skin: 0x99755a, head: 'wrap', headColor: 0xb9b0a0, check: true, gun: 'akm' },
    { uniform: 0x5a5040, uniformB: 0x5a5040, vest: 0x2a2a2a, skin: 0x8d6a50, head: 'wrap', headColor: 0x2c2c2e, gun: 'akm' },
    { uniform: 0x3f4650, uniformB: 0x3f4650, vest: 0x4a4334, skin: 0x99755a, head: 'cap', headColor: 0x26282c, gun: 'akm', beard: true },
  ],
  fallAlly: [{ model: 'desert', uniform: 0xa8987a, uniformB: 0x7a6a4c, vest: 0x8a7b58, skin: 0xb18c70, head: 'helmet', headColor: 0x9a8b68, gun: 'm16', modern: true }],
  mosulFoe: [
    { model: 'insurgent', tint: 0x77736c, uniform: 0x232326, uniformB: 0x232326, vest: 0x3a342a, skin: 0x99755a, head: 'wrap', headColor: 0x18181a, gun: 'akm' },
    { model: 'militia', tint: 0xa9a59c, uniform: 0x4a4836, uniformB: 0x2f3024, vest: 0x24241f, skin: 0x8d6a50, head: 'cap', headColor: 0x202022, gun: 'akm', beard: true },
    { uniform: 0x232326, uniformB: 0x232326, vest: 0x3a342a, skin: 0x99755a, head: 'wrap', headColor: 0x18181a, gun: 'akm' },
    { uniform: 0x4a4836, uniformB: 0x2f3024, vest: 0x24241f, skin: 0x8d6a50, head: 'wrap', headColor: 0x202022, gun: 'akm' },
    { uniform: 0x54503c, uniformB: 0x3a3828, vest: 0x2b2a24, skin: 0x99755a, head: 'cap', headColor: 0x1c1c1e, gun: 'akm', beard: true },
  ],
  mosulAlly: [{ model: 'recon', patch: true, uniform: 0x5a5f42, uniformB: 0x3f4430, vest: 0x3a3e2c, skin: 0x99755a, head: 'cap', headColor: 0x3f4430, gun: 'm4', modern: true }, { model: 'cts', patch: true, uniform: 0x26282d, uniformB: 0x17181b, vest: 0x2c2d2c, skin: 0xa07a5e, head: 'helmet', headColor: 0x1f2023, gun: 'm4', modern: true }, { model: 'desert', patch: true, tint: 0xe4dcc8, uniform: 0xa8987a, uniformB: 0x7a6a4c, vest: 0x8a7b58, skin: 0x99755a, head: 'helmet', headColor: 0x9a8b68, gun: 'm4', modern: true }],
};

type Variant = 'basra' | 'fallujah' | 'mosul';

export class Infantry implements ModeImpl {
  private g: Game;
  private v: Variant;
  private env!: Env;
  // player
  private pos = new THREE.Vector3(0, 0, 0);
  private vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private eye = 1.66;
  private grounded = true;
  private hp = 100;
  private dead = false;
  private bobT = 0;
  private stepT = 0;
  private recoilP = 0;
  private recoilY = 0;
  private kick = 0;
  private bloom = 0;
  private ads = 0;
  private sprint = 0;
  private fireT = 0;
  private burstLeft = 0;
  private reloadT = 0;
  private switchT = 0;
  private switchTo = -1;
  private cur = 0;
  private weapons: Held[] = [];
  private models = new Map<GunKind, GunModel>();
  private arms!: ArmLook;
  private util!: UtilityArm;
  private act: '' | 'nade' | 'stim' = '';
  private actT = 0;
  private actDone = false;
  private stims = MAX_STIMS;
  private healLeft = 0;
  private slideT = 0;
  private slideCd = 0;
  private slideX = 0;
  private slideZ = 0;
  private boltT = 0;
  private roll = 0;
  private bodies: Ragdoll[] = [];
  private drops: Drop[] = [];
  private casings!: THREE.InstancedMesh;
  private cs: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: number; t: number }[] = [];
  private csI = 0;
  private grenades = 4;
  private vm = new THREE.Group();
  private flash!: THREE.Mesh;
  private flashT = 0;
  private swayX = 0;
  private swayY = 0;
  private bounds = { minX: -66, maxX: 66, minZ: -130, maxZ: 126 };
  private lastShotT = -9;
  // world
  private actors: Actor[] = [];
  private rockets: Rocket[] = [];
  private nades: Grenade[] = [];
  private buildings: Building[] = [];
  private crates: THREE.Vector3[] = [];
  private houses: House[] = [];
  private depot: THREE.Vector3[] | null = null;
  private fires: { x: number; y: number; z: number; s: number }[] = [];
  private hit: RayHit = { t: 0, nx: 0, ny: 0, nz: 0 };
  private tv = new THREE.Vector3();
  private tv2 = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private dust: [number, number, number] = [0.5, 0.44, 0.34];
  private alertRange = 60;
  private foeLooks: SoldierLook[];
  private allyLooks: SoldierLook[];
  // objectives
  private wave = 0;
  private waveState: 'intro' | 'fight' | 'rest' | 'done' = 'intro';
  private waveT = 4;
  private spawnQ: { t: number; kind: Actor['kind'] }[] = [];
  private shells: { x: number; z: number; t: number }[] = [];
  private zones: { pos: THREE.Vector3; label: string; done: boolean }[] = [];
  private zoneI = 0;
  private extract: THREE.Vector3 | null = null;
  private caches: Cache[] = [];
  private plantT = 0;
  private strikeCd = 0;
  private strikes: { jet: THREE.Group; t: number; tx: number; ty: number; tz: number; dx: number; dz: number; final: boolean; done: boolean }[] = [];
  private stronghold: { mesh: THREE.Mesh; box: Box; pos: THREE.Vector3; rubble: THREE.Object3D } | null = null;
  private strongholdDown = false;
  private nvg = false;
  private introT = 0;
  private said = new Set<string>();
  private flickers: THREE.PointLight[] = [];
  private engaging = 0;
  private engagingNow = 0;

  constructor(game: Game, variant: string) {
    this.g = game;
    this.v = variant as Variant;
    const g = game;
    g.camera.near = 0.08;
    g.camera.far = 900;
    g.camera.fov = 74;
    g.camera.updateProjectionMatrix();
    g.camera.rotation.order = 'YXZ';
    g.hud.radarRange = 55;
    this.foeLooks = LOOKS[this.v === 'basra' ? 'basraFoe' : this.v === 'fallujah' ? 'fallFoe' : 'mosulFoe'];
    this.allyLooks = LOOKS[this.v === 'basra' ? 'basraAlly' : this.v === 'fallujah' ? 'fallAlly' : 'mosulAlly'];
    let sleeve = 0x4c5a35;
    let glove = 0x96694a;
    let bare = true;
    let loadout: GunKind[] = ['akm', 'pkm'];
    if (this.v === 'basra') this.buildBasra();
    else {
      this.buildCity();
      if (this.v === 'fallujah') {
        sleeve = 0xa8987a;
        glove = 0x5d553f;
        bare = false;
        loadout = ['m16', 'm1014'];
      } else {
        sleeve = 0x26282d;
        glove = 0x24262a;
        bare = false;
        loadout = ['m4', 'm249'];
      }
    }
    this.arms = { sleeve, sleeveB: this.v === 'basra' ? sleeve : this.v === 'fallujah' ? 0x7a6a4c : 0x17181b, glove, bare };
    for (const id of loadout) this.weapons.push(this.hold(id, WEAPONS[id].mag, WEAPONS[id].reserve));
    this.weapons[0].model.g.visible = true;
    this.util = buildUtilityArm(this.arms);
    g.overlayScene.add(this.util.g);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: flashTex(), color: new THREE.Color(2.6, 1.8, 0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flash.visible = false;
    this.vm.add(this.flash);
    this.casings = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.005, 0.032, 8), new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.95 }), 48);
    this.casings.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 48; i++) {
      this.casings.setMatrixAt(i, zero);
      this.cs.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0, t: 0 });
    }
    g.scene.add(this.casings);
    g.overlayScene.add(this.vm);
    const night = this.v === 'fallujah';
    g.overlayScene.add(new THREE.HemisphereLight(night ? 0x8fa6d8 : 0xffffff, 0x554433, night ? 0.95 : 0.8));
    const dl = new THREE.DirectionalLight(this.v === 'basra' ? 0xffb070 : night ? 0x9fb4e0 : 0xfff2dd, night ? 0.8 : 2.6);
    dl.position.set(this.v === 'basra' ? -2.2 : 1.2, 2, 0.6);
    g.overlayScene.add(dl);
    this.hp = 100;
    g.hud.hpMax = 100;
  }

  /* ───────────── helpers ───────────── */

  private spawn(team: 0 | 1, kind: Actor['kind'], mode: Actor['mode'], x: number, z: number, y = 0, zone = -1): Actor {
    const looks = team === 1 ? this.foeLooks : this.allyLooks;
    const base = looks[Math.floor(Math.random() * looks.length)];
    const gun: GunKind = kind === 'rpg' ? 'rpg7' : kind === 'sniper' ? 'svd' : team === 1 && Math.random() < 0.13 ? 'pkm' : base.gun ?? 'akm';
    const look: SoldierLook = { ...base, launcher: kind === 'rpg', gun };
    const s = buildSoldier(look);
    s.g.position.set(x, y, z);
    this.g.scene.add(s.g);
    const a: Actor = {
      s, pos: new THREE.Vector3(x, y, z), yaw: rand(6.28), hp: team === 1 ? 100 : 9999, team, alive: true, deadT: 0, kind, mode,
      home: new THREE.Vector3(x, y, z), goal: new THREE.Vector3(x, y, z), aware: mode === 'advance', losT: rand(0.4), hasLos: false,
      nextShot: rand(0.6, 2.2), burst: 0, walk: rand(6), speed: rand(3.3, 4.3), stuck: 0, sideT: 0, side: 1, fixed: y > 0.5, zone, pref: rand(12, 30),
      fall: Math.random() < 0.5 ? 1 : -1, target: null, thinkT: rand(0.5), crouch: 0, aim: 0, vx: 0, vz: 0, gun,
      label: kind === 'rpg' ? 'RPG gunner' : kind === 'sniper' ? 'Marksman' : 'Rifleman',
    };
    if (kind === 'sniper') a.pref = 90;
    this.actors.push(a);
    return a;
  }

  private free(x: number, z: number, m = 0.6): boolean {
    for (const b of this.g.col.boxes) if (b.minY < 2 && x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m) return false;
    return true;
  }

  private crate(b: Batch, x: number, z: number) {
    const m = std(0x4a5236, 0.9, 0.05);
    b.box(m, 1.3, 0.6, 0.7, x, 0.3, z, 0.2);
    b.box(m, 1.1, 0.5, 0.6, x + 0.1, 0.85, z, -0.3);
    b.box(std(0xd9c26a, 0.7, 0.1), 0.5, 0.06, 0.72, x, 0.45, z, 0.2);
    this.g.col.add(x, 0, z, 1.4, 1.1, 0.9);
    this.crates.push(new THREE.Vector3(x, 0, z));
  }

  private explode(x: number, y: number, z: number, radius: number, dmg: number, playerMul = 1) {
    const g = this.g;
    g.fx.explosion(x, y, z, radius / 6, this.dust);
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    sfx.explosion(clamp(1.2 - d / 120, 0.15, 1));
    g.shake(clamp(1.6 - d / 22, 0, 1.6));
    for (const a of this.actors) {
      if (!a.alive || a.team === 0) continue;
      const dd = Math.hypot(a.pos.x - x, a.pos.y - y, a.pos.z - z);
      if (dd < radius) {
        a.aware = true;
        const k = 1 - dd / radius;
        this.damage(a, dmg * k * 1.4, false, this.tv.set(a.pos.x - x, 0.9 + (a.pos.y + 0.6 - y), a.pos.z - z).normalize().multiplyScalar(3.5 + k * 7).clone(), null, true);
      }
    }
    for (const r of this.bodies) if (r.pos.distanceTo(this.tv.set(x, y, z)) < radius) r.push(this.tv, 6, radius);
    if (d < radius && playerMul > 0 && !this.dead) {
      const cover = g.col.los(x, y + 0.6, z, this.pos.x, this.pos.y + this.eye * 0.6, this.pos.z) ? 1 : 0.25;
      this.hurt(dmg * 0.55 * (1 - d / radius) * playerMul * cover, x, z);
    }
  }

  private damage(a: Actor, d: number, head: boolean, impulse?: THREE.Vector3, at: THREE.Vector3 | null = null, blast = false) {
    if (!a.alive) return;
    a.hp -= d;
    a.aware = true;
    a.s.flinch = Math.min(1, a.s.flinch + 0.7);
    if (a.hp <= 0) {
      this.kill(a, impulse ?? new THREE.Vector3(), at, blast);
      const h = this.g.hud;
      h.kills++;
      h.score += head ? 150 : 100;
      if (head) h.headshots++;
      this.g.feed(head ? `HEADSHOT · ${a.label}` : `${a.label} down`, head ? 'head' : 'kill');
      sfx.kill();
      for (const o of this.actors) if (o.team === 1 && o.alive && o.pos.distanceToSquared(a.pos) < 400) o.aware = true;
    }
  }

  /** Hand the body over to the ragdoll solver and drop what it was carrying. */
  private kill(a: Actor, impulse: THREE.Vector3, at: THREE.Vector3 | null, blast: boolean) {
    const g = this.g;
    a.alive = false;
    a.deadT = 0;
    a.s.g.updateMatrixWorld(true);
    const gun = a.s.gun;
    const gp = gun.getWorldPosition(new THREE.Vector3());
    const gq = gun.getWorldQuaternion(new THREE.Quaternion());
    gun.removeFromParent();
    const def = WEAPONS[a.gun];
    gun.position.copy(gp);
    gun.quaternion.copy(gq);
    g.scene.add(gun);
    this.addDrop({ def, ammo: a.gun === 'rpg7' ? 1 : Math.ceil(def.mag * rand(0.4, 1)), reserve: a.gun === 'rpg7' ? 1 : def.mag, m: gun, vel: new THREE.Vector3(a.vx * 0.5 + rand(-1, 1), rand(0.8, 2.2), a.vz * 0.5 + rand(-1, 1)).addScaledVector(impulse, 0.25), spin: rand(-5, 5), rest: false, t: 0 });
    if (Math.random() < 0.22) {
      const kit = this.medKit();
      kit.position.set(a.pos.x, a.pos.y + 0.9, a.pos.z);
      g.scene.add(kit);
      this.addDrop({ def: null, ammo: 1, reserve: 0, m: kit, vel: new THREE.Vector3(rand(-1.5, 1.5), 2, rand(-1.5, 1.5)), spin: rand(-4, 4), rest: false, t: 0 });
    }
    this.bodies.push(new Ragdoll(g.scene, a.s, g.col, new THREE.Vector3(a.vx, 0, a.vz), impulse, at, blast));
    if (this.bodies.length > (g.settings.quality === 'low' ? 9 : 18)) this.bodies.shift()!.dispose();
  }

  private medKit(): THREE.Group {
    const k = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.14), std(0x3f5a3a, 0.8, 0.05));
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.004, 0.028), std(0xeef5ee, 0.6, 0, { emissive: 0x7dff9a, emissiveIntensity: 0.5 }));
    c1.position.y = 0.047;
    const c2 = c1.clone();
    c2.rotation.y = Math.PI / 2;
    b.castShadow = true;
    k.add(b, c1, c2);
    return k;
  }

  private addDrop(d: Drop) {
    this.drops.push(d);
    if (this.drops.length > 26) this.g.scene.remove(this.drops.shift()!.m);
  }

  private hold(id: GunKind, ammo: number, reserve: number): Held {
    let model = this.models.get(id);
    if (!model) {
      model = buildViewGun(id, this.arms);
      this.models.set(id, model);
      this.vm.add(model.g);
    }
    model.g.visible = false;
    model.mag.visible = true;
    return { def: WEAPONS[id], ammo, reserve, model };
  }

  /** Swap the weapon in hand for one on the ground. */
  private take(d: Drop) {
    const g = this.g;
    const old = this.weapons[this.cur];
    old.model.g.visible = false;
    const m = worldGun(old.def.id);
    m.position.copy(this.pos).addScaledVector(this.fwd, 0.5);
    m.position.y = this.pos.y + this.eye - 0.35;
    m.rotation.set(0, this.yaw, 0);
    g.scene.add(m);
    this.addDrop({ def: old.def, ammo: old.ammo, reserve: old.reserve, m, vel: new THREE.Vector3(this.fwd.x * 2.4, 1.5, this.fwd.z * 2.4), spin: 3, rest: false, t: 0 });
    this.weapons[this.cur] = this.hold(d.def!.id, d.ammo, d.reserve);
    this.weapons[this.cur].model.g.visible = true;
    g.scene.remove(d.m);
    this.drops.splice(this.drops.indexOf(d), 1);
    this.switchT = 0.3;
    this.switchTo = -1;
    this.reloadT = 0;
    this.burstLeft = 0;
    sfx.pickup();
    g.feed(`Picked up ${d.def!.name}`, 'info');
  }

  private updateDrops(dt: number) {
    const g = this.g;
    let best: Drop | null = null;
    let bd = 2.1;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      const p = d.m.position;
      if (!d.rest) {
        d.vel.y -= 13 * dt;
        const sp = d.vel.length();
        const n = this.tv.copy(d.vel).divideScalar(sp || 1);
        if (sp > 0.1 && g.col.raycast(p.x, p.y, p.z, n.x, n.y, n.z, sp * dt + 0.05, this.hit)) {
          if (this.hit.ny > 0.5) {
            d.rest = true;
            p.addScaledVector(n, Math.max(0, this.hit.t - 0.03));
            // lie flat on its side
            const yaw = new THREE.Euler().setFromQuaternion(d.m.quaternion, 'YXZ').y;
            d.m.rotation.set(0, yaw, d.def ? Math.PI / 2 : 0, 'YXZ');
            p.y += d.def ? 0.0 : 0.03;
          } else {
            d.vel.x *= -0.3;
            d.vel.z *= -0.3;
          }
        } else {
          p.addScaledVector(d.vel, dt);
          d.m.rotateY(d.spin * dt);
          d.m.rotateZ(d.spin * 0.8 * dt);
          if (p.y < 0.03) {
            p.y = 0.03;
            d.vel.y = 0;
          }
        }
      }
      if (this.dead) continue;
      const dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      if (Math.abs(p.y - this.pos.y) > 1.8) continue;
      if (!d.def) {
        if (dist < 1.3 && d.t > 0.4 && this.stims < MAX_STIMS) {
          this.stims++;
          g.scene.remove(d.m);
          this.drops.splice(i, 1);
          sfx.pickup();
          g.feed('Stim collected', 'info');
        }
        continue;
      }
      const same = this.weapons.find((w) => w.def === d.def);
      if (same) {
        if (dist < 1.4 && d.t > 0.6 && same.reserve < same.def.reserve) {
          const n = d.ammo + d.reserve;
          same.reserve = Math.min(same.def.reserve, same.reserve + n);
          g.scene.remove(d.m);
          this.drops.splice(i, 1);
          sfx.pickup();
          g.feed(`+${n} ${d.def.name}`, 'info');
        }
        continue;
      }
      if (d.t < 0.5 || dist > bd) continue;
      // favour what the player is looking at
      const dir = (p.x - this.pos.x) * this.fwd.x + (p.z - this.pos.z) * this.fwd.z;
      if (dir < -0.3) continue;
      bd = dist;
      best = d;
    }
    const b = best as Drop | null;
    if (b && !this.act && !g.hud.prompt) {
      g.hud.prompt = `E  — PICK UP ${b.def!.name}`;
      if (g.input.hit('KeyE')) this.take(b);
    }
  }

  private eject() {
    const c = this.cs[this.csI];
    this.csI = (this.csI + 1) % this.cs.length;
    const o = this.g.camera.position;
    c.p.copy(o).addScaledVector(this.fwd, lerp(0.55, 0.75, this.ads)).addScaledVector(this.right, lerp(0.24, 0.12, this.ads)).addScaledVector(this.up, lerp(-0.13, -0.05, this.ads));
    c.v.set(this.vel.x, 0, this.vel.z).addScaledVector(this.right, rand(1.8, 2.8)).addScaledVector(this.up, rand(1.1, 2)).addScaledVector(this.fwd, rand(-0.5, 0.3));
    c.r.set(rand(6), rand(6), rand(6));
    c.w = rand(12, 30);
    c.t = 4;
  }

  private updateCasings(dt: number) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = this.tv.set(1, 1, 1);
    for (let i = 0; i < this.cs.length; i++) {
      const c = this.cs[i];
      if (c.t <= 0) continue;
      c.t -= dt;
      c.v.y -= 9.8 * dt;
      c.p.addScaledVector(c.v, dt);
      const fl = this.pos.y + 0.012;
      if (c.p.y < fl) {
        c.p.y = fl;
        if (c.v.y < -1.4 && i % 3 === 0) sfx.casing();
        c.v.y *= -0.32;
        c.v.x *= 0.5;
        c.v.z *= 0.5;
        c.w *= 0.4;
      }
      c.r.x += c.w * dt;
      c.r.z += c.w * 0.7 * dt;
      if (c.t <= 0) m.makeScale(0, 0, 0);
      else m.compose(c.p, q.setFromEuler(c.r), one);
      this.casings.setMatrixAt(i, m);
    }
    this.casings.instanceMatrix.needsUpdate = true;
  }

  private hurt(d: number, sx: number, sz: number) {
    if (this.dead || this.g.over) return;
    this.hp -= d;
    this.g.hurtFrom(sx, sz, this.pos.x, this.pos.z, this.yaw);
    sfx.hurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.g.finish(false, 'You were killed in action.', 2.6);
    }
  }

  /* ───────────── BASRA ───────────── */

  private buildBasra() {
    const g = this.g;
    this.dust = [0.45, 0.36, 0.26];
    this.env = setupEnv(g, {
      top: 0x2c3d60, horizon: 0xe5925a, fog: 0xa67858, fogDensity: 0.0052, sunDir: [-0.85, 0.2, -0.45], sunColor: 0xffa862, sunInt: 2.6,
      hemiSky: 0x9fb0d8, hemiGround: 0x6a543c, hemiInt: 1.25, exposure: 1.1, shadowHalf: 55, sunGlow: 1.6, clouds: 0.62, cloudColor: 0xc98468, envInt: 0.5, grade: [0.94, 0.98, 1.1, 1.06, 1.0, 0.92],
    });
    const b = new Batch();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: sandTex(0x8d7a5a, 'mud'), roughness: 1 }));
    (ground.material as THREE.MeshStandardMaterial).map!.repeat.set(110, 110);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.scene.add(ground);
    const bag = new THREE.MeshStandardMaterial({ map: sandbagTex(), roughness: 1 });
    const timber = std(0x4a3a28, 1, 0);
    // trench line
    for (let x = -68; x <= 68; x += 8) {
      if (Math.abs(x - 12) < 1 || Math.abs(x + 36) < 1) continue;
      const h = 1.15 + (Math.abs(x) % 16 === 0 ? 0.15 : 0);
      b.box(bag, 7.6, h, 0.9, x, h / 2, 42, 0, 1.2);
      g.col.add(x, 0, 42, 7.6, h, 0.9);
    }
    // rear berm
    for (let x = -68; x <= 68; x += 17) {
      b.box(bag, 12, 0.8, 0.8, x, 0.4, 52, 0, 1.2);
      g.col.add(x, 0, 52, 12, 0.8, 0.8);
    }
    // bunkers
    for (const bx of [-28, 30]) {
      b.box(bag, 6.5, 2.3, 0.9, bx, 1.15, 49, 0, 1.2);
      b.box(bag, 0.9, 2.3, 4.6, bx - 2.8, 1.15, 47, 0, 1.2);
      b.box(bag, 0.9, 2.3, 4.6, bx + 2.8, 1.15, 47, 0, 1.2);
      b.box(timber, 7.4, 0.3, 5.8, bx, 2.45, 47, 0);
      b.box(bag, 7, 0.4, 5.4, bx, 2.8, 47, 0, 1.2);
      g.col.add(bx, 0, 49, 6.5, 2.3, 0.9);
      g.col.add(bx - 2.8, 0, 47, 0.9, 2.3, 4.6);
      g.col.add(bx + 2.8, 0, 47, 0.9, 2.3, 4.6);
    }
    for (const [x, z, r] of [[-34, 78, 0.12], [30, 82, -0.1]]) {
      const t = buildGrad();
      t.position.set(x, 0, z);
      t.rotation.y = r;
      g.scene.add(t);
    }
    placeBuilding(g, 'hut', 4, 92, Math.PI, 1, 0.6, 0.3);
    placeProp(g, 'd30', -14, 0, 60, 0.15);
    placeProp(g, 'd30', 18, 0, 61, -0.2);
    this.crate(b, 0, 49.5);
    this.crate(b, -44, 49.5);
    this.crate(b, 46, 49.5);
    // no-man's-land cover
    const mound = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const mud = new THREE.MeshStandardMaterial({ map: sandTex(0x7d6a4c, 'mud2'), roughness: 1 });
    for (let i = 0; i < 20; i++) {
      const x = rand(-62, 62);
      const z = rand(-70, 26);
      const w = rand(3.5, 6);
      b.add(mound, mud, x, 0, z, 0, rand(3), 0, w * 0.62, 1.25, 1.5);
      g.col.add(x, 0, z, w * 0.9, 1.0, 1.3);
    }
    const burnt = 0x1e1b18;
    for (const [x, z, r] of [[-22, -8, 0.6], [26, -34, -0.4], [4, 12, 2.2]]) {
      const t = buildTank('t72', burnt);
      t.g.position.set(x, 0, z);
      t.g.rotation.y = r;
      t.turret.rotation.y = rand(-1, 1);
      t.gun.rotation.x = -0.12;
      g.scene.add(t.g);
      g.col.add(x, 0, z, 5.2, 2.2, 5.2);
      this.fires.push({ x, y: 2, z, s: 1 });
    }
    // craters
    const craterM = new THREE.MeshBasicMaterial({ map: softTex(), color: 0x1c140c, transparent: true, depthWrite: false, opacity: 0.8 });
    for (let i = 0; i < 46; i++) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), craterM);
      c.rotation.x = -Math.PI / 2;
      c.position.set(rand(-70, 70), 0.02 + i * 0.0004, rand(-90, 60));
      c.scale.setScalar(rand(3, 8));
      g.scene.add(c);
    }
    // marsh water + reeds
    const water = new THREE.MeshStandardMaterial({ color: 0x3a4a52, roughness: 0.08, metalness: 0.85 });
    const reedG = new THREE.ConeGeometry(0.05, 1, 4);
    const reedM = std(0x6f6a36, 1, 0);
    for (let i = 0; i < 9; i++) {
      const x = rand(-90, 90);
      const z = rand(-150, 10);
      const r = rand(7, 20);
      const w = new THREE.Mesh(new THREE.CircleGeometry(r, 18), water);
      w.rotation.x = -Math.PI / 2;
      w.scale.y = rand(0.4, 0.8);
      w.position.set(x, 0.03, z);
      g.scene.add(w);
      for (let k = 0; k < 40; k++) {
        const a = rand(6.28);
        const rr = r * rand(0.7, 1.1);
        b.add(reedG, reedM, x + Math.cos(a) * rr, 0.6, z + Math.sin(a) * rr * 0.6, rand(-0.15, 0.15), 0, rand(-0.15, 0.15), 1, rand(1.2, 2.4), 1);
      }
    }
    // wire
    const post = std(0x3a3028, 1, 0);
    const wire = std(0x55504a, 0.6, 0.6);
    for (const wz of [22, -6, -40]) {
      for (let x = -66; x <= 66; x += 4) {
        b.box(post, 0.08, 1.3, 0.08, x, 0.65, wz + rand(-0.3, 0.3), 0, 0, rand(-0.2, 0.2), rand(-0.2, 0.2));
        b.box(wire, 4.1, 0.02, 0.02, x + 2, 0.5, wz, 0, 0, 0, 0.12);
        b.box(wire, 4.1, 0.02, 0.02, x + 2, 1.05, wz, 0, 0, 0, -0.12);
      }
    }
    for (let i = 0; i < 26; i++) {
      const x = rand(-110, 110);
      const z = Math.random() < 0.6 ? rand(56, 110) : rand(-150, 30);
      if (Math.abs(x) < 70 && z > 36 && z < 56) continue;
      addPalm(b, x, z, rand(6, 10), Math.random() < 0.45);
    }
    b.build(g.scene);
    // distant fires on horizon
    for (const [x, z] of [[-120, -260], [60, -300], [190, -220]]) this.fires.push({ x, y: 0, z, s: 7 });
    this.pos.set(4, 0, 45);
    this.yaw = 0;
    this.bounds = { minX: -66, maxX: 66, minZ: -14, maxZ: 62 };
    for (const x of [-52, -34, -16, 20, 38, 56]) {
      const a = this.spawn(0, 'rifle', 'hold', x, 43.6);
      a.yaw = Math.PI;
    }
    g.setObjective('Hold the trench line', 'Stand to — they come at dusk');
    this.alertRange = 200;
    g.hud.wave = '';
  }

  private updateBasra(dt: number) {
    const g = this.g;
    const total = 4;
    const foes = this.actors.filter((a) => a.team === 1 && a.alive).length;
    this.waveT -= dt;
    if (this.waveState === 'intro' || this.waveState === 'rest') {
      if (this.waveT <= 0) {
        this.wave++;
        this.waveState = 'fight';
        const n = Math.round([8, 11, 14, 17][this.wave - 1] * [0.75, 1, 1.25][g.settings.difficulty]);
        for (let i = 0; i < n; i++) {
          const rpg = this.wave >= 3 && i % 6 === 5;
          this.spawnQ.push({ t: g.time + Math.floor(i / 4) * rand(2.5, 4) + rand(1), kind: rpg ? 'rpg' : 'rifle' });
        }
        g.banner(`WAVE ${this.wave} / ${total}`, ['Infantry advancing across the marsh', 'They are coming again', 'Rocket teams among them — watch the smoke trails', 'Everything they have left'][this.wave - 1], 3.5);
        g.say('SERGEANT', ['Here they come! Pick your targets!', 'Second wave! Do not let them reach the wire!', 'RPGs! Keep your heads down between bursts!', 'Last push! Hold, hold the line!'][this.wave - 1]);
        g.hud.wave = `WAVE ${this.wave}/${total}`;
      }
    } else if (this.waveState === 'fight') {
      for (let i = this.spawnQ.length - 1; i >= 0; i--) {
        if (this.spawnQ[i].t <= g.time) {
          const q = this.spawnQ.splice(i, 1)[0];
          const a = this.spawn(1, q.kind, 'advance', rand(-58, 58), rand(-118, -100));
          a.pref = rand(10, 34);
          a.goal.set(clamp(a.pos.x + rand(-20, 20), -60, 60), 0, rand(26, 38));
        }
      }
      g.setObjective('Hold the trench line', `Hostiles in the open: ${foes + this.spawnQ.length}`);
      if (this.spawnQ.length === 0 && foes === 0) {
        if (this.wave >= total) {
          this.waveState = 'done';
          g.say('SERGEANT', 'They are pulling back. It is over... for tonight.');
          g.finish(true, 'The line held.', 4);
        } else {
          this.waveState = 'rest';
          this.waveT = 9;
          g.say('SERGEANT', 'Artillery! Get down! Resupply while you can!');
          g.setObjective('Take cover — incoming artillery', 'Resupply at the ammunition crates (E)');
          for (let i = 0; i < 6; i++) {
            const near = i % 3 === 2;
            this.shells.push({ x: near ? this.pos.x + rand(-14, 14) : rand(-60, 60), z: near ? this.pos.z + rand(-16, -6) : rand(0, 38), t: g.time + 1 + i * 1.1 + rand(0.5) });
          }
        }
      }
      if (Math.random() < dt * 0.09) this.shells.push({ x: rand(-60, 60), z: rand(-30, 34), t: g.time + rand(0.5) });
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      if (s.t > 0 && g.time >= s.t) {
        sfx.whistle(1.3);
        s.t = -(g.time + 1.3);
      } else if (s.t < 0 && g.time >= -s.t) {
        this.explode(s.x, 0.2, s.z, 9, 110, this.eye < 1.3 ? 0.5 : 1);
        this.shells.splice(i, 1);
      }
    }
  }

  /* ───────────── CITY (Fallujah / Mosul) ───────────── */

  private buildCity() {
    const g = this.g;
    const night = this.v === 'fallujah';
    const ruined = this.v === 'mosul';
    if (night) {
      this.env = setupEnv(g, {
        top: 0x04070e, horizon: 0x121c2e, fog: 0x080d16, fogDensity: 0.011, sunDir: [0.45, 0.75, 0.35], sunColor: 0x8ea8dc, sunInt: 1.15,
        hemiSky: 0x4a6292, hemiGround: 0x14141c, hemiInt: 1.5, stars: true, exposure: 1.05, shadowHalf: 50, sunGlow: 0.5, clouds: 0.4, cloudColor: 0x1b2538, envInt: 0.6, grade: [0.9, 1.0, 1.14, 1.05, 1.0, 0.94],
      });
      this.dust = [0.085, 0.08, 0.075];
      this.alertRange = 42;
    } else {
      this.env = setupEnv(g, {
        top: 0x6b8cb0, horizon: 0xdccfb2, fog: 0xcdbf9e, fogDensity: 0.0085, sunDir: [0.4, 0.82, 0.3], sunColor: 0xfff0d2, sunInt: 3.1,
        hemiSky: 0xdfe8f5, hemiGround: 0x8a7b62, hemiInt: 0.95, exposure: 1.12, shadowHalf: 50, sunGlow: 1.2, clouds: 0.5, cloudColor: 0xf4ecdc, envInt: 0.5, grade: [0.95, 0.99, 1.08, 1.04, 1.0, 0.94],
      });
      this.dust = [0.6, 0.55, 0.45];
      this.alertRange = 58;
    }
    const b = new Batch();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ map: sandTex(ruined ? 0x9c917c : 0x857761, 'street'), roughness: 1 }));
    (ground.material as THREE.MeshStandardMaterial).map!.repeat.set(90, 90);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.scene.add(ground);
    const asph = new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
    asph.map!.repeat.set(2, 75);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8, 300), asph);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.015;
    road.receiveShadow = true;
    g.scene.add(road);

    const palette = ruined ? [0xa89d88, 0x9a917f, 0xb3a68c, 0x8f8a80, 0xa3957a] : [0xb9a888, 0xa89a80, 0xc4b79b, 0x9c8f7a, 0xae9f84];
    const facades = palette.map((c, i) => {
      const t = facadeTex(c, i % 3, ruined);
      return new THREE.MeshStandardMaterial({ map: t.map, roughness: 0.95, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: night ? 0.9 : 0 });
    });
    const conc = new THREE.MeshStandardMaterial({ map: concreteTex(ruined ? 0x8d887c : 0x9a968c), roughness: 1 });
    const rub = new THREE.MeshStandardMaterial({ map: rubbleTex(), roughness: 1 });
    const door = std(0x3a4a52, 0.7, 0.3);
    const bagM = new THREE.MeshStandardMaterial({ map: sandbagTex(), roughness: 1 });

    const building = (x: number, z: number, w: number, d: number, h: number) => {
      const m = facades[Math.floor(Math.random() * facades.length)];
      b.box(m, w, h, d, x, h / 2, z, 0, 6);
      b.box(conc, w + 0.3, 0.25, d + 0.3, x, h + 0.12, z, 0, 4);
      b.box(conc, w, 0.55, 0.25, x, h + 0.5, z - d / 2 + 0.12, 0, 4);
      b.box(conc, w, 0.55, 0.25, x, h + 0.5, z + d / 2 - 0.12, 0, 4);
      b.box(conc, 0.25, 0.55, d, x - w / 2 + 0.12, h + 0.5, z, 0, 4);
      b.box(conc, 0.25, 0.55, d, x + w / 2 - 0.12, h + 0.5, z, 0, 4);
      const sx = x > 0 ? -1 : 1;
      b.box(door, 0.12, 2.1, 1.1, x + (sx * w) / 2, 1.05, z + rand(-d / 4, d / 4));
      if (Math.random() < 0.5) b.box(std(0x7f8890, 0.5, 0.5), 1.2, 1.1, 1.2, x + rand(-w / 4, w / 4), h + 0.8, z + rand(-d / 4, d / 4));
      if (ruined && h > 6 && Math.random() < 0.5) {
        // collapsed upper corner
        b.box(rub, w * 0.6, 1.2, d * 0.5, x + w * 0.2, h + 0.5, z - d * 0.2, 0.3, 2, 0.12, 0.2);
      }
      g.col.add(x, 0, z, w, h + 0.75, d);
      this.buildings.push({ x, z, w, d, h });
    };
    const rubble = (x: number, z: number, s: number) => {
      for (let i = 0; i < 6; i++) b.box(rub, rand(0.8, 2.2) * s, rand(0.4, 1.0) * s, rand(0.8, 2.2) * s, x + rand(-1.4, 1.4) * s, 0.3 * s, z + rand(-1.4, 1.4) * s, rand(3), 2, rand(-0.4, 0.4), rand(-0.4, 0.4));
      g.col.add(x, 0, z, 2.6 * s, 0.75 * s, 2.6 * s);
    };
    const barrier = (x: number, z: number, alongX: boolean) => {
      b.box(conc, alongX ? 2.6 : 0.55, 1.0, alongX ? 0.55 : 2.6, x, 0.5, z, 0, 2);
      g.col.add(x, 0, z, alongX ? 2.6 : 0.55, 1.0, alongX ? 0.55 : 2.6);
    };
    const bags = (x: number, z: number, alongX: boolean) => {
      b.box(bagM, alongX ? 2.4 : 0.7, 1.0, alongX ? 0.7 : 2.4, x, 0.5, z, 0, 1.2);
      g.col.add(x, 0, z, alongX ? 2.4 : 0.7, 1.0, alongX ? 0.7 : 2.4);
    };
    const car = (x: number, z: number, ry: number) => {
      const burnt = Math.random() < (ruined ? 0.8 : 0.5);
      addCar(b, x, z, ry, [0xb8b2a2, 0x7a2f27, 0x2d4a66, 0xd6d0c0][Math.floor(rand(4))], burnt);
      const along = Math.abs(Math.sin(ry)) > 0.7;
      g.col.add(x, 0, z, along ? 4.3 : 1.8, 1.35, along ? 1.8 : 4.3);
      if (burnt && Math.random() < 0.35) this.fires.push({ x, y: 1.2, z, s: 0.8 });
    };
    const wallBox = (x: number, z: number, w: number, d: number) => {
      b.box(conc, w, 2.3, d, x, 1.15, z, 0, 3);
      g.col.add(x, 0, z, w, 2.3, d);
    };
    const courtyard = (x: number, z: number, w: number, d: number) => {
      const gap = 2.6;
      const sw = (w - gap) / 2;
      const sd = (d - gap) / 2;
      for (const sz of [-1, 1]) {
        wallBox(x - gap / 2 - sw / 2, z + (sz * d) / 2, sw, 0.3);
        wallBox(x + gap / 2 + sw / 2, z + (sz * d) / 2, sw, 0.3);
      }
      for (const sx of [-1, 1]) {
        wallBox(x + (sx * w) / 2, z - gap / 2 - sd / 2, 0.3, sd);
        wallBox(x + (sx * w) / 2, z + gap / 2 + sd / 2, 0.3, sd);
      }
      if (Math.random() < 0.6) addPalm(b, x + rand(-3, 3), z + rand(-3, 3), rand(5, 8), ruined && Math.random() < 0.5);
      if (ruined) rubble(x + rand(-3, 3), z + rand(-3, 3), 0.9);
    };

    const rowsZ = [95, 55, 15, -25, -65, -105];
    let turn = 0;
    for (const cz of rowsZ) {
      // one enterable house per block, alternating sides of the main street
      turn++;
      const hx = turn % 2 ? -12 : 12;
      const hz = cz + (turn % 3 ? 7.5 : -7.5);
      for (const cx of [-19, 19]) {
        if (cx === -19 && cz === -25) {
          this.depot = addWarehouse(g, b, cx, cz);
          if (this.depot) continue;
        }
        if (cx === 19 && cz === 15 && placeBuilding(g, 'hut', cx, cz, 0, 1.25, 0.5, 0.3)) continue;
        for (const lx of [-7, 7]) {
          for (const lz of [-7.5, 7.5]) {
            const x = cx + lx;
            const z = cz + lz;
            if (Math.abs(x - hx) < 1 && Math.abs(z - hz) < 1) {
              this.houses.push(addHouse(g, b, x, z, x > 0 ? 1 : -1, 12.4, 12.6, ruined && turn % 2 === 0, night));
              continue;
            }
            const r = Math.random();
            if (r < 0.66) {
              const w = 14 - rand(0.5, 3);
              const d = 15 - rand(0.5, 3);
              building(x, z, w, d, 3 * Math.floor(rand(1, ruined ? 4.2 : 3.6)));
            } else if (r < 0.86) courtyard(x, z, 12, 13);
            else if (ruined) {
              rubble(x, z, 1.8);
              rubble(x + rand(-4, 4), z + rand(-4, 4), 1.1);
            } else {
              car(x + rand(-2, 2), z + rand(-2, 2), rand(3));
              addPalm(b, x + rand(-5, 5), z + rand(-5, 5), rand(5, 8));
            }
          }
        }
      }
      for (const cx of [-55.5, 55.5]) {
        if (turn % 2 === (cx > 0 ? 1 : 0) && placeBuilding(g, 'desertblock', cx + (cx > 0 ? -1 : 1), cz + 2, cx > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0)) continue;
        for (const lz of [-7.5, 7.5]) building(cx, cz + lz, 23, 14.6 - rand(2), 3 * Math.floor(rand(2, 5)));
      }
    }
    // perimeter
    for (let x = -60; x <= 60; x += 24) {
      building(x, 141, 23, 14, 3 * Math.floor(rand(2, 5)));
      if (!(ruined && Math.abs(x) < 20)) building(x, -144, 23, 14, 3 * Math.floor(rand(2, 5)));
    }
    g.col.add(-70, 0, 0, 2, 30, 320);
    g.col.add(70, 0, 0, 2, 30, 320);
    g.col.add(0, 0, 134.6, 160, 30, 2);
    g.col.add(0, 0, -137.6, 160, 30, 2);
    this.buildings = this.buildings.filter((q) => Math.abs(q.z) < 125);

    if (ruined) for (const [x, z] of [[20, 35], [-21, -46]]) if (this.free(x, z, 3)) placeBuilding(g, 'ruin', x, z, 0, 0.55, 1.2);
    // street dressing
    const crossZ = [115, 75, 35, -5, -45, -85, -125];
    for (const z of crossZ) {
      for (let i = 0; i < 3; i++) {
        const x = rand(-60, 60);
        const r = Math.random();
        const zz = z + rand(-3, 3);
        if (!this.free(x, zz, 2.5) || (Math.abs(x) < 6 && z > 105)) continue;
        if (r < 0.4) car(x, zz, Math.random() < 0.5 ? 0 : Math.PI / 2);
        else if (r < 0.7) barrier(x, zz, Math.random() < 0.5);
        else rubble(x, zz, ruined ? 1.3 : 0.8);
      }
    }
    for (let z = 100; z > -120; z -= 13) {
      for (const sx of [-38, 0, 38]) {
        if (Math.random() < 0.55) continue;
        const x = sx + rand(-3.4, 3.4);
        const zz = z + rand(-4, 4);
        if (!this.free(x, zz, 2.5)) continue;
        const r = Math.random();
        if (r < 0.35) car(x, zz, rand(-0.3, 0.3));
        else if (r < 0.65) barrier(x, zz, true);
        else rubble(x, zz, ruined ? 1.2 : 0.7);
      }
    }
    // utility poles + wires
    const pole = std(0x4a3d2e, 1, 0);
    for (let z = 110; z > -125; z -= 20) {
      b.box(pole, 0.18, 7.5, 0.18, -4.6, 3.75, z);
      b.box(pole, 1.6, 0.1, 0.1, -4.6, 7.2, z);
      b.box(std(0x111111, 1, 0), 0.03, 0.03, 20, -4.0, 7.1, z - 10, 0, 0, 0.02);
      b.box(std(0x111111, 1, 0), 0.03, 0.03, 20, -5.2, 7.1, z - 10, 0, 0, -0.02);
    }

    const garrison = (p: THREE.Vector3, n: number, zone: number, snipers = 0) => {
      let placed = 0;
      let tries = 0;
      const roofs = this.buildings.filter((q) => q.h <= 6.5 && Math.hypot(q.x - p.x, q.z - p.z) < 30);
      while (placed < n && tries++ < 200) {
        if (roofs.length && placed % 3 === 2) {
          const q = roofs[Math.floor(rand(roofs.length))];
          const x = clamp(p.x, q.x - q.w / 2 + 0.9, q.x + q.w / 2 - 0.9);
          const z = clamp(p.z, q.z - q.d / 2 + 0.9, q.z + q.d / 2 - 0.9);
          const jx = clamp(x + rand(-3, 3), q.x - q.w / 2 + 0.9, q.x + q.w / 2 - 0.9);
          const jz = clamp(z + rand(-3, 3), q.z - q.d / 2 + 0.9, q.z + q.d / 2 - 0.9);
          this.spawn(1, Math.random() < 0.25 ? 'rpg' : 'rifle', 'hold', Math.abs(x - p.x) < 0.01 ? jx : x, Math.abs(z - p.z) < 0.01 ? jz : z, q.h + 0.25, zone);
          placed++;
          continue;
        }
        const a = rand(6.28);
        const r = rand(4, 16);
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        if (!this.free(x, z, 1.2)) continue;
        const e = this.spawn(1, placed % 7 === 6 ? 'rpg' : 'rifle', placed % 4 === 0 ? 'rush' : 'hold', x, z, 0, zone);
        e.yaw = 0;
        if (placed % 2 === 0 && this.free(x, z + 1.6, 0.5)) bags(x, z + 1.3, true);
        placed++;
      }
      const tall = this.buildings.filter((q) => q.h >= 9 && Math.hypot(q.x - p.x, q.z - p.z) < 48 && Math.abs(q.x) < 50);
      for (let i = 0; i < snipers && tall.length; i++) {
        const q = tall[Math.floor(rand(tall.length))];
        const x = clamp(p.x, q.x - q.w / 2 + 0.9, q.x + q.w / 2 - 0.9);
        const z = clamp(p.z + 30, q.z - q.d / 2 + 0.9, q.z + q.d / 2 - 0.9);
        this.spawn(1, 'sniper', 'hold', x, z, q.h + 0.25, zone);
      }
    };

    // some houses are occupied
    this.houses.forEach((h, i) => {
      if (i === 0 || Math.random() < 0.3) return;
      const s = [...h.spots].sort(() => Math.random() - 0.5);
      for (let k = 0; k < 1 + (Math.random() < 0.45 ? 1 : 0); k++) {
        const e = this.spawn(1, 'rifle', 'hold', s[k].x, s[k].z);
        e.home.copy(s[k]);
      }
    });
    if (this.depot && night) for (const s of this.depot.slice(0, 4)) this.spawn(1, 'rifle', 'hold', s.x, s.z).home.copy(s);
    this.pos.set(0, 0, 121);
    this.yaw = 0;
    const d = g.settings.difficulty;
    if (night) {
      this.zones = [
        { pos: new THREE.Vector3(0, 0, 75), label: 'ALPHA', done: false },
        { pos: new THREE.Vector3(38, 0, 15), label: 'BRAVO', done: false },
        { pos: new THREE.Vector3(-38, 0, -45), label: 'CHARLIE', done: false },
      ];
      this.extract = new THREE.Vector3(0, 0, -122);
      garrison(this.zones[0].pos, 6 + d, 0);
      garrison(this.zones[1].pos, 8 + d, 1, 1);
      garrison(this.zones[2].pos, 9 + d * 2, 2, 1);
      // fires for light
      for (const [x, z] of [[3, 96], [-3, 52], [36, 30], [-37, -20], [2, -60], [-36, -70]]) {
        this.fires.push({ x, y: 0.4, z, s: 1.1 });
        const l = new THREE.PointLight(0xff8a3a, 60, 26, 1.7);
        l.position.set(x, 2, z);
        g.scene.add(l);
        this.flickers.push(l);
      }
      const b2 = new Batch();
      this.crateInto(b2, 3.4, 77);
      this.crateInto(b2, 35, 12);
      this.crateInto(b2, -35, -42);
      b2.build(g.scene);
      for (const [x, z] of [[-2.5, 124], [2.6, 125], [-1, 127]]) this.spawn(0, 'rifle', 'follow', x, z);
      g.setObjective('Secure strongpoint ALPHA', 'Advance north. Press N for night vision');
    } else {
      const spots: [number, number][] = [[38, 55], this.depot ? [-19, -25] : [-38, 15], [38, -45]];
      const b2 = new Batch();
      for (const [x, z] of spots) {
        const pos = new THREE.Vector3(x, 0, z);
        const grp = new THREE.Group();
        const cm = std(0x55603c, 0.9, 0.05);
        const m1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 1.4), cm);
        m1.position.y = 0.5;
        const m2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.2), cm);
        m2.position.set(0.2, 1.4, 0);
        m2.rotation.y = 0.3;
        const m3 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 10), std(0x8a3a2a, 0.7, 0.3));
        m3.position.set(-1.5, 0.55, 0.3);
        grp.add(m1, m2, m3);
        grp.traverse((o) => (o.castShadow = true));
        grp.position.copy(pos);
        g.scene.add(grp);
        const box = g.col.add(x, 0, z, 2.4, 1.8, 1.6);
        this.caches.push({ pos, state: 0, fuse: 0, mesh: grp, box });
        garrison(pos, 7 + d, this.caches.length - 1, 1);
      }
      this.crateInto(b2, 3.4, 78);
      this.crateInto(b2, -3.4, -2);
      this.crateInto(b2, 3.4, -70);
      b2.build(g.scene);
      // stronghold
      const sm = new THREE.MeshStandardMaterial({ map: facadeTex(0x8f8778, 1, true).map, roughness: 1 });
      const geo = new THREE.BoxGeometry(30, 18, 16);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 3);
      const mesh = new THREE.Mesh(geo, sm);
      mesh.position.set(0, 9, -146);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.scene.add(mesh);
      const box = g.col.add(0, 0, -146, 30, 18, 16);
      const rb = new THREE.Group();
      for (let i = 0; i < 26; i++) {
        const r = new THREE.Mesh(boxG, rub);
        r.position.set(rand(-15, 15), rand(0.5, 3), -146 + rand(-8, 8));
        r.scale.set(rand(2, 7), rand(1, 4), rand(2, 7));
        r.rotation.set(rand(-0.5, 0.5), rand(3), rand(-0.5, 0.5));
        r.castShadow = true;
        rb.add(r);
      }
      rb.visible = false;
      g.scene.add(rb);
      this.stronghold = { mesh, box, pos: new THREE.Vector3(0, 8, -138), rubble: rb };
      garrison(new THREE.Vector3(0, 0, -112), 8 + d * 2, 9, 0);
      for (const [x, z] of [[-2.5, 124], [2.6, 125], [0, 127], [-4, 127]]) this.spawn(0, 'rifle', 'follow', x, z);
      g.setObjective('Destroy the weapons caches', '0 / 3 destroyed');
    }
    b.build(g.scene);
  }

  private crateInto(b: Batch, x: number, z: number) {
    if (!this.free(x, z, 0.3)) x += x > 0 ? -1.5 : 1.5;
    this.crate(b, x, z);
  }

  private updateFallujah() {
    const g = this.g;
    if (this.zoneI < this.zones.length) {
      const zn = this.zones[this.zoneI];
      const left = this.actors.filter((a) => a.team === 1 && a.alive && a.zone === this.zoneI);
      this.tv.copy(zn.pos).setY(2.5);
      g.mark(this.tv, zn.label, 'obj', this.pos);
      if (left.length <= 2) for (const a of left) g.mark(this.tv.copy(a.pos).setY(a.pos.y + 2.1), '', 'enemy', this.pos);
      g.hud.objDetail = `Hostiles at ${zn.label}: ${left.length}`;
      if (left.length === 0) {
        zn.done = true;
        g.hud.score += 500;
        g.banner(`${zn.label} SECURED`, `${this.zoneI + 1} of 3 strongpoints cleared`, 3);
        this.zoneI++;
        if (this.zoneI < this.zones.length) {
          g.setObjective(`Secure strongpoint ${this.zones[this.zoneI].label}`, '');
          g.say('SQUAD LEADER', this.zoneI === 1 ? 'Alpha is clear. Bravo is east — stack up and move.' : 'Contact rear! They are pushing down the main street!');
          if (this.zoneI === 2) {
            for (let i = 0; i < 4 + g.settings.difficulty; i++) {
              const x = rand(-3.5, 3.5);
              const z = rand(-70, -55);
              if (this.free(x, z, 0.8)) {
                const e = this.spawn(1, 'rifle', 'rush', x, z, 0, 2);
                e.aware = true;
              }
            }
          }
        } else {
          g.setObjective('Reach the link-up point', 'North end of the main street');
          g.say('SQUAD LEADER', 'All three strongpoints are down. Link up with the armour to the north.');
        }
      }
    } else if (this.extract) {
      this.tv.copy(this.extract).setY(2.5);
      g.mark(this.tv, 'LINK-UP', 'obj', this.pos);
      if (this.pos.distanceTo(this.extract) < 7) g.finish(true, 'Jolan district sector cleared.', 3.5);
    }
  }

  private updateMosul(dt: number) {
    const g = this.g;
    const done = this.caches.filter((c) => c.state === 2).length;
    g.hud.prompt ||= '';
    let near: Cache | null = null;
    for (const c of this.caches) {
      if (c.state === 0) {
        this.tv.copy(c.pos).setY(3);
        g.mark(this.tv, 'CACHE', 'obj', this.pos);
        if (c.pos.distanceTo(this.pos) < 3.6) near = c;
      } else if (c.state === 1) {
        c.fuse -= dt;
        g.hud.warn = `CHARGE SET — GET CLEAR  ${Math.max(0, c.fuse).toFixed(1)}`;
        if (c.fuse <= 0) {
          c.state = 2;
          c.mesh.visible = false;
          c.box.off = true;
          this.explode(c.pos.x, 1, c.pos.z, 11, 260);
          g.fx.explosion(c.pos.x, 3, c.pos.z, 2.4, this.dust);
          this.fires.push({ x: c.pos.x, y: 0.4, z: c.pos.z, s: 1.6 });
          g.hud.score += 600;
          g.hud.warn = '';
          const n = done + 1;
          g.banner('CACHE DESTROYED', `${n} of 3`, 3);
          if (n >= 3) {
            g.setObjective('Designate the stronghold', 'Get eyes on the building at the north end and press F');
            g.say('COMMAND', 'All caches destroyed. Coalition aircraft are on station — mark the last stronghold.');
          } else {
            g.hud.objDetail = `${n} / 3 destroyed`;
            g.say('COMMAND', n === 1 ? 'Good effect. Two more caches in your sector.' : 'One left. They know you are coming.');
            for (let i = 0; i < 3 + g.settings.difficulty; i++) {
              const x = [-38, 0, 38][Math.floor(rand(3))] + rand(-3, 3);
              const z = this.pos.z - rand(35, 50);
              if (z > -118 && this.free(x, z, 0.8)) this.spawn(1, 'rifle', 'rush', x, z, 0, 9).aware = true;
            }
          }
        }
      }
    }
    if (near) {
      g.hud.prompt = 'HOLD  E  — PLANT CHARGE';
      if (g.input.down('KeyE')) {
        this.plantT += dt;
        if (this.plantT >= 1.4) {
          near.state = 1;
          near.fuse = 6;
          this.plantT = 0;
          sfx.beep(1200, 0.2, 0.15);
          g.say('YOU', 'Charge set! Move, move!');
        }
      } else this.plantT = 0;
      g.hud.promptProg = this.plantT / 1.4;
    } else this.plantT = 0;

    const sh = this.stronghold!;
    if (done >= 3 && !this.strongholdDown) g.mark(sh.pos, 'STRONGHOLD', 'target', this.pos);
    // air strikes
    this.strikeCd = Math.max(0, this.strikeCd - dt);
    if (g.input.hit('KeyF') && !this.dead) {
      const o = g.camera.position;
      g.col.raycast(o.x, o.y, o.z, this.fwd.x, this.fwd.y, this.fwd.z, 220, this.hit);
      const tx = o.x + this.fwd.x * this.hit.t;
      const ty = o.y + this.fwd.y * this.hit.t;
      const tz = o.z + this.fwd.z * this.hit.t;
      const onStrong = done >= 3 && !this.strongholdDown && Math.abs(tx) < 18 && tz < -128 && this.hit.t < 219;
      if (onStrong || (this.strikeCd <= 0 && this.hit.t < 219)) {
        if (this.hit.t < 18) g.say('JTAC', 'Negative — danger close. Mark a target further out.');
        else {
          this.strikeCd = 40;
          const jet = buildJet('f16').g;
          const dx = this.fwd.x;
          const dz = this.fwd.z;
          const l = Math.hypot(dx, dz) || 1;
          jet.rotation.order = 'YXZ';
          jet.rotation.y = Math.atan2(-dx, -dz);
          jet.scale.setScalar(1.6);
          g.scene.add(jet);
          this.strikes.push({ jet, t: -3.2, tx, ty, tz, dx: dx / l, dz: dz / l, final: onStrong, done: false });
          g.say('JTAC', onStrong ? 'Stronghold lased. Aircraft inbound — thirty seconds... make that three.' : 'Target marked. Aircraft rolling in — heads down!');
          sfx.beep(1500, 0.12, 0.12);
        }
      } else if (this.strikeCd > 0) sfx.dry();
    }
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t += dt;
      const dist = s.t * 240;
      s.jet.position.set(s.tx + s.dx * dist, 90 + Math.abs(s.t) * 6, s.tz + s.dz * dist);
      if (s.t > -1.2 && s.t < -1.1) sfx.missile(0.9);
      if (!s.done && s.t >= 0) {
        s.done = true;
        if (s.final) {
          this.strongholdDown = true;
          sh.mesh.visible = false;
          sh.box.off = true;
          sh.rubble.visible = true;
          for (let k = 0; k < 6; k++) g.fx.explosion(rand(-13, 13), rand(1, 12), -146 + rand(-6, 6), rand(2, 3.4), this.dust);
          this.explode(0, 1, -140, 34, 600, 0.4);
          for (let k = 0; k < 3; k++) this.fires.push({ x: rand(-10, 10), y: 1.5, z: -146 + rand(-5, 5), s: 2.2 });
          g.hud.score += 1500;
          g.say('COMMAND', 'Good hit. Good hit. The stronghold is down.');
          g.finish(true, 'The last stronghold in the sector has fallen.', 5);
        } else {
          this.explode(s.tx, s.ty, s.tz, 15, 500, 0.8);
          g.fx.explosion(s.tx, s.ty + 3, s.tz, 2.6, this.dust);
        }
      }
      if (s.t > 5) {
        g.scene.remove(s.jet);
        this.strikes.splice(i, 1);
      }
    }
  }

  /* ───────────── player ───────────── */

  private fire() {
    const g = this.g;
    const w = this.weapons[this.cur];
    const def = w.def;
    w.ammo--;
    this.boltT = 0.07;
    g.hud.shots++;
    this.lastShotT = g.time;
    const cam = g.camera;
    const moving = Math.hypot(this.vel.x, this.vel.z) > 1.5;
    const spread = def.spread * lerp(1, def.pellets > 1 ? 0.8 : 0.16, this.ads) * (moving ? 1.5 : 1) * (this.eye < 1.3 ? 0.75 : 1) * (1 + this.bloom) * (this.grounded ? 1 : 2);
    const o = cam.position;
    const ms = this.tv2.copy(o).addScaledVector(this.fwd, 0.9 + this.ads * 3.5).addScaledVector(this.right, 0.17 * (1 - this.ads)).addScaledVector(this.up, -0.1 * (1 - this.ads) - 0.05);
    let anyHit = false;
    let headHit = false;
    if (def.snd === 'rocket') {
      const m = new THREE.Mesh(cylG, std(0x3a4226, 0.6, 0.3));
      m.scale.set(0.045, 0.6, 0.045);
      g.scene.add(m);
      this.rockets.push({ m, pos: o.clone().addScaledVector(this.fwd, 1.1).addScaledVector(this.up, -0.06), vel: this.fwd.clone().multiplyScalar(72), life: 5, own: true });
      sfx.missile(1);
      for (let i = 0; i < 7; i++) g.fx.smoke.spawn(o.x - this.fwd.x * 1.4, o.y, o.z - this.fwd.z * 1.4, -this.fwd.x * rand(4, 12) + rand(-1, 1), rand(-0.5, 1), -this.fwd.z * rand(4, 12) + rand(-1, 1), rand(0.8, 1.6), 0.5, 3, 0.7, 0.68, 0.64, 0.45, 0, 2);
    } else this.eject();
    for (let p = 0; p < (def.snd === 'rocket' ? 0 : def.pellets); p++) {
      const a = rand(6.28);
      const r = Math.sqrt(Math.random()) * spread;
      const d = this.tv.copy(this.fwd).addScaledVector(this.right, Math.cos(a) * r).addScaledVector(this.up, Math.sin(a) * r).normalize();
      g.col.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 400, this.hit);
      let best = this.hit.t;
      let target: Actor | null = null;
      let zoneHit = 0;
      for (const e of this.actors) {
        if (!e.alive || e.team === 0) continue;
        const cr = e.crouch * 0.42;
        let t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, e.pos.x, e.pos.y + 1.64 - cr, e.pos.z, 0.19);
        if (t >= 0 && t < best) {
          best = t;
          target = e;
          zoneHit = 2;
        }
        t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, e.pos.x, e.pos.y + 1.2 - cr, e.pos.z, 0.34);
        if (t >= 0 && t < best) {
          best = t;
          target = e;
          zoneHit = 1;
        }
        t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, e.pos.x, e.pos.y + 0.55 - cr * 0.5, e.pos.z, 0.33);
        if (t >= 0 && t < best) {
          best = t;
          target = e;
          zoneHit = 0;
        }
      }
      const hx = o.x + d.x * best;
      const hy = o.y + d.y * best;
      const hz = o.z + d.z * best;
      if ((p === 0 || p % 3 === 0) && (this.ads < 0.5 || w.ammo % 3 === 0)) g.fx.tracer(ms.x, ms.y, ms.z, hx, hy, hz, 'y', 380, lerp(0.028, 0.018, this.ads), 8);
      if (target) {
        let dmg = def.dmg * (zoneHit === 2 ? 3 : zoneHit === 0 ? 0.8 : 1);
        if (def.pellets > 1) dmg *= clamp(1 - (best - 8) / 26, 0.15, 1);
        g.fx.blood(hx, hy, hz);
        this.damage(target, dmg, zoneHit === 2, d.clone().multiplyScalar(clamp(def.dmg * 0.075, 2, 6.5)).add(new THREE.Vector3(0, 0.6, 0)), new THREE.Vector3(hx, hy, hz));
        anyHit = true;
        if (zoneHit === 2) headHit = true;
      } else if (best < 399) {
        g.fx.impact(hx, hy, hz, this.hit.nx, this.hit.ny, this.hit.nz, this.dust[0], this.dust[1], this.dust[2]);
        g.fx.decal(hx, hy, hz, this.hit.nx, this.hit.ny, this.hit.nz, rand(0.14, 0.26));
      }
    }
    if (anyHit) {
      g.hud.hits++;
      g.hud.hitT = g.time;
      g.hud.hitKind = headHit ? 2 : 1;
      sfx.hit();
    }
    if (def.snd !== 'rocket') sfx.shot(def.snd, 0.9);
    const rk = def.recoil * lerp(1, 0.7, this.ads) * (this.eye < 1.3 ? 0.8 : 1);
    this.roll += rand(-0.012, 0.012) * rk;
    this.recoilP += 0.011 * rk;
    this.pitch += 0.0035 * rk;
    this.recoilY += rand(-0.005, 0.005) * rk;
    this.kick = Math.min(1.6, this.kick + 0.55 * Math.max(0.6, def.recoil * 0.7));
    this.bloom = Math.min(2.2, this.bloom + 0.22);
    // Aiming down sights keeps the picture clear: tiny, dim flash and almost no light on the gun.
    this.flashT = lerp(0.04, 0.026, this.ads);
    this.flash.rotation.z = rand(6.28);
    this.flash.scale.setScalar(rand(0.8, 1.2) * lerp(0.2, 0.055, this.ads) * (def.id === 'm1014' || def.id === 'rpg7' ? 1.5 : 1));
    (this.flash.material as THREE.MeshBasicMaterial).opacity = lerp(0.95, 0.3, this.ads);
    g.fx.light(o.x + this.fwd.x * 1.5, o.y, o.z + this.fwd.z * 1.5, 0xffb060, lerp(55, 10, this.ads), 18, 0.05);
    for (const e of this.actors) if (e.team === 1 && e.alive && !e.aware && e.pos.distanceToSquared(this.pos) < 45 * 45) e.aware = true;
  }

  private updatePlayer(dt: number) {
    const g = this.g;
    const inp = g.input;
    const w = this.weapons[this.cur];
    const def = w.def;
    const wantAds = inp.mouse[2] && this.reloadT <= 0 && this.switchT <= 0 && !this.dead && !this.act;
    this.ads = damp(this.ads, wantAds ? 1 : 0, 14, dt);
    if (!this.dead) {
      const sens = 0.0021 * g.settings.sens * lerp(1, def.adsFov / 74, this.ads);
      this.yaw -= inp.mdx * sens;
      this.pitch = clamp(this.pitch - inp.mdy * sens, -1.45, 1.45);
      this.swayX = damp(this.swayX, clamp(inp.mdx * 0.0006, -0.03, 0.03), 8, dt);
      this.swayY = damp(this.swayY, clamp(inp.mdy * 0.0006, -0.03, 0.03), 8, dt);
    }
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    let mx = 0;
    let mz = 0;
    if (!this.dead) {
      if (inp.down('KeyW')) mz += 1;
      if (inp.down('KeyS')) mz -= 1;
      if (inp.down('KeyD')) mx += 1;
      if (inp.down('KeyA')) mx -= 1;
    }
    this.slideCd -= dt;
    const hs0 = Math.hypot(this.vel.x, this.vel.z);
    if (inp.hit('KeyC') && this.sprint > 0.45 && this.grounded && this.slideCd <= 0 && hs0 > 4 && !this.dead) {
      this.slideT = 0.85;
      this.slideCd = 1.25;
      this.slideX = this.vel.x / hs0;
      this.slideZ = this.vel.z / hs0;
      sfx.slide();
    }
    const sliding = this.slideT > 0;
    const crouching = inp.down('KeyC') || sliding;
    const sprinting = inp.down('ShiftLeft') && mz > 0 && !crouching && this.ads < 0.3 && this.reloadT <= 0;
    this.sprint = damp(this.sprint, sprinting ? 1 : 0, 10, dt);
    const sp = (sprinting ? 7.4 : crouching ? 2.3 : wantAds ? 2.8 : 4.7) * def.move;
    const l = Math.hypot(mx, mz) || 1;
    const tx = ((-sy * mz + cy * mx) / l) * sp * (mx || mz ? 1 : 0);
    const tz = ((-cy * mz - sy * mx) / l) * sp * (mx || mz ? 1 : 0);
    const acc = this.grounded ? 12 : 2.5;
    if (sliding) {
      this.slideT -= dt;
      const k = clamp(this.slideT / 0.85, 0, 1);
      const v = lerp(3.4, 11.2, Math.sqrt(k));
      // a little steering while on the ground
      this.slideX = damp(this.slideX, this.slideX + (tx / (sp || 1)) * 0.25, 4, dt);
      this.slideZ = damp(this.slideZ, this.slideZ + (tz / (sp || 1)) * 0.25, 4, dt);
      const n = Math.hypot(this.slideX, this.slideZ) || 1;
      this.vel.x = (this.slideX / n) * v;
      this.vel.z = (this.slideZ / n) * v;
      if (Math.random() < dt * 40) g.fx.smoke.spawn(this.pos.x + this.slideX * 0.6, this.pos.y + 0.08, this.pos.z + this.slideZ * 0.6, rand(-0.8, 0.8), rand(0.3, 1.1), rand(-0.8, 0.8), rand(0.5, 1), 0.25, 1.3, this.dust[0], this.dust[1], this.dust[2], 0.35, 0, 1);
      if (!this.grounded || this.dead) this.slideT = 0;
    } else {
      this.vel.x = damp(this.vel.x, tx, acc, dt);
      this.vel.z = damp(this.vel.z, tz, acc, dt);
    }
    this.vel.y -= 22 * dt;
    if (this.grounded && inp.hit('Space') && !this.dead) {
      this.vel.y = 7;
      this.grounded = false;
    }
    const ox0 = this.pos.x;
    const oz0 = this.pos.z;
    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = clamp(this.pos.x, this.bounds.minX, this.bounds.maxX);
    this.pos.z = clamp(this.pos.z, this.bounds.minZ, this.bounds.maxZ);
    const targetEye = this.dead ? 0.3 : sliding ? 0.7 : crouching ? 1.08 : 1.66;
    this.eye = damp(this.eye, targetEye, this.dead ? 4 : 11, dt);
    const floor = g.col.resolve(this.pos, 0.36, this.eye + 0.15);
    if (sliding && Math.hypot(this.pos.x - ox0, this.pos.z - oz0) < 2.2 * dt) this.slideT = 0;
    if (g.col.bumped && this.vel.y > 0) this.vel.y = 0;
    if (this.pos.y <= floor) {
      this.pos.y = floor;
      this.vel.y = 0;
      this.grounded = true;
    } else this.grounded = false;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && hs > 0.6 && !sliding) {
      this.bobT += dt * hs * 1.5;
      this.stepT += dt * hs;
      if (this.stepT > 2.3) {
        this.stepT = 0;
        sfx.step();
      }
    }
    // camera
    this.recoilP = damp(this.recoilP, 0, 9, dt);
    this.recoilY = damp(this.recoilY, 0, 9, dt);
    this.kick = damp(this.kick, 0, 14, dt);
    this.roll = damp(this.roll, sliding ? 0.075 : 0, sliding ? 9 : 7, dt);
    this.bloom = damp(this.bloom, 0, 5, dt);
    const cam = g.camera;
    const bob = Math.sin(this.bobT * 2) * 0.035 * Math.min(1, hs / 4) * (1 - this.ads * 0.8);
    cam.position.set(this.pos.x, this.pos.y + this.eye + bob, this.pos.z);
    cam.rotation.set(this.pitch + this.recoilP, this.yaw + this.recoilY, this.dead ? 0.5 : this.roll + Math.sin(this.bobT) * 0.004 * Math.min(1, hs / 4));
    const fov = lerp(74 + this.sprint * 6 + (sliding ? 7 : 0), def.adsFov, this.ads);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    cam.getWorldDirection(this.fwd);
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    const oc = g.overlayCam;
    const ofov = lerp(52, def.id === 'svd' ? 40 : 52 * (def.adsFov / 74) + 8, this.ads);
    if (Math.abs(oc.fov - ofov) > 0.05) {
      oc.fov = ofov;
      oc.updateProjectionMatrix();
    }

    // weapon logic
    this.fireT -= dt;
    if (this.switchT > 0) {
      this.switchT -= dt;
      if (this.switchT < 0.22 && this.switchTo >= 0) {
        w.model.g.visible = false;
        this.cur = this.switchTo;
        this.weapons[this.cur].model.g.visible = true;
        this.switchTo = -1;
      }
    } else if (!this.dead) {
      const want = inp.hit('Digit1') ? 0 : inp.hit('Digit2') ? 1 : inp.hit('KeyQ') ? 1 - this.cur : -1;
      if (want >= 0 && want !== this.cur && want < this.weapons.length && !this.act) {
        this.switchT = 0.45;
        this.switchTo = want;
        this.reloadT = 0;
        this.burstLeft = 0;
      }
    }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const need = Math.min(def.mag - w.ammo, w.reserve);
        w.ammo += need;
        w.reserve -= need;
      }
    } else if (!this.dead && this.switchT <= 0 && !this.act) {
      if ((inp.hit('KeyR') && w.ammo < def.mag && w.reserve > 0) || (w.ammo === 0 && w.reserve > 0 && this.fireT <= 0)) {
        this.reloadT = def.reload;
        this.burstLeft = 0;
        sfx.reload();
      }
    }
    const canFire = !this.dead && this.reloadT <= 0 && this.switchT <= 0 && this.sprint < 0.5 && !this.act;
    if (def.burst > 0 && inp.mousePressed[0] && this.burstLeft === 0 && canFire) this.burstLeft = def.burst;
    const trigger = def.auto ? inp.mouse[0] : def.burst > 0 ? this.burstLeft > 0 : inp.mousePressed[0];
    if (canFire && trigger && this.fireT <= 0) {
      if (w.ammo > 0) {
        this.fire();
        this.fireT = 60 / def.rpm;
        if (this.burstLeft > 0) {
          this.burstLeft--;
          if (this.burstLeft === 0) this.fireT = 0.22;
        }
      } else {
        this.burstLeft = 0;
        if (inp.mousePressed[0]) sfx.dry();
      }
    }
    // grenade throw + stim: both use the free left hand
    if (!this.dead && !this.act && this.switchT <= 0) {
      if (inp.hit('KeyG') && this.grenades > 0) {
        this.act = 'nade';
        this.actT = 0;
        this.actDone = false;
        this.reloadT = 0;
        this.burstLeft = 0;
        sfx.pin();
      } else if (inp.hit('KeyH') && this.healLeft <= 0) {
        if (this.stims > 0 && this.hp < 99) {
          this.act = 'stim';
          this.actT = 0;
          this.actDone = false;
          this.reloadT = 0;
          this.burstLeft = 0;
        } else {
          sfx.dry();
          if (this.stims === 0) g.feed('No stims left — find a crate', 'bad');
        }
      }
    }
    if (this.act) {
      this.actT += dt;
      if (this.act === 'nade') {
        if (!this.actDone && this.actT >= NADE_RELEASE) {
          this.actDone = true;
          this.grenades--;
          const m = buildGrenade();
          m.scale.setScalar(1.5);
          m.traverse((q) => (q.castShadow = true));
          const p = cam.position.clone().addScaledVector(this.fwd, 0.7).addScaledVector(this.right, -0.12).addScaledVector(this.up, 0.05);
          m.position.copy(p);
          g.scene.add(m);
          this.nades.push({ m, pos: p, vel: this.fwd.clone().multiplyScalar(19).add(new THREE.Vector3(this.vel.x, 4.5, this.vel.z)), fuse: 2.6 });
          this.kick = Math.max(this.kick, 0.5);
          this.recoilP -= 0.02;
          sfx.throwWhoosh();
        }
        if (this.actT >= NADE_TIME) this.act = '';
      } else {
        if (!this.actDone && this.actT >= STIM_HIT) {
          this.actDone = true;
          this.stims--;
          this.healLeft = 100;
          sfx.stim();
        }
        if (this.actT >= STIM_TIME) this.act = '';
      }
      if (this.dead) this.act = '';
    }
    // health only comes back from a stim
    if (this.healLeft > 0 && !this.dead) {
      const n = Math.min(this.healLeft, 60 * dt);
      this.healLeft -= n;
      this.hp = Math.min(100, this.hp + n);
      if (this.hp >= 100) this.healLeft = 0;
    }
    // interaction
    for (const c of this.crates) {
      if (c.distanceToSquared(this.pos) < 7) {
        g.hud.prompt = 'E  — RESUPPLY AMMO & STIMS';
        if (inp.hit('KeyE')) {
          for (const ww of this.weapons) ww.reserve = Math.max(ww.reserve, ww.def.reserve);
          this.grenades = 4;
          this.stims = MAX_STIMS;
          sfx.reload();
          g.feed('Ammunition and stims resupplied', 'info');
        }
      }
    }

    // ── viewmodel
    const held = this.weapons[this.cur];
    const mdl = held.model;
    const a = this.ads;
    const vm = this.vm;
    const mvk = Math.min(1, hs / 4) * (1 - a * 0.85) * (sliding ? 0 : 1);
    const bobX = Math.cos(this.bobT) * 0.012 * mvk;
    const bobY = Math.abs(Math.sin(this.bobT)) * 0.012 * mvk;
    const breathe = Math.sin(g.time * 1.5) * 0.0022 * (1 - a * 0.75);
    let px = lerp(0.165, -(mdl.sightX ?? 0), a) + bobX - this.swayX * (1 - a * 0.7);
    let py = lerp(-0.185, -mdl.sightY, a) - bobY + breathe + this.swayY * (1 - a * 0.7) - (this.grounded ? 0 : 0.02);
    let pz = lerp(-0.36, mdl.adsZ, a) + this.kick * lerp(0.045, 0.02, a);
    let rx = this.kick * lerp(0.05, 0.007, a);
    let ry = lerp(0.045, 0, a) - this.swayX * 1.5;
    let rz = lerp(-0.03, 0, a) + this.roll * lerp(1.6, 0.4, a);
    // bolt
    this.boltT = Math.max(0, this.boltT - dt);
    let bolt = Math.sin((this.boltT / 0.07) * Math.PI) * 0.055;
    // staged reload: hand to magazine → out → fresh one in → rack
    const LA = mdl.leftArm;
    const L0y = mdl.lh[1] - 0.008;
    LA.position.set(0, L0y, -mdl.lh[0]);
    LA.rotation.set(0, 0, 0);
    mdl.mag.position.set(0, 0, 0);
    mdl.mag.rotation.set(0, 0, 0);
    mdl.mag.visible = def.id !== 'rpg7' || held.ammo > 0;
    if (this.reloadT > 0) {
      const k = clamp(1 - this.reloadT / held.def.reload, 0, 1);
      const env = smooth(0, 0.14, k) * (1 - smooth(0.86, 1, k));
      py -= env * 0.035;
      px -= env * 0.02;
      rx += env * 0.2 + Math.sin(k * 24) * 0.012 * env;
      rz += env * 0.42;
      const toMag = smooth(0.05, 0.17, k) * (1 - smooth(0.64, 0.76, k));
      const out = smooth(0.2, 0.36, k) * (1 - smooth(0.44, 0.6, k));
      const mx2 = lerp(0, -0.012, toMag) - out * 0.12;
      const my2 = lerp(L0y, mdl.magAt[1] - 0.015, toMag) - out * 0.34;
      const mz2 = lerp(-mdl.lh[0], -mdl.magAt[0] + 0.02, toMag) + out * 0.12;
      LA.position.set(mx2, my2, mz2);
      LA.rotation.set(-0.35 * toMag, 0.15 * toMag, 0.25 * toMag);
      mdl.mag.position.set(-out * 0.12, -out * 0.34, out * 0.12);
      mdl.mag.rotation.set(out * 0.5, 0, out * 0.3);
      if (def.id === 'rpg7') mdl.mag.visible = k > 0.4;
      const seat = Math.max(0, 1 - Math.abs(k - 0.61) / 0.03);
      py += seat * 0.012;
      const rack = smooth(0.78, 0.84, k) * (1 - smooth(0.86, 0.89, k));
      bolt = Math.max(bolt, rack * 0.07);
      rx += rack * 0.05;
    }
    mdl.bolt.position.z = bolt;
    if (this.switchT > 0) {
      const k = this.switchTo >= 0 ? 1 - (this.switchT - 0.22) / 0.23 : this.switchT / 0.3;
      py -= clamp(k, 0, 1) * 0.34;
      rx -= clamp(k, 0, 1) * 0.6;
    }
    if (this.act) {
      const T = this.act === 'nade' ? NADE_TIME : STIM_TIME;
      const env = smooth(0, 0.16, this.actT) * (1 - smooth(T - 0.22, T, this.actT));
      px += env * 0.06;
      py -= env * 0.1;
      rx -= env * 0.12;
      rz -= env * 0.4;
      ry -= env * 0.15;
      LA.visible = env < 0.35;
    } else LA.visible = true;
    if (this.sprint > 0.01) {
      px -= this.sprint * 0.05;
      py -= this.sprint * 0.035;
      ry += this.sprint * 0.62;
      rx -= this.sprint * 0.16;
      rz += this.sprint * 0.12;
    }
    if (sliding) {
      rz -= 0.16;
      py += 0.012;
    }
    if (this.dead) py -= 0.5;
    vm.position.set(px, py, pz);
    vm.rotation.set(rx, ry, rz);
    const U = this.util;
    U.g.visible = this.act !== '' && !this.dead;
    if (U.g.visible) {
      const nade = this.act === 'nade';
      U.grenade.visible = nade && !this.actDone;
      U.stim.visible = !nade;
      keyed(nade ? NADE_KEYS : STIM_KEYS, this.actT, U.g);
      const pin = U.grenade.getObjectByName('pin');
      if (pin) pin.visible = this.actT < 0.27;
      const pl = U.stim.getObjectByName('plunger');
      if (pl) pl.position.y = 0.058 - smooth(STIM_HIT, STIM_HIT + 0.25, this.actT) * 0.018;
      U.stim.rotation.set(0, 0, 0);
    }
    const scoped = mdl.optic === 'pso' && a > 0.82;
    vm.visible = !scoped;
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && !scoped;
    if (this.flash.visible) this.flash.position.copy(mdl.muzzleObj.position).add(this.tv.set(0, 0, -0.03));
    this.updateCasings(dt);

    // HUD
    const h = g.hud;
    h.hp = this.hp;
    h.weapon = def.name;
    h.ammo = w.ammo;
    h.reserve = w.reserve;
    h.fireMode = def.mode;
    h.reload = this.reloadT > 0 ? 1 - this.reloadT / def.reload : 0;
    h.ads = this.ads;
    h.spread = (def.spread * (1 + this.bloom) * (hs > 1.5 ? 1.5 : 1) * (this.eye < 1.3 ? 0.75 : 1) + (this.grounded ? 0 : 0.03)) * 900;
    h.heading = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;
    h.scope = scoped;
    h.heal = this.healLeft > 0 ? 1 : this.act === 'stim' ? 0.4 : 0;
    h.lowHp = this.hp < 45 && !this.dead && this.healLeft <= 0 && !this.act;
    h.slots = [
      { key: 'H', label: 'STIM', count: this.stims, cd: 0 },
      { key: 'G', label: 'GRENADE', count: this.grenades, cd: 0 },
    ];
    if (this.v === 'fallujah') h.slots.push({ key: 'N', label: this.nvg ? 'NVG ON' : 'NVG', count: -1, cd: 0 });
    if (this.v === 'mosul') h.slots.push({ key: 'F', label: 'AIR STRIKE', count: -1, cd: this.strikeCd / 40 });
  }

  /* ───────────── AI ───────────── */

  private frame = 0;
  private updateActors(dt: number) {
    this.frame++;
    const g = this.g;
    const px = this.pos.x;
    const py = this.pos.y + this.eye;
    const pz = this.pos.z;
    const diff = g.diff;
    const h = g.hud;
    this.engaging = this.engagingNow;
    this.engagingNow = 0;
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const e = this.actors[i];
      const sg = e.s.g;
      if (!e.alive) {
        this.actors.splice(i, 1);
        continue;
      }
      // choose target
      let tx = px;
      let ty = py;
      let tz = pz;
      let tgt: Actor | null = null;
      e.thinkT -= dt;
      if (e.team === 1) {
        if (e.thinkT <= 0) {
          e.thinkT = rand(1.5, 3);
          e.target = null;
          let best = Math.hypot(px - e.pos.x, pz - e.pos.z) * 0.75;
          for (const o of this.actors) {
            if (o.team !== 0 || !o.alive) continue;
            const d = o.pos.distanceTo(e.pos);
            if (d < best) {
              best = d;
              e.target = o;
            }
          }
        }
        tgt = e.target;
      } else {
        if (e.thinkT <= 0) {
          e.thinkT = rand(0.4, 0.8);
          e.target = null;
          let best = 75;
          for (const o of this.actors) {
            if (o.team !== 1 || !o.alive) continue;
            const d = o.pos.distanceTo(e.pos);
            if (d < best && g.col.los(e.pos.x, e.pos.y + 1.55, e.pos.z, o.pos.x, o.pos.y + 1.4, o.pos.z)) {
              best = d;
              e.target = o;
            }
          }
        }
        tgt = e.target;
        if (tgt && !tgt.alive) tgt = e.target = null;
      }
      if (tgt) {
        tx = tgt.pos.x;
        ty = tgt.pos.y + 1.4;
        tz = tgt.pos.z;
      }
      const dx = tx - e.pos.x;
      const dz = tz - e.pos.z;
      const dist = Math.hypot(dx, dz);
      const eyeY = e.pos.y + 1.58 - e.crouch * 0.4;
      if (e.team === 1) {
        e.losT -= dt;
        if (e.losT <= 0) {
          e.losT = rand(0.18, 0.34);
          e.hasLos = dist < 140 && g.col.los(e.pos.x, eyeY, e.pos.z, tx, ty - 0.1, tz);
          if (!e.aware && e.hasLos && dist < this.alertRange * (this.eye < 1.3 ? 0.7 : 1)) e.aware = true;
        }
      } else e.hasLos = !!tgt;

      // movement
      let mvx = 0;
      let mvz = 0;
      let speed = 0;
      if (!e.fixed) {
        if (e.mode === 'advance') {
          if (!(e.hasLos && dist < e.pref)) {
            const gx = dist < 45 ? tx : e.goal.x;
            const gz = dist < 45 ? tz : e.goal.z;
            mvx = gx - e.pos.x;
            mvz = gz - e.pos.z;
            speed = e.speed * (dist > 70 ? 1.25 : 1);
            if (Math.hypot(mvx, mvz) < 2 && dist >= 45) e.goal.set(px + rand(-10, 10), 0, pz - rand(4, 10));
          }
        } else if (e.mode === 'rush' && e.aware) {
          if (!e.hasLos || dist > e.pref * 0.7) {
            mvx = dx;
            mvz = dz;
            speed = e.speed;
          }
        } else if (e.mode === 'hold' && e.aware) {
          e.sideT -= dt;
          if (e.sideT <= 0) {
            e.sideT = rand(2, 5);
            e.goal.set(e.home.x + rand(-2.4, 2.4), 0, e.home.z + rand(-1.2, 1.2));
          }
          mvx = e.goal.x - e.pos.x;
          mvz = e.goal.z - e.pos.z;
          if (Math.hypot(mvx, mvz) > 0.4) speed = 2.2;
        } else if (e.mode === 'follow') {
          const idx = i % 4;
          const ox = [-2.6, 2.6, -4.5, 4.5][idx];
          const gx = px + Math.cos(this.yaw) * ox + Math.sin(this.yaw) * 3.5;
          const gz = pz - Math.sin(this.yaw) * ox + Math.cos(this.yaw) * 3.5;
          mvx = gx - e.pos.x;
          mvz = gz - e.pos.z;
          const dd = Math.hypot(mvx, mvz);
          if (dd > 38) {
            if (this.free(gx, gz, 0.6)) e.pos.set(gx, 0, gz);
          } else if (dd > 2.4) speed = dd > 9 ? 6.6 : 4.2;
        }
        if (speed > 0) {
          const l = Math.hypot(mvx, mvz) || 1;
          mvx /= l;
          mvz /= l;
          if (e.stuck > 0.5) {
            e.stuck = -1.1;
            e.side = Math.random() < 0.5 ? 1 : -1;
          }
          if (e.stuck < 0) {
            const ox = mvx;
            mvx = -mvz * e.side * 0.9 + ox * 0.3;
            mvz = ox * e.side * 0.9 + mvz * 0.3;
            e.stuck = Math.min(0, e.stuck + dt);
          }
          const bx = e.pos.x;
          const bz = e.pos.z;
          e.pos.x += mvx * speed * dt;
          e.pos.z += mvz * speed * dt;
          const fl = g.col.resolve(e.pos, 0.34, 1.7, 0.5);
          e.pos.y = damp(e.pos.y, fl, 12, dt);
          const moved = Math.hypot(e.pos.x - bx, e.pos.z - bz);
          if (e.stuck >= 0) e.stuck = moved < speed * dt * 0.35 ? e.stuck + dt : Math.max(0, e.stuck - dt);
          e.walk += dt * speed * 2.9;
          e.vx = (e.pos.x - bx) / dt;
          e.vz = (e.pos.z - bz) / dt;
        } else e.vx = e.vz = 0;
      }
      // facing
      const engaging = e.team === 1 ? e.aware && (e.hasLos || speed === 0) : !!tgt;
      const wantYaw = engaging || speed === 0 ? Math.atan2(dx, dz) : Math.atan2(mvx, mvz);
      if (e.team === 0 && !tgt && speed === 0) {
        /* keep heading */
      } else e.yaw += angDiff(e.yaw, wantYaw) * Math.min(1, dt * 9);
      const wantCrouch = e.fixed || (speed === 0 && e.aware && e.mode !== 'follow' && (i + Math.floor(g.time / 3)) % 3 === 0) ? 1 : 0;
      e.crouch = damp(e.crouch, e.fixed ? 0.45 : wantCrouch, 8, dt);
      // pose
      sg.position.set(e.pos.x, e.pos.y, e.pos.z);
      sg.rotation.y = e.yaw;
      e.aim = damp(e.aim, engaging ? 1 : e.aware ? 0.35 : 0, 7, dt);
      e.s.flinch = damp(e.s.flinch, 0, 7, dt);
      // far-away soldiers are posed every other frame
      if (dist < 45 || (i + this.frame) % 2 === 0) {
        e.s.pose({ phase: e.walk, speed, crouch: e.crouch, aim: e.aim, pitch: engaging ? clamp(Math.atan2(ty - eyeY, dist || 1), -0.8, 0.8) : 0, lean: 0.04 });
      }

      // shooting
      // nobody opens up on the squad during the first seconds of a city mission
      const grace = e.team === 1 && this.v !== 'basra' && g.time < (e.kind === 'rifle' ? 6 : 12);
      if (engaging && e.hasLos && !grace && dist < (e.kind === 'sniper' ? 150 : 95) && !this.dead) {
        if (e.team === 1 && !tgt) this.engagingNow++;
        e.nextShot -= dt;
        if (e.nextShot <= 0) {
          const mx = e.pos.x + Math.sin(e.yaw) * 1.05 - Math.cos(e.yaw) * 0.1;
          const my = eyeY - 0.12;
          const mz = e.pos.z + Math.cos(e.yaw) * 1.05 + Math.sin(e.yaw) * 0.1;
          const dv = Math.hypot(px - e.pos.x, pz - e.pos.z);
          const vol = clamp(1 - dv / 110, 0.06, 0.7);
          if (e.team === 0) {
            if (tgt) {
              g.fx.tracer(mx, my, mz, tgt.pos.x + rand(-0.3, 0.3), tgt.pos.y + 1.2, tgt.pos.z + rand(-0.3, 0.3), 'y', 340);
              g.fx.muzzle(mx, my, mz, Math.sin(e.yaw), 0, Math.cos(e.yaw), 0.7);
              sfx.shot('far', vol);
              if (Math.random() < 0.2) {
                tgt.hp -= 30;
                tgt.aware = true;
                if (tgt.hp <= 0) {
                  this.kill(tgt, new THREE.Vector3(tgt.pos.x - e.pos.x, 0, tgt.pos.z - e.pos.z).normalize().multiplyScalar(2.6), new THREE.Vector3(tgt.pos.x, tgt.pos.y + 1.25, tgt.pos.z), false);
                  g.feed(`Squad · ${tgt.label} down`, 'info');
                }
              }
              e.burst--;
              e.nextShot = e.burst > 0 ? 0.12 : rand(1.2, 2.8);
              if (e.burst <= 0) e.burst = 3;
            }
          } else if (e.kind === 'rpg') {
            if (dist > 10 && !tgt) {
              const m = new THREE.Mesh(cylG, std(0x3a4226, 0.6, 0.3));
              m.scale.set(0.05, 0.7, 0.05);
              g.scene.add(m);
              const vel = new THREE.Vector3(px - mx, this.pos.y + 0.6 - my, pz - mz).normalize().multiplyScalar(36);
              this.rockets.push({ m, pos: new THREE.Vector3(mx, my, mz), vel, life: 5, own: false });
              sfx.missile(vol);
              g.fx.muzzle(mx, my, mz, -Math.sin(e.yaw), 0, -Math.cos(e.yaw), 2.5);
              if (!this.said.has('rpg') || Math.random() < 0.3) {
                this.said.add('rpg');
                g.hud.warn = 'RPG!';
                this.introT = 1.5;
              }
            }
            e.nextShot = rand(5, 8) / Math.sqrt(diff);
          } else {
            const sniper = e.kind === 'sniper';
            g.fx.muzzle(mx, my, mz, Math.sin(e.yaw), 0, Math.cos(e.yaw), 0.8);
            g.fx.light(mx, my, mz, 0xffb060, 30, 12, 0.05);
            sfx.shot(vol > 0.45 ? 'rifle' : 'far', vol);
            if (tgt) {
              g.fx.tracer(mx, my, mz, tx + rand(-0.4, 0.4), ty - 0.2, tz + rand(-0.4, 0.4), 'g', 300);
            } else {
              const moving = Math.hypot(this.vel.x, this.vel.z);
              let p = (sniper ? 0.4 : 0.27) * diff * (1 - dist / (sniper ? 260 : 115)) * Math.min(1, 1.6 / (1 + 0.45 * this.engaging));
              if (this.eye < 1.3) p *= 0.7;
              if (moving > 5) p *= 0.7;
              if (dist < 8) p *= 1.3;
              if (this.v === 'fallujah' && !sniper) p *= 0.85;
              if (Math.random() < p) {
                g.fx.tracer(mx, my, mz, px, py - 0.25, pz, 'g', 300);
                this.hurt((sniper ? 38 : rand(7, 11)) * Math.sqrt(diff), e.pos.x, e.pos.z);
              } else {
                const l = dist || 1;
                const ox = rand(-1.1, 1.1);
                const oy = rand(-0.5, 0.8);
                g.fx.tracer(mx, my, mz, px + (dx / l) * 14 + ox, py + oy, pz + (dz / l) * 14 + ox, 'g', 300);
                if (Math.random() < 0.5) sfx.whiz();
                if (Math.random() < 0.4) {
                  g.col.raycast(mx, my, mz, (px + ox - mx) / l, (py + oy - my) / l, (pz + ox - mz) / l, l + 30, this.hit);
                }
              }
            }
            e.burst--;
            if (sniper) e.nextShot = rand(3.2, 5) / Math.sqrt(diff);
            else if (e.burst > 0) e.nextShot = 0.11;
            else {
              e.burst = Math.floor(rand(2, 5));
              e.nextShot = rand(1.0, 2.4) / diff;
            }
          }
        }
      }
      // radar + markers
      const rdx = e.pos.x - px;
      const rdz = e.pos.z - pz;
      if (e.team === 0) {
        h.blips.push({ x: rdx * Math.cos(this.yaw) - rdz * Math.sin(this.yaw), y: -rdx * Math.sin(this.yaw) - rdz * Math.cos(this.yaw), k: 0 });
        if (dist < 45) g.mark(this.tv.set(e.pos.x, e.pos.y + 2.05, e.pos.z), '', 'friend', this.pos);
      } else if (e.aware && (g.time - this.lastShotT < 4 || dist < 30 || e.hasLos)) {
        h.blips.push({ x: rdx * Math.cos(this.yaw) - rdz * Math.sin(this.yaw), y: -rdx * Math.sin(this.yaw) - rdz * Math.cos(this.yaw), k: 1 });
      }
    }
  }

  private updateProjectiles(dt: number) {
    const g = this.g;
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.life -= dt;
      const sp = r.vel.length();
      const d = this.tv.copy(r.vel).divideScalar(sp);
      const hitW = g.col.raycast(r.pos.x, r.pos.y, r.pos.z, d.x, d.y, d.z, sp * dt + 0.2, this.hit);
      r.pos.addScaledVector(r.vel, dt);
      r.m.position.copy(r.pos);
      r.m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, d);
      g.fx.smoke.spawn(r.pos.x, r.pos.y, r.pos.z, rand(-0.3, 0.3), rand(0, 0.6), rand(-0.3, 0.3), rand(0.7, 1.3), 0.3, 1.4, 0.75, 0.75, 0.75, 0.4);
      g.fx.fire.spawn(r.pos.x - d.x * 0.4, r.pos.y - d.y * 0.4, r.pos.z - d.z * 0.4, 0, 0, 0, 0.08, 0.6, 0.2, 5, 2.5, 0.8, 1);
      const near = r.own
        ? this.actors.some((q) => q.team === 1 && q.alive && Math.hypot(r.pos.x - q.pos.x, r.pos.y - q.pos.y - 1, r.pos.z - q.pos.z) < 1.4)
        : Math.hypot(r.pos.x - this.pos.x, r.pos.y - (this.pos.y + 1), r.pos.z - this.pos.z) < 1.3;
      if (hitW || near || r.life <= 0) {
        this.explode(r.pos.x, Math.max(0.2, r.pos.y), r.pos.z, r.own ? 8 : 6, r.own ? 240 : 95);
        g.scene.remove(r.m);
        this.rockets.splice(i, 1);
      }
    }
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i];
      n.fuse -= dt;
      n.vel.y -= 19 * dt;
      const sp = n.vel.length();
      if (sp > 0.01) {
        const d = this.tv.copy(n.vel).divideScalar(sp);
        if (g.col.raycast(n.pos.x, n.pos.y, n.pos.z, d.x, d.y, d.z, sp * dt + 0.08, this.hit)) {
          const dot = n.vel.x * this.hit.nx + n.vel.y * this.hit.ny + n.vel.z * this.hit.nz;
          n.vel.x = (n.vel.x - 2 * dot * this.hit.nx) * 0.4;
          n.vel.y = (n.vel.y - 2 * dot * this.hit.ny) * 0.35;
          n.vel.z = (n.vel.z - 2 * dot * this.hit.nz) * 0.4;
          if (this.hit.ny > 0.5 && Math.abs(n.vel.y) < 1) n.vel.y = 0;
        } else n.pos.addScaledVector(n.vel, dt);
      }
      if (n.pos.y < 0.07) n.pos.y = 0.07;
      n.m.position.copy(n.pos);
      if (sp > 0.6) {
        n.m.rotateX(dt * sp * 1.4);
        n.m.rotateZ(dt * sp * 0.8);
      }
      if (n.fuse <= 0) {
        this.explode(n.pos.x, n.pos.y + 0.2, n.pos.z, 7.5, 170);
        g.scene.remove(n.m);
        this.nades.splice(i, 1);
      }
    }
  }

  update(dt: number) {
    const g = this.g;
    const h = g.hud;
    h.markers.length = 0;
    h.blips.length = 0;
    h.prompt = '';
    h.promptProg = 0;
    if (this.introT > 0) {
      this.introT -= dt;
      if (this.introT <= 0) h.warn = '';
    }
    this.updatePlayer(dt);
    this.updateActors(dt);
    this.updateProjectiles(dt);
    for (const r of this.bodies) r.update(dt);
    if (!g.over) {
      if (this.v === 'basra') this.updateBasra(dt);
      else if (this.v === 'fallujah') this.updateFallujah();
      else this.updateMosul(dt);
    }
    if (this.v === 'fallujah' && g.input.hit('KeyN')) {
      this.nvg = !this.nvg;
      sfx.beep(this.nvg ? 1800 : 900, 0.1, 0.08);
      g.setFilter(this.nvg ? 'grayscale(1) brightness(1.25) contrast(1.15) sepia(1) hue-rotate(62deg) saturate(3.2)' : '');
      g.renderer.toneMappingExposure = g.baseExposure * (this.nvg ? 3 : 1);
      this.env.hemi.intensity = this.nvg ? 1.5 : 1.08;
      if (g.bloom) g.bloom.strength = this.nvg ? 0.7 : 0.42;
      h.vision = this.nvg;
    }
    if (this.v === 'fallujah' && !this.said.has('nvg') && g.time > 2) {
      this.said.add('nvg');
      g.say('SQUAD LEADER', 'Goggles on. Stay off the centre of the street. Alpha is two blocks north.');
    }
    if (this.v === 'mosul' && !this.said.has('intro') && g.time > 2) {
      this.said.add('intro');
      g.say('COMMAND', 'Three caches in this sector. Plant charges, then get clear. Air support is yours to call.');
    }
    // ambient fires
    for (const f of this.fires) {
      const d2 = (f.x - this.pos.x) ** 2 + (f.z - this.pos.z) ** 2;
      if (d2 > 400 * 400) continue;
      if (Math.random() < dt * (f.s > 3 ? 5 : 9)) g.fx.flame(f.x, f.y, f.z, f.s);
      if (Math.random() < dt * 5) g.fx.smokeColumn(f.x, f.y + f.s, f.z, f.s * 0.9, 0.05);
    }
    for (let i = 0; i < this.flickers.length; i++) this.flickers[i].intensity = 50 + Math.sin(g.time * 13 + i * 2) * 12 + Math.random() * 14;
    this.updateDrops(dt);
    this.env.follow(this.pos);
  }

  dispose() {
    this.g.setFilter('');
  }
}
