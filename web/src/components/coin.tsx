import { useRef } from "react";
import { animate } from "motion/react";
import { engine } from "../lib/audio";
import { refreshRoom, roomNow } from "../lib/room";
import { call, connect, hasAdena, txlink, useWallet } from "../lib/wallet";
import { toast } from "./toast";

const PRICE = 1_000_000;

/** Drops a coin for a song: the coin falls into the slot, clinks, and the
 * wallet asks to send 1 GNOT. */
export function CoinButton({ id, title, label = "Drop a coin", tone = "brass" }: { id: number; title: string; label?: string; tone?: "brass" | "solid" }) {
  const coin = useRef<HTMLSpanElement>(null);
  const wallet = useWallet();

  async function drop() {
    if (coin.current) {
      const el = coin.current;
      animate(el, { y: [0, 30, 38], rotateX: [0, 360, 540], opacity: [1, 1, 0] }, { duration: 0.55, ease: [0.5, 0, 0.75, 0] });
    }
    setTimeout(() => engine.clink(), 360);
    const { source } = roomNow();
    if (source === "demo") {
      toast(`This is the demo room, so the coin is pretend. On Onyx, 1 GNOT puts “${title}” on the stack for everyone, and it all goes to the composer.`);
      return;
    }
    if (!hasAdena()) {
      window.open(txlink(source, "Queue", { id: String(id) }, PRICE), "_blank", "noopener");
      toast("No Adena here, so gnoweb opened the same call in a new tab.");
      return;
    }
    try {
      if (!wallet.address) await connect(source);
      await call("Queue", [String(id)], PRICE);
      toast(`Paid. “${title}” joins the stack.`);
      refreshRoom();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  return (
    <button className={`btn ${tone} coin-btn`} onClick={drop} disabled={wallet.busy}>
      <span className="slot" aria-hidden />
      <span className="coin" ref={coin} style={{ opacity: 0 }} aria-hidden />
      {label} · 1 GNOT
    </button>
  );
}
