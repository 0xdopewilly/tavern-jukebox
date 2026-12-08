import { useEffect, useRef, useState } from "react";
import { Rise } from "./motion";
import { vinyl } from "../lib/palette";
import { useRoom } from "../lib/room";
import { clock, useTicker } from "./Hero";

const WINDOW_S = 6 * 60; // what the strip spans on a wide screen
const NOW_AT = 0.42; // where "now" sits across the strip

/** The night so far: played records drift left past the now line, the
 * queue waits on the right. It moves with the clock. */
export function NightStrip() {
  const room = useRoom();
  useTicker(1000);
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1200);
  const [origin] = useState(() => Date.now());
  // Narrow screens show less of the night, so records keep room for names.
  const span = Math.max(90, Math.min(WINDOW_S, (w / 1200) * WINDOW_S));
  const pps = w / span; // pixels per second

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const dx = ((Date.now() - origin) / 1000) * pps;
      if (track.current) track.current.style.transform = `translate3d(${-dx}px,0,0)`;
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [origin, pps]);

  const x = (ms: number) => w * NOW_AT + ((ms - origin) / 1000) * pps;
  const now = Date.now();

  // Minute ticks around now, labelled every five minutes with clock time.
  const ticks: number[] = [];
  const first = Math.floor((now - span * 1000) / 60000) * 60000;
  for (let m = first; m < now + span * 1000 * 1.5; m += 60000) ticks.push(m);

  return (
    <section className="section" id="night">
      <div className="section-head">
        <Rise as="h2" text="Tonight" inView />
        <p>
          Everything the room has heard, and everything waiting on the stack. Solid records were paid for and pay whoever wrote
          them. Dashed ones are the house rotation, free while nobody has paid.
        </p>
      </div>
      <div className="strip" ref={box}>
        <div className="strip-rule" />
        <div className="strip-track" ref={track}>
          {ticks.map((m) => (
            <div className="tick" key={m} style={{ left: x(m) }}>
              <span>{hhmm(m)}</span>
            </div>
          ))}
          {room.plays.map((p) => {
            const state = p.end <= now ? "past" : p.start <= now ? "playing" : "next";
            return (
              <a
                key={p.start}
                href={`/song/${p.song}`}
                className={`rec ${state} ${p.house ? "house" : ""}`}
                style={{ left: x(p.start) - 14, ["--c" as string]: vinyl(p.tune.keyIndex) }}
              >
                <span className="rec-bar" style={{ width: ((p.end - p.start) / 1000) * pps }} />
                <span className="rec-disc" />
                <span className="rec-meta">
                  <span className="rec-title">{p.title}</span>
                  <span className="mono">
                    {state === "next" ? `in ${clock(p.start - now)}` : state === "playing" ? "playing now" : hhmm(p.start)}
                  </span>
                </span>
              </a>
            );
          })}
        </div>
        <div className="strip-now" style={{ left: w * NOW_AT }}>
          <span>now · {hhmm(now)}</span>
        </div>
      </div>
    </section>
  );
}

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
