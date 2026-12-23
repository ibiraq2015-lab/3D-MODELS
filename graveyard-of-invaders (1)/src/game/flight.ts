import * as THREE from 'three';
import { Game, ModeImpl, setupEnv, Env, rand, clamp, damp, angDiff, raySphere } from './core';
import { sfx, LoopHandle } from './audio';
import { buildJet, std } from './models';
import { sandTex, asphaltTex, softTex } from './tex';

interface Target {
  kind: 'radar' | 'sam' | 'bunker' | 'command';
  label: string;
  pos: THREE.Vector3;
  hp: number;
  alive: boolean;
  g: THREE.Group;
  spin?: THREE.Object3D;
  samT: number;
}

interface Bandit {
  g: THREE.Group;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  hp: number;
  alive: boolean;
  fireT: number;
  extend: number;
  fallT: number;
}

interface Msl {
  m: THREE.Mesh;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  life: number;
  tgt: Target | Bandit | null;
  hostile: boolean;
  decoyed: boolean;
  speed: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function height(x: number, z: number): number {
  const d = Math.hypot(x, z);
  const base = 55 * Math.sin(x * 0.0009 + 1.3) * Math.cos(z * 0.0011) + 26 * Math.sin(x * 0.0031 + z * 0.0022) + 12 * Math.sin(z * 0.0071 - x * 0.0053) + 40;
  return Math.max(0, base) * smooth(700, 2600, d);
}

/** metres */
const CEILING = 11500;
const Y = new THREE.Vector3(0, 1, 0);

export class Flight implements ModeImpl {
  private g: Game;
  private env: Env;
  private jet: THREE.Group;
  private glow: THREE.Mesh[];
  private pos = new THREE.Vector3(2600, 520, 7500);
  private q = new THREE.Quaternion();
  private speed = 235;
  private hp = 100;
  private aimYaw = 0.36;
  private aimPitch = 0;
  private yaw = 0.36;
  private pitch = 0;
  private bank = 0;
  private yawV = 0;
  private pitchV = 0;
  private levelling = false;
  private aim3 = new THREE.Vector3(0, 0, -1);
  private camQ = new THREE.Quaternion();
  private eul = new THREE.Euler();
  private fwd = new THREE.Vector3(0, 0, -1);
  private up = new THREE.Vector3(0, 1, 0);
  private right = new THREE.Vector3(1, 0, 0);
  private tv = new THREE.Vector3();
  private tv2 = new THREE.Vector3();
  private targets: Target[] = [];
  private bandits: Bandit[] = [];
  private banditsSpawned = false;
  private msls: Msl[] = [];
  private aaa: { x: number; y: number; z: number; ph: number; tgt: Target | null }[] = [];
  private fires: { x: number; y: number; z: number }[] = [];
  private rounds = 940;
  private agm = 12;
  private aim = 4;
  private flares = 24;
  private gunT = 0;
  private mslT = 0;
  private flareT = 0;
  private lockTgt: Target | Bandit | null = null;
  private lockP = 0;
  private dead = false;
  private outT = 0;
  private engine: LoopHandle;
  private wind: LoopHandle;
  private warnBeep = 0;
  private intro = false;
  private mslGeo = new THREE.CylinderGeometry(0.25, 0.25, 4, 6);
  private mslMat = std(0xd8d8d0, 0.5, 0.3);

