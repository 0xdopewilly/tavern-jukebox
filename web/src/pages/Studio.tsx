import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { engine } from "../lib/audio";
import { reads } from "../lib/chain";
import { demoSongs } from "../lib/demo";
import { vinyl } from "../lib/palette";
import { code, useRoom } from "../lib/room";
import { KEYS, SCALE_NAMES, STEPS, fromText, scaleLabel, semitone, toText, type Song, type Tune } from "../lib/tune";
import { openPress } from "../components/actions";
import { Rise } from "../components/motion";
import { Pixel } from "../components/Pixel";

const DRUMS = ["kick", "snare", "hat"] as const;
const MELODY = ["bass", "lead"] as const;
const DEGREES = 9;
type Part = (typeof DRUMS)[number] | (typeof MELODY)[number];

const EMPTY = ".".repeat(STEPS);
const twice = (s: string) => s + s;

const STARTERS: { name: string; kick: string; snare: string; hat: string }[] = [
  { name: "Four on the floor", kick: twice("x...x...x...x..."), snare: twice("....x.......x..."), hat: twice("..x...x...x...x.") },
  { name: "Backbeat", kick: twice("x.......x.x....."), snare: twice("....x.......x..."), hat: twice("x.x.x.x.x.x.x.x.") },
  { name: "Shuffle", kick: twice("x.....x...x....."), snare: twice("....x.......x..x"), hat: twice("x..x.xx..x.xx..x") },
  { name: "Half time", kick: twice("x.........x....."), snare: twice("........X......."), hat: twice("x.x.x.x.x.x.x.x.") },
];

type Draft = { bpm: number; key: string; scale: string; kick: string; snare: string; hat: string; bass: string; lead: string };

const blank = (): Draft => ({
  bpm: 100,
  key: "A",
  scale: "minor",
  kick: STARTERS[1].kick,
  snare: STARTERS[1].snare,
  hat: STARTERS[1].hat,
  bass: twice("1-..1-..4-..5-.."),
  lead: EMPTY,
});

const asTune = (d: Draft): Tune => fromText(toText(d));
const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Fixes holds that no longer follow a note. */
function tidy(m: string) {
  const a = m.split("");
  for (let i = 0; i < a.length; i++) if (a[i] === "-" && (i === 0 || a[i - 1] === ".")) a[i] = ".";
  return a.join("");
}

