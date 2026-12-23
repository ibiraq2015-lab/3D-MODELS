import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

type Draw = (ctx: CanvasRenderingContext2D, s: number) => void;

function mk(key: string, size: number, draw: Draw, srgb = true): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

function rgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function speckle(ctx: CanvasRenderingContext2D, s: number, hex: number, v: number) {
  const [r, g, b] = rgb(hex);
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * v;
    d[i] = Math.max(0, Math.min(255, r + n));
    d[i + 1] = Math.max(0, Math.min(255, g + n));
    d[i + 2] = Math.max(0, Math.min(255, b + n));
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx: CanvasRenderingContext2D, s: number, n: number, col: string, rMin: number, rMax: number) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    const r = rMin + Math.random() * (rMax - rMin);
    for (const [ox, oy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}

export function sandTex(hex = 0xc2a172, key = 'sand'): THREE.Texture {
  return mk(key + hex, 512, (ctx, s) => {
    speckle(ctx, s, hex, 34);
    blotches(ctx, s, 40, 'rgba(60,40,20,0.10)', 20, 90);
    blotches(ctx, s, 40, 'rgba(255,240,200,0.08)', 20, 90);
    ctx.strokeStyle = 'rgba(70,50,30,0.07)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const y = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 5);
      ctx.stroke();
    }
  });
}

export function asphaltTex(): THREE.Texture {
  return mk('asphalt', 512, (ctx, s) => {
    speckle(ctx, s, 0x3a3a3c, 30);
    blotches(ctx, s, 30, 'rgba(0,0,0,0.18)', 20, 80);
    blotches(ctx, s, 14, 'rgba(190,160,110,0.12)', 30, 100);
    ctx.strokeStyle = 'rgba(10,10,10,0.5)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      let x = Math.random() * s;
      let y = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (Math.random() - 0.5) * 60;
        y += (Math.random() - 0.5) * 60;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

export function concreteTex(hex = 0x9a968c): THREE.Texture {
  return mk('conc' + hex, 512, (ctx, s) => {
    speckle(ctx, s, hex, 26);
    blotches(ctx, s, 30, 'rgba(0,0,0,0.10)', 20, 100);
    blotches(ctx, s, 20, 'rgba(255,255,255,0.06)', 20, 100);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i * s) / 2);
      ctx.lineTo(s, (i * s) / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo((i * s) / 2, 0);
      ctx.lineTo((i * s) / 2, s);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 12; i++) ctx.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 4, 30 + Math.random() * 80);
  });
}

/** Building facade. One tile = 6 m wide × 6 m high (two storeys, two windows per storey). */
export function facadeTex(hex: number, variant: number, damaged = false): { map: THREE.Texture; emissive: THREE.Texture } {
  const key = `fac${hex}_${variant}_${damaged}`;
  const lit: [number, number][] = [];
  const map = mk(key, 512, (ctx, s) => {
    speckle(ctx, s, hex, 22);
    blotches(ctx, s, 24, 'rgba(40,30,20,0.13)', 30, 120);
    blotches(ctx, s, 12, 'rgba(255,245,220,0.08)', 30, 120);
    const h = s / 2;
    for (let row = 0; row < 2; row++) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, row * h, s, 5);
      for (let col = 0; col < 2; col++) {
        const cx = (col + 0.5) * (s / 2);
        const cy = row * h + h * 0.5;
        const ww = variant === 1 ? 70 : variant === 2 ? 110 : 86;
        const wh = variant === 1 ? 120 : variant === 2 ? 86 : 100;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(cx - ww / 2 - 7, cy - wh / 2 - 7, ww + 14, wh + 14);
        const dark = damaged && Math.random() < 0.6;
        const gr = ctx.createLinearGradient(0, cy - wh / 2, 0, cy + wh / 2);
        gr.addColorStop(0, dark ? '#050505' : '#1b2630');
        gr.addColorStop(1, dark ? '#0b0907' : '#0c1116');
        ctx.fillStyle = gr;
        ctx.fillRect(cx - ww / 2, cy - wh / 2, ww, wh);
        if (!dark) {
          ctx.strokeStyle = 'rgba(210,200,180,0.55)';
          ctx.lineWidth = 3;
          ctx.strokeRect(cx - ww / 2, cy - wh / 2, ww, wh);
          ctx.beginPath();
          ctx.moveTo(cx, cy - wh / 2);
          ctx.lineTo(cx, cy + wh / 2);
          ctx.stroke();
          if (variant === 0) {
            ctx.strokeStyle = 'rgba(30,30,30,0.7)';
            ctx.lineWidth = 2;
            for (let k = 1; k < 5; k++) {
              ctx.beginPath();
              ctx.moveTo(cx - ww / 2, cy - wh / 2 + (k * wh) / 5);
              ctx.lineTo(cx + ww / 2, cy - wh / 2 + (k * wh) / 5);
              ctx.stroke();
            }
          }
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.beginPath();
          ctx.ellipse(cx, cy - wh / 2 - 12, ww * 0.6, 34, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        const g2 = ctx.createLinearGradient(0, cy + wh / 2, 0, cy + wh / 2 + 60);
        g2.addColorStop(0, 'rgba(30,20,10,0.35)');
        g2.addColorStop(1, 'rgba(30,20,10,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(cx - ww / 2, cy + wh / 2, ww, 60);
        if (!dark && Math.random() < 0.3) lit.push([cx - ww / 2, cy - wh / 2, ww, wh] as unknown as [number, number]);
      }
    }
    if (damaged) {
      ctx.fillStyle = 'rgba(15,12,10,0.9)';
      for (let i = 0; i < 46; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * s, Math.random() * s, 1.5 + Math.random() * 4, 0, 7);
        ctx.fill();
      }
      blotches(ctx, s, 8, 'rgba(0,0,0,0.35)', 30, 90);
    }
  });
  const emissive = mk(key + 'e', 512, (ctx, s) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, s, s);
    for (const l of lit as unknown as number[][]) {
      ctx.fillStyle = Math.random() < 0.5 ? '#ffc56b' : '#ffe2a6';
      ctx.fillRect(l[0] + 3, l[1] + 3, l[2] - 6, l[3] - 6);
    }
  });
  return { map, emissive };
}

