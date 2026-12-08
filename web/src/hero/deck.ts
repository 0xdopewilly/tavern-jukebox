import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { inkOn, mix, vinyl } from "../lib/palette";
import { scaleLabel, type Play } from "../lib/tune";

// The deck is a small record changer. The queue waits as a stack of coloured
// records on the left post; when a song's time comes the top record lifts,
// crosses to the platter and the arm drops. Every pose is worked out from
// the on-chain schedule and the clock, so every visitor sees the same moment.

const P = new THREE.Vector3(0.85, 0, 0.18); // platter centre
const Q = new THREE.Vector3(2.32, 0, -0.98); // tonearm pivot
const S = new THREE.Vector3(-1.5, 0, -0.42); // stack post
const R = 0.95; // record radius
const T = 0.026; // record thickness
const PLATTER_TOP = 0.12;
const STACK_BASE = 0.075;
const STACK_GAP = T + 0.016;
const ARM_L = 1.98; // pivot to stylus
const TRANSFER = 3200; // ms the swap takes, ends at the song's start
const LANDED = 700; // ms before the start when the new record is down
const RPM = 33.333;
const MAX_STACK = 8;
const STYLUS = { x: -0.03, z: ARM_L - 0.01 }; // under the head, arm-local

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t: number) => 1 - Math.pow(1 - t, 3);
/** Settles like a spring: overshoots a little, then rests. */
const settle = (t: number) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t));
const phase = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

type Rec = {
  group: THREE.Group;
  disc: THREE.Mesh;
  label: THREE.Mesh;
  mats: THREE.Material[];
  spin: number;
  y: number; // spring state for stack moves
  vy: number;
  x: number;
  vx: number;
  seen: boolean;
};

export type DeckTheme = "night" | "day";

export class Deck {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  private records = new Map<string, Rec>();
  private labels = new Map<string, THREE.CanvasTexture>();
  private grooves: { map: THREE.Texture; aniso: THREE.Texture; rough: THREE.Texture };
  private platter = new THREE.Group();
  private mat!: THREE.Mesh;
  private armYaw = new THREE.Group();
  private armPitch = new THREE.Group();
  private stackRod!: THREE.Mesh;
  private plays: Play[] = [];
  private platterSpeed = 0; // rev per second
  private platterAngle = 0;
  private raf = 0;
  private yawCache = new Map<number, number>();
  private warm = false;
  private catcher: THREE.Mesh;
  private last = performance.now();
  private visible = true;
  private io: IntersectionObserver;
  private ro: ResizeObserver;
  private key: THREE.SpotLight;
  private hemi: THREE.HemisphereLight;
  private fontsReady = false;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;

    this.camera.position.set(0.2, 5.75, 6.15);
    this.camera.lookAt(0.02, 0.05, -0.32);

