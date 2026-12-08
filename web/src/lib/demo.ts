import { HOUSE as HOUSE_ADDR, fromText, type Now, type Play, type Song } from "./tune";

// The demo room plays the house records on a schedule worked out from the
// wall clock, so two people in demo mode still hear the same bar.

const HOUSE: { title: string; parent: number; text: string }[] = [
  {
    title: "Last Orders",
    parent: 0,
    text: "bpm=96;key=A;scale=minor;kick=x.....x...x.....x.....x...x.....;snare=....x.......x.......x.......x...;hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;bass=1-----1-4---5---1-----1-4---5---;lead=5-3-1---3-5-6-5-8-6-5-3-2---1---",
  },
  {
    title: "Gnome Shuffle",
    parent: 0,
    text: "bpm=124;key=G;scale=penta;kick=x...x...x...x...x...x...x...x...;snare=....x.......x.......x.......x...;hat=..x...x...x...xx..x...x...x...xx;bass=1.1.5.5.6.6.5.4.1.1.5.5.6.6.5.4.;lead=1-2-3-5-6---5-3-2-1-2-3-1-------",
  },
  {
    title: "Last Orders (Closing Time)",
    parent: 1,
    text: "bpm=104;key=A;scale=minor;kick=x...x...x...x...x...x...x...x...;snare=....x.......x..x....x.......x..x;hat=xxx.xxx.xxx.xxx.xxx.xxx.xxx.xxx.;bass=1-1-1---4-4-5-5-1-1-1---4-4-5-5-;lead=5-3-1---3-5-6-5-8-6-5-3-2---1---",
  },
  {
    title: "Cellar Door",
    parent: 0,
    text: "bpm=84;key=D;scale=dorian;kick=x.......x.x.....x.......x.x.....;snare=....X.......X.......X.......X...;hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;bass=1---1---3---4---1---1---3---4---;lead=........5-6-7-5-4---3---2---1---",
  },
  {
    title: "Copper Kettle",
    parent: 0,
    text: "bpm=110;key=E;scale=minpenta;kick=x.....x.x.......x.....x.x.......;snare=....x.......x.......x.......x.x.;hat=..x...x...x...x...x...x...x...x.;bass=1-..1-..3-..4-5-1-..1-..5-4-3-2-;lead=6---5-3-4---3-1-3-4-5---6-8-6---",
  },
  {
    title: "Lamp Oil",
    parent: 0,
    text: "bpm=92;key=F;scale=major;kick=x.......x.x.....x.......x.x.....;snare=....x.......x.......x.......x...;hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;bass=1---5---6---4---1---5---4---5---;lead=5---3-4-5-6-5---4-3-2---3-2-1---",
  },
  {
    title: "Harbour Lights",
    parent: 0,
    text: "bpm=118;key=A#;scale=dorian;kick=x...x...x...x...x...x...x...x...;snare=....x.......x.......x.......x.xx;hat=..x...x...x...x...x...x...x...x.;bass=1.1.1.1.4.4.5.5.1.1.1.1.6.6.5.5.;lead=8-7-5---8-7-5-3-4---3---2-3-1---",
  },
];

const ORDER = [3, 1, 2, 4, 0, 5, 6];
const LOOPS = 8;
const CHANGEOVER = 4000;

export const demoSongs: Song[] = HOUSE.map((h, i) => {
  const tune = fromText(h.text);
  const parent = h.parent;
  return {
    id: i + 1,
    title: h.title,
    composer: HOUSE_ADDR,
    name: "",
    parent,
    root: parent || i + 1,
    depth: parent ? 1 : 0,
    created: 0,
    plays: 0,
    tips: 0,
    revenue: 0,
    upstream: 0,
    remixes: HOUSE.filter((x) => x.parent === i + 1).length,
    bpm: tune.bpm,
    key: tune.key,
    scale: tune.scale,
    tune,
  };
});

const slots = ORDER.map((i) => {
  const s = demoSongs[i];
  return { song: s, len: s.tune!.loopMs * LOOPS };
});
const CYCLE = slots.reduce((a, s) => a + s.len + CHANGEOVER, 0);

function playAt(slot: (typeof slots)[number], start: number): Play {
  return {
    house: true,
    song: slot.song.id,
    patron: "",
    start,
    end: start + slot.len,
    title: slot.song.title,
    composer: slot.song.composer,
    name: "",
    tune: slot.song.tune!,
  };
}

/** The house rotation around time `t`: the previous, current and next
 * cycle, back to back. Worked out from the clock alone, so every listener
 * gets the same one. */
export function housePlays(t = Date.now()): Play[] {
  const cycleStart = t - (t % CYCLE);
  const plays: Play[] = [];
  for (let c = -1; c <= 1; c++) {
    let at = cycleStart + c * CYCLE;
    for (const s of slots) {
      at += CHANGEOVER;
      plays.push(playAt(s, at));
      at += s.len;
    }
  }
  return plays;
}

/** The demo schedule around time `t`. */
export function demoNow(t = Date.now()): Now {
  const plays = housePlays(t);
  const playing = plays.find((p) => p.start <= t && t < p.end) ?? null;
  const queue = plays.filter((p) => p.start > t).slice(0, 5);
  const recent = plays.filter((p) => p.end <= t).slice(-8).reverse();
  return { now: t, price: 1_000_000, loops: LOOPS, playing, queue, recent };
}
