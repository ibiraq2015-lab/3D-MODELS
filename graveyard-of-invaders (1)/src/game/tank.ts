import * as THREE from 'three';
import { Game, ModeImpl, Batch, setupEnv, Env, rand, clamp, damp, angDiff, raySphere, RayHit } from './core';
import { sfx, LoopHandle } from './audio';
import { buildTank, Tank, buildPickup, buildHeli, Heli, buildJet, addPalm, addCar, std } from './models';
import { buildSoldier, type Soldier } from './soldier';
import { Ragdoll } from './ragdoll';
import { placeBuilding } from './house';
import { sandTex, asphaltTex, concreteTex, facadeTex, sandbagTex, roadLineTex } from './tex';

interface Foe {
  kind: 't72' | 'bmp' | 'tech' | 'rpg';
  label: string;
  pos: THREE.Vector3;
  hp: number;
  alive: boolean;
  g: THREE.Group;
  tank?: Tank;
  gun?: THREE.Object3D;
  man?: Soldier;
  yaw: number;
  tYaw: number;
  fireT: number;
  burst: number;
  aware: boolean;
  r: number;
  h: number;
  active: boolean;
  trigZ: number;
  losT: number;
  los: boolean;
  orbit: number;
  fixed: boolean;
}

interface Shell {
  m: THREE.Mesh;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  life: number;
}

interface Impact {
  t: number;
  x: number;
  y: number;
  z: number;
  dmg: number;
  sx: number;
  sz: number;
  s: number;
}