export function sandbagTex(): THREE.Texture {
  return mk('sandbag', 256, (ctx, s) => {
    ctx.fillStyle = '#5d5138';
    ctx.fillRect(0, 0, s, s);
    const rows = 4;
    const bh = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? s / 4 : 0;
      for (let c = -1; c < 2; c++) {
        const x = off + (c * s) / 2;
        const g = ctx.createLinearGradient(0, r * bh, 0, (r + 1) * bh);
        g.addColorStop(0, '#b3a27a');
        g.addColorStop(0.6, '#94845f');
        g.addColorStop(1, '#5f5339');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x + 3, r * bh + 3, s / 2 - 6, bh - 5, 18);
        ctx.fill();
      }
    }
    const img = ctx.getImageData(0, 0, s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  });
}

export function metalTex(hex: number, camo?: number): THREE.Texture {
  return mk('metal' + hex + '_' + camo, 256, (ctx, s) => {
    speckle(ctx, s, hex, 16);
    if (camo !== undefined) {
      const [r, g, b] = rgb(camo);
      blotches(ctx, s, 9, `rgba(${r},${g},${b},0.75)`, 30, 70);
    }
    blotches(ctx, s, 12, 'rgba(0,0,0,0.12)', 20, 60);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const p = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 30; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30);
      ctx.stroke();
    }
  });
}

export function softTex(): THREE.Texture {
  return mk('soft', 128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, false);
}

export function flashTex(): THREE.Texture {
  return mk('flash', 128, (ctx, s) => {
    ctx.translate(s / 2, s / 2);
    for (let i = 0; i < 9; i++) {
      ctx.rotate((Math.PI * 2) / 9 + Math.random() * 0.3);
      const len = s * (0.25 + Math.random() * 0.24);
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 7);
      ctx.fill();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.25);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-s / 2, -s / 2, s, s);
  }, false);
}

export function roadLineTex(): THREE.Texture {
  return mk('roadline', 64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(230,225,205,0.85)';
    ctx.fillRect(s * 0.3, 0, s * 0.4, s * 0.5);
  });
}

export function rubbleTex(): THREE.Texture {
  return mk('rubble', 256, (ctx, s) => {
    speckle(ctx, s, 0x8b8377, 60);
    for (let i = 0; i < 160; i++) {
      const v = 70 + Math.random() * 110;
      ctx.fillStyle = `rgb(${v},${v * 0.95},${v * 0.86})`;
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.rotate(Math.random() * 3);
      ctx.fillRect(-8, -5, 6 + Math.random() * 18, 4 + Math.random() * 12);
      ctx.restore();
    }
    blotches(ctx, s, 14, 'rgba(0,0,0,0.25)', 10, 50);
  });
}

/* ───────────────────────── Detail maps ───────────────────────── */

