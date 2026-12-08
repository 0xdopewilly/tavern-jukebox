import { useEffect, useRef, useSyncExternalStore } from "react";
import { engine } from "../lib/audio";
import { at, useRoom } from "../lib/room";
import { useTicker } from "./Hero";

/** Sound starts off (browsers insist). This pill turns the room on. */
export function MiniPlayer() {
  const room = useRoom();
  const t = useTicker(1000);
  const on = useSyncExternalStore(
    (f) => engine.subscribe(f),
    () => engine.on,
  );
  const listening = useSyncExternalStore(
    (f) => engine.subscribe(f),
    () => engine.listening,
  );
  const { playing, next } = at(room.plays, t);
  const vu = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const data = new Uint8Array(128);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const a = engine.analyser;
      const bars = vu.current?.children;
      if (!bars) return;
      if (!a || (!engine.on && !engine.listening)) {
        for (const b of bars) (b as HTMLElement).style.height = "2px";
        return;
      }
      a.getByteFrequencyData(data);
      for (let i = 0; i < bars.length; i++) {
        const v = data[2 + i * 5] / 255;
        (bars[i] as HTMLElement).style.height = `${2 + v * 16}px`;
      }
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, []);

  const text = listening
    ? "Listening on your own · the room is turned down"
    : on
      ? playing
        ? playing.title
        : next[0]
          ? `Waiting for ${next[0].title}`
          : "The room is quiet"
      : "Sound is off";
  const sub = on || listening ? (on ? "listening with the room" : "") : "tap to listen with the room";

  return (
    <div className="mini">
      <button
        className="mini-btn"
        aria-label={on ? "Turn the sound off" : "Listen with the room"}
        onClick={() => (listening ? engine.stopListening() : engine.toggle())}
      >
        {on || listening ? (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
            <rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M3 1.5v11l9.5-5.5z" fill="currentColor" />
          </svg>
        )}
      </button>
      <span className="mini-text">
        <b>{text}</b>
        {sub && <span className="mono">{sub}</span>}
      </span>
      <span className="vu" ref={vu} aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    </div>
  );
}
