import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import type { Deck } from "../hero/deck";
import { engine } from "../lib/audio";
import { vinyl } from "../lib/palette";
import { at, code, roomNow, useRoom } from "../lib/room";
import { scaleLabel, who, type Play } from "../lib/tune";
import { Pixel } from "./Pixel";
import { CoinButton } from "./coin";

export function Hero({ theme }: { theme: "night" | "day" }) {
  const room = useRoom();
  const canvas = useRef<HTMLCanvasElement>(null);
  const deck = useRef<Deck | null>(null);
  const caption = useRef<HTMLDivElement>(null);
  const t = useTicker(250);
  const { playing, next, past } = at(room.plays, t);
  const shown: Play | null = playing ?? next[0] ?? past[past.length - 1] ?? null;
  const waiting = next.length - (playing ? 0 : 1);
  // Hide the stack's caption while a record is in the air.
  const swapping = next.some((p) => p.start - t > 0 && p.start - t < 3400);

  useEffect(() => {
    if (!canvas.current) return;
    let raf = 0;
    let gone = false;
    // three.js loads after the page text, so words paint first.
    import("../hero/deck").then(({ Deck }) => {
      if (gone || !canvas.current) return;
      const d = new Deck(canvas.current);
      deck.current = d;
      d.setPlays(roomNow().plays);
      d.setTheme(document.documentElement.dataset.theme === "day" ? "day" : "night");
      canvas.current.classList.add("ready");
      // Keep the caption pinned above the stack as the camera reframes.
      const pin = () => {
        raf = requestAnimationFrame(pin);
        const a = d.anchor("stack");
        if (caption.current) caption.current.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -100%)`;
      };
      pin();
    });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      deck.current?.dispose();
      deck.current = null;
    };
  }, []);

  useEffect(() => {
    deck.current?.setPlays(room.plays);
    engine.setPlays(room.plays);
  }, [room.plays]);

  useEffect(() => deck.current?.setTheme(theme), [theme]);

  // The room light follows the record on the platter.
  useEffect(() => {
    if (shown) document.body.style.setProperty("--vinyl", vinyl(shown.tune.keyIndex));
  }, [shown?.tune.keyIndex]);

  return (
    <section className="hero" id="jukebox">
      <div className="sheet">
        <p className="intro">
          <b>A jukebox for everyone on gno.land.</b> Drop a coin and the whole room hears your song, bar for bar, at the same
          moment. The coin goes to the people who wrote it.
        </p>
        {shown ? <NowCard play={shown} live={!!playing} t={t} /> : <Quiet />}
      </div>
      <div className="stage">
        <canvas
          ref={canvas}
          aria-label="The jukebox deck: queued records wait on the left post, the playing record turns on the platter"
        />
        <div className="stack-count" ref={caption} style={{ opacity: waiting > 0 && !swapping ? 1 : 0 }}>
          <b>{next[playing ? 0 : 1]?.title ?? ""}</b>
          <span className="mono">{waiting > 1 ? `up next · ${waiting - 1} more after it` : "up next"}</span>
        </div>
      </div>
    </section>
  );
}

function NowCard({ play, live, t }: { play: Play; live: boolean; t: number }) {
  const room = useRoom();
  const loopMs = play.tune.loopMs;
  const loops = room.now?.loops ?? 8;
  const into = Math.max(0, t - play.start);
  const loop = Math.min(loops, Math.floor(into / loopMs) + 1);
  const p = ((into % loopMs) / loopMs) * 100;
  const left = Math.max(0, play.end - t);
  const song = room.songs.find((s) => s.id === play.song);
  const parent = song?.parent ? room.songs.find((s) => s.id === song.parent) : null;
  const startsIn = play.start - t;

  return (
    <div className={`now-card ${live ? "" : "paused"}`}>
      <div className="on-kicker mono">
        <span className="spinner" />
        {live
          ? `${play.house ? "House rotation" : "On the platter"} · ${clock(left)} left`
          : startsIn > 0
            ? `Up next${play.house ? " from the house" : ""} · starts in ${clock(startsIn)}`
            : "Last played"}
      </div>
      <motion.h1
        key={play.start}
        className="title"
        initial={{ clipPath: "inset(0 0 100% 0)", y: 18 }}
        animate={{ clipPath: "inset(0 0 0% 0)", y: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 20 }}
      >
        {play.title}
      </motion.h1>
      <div className="by">
        by <a href={`/composer/${play.composer}`}>{who(play.name, play.composer)}</a> ·{" "}
        <a href={`/song/${play.song}`}>selection {code(play.song)}</a>
      </div>
      {play.note && (
        <motion.p
          key={`d${play.start}`}
          className="now-dedic"
          initial={{ opacity: 0, y: 10, rotate: -2.5 }}
          animate={{ opacity: 1, y: 0, rotate: -1 }}
          transition={{
            type: "spring",
            stiffness: 160,
            damping: 16,
            delay: 0.25,
          }}
        >
          <span className="now-dedic-text">“{play.note}”</span>
          <span className="mono now-dedic-from">
            {live ? "dedicated by" : "from"} <a href={`/composer/${play.patron}`}>{who(play.patronName ?? "", play.patron)}</a>
          </span>
        </motion.p>
      )}
      <dl className="specs">
        <div>
          <dt>Key</dt>
          <dd>
            {play.tune.key} {scaleLabel(play.tune.scale)}
          </dd>
        </div>
        <div>
          <dt>Tempo</dt>
          <dd>
            <Pixel value={play.tune.bpm} />
            <span className="mono">bpm</span>
          </dd>
        </div>
        <div>
          <dt>Loop</dt>
          <dd>
            <span className="loops" aria-label={`Loop ${loop} of ${loops}`}>
              {Array.from({ length: loops }, (_, i) => (
                <i
                  key={i}
                  className={live && i + 1 < loop ? "lit" : live && i + 1 === loop ? "now" : ""}
                  style={{ ["--p" as string]: `${p}%` }}
                />
              ))}
            </span>
            <span className="mono">{live ? `${loop} of ${loops}` : `${loops} loops`}</span>
          </dd>
        </div>
        <div>
          <dt>Paid for by</dt>
          <dd>
            {play.house ? (
              "Nobody yet. The house plays for free until someone does"
            ) : play.patron ? (
              <a href={`/composer/${play.patron}`}>{who(play.patronName ?? "", play.patron)}</a>
            ) : (
              "a patron"
            )}
          </dd>
        </div>
        <div>
          <dt>The coin</dt>
          <dd>
            {parent ? (
              <>80% to the composer, 20% up to “{parent.title}”</>
            ) : song && song.parent ? (
              <>80% to the composer, 20% to the song it came from</>
            ) : (
              <>All of it to the composer</>
            )}
          </dd>
        </div>
      </dl>
      <div className="actions">
        <CoinButton
          id={play.song}
          title={play.title}
          keyIndex={play.tune.keyIndex}
          parentTitle={parent?.title}
          label={play.house ? "Play it for the room" : "Play it again"}
        />
        <a className="btn ghost" href="/#selections">
          Pick another record
        </a>
      </div>
      {play.house && (
        <p className="hint">Drop a coin on any record and it takes over from the house a few seconds later, for everyone here.</p>
      )}
    </div>
  );
}

function Quiet() {
  return (
    <div className="now-card">
      <div className="on-kicker mono">The room is quiet</div>
      <h1 className="title">Nothing on the platter.</h1>
      <p className="hint">Pick a record below and drop a coin. It starts a few seconds later, for everyone here.</p>
      <div className="actions">
        <a className="btn brass" href="/#selections">
          Pick a record
        </a>
      </div>
    </div>
  );
}

export function clock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function useTicker(ms: number) {
  const [t, setT] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

export function useSpringIn() {
  const reduce = useReducedMotion();
  return (el: HTMLElement | null) => {
    if (!el || reduce) return;
    animate(el, { y: [24, 0], opacity: [0, 1] }, { type: "spring", stiffness: 120, damping: 18 });
  };
}
