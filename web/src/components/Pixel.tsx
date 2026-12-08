// Numbers drawn in the same lamps as the wall, 5 × 7 each.
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};

export function Pixel({ value, size = 3.4 }: { value: number | string; size?: number }) {
  const chars = String(value).split("");
  const gap = size * 1.45;
  const w = chars.length * 6 * gap - gap;
  const h = 7 * gap - gap + size * 2;
  return (
    <svg width={w + size * 2} height={h} viewBox={`0 0 ${w + size * 2} ${h}`} role="img" aria-label={String(value)}>
      {chars.map((ch, ci) =>
        (GLYPHS[ch] ?? GLYPHS["0"]).map((row, y) =>
          row.split("").map((b, x) => (
            <circle
              key={`${ci}-${x}-${y}`}
              cx={size + (ci * 6 + x) * gap}
              cy={size + y * gap}
              r={size / 2}
              fill={b === "1" ? "var(--lamp)" : "var(--lamp-off)"}
            />
          )),
        ),
      )}
    </svg>
  );
}
