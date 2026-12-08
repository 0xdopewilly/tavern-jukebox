import { openQueue } from "./actions";

/** Opens the coin sheet for a song. */
export function CoinButton({
  id,
  title,
  keyIndex = 0,
  parentTitle,
  label = "Drop a coin",
  tone = "brass",
}: {
  id: number;
  title: string;
  keyIndex?: number;
  parentTitle?: string;
  label?: string;
  tone?: "brass" | "solid";
}) {
  return (
    <button className={`btn ${tone} coin-btn`} onClick={() => openQueue({ id, title, keyIndex, parentTitle })}>
      <span className="slot" aria-hidden />
      {label} · 1 GNOT
    </button>
  );
}