  constructor(game: Game) {
    this.g = game;
    const g = game;
    g.camera.near = 1;
    g.camera.far = 17000;
    g.camera.fov = 68;
    g.camera.updateProjectionMatrix();
    g.col.ground = false;
    this.env = setupEnv(g, {
      top: 0x040810, horizon: 0x1a2a44, fog: 0x0d1626, fogDensity: 0.00013, sunDir: [-0.3, 0.6, -0.5], sunColor: 0x9fb8ee, sunInt: 1.0,
      hemiSky: 0x40557f, hemiGround: 0x1a1612, hemiInt: 1.1, stars: true, exposure: 1.4, sunGlow: 0.35, clouds: 0.35, cloudColor: 0x24324c, envInt: 0.9, grade: [0.9, 1.0, 1.14, 1.04, 1.0, 0.96],
    });
    this.env.sun.castShadow = false;
    // terrain
    const geo = new THREE.PlaneGeometry(22000, 22000, 150, 150);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const tex = sandTex(0xb59c6e, 'desert');
    tex.repeat.set(240, 240);
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    g.scene.add(terrain);
    // airfield
    const at = asphaltTex();
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(70, 2800), new THREE.MeshStandardMaterial({ map: at, roughness: 0.9, color: 0x8a8a8a }));
    rw.rotation.x = -Math.PI / 2;
    rw.position.y = 0.6;
    const tw = rw.clone();
    tw.scale.set(0.5, 0.8, 1);
    tw.position.set(160, 0.6, 0);
    g.scene.add(rw, tw);
    const lp: number[] = [];
    for (let z = -1400; z <= 1400; z += 70) lp.push(-38, 1.5, z, 38, 1.5, z);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    g.scene.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: new THREE.Color(3, 2.2, 0.9), size: 2.2, sizeAttenuation: false, fog: false })));
    const conc = std(0x8f8a7a, 0.95, 0.05);
    const dark = std(0x35383a, 0.8, 0.3);
    const hasGeo = new THREE.CylinderGeometry(22, 22, 60, 14, 1, false, 0, Math.PI);
    // decorative shelters, tower, parked jets
    for (const [x, z] of [[-260, -700], [-260, 800], [300, 900]]) {
      const m = new THREE.Mesh(hasGeo, conc);
      m.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      m.position.set(x, 0, z);
      g.scene.add(m);
    }
    const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 44, 14), conc);
    tower.position.set(230, 22, -200);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(22, 9, 22), std(0x1c2a36, 0.3, 0.5, { emissive: 0x3a5a66, emissiveIntensity: 1.2 }));
    cab.position.set(230, 48, -200);
    g.scene.add(tower, cab);
    for (const [x, z, r] of [[150, -500, 0.4], [170, -420, 0.4], [150, 300, -0.3]]) {
      const j = buildJet('mig25').g;
      j.position.set(x, 2.6, z);
      j.rotation.y = r;
      j.scale.setScalar(1.4);
      g.scene.add(j);
    }
    // town lights
    const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3a362e, roughness: 1, emissive: 0xffb45a, emissiveIntensity: 0.22 }), 160);
    const m4 = new THREE.Matrix4();
    const townC = new THREE.Vector3(-3900, 0, 3300);
    for (let i = 0; i < 160; i++) {
      const x = townC.x + rand(-700, 700);
      const z = townC.z + rand(-600, 600);
      const h = rand(10, 34);
      m4.compose(new THREE.Vector3(x, height(x, z) + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(rand(22, 50), h, rand(22, 50)));
      tm.setMatrixAt(i, m4);
    }
    g.scene.add(tm);
    const sp: number[] = [];
    for (let i = 0; i < 260; i++) {
      const x = townC.x + rand(-800, 800);
      const z = townC.z + rand(-700, 700);
      sp.push(x, height(x, z) + rand(8, 30), z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    g.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: new THREE.Color(2.4, 1.7, 0.8), size: 1.6, sizeAttenuation: false })));
    for (let i = 0; i < 4; i++) this.aaa.push({ x: townC.x + rand(-500, 500), y: height(townC.x, townC.z) + 10, z: townC.z + rand(-500, 500), ph: rand(6), tgt: null });

    // targets
    const mk = (kind: Target['kind'], label: string, x: number, z: number) => {
      const grp = new THREE.Group();
      const y = height(x, z);
      grp.position.set(x, y, z);
      let spin: THREE.Object3D | undefined;
      const add = (geo2: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0) => {
        const m = new THREE.Mesh(geo2, mat);
        m.position.set(px, py, pz);
        m.rotation.set(rx, ry, rz);
        grp.add(m);
        return m;
      };
      const sandC = std(0x9a8a62, 0.9, 0.1);
      if (kind === 'radar') {
        add(new THREE.BoxGeometry(26, 12, 20), sandC, 0, 6, 0);
        add(new THREE.CylinderGeometry(1.6, 2.2, 22, 8), dark, 0, 22, 0);
        spin = add(new THREE.SphereGeometry(16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), std(0xb8b4a6, 0.6, 0.4, { side: THREE.DoubleSide } as never, 'dish'), 0, 36, 0, Math.PI / 2 + 0.3, 0, 0);
        add(new THREE.BoxGeometry(12, 7, 30), dark, 34, 3.5, 6, 0, 0.4, 0);
      } else if (kind === 'sam') {
        add(new THREE.BoxGeometry(14, 8, 26), dark, 0, 4, 0);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const lx = Math.cos(a) * 40;
          const lz = Math.sin(a) * 40;
          add(new THREE.BoxGeometry(12, 5, 12), sandC, lx, 2.5, lz);
          for (const o of [-3, 0, 3]) add(new THREE.CylinderGeometry(1, 1, 22, 6), std(0xcfcabd, 0.6, 0.3), lx + o, 11, lz, 0.9, a, 0);
        }
        spin = add(new THREE.BoxGeometry(14, 6, 2), sandC, 0, 14, 0);
      } else if (kind === 'bunker') {
        const m = add(hasGeo, conc, 0, 0, 0, Math.PI / 2, 0, Math.PI / 2);
        m.scale.set(1.2, 1, 1.2);
        add(new THREE.BoxGeometry(34, 14, 2), dark, 0, 7, -30);
      } else {
        add(new THREE.BoxGeometry(60, 16, 40), conc, 0, 8, 0);
        add(new THREE.BoxGeometry(30, 10, 24), conc, 8, 21, 0);
        add(new THREE.CylinderGeometry(0.8, 1.4, 50, 6), dark, -22, 41, 10);
        add(new THREE.BoxGeometry(18, 7, 40), dark, 52, 3.5, 12);
      }
      g.scene.add(grp);
      const t: Target = { kind, label, pos: new THREE.Vector3(x, y + 10, z), hp: kind === 'command' || kind === 'bunker' ? 130 : 100, alive: true, g: grp, spin, samT: rand(7, 12) };
      this.targets.push(t);
      this.aaa.push({ x: x + rand(-90, 90), y: y + 4, z: z + rand(-90, 90), ph: rand(6), tgt: t });
    };
    mk('radar', 'EW RADAR', -2700, -1900);
    mk('radar', 'EW RADAR', 2500, -2700);
    mk('radar', 'GCI RADAR', 500, 3700);
    mk('sam', 'SAM SITE', -1700, 1500);
    mk('sam', 'SAM SITE', 1900, 1000);
    mk('sam', 'SAM SITE', -700, -3500);
    mk('sam', 'SAM SITE', 3700, -500);
    mk('bunker', 'AIRCRAFT SHELTER', -300, 100);
    mk('bunker', 'AIRCRAFT SHELTER', 320, -900);
    mk('command', 'SECTOR OPS CENTRE', -3000, 2500);

    const jm = buildJet('f15');
    this.jet = jm.g;
    this.glow = jm.glow;
    // a little self-light so the airframe reads against the night
    this.jet.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial) {
        const c = m.clone();
        c.emissive.copy(c.color).multiplyScalar(0.3);
        c.emissiveMap = c.map;
        c.emissiveIntensity = 0.55;
        (o as THREE.Mesh).material = c;
      }
    });
    g.scene.add(this.jet);
    this.q.setFromAxisAngle(Y, 0.36);
    g.camera.quaternion.copy(this.q);
    this.buildClouds();
    this.engine = sfx.loop('jet');
    this.wind = sfx.loop('wind');
    this.engine.gain(0.22);
    this.wind.gain(0.1);
    g.hud.hpMax = 100;
    g.hud.radarRange = 5000;
    g.setObjective('Destroy the air-defence network', '0 / 10 targets destroyed');
    g.camera.position.copy(this.pos).add(new THREE.Vector3(0, 8, 30));
  }

  /** Broken cloud deck between 2 and 4 km – climb through it. */
  private buildClouds() {
    const mats = [0x33445f, 0x44587a, 0x26344c].map((c) => new THREE.SpriteMaterial({ map: softTex(), color: c, transparent: true, opacity: 0.3, depthWrite: false, fog: true }));
    for (let i = 0; i < 34; i++) {
      const cx = rand(-9500, 9500);
      const cz = rand(-9500, 9500);
      const cy = rand(2100, 3900);
      const n = 6 + Math.floor(rand(5));
      for (let k = 0; k < n; k++) {
        const s = new THREE.Sprite(mats[(i + k) % 3]);
        s.position.set(cx + rand(-700, 700), cy + rand(-60, 130), cz + rand(-500, 500));
        s.scale.set(rand(700, 1500), rand(240, 480), 1);
        this.g.scene.add(s);
      }
    }
  }

  private boom(x: number, y: number, z: number, s: number) {
    const g = this.g;
    g.fx.explosion(x, y, z, s, [0.4, 0.34, 0.26]);
    const d = this.pos.distanceTo(this.tv.set(x, y, z));
    sfx.explosion(clamp(1.2 - d / 3500, 0.12, 1));
    g.shake(clamp(1 - d / 600, 0, 1));
  }

  private hurt(d: number, sx: number, sz: number) {
    if (this.dead) return;
    this.hp -= d;
    const yaw = Math.atan2(-this.fwd.x, -this.fwd.z);
    this.g.hurtFrom(sx, sz, this.pos.x, this.pos.z, yaw);
    this.g.shake(0.7);
    sfx.hurt();
    if (this.hp <= 0) this.die('Aircraft destroyed by enemy fire.');
  }

  private die(reason: string) {
    if (this.dead) return;
    this.dead = true;
    this.hp = 0;
    this.boom(this.pos.x, this.pos.y, this.pos.z, 5);
    this.jet.visible = false;
    this.g.finish(false, reason, 3);
  }

  private killTarget(t: Target) {
    t.alive = false;
    t.g.visible = false;
    const wreck = new THREE.Mesh(new THREE.BoxGeometry(40, 5, 30), std(0x141210, 1, 0));
    wreck.position.set(t.pos.x, t.pos.y - 8, t.pos.z);
    wreck.rotation.y = rand(3);
    this.g.scene.add(wreck);
    this.boom(t.pos.x, t.pos.y, t.pos.z, 9);
    this.g.fx.explosion(t.pos.x + rand(-20, 20), t.pos.y + 10, t.pos.z + rand(-20, 20), 6);
    this.fires.push({ x: t.pos.x, y: t.pos.y - 6, z: t.pos.z });
    const h = this.g.hud;
    h.kills++;
    h.score += 500;
    this.g.feed(`${t.label} destroyed`, 'kill');
    sfx.kill();
    const left = this.targets.filter((q) => q.alive).length;
    h.objDetail = `${10 - left} / 10 targets destroyed`;
    if (left === 6 && !this.banditsSpawned) this.spawnBandits();
    if (left === 0 && !this.banditsSpawned) this.spawnBandits();
    if (left === 3) this.g.say('AWACS', 'Their radar picture is collapsing. Three targets left.');
  }

  private spawnBandits() {
    this.banditsSpawned = true;
    const g = this.g;
    for (let i = 0; i < 2; i++) {
      const j = buildJet(i === 0 ? 'mig25' : 'mig29').g;
      j.scale.setScalar(1.5);
      g.scene.add(j);
      const pos = new THREE.Vector3(this.pos.x + rand(-1500, 1500), 1400 + i * 300, this.pos.z - 6500 - i * 900);
      this.bandits.push({ g: j, pos, dir: new THREE.Vector3(0, 0, 1), hp: 60, alive: true, fireT: 0, extend: 0, fallT: 0 });
    }
    g.say('AWACS', 'Bandits airborne! Two fast movers, hot, closing on you. Weapons free.');
    g.banner('BANDITS INBOUND', 'Interceptors scrambling — AIM-9 will lock air targets', 3.5);
  }

  update(dt: number) {
    const g = this.g;
    const inp = g.input;
    const h = g.hud;
    h.markers.length = 0;
    h.blips.length = 0;
    h.warn = '';
    if (!this.intro && g.time > 1.5) {
      this.intro = true;
      g.say('AWACS', 'Cleared hot. Aim with the mouse. SPACE climbs, SHIFT descends, W is afterburner. Hold a target until SHOOT, then press F.', 7);
    }
    // ── controls
    if (!this.dead) {
      // The mouse (or keys) moves an aim point; the jet banks and pulls to follow it.
      const s = 0.0021 * g.settings.sens;
      const moved = Math.abs(inp.mdx) + Math.abs(inp.mdy) > 1;
      this.aimYaw -= inp.mdx * s;
      this.aimPitch -= inp.mdy * s;
      if (moved) this.levelling = false;
      const kr = 1.05 * dt;
      if (inp.down('KeyA') || inp.down('ArrowLeft')) this.aimYaw += kr;
      if (inp.down('KeyD') || inp.down('ArrowRight')) this.aimYaw -= kr;
      const climb = inp.down('Space') || inp.down('ArrowUp');
      const dive = inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.down('ArrowDown');
      if (climb !== dive) {
        this.aimPitch = clamp(this.aimPitch + (climb ? 1.15 : -1.15) * dt, dive ? -0.95 : -1.3, climb ? 1.05 : 1.3);
        this.levelling = true;
      } else if (this.levelling) {
        this.aimPitch = damp(this.aimPitch, 0, 1.9, dt);
        if (Math.abs(this.aimPitch) < 0.01) this.levelling = false;
      }
      this.aimPitch = clamp(this.aimPitch, -1.25, 1.25);
      if (this.pos.y > CEILING) this.aimPitch = Math.min(this.aimPitch, (CEILING + 400 - this.pos.y) / 1600);
      // terrain assist (off on Veteran): ease the nose up before the ground does it for you
      if (g.settings.difficulty < 2) {
        const t = 1.7;
        const fx = this.pos.x + this.fwd.x * this.speed * t;
        const fz = this.pos.z + this.fwd.z * this.speed * t;
        const gap = this.pos.y + this.fwd.y * this.speed * t - Math.max(height(fx, fz), height(this.pos.x, this.pos.z));
        if (gap < 34) this.aimPitch = Math.max(this.aimPitch, clamp((34 - gap) * 0.012, 0.04, 0.6));
      }
      const off = angDiff(this.yaw, this.aimYaw);
      if (Math.abs(off) > 1.15) this.aimYaw = this.yaw + Math.sign(off) * 1.15;
      const ab = inp.down('KeyW');
      const brake = inp.down('KeyS') || inp.down('KeyB');
      const maxY = brake ? 1.15 : ab ? 0.66 : 0.88;
      this.yawV = damp(this.yawV, clamp(angDiff(this.yaw, this.aimYaw) * 3.1, -maxY, maxY), 6.5, dt);
      this.pitchV = damp(this.pitchV, clamp((this.aimPitch - this.pitch) * 3.4, -maxY, maxY), 7.5, dt);
      this.yaw += this.yawV * dt;
      this.pitch += this.pitchV * dt;
      this.bank = damp(this.bank, clamp(this.yawV * 1.75, -1.35, 1.35), 5, dt);
      this.eul.set(this.pitch, this.yaw, this.bank, 'YXZ');
      this.q.setFromEuler(this.eul);
      const target = ab ? 400 : brake ? 140 : 240;
      this.speed = damp(this.speed, target, ab ? 0.9 : 0.7, dt);
      h.throttle = ab ? 1 : brake ? 0.2 : 0.6;
      this.engine.rate(ab ? 1 : brake ? 0.1 : 0.45);
      this.engine.gain(ab ? 0.4 : 0.22);
      for (const gl of this.glow) gl.scale.y = ab ? 5 + Math.random() * 2 : 0.06;
      if (ab) {
        this.tv.copy(this.pos).addScaledVector(this.fwd, -11);
        g.fx.fire.spawn(this.tv.x + rand(-1, 1), this.tv.y, this.tv.z + rand(-1, 1), -this.fwd.x * 40, -this.fwd.y * 40, -this.fwd.z * 40, 0.16, 2.4, 0.6, 5, 2.2, 0.6, 0.9);
      }
    }
    this.fwd.set(0, 0, -1).applyQuaternion(this.q);
    this.up.set(0, 1, 0).applyQuaternion(this.q);
    this.right.set(1, 0, 0).applyQuaternion(this.q);
    if (!this.dead) {
      this.speed = clamp(this.speed - this.fwd.y * 28 * dt, 110, 400);
      this.pos.addScaledVector(this.fwd, this.speed * dt);
    }
    this.jet.position.copy(this.pos);
    this.jet.quaternion.copy(this.q);
    const ground = height(this.pos.x, this.pos.z);
    const agl = this.pos.y - ground;
    if (!this.dead && agl < 3) this.die('Controlled flight into terrain.');
    if (this.hp < 45 && !this.dead && Math.random() < dt * 30) g.fx.smoke.spawn(this.pos.x, this.pos.y, this.pos.z, rand(-2, 2), rand(-2, 2), rand(-2, 2), rand(1.5, 2.5), 3, 12, 0.08, 0.08, 0.08, 0.6);

    // camera looks along the aim point, so the picture stays level and steady while the jet banks
    const cam = g.camera;
    this.eul.set(this.aimPitch, this.aimYaw, this.bank * 0.12, 'YXZ');
    this.camQ.setFromEuler(this.eul);
    this.aim3.set(0, 0, -1).applyQuaternion(this.camQ);
    if (!this.dead) {
      cam.quaternion.slerp(this.camQ, 1 - Math.exp(-11 * dt));
      this.tv.set(0, 7.2, 27 + (this.speed - 240) * 0.022).applyQuaternion(cam.quaternion).add(this.pos);
      cam.position.copy(this.tv);
      const cg = height(cam.position.x, cam.position.z) + 3;
      if (cam.position.y < cg) cam.position.y = cg;
    }
    const fov = 68 + (this.speed - 240) * 0.1;
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    this.tv.copy(this.pos).addScaledVector(this.fwd, 1600).project(cam);
    h.noseX = clamp(this.tv.x * 0.5 + 0.5, 0, 1);
    h.noseY = clamp(-this.tv.y * 0.5 + 0.5, 0, 1);

    // ── lock
    let best: Target | Bandit | null = null;
    let bestA = 0.36;
    const consider = (o: Target | Bandit, range: number) => {
      const dd = this.tv.copy(o.pos).sub(this.pos);
      const d = dd.length();
      if (d > range || d < 150) return;
      const a = Math.acos(clamp(dd.dot(this.aim3) / d, -1, 1));
      if (a < bestA) {
        bestA = a;
        best = o;
      }
    };
    for (const t of this.targets) if (t.alive) consider(t, 5200);
    for (const b of this.bandits) if (b.alive) consider(b, 4500);
    const bestT = best as Target | Bandit | null;
    if (bestT !== this.lockTgt) {
      this.lockTgt = bestT;
      this.lockP = 0;
    }
    if (this.lockTgt) {
      const before = this.lockP;
      this.lockP = Math.min(1, this.lockP + dt * 1.1);
      if (before < 1 && this.lockP >= 1) sfx.beep(1400, 0.25, 0.1);
      else if (this.lockP < 1 && Math.floor(g.time * 8) !== Math.floor((g.time - dt) * 8)) sfx.beep(900, 0.03, 0.05);
    }
    h.lock = this.lockTgt ? this.lockP : 0;

    // ── weapons
    this.gunT -= dt;
    this.mslT -= dt;
    this.flareT -= dt;
    if (!this.dead) {
      if (inp.mouse[0] && this.gunT <= 0 && this.rounds > 0) {
        this.gunT = 0.06;
        this.rounds -= 2;
        h.shots++;
        sfx.shot('cannon20', 0.8);
        const d = this.tv.copy(this.fwd).addScaledVector(this.right, rand(-0.004, 0.004)).addScaledVector(this.up, rand(-0.004, 0.004)).normalize();
        const o = this.tv2.copy(this.pos).addScaledVector(this.fwd, 12).addScaledVector(this.right, 1.5);
        let range = 1900;
        let hitT: Target | null = null;
        let hitB: Bandit | null = null;
        for (const b of this.bandits) {
          if (!b.alive) continue;
          const t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, b.pos.x, b.pos.y, b.pos.z, 24);
          if (t >= 0 && t < range) {
            range = t;
            hitB = b;
            hitT = null;
          }
        }
        for (const t2 of this.targets) {
          if (!t2.alive) continue;
          const t = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, t2.pos.x, t2.pos.y, t2.pos.z, 34);
          if (t >= 0 && t < range) {
            range = t;
            hitT = t2;
            hitB = null;
          }
        }
        if (!hitT && !hitB) {
          for (let t = 60; t < 1900; t += 60) {
            if (o.y + d.y * t < height(o.x + d.x * t, o.z + d.z * t)) {
              range = t;
              break;
            }
          }
        }
        const ex = o.x + d.x * range;
        const ey = o.y + d.y * range;
        const ez = o.z + d.z * range;
        g.fx.tracer(o.x, o.y, o.z, ex, ey, ez, 'y', 1500, 0.5, 60);
        if (range < 1899) {
          g.fx.smoke.spawn(ex, ey + 2, ez, rand(-3, 3), rand(4, 9), rand(-3, 3), 1.2, 4, 14, 0.5, 0.42, 0.32, 0.5);
          g.fx.fire.spawn(ex, ey + 2, ez, 0, 0, 0, 0.12, 8, 3, 5, 3, 1, 1);
        }
        const hb = hitB as Bandit | null;
        const ht = hitT as Target | null;
        if (hb) {
          hb.hp -= 16;
          h.hits++;
          h.hitT = g.time;
          h.hitKind = 1;
        } else if (ht) {
          ht.hp -= 9;
          h.hits++;
          h.hitT = g.time;
          h.hitKind = 1;
          if (ht.hp <= 0) this.killTarget(ht);
        }
      }
      if ((inp.mousePressed[2] || inp.hit('KeyF')) && this.mslT <= 0) {
        const t = this.lockTgt;
        const air = !!t && 'dir' in t;
        if (t && this.msls.some((q) => !q.hostile && q.tgt === t)) {
          g.feed('Missile already tracking that target', 'info');
          this.mslT = 0.4;
        } else if (t && this.lockP >= 1 && (air ? this.aim > 0 : this.agm > 0)) {
          if (air) this.aim--;
          else this.agm--;
          this.mslT = 0.7;
          h.shots++;
          const m = new THREE.Mesh(this.mslGeo, this.mslMat);
          g.scene.add(m);
          const side = this.msls.length % 2 ? 1 : -1;
          this.msls.push({ m, pos: this.pos.clone().addScaledVector(this.right, side * 4).addScaledVector(this.up, -1.5), dir: this.fwd.clone(), life: 14, tgt: t, hostile: false, decoyed: false, speed: this.speed + 120 });
          sfx.missile(0.9);
          g.feed(air ? 'FOX TWO' : 'RIFLE — missile away', 'info');
        } else sfx.dry();
      }
      if (inp.hit('KeyX') && this.flares > 0 && this.flareT <= 0) {
        this.flares -= 2;
        this.flareT = 0.5;
        for (let i = 0; i < 6; i++) g.fx.fire.spawn(this.pos.x, this.pos.y - 2, this.pos.z, this.fwd.x * this.speed * 0.5 + rand(-25, 25), rand(-30, -5), this.fwd.z * this.speed * 0.5 + rand(-25, 25), rand(2, 3), 10, 3, 6, 4.5, 2.4, 1, -12, 0.6);
        sfx.beep(600, 0.08, 0.08);
        for (const m of this.msls) if (m.hostile && !m.decoyed && m.pos.distanceTo(this.pos) < 2200 && Math.random() < 0.75) m.decoyed = true;
      }
    }

    // ── missiles
    let incoming = 0;
    for (let i = this.msls.length - 1; i >= 0; i--) {
      const m = this.msls[i];
      m.life -= dt;
      m.speed = Math.min(m.hostile ? 440 : 620, m.speed + 260 * dt);
      const tp = m.hostile ? (m.decoyed ? null : this.pos) : m.tgt && m.tgt.alive ? m.tgt.pos : null;
      let dist = 1e9;
      if (tp) {
        const want = this.tv.copy(tp).sub(m.pos);
        dist = want.length();
        want.divideScalar(dist || 1);
        const turn = (m.hostile ? 0.7 : 2.6) * dt;
        const ang = Math.acos(clamp(want.dot(m.dir), -1, 1));
        if (ang > 0.0001) m.dir.lerp(want, Math.min(1, turn / ang)).normalize();
      }
      m.pos.addScaledVector(m.dir, m.speed * dt);
      m.m.position.copy(m.pos);
      m.m.quaternion.setFromUnitVectors(Y, m.dir);
      g.fx.smoke.spawn(m.pos.x, m.pos.y, m.pos.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), rand(1.2, 2), 2, 8, 0.8, 0.8, 0.82, 0.35);
      g.fx.fire.spawn(m.pos.x - m.dir.x * 3, m.pos.y - m.dir.y * 3, m.pos.z - m.dir.z * 3, 0, 0, 0, 0.07, 5, 2, 6, 3, 1, 1);
      let done = m.life <= 0 || m.pos.y < height(m.pos.x, m.pos.z);
      if (m.hostile) {
        if (!m.decoyed) {
          incoming++;
          g.mark(m.pos, 'SAM', 'threat');
        }
        if (dist < 34 && !this.dead) {
          this.hurt(28 * Math.sqrt(g.diff), m.pos.x, m.pos.z);
          done = true;
        }
      } else if (m.tgt && m.tgt.alive && dist < m.speed * dt + ('dir' in m.tgt ? 40 : 30)) {
        h.hits++;
        h.hitT = g.time;
        h.hitKind = 2;
        if ('dir' in m.tgt) m.tgt.hp = 0;
        else this.killTarget(m.tgt);
        done = true;
      }
      if (done) {
        this.boom(m.pos.x, m.pos.y, m.pos.z, 2.5);
        g.scene.remove(m.m);
        this.msls.splice(i, 1);
      }
    }

    // ── ground threats
    let flak = 0;
    for (const t of this.targets) {
      if (!t.alive) continue;
      if (t.spin) t.spin.rotation.z += dt * 1.2;
      const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      g.mark(t.pos, t.label, t === this.lockTgt ? 'lock' : 'target', this.pos);
      const rx = t.pos.x - this.pos.x;
      const rz = t.pos.z - this.pos.z;
      h.blips.push({ x: rx * -this.fwd.z + rz * this.fwd.x, y: rx * this.fwd.x + rz * this.fwd.z, k: 2 });
      if (t.kind === 'sam' && !this.dead) {
        t.samT -= dt;
        if (t.samT <= 0 && d < 3300 && agl > 150) {
          t.samT = rand(10, 14) / g.diff;
          const m = new THREE.Mesh(this.mslGeo, this.mslMat);
          g.scene.add(m);
          this.msls.push({ m, pos: t.pos.clone().setY(t.pos.y + 10), dir: new THREE.Vector3(0, 1, 0), life: 13, tgt: null, hostile: true, decoyed: false, speed: 150 });
          g.fx.explosion(t.pos.x, t.pos.y, t.pos.z, 2);
          g.say('RWR', 'SAM launch! Break and flare — X!', 2.5);
        }
      }
      if (d < 1300 && agl < 1600) flak += 1 - d / 1300;
    }
    if (flak > 0 && !this.dead) {
      if (Math.random() < dt * 4 * flak) {
        const fx = this.pos.x + this.fwd.x * rand(40, 200) + rand(-90, 90);
        const fy = this.pos.y + rand(-60, 60);
        const fz = this.pos.z + this.fwd.z * rand(40, 200) + rand(-90, 90);
        g.fx.fire.spawn(fx, fy, fz, 0, 0, 0, 0.12, 20, 8, 5, 3, 1, 1);
        for (let k = 0; k < 4; k++) g.fx.smoke.spawn(fx, fy, fz, rand(-8, 8), rand(-8, 8), rand(-8, 8), rand(1.5, 3), 8, 26, 0.1, 0.1, 0.1, 0.6);
        if (Math.random() < 0.5) sfx.explosion(0.25);
        g.shake(0.25);
      }
      if (Math.random() < dt * 0.3 * flak * g.diff) this.hurt(rand(3, 6), this.pos.x + rand(-1, 1), this.pos.z + rand(-1, 1));
    }
    // AAA tracers
    for (const a of this.aaa) {
      if (a.tgt && !a.tgt.alive) continue;
      const d = Math.hypot(a.x - this.pos.x, a.z - this.pos.z);
      if (d > 7500) continue;
      a.ph += dt;
      if (Math.random() < dt * 16 && Math.sin(a.ph * 0.9) > -0.3) {
        const az = a.ph * 0.35 + Math.sin(a.ph * 1.7) * 0.6;
        const el = 0.9 + Math.sin(a.ph * 1.1) * 0.35;
        const v = 460;
        g.fx.fire.spawn(a.x, a.y, a.z, Math.cos(az) * Math.cos(el) * v, Math.sin(el) * v, Math.sin(az) * Math.cos(el) * v, 2.6, 9, 5, 6, 1.6, 0.5, 1, -40, 0);
      }
    }
    for (const f of this.fires) {
      if (Math.random() < dt * 8) g.fx.fire.spawn(f.x + rand(-12, 12), f.y + 4, f.z + rand(-12, 12), rand(-2, 2), rand(10, 22), rand(-2, 2), rand(0.5, 1), 16, 4, 4, 1.6, 0.4, 0.8);
      if (Math.random() < dt * 4) g.fx.smoke.spawn(f.x + rand(-8, 8), f.y + 10, f.z + rand(-8, 8), rand(4, 9), rand(14, 26), rand(-3, 3), rand(5, 8), 18, 70, 0.04, 0.04, 0.04, 0.6);
    }

    // ── bandits
    let alive = 0;
    for (const b of this.bandits) {
      if (!b.alive) {
        if (b.fallT > 0) {
          b.fallT -= dt;
          b.dir.y -= dt * 0.5;
          b.dir.normalize();
          b.pos.addScaledVector(b.dir, 200 * dt);
          b.g.position.copy(b.pos);
          b.g.rotation.z += dt * 3;
          g.fx.smoke.spawn(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, 3, 5, 22, 0.05, 0.05, 0.05, 0.7);
          g.fx.fire.spawn(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, 0.3, 9, 3, 5, 2, 0.5, 1);
          if (b.fallT <= 0 || b.pos.y < height(b.pos.x, b.pos.z)) {
            b.fallT = 0;
            b.g.visible = false;
            this.boom(b.pos.x, b.pos.y, b.pos.z, 6);
          }
        }
        continue;
      }
      if (b.hp <= 0) {
        b.alive = false;
        b.fallT = 6;
        this.boom(b.pos.x, b.pos.y, b.pos.z, 4);
        h.kills++;
        h.score += 800;
        g.feed('SPLASH — bandit destroyed', 'head');
        sfx.kill();
        continue;
      }
      alive++;
      const to = this.tv.copy(this.pos).sub(b.pos);
      const d = to.length();
      to.divideScalar(d || 1);
      b.extend -= dt;
      if (d < 320 && b.extend <= 0) b.extend = 4.5;
      const want = this.tv2.copy(b.extend > 0 ? b.dir : to);
      const bgl = b.pos.y - height(b.pos.x, b.pos.z);
      if (bgl < 260) want.y += 0.8;
      if (b.pos.y > 3200) want.y -= 0.5;
      want.normalize();
      const ang = Math.acos(clamp(want.dot(b.dir), -1, 1));
      if (ang > 0.001) b.dir.lerp(want, Math.min(1, (0.62 * dt) / ang)).normalize();
      b.pos.addScaledVector(b.dir, 250 * dt);
      b.g.position.copy(b.pos);
      this.tv2.copy(b.pos).add(b.dir);
      b.g.lookAt(this.tv2);
      b.g.rotateY(Math.PI);
      g.mark(b.pos, 'BANDIT', b === this.lockTgt ? 'lock' : 'enemy', this.pos);
      const rx = b.pos.x - this.pos.x;
      const rz = b.pos.z - this.pos.z;
      h.blips.push({ x: rx * -this.fwd.z + rz * this.fwd.x, y: rx * this.fwd.x + rz * this.fwd.z, k: 1 });
      b.fireT -= dt;
      if (!this.dead && d < 1200 && to.dot(b.dir) > 0.992 && b.fireT <= 0) {
        b.fireT = 0.13;
        g.fx.tracer(b.pos.x, b.pos.y, b.pos.z, this.pos.x + rand(-14, 14), this.pos.y + rand(-14, 14), this.pos.z + rand(-14, 14), 'g', 1300, 0.5, 50);
        sfx.shot('far', 0.3);
        if (Math.random() < 0.13 * g.diff) this.hurt(rand(4, 7), b.pos.x, b.pos.z);
      }
      if (d < 1500 && to.dot(this.fwd) > 0.2 && to.dot(b.dir) > 0.9) h.warn = 'BANDIT ON YOUR SIX';
    }

    // ── state
    const left = this.targets.filter((t) => t.alive).length;
    if (!g.over) {
      if (left === 0 && this.banditsSpawned && alive === 0) {
        g.say('AWACS', 'Picture clean. Outstanding work. Come home.');
        g.finish(true, 'The air-defence sector is blind.', 4.5);
      } else if (left === 0) g.setObjective('Splash the bandits', `${alive} hostile aircraft remaining`);
      else if (this.banditsSpawned && alive > 0) h.objDetail = `${10 - left} / 10 targets · ${alive} bandit${alive > 1 ? 's' : ''} airborne`;
      else h.objDetail = `${10 - left} / 10 targets destroyed`;
      if (left > 0 && this.agm === 0 && this.rounds <= 0 && !this.msls.some((q) => !q.hostile)) g.finish(false, 'Out of ordnance with targets remaining.', 2);
    }
    const out = Math.hypot(this.pos.x, this.pos.z) > 10400;
    if (out) {
      this.outT += dt;
      h.warn = `LEAVING COMBAT AREA — TURN BACK  ${Math.max(0, 14 - this.outT).toFixed(0)}`;
      if (this.outT > 14 && !this.dead) {
        this.dead = true;
        g.finish(false, 'You left the combat area.', 1.5);
      }
    } else this.outT = Math.max(0, this.outT - dt * 2);
    if (incoming > 0) {
      h.warn = 'MISSILE — BREAK!  FLARES [X]';
      this.warnBeep -= dt;
      if (this.warnBeep <= 0) {
        this.warnBeep = 0.22;
        sfx.beep(1900, 0.07, 0.09);
      }
    } else if (!h.warn && agl < 70 && this.fwd.y < 0.05) h.warn = 'PULL UP';
    else if (!h.warn && this.hp < 35) h.warn = 'DAMAGE CRITICAL';

    // HUD
    h.hp = this.hp;
    h.speed = this.speed * 1.944;
    h.alt = agl * 3.281;
    h.heading = ((Math.atan2(this.fwd.x, -this.fwd.z) * 180) / Math.PI + 360) % 360;
    h.roll = Math.atan2(this.right.y, this.up.y);
    h.pitch = Math.asin(clamp(this.fwd.y, -1, 1));
    h.weapon = 'M61 20MM';
    h.ammo = Math.max(0, this.rounds);
    h.reserve = -1;
    h.fireMode = 'GUN';
    h.slots = [
      { key: 'F', label: 'AGM-65', count: this.agm, cd: 0 },
      { key: 'F', label: 'AIM-9', count: this.aim, cd: 0 },
      { key: 'X', label: 'FLARES', count: this.flares, cd: 0 },
    ];
    this.env.follow(this.pos);
  }

  dispose() {
    this.engine.stop();
    this.wind.stop();
  }
}
