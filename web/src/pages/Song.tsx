import { useEffect, useState, useSyncExternalStore } from "react";
import { engine } from "../lib/audio";
import { NETS, PKG, reads } from "../lib/chain";
import { demoSongs } from "../lib/demo";
import { inkOn, vinyl } from "../lib/palette";
import { code, useRoom } from "../lib/room";
import { STEPS, gnot, midi, scaleLabel, who, type Song, type Tune } from "../lib/tune";
import { openQueue, openTip } from "../components/actions";
import { inStack, toggleStack, useStack } from "../lib/crate";
import { Wall } from "../components/LampWall";
import { Arrive, Rise, useTilt } from "../components/motion";
import { Pixel } from "../components/Pixel";

type Full = Song & { lineage: Song[]; children: Song[] };

/** A song's own page: its sleeve, its numbers, its family. */
export function SongPage({ id }: { id: number }) {
  const room = useRoom();
  const [song, setSong] = useState<Full | null | undefined>(undefined);
  const [ab, setAb] = useState<"this" | "parent">("this");
  const listening = useSyncExternalStore(
    (f) => engine.subscribe(f),
    () => engine.listening,
  );

  useEffect(() => {
    let gone = false;
    const load = async () => {
      if (room.source === "demo") {
        const s = demoSongs.find((x) => x.id === id);
        if (!s) return setSong(null);
        const lineage: Song[] = [];
        for (let p = s.parent; p; ) {
          const ps = demoSongs.find((x) => x.id === p);
          if (!ps) break;
          lineage.push(ps);
          p = ps.parent;
        }
        return setSong({ ...s, lineage, children: demoSongs.filter((x) => x.parent === s.id) });
      }
      const s = await reads.song(room.source, id).catch(() => undefined);
      if (gone || s === undefined) return;
      setSong(s ? { ...s, lineage: s.lineage ?? [], children: s.children ?? [] } : null);
    };
    load();
    const t = room.source === "demo" ? 0 : window.setInterval(load, 12000);
    return () => {
      gone = true;
      clearInterval(t);
    };
  }, [id, room.source]);

  // The parent's sound, for the A/B switch.
  const parentId = song?.parent ?? 0;
  const [parentTune, setParentTune] = useState<Tune | null>(null);
  useEffect(() => {
    setParentTune(null);
    if (!parentId) return;
    if (room.source === "demo") return setParentTune(demoSongs.find((x) => x.id === parentId)?.tune ?? null);
    reads
      .song(room.source, parentId)
      .then((p) => setParentTune(p?.tune ?? null))
      .catch(() => {});
  }, [parentId, room.source]);

  useEffect(() => () => engine.stopListening(), []);

  if (song === undefined) return <div className="page loading-page"><span className="spinner" /> Finding the record…</div>;
  if (song === null || !song.tune) return <Gone id={id} />;

  const tune = song.tune;
  const color = vinyl(tune.keyIndex, song.depth);
  const parent = song.lineage[0];
  const hearing = listening && (listening.text === tune.text || (parentTune && listening.text === parentTune.text));
  const heardSide = listening && parentTune && listening.text === parentTune.text ? "parent" : "this";

  const toggle = () => {
    if (hearing) return engine.stopListening();
    engine.listen(ab === "parent" && parentTune ? parentTune : tune);
  };
  const pick = (side: "this" | "parent") => {
    setAb(side);
    if (hearing) engine.swap(side === "parent" && parentTune ? parentTune : tune);
  };

  return (
    <div className="page song-page" style={{ ["--c" as string]: color, ["--c-ink" as string]: inkOn(color) }}>
      <a className="back mono" href="/#selections">
        ← All selections
      </a>
      <section className="song-top">
        <Sleeve song={song} tune={tune} spinning={!!hearing} />
        <div className="song-info">
          <p className="mono kicker">
            Selection {code(song.id)}
            {parent ? ` · remix of ${parent.title}` : song.depth === 0 && song.remixes ? " · an original" : ""}
          </p>
          <Rise as="h1" className="page-title" text={song.title} />
          <p className="by">
            by <a href={`/composer/${song.composer}`}>{who(song.name, song.composer)}</a> ·{" "}
            {new Date(song.created).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}
          </p>
          <dl className="specs song-specs">
            <div>
              <dt>Key</dt>
              <dd>
                {tune.key} {scaleLabel(tune.scale)}
              </dd>
            </div>
            <div>
              <dt>Tempo</dt>
              <dd>
                <Pixel value={tune.bpm} />
                <span className="mono">bpm</span>
              </dd>
            </div>
            <div>
              <dt>Played</dt>
              <dd>
                <Pixel value={song.plays} />
                <span className="mono">{song.plays === 1 ? "time" : "times"} for the room</span>
              </dd>
            </div>
            <div>
              <dt>Paid in</dt>
              <dd>
                {gnot(song.revenue)} GNOT
                {song.tips > 0 && <span className="mono"> · {gnot(song.tips)} of it in tips</span>}
              </dd>
            </div>
            {parent && (
              <div>
                <dt>Passed up</dt>
                {/* Every coin that reaches a remix, its own or one passed up
                    from below, sends a fifth of itself on to the parent. */}
                <dd>{gnot(Math.floor(((song.revenue + song.upstream) * 20) / 100))} GNOT to the songs it came from</dd>
              </div>
            )}
            {song.upstream > 0 && (
              <div>
                <dt>From remixes</dt>
                <dd>{gnot(song.upstream)} GNOT from the songs made out of it</dd>
              </div>
            )}
          </dl>

          <div className="actions">
            <button className={`btn ${hearing ? "solid" : "ghost"}`} onClick={toggle}>
              {hearing ? "Stop" : "Listen on your own"}
            </button>
            <button
              className="btn brass coin-btn"
              onClick={() => openQueue({ id: song.id, title: song.title, keyIndex: tune.keyIndex, parentTitle: parent?.title })}
            >
              <span className="slot" aria-hidden />
              Play it for the room · 1 GNOT
            </button>
          </div>
          <div className="actions small">
            <StackLink song={song} keyIndex={tune.keyIndex} parentTitle={parent?.title} />
            <button className="link" onClick={() => openTip({ id: song.id, title: song.title })}>
              Tip the composer
            </button>
            <a className="link" href={`/remix/${song.id}`}>
              Remix it
            </a>
            {room.source !== "demo" && (
              <a className="link" href={`${NETS[room.source].gnoweb}/r/${PKG.replace("gno.land/r/", "")}:song/${song.id}`} target="_blank" rel="noreferrer">
                See it on gnoweb ↗
              </a>
            )}
          </div>

          {parent && parentTune && (
            <div className="ab" role="radiogroup" aria-label="Compare with the song it came from">
              <span className="mono">Hear</span>
              <button role="radio" aria-checked={(hearing ? heardSide : ab) === "parent"} className={(hearing ? heardSide : ab) === "parent" ? "on" : ""} onClick={() => pick("parent")}>
                {parent.title}
              </button>
              <button role="radio" aria-checked={(hearing ? heardSide : ab) === "this"} className={(hearing ? heardSide : ab) === "this" ? "on" : ""} onClick={() => pick("this")}>
                This remix
              </button>
              <span className="mono hint-s">switches on the beat</span>
            </div>
          )}
        </div>
      </section>

      <section className="section tight">
        <div className="section-head">
          <Rise as="h2" text="On the lamps" inView />
          <p>Press listen and the lamps follow you. This is exactly what the chain stores: two bars, thirty-two steps.</p>
        </div>
        <Wall
          tune={hearing && heardSide === "parent" && parentTune ? parentTune : tune}
          pos={() => (engine.listening ? engine.position() : -1)}
        />
        <details className="raw">
          <summary className="mono">The record, as text</summary>
          <code>{tune.text}</code>
        </details>
      </section>

      <PlayedFor id={song.id} />
      <Family song={song} />
    </div>
  );
}