    this.hemi = new THREE.HemisphereLight(0xffe6c4, 0x2a1a10, 0.55);
    this.scene.add(this.hemi);
    // The pendant lamp over the jukebox.
    this.key = new THREE.SpotLight(0xffd29a, 78, 22, 0.66, 0.75, 1.6);
    this.key.position.set(-1.4, 6.4, 2.2);
    this.key.target.position.set(0.5, 0, -0.1);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.radius = 6;
    this.scene.add(this.key, this.key.target);
    const rim = new THREE.DirectionalLight(0xbfd2ff, 0.5);
    rim.position.set(4, 3, -5);
    this.scene.add(rim);

    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.42 }));
    this.catcher.rotation.x = -Math.PI / 2;
    this.catcher.receiveShadow = true;
    this.scene.add(this.catcher);

    this.grooves = grooveTextures();
    this.buildPlatter();
    this.buildArm();
    this.buildStack();

    this.io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting));
    this.io.observe(canvas);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();

    Promise.all([
      document.fonts.load('44px "Krona One"'),
      document.fonts.load('600 26px "Martian Mono"'),
      document.fonts.load('500 20px "Martian Mono"'),
    ]).then(() => {
      this.fontsReady = true;
      for (const t of this.labels.values()) t.dispose();
      this.labels.clear();
      for (const [k, r] of this.records) {
        const p = this.plays.find((x) => String(x.start) === k);
        if (p) (r.label.material as THREE.MeshStandardMaterial).map = this.labelFor(p);
      }
    });
    this.loop();
  }

  /** Screen position (CSS px inside the canvas) of a spot on the deck. */
  anchor(which: "stack" | "platter"): { x: number; y: number } {
    const v =
      which === "stack"
        ? new THREE.Vector3(S.x, this.stackRod.scale.y + 0.16, S.z)
        : new THREE.Vector3(P.x, PLATTER_TOP, P.z + R);
    v.project(this.camera);
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight };
  }

  setPlays(plays: Play[]) {
    this.plays = [...plays].sort((a, b) => a.start - b.start);
  }

  setTheme(theme: DeckTheme) {
    const night = theme === "night";
    this.key.intensity = night ? 78 : 55;
    this.hemi.intensity = night ? 0.55 : 1.25;
    this.scene.environmentIntensity = night ? 0.42 : 0.75;
    (this.catcher.material as THREE.ShadowMaterial).opacity = night ? 0.42 : 0.22;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.io.disconnect();
    this.ro.disconnect();
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------- build

  private buildPlatter() {
    const metal = new THREE.MeshStandardMaterial({ color: 0x8c857c, metalness: 0.92, roughness: 0.32 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1714, metalness: 0.4, roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.12, 0.1, 96), [metal, dark, dark]);
    base.position.y = 0.05;
    base.castShadow = true;
    base.receiveShadow = true;
    // Strobe dots on the platter rim, a detail real decks carry.
    const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.035, 0.012), metal, 120);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      m.makeRotationY(a).setPosition(Math.sin(a) * 1.118, 0.05, Math.cos(a) * 1.118);
      dots.setMatrixAt(i, m);
    }
    const rubber = new THREE.MeshStandardMaterial({ color: 0x141110, roughness: 0.95 });
    this.mat = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.02, 96), rubber);
    this.mat.position.y = 0.11;
    this.mat.receiveShadow = true;
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.16, 24),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c8, metalness: 1, roughness: 0.18 }),
    );
    spindle.position.y = 0.17;
    spindle.castShadow = true;
    this.platter.add(base, dots, this.mat, spindle);
    this.platter.position.copy(P);
    this.scene.add(this.platter);
  }

  private buildArm() {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e0d6, metalness: 1, roughness: 0.16 });
    const black = new THREE.MeshStandardMaterial({ color: 0x15120f, metalness: 0.3, roughness: 0.55 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.95, roughness: 0.3 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.12, 48), black);
    base.position.set(Q.x, 0.06, Q.z);
    base.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 32), chrome);
    collar.position.set(Q.x, 0.2, Q.z);
    collar.castShadow = true;
    // The rest the arm parks on.
    const rest = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.26, 16), chrome);
    const restAt = this.stylusAt(this.restYaw()).lerp(Q, 0.12);
    rest.position.set(restAt.x, 0.13, restAt.z);
    rest.castShadow = true;
    const restCup = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 24, Math.PI), black);
    restCup.position.set(restAt.x, 0.27, restAt.z);
    restCup.rotation.y = this.restYaw();
    this.scene.add(base, collar, rest, restCup);

    this.armYaw.position.set(Q.x, 0.28, Q.z);
    this.armYaw.add(this.armPitch);
    this.scene.add(this.armYaw);

    // The arm tube: straight from the pivot, then a gentle S toward the head.
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.12),
      new THREE.Vector3(0, 0, 0.5),
      new THREE.Vector3(-0.02, -0.01, 1.2),
      new THREE.Vector3(-0.12, -0.05, 1.7),
      new THREE.Vector3(-0.16, -0.08, ARM_L - 0.16),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.022, 16, false), chrome);
    tube.castShadow = true;
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 32), black);
    weight.rotation.x = Math.PI / 2;
    weight.position.set(0, 0, -0.26);
    weight.castShadow = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.02, 32), brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0, -0.19);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.26), black);
    head.position.set(-0.16, -0.085, ARM_L - 0.04);
    head.rotation.y = 0.32;
    head.castShadow = true;
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.12), new THREE.MeshStandardMaterial({ color: 0xb3342a, roughness: 0.45 }));
    cart.position.set(-0.03, -0.12, ARM_L - 0.01);
    cart.rotation.y = 0.32;
    cart.castShadow = true;
    const lift = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.06, 0.05), chrome);
    lift.position.set(-0.22, -0.06, ARM_L + 0.04);
    lift.rotation.y = 0.32;
    this.armPitch.add(tube, weight, ring, head, cart, lift);
    // Line the stylus up with ARM_L along +Z after the head offset.
    this.armPitch.rotation.order = "YXZ";
    this.armYaw.rotation.y = this.restYaw();
  }

  private buildStack() {
    const black = new THREE.MeshStandardMaterial({ color: 0x16120f, metalness: 0.3, roughness: 0.6 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e0d6, metalness: 1, roughness: 0.18 });
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 48), black);
    foot.position.set(S.x, 0.03, S.z);
    foot.castShadow = true;
    foot.receiveShadow = true;
    this.stackRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 16), chrome);
    this.stackRod.position.set(S.x, 0.5, S.z);
    this.stackRod.castShadow = true;
    this.scene.add(foot, this.stackRod);
  }

  // ---------------------------------------------------------------- arm maths

  /** Where the stylus sits for a given arm yaw (it hangs under the head). */
  private stylusAt(yaw: number) {
    const ox = STYLUS.x;
    const oz = STYLUS.z;
    return new THREE.Vector3(
      Q.x + ox * Math.cos(yaw) + oz * Math.sin(yaw),
      0,
      Q.z - ox * Math.sin(yaw) + oz * Math.cos(yaw),
    );
  }

  /** The yaw that puts the stylus `r` from the platter centre. Pointing at
   * the spindle is the innermost reach; turning toward the viewer moves the
   * stylus out to the edge and on to the rest. */
  private yawFor(r: number) {
    const cached = this.yawCache.get(r);
    if (cached !== undefined) return cached;
    let lo = Math.atan2(P.x - Q.x, P.z - Q.z);
    let hi = lo + 1.4;
    const f = (y: number) => this.stylusAt(y).distanceTo(P) - r;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) hi = mid;
      else lo = mid;
    }
    const y = (lo + hi) / 2;
    if (this.yawCache.size < 4096) this.yawCache.set(r, y);
    return y;
  }

  private restYaw() {
    return this.yawFor(R + 0.4);
  }

  // ---------------------------------------------------------------- records

  private labelFor(p: Play): THREE.CanvasTexture {
    const id = `${p.song}:${this.fontsReady ? 1 : 0}`;
    const hit = this.labels.get(id);
    if (hit) return hit;
    const tex = new THREE.CanvasTexture(drawLabel(p));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.labels.set(id, tex);
    return tex;
  }

  private record(p: Play): Rec {
    const k = String(p.start);
    let r = this.records.get(k);
    if (r) return r;
    const color = new THREE.Color(vinyl(p.tune.keyIndex));
    const top = new THREE.MeshPhysicalMaterial({
      color,
      map: this.grooves.map,
      roughnessMap: this.grooves.rough,
      roughness: 0.36,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      anisotropy: 0.85,
      anisotropyMap: this.grooves.aniso,
      sheen: 0.4,
      sheenColor: new THREE.Color(mix(vinyl(p.tune.keyIndex), "#ffffff", 0.4)),
      transparent: true,
    });
    const edge = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.55), roughness: 0.4, transparent: true });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, T, 128, 1), [edge, top, top]);
    disc.castShadow = true;
    disc.receiveShadow = true;
    const labelMat = new THREE.MeshStandardMaterial({ map: this.labelFor(p), roughness: 0.75, transparent: true });
    const label = new THREE.Mesh(new THREE.CircleGeometry(0.34, 96), labelMat);
    label.rotation.x = -Math.PI / 2;
    label.position.y = T / 2 + 0.0015;
    label.receiveShadow = true;
    const group = new THREE.Group();
    group.add(disc, label);
    this.scene.add(group);
    r = { group, disc, label, mats: [top, edge, labelMat], spin: Math.random() * 6, y: 0, vy: 0, x: 0, vx: 0, seen: false };
    this.records.set(k, r);
    return r;
  }

  private drop(k: string) {
    const r = this.records.get(k);
    if (!r) return;
    this.scene.remove(r.group);
    r.disc.geometry.dispose();
    r.label.geometry.dispose();
    r.mats.forEach((m) => m.dispose());
    this.records.delete(k);
  }

  private fade(r: Rec, a: number) {
    for (const m of r.mats) {
      m.opacity = a;
      m.depthWrite = a > 0.98;
    }
    r.disc.castShadow = a > 0.5;
  }

  // ---------------------------------------------------------------- frame

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const nowP = performance.now();
    const dt = Math.min(0.05, (nowP - this.last) / 1000);
    this.last = nowP;
    if (!this.visible || document.hidden) return;
    this.pose(Date.now(), dt);
    this.renderer.render(this.scene, this.camera);
  };

  private pose(t: number, dt: number) {
    const plays = this.plays;
    // The record on the platter: the latest one that has landed.
    let onIdx = -1;
    for (let i = 0; i < plays.length; i++) if (plays[i].start - LANDED <= t) onIdx = i;
    const on = onIdx >= 0 ? plays[onIdx] : null;
    const next = plays[onIdx + 1] ?? null;
    const moving = next && t >= next.start - TRANSFER ? next : null;
    const waiting = plays.slice(onIdx + 1 + (moving ? 1 : 0)).slice(0, MAX_STACK);
    const leaving = moving && on ? on : null;
    const used = new Set<string>();

    // Platter speed: running while a record plays or is about to.
    const playing = on && t >= on.start - 600 && t < on.end + 900 && !leaving;
    const target = playing ? RPM / 60 : 0;
    const k = target > this.platterSpeed ? 1.6 : 0.9;
    this.platterSpeed += (target - this.platterSpeed) * (1 - Math.exp(-k * dt * 2.2));
    if (this.reduced) this.platterSpeed = target * 0.25;
    const turn = this.platterSpeed * dt * Math.PI * 2;
    this.platterAngle += turn;
    this.platter.rotation.y = -this.platterAngle;

    // Leaving record: lifts, slides toward the viewer and fades out.
    if (leaving && moving) {
      const r = this.record(leaving);
      used.add(String(leaving.start));
      const u = phase(t, moving.start - TRANSFER, moving.start - TRANSFER + 900);
      r.spin += turn * (1 - u);
      // Played records slip off the front of the deck, toward tonight's strip.
      r.group.position.set(P.x + 0.5 * ease(u), PLATTER_TOP + T / 2 + 0.22 * out(u), P.z + 1.1 * ease(u));
      r.group.rotation.set(0.18 * ease(u), -r.spin, -0.1 * ease(u));
      this.fade(r, 1 - phase(t, moving.start - TRANSFER + 150, moving.start - TRANSFER + 750));
    } else if (on) {
      const r = this.record(on);
      used.add(String(on.start));
      r.spin += turn;
      r.group.position.set(P.x, PLATTER_TOP + T / 2, P.z);
      r.group.rotation.set(0, -r.spin, 0);
      this.fade(r, 1);
    }

    // Moving record: lifts off the stack, crosses, lands on the platter.
    if (moving) {
      const r = this.record(moving);
      used.add(String(moving.start));
      const t0 = moving.start - TRANSFER;
      const up = phase(t, t0 + 200, t0 + 900);
      const go = phase(t, t0 + 800, t0 + 2000);
      const down = phase(t, t0 + 1900, t0 + 2500);
      const from = new THREE.Vector3(S.x, STACK_BASE + T / 2 + (waiting.length + 0) * STACK_GAP, S.z);
      const x = lerp(from.x, P.x, ease(go));
      const z = lerp(from.z, P.z, ease(go));
      const hover = 0.62 + Math.sin(Math.PI * go) * 0.35;
      const yLift = lerp(from.y, from.y + hover, out(up));
      const y = down > 0 ? lerp(PLATTER_TOP + T / 2 + hover * 0.6, PLATTER_TOP + T / 2, settle(down)) : go > 0 ? lerp(yLift, PLATTER_TOP + T / 2 + hover * 0.6, ease(go)) : yLift;
      r.spin += dt * 0.5 * Math.sin(Math.PI * go);
      r.group.position.set(x, y, z);
      r.group.rotation.set(Math.sin(Math.PI * go) * 0.08, -r.spin, -Math.sin(Math.PI * go) * 0.05);
      this.fade(r, 1);
    }

    // The stack: next up on top. New coins slide in underneath.
    waiting.forEach((p, i) => {
      const r = this.record(p);
      used.add(String(p.start));
      const want = STACK_BASE + T / 2 + (waiting.length - 1 - i) * STACK_GAP;
      if (!r.seen) {
        r.seen = true;
        r.y = want;
        // A freshly paid record slides in under the stack.
        r.x = this.warm && i === waiting.length - 1 ? -1.8 : 0;
      }
      // Critically damped springs, so stack moves land with weight.
      const w = 14;
      r.vy += (-(r.y - want) * w * w - 2 * w * r.vy) * dt;
      r.y += r.vy * dt;
      r.vx += (-r.x * 90 - 2 * Math.sqrt(90) * r.vx) * dt;
      r.x += r.vx * dt;
      r.group.position.set(S.x + r.x, r.y, S.z);
      r.group.rotation.set(0, -r.spin, 0);
      this.fade(r, 1);
    });
    this.warm = true;
    const top = STACK_BASE + Math.max(waiting.length, 1) * STACK_GAP + 0.42;
    this.stackRod.scale.y = top;
    this.stackRod.position.y = top / 2;

    for (const k of [...this.records.keys()]) if (!used.has(k)) this.drop(k);

    // The arm: rest, swing in, drop the needle, ride the groove, lift, return.
    let yaw = this.restYaw();
    let lift = 1;
    if (on && !leaving) {
      const startIn = on.start - 900;
      if (t < startIn) {
        yaw = this.restYaw();
      } else if (t < on.start) {
        const u = phase(t, startIn, on.start - 250);
        yaw = lerp(this.restYaw(), this.yawFor(R - 0.06), ease(u));
        lift = 1 - settle(phase(t, on.start - 300, on.start));
      } else if (t < on.end) {
        const prog = clamp((t - on.start) / (on.end - on.start));
        yaw = this.yawFor(lerp(R - 0.06, 0.42, prog));
        lift = 0;
      } else {
        const u = phase(t, on.end, on.end + 400);
        const back = phase(t, on.end + 300, on.end + 1500);
        lift = out(u);
        yaw = lerp(this.yawFor(0.42), this.restYaw(), ease(back));
      }
    }
    this.armYaw.rotation.y = yaw;
    // Lowered, the stylus meets the record; lifted, the arm tilts up.
    const ride = lift === 0 && !this.reduced ? Math.sin(t / 37) * 0.0015 : 0;
    this.armPitch.rotation.x = -0.008 - lift * 0.065 + ride;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit the deck's width (stack post to tonearm) whatever the shape.
    const half = Math.atan(2.85 / 8.2);
    this.camera.fov = Math.max(24, (2 * Math.atan(Math.tan(half) / (w / h)) * 180) / Math.PI);
    this.camera.updateProjectionMatrix();
  }
}

