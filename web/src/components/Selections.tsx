import { useSyncExternalStore } from "react";
import { engine } from "../lib/audio";
import { vinyl } from "../lib/palette";
import { code, useRoom } from "../lib/room";
import { scaleLabel, who, type Song } from "../lib/tune";
import { CoinButton } from "./coin";
import { Arrive, Rise, useTilt } from "./motion";
import { StackToggle } from "./StackBar";

/** The selection wall: one paper title strip per song, as on the machine's
 * front glass. */
export function Selections() {
  const room = useRoom();
  const songs = [...room.songs].sort((a, b) => a.id - b.id);
  const listening = useSyncExternalStore(
    (f) => engine.subscribe(f),
    () => engine.listening,
  );
  return (
    <section className="section" id="selections">
      <div className="section-head">
        <Rise as="h2" text="Selections" inView />
        <p>
          Every song anyone has written here. Listen on your own first, then drop a coin to play it for the room, or press + on
          a few and pay for them all with one signature. A remix says where it came from, and part of its coin goes back up
          the line.
        </p>
      </div>
      <Arrive className="strips">
        {songs.map((s, i) => (
          <Strip
            key={s.id}
            song={s}
            parent={room.songs.find((p) => p.id === s.parent)}
            i={i}
            listening={!!listening && listening.text === s.tune?.text}
          />
        ))}
        <a className="ts ts-blank" href="/studio" style={{ ["--i" as string]: songs.length }}>
          <span className="ts-code">+</span>
          <span className="ts-lines">
            <span className="ts-a">Your song here</span>
            <span className="ts-b">Write a two-bar loop in the studio. Every coin it earns is yours.</span>
          </span>
        </a>
      </Arrive>
    </section>
  );
}

function Strip({ song, parent, i, listening }: { song: Song; parent?: Song; i: number; listening: boolean }) {
  const tilt = useTilt<HTMLElement>();
  return (
    <article
      ref={tilt}
      className={`ts tilt ${listening ? "hearing" : ""}`}
      style={{ ["--c" as string]: vinyl(song.tune?.keyIndex ?? 0, song.depth), ["--i" as string]: i }}
    >
      <div className="ts-body">
        <div className="ts-code">{code(song.id)}</div>
        <div className="ts-lines">
          <a className="ts-a" href={`/song/${song.id}`}>
            {song.title}
          </a>
          <div className="ts-who">
            <a href={`/composer/${song.composer}`}>{who(song.name, song.composer)}</a>
          </div>
          <div className="ts-b">
            {song.key} {scaleLabel(song.scale)} · {song.bpm} bpm{parent ? ` · remix of ${parent.title}` : ""}
          </div>
        </div>
      </div>
      <div className="ts-acts">
        <button className="listen" onClick={() => (listening ? engine.stopListening() : song.tune && engine.listen(song.tune))}>
          {listening ? "Stop" : "Listen"}
        </button>
        <CoinButton id={song.id} title={song.title} keyIndex={song.tune?.keyIndex ?? 0} parentTitle={parent?.title} label="Play" tone="solid" />
        <StackToggle
          pick={{ id: song.id, title: song.title, keyIndex: song.tune?.keyIndex ?? 0, depth: song.depth, parentTitle: parent?.title }}
        />
      </div>
      <span className="tilt-light" aria-hidden />
    </article>
  );
}