/** What patrons wrote on the coins they dropped for this record, from the
 * room's recent tab. */
function PlayedFor({ id }: { id: number }) {
  const room = useRoom();
  const notes = room.feed.filter((e) => e.song === id && e.note && (e.kind === "play" || e.kind === "tip")).slice(0, 6);
  if (!notes.length) return null;
  return (
    <section className="section tight">
      <div className="section-head">
        <Rise as="h2" text="Played for" inView />
        <p>What people wrote on the coins they dropped for this record lately. It's on chain, like the coins.</p>
      </div>
      <Arrive className="slips">
        {notes.map((e, i) => (
          <figure key={`${e.at}-${e.who}-${i}`} className="slip" style={{ ["--turn" as string]: `${((i * 7) % 5) - 2}deg` }}>
            <blockquote>“{e.note}”</blockquote>
            <figcaption className="mono">
              {e.kind === "tip" ? "with a tip, from" : "from"} <a href={`/composer/${e.who}`}>{who(e.name, e.who)}</a>
            </figcaption>
          </figure>
        ))}
      </Arrive>
    </section>
  );
}

function StackLink({ song, keyIndex, parentTitle }: { song: Song; keyIndex: number; parentTitle?: string }) {
  useStack();
  const on = inStack(song.id);
  return (
    <button
      className="link"
      onClick={() => toggleStack({ id: song.id, title: song.title, keyIndex, depth: song.depth, parentTitle })}
      aria-pressed={on}
    >
      {on ? "On your stack ✓" : "Add to your stack"}
    </button>
  );
}

/** The sleeve: the song's own lamps printed on the cover in its vinyl
 * colour, with the record peeking out. */
