import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { vinyl } from "../lib/palette";
import { useRoom } from "../lib/room";
import { gnot, isHouse, who, type FeedEvent, type Regular } from "../lib/tune";
import { useWallet } from "../lib/wallet";
import { useTicker } from "./Hero";
import { Arrive, Rise, useTilt } from "./motion";

/** Who's at the bar: the room's tab, one line per coin, each with what the
 * patron said, and the regulars on their coasters. All of it comes from the
 * realm. Listeners aren't on chain, so nobody is counted who didn't pay. */
export function AtTheBar() {
  const room = useRoom();
  const wallet = useWallet();
  useTicker(20_000); // keeps "4m ago" honest
  const demo = room.source === "demo";
  const feed = room.feed;
  const stats = room.stats;
  const [all, setAll] = useState(false);
  // A phone shows a shorter tab; the rest is a tap away.
  const fold = matchMedia("(max-width: 900px)").matches ? 6 : 10;
  const shown = all ? feed : feed.slice(0, fold);

  return (
    <section className="section bar" id="bar">
      <div className="section-head">
        <Rise as="h2" text="At the bar" inView />
        <p>
          The room's tab. Every line is a coin on chain, with whatever the patron wrote on it. Listeners aren't on chain, so
          nobody counts heads here: you show up when you pay for a song or tip someone who wrote one.
        </p>
      </div>

      <div className="bar-grid">
        <div className="tab">
          <div className="tab-head mono">
            {stats && stats.patrons ? (
              <>
                {stats.patrons} patron{stats.patrons === 1 ? "" : "s"} so far · {gnot(stats.paidIn)} GNOT in, all of it to
                composers
              </>
            ) : demo ? (
              "The demo room takes no coins"
            ) : (
              "Nobody has paid yet. The first coin of the night is yours"
            )}
          </div>
          {feed.length ? (
            <ol className="tab-lines">
              <AnimatePresence initial={false}>
                {keyed(feed)
                  .slice(0, shown.length)
                  .map(([k, e]) => (
                    <TabLine key={k} e={e} mine={!!wallet.address && wallet.address === e.who} />
                  ))}
              </AnimatePresence>
            </ol>
          ) : null}
          {feed.length > fold && (
            <button className="tab-more" onClick={() => setAll(!all)}>
              {all ? "Fold the tab" : `Read the whole tab (${feed.length} lines)`}
            </button>
          )}
          {feed.length ? null : (
            <p className="tab-empty">
              {demo
                ? "In the demo room nothing is paid, so the tab stays empty. On the chain, every coin and its dedication lands here."
                : "The tab is empty. Drop a coin with a dedication and it's the first thing the room reads."}
            </p>
          )}
        </div>

        <div className="regulars">
          <p className="mono regulars-head">Regulars</p>
          <Arrive className="coasters">
            {room.regulars.slice(0, 5).map((r, i) => (
              <Coaster key={r.address} r={r} rank={i + 1} mine={wallet.address === r.address} />
            ))}
            <a className="coaster blank" href="/#selections" style={{ ["--i" as string]: room.regulars.length }}>
              <span className="coaster-name">Your name here</span>
              <span className="coaster-line">Drop a coin and you're a regular.</span>
            </a>
          </Arrive>
        </div>
      </div>
    </section>
  );
}

function TabLine({ e, mine }: { e: FeedEvent; mine: boolean }) {
  const name = (
    <a className="tab-who" href={`/composer/${e.who}`}>
      {mine ? "you" : who(e.name, e.who)}
    </a>
  );
  const title = e.song ? (
    <a className="tab-song" href={`/song/${e.song}`}>
      {e.title ?? `selection ${e.song}`}
    </a>
  ) : null;
  const said: Record<FeedEvent["kind"], ReactNode> = {
    play: (
      <>
        {name} played {title} for the room
      </>
    ),
    tip: (
      <>
        {name} tipped {title}
      </>
    ),
    press: (
      <>
        {name} pressed a new record, {title}
      </>
    ),
    remix: (
      <>
        {name} pressed a remix, {title}
      </>
    ),
    claim: <>{name} collected their royalties</>,
  };
  const amount = e.amount > 0 ? `${gnot(e.amount)} GNOT` : e.kind === "press" || e.kind === "remix" ? "new" : "";
  return (
    <motion.li
      layout
      className={`tab-line k-${e.kind} ${mine ? "mine" : ""} ${isHouse(e.who) ? "house" : ""}`}
      style={{
        ["--c" as string]: e.key != null ? vinyl(e.key, e.depth ?? 0) : "var(--brass)",
      }}
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
    >
      <span className="tab-disc" aria-hidden />
      <span className="tab-text">
        <span className="tab-what">{said[e.kind] ?? name}</span>
        <span className="tab-dots" aria-hidden />
        <span className="mono tab-amt">{amount}</span>
      </span>
      {e.note && <span className="tab-note">“{e.note}”</span>}
      <span className="mono tab-when">{ago(Date.now() - e.at)}</span>
    </motion.li>
  );
}

function Coaster({ r, rank, mine }: { r: Regular; rank: number; mine: boolean }) {
  const tilt = useTilt<HTMLAnchorElement>();
  const h = hash(r.address);
  return (
    <a
      ref={tilt}
      href={`/composer/${r.address}`}
      className={`coaster tilt ${mine ? "mine" : ""}`}
      style={{
        ["--c" as string]: vinyl(h % 12),
        ["--turn" as string]: `${(h % 11) - 5}deg`,
        ["--i" as string]: rank - 1,
      }}
    >
      <span className="mono coaster-rank">No. {rank}</span>
      <span className={`coaster-name ${mine || r.name || isHouse(r.address) ? "" : "is-addr"}`}>
        {mine ? "You" : who(r.name, r.address)}
      </span>
      <span className="coaster-line">
        {r.played} song{r.played === 1 ? "" : "s"} played
        {r.tipped ? ` · ${r.tipped} tip${r.tipped === 1 ? "" : "s"}` : ""}
      </span>
      <span className="mono coaster-sum">{gnot(r.spent)} GNOT in</span>
      <span className="tilt-light" aria-hidden />
    </a>
  );
}

/** Stable keys for the tab, so a new coin slides in on top and the rest move
 * down instead of every line re-rendering. */
function keyed(feed: FeedEvent[]): [string, FeedEvent][] {
  const seen = new Map<string, number>();
  return feed
    .slice()
    .reverse()
    .map((e) => {
      const base = `${e.at}|${e.kind}|${e.song}|${e.who}|${e.amount}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      return [`${base}|${n}`, e] as [string, FeedEvent];
    })
    .reverse();
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function hash(s: string) {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