// ---------------------------------------------------------------- textures

function grooveTextures() {
  const n = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const rough = document.createElement("canvas");
  rough.width = rough.height = n;
  const gr = rough.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, n, n);
  gr.fillStyle = "#777";
  gr.fillRect(0, 0, n, n);
  const cx = n / 2;
  const labelR = (0.36 / R) * cx;
  // Grooves: fine rings with tracks separated by smooth bands.
  for (let r = labelR + 6; r < cx - 4; r += 1.3) {
    const band = (r - labelR) / (cx - labelR);
    const gap = [0.18, 0.39, 0.6, 0.79].some((b) => Math.abs(band - b) < 0.012);
    const v = gap ? 250 : 168 + Math.random() * 62;
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cx, r, 0, Math.PI * 2);
    g.stroke();
    const rv = gap ? 40 : 120 + Math.random() * 60;
    gr.strokeStyle = `rgb(${rv},${rv},${rv})`;
    gr.beginPath();
    gr.arc(cx, cx, r, 0, Math.PI * 2);
    gr.stroke();
  }
  // Anisotropy runs along the grooves: a tangent direction per pixel.
  const a = document.createElement("canvas");
  a.width = a.height = 256;
  const ga = a.getContext("2d")!;
  const img = ga.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = x - 127.5;
      const dy = 127.5 - y;
      const l = Math.hypot(dx, dy) || 1;
      const i = (y * 256 + x) * 4;
      img.data[i] = Math.round((-dy / l) * 127.5 + 127.5);
      img.data[i + 1] = Math.round((dx / l) * 127.5 + 127.5);
      img.data[i + 2] = l / 128 > 0.38 ? 255 : 0;
      img.data[i + 3] = 255;
    }
  }
  ga.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const aniso = new THREE.CanvasTexture(a);
  aniso.colorSpace = THREE.NoColorSpace;
  const roughT = new THREE.CanvasTexture(rough);
  roughT.colorSpace = THREE.NoColorSpace;
  return { map, aniso, rough: roughT };
}

