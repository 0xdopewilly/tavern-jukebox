import { useEffect, useSyncExternalStore, type ReactNode } from "react";

// One sheet for every transaction, after the faucet hub's request panel: the
// page sinks back, the sheet wipes down into place, and while the chain is
// working a light runs around its edge.

type State = { open: boolean; node: ReactNode; busy: boolean; id: number };
let state: State = { open: false, node: null, busy: false, id: 0 };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  const html = document.documentElement;
  // The page sinks back toward the middle of what's on screen.
  if (s.open && !html.classList.contains("tx-open")) html.style.setProperty("--oy", `${scrollY + innerHeight / 2}px`);
  html.classList.toggle("tx-open", state.open);
  subs.forEach((f) => f());
};

export function openSheet(node: ReactNode) {
  set({ open: true, node, busy: false, id: state.id + 1 });
}

export function closeSheet() {
  if (state.busy) return;
  set({ open: false, busy: false });
}

export function setBusy(busy: boolean) {
  set({ busy });
}

export function useSheet(): State {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

export function Sheet() {
  const s = useSheet();

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeSheet();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  return (
    <>
      <div className={`tx-bg ${s.open ? "on" : ""}`} onClick={closeSheet} aria-hidden />
      <section
        className={`tx-sheet ${s.open ? "on" : ""} ${s.busy ? "busy" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!s.open}
        inert={!s.open}
      >
        <button className="tx-x" onClick={closeSheet} aria-label="Close" disabled={s.busy}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <div className="tx-body" key={s.id}>
          {s.node}
        </div>
      </section>
    </>
  );
}
