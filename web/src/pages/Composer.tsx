import { useEffect, useState } from "react";
import { NETS, PKG, reads } from "../lib/chain";
import { demoSongs } from "../lib/demo";
import { vinyl } from "../lib/palette";
import { code, useRoom } from "../lib/room";
import { gnot, isHouse, scaleLabel, short, type Song } from "../lib/tune";
import { useWallet } from "../lib/wallet";
import { openClaim } from "../components/actions";
import { Arrive, Rise, useTilt } from "../components/motion";
import { Pixel } from "../components/Pixel";

type Info = {
  address: string;
  name: string;
  claimable: number;
  earned: number;
  played?: number;
  tipped?: number;
  spent?: number;
  songs: Song[];
};

const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** A composer's shelf: what they wrote, what it earned, and what's waiting. */
export function ComposerPage({ addr }: { addr: string }) {
  const room = useRoom();
  const wallet = useWallet();
  const [info, setInfo] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    const load = async () => {
      if (room.source === "demo") {
        const songs = demoSongs.filter((s) => s.composer === addr);
        return setInfo({ address: addr, name: "", claimable: 0, earned: 0, songs });
      }
      try {
        const i = await reads.composer(room.source, addr);
        if (!gone) setInfo(i);
      } catch {
        if (!gone) setFailed(true);
      }
    };
    load();
    const t = room.source === "demo" ? 0 : window.setInterval(load, 12000);
    return () => {
      gone = true;
      clearInterval(t);
    };
  }, [addr, room.source]);

  const mine = wallet.address === addr;
  const house = isHouse(addr);
  const name = house ? "The house band" : info?.name ? `@${info.name}` : short(addr);

  return (
    <div className="page composer-page">
      <a className="back mono" href="/#selections">
        ← All selections
      </a>
      <header className="page-head">
        <p className="mono kicker">{mine ? "Your shelf" : "Composer"}</p>
        <Rise as="h1" className="page-title" text={name} key={name} />
        <p className="addr mono">{addr}</p>
        {house && (
          <p className="lede">
            The house band pressed the first records so the room was never silent. They play by the same rules as everyone
            else: no admin key, no cut, and a coin goes to whoever wrote the song.
          </p>
        )}
      </header>

      {failed && !info ? (
        <p className="hint">Can't reach the chain right now. Retrying.</p>
      ) : !info ? (
        <div className="loading-page">
          <span className="spinner" /> Reading the ledger…
        </div>
      ) : (
        <>
          <section className="ledger">
            <div className="ledger-cell">
              <span className="mono">Songs</span>
              <Pixel value={info.songs.length} size={5} />
            </div>
            <div className="ledger-cell">
              <span className="mono">Earned, all time</span>
              <b>{gnot(info.earned)} GNOT</b>
            </div>
            <div className={`ledger-cell ${info.claimable > 0 ? "warm" : ""}`}>
              <span className="mono">Waiting to be claimed</span>
              <b>{gnot(info.claimable)} GNOT</b>
              {mine && info.claimable > 0 ? (
                <button className="btn brass" onClick={() => openClaim(info.claimable)}>
                  Claim it
                </button>
              ) : info.claimable > 0 ? (
                <span className="hint-s">Only this wallet can claim it.</span>
              ) : (
                <span className="hint-s">Coins and tips land here first. Claiming sends them to the wallet.</span>
              )}
            </div>
          </section>
          {(info.played || info.tipped) && !house ? (
            <p className="ledger-note">
              <span className="mono">At the bar</span>
              {mine ? "You've" : "They've"} played {info.played} song{info.played === 1 ? "" : "s"} for the room
              {info.tipped ? ` and left ${info.tipped} tip${info.tipped === 1 ? "" : "s"}` : ""}, {gnot(info.spent ?? 0)} GNOT in
              all, every coin of it to composers.
            </p>
          ) : null}

          <section className="section tight">
            <div className="section-head">
              <Rise as="h2" text={mine ? "Your records" : "Their records"} inView />
              <p>
                {info.songs.length
                  ? "Newest first. Open one to hear it, see who remixed it, or play it for the room."
                  : mine
                    ? "Nothing pressed yet. Your first record is a two-bar loop away."
                    : "Nothing pressed yet."}
              </p>
            </div>
            {info.songs.length > 0 ? (
              <Arrive className="shelf">
                {info.songs.map((s) => (
                  <Spine key={s.id} s={s} />
                ))}
              </Arrive>
            ) : (
              mine && (
                <a className="btn brass" href="/studio">
                  Open the studio
                </a>
              )
            )}
          </section>
          {room.source !== "demo" && (
            <p className="hint">
              Also on{" "}
              <a className="link" href={`${NETS[room.source].gnoweb}/r/${PKG.replace("gno.land/r/", "")}:composer/${addr}`} target="_blank" rel="noreferrer">
                gnoweb ↗
              </a>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Spine({ s }: { s: Song }) {
  const tilt = useTilt<HTMLAnchorElement>();
  const c = vinyl(Math.max(0, KEYS.indexOf(s.key)), s.depth);
  return (
    <a className="spine tilt" ref={tilt} href={`/song/${s.id}`} style={{ ["--c" as string]: c }}>
      <span className="spine-disc" />
      <span className="spine-code mono">{code(s.id)}</span>
      <b>{s.title}</b>
      <span className="spine-meta mono">
        {s.key} {scaleLabel(s.scale)} · {s.bpm} bpm
      </span>
      <span className="spine-meta mono">
        {s.plays} play{s.plays === 1 ? "" : "s"} · {gnot(s.revenue)} GNOT{s.remixes ? ` · ${s.remixes} remix${s.remixes > 1 ? "es" : ""}` : ""}
      </span>
      <span className="tilt-light" aria-hidden />
    </a>
  );
}