function drawLabel(p: Play): HTMLCanvasElement {
  const n = 512;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const col = vinyl(p.tune.keyIndex);
  const paper = "#efe2c8";
  const ink = mix(col, "#1a120c", 0.35);
  g.fillStyle = paper;
  g.beginPath();
  g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  g.fill();
  // A coloured band across the top, like a pressing plant's house label.
  g.save();
  g.beginPath();
  g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = col;
  g.fillRect(0, 0, n, n * 0.34);
  g.restore();
  g.fillStyle = inkOn(col);
  g.font = '600 26px "Martian Mono", monospace';
  g.textAlign = "center";
  g.fillText("TAVERN JUKEBOX", n / 2, 92);
  g.font = '500 20px "Martian Mono", monospace';
  g.fillText(`SIDE A · No. ${p.song}`, n / 2, 126);

  g.fillStyle = ink;
  g.font = '44px "Krona One", sans-serif';
  const words = p.title.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const tryL = line ? `${line} ${w}` : w;
    if (g.measureText(tryL).width > n * 0.74 && line) {
      lines.push(line);
      line = w;
    } else line = tryL;
  }
  if (line) lines.push(line);
  const size = lines.length > 2 ? 30 : 38;
  g.font = `${size}px "Krona One", sans-serif`;
  lines.slice(0, 3).forEach((l, i) => g.fillText(l, n / 2, 330 + i * (size + 8) - (lines.length - 1) * 8));
  g.font = '500 21px "Martian Mono", monospace';
  g.fillStyle = mix(ink, paper, 0.25);
  g.fillText(`${p.tune.key} ${scaleLabel(p.tune.scale)} · ${p.tune.bpm} bpm`, n / 2, 446);
  // The spindle hole.
  g.fillStyle = "#0d0a08";
  g.beginPath();
  g.arc(n / 2, n / 2, 13, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = mix(ink, paper, 0.5);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(n / 2, n / 2, n / 2 - 18, 0, Math.PI * 2);
  g.stroke();
  return c;
}