const normals = new Map<THREE.Texture, THREE.Texture>();
/** Derive a tangent-space normal map from a colour canvas (brightness as height). */
export function normalOf(t: THREE.Texture, strength = 1.5): THREE.Texture {
  const hit = normals.get(t);
  if (hit) return hit;
  const src = t.image as HTMLCanvasElement;
  const w = src.width;
  const h = src.height;
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = (d[i * 4] * 0.4 + d[i * 4 + 1] * 0.4 + d[i * 4 + 2] * 0.2) / 255;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const o = img.data;
  const at = (x: number, y: number) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength * 2 + (at(x - 3, y) - at(x + 3, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength * 2 + (at(x, y + 3) - at(x, y - 3)) * strength;
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * w + x) * 4;
      o[i] = (dx * l * 0.5 + 0.5) * 255;
      o[i + 1] = (dy * l * 0.5 + 0.5) * 255;
      o[i + 2] = (l * 0.5 + 0.5) * 255;
      o[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const n = new THREE.CanvasTexture(c);
  n.wrapS = n.wrapT = THREE.RepeatWrapping;
  n.anisotropy = 4;
  normals.set(t, n);
  return n;
}

export function gunSteelTex(): THREE.Texture {
  return mk('gunsteel', 256, (ctx, s) => {
    speckle(ctx, s, 0xd8d8d8, 22);
    blotches(ctx, s, 14, 'rgba(70,70,75,0.22)', 20, 60);
    blotches(ctx, s, 8, 'rgba(255,255,255,0.18)', 10, 40);
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.25})`;
      ctx.lineWidth = 0.5 + Math.random() * 0.7;
      const x = Math.random() * s;
      const y = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 10);
      ctx.stroke();
    }
  });
}

export function woodTex(): THREE.Texture {
  return mk('wood', 512, (ctx, s) => {
    speckle(ctx, s, 0x6f4526, 14);
    for (let i = 0; i < 150; i++) {
      const y = Math.random() * s;
      const dark = Math.random() < 0.65;
      ctx.strokeStyle = dark ? `rgba(48,20,6,${0.08 + Math.random() * 0.28})` : `rgba(190,110,50,${0.05 + Math.random() * 0.16})`;
      ctx.lineWidth = 0.6 + Math.random() * 3;
      ctx.beginPath();
      const a = 3 + Math.random() * 7;
      const k = (Math.PI * 2 * (1 + Math.floor(Math.random() * 2))) / s;
      const ph = Math.random() * 6;
      for (let x = 0; x <= s; x += 16) ctx.lineTo(x, y + Math.sin(x * k + ph) * a);
      ctx.stroke();
    }
    blotches(ctx, s, 10, 'rgba(30,12,4,0.25)', 30, 90);
  });
}

function camo(ctx: CanvasRenderingContext2D, x0: number, y0: number, s: number, base: number, second: number, n = 26) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, s, s);
  ctx.clip();
  ctx.fillStyle = `#${base.toString(16).padStart(6, '0')}`;
  ctx.fillRect(x0, y0, s, s);
  const [r, g, b] = rgb(second);
  const [r0, g0, b0] = rgb(base);
  for (let i = 0; i < n; i++) {
    const k = i % 3;
    ctx.fillStyle = k === 0 ? `rgba(${r},${g},${b},0.85)` : k === 1 ? `rgba(${r * 0.62},${g * 0.62},${b * 0.62},0.7)` : `rgba(${Math.min(255, r0 * 1.22)},${Math.min(255, g0 * 1.22)},${Math.min(255, b0 * 1.22)},0.6)`;
    const cx = x0 + Math.random() * s;
    const cy = y0 + Math.random() * s;
    const R = s * (0.04 + Math.random() * 0.1);
    ctx.beginPath();
    for (let a = 0; a < 10; a++) {
      const t = (a / 10) * Math.PI * 2;
      const q = R * (0.5 + Math.random() * 0.9);
      ctx.lineTo(cx + Math.cos(t) * q * 1.6, cy + Math.sin(t) * q);
    }
    ctx.fill();
  }
  // weave + creases
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let y = 0; y < s; y += 3) ctx.fillRect(x0, y0 + y, s, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 0; x < s; x += 3) ctx.fillRect(x0 + x, y0, 1, s);
  for (let i = 0; i < 16; i++) {
    const y = y0 + Math.random() * s;
    const gr = ctx.createLinearGradient(0, y - 9, 0, y + 9);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.22)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.09)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x0 + Math.random() * s * 0.6, y - 9, s * (0.2 + Math.random() * 0.5), 18);
  }
  ctx.restore();
}

export function clothTex(base: number, second: number): THREE.Texture {
  return mk(`cloth${base}_${second}`, 512, (ctx, s) => {
    if (base === second) camo(ctx, 0, 0, s, base, base, 0);
    else camo(ctx, 0, 0, s, base, second, 60);
  });
}

export interface AtlasLook {
  uniform: number;
  uniformB: number;
  vest: number;
  skin: number;
  headColor: number;
  beard: boolean;
  check?: boolean;
}

