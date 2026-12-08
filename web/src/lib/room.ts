import { useSyncExternalStore } from "react";
import { NETS, reads, wantedSource, type Net, type Source } from "./chain";
import { demoNow, demoSongs } from "./demo";
import type { Now, Play, Song } from "./tune";

export type RoomState = {
  source: Source;
  note: string | null;
  now: Now | null;
  songs: Song[];
  plays: Play[]; // everything known, oldest first
  loaded: boolean;
};

let state: RoomState = { source: wantedSource(), note: null, now: null, songs: [], plays: [], loaded: false };
const subs = new Set<() => void>();
const set = (s: Partial<RoomState>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};

const ordered = (n: Now): Play[] =>
  [...n.recent.slice().reverse(), ...(n.playing ? [n.playing] : []), ...n.queue].sort((a, b) => a.start - b.start);

let timers: number[] = [];

async function pollChain(net: Net) {
  try {
    const now = await reads.now(net);
    // Keep plays we already knew that have since dropped off the list, so
    // the night strip doesn't lose its past.
    const known = new Map(state.plays.map((p) => [p.start, p]));
    for (const p of ordered(now)) known.set(p.start, p);
    const plays = [...known.values()].sort((a, b) => a.start - b.start).slice(-40);
    set({ now, plays, loaded: true, note: null });
  } catch (e) {
    if (!state.loaded && wantedSource() === "onyx") return fallBack();
    set({ note: `Can't reach the ${NETS[net].label} right now. Retrying.` });
  }
}

async function pollSongs(net: Net) {
  try {
    const { songs } = await reads.songs(net, "new", 0, 50);
    set({ songs });
  } catch {
    /* the next poll tries again */
  }
}

function fallBack() {
  stop();
  set({
    source: "demo",
    note: "Can't reach Onyx right now, so this is the demo room. Everything plays, nothing costs. Reload to try the chain again.",
  });
  runDemo();
}

function runDemo() {
  const tick = () => {
    const now = demoNow();
    set({ now, plays: ordered(now), songs: demoSongs, loaded: true });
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
