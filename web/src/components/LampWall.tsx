import { useEffect, useMemo, useRef } from "react";
import { at, useRoom } from "../lib/room";
import { length, midi, STEPS, stepMs, type Play, type Tune } from "../lib/tune";
import { useTicker } from "./Hero";

const DRUMS = ["kick", "snare", "hat"] as const;
const MELODY = ["bass", "lead"] as const;

type Cell = { el: HTMLSpanElement | null; from: number; to: number };

/** The song on the platter as a wall of lamps. Each lamp lights the moment
 * the room hears it. */
export function LampWall() {
  const room = useRoom();
  const t = useTicker(500);
  const { playing, next, past } = at(room.plays, t);
  const play: Play | null = playing ?? next[0] ?? past[past.length - 1] ?? null;

  return (
    <section className="section" id="wall">
      <div className="section-head">
        <h2>The lamp wall</h2>
        <p>
          Every lamp is one step of the record on the platter. Two bars, thirty-two steps, five parts. They light as the room
          hears them, so you can watch the song you're listening to.
        </p>
      </div>
      {play ? <Wall key={play.start} play={play} /> : <div className="wall-quiet">The wall goes dark when the room is quiet.</div>}
    </section>
  );
}

function Wall({ play }: { play: Play }) {
  const tune = play.tune;
  const head = useRef<HTMLDivElement>(null);
  const cells = useRef<Record<string, Cell[]>>({});
  const lit = useRef(new Set<HTMLSpanElement>());

  const notes = useMemo(() => layout(tune), [tune]);

  useEffect(() => {
    let raf = 0;
    const on = lit.current;
    const sm = stepMs(tune.bpm);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = Date.now();
      const live = now >= play.start && now < play.end;
      if (head.current) head.current.style.opacity = live ? "0.85" : "0";
      if (!live) {
        on.forEach((el) => (el.style.opacity = "0"));
        on.clear();
        return;
      }
      const pos = ((now - play.start) / sm) % STEPS;
      const step = Math.floor(pos);
      if (head.current) head.current.style.left = `${(pos / STEPS) * 100}%`;
      const keep = new Set<HTMLSpanElement>();
      for (const list of Object.values(cells.current)) {
        for (const c of list) {
          if (!c) continue;
          if (step >= c.from && step < c.to) {
            // Bright on the hit, settling to a glow while the note holds.
            const since = pos - c.from;
            const v = c.to - c.from > 1 ? Math.max(0.55, 1 - since * 0.18) : Math.max(0, 1 - (pos - step) * 0.9);
            if (c.el) {
              c.el.style.opacity = v.toFixed(3);
              keep.add(c.el);
            }
          }
        }
      }
      on.forEach((el) => {
        if (!keep.has(el)) el.style.opacity = "0";
      });
      on.clear();
      keep.forEach((el) => on.add(el));
    };
    frame();
    return () => cancelAnimationFrame(raf);
    // The schedule object is rebuilt on every poll; only its times matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play.start, play.end, tune.text]);

  const reg = (track: string, i: number, from: number, to: number) => (el: HTMLSpanElement | null) => {
    (cells.current[track] ||= [])[i] = { el, from, to };
  };

  return (
    <div className="wall-wrap">
    <div className="head-layer">
      <div className="head" ref={head} />
    </div>
    <div className="wall">
      <span />
      <div className="wall-beats">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i}>{i === 0 ? <>bar&nbsp;1</> : i === 4 ? <>bar&nbsp;2</> : (i % 4) + 1}</span>
        ))}
      </div>
      {DRUMS.map((tr) => (
        <Row key={tr} label={tr}>
          {tune[tr].split("").map((c, i) => (
            <span key={i} className={`lamp ${c !== "." ? "hit" : ""} ${c === "X" ? "acc" : ""}`}>
              {c !== "." && <span className="glow" ref={reg(tr, i, i, i + 1)} />}
            </span>
          ))}
        </Row>
      ))}
      {MELODY.map((tr) => (
        <Row key={tr} label={tr} tall>
          {notes[tr].map((n, i) => (
            <span key={i}>
              {n.len > 1 && (
                <span
                  className="hold"
                  style={{ left: `${((n.step + 0.5) / STEPS) * 100}%`, width: `${((n.len - 1) / STEPS) * 100}%`, top: `${n.y}%` }}
                />
              )}
              <span className="note" style={{ left: `${((n.step + 0.5) / STEPS) * 100}%`, top: `${n.y}%` }}>
                <span className="glow" ref={reg(tr, i, n.step, n.step + n.len)} />
              </span>
            </span>
          ))}
        </Row>
      ))}
    </div>
    </div>
  );
}

function Row({ label, tall, children }: { label: string; tall?: boolean; children: React.ReactNode }) {
  return (
    <>
      <span className="wall-label">{label}</span>
      <div className={`wall-row ${tall ? "tall" : ""}`}>{children}</div>
    </>
  );
}

function layout(t: Tune) {
  const out: Record<"bass" | "lead", { step: number; len: number; y: number }[]> = { bass: [], lead: [] };
  for (const tr of MELODY) {
    const ms: number[] = [];
    for (let i = 0; i < STEPS; i++) {
      const m = midi(t, tr, i);
      if (m >= 0) ms.push(m);
    }
    const lo = Math.min(...ms);
    const hi = Math.max(...ms);
    for (let i = 0; i < STEPS; i++) {
      const m = midi(t, tr, i);
      if (m < 0) continue;
      const y = hi === lo ? 50 : 14 + (1 - (m - lo) / (hi - lo)) * 72;
      out[tr].push({ step: i, len: length(t, tr, i), y });
    }
  }
  return out;
}
