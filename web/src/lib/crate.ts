import { useSyncExternalStore } from "react";

// Your stack: records picked to play, paid for together in one transaction.
// Kept in this browser between visits.

export type Pick = { id: number; title: string; keyIndex: number; depth: number; parentTitle?: string };

export const MAX_PICKS = 10;
const KEY = "tj-stack";

let picks: Pick[] = load();
const subs = new Set<() => void>();

function load(): Pick[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.slice(0, MAX_PICKS) : [];
  } catch {
    return [];
  }
}

function set(next: Pick[]) {
  picks = next;
  localStorage.setItem(KEY, JSON.stringify(picks));
  subs.forEach((f) => f());
}

export const inStack = (id: number) => picks.some((p) => p.id === id);

/** Adds the record, or takes it off if it's already on. False when full. */
export function toggleStack(p: Pick): boolean {
  if (inStack(p.id)) {
    set(picks.filter((x) => x.id !== p.id));
    return true;
  }
  if (picks.length >= MAX_PICKS) return false;
  set([...picks, p]);
  return true;
}

export function removeFromStack(id: number) {
  set(picks.filter((x) => x.id !== id));
}

export function moveInStack(id: number, by: -1 | 1) {
  const i = picks.findIndex((x) => x.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= picks.length) return;
  const next = picks.slice();
  [next[i], next[j]] = [next[j], next[i]];
  set(next);
}

export function clearStack() {
  set([]);
}

export function useStack(): Pick[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => picks,
  );
}
