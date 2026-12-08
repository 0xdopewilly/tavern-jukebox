// Every song is pressed in coloured vinyl. The colour comes from its key, so
// a remix in the same key shares its family's colour.
const VINYL = [
  "#d9482b", // C   tomato
  "#1f6f8b", // C#  petrol
  "#e3a72f", // D   mustard
  "#8a2f3f", // D#  oxblood
  "#2f5e9e", // E   cobalt
  "#e57f5b", // F   coral
  "#a0743a", // F#  tobacco
  "#3d7a4f", // G   pine
  "#5b4a8e", // G#  indigo
  "#b84a2a", // A   rust
  "#2a8c8c", // A#  harbour
  "#cf5f86", // B   rose
];

export function vinyl(keyIndex: number, depth = 0): string {
  const base = VINYL[((keyIndex % 12) + 12) % 12];
  return depth > 0 ? mix(base, "#f4e9d8", Math.min(0.12 * depth, 0.36)) : base;
}

export function mix(a: string, b: string, t: number): string {
  const pa = parse(a);
  const pb = parse(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function parse(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Readable ink on a vinyl label. */
export function inkOn(h: string): string {
  const [r, g, b] = parse(h);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#17110c" : "#f7ecdb";
}
