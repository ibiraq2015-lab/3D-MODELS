import * as THREE from 'three';
import { Game, ModeImpl, Batch, setupEnv, Env, rand, clamp, damp } from './core';
import { sfx, LoopHandle } from './audio';
import { buildCram, buildDrone, buildJet, buildHeli, std } from './models';
import { sandTex, asphaltTex, concreteTex } from './tex';
import { placeProp } from './house';

interface Asset {
  name: string;
  pos: THREE.Vector3;
  hits: number;
}

interface Threat {
  kind: 'rocket' | 'drone';
  m: THREE.Object3D;
  pos: THREE.Vector3;
  start: THREE.Vector3;
  end: THREE.Vector3;
  apex: number;
  t: number;
  dur: number;
  hp: number;
  asset: Asset;
}

interface Missile {
  m: THREE.Mesh;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  tgt: Threat | null;
  life: number;
}

const MAXR = 170;
const RSPEED = 950;
const Zax = new THREE.Vector3(0, 0, 1);
const Yax = new THREE.Vector3(0, 1, 0);

export class AirDefense implements ModeImpl {
  private g: Game;
  private env: Env;
  private yaw = 0.5;
  private pitch = 0.25;
  private eye = new THREE.Vector3(0, 9.2, 0);
  private dir = new THREE.Vector3();
  private mount: THREE.Group;
  private vm = new THREE.Group();
  private barrels = new THREE.Group();
  private spin = 0;
  private rounds: THREE.InstancedMesh;
  private rp = new Float32Array(MAXR * 3);
  private rv = new Float32Array(MAXR * 3);
  private rl = new Float32Array(MAXR);
  private fireT = 0;
  private heat = 0;
  private overheated = false;
  private threats: Threat[] = [];
  private missiles: Missile[] = [];
  private interceptors = 6;
  private mslT = 0;
  private assets: Asset[] = [];
  private base = 100;
  private wave = 0;
  private state: 'rest' | 'fight' = 'rest';
  private restT = 5;
  private queue: { t: number; kind: 'rocket' | 'drone'; bearing: number }[] = [];
  private fires: { x: number; y: number; z: number; s: number }[] = [];
  private beams: THREE.Mesh[] = [];
  private siren: LoopHandle;
  private buzz: LoopHandle;
  private gunSnd: LoopHandle;
  private tv = new THREE.Vector3();
  private tv2 = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);
  private waves: [number, number][] = [[5, 0], [6, 2], [7, 4], [9, 5], [10, 7], [14, 9]];
  private zoom = 0;
  private intro = false;
  private mslGeo = new THREE.CylinderGeometry(0.2, 0.2, 3, 6);
  private rocketGeo = new THREE.CylinderGeometry(0.25, 0.25, 4, 6);
  private rocketMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.6), fog: false });

  constructor(game: Game) {
    this.g = game;
    const g = game;
    g.camera.near = 0.3;
    g.camera.far = 7000;
    g.camera.fov = 62;
    g.camera.rotation.order = 'YXZ';
    g.camera.updateProjectionMatrix();
    this.env = setupEnv(g, {
      top: 0x03050b, horizon: 0x131d30, fog: 0x090e19, fogDensity: 0.00032, sunDir: [-0.4, 0.7, 0.4], sunColor: 0x93acdf, sunInt: 0.7,
      hemiSky: 0x3c5078, hemiGround: 0x15120f, hemiInt: 0.95, stars: true, exposure: 1.35, shadowHalf: 150, sunGlow: 0.8, clouds: 0.35, cloudColor: 0x1b2538, envInt: 0.8, grade: [0.9, 1.0, 1.14, 1.05, 1.0, 0.94],
    });
    const tex = sandTex(0xb09a74, 'base');
    tex.repeat.set(400, 400);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.scene.add(ground);
    const at = asphaltTex();
    at.repeat.set(4, 160);
    const asph = new THREE.MeshStandardMaterial({ map: at, roughness: 0.9 });
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(55, 2600), asph);
    rw.rotation.x = -Math.PI / 2;
    rw.position.set(210, 0.05, -200);
    rw.receiveShadow = true;
    g.scene.add(rw);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(120, 260), asph);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(118, 0.04, 10);
    apron.receiveShadow = true;
    g.scene.add(apron);
    const lp: number[] = [];
    for (let z = -1500; z <= 1100; z += 50) lp.push(181, 0.8, z, 239, 0.8, z);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    g.scene.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: new THREE.Color(1.2, 2.4, 3.2), size: 2.4, sizeAttenuation: false, fog: false })));

    const b = new Batch();
    const conc = new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 1 });
    const metal = std(0x7d8388, 0.6, 0.5);
    const tan = std(0xa3957a, 0.9, 0.05);
    const lit = std(0x2a2a26, 0.8, 0.1, { emissive: 0xffc070, emissiveIntensity: 1.4 });
    const asset = (name: string, x: number, z: number) => {
      const a: Asset = { name, pos: new THREE.Vector3(x, 4, z), hits: 0 };
      this.assets.push(a);
      const l = new THREE.PointLight(0xffb866, 260, 90, 1.6);
      l.position.set(x, 16, z);
      g.scene.add(l);
      return a;
    };
    // hangar
    asset('HANGAR', -95, -75);
    b.box(metal, 54, 13, 38, -95, 6.5, -75, 0, 6);
    b.add(new THREE.CylinderGeometry(19, 19, 54, 14, 1, false, 0, Math.PI), metal, -95, 13, -75, 0, 0, Math.PI / 2);
    b.box(lit, 30, 9, 0.3, -95, 4.5, -55.9);
    // fuel
    asset('FUEL FARM', 92, -105);
    for (const [x, z] of [[82, -112], [100, -112], [82, -96], [100, -96]]) b.add(new THREE.CylinderGeometry(7, 7, 9, 16), std(0xd6d2c4, 0.5, 0.3), x, 4.5, z);
    // barracks
    asset('BARRACKS', -75, 85);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      b.box(tan, 12, 3, 4, -93 + j * 15, 1.5, 70 + i * 9);
      b.box(lit, 1.2, 1, 0.1, -93 + j * 15 + 3, 1.8, 72.05 + i * 9);
    }
    // radar
    asset('RADAR', 62, 78);
    b.box(conc, 8, 16, 8, 62, 8, 78, 0, 4);
    b.add(new THREE.SphereGeometry(6, 14, 10), std(0xdad7cc, 0.6, 0.1), 62, 21, 78);
    // tower
    asset('TOWER', -25, -160);
    b.box(conc, 9, 30, 9, -25, 15, -160, 0, 4);
    b.box(lit, 14, 5, 14, -25, 32.5, -160);
    b.box(conc, 15, 0.8, 15, -25, 35.4, -160);
    // flight line
    asset('FLIGHT LINE', 118, 20);
    for (let i = 0; i < 4; i++) {
      const j = buildJet('f16').g;
      j.position.set(100 + (i % 2) * 34, 2.4, -60 + i * 44);
      j.rotation.y = Math.PI / 2;
      j.scale.setScalar(1.25);
      g.scene.add(j);
    }
    const hl = buildHeli(0x55594a);
    hl.g.position.set(135, 2.6, 118);
    hl.g.rotation.y = 0.6;
    g.scene.add(hl.g);
    // t-walls around the gun
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      b.box(conc, 3.2, 3.6, 0.5, Math.cos(a) * 11, 1.8, Math.sin(a) * 11, -a + Math.PI / 2, 3);
    }
    for (let i = 0; i < 46; i++) {
      const x = -150 + i * 7;
      b.box(conc, 6.6, 3.8, 0.5, x, 1.9, -210, 0, 3);
      b.box(conc, 6.6, 3.8, 0.5, x, 1.9, 150, 0, 3);
    }
    b.box(conc, 12, 5.2, 12, 0, 2.6, 0, 0, 4);
    for (let i = 0; i < 26; i++) b.box(tan, rand(6, 16), rand(3, 6), rand(6, 16), rand(-150, 60), 2, rand(-190, 140) + (Math.random() < 0.5 ? 0 : 0), rand(0.1));
    b.build(g.scene);
    const cr = buildCram();
    cr.g.position.set(0, 5.2, 0);
    cr.g.scale.setScalar(0.9);
    g.scene.add(cr.g);
    this.mount = cr.mount;
    cr.mount.visible = false;
    // the other two guns of the battery
    placeProp(g, 'cram', -52, 0, -34, 0.6, false);
    placeProp(g, 'cram', 46, 0, 30, -2.2, false);
    // searchlights
    const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.6, 0.8), transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const [x, z] of [[-140, -190], [150, 130], [-150, 140]]) {
      const geo = new THREE.CylinderGeometry(40, 1, 1400, 12, 1, true);
      geo.translate(0, 700, 0);
      const m = new THREE.Mesh(geo, beamMat);
      m.position.set(x, 4, z);
      g.scene.add(m);
      this.beams.push(m);
    }
    // tracer rounds
    this.rounds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.28, 11), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 1.3, 0.4), fog: false }), MAXR);
    this.rounds.frustumCulled = false;
    this.rounds.count = 0;
    g.scene.add(this.rounds);
    // viewmodel
    const dark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.45, metalness: 0.7 });
    const tanM = new THREE.MeshStandardMaterial({ color: 0x8f8468, roughness: 0.8 });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const m = new THREE.Mesh(cyl, dark);
      m.scale.set(0.022, 1.5, 0.022);
      m.rotation.x = Math.PI / 2;
      m.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, -0.75);
      this.barrels.add(m);
    }
    for (const z of [-0.3, -0.9, -1.45]) {
      const m = new THREE.Mesh(cyl, dark);
      m.scale.set(0.095, 0.05, 0.095);
      m.rotation.x = Math.PI / 2;
      m.position.z = z;
      this.barrels.add(m);
    }
    this.barrels.position.set(0, -0.3, -0.2);
    this.vm.add(this.barrels);
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.9), tanM);
    house.position.set(0, -0.42, 0.1);
    this.vm.add(house);
    g.overlayScene.add(this.vm);
    g.overlayScene.add(new THREE.HemisphereLight(0x9fb4e0, 0x443322, 1.1));
    const dl = new THREE.DirectionalLight(0xffc080, 1.2);
    dl.position.set(1, 1, 1);
    g.overlayScene.add(dl);

    this.siren = sfx.loop('siren');
    this.buzz = sfx.loop('buzz');
    this.gunSnd = sfx.loop('minigun');
    g.hud.hpMax = 100;
    g.hud.radarRange = 2400;
    g.setObjective('Defend the base', 'Stand by — radar is searching');
    g.hud.weapon = 'M61 20MM';
  }

  private posAt(th: Threat, t: number, out: THREE.Vector3) {
    const u = clamp(t / th.dur, 0, 1);
    out.lerpVectors(th.start, th.end, u);
    if (th.kind === 'rocket') out.y += 4 * th.apex * u * (1 - u);
    else out.y = u < 0.82 ? th.start.y : th.start.y + (th.end.y - th.start.y) * ((u - 0.82) / 0.18);
    return out;
  }

  private spawn(kind: 'rocket' | 'drone', bearing: number) {
    const g = this.g;
    const asset = this.assets[Math.floor(rand(this.assets.length))];
    const dist = kind === 'rocket' ? rand(1500, 2100) : rand(2300, 2900);
    const bx = Math.sin(bearing) * dist;
    const bz = -Math.cos(bearing) * dist;
    const end = asset.pos.clone().add(new THREE.Vector3(rand(-14, 14), 0, rand(-14, 14)));
    let m: THREE.Object3D;
    let th: Threat;
    if (kind === 'rocket') {
      m = new THREE.Mesh(this.rocketGeo, this.rocketMat);
      th = { kind, m, pos: new THREE.Vector3(), start: new THREE.Vector3(bx, 2, bz), end, apex: rand(380, 620), t: 0, dur: rand(11, 14) / Math.pow(g.diff, 0.3), hp: 2, asset };
    } else {
      m = buildDrone(4.5);
      th = { kind, m, pos: new THREE.Vector3(), start: new THREE.Vector3(bx, rand(220, 420), bz), end, apex: 0, t: 0, dur: dist / (72 * Math.pow(g.diff, 0.3)), hp: 4, asset };
    }
    this.posAt(th, 0, th.pos);
    m.position.copy(th.pos);
    g.scene.add(m);
    this.threats.push(th);
  }

  private startWave() {
    const g = this.g;
    this.wave++;
    this.state = 'fight';
    const [nr, nd] = this.waves[this.wave - 1];
    const mul = [0.8, 1, 1.2][g.settings.difficulty];
    const axis = rand(6.28);
    const spreadA = this.wave >= 6 ? 3.14 : this.wave >= 4 ? 1.6 : 0.7;
    const dur = 13 + this.wave * 2;
    let t = g.time + 1.5;
    let left = Math.round(nr * mul);
    while (left > 0) {
      const salvo = Math.min(left, Math.floor(rand(2, 4.5)));
      const br = axis + rand(-spreadA, spreadA);
      for (let i = 0; i < salvo; i++) this.queue.push({ t: t + i * rand(0.5, 1.1), kind: 'rocket', bearing: br + rand(-0.12, 0.12) });
      left -= salvo;
      t += dur / Math.max(1, (nr * mul) / 3);
    }
    for (let i = 0; i < Math.round(nd * mul); i++) this.queue.push({ t: g.time + rand(1, dur * 0.7), kind: 'drone', bearing: axis + Math.PI * (this.wave % 2 ? 0.5 : 1) + rand(-spreadA, spreadA) });
    this.interceptors = Math.min(8, this.interceptors + 2);
    g.banner(`WAVE ${this.wave} / 6`, ['Rockets inbound — 107 mm', 'Rockets and one-way attack drones', 'Multiple launch points', 'Two axes of attack', 'Heavy salvo', 'Everything at once — hold the base'][this.wave - 1], 3.5);
    g.say('TOC', ['Incoming, incoming, incoming! Radar has tracks. Engage!', 'More tracks. Slow movers in the mix — those are drones.', 'They have our range now. Keep that barrel cool.', 'Second launch site just lit up. Watch your flanks.', 'Large salvo. Use your interceptors.', 'This is the big one. All crews, weapons free!'][this.wave - 1]);
    g.hud.wave = `WAVE ${this.wave}/6`;
    this.siren.gain(0.07);
  }

  private destroy(th: Threat, byGun: boolean) {
    const g = this.g;
    const i = this.threats.indexOf(th);
    if (i >= 0) this.threats.splice(i, 1);
    g.scene.remove(th.m);
    g.fx.explosion(th.pos.x, th.pos.y, th.pos.z, th.kind === 'drone' ? 4 : 3);
    const d = th.pos.length();
    sfx.explosion(clamp(1 - d / 2600, 0.15, 0.8));
    g.hud.kills++;
    g.hud.score += (th.kind === 'drone' ? 150 : 100) + (byGun ? Math.round(d / 20) : 0);
    g.feed(`${th.kind === 'drone' ? 'Attack drone' : 'Rocket'} intercepted · ${Math.round(d)} m`, th.kind === 'drone' ? 'head' : 'kill');
    sfx.kill();
  }

  update(dt: number) {
    const g = this.g;
    const inp = g.input;
    const h = g.hud;
    h.markers.length = 0;
    h.blips.length = 0;
    h.warn = '';
    if (!this.intro && g.time > 1) {
      this.intro = true;
      g.say('TOC', 'Gun crew, you are live. Put your crosshair on the lead marker, not the target.');
    }
    // aim
    const zoomWant = inp.down('ShiftLeft') ? 1 : 0;
    this.zoom = damp(this.zoom, zoomWant, 10, dt);
    const s = 0.0019 * g.settings.sens * (1 - this.zoom * 0.55);
    this.yaw -= inp.mdx * s;
    this.pitch = clamp(this.pitch - inp.mdy * s, -0.06, 1.45);
    const cam = g.camera;
    cam.position.copy(this.eye);
    cam.rotation.set(this.pitch, this.yaw, 0);
    const fov = 62 - this.zoom * 30;
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    cam.getWorldDirection(this.dir);
    this.mount.rotation.y = this.yaw;

    // gun
    const firing = inp.mouse[0] && !this.overheated && !g.over;
    this.heat = clamp(this.heat + (firing ? 0.17 : -0.24) * dt, 0, 1);
    if (this.heat >= 1) {
      this.overheated = true;
      sfx.beep(400, 0.3, 0.12);
    }
    if (this.overheated && this.heat < 0.35) this.overheated = false;
    this.gunSnd.gain(firing ? 0.42 : 0);
    this.spin = damp(this.spin, firing ? 40 : 0, 5, dt);
    this.barrels.rotation.z += this.spin * dt;
    this.vm.position.set(0, -0.05 + (firing ? rand(-0.004, 0.004) : 0), firing ? rand(0, 0.015) : 0);
    this.fireT -= dt;
    if (firing) {
      g.shake(0.12);
      while (this.fireT <= 0) {
        this.fireT += 1 / 30;
        h.shots++;
        for (let i = 0; i < MAXR; i++) {
          if (this.rl[i] > 0) continue;
          const sp = 0.0032;
          this.tv.copy(this.dir);
          this.tv.x += rand(-sp, sp);
          this.tv.y += rand(-sp, sp);
          this.tv.z += rand(-sp, sp);
          this.tv.normalize();
          this.rp[i * 3] = this.eye.x + this.tv.x * 4;
          this.rp[i * 3 + 1] = this.eye.y - 0.7 + this.tv.y * 4;
          this.rp[i * 3 + 2] = this.eye.z + this.tv.z * 4;
          this.rv[i * 3] = this.tv.x * RSPEED;
          this.rv[i * 3 + 1] = this.tv.y * RSPEED;
          this.rv[i * 3 + 2] = this.tv.z * RSPEED;
          this.rl[i] = 2.4;
          break;
        }
      }
      if (Math.random() < dt * 30) g.fx.light(this.eye.x + this.dir.x * 4, this.eye.y, this.eye.z + this.dir.z * 4, 0xff8040, 300, 40, 0.05);
    } else this.fireT = Math.max(this.fireT, 0);

    // rounds
    let n = 0;
    for (let i = 0; i < MAXR; i++) {
      if (this.rl[i] <= 0) continue;
      const ox = this.rp[i * 3];
      const oy = this.rp[i * 3 + 1];
      const oz = this.rp[i * 3 + 2];
      const vx = this.rv[i * 3];
      const vy = this.rv[i * 3 + 1];
      const vz = this.rv[i * 3 + 2];
      const nx = ox + vx * dt;
      const ny = oy + vy * dt;
      const nz = oz + vz * dt;
      this.rl[i] -= dt;
      let dead = this.rl[i] <= 0 || ny < 0;
      // segment vs threats
      for (const th of this.threats) {
        const wx = th.pos.x - ox;
        const wy = th.pos.y - oy;
        const wz = th.pos.z - oz;
        const sl = RSPEED * dt;
        const proj = clamp((wx * vx + wy * vy + wz * vz) / RSPEED, 0, sl);
        const cx = ox + (vx / RSPEED) * proj - th.pos.x;
        const cy = oy + (vy / RSPEED) * proj - th.pos.y;
        const cz = oz + (vz / RSPEED) * proj - th.pos.z;
        const r = th.kind === 'drone' ? 8 : 6.5;
        if (cx * cx + cy * cy + cz * cz < r * r) {
          th.hp--;
          h.hits++;
          h.hitT = g.time;
          h.hitKind = th.hp <= 0 ? 2 : 1;
          sfx.hit();
          g.fx.fire.spawn(th.pos.x, th.pos.y, th.pos.z, 0, 0, 0, 0.12, 14, 5, 6, 3, 1, 1);
          if (th.hp <= 0) this.destroy(th, true);
          dead = true;
          break;
        }
      }
      if (dead) {
        this.rl[i] = 0;
        if (ny > 30) g.fx.fire.spawn(nx, ny, nz, 0, 0, 0, 0.1, 9, 3, 5, 3, 1.5, 0.9);
        continue;
      }
      this.rp[i * 3] = nx;
      this.rp[i * 3 + 1] = ny;
      this.rp[i * 3 + 2] = nz;
      this.tv.set(vx, vy, vz).normalize();
      this.q.setFromUnitVectors(Zax, this.tv);
      this.m4.compose(this.tv2.set(nx, ny, nz), this.q, this.one);
      this.rounds.setMatrixAt(n++, this.m4);
    }
    this.rounds.count = n;
    this.rounds.instanceMatrix.needsUpdate = true;

    // waves
    if (!g.over) {
      if (this.state === 'rest') {
        this.restT -= dt;
        if (this.restT <= 0) this.startWave();
      } else {
        for (let i = this.queue.length - 1; i >= 0; i--) {
          if (this.queue[i].t <= g.time) {
            const q = this.queue.splice(i, 1)[0];
            this.spawn(q.kind, q.bearing);
          }
        }
        if (this.queue.length === 0 && this.threats.length === 0) {
          this.siren.gain(0);
          if (this.wave >= 6) {
            g.say('TOC', 'All clear. All clear. Radar shows no further tracks. Good shooting.');
            g.finish(true, 'The base is still standing.', 4.5);
          } else {
            this.state = 'rest';
            this.restT = 7;
            h.score += 300;
            this.base = Math.min(100, this.base + 5);
            g.setObjective('Defend the base', 'All clear — damage control, reloading interceptors');
            g.feed(`Wave ${this.wave} defeated`, 'info');
          }
        }
      }
    }

    // threats
    let nearest: Threat | null = null;
    let nearA = 0.4;
    let droneNear = 1e9;
    for (let i = this.threats.length - 1; i >= 0; i--) {
      const th = this.threats[i];
      th.t += dt;
      this.tv.copy(th.pos);
      this.posAt(th, th.t, th.pos);
      th.m.position.copy(th.pos);
      this.tv2.copy(th.pos).sub(this.tv);
      if (this.tv2.lengthSq() > 1e-6) {
        this.tv2.normalize();
        if (th.kind === 'rocket') th.m.quaternion.setFromUnitVectors(Yax, this.tv2);
        else {
          th.m.lookAt(this.tv.copy(th.pos).sub(this.tv2));
        }
      }
      if (th.kind === 'rocket') {
        g.fx.fire.spawn(th.pos.x, th.pos.y, th.pos.z, 0, 0, 0, 0.09, 13, 4, 6, 2.6, 0.8, 1);
        if (th.t < 3 && Math.random() < dt * 30) g.fx.smoke.spawn(th.pos.x, th.pos.y, th.pos.z, 0, 0, 0, 3, 5, 26, 0.6, 0.6, 0.62, 0.3);
      } else {
        droneNear = Math.min(droneNear, th.pos.length());
        if (Math.floor(g.time * 2) % 2 === 0) g.fx.fire.spawn(th.pos.x, th.pos.y, th.pos.z, 0, 0, 0, 0.06, 5, 5, 4, 0.6, 0.4, 0.8);
      }
      if (th.t >= th.dur) {
        // impact
        g.scene.remove(th.m);
        this.threats.splice(i, 1);
        g.fx.explosion(th.end.x, 1, th.end.z, th.kind === 'drone' ? 6 : 4.5);
        g.fx.explosion(th.end.x, 6, th.end.z, 3);
        sfx.explosion(0.9);
        g.shake(1.2);
        const dmg = (th.kind === 'drone' ? 5 : 3) * Math.sqrt(g.diff);
        this.base = Math.max(0, this.base - dmg);
        th.asset.hits++;
        this.fires.push({ x: th.end.x, y: 2, z: th.end.z, s: 2.2 });
        if (this.fires.length > 10) this.fires.shift();
        g.hurtFrom(th.end.x, th.end.z, 0, 0, this.yaw);
        g.feed(`IMPACT — ${th.asset.name} hit`, 'bad');
        if (this.base <= 0 && !g.over) {
          g.say('TOC', 'We are losing the base! All personnel to bunkers!');
          g.finish(false, 'The base was overwhelmed.', 3);
        }
        continue;
      }
      const d = this.tv.copy(th.pos).sub(this.eye);
      const dist = d.length();
      const ang = Math.acos(clamp(d.dot(this.dir) / dist, -1, 1));
      if (ang < nearA && dist < 2600) {
        nearA = ang;
        nearest = th;
      }
      const mk = g.mark(th.pos, th.kind === 'drone' ? 'DRONE' : 'ROCKET', 'threat', this.eye);
      mk.dist = dist;
      const rx = th.pos.x;
      const rz = th.pos.z;
      h.blips.push({ x: rx * Math.cos(this.yaw) - rz * Math.sin(this.yaw), y: -rx * Math.sin(this.yaw) - rz * Math.cos(this.yaw), k: th.kind === 'drone' ? 3 : 1 });
    }
    this.buzz.gain(droneNear < 1800 ? clamp(0.16 * (1 - droneNear / 1800), 0, 0.16) : 0);
    // lead marker
    const near = nearest as Threat | null;
    if (near) {
      let tt = this.tv.copy(near.pos).sub(this.eye).length() / RSPEED;
      for (let k = 0; k < 3; k++) {
        this.posAt(near, near.t + tt, this.tv2);
        tt = this.tv.copy(this.tv2).sub(this.eye).length() / RSPEED;
      }
      if (near.t + tt < near.dur) g.mark(this.tv2, '', 'lead', this.eye);
    }
    // interceptors
    this.mslT -= dt;
    if ((inp.mousePressed[2] || inp.hit('KeyF')) && !g.over) {
      let tgt: Threat | null = near;
      if (!tgt) {
        let bd = 1e9;
        for (const th of this.threats) {
          const d = th.pos.length();
          if (d < bd) {
            bd = d;
            tgt = th;
          }
        }
      }
      if (tgt && this.interceptors > 0 && this.mslT <= 0) {
        this.interceptors--;
        this.mslT = 0.5;
        const m = new THREE.Mesh(this.mslGeo, std(0xd8d8d0, 0.5, 0.3));
        g.scene.add(m);
        this.missiles.push({ m, pos: new THREE.Vector3(14, 6, 6), dir: new THREE.Vector3(this.dir.x * 0.4, 1, this.dir.z * 0.4).normalize(), tgt, life: 9 });
        sfx.missile(0.9);
        g.feed('Interceptor away', 'info');
      } else sfx.dry();
    }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      if (m.tgt && this.threats.indexOf(m.tgt) < 0) {
        m.tgt = null;
        let bd = 1500;
        for (const th of this.threats) {
          const d = th.pos.distanceTo(m.pos);
          if (d < bd) {
            bd = d;
            m.tgt = th;
          }
        }
      }
      let dist = 1e9;
      if (m.tgt) {
        const want = this.tv.copy(m.tgt.pos).sub(m.pos);
        dist = want.length();
        want.divideScalar(dist || 1);
        const ang = Math.acos(clamp(want.dot(m.dir), -1, 1));
        if (ang > 0.0001) m.dir.lerp(want, Math.min(1, (3.2 * dt) / ang)).normalize();
      }
      m.pos.addScaledVector(m.dir, 620 * dt);
      m.m.position.copy(m.pos);
      m.m.quaternion.setFromUnitVectors(Yax, m.dir);
      g.fx.smoke.spawn(m.pos.x, m.pos.y, m.pos.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), rand(1.5, 2.5), 2, 9, 0.8, 0.8, 0.82, 0.4);
      g.fx.fire.spawn(m.pos.x, m.pos.y, m.pos.z, 0, 0, 0, 0.07, 7, 2, 6, 3, 1, 1);
      if (m.tgt && dist < 620 * dt + 22) {
        this.destroy(m.tgt, false);
        h.hits++;
        m.life = 0;
      }
      if (m.life <= 0) {
        if (!m.tgt || dist > 60) g.fx.explosion(m.pos.x, m.pos.y, m.pos.z, 1.5);
        g.scene.remove(m.m);
        this.missiles.splice(i, 1);
      }
    }
    // ambience
    for (let i = 0; i < this.beams.length; i++) {
      const bm = this.beams[i];
      bm.rotation.x = 0.5 + Math.sin(g.time * 0.21 + i * 2) * 0.35;
      bm.rotation.z = Math.sin(g.time * 0.17 + i * 1.3) * 0.6;
    }
    for (const f of this.fires) {
      if (Math.random() < dt * 12) g.fx.flame(f.x + rand(-2, 2), f.y, f.z + rand(-2, 2), f.s);
      if (Math.random() < dt * 5) g.fx.smokeColumn(f.x, f.y + 3, f.z, f.s * 1.3, 0.05);
    }

    // HUD
    h.hp = this.base;
    h.base = this.base;
    h.heat = this.heat;
    h.overheated = this.overheated;
    h.ammo = -1;
    h.reserve = -1;
    h.fireMode = this.overheated ? 'OVERHEAT' : 'READY';
    h.heading = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;
    h.pitch = this.pitch;
    h.scope = false;
    h.slots = [{ key: 'F', label: 'INTERCEPTOR', count: this.interceptors, cd: 0 }];
    if (this.state === 'fight') h.objDetail = `Tracks: ${this.threats.length + this.queue.length}  ·  Base integrity ${Math.round(this.base)}%`;
    if (this.overheated) h.warn = 'BARREL OVERHEAT — COOLING';
    else if (this.base < 30) h.warn = 'BASE INTEGRITY CRITICAL';
    h.progress = (this.wave - (this.state === 'fight' ? 1 : 0)) / 6;
    this.env.follow(this.tv.set(0, 0, 0));
  }

  dispose() {
    this.siren.stop();
    this.buzz.stop();
    this.gunSnd.stop();
  }
}
