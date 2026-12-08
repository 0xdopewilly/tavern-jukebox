import { useRef, useState, type ReactNode } from "react";
import { animate } from "motion/react";
import { engine } from "../lib/audio";
import { reads } from "../lib/chain";
import { vinyl } from "../lib/palette";
import { code, refreshRoom, roomNow } from "../lib/room";
import { go } from "../lib/router";
import { gnot, type Tune } from "../lib/tune";
import { call, connect, hasAdena, txlink, useWallet } from "../lib/wallet";
import { clock } from "./Hero";
import { Rise } from "./motion";
import { closeSheet, openSheet, setBusy } from "./sheet";

const PRICE = 1_000_000;
const CHANGEOVER = 4000;
const LEAD_IN = 3000;

type Step = "ask" | "wait" | "done" | "fail";

type Flow = {
  kicker: string;
  title: string;
  intro?: ReactNode;
  rows: [string, ReactNode][];
  cta: string;
  func: string;
  args: string[];
  send: number;
  gnowebArgs: Record<string, string>;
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
      animate(coin.current, { y: [0, 34, 40], rotateX: [0, 360, 540], opacity: [1, 1, 0] }, { duration: 0.55, ease: [0.5, 0, 0.75, 0] });
      setTimeout(() => engine.clink(), 360);
    }
    setStep("wait");
    setBusy(true);
    const lap = new Promise((r) => setTimeout(r, 1600)); // let the light run one lap
    try {
      if (!wallet.address) await connect(source);
      const hash = await call(f.func, f.args, f.send);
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
      <Rise as="h3" className="flow-title" text={step === "done" ? "Done." : step === "wait" ? "Over to the chain…" : f.title} key={step} spread={0.25} />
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
              This is the demo room, so nothing is sent. Open the site without <span className="mono">?net=demo</span> to do
              this for real on Onyx.
            </p>
          ) : !hasAdena() ? (
            <div className="flow-acts">
              <a className="btn brass" href={txlink(source, f.func, f.gnowebArgs, f.send)} target="_blank" rel="noreferrer">
                Do it on gnoweb
              </a>
              <p className="hint">
                No Adena wallet in this browser. gnoweb opens the same call, ready to sign with <span className="mono">gnokey</span>.
              </p>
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
              <span className="mono">{wallet.address ? `from ${wallet.address.slice(0, 8)}…` : "Adena will ask you to connect"}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function friendly(m: string) {
  if (/reject|denied|cancel/i.test(m)) return "The wallet didn't sign it. Nothing was sent.";
  if (/insufficient/i.test(m)) return "Not enough GNOT in this wallet. The Onyx faucet at faucet.gno.land tops it up.";
  // The realm's own errors are written for people; show them as they are.
  const own = m.match(/(?:jukebox|tune): ([^\n"]+)/);
  if (own) return own[1].charAt(0).toUpperCase() + own[1].slice(1) + ".";
  return m.length > 220 ? `${m.slice(0, 220)}…` : m;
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
  openSheet(
    <TxFlow
      kicker={`Selection ${code(s.id)}`}
      title={s.title}
      rows={[
        ["You pay", "1 GNOT"],
        ["It goes to", s.parentTitle ? `80% to its composer, 20% up to “${s.parentTitle}”` : "All of it to the composer"],
        ["It starts", `in about ${clock(startsIn())}, for everyone in the room`],
      ]}
      cta="Drop the coin · 1 GNOT"
      coin
      func="Queue"
      args={[String(s.id)]}
      send={PRICE}
      gnowebArgs={{ id: String(s.id) }}
      done={() => (
        <>
          <p className="flow-big">“{s.title}” is on the stack.</p>
          <p className="hint">Watch it lift onto the platter when its turn comes. Keep the sound on and you'll hear it with everyone else.</p>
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
    />,
  );
}

export function openTip(s: { id: number; title: string }) {
  openSheet(<TipFlow {...s} />);
}

function TipFlow(s: { id: number; title: string }) {
  const [amt, setAmt] = useState(500_000);
  return (
    <TxFlow
      key={amt}
      kicker="A tip for the composer"
      title={s.title}
      intro={
        <div className="chips" role="radiogroup" aria-label="Tip amount">
          {[100_000, 500_000, 1_000_000, 5_000_000].map((a) => (
            <button key={a} role="radio" aria-checked={a === amt} className={a === amt ? "on" : ""} onClick={() => setAmt(a)}>
              {gnot(a)} GNOT
            </button>
          ))}
        </div>
      }
      rows={[
        ["You send", `${gnot(amt)} GNOT`],
        ["It goes to", "The composer, with 20% passed up if it's a remix"],
      ]}
      cta={`Tip ${gnot(amt)} GNOT`}
      func="Tip"
      args={[String(s.id)]}
      send={amt}
      gnowebArgs={{ id: String(s.id) }}
      done={() => <p className="flow-big">Tipped. They can claim it whenever they like.</p>}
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
      func={p.parent ? "Remix" : "Publish"}
      args={p.parent ? [String(p.parent.id), p.title, p.tune.text] : [p.title, p.tune.text]}
      send={0}
      gnowebArgs={p.parent ? { parent: String(p.parent.id), title: p.title, text: p.tune.text } : { title: p.title, text: p.tune.text }}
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
            <p className="flow-big">“{p.title}” is pressed{id ? ` as selection ${code(id)}` : ""}.</p>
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
                <button className="btn ghost" onClick={() => openQueue({ id, title: p.title, keyIndex: p.tune.keyIndex, parentTitle: p.parent?.title })}>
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
      func="Claim"
      args={[]}
      send={0}
      gnowebArgs={{}}
      done={() => <p className="flow-big">Sent. It's in your wallet.</p>}
    />,
  );
}