interface Rpg {
  m: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

export class TankMode implements ModeImpl {
  private g: Game;
  private v: 'easting' | 'thunder';
  private env: Env;
  private me: Tank;
  private pos = new THREE.Vector3(0, 0, 20);
  private hullYaw = 0;
  private turYaw = 0;
  private gunPitch = 0;
  private speed = 0;
  private camYaw = 0;
  private camPitch = 0.02;
  private hp = 100;
  private dead = false;
  private reload = 0;
  private shells = 40;
  private coaxT = 0;
  private coaxHeat = 0;
  private smokeN = 3;
  private smokeT = 0;
  private recoil = 0;
  private zoom = 0;
  private thermal = false;
  private foes: Foe[] = [];
  private shots: Shell[] = [];
  private impacts: Impact[] = [];
  private rpgs: Rpg[] = [];
  private allies: { t: Tank; pos: THREE.Vector3; fireT: number; stopZ: number }[] = [];
  private helis: { h: Heli; pos: THREE.Vector3; off: number }[] = [];
  private flyby: THREE.Group | null = null;
  private flyT = 20;
  private fires: { x: number; y: number; z: number; s: number }[] = [];
  private hit: RayHit = { t: 0, nx: 0, ny: 0, nz: 0 };
  private tv = new THREE.Vector3();
  private tv2 = new THREE.Vector3();
  private gunDir = new THREE.Vector3(0, 0, -1);
  private camDir = new THREE.Vector3(0, 0, -1);
  private viewDir = new THREE.Vector3(0, 0, -1);
  private engine: LoopHandle;
  private checkpoints = [-380, -800, -1180];
  private cpI = 0;
  private endZ = -1490;
  private dust: [number, number, number] = [0.6, 0.5, 0.36];
  private total = 0;
  private fogBase = 0.01;
  private said = new Set<string>();
  private bodies: Ragdoll[] = [];
  private shellGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.4, 6);
  private shellMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3, 1), fog: false });

  constructor(game: Game, variant: string) {
    this.g = game;
    this.v = variant as 'easting' | 'thunder';
    const g = game;
    g.camera.near = 0.3;
    g.camera.far = 2600;
    g.camera.fov = 62;
    g.camera.updateProjectionMatrix();
    if (this.v === 'easting') {
      this.fogBase = 0.0105;
      this.env = setupEnv(g, {
        top: 0xb18b58, horizon: 0xcda673, fog: 0xbb9562, fogDensity: this.fogBase, sunDir: [0.3, 0.55, 0.5], sunColor: 0xffdba6, sunInt: 1.7,
        hemiSky: 0xe6c898, hemiGround: 0x8a6c44, hemiInt: 1.15, exposure: 0.95, shadowHalf: 70, sunGlow: 0.3, clouds: 0.15, cloudColor: 0xd9b27c, envInt: 0.5, grade: [0.98, 0.98, 1.02, 1.05, 1.0, 0.92],
      });
      this.buildEasting();
    } else {
      this.fogBase = 0.003;
      this.env = setupEnv(g, {
        top: 0x7393b8, horizon: 0xd8cdb4, fog: 0xcbbfa3, fogDensity: this.fogBase, sunDir: [0.5, 0.78, 0.25], sunColor: 0xfff0d4, sunInt: 3.0,
        hemiSky: 0xdfe8f5, hemiGround: 0x8a7b62, hemiInt: 0.95, exposure: 0.95, shadowHalf: 95, sunGlow: 1.2, clouds: 0.5, cloudColor: 0xf4ecdc, envInt: 0.5, grade: [0.95, 0.99, 1.08, 1.04, 1.0, 0.94],
      });
      this.buildThunder();
    }
    this.me = buildTank('m1');
    this.me.g.traverse((o) => (o.receiveShadow = true));
    g.scene.add(this.me.g);
    this.engine = sfx.loop('tank');
    this.engine.gain(0.2);
    g.hud.hpMax = 100;
    g.hud.radarRange = 320;
    this.total = this.foes.length;
  }

  /* ───────────── maps ───────────── */

  private foe(kind: Foe['kind'], x: number, z: number, yaw: number, y = 0): Foe {
    const g = this.g;
    let grp: THREE.Group;
    let tank: Tank | undefined;
    let gun: THREE.Object3D | undefined;
    let man: Soldier | undefined;
    let r = 2.6;
    let h = 1.4;
    let hp = 100;
    let label = 'T-72';
    if (kind === 't72' || kind === 'bmp') {
      tank = buildTank(kind);
      grp = tank.g;
      if (kind === 'bmp') {
        r = 2.4;
        hp = 55;
        label = 'BMP-1';
      }
    } else if (kind === 'tech') {
      const p = buildPickup([0xd8d2c4, 0x8a8f96, 0x9c3a2e][Math.floor(rand(3))]);
      grp = p.g;
      gun = p.gun;
      r = 2.0;
      h = 1.1;
      hp = 40;
      label = 'Technical';
    } else {
      const s = buildSoldier({ uniform: 0x4f5238, vest: 0x3a3a30, skin: 0xb08560, head: Math.random() < 0.5 ? 'helmet' : 'wrap', headColor: 0x3d4a2c, launcher: true });
      s.pose({ phase: 0, speed: 0, crouch: Math.random() < 0.5 ? 1 : 0, aim: 1, pitch: 0, lean: 0.05 });
      grp = s.g;
      man = s;
      r = 0.9;
      h = 1.0;
      hp = 18;
      label = 'RPG team';
    }
    grp.position.set(x, y, z);
    grp.rotation.y = kind === 'rpg' ? yaw + Math.PI : yaw;
    g.scene.add(grp);
    const f: Foe = { kind, label, pos: new THREE.Vector3(x, y, z), hp, alive: true, g: grp, tank, gun, man, yaw, tYaw: yaw, fireT: rand(1.5, 5), burst: 0, aware: false, r, h, active: true, trigZ: 0, losT: rand(0.5), los: false, orbit: Math.random() < 0.5 ? 1 : -1, fixed: y > 1 };
    this.foes.push(f);
    return f;
  }

  private buildEasting() {
    const g = this.g;
    this.dust = [0.68, 0.55, 0.38];
    const tex = sandTex(0xc2a070, 'dsand');
    tex.repeat.set(220, 220);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.scene.add(ground);
    const b = new Batch();
    const mound = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const sandM = new THREE.MeshStandardMaterial({ map: sandTex(0xb5925f, 'dsand2'), roughness: 1 });
    const placed: [number, number][] = [];
    const d = g.settings.difficulty;
    const n72 = 9 + d;
    const nbmp = 5 + d;
    let tries = 0;
    while (placed.length < n72 + nbmp && tries++ < 500) {
      const x = rand(-270, 270);
      const z = rand(-780, -300);
      if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 55)) continue;
      const kind = placed.length < n72 ? 't72' : 'bmp';
      placed.push([x, z]);
      const f = this.foe(kind, x, z, Math.PI + rand(-0.3, 0.3));
      f.tYaw = f.yaw;
      // revetment
      b.add(mound, sandM, x, 0, z + 5.2, 0, 0, 0, 5.5, 1.5, 1.8);
      b.add(mound, sandM, x - 4.2, 0, z + 1, 0, 1.2, 0, 4.5, 1.3, 1.5);
      b.add(mound, sandM, x + 4.2, 0, z + 1, 0, -1.2, 0, 4.5, 1.3, 1.5);
    }
    for (let i = 0; i < 60; i++) b.add(mound, sandM, rand(-600, 600), -0.2, rand(-1000, 200), 0, rand(3), 0, rand(8, 30), rand(0.6, 2), rand(6, 20));
    for (let i = 0; i < 140; i++) b.box(std(0x6f6a40, 1, 0), rand(0.5, 1.2), rand(0.3, 0.7), rand(0.5, 1.2), rand(-500, 500), 0.2, rand(-900, 150), rand(3));
    b.build(g.scene);
    for (const [x, sz] of [[-70, -260], [75, -250], [150, -240]]) {
      const t = buildTank('m1');
      t.g.position.set(x, 0, 30);
      g.scene.add(t.g);
      this.allies.push({ t, pos: new THREE.Vector3(x, 0, 30 + rand(-10, 10)), fireT: rand(6, 12), stopZ: sz });
    }
    this.pos.set(0, 0, 40);
    g.setObjective('Destroy the dug-in armour', 'Advance east — thermal sight [N]');
  }

  private buildThunder() {
    const g = this.g;
    this.dust = [0.6, 0.52, 0.4];
    const tex = sandTex(0xb3a281, 'city');
    tex.repeat.set(200, 200);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -750;
    ground.receiveShadow = true;
    g.scene.add(ground);
    const at = asphaltTex();
    at.repeat.set(3, 190);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(27, 1760), new THREE.MeshStandardMaterial({ map: at, roughness: 0.95 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.03, -740);
    road.receiveShadow = true;
    g.scene.add(road);
    const lt = roadLineTex();
    lt.repeat.set(1, 150);
    const lm = new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const x of [-7, 7]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1760), lm);
      l.rotation.x = -Math.PI / 2;
      l.position.set(x, 0.05, -740);
      g.scene.add(l);
    }
    const b = new Batch();
    const conc = new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 1 });
    const bagM = new THREE.MeshStandardMaterial({ map: sandbagTex(), roughness: 1 });
    b.box(conc, 0.9, 0.3, 1760, 0, 0.15, -740, 0, 4);
    const facades = [0xb9a888, 0xa89a80, 0xc4b79b, 0x9c8f7a, 0xd0c4aa].map((c, i) => new THREE.MeshStandardMaterial({ map: facadeTex(c, i % 3).map, roughness: 0.95 }));
    const roofs: { x: number; z: number; w: number; d: number; h: number }[] = [];
    const building = (x: number, z: number, w: number, d: number, h: number) => {
      b.box(facades[Math.floor(rand(facades.length))], w, h, d, x, h / 2, z, 0, 6);
      b.box(conc, w + 0.4, 0.5, d + 0.4, x, h + 0.25, z, 0, 4);
      g.col.add(x, 0, z, w, h + 0.5, d);
      roofs.push({ x, z, w, d, h });
    };
    let blocks = 0;
    for (const sx of [-1, 1]) {
      let z = -30;
      while (z > -1560) {
        const d = rand(16, 30);
        if (Math.random() < 0.78) {
          const w = rand(14, 26);
          building(sx * (27 + w / 2 + rand(0, 10)), z - d / 2, w, d, 3 * Math.floor(rand(2, 6)));
        }
        blocks++;
        const kind = blocks % 7 === 2 ? 'stalinka' : blocks % 7 === 5 ? 'desertblock' : '';
        if (kind && placeBuilding(g, kind, sx * 92, z - d / 2, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 1.15, 3)) {
          z -= 27;
          continue;
        }
        if (Math.random() < 0.7) {
          const w = rand(20, 34);
          building(sx * (78 + w / 2 + rand(0, 20)), z - d / 2, w, d, 3 * Math.floor(rand(3, 8)));
        }
        z -= d + rand(6, 16);
      }
      for (let pz = -10; pz > -1540; pz -= rand(16, 34)) addPalm(b, sx * rand(16.5, 20), pz, rand(7, 11));
      for (let pz = -20; pz > -1540; pz -= 48) {
        b.box(std(0x6a6f72, 0.6, 0.6), 0.22, 9, 0.22, sx * 15, 4.5, pz);
        b.box(std(0x6a6f72, 0.6, 0.6), 2.4, 0.14, 0.14, sx * 13.9, 9, pz);
      }
    }
    // overpasses
    for (const z of [-420, -980]) {
      b.box(conc, 190, 1.3, 15, 0, 7.4, z, 0, 5);
      b.box(conc, 190, 0.9, 0.4, 0, 8.5, z - 7.4, 0, 5);
      b.box(conc, 190, 0.9, 0.4, 0, 8.5, z + 7.4, 0, 5);
      for (const x of [-15.5, 15.5, -50, 50]) {
        b.box(conc, 1.8, 6.8, 9, x, 3.4, z, 0, 4);
        g.col.add(x, 0, z, 1.8, 6.8, 9);
      }
      b.box(conc, 1.2, 6.8, 9, 0, 3.4, z, 0, 4);
      for (const sx of [-1, 1]) {
        b.box(sandTexMat(), 60, 7, 15, sx * 125, 3.2, z, 0, 0, 0, sx * 0.1);
      }
    }
    // signs
    for (const z of [-200, -700, -1250]) {
      b.box(std(0x6a6f72, 0.6, 0.6), 0.4, 8, 0.4, -14.5, 4, z);
      b.box(std(0x6a6f72, 0.6, 0.6), 0.4, 8, 0.4, 14.5, 4, z);
      b.box(std(0x6a6f72, 0.6, 0.6), 29, 0.4, 0.4, 0, 8, z);
      b.box(std(0x1f5a3a, 0.6, 0.2), 8, 2.6, 0.2, -6.5, 6.4, z + 0.3);
      b.box(std(0x1f5a3a, 0.6, 0.2), 8, 2.6, 0.2, 6.5, 6.4, z + 0.3);
      b.box(std(0xe8e8e0, 0.6, 0.1), 5, 0.3, 0.1, -6.5, 6.8, z + 0.45);
      b.box(std(0xe8e8e0, 0.6, 0.1), 3.6, 0.3, 0.1, -6.5, 6.0, z + 0.45);
      b.box(std(0xe8e8e0, 0.6, 0.1), 5, 0.3, 0.1, 6.5, 6.8, z + 0.45);
      b.box(std(0xe8e8e0, 0.6, 0.1), 3.6, 0.3, 0.1, 6.5, 6.0, z + 0.45);
    }
    // wrecks + checkpoints
    for (let z = -60; z > -1500; z -= rand(40, 90)) {
      const x = (Math.random() < 0.5 ? -1 : 1) * rand(9.5, 12.5);
      addCar(b, x, z, rand(-0.5, 0.5), [0xb8b2a2, 0x7a2f27, 0x2d4a66, 0xd6d0c0][Math.floor(rand(4))], Math.random() < 0.6);
      if (Math.random() < 0.35) this.fires.push({ x, y: 1.2, z, s: 1.2 });
    }
    // enemies
    const d = g.settings.difficulty;
    let cycle = 0;
    for (let z = -215; z > -1440; z -= rand(46, 62) - d * 4) {
      const sx = Math.random() < 0.5 ? -1 : 1;
      const k = cycle++ % 5;
      if (Math.abs(z + 420) < 30 || Math.abs(z + 980) < 30) {
        for (const x of [-9, 4, 11]) this.foe('rpg', x + rand(-2, 2), z > -700 ? -420 + 5.5 : -980 + 5.5, Math.PI, 8.05);
        continue;
      }
      if (k === 0 || k === 3) {
        const x = sx * rand(18, 22);
        const f = this.foe(k === 3 && cycle % 2 ? 'bmp' : 't72', x, z, Math.PI - sx * 0.35);
        f.tYaw = f.yaw;
        b.box(bagM, 6.5, 1.3, 1.2, x, 0.65, z + 5, 0, 1.2);
      } else if (k === 1 || k === 4) {
        for (let i = 0; i < 2 + (d > 0 ? 1 : 0); i++) {
          const low = roofs.filter((q) => q.h <= 9.5 && Math.abs(q.z - z) < 26 && Math.abs(q.x) < 52);
          if (low.length && i === 0) {
            const q = low[Math.floor(rand(low.length))];
            const ex = q.x - Math.sign(q.x) * (q.w / 2 - 1);
            this.foe('rpg', ex, clamp(z, q.z - q.d / 2 + 1, q.z + q.d / 2 - 1), 0, q.h + 0.5);
          } else {
            const x = (i % 2 ? -1 : 1) * rand(15, 21);
            const zz = z + rand(-10, 10);
            this.foe('rpg', x, zz, 0);
            b.box(bagM, 2.6, 1.0, 0.8, x, 0.5, zz + 1.3, 0, 1.2);
          }
        }
      } else {
        for (let i = 0; i < 1 + (d > 1 ? 1 : 0) + (cycle % 2); i++) {
          const f = this.foe('tech', sx * (58 + i * 8) * (i % 2 ? -1 : 1), z - 50 - i * 14, 0);
          f.active = false;
          f.trigZ = z + 75;
          f.g.visible = false;
        }
      }
    }
    b.build(g.scene);
    // end zone
    const gate = new Batch();
    gate.box(conc, 4, 9, 4, -17, 4.5, this.endZ, 0, 4);
    gate.box(conc, 4, 9, 4, 17, 4.5, this.endZ, 0, 4);
    gate.box(conc, 38, 2, 4, 0, 9.5, this.endZ, 0, 4);
    gate.build(g.scene);
    for (const [x, z] of [[-340, -500], [420, -900], [-520, -1300], [260, -1700], [-200, -1900]]) this.fires.push({ x, y: 0, z, s: 12 });
    for (let i = 0; i < 2; i++) {
      const h = buildHeli();
      h.g.scale.setScalar(1.3);
      g.scene.add(h.g);
      this.helis.push({ h, pos: new THREE.Vector3(i ? 70 : -60, 55 + i * 12, -120 - i * 60), off: i * 40 });
    }
    this.pos.set(-6.5, 0, 30);
    g.setObjective('Push north on Highway 8', 'Phase line 1 ahead');
  }

  /* ───────────── helpers ───────────── */

  private boom(x: number, y: number, z: number, s: number) {
    const g = this.g;
    g.fx.explosion(x, y, z, s, this.dust);
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    sfx.explosion(clamp(1.15 - d / 350, 0.1, 1));
    g.shake(clamp(1.3 - d / 45, 0, 1.3));
  }

  private hurt(d: number, sx: number, sz: number) {
    if (this.dead || this.g.over) return;
    this.hp -= this.v === 'thunder' ? d * 0.5 : d;
    this.g.hurtFrom(sx, sz, this.pos.x, this.pos.z, this.camYaw);
    sfx.hurt();
    this.g.shake(0.9);
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.boom(this.pos.x, 2, this.pos.z, 3);
      this.fires.push({ x: this.pos.x, y: 2, z: this.pos.z, s: 1.6 });
      this.g.finish(false, 'Your tank was knocked out.', 3);
    }
  }

  private damageFoe(f: Foe, d: number, byPlayer = true) {
    if (!f.alive) return;
    f.hp -= d;
    f.aware = true;
    if (f.hp > 0) return;
    f.alive = false;
    const g = this.g;
    if (f.kind === 'rpg') {
      const imp = this.tv2.set(f.pos.x - this.pos.x, 0, f.pos.z - this.pos.z).normalize().multiplyScalar(d > 30 ? 8 : 3.5).clone();
      imp.y = d > 30 ? 5 : 0.8;
      this.bodies.push(new Ragdoll(g.scene, f.man!, g.col, new THREE.Vector3(), imp, null, d > 30));
      if (this.bodies.length > 14) this.bodies.shift()!.dispose();
    } else {
      this.boom(f.pos.x, 1.5, f.pos.z, 2.6);
      this.fires.push({ x: f.pos.x, y: 1.8, z: f.pos.z, s: 1.3 });
      f.g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          mat.color.multiplyScalar(0.18);
          mat.emissive?.setHex(0);
          m.material = mat;
        }
      });
      if (f.tank) {
        f.tank.turret.position.x += rand(-0.6, 0.6);
        f.tank.turret.rotation.z = rand(-0.25, 0.25);
        f.tank.gun.rotation.x = -0.15;
      }
      g.col.add(f.pos.x, 0, f.pos.z, 3.4, 2.2, 3.4);
    }
    if (byPlayer) {
      g.hud.kills++;
      g.hud.score += f.kind === 't72' ? 400 : f.kind === 'bmp' ? 250 : f.kind === 'tech' ? 150 : 80;
      g.feed(`${f.label} destroyed`, f.kind === 't72' ? 'head' : 'kill');
      sfx.kill();
    } else g.feed(`Platoon · ${f.label} destroyed`, 'info');
    for (const o of this.foes) if (o.alive && o.pos.distanceToSquared(f.pos) < 120 * 120) o.aware = true;
  }

  private splash(x: number, y: number, z: number, radius: number, dmg: number, direct: Foe | null) {
    this.boom(x, y, z, radius / 4.5);
    if (direct) this.damageFoe(direct, 130);
    for (const f of this.foes) {
      if (!f.alive || f === direct || !f.active) continue;
      const d = Math.hypot(f.pos.x - x, f.pos.y + f.h - y, f.pos.z - z);
      if (d < radius + f.r) this.damageFoe(f, (f.kind === 't72' ? 0.3 : 1) * dmg * (1 - d / (radius + f.r)));
      if (d < 70) f.aware = true;
    }
  }

  /** Ray against foes; returns foe and sets this.hit.t to distance. */
  private rayFoes(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Foe | null {
    let best = max;
    let res: Foe | null = null;
    for (const f of this.foes) {
      if (!f.alive || !f.active) continue;
      const t = raySphere(ox, oy, oz, dx, dy, dz, f.pos.x, f.pos.y + f.h, f.pos.z, f.r);
      if (t >= 0 && t < best) {
        best = t;
        res = f;
      }
    }
    this.hit.t = best;
    return res;
  }

  /* ───────────── update ───────────── */

  update(dt: number) {
    const g = this.g;
    const inp = g.input;
    const h = g.hud;
    h.markers.length = 0;
    h.blips.length = 0;
    h.warn = '';
    if (!this.said.has('i') && g.time > 1.5) {
      this.said.add('i');
      if (this.v === 'easting') g.say('EAGLE 6', 'Contact front! Tanks, direct front! Fire, fire sabot — keep moving east!');
      else g.say('ROGUE 6', 'All Rogue elements — we are rolling. Do not stop for anything. Keep your interval.');
    }
    // ── look
    if (!this.dead) {
      const s = 0.0019 * g.settings.sens * (1 - this.zoom * 0.72);
      this.camYaw -= inp.mdx * s;
      this.camPitch = clamp(this.camPitch - inp.mdy * s, -0.32, 0.42);
    }
    const zoomWant = inp.mouse[2] && !this.dead ? 1 : 0;
    this.zoom = damp(this.zoom, zoomWant, 12, dt);
    const cp = Math.cos(this.camPitch);
    this.camDir.set(-Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), -Math.cos(this.camYaw) * cp);

    // ── drive
    let thr = 0;
    let turn = 0;
    if (!this.dead) {
      if (inp.down('KeyW')) thr += 1;
      if (inp.down('KeyS')) thr -= 1;
      if (inp.down('KeyA')) turn += 1;
      if (inp.down('KeyD')) turn -= 1;
    }
    const target = thr > 0 ? 17 : thr < 0 ? -7 : 0;
    this.speed = damp(this.speed, target, thr === 0 ? 1.4 : 0.9, dt);
    this.hullYaw += turn * 0.85 * dt * (this.speed < -0.5 ? -1 : 1);
    const bx = this.pos.x;
    const bz = this.pos.z;
    this.pos.x += -Math.sin(this.hullYaw) * this.speed * dt;
    this.pos.z += -Math.cos(this.hullYaw) * this.speed * dt;
    this.pos.y = 0;
    g.col.resolve(this.pos, 2.5, 2.6, 0.1);
    this.pos.y = 0;
    if (this.v === 'thunder') {
      this.pos.x = clamp(this.pos.x, -92, 92);
      this.pos.z = clamp(this.pos.z, -1520, 45);
    } else {
      this.pos.x = clamp(this.pos.x, -480, 480);
      this.pos.z = clamp(this.pos.z, -950, 120);
    }
    const moved = Math.hypot(this.pos.x - bx, this.pos.z - bz);
    if (moved < Math.abs(this.speed) * dt * 0.5) this.speed *= 1 - Math.min(1, dt * 5);
    this.engine.rate(Math.min(1, Math.abs(this.speed) / 17 + Math.abs(turn) * 0.3));
    this.engine.gain(this.dead ? 0 : 0.2 + Math.abs(thr) * 0.08);
    if (Math.abs(this.speed) > 2 && Math.random() < dt * 22) {
      const side = Math.random() < 0.5 ? -1.6 : 1.6;
      const rx = this.pos.x + Math.cos(this.hullYaw) * side + Math.sin(this.hullYaw) * 3.6;
      const rz = this.pos.z - Math.sin(this.hullYaw) * side + Math.cos(this.hullYaw) * 3.6;
      g.fx.smoke.spawn(rx, 0.4, rz, rand(-1, 1), rand(0.6, 2), rand(-1, 1), rand(1.4, 2.6), 1.2, 5.5, this.dust[0], this.dust[1], this.dust[2], 0.32, 0, 0.6);
    }

    // ── camera first, so the aim ray is exactly the screen-centre ray
    const cam = g.camera;
    const pivotY = 3.4;
    const me = this.me;
    if (this.zoom > 0.5) {
      cam.position.set(this.pos.x + this.gunDir.x * 1.2, 3.25, this.pos.z + this.gunDir.z * 1.2).addScaledVector(this.tv.set(Math.cos(this.turYaw), 0, -Math.sin(this.turYaw)), 0.9);
      me.g.visible = false;
    } else {
      me.g.visible = true;
      cam.position.set(this.pos.x - this.camDir.x * 12.5, pivotY + 2.4 - this.camDir.y * 12.5, this.pos.z - this.camDir.z * 12.5);
      if (cam.position.y < 0.8) cam.position.y = 0.8;
    }
    cam.lookAt(this.tv.set(cam.position.x + this.camDir.x * 50, cam.position.y + this.camDir.y * 50 + (this.zoom > 0.5 ? 0 : -3.2), cam.position.z + this.camDir.z * 50));
    cam.updateMatrixWorld();
    cam.getWorldDirection(this.viewDir);
    // ── aim
    const s0 = this.zoom > 0.5 ? 4 : 15;
    const vd = this.viewDir;
    const ox = cam.position.x + vd.x * s0;
    const oy = cam.position.y + vd.y * s0;
    const oz = cam.position.z + vd.z * s0;
    g.col.raycast(ox, oy, oz, vd.x, vd.y, vd.z, 900, this.hit);
    let at = this.hit.t;
    const fAim = this.rayFoes(ox, oy, oz, vd.x, vd.y, vd.z, at);
    at = Math.max(6, this.hit.t);
    const ax = ox + vd.x * at;
    const ay = oy + vd.y * at;
    const az = oz + vd.z * at;
    const wantYaw = Math.atan2(-(ax - this.pos.x), -(az - this.pos.z));
    const dyaw = angDiff(this.turYaw, wantYaw);
    this.turYaw += clamp(dyaw, -1.05 * dt, 1.05 * dt);
    const hd = Math.hypot(ax - this.pos.x, az - this.pos.z);
    const wantPitch = clamp(Math.atan2(ay - 2.3, hd), -0.15, 0.36);
    this.gunPitch += clamp(wantPitch - this.gunPitch, -0.7 * dt, 0.7 * dt);
    const gp = Math.cos(this.gunPitch);
    this.gunDir.set(-Math.sin(this.turYaw) * gp, Math.sin(this.gunPitch), -Math.cos(this.turYaw) * gp);
    me.g.position.copy(this.pos);
    me.g.rotation.y = this.hullYaw;
    me.turret.rotation.y = this.turYaw - this.hullYaw;
    me.gun.rotation.x = this.gunPitch;
    this.recoil = damp(this.recoil, 0, 5, dt);
    me.gun.position.z = -2.2 + this.recoil * 0.9;
    me.g.rotation.x = this.recoil * 0.03 * Math.cos(this.turYaw - this.hullYaw);
    me.g.updateMatrixWorld(true);
    const mz = me.muzzle.getWorldPosition(this.tv2).clone();

    const fov = this.zoom > 0.5 ? 17 : 62;
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    // gun reticle
    g.col.raycast(mz.x, mz.y, mz.z, this.gunDir.x, this.gunDir.y, this.gunDir.z, 900, this.hit);
    let gt = this.hit.t;
    this.rayFoes(mz.x, mz.y, mz.z, this.gunDir.x, this.gunDir.y, this.gunDir.z, gt);
    gt = this.hit.t;
    this.tv.set(mz.x + this.gunDir.x * gt, mz.y + this.gunDir.y * gt, mz.z + this.gunDir.z * gt).project(cam);
    h.gunX = clamp(this.tv.x * 0.5 + 0.5, 0, 1);
    h.gunY = clamp(-this.tv.y * 0.5 + 0.5, 0, 1);

    // ── weapons
    this.reload = Math.max(0, this.reload - dt);
    this.coaxT -= dt;
    this.coaxHeat = Math.max(0, this.coaxHeat - dt * 0.3);
    this.smokeT = Math.max(0, this.smokeT - dt);
    if (!this.dead) {
      if (inp.mousePressed[0] && this.reload <= 0 && this.shells > 0) {
        this.shells--;
        this.reload = 3.2;
        this.recoil = 1;
        h.shots++;
        sfx.tankGun(1);
        g.shake(1.1);
        g.fx.muzzle(mz.x, mz.y, mz.z, this.gunDir.x, this.gunDir.y, this.gunDir.z, 6);
        for (let i = 0; i < 8; i++) g.fx.smoke.spawn(mz.x, mz.y, mz.z, this.gunDir.x * rand(4, 22) + rand(-3, 3), rand(-1, 3), this.gunDir.z * rand(4, 22) + rand(-3, 3), rand(1, 2.4), 1.5, 7, 0.75, 0.72, 0.68, 0.4, 0, 1.6);
        for (let i = 0; i < 10; i++) g.fx.smoke.spawn(this.pos.x + rand(-4, 4), 0.3, this.pos.z + rand(-4, 4), rand(-5, 5), rand(0.5, 2), rand(-5, 5), rand(1, 2), 2, 7, this.dust[0], this.dust[1], this.dust[2], 0.4, 0, 1.5);
        g.fx.light(mz.x, mz.y, mz.z, 0xffb060, 1500, 70, 0.12);
        const m = new THREE.Mesh(this.shellGeo, this.shellMat);
        g.scene.add(m);
        this.shots.push({ m, pos: mz.clone(), dir: this.gunDir.clone(), life: 3 });
        for (const f of this.foes) if (f.alive && f.pos.distanceToSquared(this.pos) < 330 * 330) f.aware = true;
      }
      if (inp.down('Space') && this.coaxT <= 0 && this.coaxHeat < 1) {
        this.coaxT = 0.075;
        this.coaxHeat += 0.045;
        sfx.shot('mg', 0.8);
        const d = this.tv.copy(this.gunDir);
        d.x += rand(-0.006, 0.006);
        d.y += rand(-0.006, 0.006);
        d.z += rand(-0.006, 0.006);
        d.normalize();
        const sx = mz.x - this.gunDir.x * 3 + Math.cos(this.turYaw) * 0.5;
        const sz = mz.z - this.gunDir.z * 3 - Math.sin(this.turYaw) * 0.5;
        g.col.raycast(sx, mz.y, sz, d.x, d.y, d.z, 600, this.hit);
        const wt = this.hit.t;
        const nx = this.hit.nx;
        const ny = this.hit.ny;
        const nz = this.hit.nz;
        const f = this.rayFoes(sx, mz.y, sz, d.x, d.y, d.z, wt);
        const t = this.hit.t;
        const ex = sx + d.x * t;
        const ey = mz.y + d.y * t;
        const ez = sz + d.z * t;
        g.fx.tracer(sx, mz.y, sz, ex, ey, ez, 'r', 500, 0.07, 14);
        if (f) {
          this.damageFoe(f, f.kind === 'rpg' ? 12 : f.kind === 'tech' ? 7 : f.kind === 'bmp' ? 1.2 : 0.3);
          h.hitT = g.time;
          h.hitKind = 1;
          g.fx.impact(ex, ey, ez, -d.x, 0.5, -d.z, 0.3, 0.3, 0.3);
        } else if (t < 599) g.fx.impact(ex, ey, ez, nx, ny, nz, this.dust[0], this.dust[1], this.dust[2]);
      }
      if (inp.hit('KeyQ') && this.smokeN > 0 && this.smokeT <= 0) {
        this.smokeN--;
        this.smokeT = 9;
        sfx.missile(0.5);
        g.feed('Smoke deployed', 'info');
      }
      if (inp.hit('KeyN') && this.v === 'easting') {
        this.thermal = !this.thermal;
        sfx.beep(this.thermal ? 1600 : 800, 0.1, 0.08);
        this.env.fog.density = this.thermal ? 0.0026 : this.fogBase;
        g.setFilter(this.thermal ? 'grayscale(1) contrast(1.5) brightness(0.8)' : '');
        if (g.bloom) g.bloom.strength = this.thermal ? 0.9 : 0.42;
        const set = (t: Tank | undefined, on: boolean) => t?.mats.forEach((mm) => { mm.emissive.setHex(on ? 0xffffff : 0); mm.emissiveIntensity = on ? 1.1 : 0; });
        for (const f of this.foes) if (f.alive) set(f.tank, this.thermal);
        for (const a of this.allies) set(a.t, this.thermal);
        h.vision = this.thermal;
      }
    }
    if (this.smokeT > 6 && Math.random() < dt * 40) {
      const a = rand(6.28);
      const c = rand(0.75, 0.9);
      g.fx.smoke.spawn(this.pos.x + Math.cos(a) * rand(6, 16), rand(0.5, 3), this.pos.z + Math.sin(a) * rand(6, 16), rand(-1, 1), rand(0.3, 1.2), rand(-1, 1), rand(5, 8), 5, 13, c, c, c, 0.7, 0, 0.3);
    }

    // ── own shells
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      const step = 480 * dt;
      const hw = g.col.raycast(s.pos.x, s.pos.y, s.pos.z, s.dir.x, s.dir.y, s.dir.z, step, this.hit);
      const wt = this.hit.t;
      const f = this.rayFoes(s.pos.x, s.pos.y, s.pos.z, s.dir.x, s.dir.y, s.dir.z, hw ? wt : step);
      if (f || hw) {
        const t = this.hit.t;
        const x = s.pos.x + s.dir.x * t;
        const y = Math.max(0.3, s.pos.y + s.dir.y * t);
        const z = s.pos.z + s.dir.z * t;
        const before = h.kills;
        this.splash(x, y, z, 7, 70, f);
        if (f || h.kills > before) {
          h.hits++;
          h.hitT = g.time;
          h.hitKind = h.kills > before ? 2 : 1;
        }
        g.scene.remove(s.m);
        this.shots.splice(i, 1);
        continue;
      }
      s.pos.addScaledVector(s.dir, step);
      s.dir.y -= dt * 0.012;
      s.m.position.copy(s.pos);
      s.m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, s.dir);
      if (s.life <= 0) {
        g.scene.remove(s.m);
        this.shots.splice(i, 1);
      }
    }

    // ── enemies
    let alive = 0;
    const px = this.pos.x;
    const pz = this.pos.z;
    const awareR = this.v === 'easting' ? 210 : 185;
    const range = this.v === 'easting' ? 330 : 300;
    const smokeMul = this.smokeT > 0 ? 0.22 : 1;
    const spd = Math.abs(this.speed);
    for (const f of this.foes) {
      if (!f.alive) continue;
      alive++;
      if (!f.active) {
        if (pz < f.trigZ) {
          f.active = true;
          f.aware = true;
          f.g.visible = true;
        } else continue;
      }
      const dx = px - f.pos.x;
      const dz = pz - f.pos.z;
      const dist = Math.hypot(dx, dz);
      if (!f.aware && dist < awareR) f.aware = true;
      f.losT -= dt;
      if (f.losT <= 0) {
        f.losT = rand(0.25, 0.45);
        f.los = dist < range + 60 && g.col.los(f.pos.x, f.pos.y + (f.kind === 'rpg' ? 1.5 : 2.3), f.pos.z, px, 2.2, pz);
      }
      const bearing = Math.atan2(-dx, -dz);
      const rdx = -dx;
      const rdz = -dz;
      if (f.aware || this.thermal || dist < 120) h.blips.push({ x: rdx * Math.cos(this.camYaw) - rdz * Math.sin(this.camYaw), y: -rdx * Math.sin(this.camYaw) - rdz * Math.cos(this.camYaw), k: f.kind === 't72' || f.kind === 'bmp' ? 1 : 3 });
      if (!f.aware) continue;
      const vol = clamp(1 - dist / 380, 0.08, 0.9);
      if (f.kind === 't72' || f.kind === 'bmp') {
        const t = f.tank!;
        const d = angDiff(f.tYaw, bearing);
        f.tYaw += clamp(d, -0.55 * dt, 0.55 * dt);
        t.turret.rotation.y = f.tYaw - f.yaw;
        f.fireT -= dt;
        if (f.los && dist < range && Math.abs(d) < 0.07 && f.fireT <= 0 && !this.dead) {
          const m = t.muzzle.getWorldPosition(this.tv);
          const big = f.kind === 't72';
          let p = (big ? 0.33 : 0.26) * (this.v === 'thunder' ? 0.72 : 1) * g.diff * (1 - dist / 620) * smokeMul;
          if (spd > 8) p *= 0.62;
          const hitMe = Math.random() < p;
          const txx = hitMe ? px : px + rand(6, 16) * (Math.random() < 0.5 ? -1 : 1);
          const tzz = hitMe ? pz : pz + rand(6, 16) * (Math.random() < 0.5 ? -1 : 1);
          g.fx.muzzle(m.x, m.y, m.z, Math.sin(-f.tYaw + Math.PI), 0, -Math.cos(f.tYaw), big ? 5 : 2);
          g.fx.light(m.x, m.y, m.z, 0xffb060, 700, 50, 0.1);
          g.fx.tracer(m.x, m.y, m.z, txx, hitMe ? 1.8 : 0.3, tzz, 'r', 460, big ? 0.3 : 0.14, big ? 16 : 8);
          if (big) sfx.tankGun(vol * 0.8);
          else sfx.shot('lmg', vol);
          this.impacts.push({ t: g.time + dist / 460, x: txx, y: hitMe ? 1.8 : 0.3, z: tzz, dmg: hitMe ? (big ? rand(10, 15) : rand(3, 5)) * Math.sqrt(g.diff) : 0, sx: f.pos.x, sz: f.pos.z, s: big ? 1.4 : 0.6 });
          if (big) f.fireT = rand(6, 8.5) / Math.sqrt(g.diff);
          else {
            f.burst = f.burst <= 0 ? 3 : f.burst - 1;
            f.fireT = f.burst > 0 ? 0.35 : rand(3, 5);
          }
        }
      } else if (f.kind === 'tech') {
        // drive: approach then orbit
        let wx: number;
        let wz: number;
        if (dist > 48) {
          wx = dx;
          wz = dz;
        } else {
          wx = -dz * f.orbit + dx * (dist > 30 ? 0.3 : -0.4);
          wz = dx * f.orbit + dz * (dist > 30 ? 0.3 : -0.4);
        }
        const wy = Math.atan2(-wx, -wz);
        f.yaw += clamp(angDiff(f.yaw, wy), -1.6 * dt, 1.6 * dt);
        const before = this.tv.copy(f.pos);
        f.pos.x += -Math.sin(f.yaw) * 13 * dt;
        f.pos.z += -Math.cos(f.yaw) * 13 * dt;
        g.col.resolve(f.pos, 1.7, 2, 0.1);
        f.pos.y = 0;
        if (f.pos.distanceTo(before) < 13 * dt * 0.4 && Math.random() < dt * 2) f.orbit *= -1;
        const td = Math.hypot(f.pos.x - px, f.pos.z - pz);
        if (td < 4.6) {
          this.damageFoe(f, 999);
          continue;
        }
        f.g.position.copy(f.pos);
        f.g.rotation.y = f.yaw;
        if (f.gun) f.gun.rotation.y = bearing - f.yaw;
        if (Math.random() < dt * 8) g.fx.smoke.spawn(f.pos.x, 0.3, f.pos.z, rand(-1, 1), rand(0.5, 1.5), rand(-1, 1), rand(1, 2), 1, 4, this.dust[0], this.dust[1], this.dust[2], 0.3);
        f.fireT -= dt;
        if (f.los && dist < 150 && f.fireT <= 0 && !this.dead) {
          f.burst = f.burst <= 0 ? 8 : f.burst - 1;
          f.fireT = f.burst > 0 ? 0.11 : rand(1.4, 2.6);
          const hitMe = Math.random() < 0.3 * g.diff * smokeMul;
          g.fx.tracer(f.pos.x, 2, f.pos.z, px + (hitMe ? 0 : rand(-5, 5)), hitMe ? 1.8 : rand(0, 4), pz + (hitMe ? 0 : rand(-5, 5)), 'g', 420, 0.08, 12);
          sfx.shot('mg', vol * 0.6);
          if (hitMe) this.hurt(rand(0.5, 1.1) * Math.sqrt(g.diff), f.pos.x, f.pos.z);
        }
      } else {
        f.g.rotation.y = Math.atan2(dx, dz);
        f.fireT -= dt;
        if (f.los && dist < 130 && dist > 9 && f.fireT <= 0 && !this.dead) {
          f.fireT = rand(6.5, 10) / Math.sqrt(g.diff);
          const m = new THREE.Mesh(this.shellGeo, std(0x3a4226, 0.6, 0.3));
          m.scale.set(0.5, 0.35, 0.5);
          g.scene.add(m);
          const tt = dist / 58;
          const lead = smokeMul < 1 ? rand(-9, 9) : rand(-3.6, 3.6);
          const vel = new THREE.Vector3(px + -Math.sin(this.hullYaw) * this.speed * tt * 0.8 + lead - f.pos.x, 1.6 - (f.pos.y + 1.5), pz + -Math.cos(this.hullYaw) * this.speed * tt * 0.8 + lead - f.pos.z).normalize().multiplyScalar(58);
          this.rpgs.push({ m, pos: new THREE.Vector3(f.pos.x, f.pos.y + 1.5, f.pos.z), vel, life: 4 });
          sfx.missile(vol);
          if (dist < 90) h.warn = 'RPG!';
        }
      }
    }
    // rpgs
    for (let i = this.rpgs.length - 1; i >= 0; i--) {
      const r = this.rpgs[i];
      r.life -= dt;
      const sp = r.vel.length();
      const d = this.tv.copy(r.vel).divideScalar(sp);
      const hw = g.col.raycast(r.pos.x, r.pos.y, r.pos.z, d.x, d.y, d.z, sp * dt + 0.3, this.hit);
      r.pos.addScaledVector(r.vel, dt);
      r.m.position.copy(r.pos);
      r.m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, d);
      g.fx.smoke.spawn(r.pos.x, r.pos.y, r.pos.z, rand(-0.4, 0.4), rand(0, 0.8), rand(-0.4, 0.4), rand(0.8, 1.5), 0.5, 2.4, 0.78, 0.78, 0.78, 0.4);
      g.fx.fire.spawn(r.pos.x, r.pos.y, r.pos.z, 0, 0, 0, 0.08, 1, 0.3, 5, 2.5, 0.8, 1);
      const near = Math.hypot(r.pos.x - px, r.pos.y - 1.6, r.pos.z - pz) < 3.3;
      if (near || hw || r.life <= 0) {
        this.boom(r.pos.x, Math.max(0.3, r.pos.y), r.pos.z, 1.2);
        if (near) this.hurt(rand(3.5, 6) * Math.sqrt(g.diff), r.pos.x - d.x * 10, r.pos.z - d.z * 10);
        g.scene.remove(r.m);
        this.rpgs.splice(i, 1);
      }
    }
    for (const r of this.bodies) r.update(dt);
    // delayed impacts
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const im = this.impacts[i];
      if (g.time >= im.t) {
        this.boom(im.x, im.y, im.z, im.s);
        if (im.dmg > 0 && Math.hypot(px - im.x, pz - im.z) < 6) this.hurt(im.dmg, im.sx, im.sz);
        this.impacts.splice(i, 1);
      }
    }
    // allies
    for (const a of this.allies) {
      if (a.pos.z > a.stopZ) {
        a.pos.z -= 6.5 * dt;
        if (Math.random() < dt * 10) g.fx.smoke.spawn(a.pos.x + rand(-1.5, 1.5), 0.4, a.pos.z + 3.6, rand(-1, 1), rand(0.6, 2), rand(-1, 1), rand(1.4, 2.6), 1.2, 5.5, this.dust[0], this.dust[1], this.dust[2], 0.32);
      }
      a.t.g.position.copy(a.pos);
      g.mark(this.tv.set(a.pos.x, 4.5, a.pos.z), '', 'friend', this.pos);
      const rdx = a.pos.x - px;
      const rdz = a.pos.z - pz;
      h.blips.push({ x: rdx * Math.cos(this.camYaw) - rdz * Math.sin(this.camYaw), y: -rdx * Math.sin(this.camYaw) - rdz * Math.cos(this.camYaw), k: 0 });
      a.fireT -= dt;
      let tgt: Foe | null = null;
      let bd = 300;
      for (const f of this.foes) {
        if (!f.alive) continue;
        const d = f.pos.distanceTo(a.pos);
        if (d < bd) {
          bd = d;
          tgt = f;
        }
      }
      if (tgt) {
        const want = Math.atan2(-(tgt.pos.x - a.pos.x), -(tgt.pos.z - a.pos.z));
        a.t.turret.rotation.y += clamp(angDiff(a.t.turret.rotation.y, want), -0.6 * dt, 0.6 * dt);
        if (a.fireT <= 0) {
          a.fireT = rand(10, 16);
          const m = a.t.muzzle.getWorldPosition(this.tv);
          g.fx.muzzle(m.x, m.y, m.z, 0, 0, -1, 5);
          g.fx.tracer(m.x, m.y, m.z, tgt.pos.x, 1.5, tgt.pos.z, 'y', 480, 0.3, 16);
          sfx.tankGun(clamp(1 - a.pos.distanceTo(this.pos) / 300, 0.1, 0.7));
          if (Math.random() < 0.12 && alive > 5) this.damageFoe(tgt, 200, false);
          else this.impacts.push({ t: g.time + bd / 480, x: tgt.pos.x + rand(-8, 8), y: 0.3, z: tgt.pos.z + rand(-8, 8), dmg: 0, sx: 0, sz: 0, s: 1.2 });
        }
      }
    }
    // helicopters / flyby
    for (const hl of this.helis) {
      hl.pos.z = pz - 160 - hl.off + Math.sin(g.time * 0.2 + hl.off) * 60;
      hl.pos.x += Math.cos(g.time * 0.15 + hl.off) * dt * 6;
      hl.h.g.position.copy(hl.pos);
      hl.h.g.rotation.x = -0.12;
      hl.h.rotor.rotation.y += dt * 38;
      hl.h.tail.rotation.x += dt * 50;
      if (Math.random() < dt * 0.12 && alive > 0) {
        g.fx.tracer(hl.pos.x, hl.pos.y - 2, hl.pos.z, hl.pos.x + rand(-40, 40), 0, hl.pos.z - rand(150, 300), 'r', 500, 0.2, 20);
        sfx.shot('far', 0.4);
      }
    }
    if (this.v === 'thunder') {
      this.flyT -= dt;
      if (this.flyT <= 0 && !this.flyby) {
        this.flyT = rand(35, 55);
        this.flyby = buildJet('a10').g;
        this.flyby.scale.setScalar(1.4);
        this.flyby.position.set(px + 140, 110, pz + 900);
        g.scene.add(this.flyby);
        sfx.missile(0.6);
      }
      if (this.flyby) {
        this.flyby.position.z -= 190 * dt;
        this.flyby.position.x -= 14 * dt;
        if (this.flyby.position.z < pz - 1400) {
          g.scene.remove(this.flyby);
          this.flyby = null;
        }
      }
    }
    for (const f of this.fires) {
      const d2 = (f.x - px) ** 2 + (f.z - pz) ** 2;
      if (f.s < 5 && d2 > 500 * 500) continue;
      if (Math.random() < dt * 8) g.fx.flame(f.x, f.y, f.z, f.s);
      if (Math.random() < dt * (f.s > 5 ? 3.5 : 5)) g.fx.smokeColumn(f.x, f.y + f.s, f.z, f.s * 0.9, 0.04);
    }

    // ── objectives
    if (!g.over) {
      if (this.v === 'easting') {
        h.objDetail = `Enemy armour remaining: ${alive} / ${this.total}`;
        h.progress = 1 - alive / this.total;
        if (alive <= 3) for (const f of this.foes) if (f.alive) g.mark(this.tv.set(f.pos.x, 4, f.pos.z), f.label, 'enemy', this.pos);
        if (alive === 0) {
          g.say('EAGLE 6', 'Cease fire, cease fire. Nothing left moving out there. Outstanding.');
          g.finish(true, 'The line at 73 Easting is broken.', 4.5);
        } else if (!this.thermal && g.time > 14 && !this.said.has('t')) {
          this.said.add('t');
          g.say('GUNNER', 'Cannot see a thing in this dust. Switch to thermals — N.');
        }
      } else {
        const prog = clamp(-this.pos.z / -this.endZ, 0, 1);
        h.progress = prog;
        if (this.cpI < this.checkpoints.length && pz < this.checkpoints[this.cpI]) {
          this.cpI++;
          this.hp = Math.min(100, this.hp + 50);
          this.shells = Math.min(40, this.shells + 12);
          this.smokeN = Math.min(3, this.smokeN + 1);
          h.score += 400;
          g.banner(`PHASE LINE ${this.cpI}`, 'Field repairs · ammunition cross-levelled', 3);
          g.say('ROGUE 6', ['Phase line one. Overpass ahead — watch the high ground!', 'Phase line two. Keep pushing, we are over halfway.', 'Last stretch! Airport road is dead ahead!'][this.cpI - 1]);
          sfx.objective();
        }
        const nextZ = this.cpI < this.checkpoints.length ? this.checkpoints[this.cpI] : this.endZ;
        g.mark(this.tv.set(0, 9, nextZ), this.cpI < this.checkpoints.length ? `PHASE LINE ${this.cpI + 1}` : 'LINK-UP', 'obj', this.pos);
        h.objDetail = `${Math.max(0, Math.round(pz - this.endZ))} m to the airport link-up`;
        if (pz < this.endZ + 14) {
          g.say('ROGUE 6', 'We are through! All elements, link up at the airport.');
          g.finish(true, 'The column reached the airport.', 4);
        }
      }
    }
    if (!h.warn && this.hp < 30) h.warn = 'ARMOUR CRITICAL';
    void fAim;

    // HUD
    h.hp = this.hp;
    h.weapon = '120MM HEAT';
    h.ammo = this.shells;
    h.reserve = -1;
    h.fireMode = this.reload > 0 ? 'LOADING' : 'READY';
    h.reload = this.reload > 0 ? 1 - this.reload / 3.2 : 0;
    h.heat = this.coaxHeat;
    h.speed = Math.abs(this.speed) * 3.6;
    h.heading = (((-this.camYaw * 180) / Math.PI) % 360 + 360) % 360;
    h.scope = this.zoom > 0.5;
    h.slots = [
      { key: 'SPC', label: 'COAX 7.62', count: -1, cd: this.coaxHeat },
      { key: 'Q', label: 'SMOKE', count: this.smokeN, cd: this.smokeT / 9 },
    ];
    if (this.v === 'easting') h.slots.push({ key: 'N', label: this.thermal ? 'THERMAL ON' : 'THERMAL', count: -1, cd: 0 });
    this.env.follow(this.pos);
  }

  dispose() {
    this.engine.stop();
    this.g.setFilter('');
  }
}

let _sandMat: THREE.MeshStandardMaterial | null = null;
function sandTexMat() {
  if (!_sandMat) _sandMat = new THREE.MeshStandardMaterial({ map: sandTex(0xa8967a, 'emb'), roughness: 1 });
  return _sandMat;
}
