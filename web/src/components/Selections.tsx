import { motion } from "motion/react";
import { useSyncExternalStore } from "react";
import { engine } from "../lib/audio";
import { vinyl } from "../lib/palette";
import { code, useRoom } from "../lib/room";
import { scaleLabel, who, type Song } from "../lib/tune";
import { CoinButton } from "./coin";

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
        <h2>Selections</h2>
        <p>
          Every song anyone has written here. Listen on your own first, then drop a coin to play it for the room. A remix says
          where it came from, and part of its coin goes back up the line.
        </p>
      </div>
      <div className="strips">
        {songs.map((s, i) => (
          <Strip key={s.id} song={s} parent={room.songs.find((p) => p.id === s.parent)} i={i} listening={listening === s.tune} />
        ))}
      </div>
    </section>
  );
}

function Strip({ song, parent, i, listening }: { song: Song; parent?: Song; i: number; listening: boolean }) {
  return (
    <motion.article
      className="ts"
      style={{ ["--c" as string]: vinyl(song.tune?.keyIndex ?? 0, song.depth) }}
      initial={{ y: 28, opacity: 0, rotate: i % 2 ? 0.6 : -0.6 }}
      whileInView={{ y: 0, opacity: 1, rotate: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ type: "spring", stiffness: 160, damping: 20, delay: (i % 4) * 0.05 }}
      whileHover={{ y: -4, rotate: i % 2 ? 0.4 : -0.4 }}
    >
      <div className="ts-body">
        <div className="ts-code">{code(song.id)}</div>
        <div className="ts-lines">
          <div className="ts-a">{song.title}</div>
          <div className="ts-who">
            <span>{who(song.name, song.composer)}</span>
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
        <CoinButton id={song.id} title={song.title} label="Play" tone="solid" />
      </div>
    </motion.article>
  );
}
