import { useEffect, useState } from "react";
import { NETS, PKG } from "../lib/chain";
import { useRoom } from "../lib/room";
import { Arrive, Rise } from "../components/motion";

const PARTS = [
  ["how", "How the room keeps time"],
  ["coin", "Where a coin goes"],
  ["format", "The record format"],
  ["realm", "The realm, function by function"],
  ["rules", "House rules"],
] as const;

/** The manual, written for people who'll actually read it at the bar. */
export function Docs() {
  const room = useRoom();
  const net = room.source === "demo" ? "onyx" : room.source;
  const gnoweb = `${NETS[net].gnoweb}/r/${PKG.replace("gno.land/r/", "")}`;
  const [here, setHere] = useState<string>(PARTS[0][0]);

  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setHere(e.target.id)), {
      rootMargin: "-30% 0px -60% 0px",
    });
    PARTS.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  return (
    <div className="page docs">
      <header className="page-head">
        <p className="mono kicker">The manual</p>
        <Rise as="h1" className="page-title" text="How the jukebox works" />
        <p className="lede">
          One realm on gno.land holds every song, the queue, and every coin. This page and gnoweb are two windows on the same
          thing. Nothing here is kept anywhere else.
        </p>
      </header>

      <div className="docs-body">
        <nav className="docs-nav" aria-label="On this page">
          {PARTS.map(([id, label], i) => (
            <a key={id} href={`#${id}`} className={here === id ? "here" : ""}>
              <span className="mono">{String(i + 1).padStart(2, "0")}</span>
              {label}
            </a>
          ))}
        </nav>

        <article className="prose">
          <section id="how">
            <Rise as="h2" text="How the room keeps time" inView />
            <p>
              When you drop a coin, the realm writes your song into a schedule: a start time and an end time, in milliseconds of
              block time. It starts three seconds after your coin lands, or four seconds after the song before it ends, so the arm
              has time to swap records. Each song plays its two bars eight times.
            </p>
            <p>
              Every browser reads the same schedule and plays it against its own clock. The synth books notes 150 ms ahead on the
              audio clock, topped up every 25 ms, and maps wall time to audio time with the sound card's own output timestamp. Two
              people on two continents hear the same bar at the same moment, give or take their clocks.
            </p>
            <p>
              Nothing streams. There's no audio file and no server. A song is a line of text, and your browser turns it into sound.
            </p>
          </section>

          <section id="coin">
            <Rise as="h2" text="Where a coin goes" inView />
            <p>
              A play costs exactly 1 GNOT. Tips start at 0.01 GNOT. All of it goes to composers. There's no house cut and no admin
              key; the realm can't be paused or drained. On top of the coin, gno.land charges its network fee and a storage
              deposit for the bytes your call writes, about 0.2 GNOT for a play. Those are the chain's, not the jukebox's.
            </p>
            <p>
              An original keeps everything it earns. A remix keeps 80% and passes 20% to the song it came from, which keeps 80% of
              that and passes 20% further up, for up to eight steps. Whatever reaches the last step stays there, so no coin is
              lost.
            </p>
            <div className="split">
              <Arrive className="split-bar">
                <i style={{ ["--w" as string]: "80%" }} />
                <i style={{ ["--w" as string]: "16%" }} />
                <i style={{ ["--w" as string]: "4%" }} />
              </Arrive>
              <div className="split-key">
                <span>
                  <b>0.80</b> to whoever made the remix you played
                </span>
                <span>
                  <b>0.16</b> to the remix it came from
                </span>
                <span>
                  <b>0.04</b> to the original
                </span>
              </div>
            </div>
            <p className="hint">One coin on a remix of a remix, in GNOT.</p>
            <p>
              Picking more than one? Press + on each record to put it on your stack, then pay for the lot in one transaction:
              one signature, one fee, every record queued back to back. A gno.land transaction can carry several calls, and
              they all happen or none do, so a full queue never takes half your coins.
            </p>
            <p>
              Coins wait in the realm until each composer calls <code>Claim</code>. You can't tip your own song, and only plays
              paid by someone else count toward a song's play count.
            </p>
            <p>
              A coin can carry a dedication, like “for Ada, happy birthday”. The room sees it while the song plays, and it goes
              on the bar's tab with your name, next to every other coin and tip. The realm keeps the last forty lines of the tab
              and a running total for every patron, so the regulars are on chain too. Who's listening isn't, so nobody is counted
              who didn't pay.
            </p>
          </section>

          <section id="format">
            <Rise as="h2" text="The record format" inView />
            <p>
              A record is one line of text. The studio writes it for you; you can also type it by hand into gnoweb or{" "}
              <code>gnokey</code>.
            </p>
            <pre>
              <code>{`bpm=96;key=A;scale=minor;
kick=x.....x...x.....x.....x...x.....;
snare=....x.......x.......x.......x...;
hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;
bass=1-----1-4---5---1-----1-4---5---;
lead=5-3-1---3-5-6-5-8-6-5-3-2---1---`}</code>
            </pre>
            <dl className="defs">
              <div>
                <dt>bpm</dt>
                <dd>A whole number from 60 to 180.</dd>
              </div>
              <div>
                <dt>key</dt>
                <dd>C, C#, D … B. Flats like Bb are read as their sharp.</dd>
              </div>
              <div>
                <dt>scale</dt>
                <dd>major, minor, dorian, penta (major pentatonic) or minpenta (minor pentatonic).</dd>
              </div>
              <div>
                <dt>kick, snare, hat</dt>
                <dd>
                  16 or 32 steps. <code>.</code> is silence, <code>x</code> a hit, <code>X</code> a loud one. Sixteen steps are
                  played twice.
                </dd>
              </div>
              <div>
                <dt>bass, lead</dt>
                <dd>
                  <code>1</code>–<code>9</code> is a degree of the scale, <code>-</code> holds the note before it, <code>.</code>{" "}
                  is a rest. A hold has to follow a note.
                </dd>
              </div>
            </dl>
            <p>
              The chain stores the canonical form: fields in this order, every track at 32 steps. Two records that sound the same
              have the same text, which is how the realm spots a copy.
            </p>
          </section>

          <section id="realm">
            <Rise as="h2" text="The realm, function by function" inView />
            <p>
              <code>{PKG}</code> on {NETS[net].label}.{" "}
              <a className="link" href={gnoweb} target="_blank" rel="noreferrer">
                Open it on gnoweb ↗
              </a> ·{" "}
              <a className="link" href="https://github.com/0xdopewilly/tavern-jukebox" target="_blank" rel="noreferrer">
                Read the source ↗
              </a>
            </p>
            <table className="fns">
              <tbody>
                {[
                  ["Publish(title, text) int", "Presses a new record. Returns its number."],
                  ["Remix(parent, title, text) int", "Presses a record that names its parent. It has to change something."],
                  ["Queue(id, note)", "Send exactly 1 GNOT. Puts the song on the schedule, with an optional dedication."],
                  ["Tip(id, note)", "Send 0.01 GNOT or more, with an optional note. Split up the family like a coin."],
                  ["Claim() int64", "Sends you everything you're owed."],
                  ["NowJSON()", "What's playing, what's queued, what just played, and the newest lines of the tab."],
                  ["SongJSON(id)", "One song, its tune, its ancestors and its remixes."],
                  ["SongsJSON(order, offset, limit)", "Songs by new, top or tips. Up to 50 at a time."],
                  ["ComposerJSON(addr)", "A composer's records, lifetime earnings and claimable balance."],
                  ["FeedJSON(limit)", "The bar's tab, newest first: plays, tips, new records and claims, with their notes."],
                  ["PatronsJSON(limit)", "The regulars: who has put the most in, and how."],
                  ["StatsJSON()", "Totals for the whole jukebox."],
                ].map(([f, d]) => (
                  <tr key={f}>
                    <td>
                      <code>{f}</code>
                    </td>
                    <td>{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              The read functions return JSON, so any page can be a window on the room. This site reads them with{" "}
              <code>vm/qeval</code> over the public RPC and writes with Adena. Without Adena, every button falls back to the same
              call on gnoweb.
            </p>
          </section>

          <section id="rules">
            <Rise as="h2" text="House rules" inView />
            <ol className="rules">
              <li>A title is 1 to 48 bytes of printable text. A dedication is up to 80, and it's public.</li>
              <li>The exact same record can only be pressed once. Remix it instead.</li>
              <li>A remix has to change at least one step, and a family can go 64 remixes deep.</li>
              <li>Twenty songs can wait in the queue at once. When it's full, wait for the next song.</li>
              <li>Coins are paid from a wallet directly, not through another realm.</li>
              <li>No admin, no cut, no pause button. The rules above are all the rules.</li>
            </ol>
          </section>
        </article>
      </div>
    </div>
  );
}