function Sleeve({ song, tune, spinning }: { song: Song; tune: Tune; spinning: boolean }) {
  const tilt = useTilt<HTMLDivElement>();
  const rows: { y: number; cells: { x: number; r: number }[] }[] = [];
  (["kick", "snare", "hat"] as const).forEach((tr, ri) => {
    rows.push({
      y: 0.14 + ri * 0.075,
      cells: tune[tr].split("").flatMap((c, i) => (c === "." ? [] : [{ x: i, r: c === "X" ? 1.25 : 1 }])),
    });
  });
  const notes: { x: number; y: number; len: number }[] = [];
  for (const tr of ["bass", "lead"] as const) {
    for (let i = 0; i < STEPS; i++) {
      const m = midi(tune, tr, i);
      if (m < 0) continue;
      let len = 1;
      while (i + len < STEPS && tune[tr][i + len] === "-") len++;
      notes.push({ x: i, y: 0.78 - ((m - 36) / 48) * 0.4, len });
    }
  }
  const W = 320;
  const x = (i: number) => 24 + (i / (STEPS - 1)) * (W - 48);
  return (
    <div className="sleeve-wrap">
      <div className={`record-out ${spinning ? "spin" : ""}`} aria-hidden>
        <span className="record-disc">
          <span className="record-label">{code(song.id)}</span>
        </span>
      </div>
      <div className="sleeve tilt" ref={tilt}>
        <svg viewBox={`0 0 ${W} ${W}`} aria-hidden>
          <rect width={W} height={W} fill="var(--c)" />
          {rows.map((r, ri) =>
            r.cells.map((c) => <circle key={`${ri}-${c.x}`} cx={x(c.x)} cy={r.y * W} r={3.2 * c.r} fill="var(--c-ink)" opacity={0.9} />),
          )}
          {notes.map((n, i) => (
            <rect
              key={i}
              x={x(n.x) - 3}
              y={n.y * W - 3}
              width={Math.max(6, (n.len / (STEPS - 1)) * (W - 48))}
              height={6}
              rx={3}
              fill="var(--c-ink)"
              opacity={0.75}
            />
          ))}
          <text x={24} y={W - 24} className="sleeve-code" fill="var(--c-ink)">
            {code(song.id)}
          </text>
          <text x={W - 24} y={W - 24} textAnchor="end" className="sleeve-meta" fill="var(--c-ink)">
            {tune.key} {tune.scale} · {tune.bpm}
          </text>
        </svg>
        <span className="tilt-light" aria-hidden />
      </div>
      <span className="tilt-shadow" aria-hidden />
    </div>
  );
}

/** Where the song came from and what came of it. A coin on any of these sends
 * 20% one step up the line. */
function Family({ song }: { song: Full }) {
  const line = [...song.lineage].reverse();
  if (!line.length && !song.children.length) {
    return (
      <section className="section tight family">
        <div className="section-head">
          <Rise as="h2" text="The family" inView />
          <p>
            No remixes yet. Whoever makes the first one gets 80% of its coins, and 20% comes back here, to {song.title}, every time it
            plays.
          </p>
        </div>
        <a className="btn brass" href={`/remix/${song.id}`}>
          Make the first remix
        </a>
      </section>
    );
  }
  return (
    <section className="section tight family">
      <div className="section-head">
        <Rise as="h2" text="The family" inView />
        <p>Every coin a remix earns sends 20% up one step, and that song passes 20% of its share up again, all the way to the root.</p>
      </div>
      <Arrive className="tree">
        {line.map((s) => (
          <Node key={s.id} s={s} role="came from" />
        ))}
        <Node s={song} role="this record" here />
        {song.children.length > 0 && (
          <div className="tree-kids">
            {song.children.map((s) => (
              <Node key={s.id} s={s} role="remix" />
            ))}
          </div>
        )}
      </Arrive>
    </section>
  );
}

function Node({ s, role, here }: { s: Song; role: string; here?: boolean }) {
  const ki = Math.max(0, ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].indexOf(s.key));
  const body = (
    <>
      <span className="node-disc" style={{ ["--c" as string]: vinyl(ki, s.depth) }} />
      <span className="node-text">
        <span className="mono">
          {code(s.id)} · {role}
        </span>
        <b>{s.title}</b>
        <span className="node-meta">
          {who(s.name, s.composer)} · {s.plays} play{s.plays === 1 ? "" : "s"}
        </span>
      </span>
    </>
  );
  return here ? (
    <div className="node here">{body}</div>
  ) : (
    <a className="node" href={`/song/${s.id}`}>
      {body}
    </a>
  );
}

function Gone({ id }: { id: number }) {
  return (
    <div className="page gone">
      <p className="mono kicker">Selection {code(id)}</p>
      <Rise as="h1" className="page-title" text="No record in that slot." />
      <p className="lede">Nobody has pressed a song with this number yet. It could be yours.</p>
      <div className="actions">
        <a className="btn brass" href="/studio">
          Write one
        </a>
        <a className="btn ghost" href="/#selections">
          See the selections
        </a>
      </div>
    </div>
  );
}