export function Studio({ remix }: { remix: number | null }) {
  const room = useRoom();
  const [parent, setParent] = useState<Song | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [title, setTitle] = useState("");
  const [ab, setAb] = useState<"theirs" | "yours">("yours");
  const listening = useSyncExternalStore(
    (f) => engine.subscribe(f),
    () => engine.listening,
  );
  const tune = useMemo(() => asTune(draft), [draft]);
  const playing = !!listening;

  // Remixing: start from the parent's exact loop.
  useEffect(() => {
    if (!remix) return;
    let gone = false;
    const load = async () => {
      const s =
        room.source === "demo" ? demoSongs.find((x) => x.id === remix) ?? null : await reads.song(room.source, remix).catch(() => null);
      if (gone || !s?.tune) return;
      setParent(s);
      const { bpm, key, scale, kick, snare, hat, bass, lead } = s.tune;
      setDraft({ bpm, key, scale, kick, snare, hat, bass, lead });
      const t = `${s.title} (remix)`;
      setTitle(bytes(t) <= 48 ? t : "");
    };
    load();
    return () => {
      gone = true;
    };
  }, [remix, room.source]);

  // A song left playing from another page stops here.
  useEffect(() => {
    engine.stopListening();
    return () => engine.stopListening();
  }, []);

  // Edits are heard on the next step.
  useEffect(() => {
    if (engine.listening && ab === "yours") engine.swap(tune);
  }, [tune, ab]);

  const edit = (part: Part, f: (line: string) => string) =>
    setDraft((d) => {
      const v = f(d[part]);
      return { ...d, [part]: part === "bass" || part === "lead" ? tidy(v) : v };
    });

  const silent = [draft.kick, draft.snare, draft.hat, draft.bass, draft.lead].every((t) => /^\.+$/.test(t));
  const dupe = room.songs.find((s) => s.tune?.text === tune.text);
  const same = parent?.tune?.text === tune.text;
  const titleOk = bytes(title.trim()) >= 1 && bytes(title.trim()) <= 48;
  const problem = !titleOk
    ? "Give it a title, up to 48 bytes."
    : silent
      ? "It's silent. Light a few lamps first."
      : same
        ? "A remix has to change something. Move at least one step."
        : dupe
          ? `That exact loop is already selection ${code(dupe.id)}, “${dupe.title}”. Remix it instead, or change a step.`
          : "";

  const toggle = () => {
    if (playing) return engine.stopListening();
    engine.listen(ab === "theirs" && parent?.tune ? parent.tune : tune);
  };

  const pick = (side: "theirs" | "yours") => {
    setAb(side);
    if (!engine.listening) return;
    engine.swap(side === "theirs" && parent?.tune ? parent.tune : tune);
  };

  const color = vinyl(tune.keyIndex);

  return (
    <div className="page studio" style={{ ["--c" as string]: color }}>
      <header className="page-head">
        <p className="mono kicker">{parent ? `Remixing selection ${code(parent.id)}` : "The studio"}</p>
        <Rise as="h1" className="page-title" text={parent ? `Remix “${parent.title}”` : "Write a two-bar loop"} />
        <p className="lede">
          {parent
            ? "You start from their exact loop. Change what you like. Every coin your remix earns sends 20% up to the song it came from."
            : "Five parts, thirty-two steps. Click a lamp to light it, drag to paint, and listen as you go. When it's right, press it into a record."}
        </p>
      </header>

      <section className="desk">
        <aside className="knobs">
          <label className="field">
            <span className="mono">Title</span>
            <input value={title} maxLength={60} placeholder="Name your song" onChange={(e) => setTitle(e.target.value)} />
            <span className={`mono count ${bytes(title) > 48 ? "bad" : ""}`}>{bytes(title)}/48</span>
          </label>

          <div className="field">
            <span className="mono">Key</span>
            <div className="keys">
              {KEYS.map((k, i) => (
                <button
                  key={k}
                  className={k === draft.key ? "on" : ""}
                  style={{ ["--k" as string]: vinyl(i) }}
                  onClick={() => setDraft((d) => ({ ...d, key: k }))}
                  aria-pressed={k === draft.key}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="mono">Scale</span>
            <div className="seg">
              {SCALE_NAMES.map((s) => (
                <button key={s} className={s === draft.scale ? "on" : ""} onClick={() => setDraft((d) => ({ ...d, scale: s }))} aria-pressed={s === draft.scale}>
                  {scaleLabel(s)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="mono">Tempo</span>
            <div className="tempo">
              <Pixel value={draft.bpm} size={4} />
              <span className="mono">bpm</span>
            </div>
            <input
              type="range"
              min={60}
              max={180}
              value={draft.bpm}
              onChange={(e) => setDraft((d) => ({ ...d, bpm: Number(e.target.value) }))}
              aria-label="Tempo in beats per minute"
            />
          </div>

          {!parent && (
            <div className="field">
              <span className="mono">Start from a beat</span>
              <div className="seg wrap">
                {STARTERS.map((s) => (
                  <button key={s.name} onClick={() => setDraft((d) => ({ ...d, kick: s.kick, snare: s.snare, hat: s.hat }))}>
                    {s.name}
                  </button>
                ))}
                <button onClick={() => setDraft((d) => ({ ...d, kick: EMPTY, snare: EMPTY, hat: EMPTY, bass: EMPTY, lead: EMPTY }))}>Clear all</button>
              </div>
            </div>
          )}
        </aside>

        <div className="board">
          <div className="board-bar">
            <button className={`btn ${playing ? "solid" : "brass"} play`} onClick={toggle}>
              {playing ? "Stop" : "Listen"}
            </button>
            {parent && (
              <div className="ab" role="radiogroup" aria-label="Compare with the original">
                <span className="mono">Hear</span>
                <button role="radio" aria-checked={ab === "theirs"} className={ab === "theirs" ? "on" : ""} onClick={() => pick("theirs")}>
                  The original
                </button>
                <button role="radio" aria-checked={ab === "yours"} className={ab === "yours" ? "on" : ""} onClick={() => pick("yours")}>
                  Your remix
                </button>
                <span className="mono hint-s">switches on the beat</span>
              </div>
            )}
          </div>
          <Grid tune={tune} draft={draft} onEdit={edit} active={playing && ab === "yours"} />
        </div>
      </section>

      <section className="press">
        <details className="raw">
          <summary className="mono">What goes on chain</summary>
          <code>{tune.text}</code>
        </details>
        <div className="press-go">
          {problem && <p className="hint">{problem}</p>}
          <button
            className="btn brass big"
            disabled={!!problem}
            onClick={() => openPress({ title: title.trim(), tune, parent: parent ? { id: parent.id, title: parent.title } : undefined })}
          >
            Press it into a record
          </button>
        </div>
      </section>
    </div>
  );
}

/** The editable lamp grid. Drums: click cycles off → on → accent. Melody:
 * click a lamp to set that step's note, drag right to hold it. */
function Grid({ tune, draft, onEdit, active }: { tune: Tune; draft: Draft; onEdit: (p: Part, f: (line: string) => string) => void; active: boolean }) {
  const head = useRef<HTMLDivElement>(null);
  const drag = useRef<{ part: Part; paint?: string; from?: number; last?: number } | null>(null);

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const pos = engine.position();
      if (!head.current) return;
      if (pos < 0 || !active) {
        head.current.style.opacity = "0";
        return;
      }
      head.current.style.opacity = "1";
      head.current.style.left = `${((pos % STEPS) / STEPS) * 100}%`;
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [active]);

  useEffect(() => {
    const up = () => (drag.current = null);
    addEventListener("pointerup", up);
    return () => removeEventListener("pointerup", up);
  }, []);

  const stepAt = (e: React.PointerEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(STEPS - 1, Math.floor(((e.clientX - r.left) / r.width) * STEPS)));
  };

  const drumDown = (part: Part, e: React.PointerEvent<HTMLDivElement>) => {
    const s = stepAt(e, e.currentTarget);
    const cur = draft[part][s];
    const paint = cur === "." ? "x" : cur === "x" ? "X" : ".";
    drag.current = { part, paint, last: s };
    onEdit(part, (line) => set(line, s, paint));
    if (paint !== ".") engine.audition({ ...tune, [part]: set(tune[part], s, paint) }, s, part);
  };

  const drumMove = (part: Part, e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.part !== part || !d.paint) return;
    const s = stepAt(e, e.currentTarget);
    if (s === d.last) return;
    d.last = s;
    const paint = d.paint;
    onEdit(part, (line) => set(line, s, paint));
  };

  const melodyDown = (part: "bass" | "lead", e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const s = stepAt(e, el);
    const r = el.getBoundingClientRect();
    const deg = Math.max(1, Math.min(DEGREES, DEGREES - Math.floor(((e.clientY - r.top) / r.height) * DEGREES)));
    const line = draft[part];
    if (line[s] === String(deg)) {
      // Clicking a note removes it and its holds.
      onEdit(part, (l) => {
        let v = set(l, s, ".");
        for (let i = s + 1; i < STEPS && v[i] === "-"; i++) v = set(v, i, ".");
        return v;
      });
      return;
    }
    drag.current = { part, from: s, last: s };
    onEdit(part, (l) => set(l, s, String(deg)));
    engine.audition({ ...tune, [part]: tidy(set(line, s, String(deg))) }, s, part);
  };

  const melodyMove = (part: "bass" | "lead", e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.part !== part || d.from === undefined) return;
    const s = stepAt(e, e.currentTarget);
    if (s <= d.from || s === d.last) return;
    d.last = s;
    const from = d.from;
    onEdit(part, (l) => {
      let v = l;
      for (let i = from + 1; i <= s; i++) v = set(v, i, "-");
      // Shortening a drag back clears what it held.
      for (let i = s + 1; i < STEPS && v[i] === "-"; i++) v = set(v, i, ".");
      return v;
    });
  };

  return (
    <div className="grid-wrap">
      <div className="grid-head-layer" aria-hidden>
        <div className="grid-head" ref={head} />
      </div>
      <div className="grid-beats">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i}>
            {i % 4 === 0 ? (
              <>
                <span className="wide-only">bar </span>
                {i === 0 ? 1 : 2}
              </>
            ) : (
              (i % 4) + 1
            )}
          </span>
        ))}
      </div>
      {DRUMS.map((part) => (
        <div className="g-row" key={part}>
          <span className="g-label mono">{part}</span>
          <div
            className="g-cells"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drumDown(part, e);
            }}
            onPointerMove={(e) => drumMove(part, e)}
          >
            {draft[part].split("").map((c, i) => (
              <span key={i} className={`g-lamp ${c !== "." ? "on" : ""} ${c === "X" ? "acc" : ""} ${i % 4 === 0 ? "beat" : ""}`} />
            ))}
          </div>
        </div>
      ))}
      {MELODY.map((part) => (
        <div className="g-row tall" key={part}>
          <span className="g-label mono">{part}</span>
          <div
            className="g-lane"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              melodyDown(part, e);
            }}
            onPointerMove={(e) => melodyMove(part, e)}
          >
            {Array.from({ length: DEGREES }, (_, r) => (
              <div className="g-deg" key={r}>
                <span className="g-note-name mono">{noteName(tune, part, DEGREES - r)}</span>
              </div>
            ))}
            {draft[part].split("").map((c, i) => {
              if (c < "1" || c > "9") return null;
              let len = 1;
              while (i + len < STEPS && draft[part][i + len] === "-") len++;
              const deg = Number(c);
              return (
                <span
                  key={i}
                  className="g-note"
                  style={{
                    left: `${(i / STEPS) * 100}%`,
                    width: `${(len / STEPS) * 100}%`,
                    top: `${((DEGREES - deg) / DEGREES) * 100}%`,
                    height: `${100 / DEGREES}%`,
                  }}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const set = (s: string, i: number, c: string) => s.slice(0, i) + c + s.slice(i + 1);

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
function noteName(t: Tune, part: "bass" | "lead", degree: number) {
  const base = part === "bass" ? 36 : 60;
  const m = base + t.keyIndex + semitone(t.scale, degree);
  return `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
}
