/** Fully procedural WebAudio sound – no asset files. */

export interface LoopHandle {
  gain(v: number): void;
  rate(v: number): void;
  stop(): void;
}

class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode;
  private noise!: AudioBuffer;
  private comp!: DynamicsCompressorNode;
  volume = 0.8;
  private music: { stop(): void } | null = null;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 6;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  private nz(dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number, q = 0.7, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || vol <= 0.002) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  private tone(dur: number, type: OscillatorType, f0: number, f1: number, vol: number, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || vol <= 0.002) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  shot(kind: 'rifle' | 'lmg' | 'shotgun' | 'm4' | 'mg' | 'cannon20' | 'far', vol = 1) {
    switch (kind) {
      case 'rifle':
        this.nz(0.16, 'lowpass', 5200, 500, 0.75 * vol);
        this.tone(0.09, 'triangle', 190, 55, 0.7 * vol);
        this.nz(0.5, 'bandpass', 900, 300, 0.12 * vol, 0.4, 0.03);
        break;
      case 'm4':
        this.nz(0.12, 'lowpass', 7000, 900, 0.7 * vol);
        this.tone(0.07, 'triangle', 240, 70, 0.55 * vol);
        this.nz(0.45, 'bandpass', 1300, 400, 0.1 * vol, 0.4, 0.03);
        break;
      case 'lmg':
        this.nz(0.2, 'lowpass', 4200, 380, 0.8 * vol);
        this.tone(0.11, 'triangle', 150, 45, 0.8 * vol);
        break;
      case 'shotgun':
        this.nz(0.34, 'lowpass', 3600, 200, 1.0 * vol);
        this.tone(0.2, 'sine', 130, 35, 1.0 * vol);
        break;
      case 'mg':
        this.nz(0.1, 'lowpass', 3800, 600, 0.45 * vol);
        this.tone(0.06, 'square', 140, 60, 0.2 * vol);
        break;
      case 'cannon20':
        this.nz(0.07, 'lowpass', 2600, 500, 0.35 * vol);
        this.tone(0.05, 'sawtooth', 110, 70, 0.22 * vol);
        break;
      case 'far':
        this.nz(0.22, 'lowpass', 1400, 200, 0.4 * vol);
        break;
    }
  }

  tankGun(vol = 1) {
    this.nz(1.4, 'lowpass', 2400, 40, 1.2 * vol);
    this.tone(0.8, 'sine', 90, 22, 1.2 * vol);
    this.nz(0.12, 'highpass', 3000, 6000, 0.3 * vol);
  }

  explosion(vol = 1) {
    this.nz(1.8, 'lowpass', 1800, 40, 1.1 * vol);
    this.tone(1.1, 'sine', 75, 20, 1.1 * vol);
    this.nz(0.5, 'bandpass', 600, 150, 0.3 * vol, 0.5, 0.05);
  }

  missile(vol = 1) {
    this.nz(1.2, 'bandpass', 600, 2600, 0.5 * vol, 0.6);
  }

  whiz() {
    this.nz(0.12, 'bandpass', 5000, 1800, 0.12, 4);
  }

  whistle(dur = 1.4) {
    this.tone(dur, 'sine', 1900, 500, 0.12);
    this.nz(dur, 'bandpass', 3200, 700, 0.07, 6);
  }

  step() {
    this.nz(0.07, 'lowpass', 700, 200, 0.1);
  }

  reload() {
    this.nz(0.04, 'highpass', 2500, 4000, 0.22);
    this.nz(0.05, 'highpass', 1800, 3000, 0.25, 0.7, 0.35);
    this.tone(0.04, 'square', 900, 500, 0.05, 0.35);
  }

  dry() {
    this.tone(0.03, 'square', 1200, 700, 0.06);
  }

  hit() {
    this.tone(0.05, 'square', 1500, 1100, 0.1);
  }

  kill() {
    this.tone(0.07, 'square', 1700, 900, 0.14);
    this.tone(0.1, 'square', 1100, 700, 0.1, 0.06);
  }

  hurt() {
    this.nz(0.18, 'lowpass', 500, 120, 0.45);
  }

  beep(f = 880, dur = 0.08, vol = 0.1) {
    this.tone(dur, 'square', f, f, vol);
  }

  slide() {
    this.nz(0.7, 'bandpass', 900, 320, 0.4, 0.5);
    this.nz(0.12, 'lowpass', 500, 120, 0.35);
  }

  pin() {
    this.nz(0.03, 'highpass', 5000, 7000, 0.2, 0.7, 0.2);
    this.tone(0.05, 'sine', 3200, 2600, 0.07, 0.24);
  }

  throwWhoosh() {
    this.nz(0.28, 'bandpass', 500, 1600, 0.22, 0.9);
  }

  stim() {
    this.nz(0.05, 'highpass', 3000, 5000, 0.28);
    this.nz(0.4, 'bandpass', 5200, 3000, 0.1, 2, 0.05);
    this.tone(0.5, 'sine', 330, 660, 0.05, 0.15);
  }

  pickup() {
    this.nz(0.05, 'highpass', 2000, 3500, 0.22);
    this.tone(0.05, 'square', 700, 420, 0.05, 0.05);
    this.nz(0.05, 'highpass', 2600, 4200, 0.18, 0.7, 0.13);
  }

  casing() {
    this.tone(0.06, 'sine', 4200 + Math.random() * 1400, 3600, 0.018);
  }

  radio() {
    this.nz(0.09, 'bandpass', 2400, 2400, 0.08, 3);
    this.tone(0.05, 'sine', 1250, 1250, 0.05, 0.02);
  }

  ui(kind: 'hover' | 'click' | 'back' | 'start') {
    if (kind === 'hover') this.tone(0.035, 'sine', 1500, 1300, 0.035);
    if (kind === 'click') {
      this.tone(0.06, 'triangle', 620, 940, 0.11);
      this.nz(0.04, 'highpass', 4000, 6000, 0.05);
    }
    if (kind === 'back') this.tone(0.07, 'triangle', 700, 420, 0.1);
    if (kind === 'start') {
      this.tone(0.5, 'sawtooth', 70, 45, 0.2);
      this.nz(0.9, 'lowpass', 200, 3000, 0.15);
      this.tone(0.25, 'triangle', 440, 880, 0.1, 0.1);
    }
  }

  objective() {
    this.tone(0.14, 'triangle', 660, 660, 0.12);
    this.tone(0.22, 'triangle', 990, 990, 0.12, 0.13);
  }

  loop(kind: 'jet' | 'tank' | 'wind' | 'siren' | 'buzz' | 'minigun'): LoopHandle {
    const ctx = this.ctx;
    const dummy: LoopHandle = { gain() {}, rate() {}, stop() {} };
    if (!ctx) return dummy;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(this.master);
    const nodes: AudioScheduledSourceNode[] = [];
    let rateFn: (v: number) => void = () => {};
    const t = ctx.currentTime;
    if (kind === 'jet' || kind === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = kind === 'jet' ? 'lowpass' : 'bandpass';
      f.frequency.value = kind === 'jet' ? 700 : 380;
      f.Q.value = kind === 'jet' ? 0.8 : 0.5;
      src.connect(f).connect(g);
      src.start(t);
      nodes.push(src);
      if (kind === 'jet') {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 62;
        const og = ctx.createGain();
        og.gain.value = 0.25;
        o.connect(og).connect(g);
        o.start(t);
        nodes.push(o);
        rateFn = (v) => {
          f.frequency.setTargetAtTime(400 + v * 1600, ctx.currentTime, 0.2);
          o.frequency.setTargetAtTime(50 + v * 45, ctx.currentTime, 0.2);
        };
      } else {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.13;
        const lg = ctx.createGain();
        lg.gain.value = 160;
        lfo.connect(lg).connect(f.frequency);
        lfo.start(t);
        nodes.push(lfo);
      }
    } else if (kind === 'tank') {
      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 38;
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.value = 57;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 260;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 1900;
      const ng = ctx.createGain();
      ng.gain.value = 0.12;
      o1.connect(f);
      o2.connect(f);
      f.connect(g);
      src.connect(nf).connect(ng).connect(g);
      o1.start(t);
      o2.start(t);
      src.start(t);
      nodes.push(o1, o2, src);
      rateFn = (v) => {
        o1.frequency.setTargetAtTime(34 + v * 30, ctx.currentTime, 0.15);
        o2.frequency.setTargetAtTime(51 + v * 45, ctx.currentTime, 0.15);
        nf.frequency.setTargetAtTime(1500 + v * 1500, ctx.currentTime, 0.15);
      };
    } else if (kind === 'siren') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 520;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.35;
      const lg = ctx.createGain();
      lg.gain.value = 170;
      lfo.connect(lg).connect(o.frequency);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1100;
      o.connect(f).connect(g);
      o.start(t);
      lfo.start(t);
      nodes.push(o, lfo);
    } else if (kind === 'buzz') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 118;
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.value = 121;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 1.2;
      o.connect(f);
      o2.connect(f);
      f.connect(g);
      o.start(t);
      o2.start(t);
      nodes.push(o, o2);
    } else if (kind === 'minigun') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 74;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2400;
      const ng = ctx.createGain();
      ng.gain.value = 0.7;
      src.connect(ng).connect(f);
      o.connect(f);
      f.connect(g);
      o.start(t);
      src.start(t);
      nodes.push(o, src);
    }
    return {
      gain: (v) => g.gain.setTargetAtTime(v, ctx.currentTime, 0.06),
      rate: rateFn,
      stop: () => {
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        setTimeout(() => {
          nodes.forEach((n) => {
            try {
              n.stop();
            } catch {
              /* already stopped */
            }
          });
          g.disconnect();
        }, 300);
      },
    };
  }

  /** Slow ambient pad for menus. */
  startMusic() {
    const ctx = this.ctx;
    if (!ctx || this.music) return;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.16, ctx.currentTime, 2.5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = 260;
    lfo.connect(lg).connect(f.frequency);
    lfo.start();
    f.connect(g).connect(this.master);
    const oscs: OscillatorNode[] = [lfo];
    // D minor-ish drone with a slow maqam-flavoured upper voice
    for (const [freq, type, vol] of [
      [73.42, 'sawtooth', 0.5],
      [73.9, 'sawtooth', 0.4],
      [110, 'triangle', 0.4],
      [146.83, 'sine', 0.3],
      [220.4, 'sine', 0.12],
    ] as [number, OscillatorType, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const og = ctx.createGain();
      og.gain.value = vol;
      o.connect(og).connect(f);
      o.start();
      oscs.push(o);
    }
    const lead = ctx.createOscillator();
    lead.type = 'triangle';
    const leadG = ctx.createGain();
    leadG.gain.value = 0;
    const dl = ctx.createDelay(1);
    dl.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.45;
    lead.connect(leadG);
    leadG.connect(g);
    leadG.connect(dl);
    dl.connect(fb).connect(dl);
    dl.connect(g);
    lead.start();
    oscs.push(lead);
    const scale = [293.66, 311.13, 369.99, 392, 440, 466.16, 554.37, 587.33];
    let idx = 3;
    const timer = window.setInterval(() => {
      if (!this.ctx) return;
      idx = Math.max(0, Math.min(scale.length - 1, idx + Math.floor(Math.random() * 5) - 2));
      const t = ctx.currentTime;
      lead.frequency.setTargetAtTime(scale[idx], t, 0.08);
      leadG.gain.cancelScheduledValues(t);
      leadG.gain.setTargetAtTime(0.07, t, 0.3);
      leadG.gain.setTargetAtTime(0, t + 1.4, 0.8);
    }, 3400);
    this.music = {
      stop: () => {
        clearInterval(timer);
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
        setTimeout(() => {
          oscs.forEach((o) => o.stop());
          g.disconnect();
        }, 1500);
      },
    };
  }

  stopMusic() {
    this.music?.stop();
    this.music = null;
  }
}

export const sfx = new Sfx();