/** 4×4 atlas: 0 cloth · 1 webbing · 2 skin · 3 headgear · 4 boot · 5 black · 6 face · 7 glove */
export function soldierAtlas(l: AtlasLook): THREE.Texture {
  return mk(`atlas${JSON.stringify(l)}`, 1024, (ctx, S) => {
    const s = S / 4;
    const cell = (i: number): [number, number] => [(i % 4) * s, Math.floor(i / 4) * s];
    const hex = (h: number) => `#${h.toString(16).padStart(6, '0')}`;
    const noise = (i: number, a: number) => {
      const [x, y] = cell(i);
      const im = ctx.getImageData(x, y, s, s);
      for (let k = 0; k < im.data.length; k += 4) {
        const n = (Math.random() - 0.5) * a;
        im.data[k] += n;
        im.data[k + 1] += n;
        im.data[k + 2] += n;
      }
      ctx.putImageData(im, x, y);
    };
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, S, S);
    camo(ctx, ...cell(0), s, l.uniform, l.uniformB, l.uniform === l.uniformB ? 0 : 34);
    noise(0, 16);
    // webbing
    {
      const [x, y] = cell(1);
      camo(ctx, x, y, s, l.vest, l.vest, 0);
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x, y + k * (s / 9), s, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(x, y + k * (s / 9) + 3, s, 8);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        for (let q = 0; q < 8; q++) ctx.fillRect(x + q * (s / 8), y + k * (s / 9) + 3, 2, 8);
      }
      noise(1, 18);
    }
    const [sr, sg, sb] = rgb(l.skin);
    {
      const [x, y] = cell(2);
      ctx.fillStyle = hex(l.skin);
      ctx.fillRect(x, y, s, s);
      noise(2, 14);
    }
    {
      const [x, y] = cell(3);
      camo(ctx, x, y, s, l.headColor, l.check ? 0x1c1c1c : l.uniformB, l.check || l.headColor === l.uniformB ? 0 : 14);
      if (l.check) {
        ctx.strokeStyle = 'rgba(20,18,18,0.75)';
        ctx.lineWidth = 2;
        for (let k = -s; k < s * 2; k += 11) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, s, s);
          ctx.clip();
          ctx.beginPath();
          ctx.moveTo(x + k, y);
          ctx.lineTo(x + k + s, y + s);
          ctx.moveTo(x + k + s, y);
          ctx.lineTo(x + k, y + s);
          ctx.stroke();
          ctx.restore();
        }
      }
      noise(3, 14);
    }
    const flat = (i: number, h: number, n: number) => {
      const [x, y] = cell(i);
      ctx.fillStyle = hex(h);
      ctx.fillRect(x, y, s, s);
      noise(i, n);
    };
    flat(4, 0x3a2c1e, 22);
    flat(5, 0x1c1d1f, 14);
    // face: front of the head sits at u = 0.25
    {
      const [x, y] = cell(6);
      ctx.fillStyle = hex(l.skin);
      ctx.fillRect(x, y, s, s);
      const cx = x + s * 0.25;
      const e = y + s * 0.47;
      const sh = (px: number, py: number, rx: number, ry: number, a: number, c = '40,20,12') => {
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, `rgba(${c},${a})`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      };
      sh(cx, y + s * 0.62, 34, 30, 0.25, `${sr * 0.8},${sg * 0.55},${sb * 0.5}`);
      for (const d of [-1, 1]) {
        sh(cx + d * 14, e, 13, 9, 0.6);
        ctx.fillStyle = '#e6ddd2';
        ctx.beginPath();
        ctx.ellipse(cx + d * 14, e + 1, 5.6, 2.8, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#20130b';
        ctx.beginPath();
        ctx.arc(cx + d * 14, e + 1, 2.6, 0, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(25,14,8,0.95)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(cx + d * 6, e - 7);
        ctx.quadraticCurveTo(cx + d * 15, e - 12, cx + d * 23, e - 6);
        ctx.stroke();
      }
      sh(cx, e + 22, 9, 5, 0.5);
      if (l.beard) {
        sh(cx, y + s * 0.72, 44, 34, 0.95, '28,18,12');
        sh(cx - 22, y + s * 0.68, 22, 30, 0.7, '28,18,12');
        sh(cx + 22, y + s * 0.68, 22, 30, 0.7, '28,18,12');
      } else {
        sh(cx, y + s * 0.71, 38, 26, 0.35, '45,34,28');
      }
      ctx.fillStyle = 'rgba(30,18,12,0.85)';
      ctx.fillRect(cx - 11, y + s * 0.602, 22, 3.6);
      ctx.fillStyle = `rgb(${sr * 0.72},${sg * 0.48},${sb * 0.44})`;
      ctx.fillRect(cx - 9, y + s * 0.632, 18, 3.6);
      ctx.fillStyle = 'rgba(24,16,11,0.95)';
      ctx.fillRect(x + s * 0.52, y, s * 0.46, s * 0.62);
      noise(6, 10);
    }
    flat(7, l.skin, 12);
  });
}
