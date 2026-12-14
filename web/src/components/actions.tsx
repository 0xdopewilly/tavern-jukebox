import { useRef, useState, type ReactNode } from "react";
import { animate } from "motion/react";
import { engine } from "../lib/audio";
import { reads } from "../lib/chain";
import { vinyl } from "../lib/palette";
import { code, refreshRoom, roomNow } from "../lib/room";
import { go } from "../lib/router";
import { clearStack, moveInStack, removeFromStack, useStack, type Pick } from "../lib/crate";
import { gnot, type Tune } from "../lib/tune";
import { callMany, connect, hasAdena, txlink, useWallet, type Call } from "../lib/wallet";
import { clock } from "./Hero";
import { Rise } from "./motion";
import { closeSheet, openSheet, setBusy, useSheet } from "./sheet";

const PRICE = 1_000_000;
const CHANGEOVER = 4000;
const LEAD_IN = 3000;

type Step = "ask" | "wait" | "done" | "fail";

/** One realm call, plus its arguments by name for the gnoweb fallback. */
type TxStep = Call & { named: Record<string, string>; label?: string };

type Flow = {
  kicker: string;
  title: string;
  intro?: ReactNode;
  rows: [string, ReactNode][];
  cta: string;
  steps: TxStep[];
  coin?: boolean;
  done: (hash: string) => Promise<ReactNode> | ReactNode;
};

