import { useSyncExternalStore } from "react";
import { NETS, reads, wantedSource, type Net, type Source } from "./chain";
import { demoNow, demoSongs, housePlays } from "./demo";
import type { FeedEvent, Now, Play, Regular, Song } from "./tune";

export type RoomState = {
  source: Source;
  note: string | null;
  now: Now | null;
  songs: Song[];
  plays: Play[]; // everything known, oldest first
  feed: FeedEvent[]; // the room's log, newest first
  regulars: Regular[]; // who has put the most in
  stats: Stats | null;
  loaded: boolean;
};

type Stats = Awaited<ReturnType<typeof reads.stats>>;

let state: RoomState = {
  source: wantedSource(),
  note: null,
  now: null,
  songs: [],
  plays: [],
  feed: [],
  regulars: [],
  stats: null,
  loaded: false,
};
const subs = new Set<() => void>();
const set = (s: Partial<RoomState>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};

const ordered = (n: Now): Play[] =>
  [...n.recent.slice().reverse(), ...(n.playing ? [n.playing] : []), ...n.queue].sort((a, b) => a.start - b.start);

let timers: number[] = [];
let paid: Play[] = []; // plays someone paid for, as the chain reports them
// Block time of the newest answer, so an answer from a node that's behind
// can't wind the room back.
let lastNow = 0;
// After a failed read the room asks less and less often (up to once a
// minute) until the chain answers again. A rate-limited RPC bans for
// minutes, and every request during the ban only extends it.
let fails = 0;
let quietUntil = 0;
const resting = () => Date.now() < quietUntil;
const failed = () => {
  fails++;
  quietUntil = Date.now() + Math.min(60_000, 1500 * 2 ** fails);
};

const CHANGEOVER = 4000;

/** Paid plays, with the house rotation filling the quiet between them. A
 * house record never starts near a paid one, and stops early to make way
 * when someone drops a coin. */
function withHouse(real: Play[], t = Date.now()): Play[] {
  const out = [...real];
  for (const h of housePlays(t)) {
    if (real.some((r) => h.start >= r.start - CHANGEOVER && h.start < r.end + CHANGEOVER)) continue;
    const next = real.find((r) => r.start > h.start);
    const end = next ? Math.min(h.end, next.start - CHANGEOVER) : h.end;
    // A house record cut to a few seconds would only flash its title on the
    // card; leave the gap to "up next" instead.
    if (end - h.start < 10_000) continue;
    out.push(end === h.end ? h : { ...h, end });
  }
  return out.sort((a, b) => a.start - b.start);
}

async function pollChain(net: Net) {
  if (resting()) return;
  try {
    const now = await reads.now(net);
    fails = 0;
    if (now.now < lastNow) return; // a lagging node; the next poll will do
    lastNow = now.now;
    // Keep plays we already knew that have since dropped off the list, so
    // the night strip doesn't lose its past.
    const known = new Map(paid.map((p) => [p.start, p]));
    for (const p of ordered(now)) known.set(p.start, p);
    paid = [...known.values()].sort((a, b) => a.start - b.start).slice(-40);
    set({
      now,
      plays: withHouse(paid),
      feed: now.feed ?? state.feed,
      loaded: true,
      note: null,
    });
  } catch (e) {
    failed();
    if (!state.loaded && wantedSource() !== "local") return fallBack();
    set({
      plays: withHouse(paid),
      note: `Can't reach the ${NETS[net].label} right now. Retrying.`,
    });
  }
}

async function pollSongs(net: Net) {
  if (resting()) return;
  try {
    const { songs } = await reads.songs(net, "new", 0, 50);
    // Records are never unpressed, so fewer of them means a node that's behind.
    const known = state.songs === demoSongs ? 0 : state.songs.length;
    if (songs.length >= known) set({ songs });
  } catch {
    /* the next poll tries again */
  }
  try {
    const [{ patrons }, stats] = await Promise.all([reads.regulars(net, 8), reads.stats(net)]);
    const was = state.stats;
    if (was && (stats.paidIn < was.paidIn || stats.songs < was.songs)) return; // behind
    set({ regulars: patrons, stats });
  } catch {
    /* the next poll tries again */
  }
}

function fallBack() {
  stop();
  set({
    source: "demo",
    note: `Can't reach ${NETS[wantedSource() as Net].label} right now, so this is the demo room. Everything plays, nothing costs. Reload to try the chain again.`,
  });
  runDemo();
}

function runDemo() {
  const tick = () => {
    const now = demoNow();
    set({
      now,
      plays: ordered(now),
      songs: demoSongs,
      feed: [],
      regulars: [],
      loaded: true,
    });
  };
  tick();
  timers.push(window.setInterval(tick, 1000));
}

function stop() {
  timers.forEach(clearInterval);
  timers = [];
}

export function startRoom() {
  stop();
  const src = wantedSource();
  set({ source: src });
  if (src === "demo") {
    set({ note: "This is the demo room. Everything plays, nothing costs." });
    return runDemo();
  }
  // The house rotation needs only the clock, so the room plays from the
  // first frame; paid plays merge in when the chain answers.
  set({
    plays: withHouse(paid),
    songs: state.songs.length ? state.songs : demoSongs,
  });
  pollChain(src);
  pollSongs(src);
  timers.push(window.setInterval(() => pollChain(src), 3000));
  timers.push(window.setInterval(() => pollSongs(src), 15000));
}

/** Refetch right away, e.g. after a transaction. */
export function refreshRoom() {
  if (state.source === "demo") return;
  pollChain(state.source);
  pollSongs(state.source);
}

export function useRoom(): RoomState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

export const roomNow = () => state;

/** Splits the schedule at time t. */
export function at(plays: Play[], t: number) {
  const playing = plays.find((p) => p.start <= t && t < p.end) ?? null;
  const next = plays.filter((p) => p.start > t);
  const past = plays.filter((p) => p.end <= t);
  return { playing, next, past };
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUV";
/** Jukebox selection code: A1…A0, B1…B0, … */
export function code(id: number): string {
  const i = id - 1;
  const l = LETTERS[Math.floor(i / 10) % LETTERS.length];
  return `${l}${(i % 10) + 1 === 10 ? 0 : (i % 10) + 1}`;
}
