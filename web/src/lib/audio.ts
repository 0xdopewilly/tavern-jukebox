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
    const one: Tune = { ...t, kick: ".".repeat(STEPS), snare: ".".repeat(STEPS), hat: ".".repeat(STEPS), bass: ".".repeat(STEPS), lead: ".".repeat(STEPS) };
    one[track] = t[track];
    this.note(one, s, when, step, this.tap);
    if (!this.on && !this.previewing) {
      clearTimeout(this.quiet);
      this.quiet = window.setTimeout(() => !this.on && !this.previewing && this.out.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.2), 2500);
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
    this.out.connect(comp).connect(this.analyser).connect(c.destination);

    this.room = c.createGain();
    this.preview = c.createGain();
    this.preview.gain.value = 0;
    this.tap = c.createGain();
    this.tap.gain.value = 0.9;
    // The tavern: a short, warm room.
    this.verb = c.createConvolver();
    this.verb.buffer = impulse(c, 1.6, 2.6);
    const wet = c.createGain();
    wet.gain.value = 0.16;
    const tone = c.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 5200;
    for (const g of [this.room, this.preview, this.tap]) {
      g.connect(tone);
      g.connect(this.verb);
    }
    tone.connect(this.out);
    this.verb.connect(wet).connect(this.out);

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

  private kick(t: number, v: number, bus: GainNode) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.45);
    // A felt beater click on top.
    this.burst(t, 0.012, 1800, "bandpass", v * 0.25, bus);
  }

  private snare(t: number, v: number, bus: GainNode) {
    this.burst(t, 0.2, 1700, "highpass", v, bus);
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    g.gain.setValueAtTime(v * 0.6, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.12);
  }

  private hat(t: number, open: boolean, bus: GainNode) {
    this.burst(t, open ? 0.22 : 0.045, 8000, "highpass", open ? 0.2 : 0.16, bus);
  }

  private burst(t: number, d: number, f: number, type: BiquadFilterType, v: number, bus: GainNode) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const flt = c.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(flt).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + d + 0.02);
  }

  private bass(t: number, f: number, d: number, bus: GainNode) {
    const c = this.ctx!;
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + Math.min(d, 0.3));
    const end = t + d * 0.96;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.34, t + 0.01);
    g.gain.setTargetAtTime(0.22, t + 0.05, 0.1);
    g.gain.setTargetAtTime(0.0001, end, 0.03);
    for (const det of [-6, 6]) {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(end + 0.2);
    }
    const sub = c.createOscillator();
    sub.type = "sine";
    sub.frequency.value = f / 2;
    const sg = c.createGain();
    sg.gain.value = 0.5;
    sub.connect(sg).connect(g);
    sub.start(t);
    sub.stop(end + 0.2);
    lp.connect(g).connect(bus);
  }

  private lead(t: number, f: number, d: number, bus: GainNode) {
    const c = this.ctx!;
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(1400, t + 0.25);
    const end = t + d * 0.92;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
    g.gain.setTargetAtTime(0.11, t + 0.04, 0.12);
    g.gain.setTargetAtTime(0.0001, end, 0.05);
    const vib = c.createOscillator();
    const vg = c.createGain();
    vib.frequency.value = 5.2;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.35, d));
    vib.connect(vg);
    for (const [type, det, lvl] of [
      ["square", -4, 0.5],
      ["triangle", 5, 0.9],
    ] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = det;
      vg.connect(o.frequency);
      const og = c.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(end + 0.3);
    }
    vib.start(t);
    vib.stop(end + 0.3);
    lp.connect(g).connect(bus);
  }
}

const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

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