function TxFlow(f: Flow) {
  const wallet = useWallet();
  const [step, setStep] = useState<Step>("ask");
  const [err, setErr] = useState("");
  const [after, setAfter] = useState<ReactNode>(null);
  const coin = useRef<HTMLSpanElement>(null);
  const { source } = roomNow();

  async function run() {
    if (source === "demo") return;
    if (f.coin && coin.current) {
      animate(
        coin.current,
        { y: [0, 34, 40], rotateX: [0, 360, 540], opacity: [1, 1, 0] },
        { duration: 0.55, ease: [0.5, 0, 0.75, 0] },
      );
      setTimeout(() => engine.clink(), 360);
    }
    setStep("wait");
    setBusy(true);
    const lap = new Promise((r) => setTimeout(r, 1600)); // let the light run one lap
    try {
      if (!wallet.address) await connect(source);
      const hash = await callMany(source, f.steps);
      refreshRoom();
      const node = await f.done(hash);
      await lap;
      setAfter(node);
      setStep("done");
    } catch (e) {
      await lap;
      setErr(friendly((e as Error).message));
      setStep("fail");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`flow step-${step}`}>
      <p className="mono kicker">{f.kicker}</p>
      <Rise
        as="h3"
        className="flow-title"
        text={step === "done" ? "Done." : step === "wait" ? "Over to the chain…" : f.title}
        key={step}
        spread={0.25}
      />
      {step === "done" ? (
        <div className="flow-after">{after}</div>
      ) : (
        <>
          {f.intro && <div className="flow-intro">{f.intro}</div>}
          <dl className="specs flow-rows">
            {f.rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {step === "fail" && <p className="flow-err">{err}</p>}
          {source === "demo" ? (
            <p className="hint">
              This is the demo room, so nothing is sent. Open the site without <span className="mono">?net=demo</span> to do this
              for real on gno.land.
            </p>
          ) : !hasAdena() && f.steps.length === 1 ? (
            <div className="flow-acts">
              <a
                className="btn brass"
                href={txlink(source, f.steps[0].func, f.steps[0].named, f.steps[0].send)}
                target="_blank"
                rel="noreferrer"
              >
                Do it on gnoweb
              </a>
              <p className="hint">
                No Adena wallet in this browser. gnoweb opens the same call, ready to sign with{" "}
                <span className="mono">gnokey</span>.
              </p>
            </div>
          ) : !hasAdena() ? (
            <div className="flow-acts col">
              <p className="hint">
                Paying for several at once takes the Adena wallet. Without it, gnoweb can still do them one by one:
              </p>
              <ul className="one-by-one">
                {f.steps.map((s, i) => (
                  <li key={i}>
                    <a className="link" href={txlink(source, s.func, s.named, s.send)} target="_blank" rel="noreferrer">
                      {s.label ?? s.func} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flow-acts">
              <button className={`btn brass ${f.coin ? "coin-btn" : ""}`} onClick={run} disabled={step === "wait"}>
                {f.coin && (
                  <>
                    <span className="slot" aria-hidden />
                    <span className="coin" ref={coin} style={{ opacity: 0 }} aria-hidden />
                  </>
                )}
                {step === "fail" ? "Try again" : step === "wait" ? "Waiting for the chain" : f.cta}
              </button>
              <span className="mono">
                {wallet.address ? `from ${wallet.address.slice(0, 8)}…` : "Adena will ask you to connect"}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function friendly(m: string) {
  if (/reject|denied|cancel/i.test(m)) return "The wallet didn't sign it. Nothing was sent.";
  if (/insufficient/i.test(m))
    return roomNow().source === "onyx"
      ? "Not enough GNOT in this wallet. The Onyx faucet at faucet.gno.land tops it up."
      : "Not enough GNOT in this wallet for the coin, the fee and the storage deposit.";
  // The realm's own errors are written for people; show them as they are.
  const own = m.match(/(?:jukebox|tune): ([^\n"]+)/);
  if (own) return own[1].charAt(0).toUpperCase() + own[1].slice(1) + ".";
  return m.length > 220 ? `${m.slice(0, 220)}…` : m;
}

const queueStep = (id: number, title: string, note = ""): TxStep => ({
  func: "Queue",
  args: [String(id), note],
  send: PRICE,
  named: { id: String(id), note },
  label: `${code(id)} ${title}`,
});

// The realm takes up to 80 bytes of printable text. Characters it would
// refuse (controls, bidi overrides, zero-width) are dropped as you type.
const NOTE_BYTES = 80;
const enc = new TextEncoder();
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
function cleanNote(v: string) {
  let out = v.replace(UNPRINTABLE, "");
  while (enc.encode(out).length > NOTE_BYTES) out = Array.from(out).slice(0, -1).join("");
  return out;
}

/** The line a patron writes on the coin: who it's for, shown to the room. */
function Dedication(p: { value: string; onChange: (v: string) => void; label: string; placeholder: string; ideas: string[] }) {
  const { busy } = useSheet();
  const used = enc.encode(p.value).length;
  return (
    <div className="dedic">
      <label className="dedic-field">
        <span className="mono dedic-label">{p.label}</span>
        <input
          value={p.value}
          onChange={(e) => p.onChange(cleanNote(e.target.value))}
          placeholder={p.placeholder}
          disabled={busy}
          maxLength={NOTE_BYTES}
          enterKeyHint="done"
          aria-describedby="dedic-count"
        />
        <span id="dedic-count" className={`mono dedic-count ${used > NOTE_BYTES - 10 ? "near" : ""}`}>
          {used}/{NOTE_BYTES}
        </span>
      </label>
      <div className="dedic-ideas" aria-label="Ideas">
        {p.ideas.map((i) => (
          <button key={i} type="button" onClick={() => p.onChange(cleanNote(i))} disabled={busy}>
            {i}
          </button>
        ))}
      </div>
    </div>
  );
}

/** When a song queued now would start. */
function startsIn() {
  const { plays } = roomNow();
  const now = Date.now();
  // The realm doesn't know about the house rotation; only paid plays count.
  const last = plays.filter((p) => !p.house && p.end > now).at(-1);
  const at = Math.max(now + LEAD_IN, last ? last.end + CHANGEOVER : 0);
  return at - now;
}

export function openQueue(s: { id: number; title: string; keyIndex: number; parentTitle?: string }) {
  openSheet(<QueueFlow {...s} />);
}

function QueueFlow(s: { id: number; title: string; keyIndex: number; parentTitle?: string }) {
  const [note, setNote] = useState("");
  const said = note.trim();
  return (
    <TxFlow
      kicker={`Selection ${code(s.id)}`}
      title={s.title}
      intro={
        <Dedication
          value={note}
          onChange={setNote}
          label="Dedicate it (optional)"
          placeholder="for Ada, happy birthday"
          ideas={["for the whole bar", "happy birthday!", "one more for the road"]}
        />
      }
      rows={[
        ["You pay", <Pay coin="1 GNOT" extra="about 0.2 GNOT" />],
        ["It goes to", s.parentTitle ? `80% to its composer, 20% up to “${s.parentTitle}”` : "All of it to the composer"],
        ["It starts", `in about ${clock(startsIn())}, for everyone in the room`],
      ]}
      cta="Drop the coin · 1 GNOT"
      coin
      steps={[queueStep(s.id, s.title, said)]}
      done={() => (
        <>
          <p className="flow-big">“{s.title}” is on the stack.</p>
          {said && <p className="dedic-sent">“{said}”</p>}
          <p className="hint">
            Watch it lift onto the platter when its turn comes.
            {said ? " Your dedication shows to everyone while it plays." : ""} Keep the sound on and you'll hear it with everyone
            else.
          </p>
          <div className="flow-acts">
            <button
              className="btn solid"
              onClick={() => {
                closeSheet();
                go("/");
              }}
            >
              Back to the room
            </button>
          </div>
        </>
      )}
    />
  );
}

export function openTip(s: { id: number; title: string }) {
  openSheet(<TipFlow {...s} />);
}

function TipFlow(s: { id: number; title: string }) {
  const [amt, setAmt] = useState(500_000);
  const [note, setNote] = useState("");
  const said = note.trim();
  return (
    <TxFlow
      key={amt}
      kicker="A tip for the composer"
      title={s.title}
      intro={
        <>
          <div className="chips" role="radiogroup" aria-label="Tip amount">
            {[100_000, 500_000, 1_000_000, 5_000_000].map((a) => (
              <button key={a} role="radio" aria-checked={a === amt} className={a === amt ? "on" : ""} onClick={() => setAmt(a)}>
                {gnot(a)} GNOT
              </button>
            ))}
          </div>
          <Dedication
            value={note}
            onChange={setNote}
            label="Leave a note (optional)"
            placeholder="that bassline, though"
            ideas={["that bassline, though", "play it again!", "made my night"]}
          />
        </>
      }
      rows={[
        ["You send", <Pay coin={`${gnot(amt)} GNOT`} extra="a little" />],
        ["It goes to", "The composer, with 20% passed up if it's a remix"],
      ]}
      cta={`Tip ${gnot(amt)} GNOT`}
      steps={[
        {
          func: "Tip",
          args: [String(s.id), said],
          send: amt,
          named: { id: String(s.id), note: said },
        },
      ]}
      done={() => (
        <>
          <p className="flow-big">Tipped. They can claim it whenever they like.</p>
          {said && <p className="dedic-sent">“{said}”</p>}
        </>
      )}
    />
  );
}

export function openPress(p: { title: string; tune: Tune; parent?: { id: number; title: string } }) {
  const color = vinyl(p.tune.keyIndex);
  openSheet(
    <TxFlow
      kicker={p.parent ? `A remix of ${p.parent.title}` : "Pressing a new record"}
      title={p.title}
      rows={[
        ["Sound", `${p.tune.key} ${p.tune.scale} · ${p.tune.bpm} bpm`],
        ["Costs", "Only gas and the chain's storage deposit. Nothing goes to us."],
        ["Earns", p.parent ? `Coins and tips, with 20% going up to “${p.parent.title}”` : "Every coin and tip it gets, forever"],
      ]}
      cta="Press it"
      steps={[
        p.parent
          ? {
              func: "Remix",
              args: [String(p.parent.id), p.title, p.tune.text],
              named: {
                parent: String(p.parent.id),
                title: p.title,
                text: p.tune.text,
              },
            }
          : {
              func: "Publish",
              args: [p.title, p.tune.text],
              named: { title: p.title, text: p.tune.text },
            },
      ]}
      done={async () => {
        const { source } = roomNow();
        let id = 0;
        if (source !== "demo") {
          for (let i = 0; i < 4 && !id; i++) {
            const { songs } = await reads.songs(source, "new", 0, 10).catch(() => ({ songs: [] }));
            id = songs.find((x) => x.title === p.title && x.tune?.text === p.tune.text)?.id ?? 0;
            if (!id) await new Promise((r) => setTimeout(r, 1500));
          }
        }
        return (
          <>
            <div className="pressed" style={{ ["--c" as string]: color }}>
              <span className="pressed-disc" />
              <span className="pressed-label">{id ? code(id) : "new"}</span>
            </div>
            <p className="flow-big">
              “{p.title}” is pressed{id ? ` as selection ${code(id)}` : ""}.
            </p>
            <div className="flow-acts">
              {id > 0 && (
                <button
                  className="btn brass"
                  onClick={() => {
                    closeSheet();
                    go(`/song/${id}`);
                  }}
                >
                  See it
                </button>
              )}
              {id > 0 && (
                <button
                  className="btn ghost"
                  onClick={() =>
                    openQueue({
                      id,
                      title: p.title,
                      keyIndex: p.tune.keyIndex,
                      parentTitle: p.parent?.title,
                    })
                  }
                >
                  Play it for the room · 1 GNOT
                </button>
              )}
            </div>
          </>
        );
      }}
    />,
  );
}

export function openClaim(amount: number) {
  openSheet(
    <TxFlow
      kicker="Your royalties"
      title={`${gnot(amount)} GNOT waiting`}
      rows={[
        ["You get", `${gnot(amount)} GNOT, sent to this wallet`],
        ["From", "Coins, tips and the 20% your remixes pass up"],
      ]}
      cta={`Claim ${gnot(amount)} GNOT`}
      steps={[{ func: "Claim", args: [], named: {} }]}
      done={() => <p className="flow-big">Sent. It's in your wallet.</p>}
    />,
  );
}

/** Your stack: every record you picked, paid for in one transaction and
 * played back to back. */
export function openStack() {
  openSheet(<StackFlow />);
}

function StackFlow() {
  const live = useStack();
  const { busy } = useSheet();
  const { songs, now } = roomNow();
  const [sent, setSent] = useState<Pick[] | null>(null);
  const [note, setNote] = useState("");
  const said = note.trim();
  const picks = sent ?? live;
  const n = picks.length;

  if (!n) {
    return (
      <div className="flow">
        <p className="mono kicker">Your stack</p>
        <h3 className="flow-title">Nothing on it yet.</h3>
        <p className="hint">Press + on any record in the selections to add it. Then pay for them all with one signature.</p>
      </div>
    );
  }

  // Back to back, after whatever is already paid for.
  const loops = now?.loops ?? 8;
  let at = startsIn();
  const when = picks.map((p) => {
    const t = at;
    const tune = songs.find((s) => s.id === p.id)?.tune;
    at += (tune ? tune.loopMs * loops : 40_000) + CHANGEOVER;
    return t;
  });
  const waiting = (now?.queue ?? []).length;
  const room = Math.max(0, 20 - waiting);

  return (
    <TxFlow
      kicker="Your stack"
      title={n === 1 ? "One record, one signature" : `${n} records, one signature`}
      intro={
        <>
          <ol className="stack-list">
            {picks.map((p, i) => (
              <li key={p.id} style={{ ["--c" as string]: vinyl(p.keyIndex, p.depth) }}>
                <span className="stack-disc" />
                <span className="stack-text">
                  <b>{p.title}</b>
                  <span className="mono">
                    {code(p.id)} · starts in about {clock(when[i])}
                  </span>
                </span>
                {!sent && (
                  <span className="stack-tools">
                    <button
                      onClick={() => moveInStack(p.id, -1)}
                      disabled={busy || i === 0}
                      aria-label={`Play ${p.title} earlier`}
                    >
                      ↑
                    </button>
                    <button
                      onClick={() => moveInStack(p.id, 1)}
                      disabled={busy || i === n - 1}
                      aria-label={`Play ${p.title} later`}
                    >
                      ↓
                    </button>
                    <button onClick={() => removeFromStack(p.id)} disabled={busy} aria-label={`Take ${p.title} off`}>
                      ×
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
          <Dedication
            value={note}
            onChange={setNote}
            label={n > 1 ? "Dedicate the stack (optional)" : "Dedicate it (optional)"}
            placeholder="for everyone at table four"
            ideas={["for the whole bar", "happy birthday!", "for the night shift"]}
          />
        </>
      }
      rows={[
        ["You pay", <Pay coin={`${n} GNOT, in one transaction`} extra={`about ${(0.05 + 0.16 * n).toFixed(1)} GNOT`} />],
        ["It goes to", "Each record's composer, with 20% up the line for remixes"],
        [
          "All or none",
          n > room
            ? `The queue only has room for ${room} more right now`
            : "If one can't be queued, none are, and nothing is spent",
        ],
      ]}
      cta={`Drop ${n} coin${n > 1 ? "s" : ""} · ${n} GNOT`}
      coin
      steps={picks.map((p) => queueStep(p.id, p.title, said))}
      done={() => {
        setSent(picks);
        clearStack();
        return (
          <>
            <p className="flow-big">{n === 1 ? "Your record is" : `All ${n} records are`} on the stack, back to back.</p>
            {said && <p className="dedic-sent">“{said}”</p>}
            <p className="hint">
              The first starts in about {clock(Math.max(0, when[0]))}. Keep the sound on and the room hears them with you.
            </p>
            <div className="flow-acts">
              <button
                className="btn solid"
                onClick={() => {
                  closeSheet();
                  go("/");
                }}
              >
                Back to the room
              </button>
            </div>
          </>
        );
      }}
    />
  );
}

/** The coin, and what gno.land itself charges on top: the network fee and a
 * storage deposit for the bytes the call writes (the queue, the bar's tab). */
function Pay({ coin, extra }: { coin: string; extra: string }) {
  return (
    <span className="pay">
      {coin}
      <span className="pay-extra">+ {extra} in network fee and storage deposit</span>
    </span>
  );
}
