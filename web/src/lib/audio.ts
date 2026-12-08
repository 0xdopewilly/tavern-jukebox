import { length, midi, STEPS, stepMs, type Play, type Tune } from "./tune";

// A small synth that plays the room's schedule against the wall clock, so
// every listener's speaker lands on the same step. Notes are booked 150 ms
// ahead on the audio clock; a 25 ms timer keeps the book topped up.

const AHEAD = 0.15;
const TICK = 25;

type Booked = { key: string; step: number };

export class Engine {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  private out!: GainNode;
  private room!: GainNode;
  private preview!: GainNode;
  private tap!: GainNode;
  private quiet = 0;
  private verb!: ConvolverNode;
  /** Each bus's way in for the keys, through the suitcase tremolo. */
  private keys = new Map<GainNode, AudioNode>();
  private noise!: AudioBuffer;
  private timer = 0;
  private plays: Play[] = [];
  private booked = new Map<string, Booked>();
  private previewing: { tune: Tune; start: number; key: string } | null = null;
  private listeners = new Set<() => void>();
  on = false;

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }

  setPlays(plays: Play[]) {
    this.plays = plays;
  }

  /** Must run inside a click or key press: browsers only allow sound then. */
  async start() {
    if (!this.ctx) this.build();
    await this.ctx!.resume();
    this.on = true;
    this.out.gain.cancelScheduledValues(this.ctx!.currentTime);
    this.out.gain.setTargetAtTime(0.9, this.ctx!.currentTime, 0.08);
    if (!this.timer) this.timer = window.setInterval(() => this.tick(), TICK);
    this.tick();
    this.emit();
  }

  stop() {
    if (!this.ctx) return;
    this.on = false;
    if (!this.previewing) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    this.emit();
  }

  toggle() {
    return this.on ? this.stop() : this.start();
  }

  /** Plays a tune just for this listener; the room dips under it. If
   * something is already playing on its own, the new tune takes over on the
   * same step, so A/B comparisons and live edits keep the beat. */
  async listen(tune: Tune) {
    if (!this.ctx) this.build();
    await this.ctx!.resume();
    if (!this.timer) this.timer = window.setInterval(() => this.tick(), TICK);
    if (this.previewing) return this.swap(tune);
    const t = this.ctx!.currentTime;
    this.previewing = { tune, start: Date.now() + 60, key: `p${Date.now()}` };
    this.loud();
    this.room.gain.setTargetAtTime(0.12, t, 0.12);
    this.preview.gain.setTargetAtTime(0.9, t, 0.02);
    this.emit();
  }

  /** Plays one step of one part right now, for clicks in the editor. */
  async audition(t: Tune, s: number, track: "kick" | "snare" | "hat" | "bass" | "lead") {
    if (!this.ctx) this.build();
    await this.ctx!.resume();
    this.loud();
    const when = this.ctx!.currentTime + 0.01;
    const step = stepMs(t.bpm) / 1000;
    const one: Tune = {
      ...t,
      kick: ".".repeat(STEPS),
      snare: ".".repeat(STEPS),
      hat: ".".repeat(STEPS),
      bass: ".".repeat(STEPS),
      lead: ".".repeat(STEPS),
    };
    one[track] = t[track];
    this.note(one, s, when, step, this.tap);
    if (!this.on && !this.previewing) {
      clearTimeout(this.quiet);
      this.quiet = window.setTimeout(
        () => !this.on && !this.previewing && this.out.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.2),
        2500,
      );
    }
  }

  private loud() {
    clearTimeout(this.quiet);
    this.out.gain.cancelScheduledValues(this.ctx!.currentTime);
    this.out.gain.setTargetAtTime(0.9, this.ctx!.currentTime, 0.03);
  }

  /** Swaps the tune being heard on its own, keeping the step. */
  swap(tune: Tune) {
    const p = this.previewing;
    if (!p) return;
    const now = Date.now();
    const at = (now - p.start) / stepMs(p.tune.bpm);
    p.start = now - at * stepMs(tune.bpm);
    p.tune = tune;
    this.emit();
  }

  /** Where the tune heard on its own is, in steps (fractional), or -1. */
  position() {
    const p = this.previewing;
    if (!p) return -1;
    return (Date.now() - p.start) / stepMs(p.tune.bpm);
  }

  stopListening() {
    if (!this.ctx || !this.previewing) return;
    const t = this.ctx.currentTime;
    this.previewing = null;
    this.preview.gain.setTargetAtTime(0, t, 0.05);
    this.room.gain.setTargetAtTime(1, t, 0.25);
    if (!this.on) this.out.gain.setTargetAtTime(0, t + 0.15, 0.1);
    this.emit();
  }

  get listening() {
    return this.previewing?.tune ?? null;
  }

  /** A coin dropping into the slot. */
  clink() {
    if (!this.ctx) this.build();
    const c = this.ctx!;
    c.resume();
    const t = c.currentTime + 0.01;
    for (const [f, d, g] of [
      [2793, 0.5, 0.16],
      [4186, 0.32, 0.08],
      [5274, 0.22, 0.05],
    ] as const) {
      const o = c.createOscillator();
      const a = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t);
      a.gain.setValueAtTime(0, t);
      a.gain.linearRampToValueAtTime(g, t + 0.004);
      a.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(a).connect(c.destination);
      o.start(t);
      o.stop(t + d + 0.05);
    }
    // ...and landing on the coins below.
    const thud = c.createBufferSource();
    thud.buffer = this.noise;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3200;
    bp.Q.value = 3;
    const a = c.createGain();
    a.gain.setValueAtTime(0.0001, t + 0.18);
    a.gain.exponentialRampToValueAtTime(0.18, t + 0.185);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    thud.connect(bp).connect(a).connect(c.destination);
    thud.start(t + 0.18);
    thud.stop(t + 0.3);
  }

  // ------------------------------------------------------------- internals

  private build() {
    const c = new AudioContext({ latencyHint: "interactive" });
    this.ctx = c;
    this.out = c.createGain();
    this.out.gain.value = 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 256;
    // A little tape: soft saturation, a touch more low end, the top rolled
    // off, so the band sounds like it's in the room rather than in a chip.
    const tape = c.createWaveShaper();
    tape.curve = softClip(1.4);
    tape.oversample = "2x";
    const body = c.createBiquadFilter();
    body.type = "lowshelf";
    body.frequency.value = 180;
    body.gain.value = 2.5;
    const air = c.createBiquadFilter();
    air.type = "highshelf";
    air.frequency.value = 5600;
    air.gain.value = -4;
    this.out.connect(tape).connect(body).connect(air).connect(comp).connect(this.analyser).connect(c.destination);

    this.room = c.createGain();
    this.preview = c.createGain();
    this.preview.gain.value = 0;
    this.tap = c.createGain();
    this.tap.gain.value = 0.9;
    // The tavern: a short, warm, wooden room.
    this.verb = c.createConvolver();
    this.verb.buffer = impulse(c, 1.8, 2.8);
    const dark = c.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = 3600;
    const wet = c.createGain();
    wet.gain.value = 0.2;
    const tone = c.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 7000;
    // The electric piano's tremolo sways it gently left and right.
    const sway = c.createOscillator();
    sway.frequency.value = 4.4;
    const depth = c.createGain();
    depth.gain.value = 0.32;
    sway.connect(depth);
    sway.start();
    for (const g of [this.room, this.preview, this.tap]) {
      g.connect(tone);
      g.connect(this.verb);
      const pan = c.createStereoPanner();
      depth.connect(pan.pan);
      pan.connect(g);
      this.keys.set(g, pan);
    }
    tone.connect(this.out);
    this.verb.connect(dark).connect(wet).connect(this.out);

    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Maps a wall-clock ms to the audio clock. */
  private at(wall: number) {
    const c = this.ctx!;
    const ts = c.getOutputTimestamp?.();
    if (ts && ts.performanceTime && ts.contextTime !== undefined) {
      const wallNow = performance.timeOrigin + ts.performanceTime;
      return ts.contextTime + (wall - wallNow) / 1000;
    }
    return c.currentTime + (wall - Date.now()) / 1000;
  }

  private tick() {
    const c = this.ctx;
    if (!c) return;
    const now = Date.now();
    const horizon = now + AHEAD * 1000;
    if (this.on) {
      for (const p of this.plays) {
        if (p.end < now - 100 || p.start > horizon) continue;
        this.book(`r${p.start}`, p.tune, p.start, p.end, now, horizon, this.room);
      }
    }
    if (this.previewing) {
      const p = this.previewing;
      this.book(p.key, p.tune, p.start, Infinity, now, horizon, this.preview);
    }
    if (this.booked.size > 64) {
      const keep = new Set([...this.plays.map((p) => `r${p.start}`), this.previewing?.key]);
      for (const k of this.booked.keys()) if (!keep.has(k)) this.booked.delete(k);
    }
  }

  private book(key: string, t: Tune, start: number, end: number, now: number, horizon: number, bus: GainNode) {
    const sm = stepMs(t.bpm);
    let b = this.booked.get(key);
    if (!b) {
      // Joining late: start from the next step, not from the top.
      b = { key, step: Math.max(0, Math.ceil((now - start) / sm)) };
      this.booked.set(key, b);
    }
    while (true) {
      const when = start + b.step * sm;
      if (when > horizon || when >= end) break;
      if (when >= now - 20) this.note(t, b.step % STEPS, this.at(when), sm / 1000, bus);
      b.step++;
    }
  }

  private note(t: Tune, s: number, when: number, step: number, bus: GainNode) {
    const k = t.kick[s];
    if (k !== ".") this.kick(when, k === "X" ? 1 : 0.8, bus);
    const sn = t.snare[s];
    if (sn !== ".") this.snare(when, sn === "X" ? 0.7 : 0.5, bus);
    const h = t.hat[s];
    if (h !== ".") this.hat(when, h === "X", bus);
    const bm = midi(t, "bass", s);
    if (bm >= 0) this.bass(when, freq(bm), length(t, "bass", s) * step, bus);
    const lm = midi(t, "lead", s);
    if (lm >= 0) this.lead(when, freq(lm), length(t, "lead", s) * step, bus);
  }

  // ------------------------------------------------------------- the band

  /** A felt beater on a small kick drum: round, not a thud from a chip. */
  private kick(t: number, v: number, bus: GainNode) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(118, t);
    o.frequency.exponentialRampToValueAtTime(47, t + 0.09);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * 0.95, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.4);
    this.burst(t, 0.014, 900, "lowpass", v * 0.16, bus);
  }

  /** Brushes on the snare: a swish with a little skin under it. */
  private snare(t: number, v: number, bus: GainNode) {
    this.burst(t, 0.24, 2400, "bandpass", v * 0.7, bus, 0.014, 0.6);
    this.burst(t, 0.07, 5200, "highpass", v * 0.12, bus);
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.07);
    g.gain.setValueAtTime(v * 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.1);
  }

  /** A light stick on a dark cymbal; accents ring a little longer. */
  private hat(t: number, open: boolean, bus: GainNode) {
    const human = 0.85 + Math.random() * 0.3;
    this.burst(t, open ? 0.26 : 0.04, 8600, "bandpass", (open ? 0.12 : 0.09) * human, bus, 0.001, 0.8);
  }

  private burst(t: number, d: number, f: number, type: BiquadFilterType, v: number, bus: GainNode, attack = 0, q = 1) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const flt = c.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = f;
    flt.Q.value = q;
    const g = c.createGain();
    if (attack > 0) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + attack);
    } else {
      g.gain.setValueAtTime(v, t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + d);
    src.connect(flt).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + d + 0.02);
  }

  /** An upright bass, plucked: the string speaks bright, then rounds off and
   * dies away, with the thump of the finger on it. */
  private bass(t: number, f: number, d: number, bus: GainNode) {
    const c = this.ctx!;
    const end = t + Math.max(0.1, d * 0.95);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.5, t + 0.005);
    amp.gain.setTargetAtTime(0.14, t + 0.01, 0.2);
    amp.gain.setTargetAtTime(0.0001, end, 0.045);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(1600, t);
    lp.frequency.setTargetAtTime(360, t + 0.005, 0.06);
    for (const [type, lvl] of [
      ["triangle", 0.75],
      ["sine", 0.7],
      ["sawtooth", 0.1],
    ] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      // The string is pulled a hair sharp and settles.
      o.detune.setValueAtTime(14, t);
      o.detune.setTargetAtTime(0, t, 0.025);
      const og = c.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(end + 0.3);
    }
    lp.connect(amp).connect(bus);
    this.burst(t, 0.035, 520, "lowpass", 0.2, bus);
  }

  /** An electric piano: two sine waves, one bending the other (FM), struck
   * bright and settling round, with the tine's ping on top and the
   * suitcase tremolo on the way out. */
  private lead(t: number, f: number, d: number, bus: GainNode) {
    const c = this.ctx!;
    const end = t + Math.max(0.08, d * 0.95);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.19, t + 0.005);
    amp.gain.setTargetAtTime(0.075, t + 0.01, 0.5);
    amp.gain.setTargetAtTime(0.0001, end, 0.1);

    const car = c.createOscillator();
    car.frequency.value = f;
    const mod = c.createOscillator();
    mod.frequency.value = f;
    const index = c.createGain();
    // Softer bark up high, where FM turns glassy.
    const k = f * (f > 650 ? 1.1 : 1.9);
    index.gain.setValueAtTime(k, t);
    index.gain.setTargetAtTime(k * 0.16, t + 0.004, 0.22);
    mod.connect(index).connect(car.frequency);

    const tine = c.createOscillator();
    tine.frequency.value = f * 4;
    const tg = c.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(0.05, t + 0.002);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    tine.connect(tg).connect(amp);

    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 4800;
    lp.Q.value = 0.5;
    car.connect(amp);
    amp.connect(lp).connect(this.keys.get(bus) ?? bus);
    for (const o of [car, mod, tine]) {
      o.start(t);
      o.stop(end + 0.7);
    }
  }
}

const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** A gentle tanh curve at unity gain: quiet signals pass untouched, peaks
 * round off instead of clipping. */
function softClip(drive: number) {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / drive;
  }
  return curve;
}

function impulse(c: AudioContext, secs: number, decay: number) {
  const len = Math.floor(c.sampleRate * secs);
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}

export const engine = new Engine();
