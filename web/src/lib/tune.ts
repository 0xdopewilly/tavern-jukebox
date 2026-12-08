// Mirrors gno.land/p/nym-jukebox777/tune so the browser plays exactly what
// the chain stores.

export const STEPS = 32;
export const BEATS_PER_LOOP = 8;
export const TRACKS = ["kick", "snare", "hat", "bass", "lead"] as const;
export type TrackName = (typeof TRACKS)[number];

export type Tune = {
  bpm: number;
  key: string;
  keyIndex: number;
  scale: string;
  kick: string;
  snare: string;
  hat: string;
  bass: string;
  lead: string;
  loopMs: number;
  text: string;
};

export type Song = {
  id: number;
  title: string;
  composer: string;
  name: string;
  parent: number;
  root: number;
  depth: number;
  created: number;
  plays: number;
  tips: number;
  revenue: number;
  upstream: number;
  remixes: number;
  bpm: number;
  key: string;
  scale: string;
  tune?: Tune;
  lineage?: Song[];
  children?: Song[];
};

export type Play = {
  /** Free house rotation, played while nobody has paid for a song. */
  house?: boolean;
  song: number;
  patron: string;
  /** The patron's gno.land name, "" when they have none. */
  patronName?: string;
  /** The patron's dedication, "" for none. */
  note?: string;
  start: number;
  end: number;
  title: string;
  composer: string;
  name: string;
  tune: Tune;
};

export type Now = {
  now: number;
  price: number;
  loops: number;
  playing: Play | null;
  queue: Play[];
  recent: Play[];
  /** The room's log, newest first. */
  feed?: FeedEvent[];
};

/** One line of the room's log, as the realm keeps it. */
export type FeedEvent = {
  kind: "play" | "tip" | "press" | "remix" | "claim";
  song: number;
  title?: string;
  key?: number;
  depth?: number;
  who: string;
  name: string;
  amount: number;
  note: string;
  at: number;
};

/** What one address has put in the jukebox. */
export type Regular = {
  address: string;
  name: string;
  played: number;
  tipped: number;
  spent: number;
  last: number;
};

export const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  penta: [0, 2, 4, 7, 9],
  minpenta: [0, 3, 5, 7, 10],
};
export const SCALE_NAMES = Object.keys(SCALES);

export function semitone(scale: string, degree: number): number {
  const iv = SCALES[scale];
  if (!iv || degree < 1) return 0;
  const i = degree - 1;
  return iv[i % iv.length] + 12 * Math.floor(i / iv.length);
}

/** MIDI note of a melodic step, or -1 for a rest or a hold. */
export function midi(t: Tune, track: "bass" | "lead", step: number): number {
  const c = t[track][step];
  if (!c || c < "1" || c > "9") return -1;
  const base = track === "bass" ? 36 : 60;
  return base + t.keyIndex + semitone(t.scale, c.charCodeAt(0) - 48);
}

/** How many steps a note at `step` lasts, counting its holds. */
export function length(t: Tune, track: "bass" | "lead", step: number): number {
  let n = 1;
  while (step + n < STEPS && t[track][step + n] === "-") n++;
  return n;
}

export const stepMs = (bpm: number) => 60000 / bpm / 4;
export const loopMs = (bpm: number) => (BEATS_PER_LOOP * 60000) / bpm;

export function scaleLabel(s: string): string {
  if (s === "penta") return "major pentatonic";
  if (s === "minpenta") return "minor pentatonic";
  return s;
}

/** Builds the canonical text the realm stores, from editable parts. */
export function toText(t: Omit<Tune, "loopMs" | "text" | "keyIndex">): string {
  return `bpm=${t.bpm};key=${t.key};scale=${t.scale};kick=${t.kick};snare=${t.snare};hat=${t.hat};bass=${t.bass};lead=${t.lead}`;
}

/** Parses the canonical text (the format the chain returns). */
export function fromText(text: string): Tune {
  const f: Record<string, string> = {};
  for (const part of text.split(/[;\n]/)) {
    const m = part.match(/^\s*(\w+)\s*[=:]\s*(.*)$/);
    if (m) f[m[1].toLowerCase()] = m[2].replace(/[\s|]/g, "");
  }
  const bpm = Number(f.bpm) || 100;
  const key = f.key || "C";
  const pad = (s?: string) => {
    let v = s || "";
    if (v.length === 16) v += v;
    return (v + ".".repeat(STEPS)).slice(0, STEPS);
  };
  const t = {
    bpm,
    key,
    keyIndex: Math.max(0, KEYS.indexOf(key)),
    scale: f.scale || "minor",
    kick: pad(f.kick),
    snare: pad(f.snare),
    hat: pad(f.hat),
    bass: pad(f.bass),
    lead: pad(f.lead),
  };
  return { ...t, loopMs: loopMs(bpm), text: toText(t) };
}

// The house band: the demo room's records and the seed songs on chain.
export const HOUSE = "g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat";
export const isHouse = (a: string) => a.endsWith("demo") || a === HOUSE;
export const short = (a: string) => (a.length > 12 ? `${a.slice(0, 5)}…${a.slice(-4)}` : a);
export const who = (name: string, addr: string) => (isHouse(addr) ? "the house band" : name ? `@${name}` : short(addr));
export const gnot = (ugnot: number) => {
  const v = ugnot / 1_000_000;
  return v === 0
    ? "0"
    : v >= 100
      ? v.toFixed(0)
      : v >= 1
        ? v.toFixed(2).replace(/\.?0+$/, "")
        : v.toFixed(3).replace(/\.?0+$/, "");
};
