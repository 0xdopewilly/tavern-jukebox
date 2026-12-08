import { AnimatePresence, motion } from "motion/react";
import { MAX_PICKS, inStack, toggleStack, useStack, type Pick } from "../lib/crate";
import { vinyl } from "../lib/palette";
import { openStack } from "./actions";
import { toast } from "./toast";

/** The records you've picked, waiting by the slot. One tap pays for all. */
export function StackBar() {
  const picks = useStack();
  const n = picks.length;
  return (
    <AnimatePresence>
      {n > 0 && (
        <motion.button
          className="stackbar"
          onClick={openStack}
          initial={{ y: 90, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 90, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 24 }}
          aria-label={`Your stack: ${n} record${n > 1 ? "s" : ""}. Pay for them all at once.`}
        >
          <span className="stackbar-discs" aria-hidden>
            {picks.slice(-5).map((p, i) => (
              <motion.i
                key={p.id}
                layout
                initial={{ scale: 0.3, y: -24, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                style={{ ["--c" as string]: vinyl(p.keyIndex, p.depth), zIndex: i }}
              />
            ))}
          </span>
          <span className="stackbar-text">
            <b>
              {n} record{n > 1 ? "s" : ""} · {n} GNOT
            </b>
            <span className="mono">one signature</span>
          </span>
          <span className="stackbar-go">Play them all</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/** The small + that puts a record on your stack. */
export function StackToggle({ pick, className = "" }: { pick: Pick; className?: string }) {
  useStack();
  const on = inStack(pick.id);
  return (
    <button
      className={`stack-toggle ${on ? "on" : ""} ${className}`}
      onClick={() => {
        if (!toggleStack(pick)) toast(`Your stack holds ${MAX_PICKS} records at a time. Play those first.`);
      }}
      aria-pressed={on}
      aria-label={on ? `Take ${pick.title} off your stack` : `Add ${pick.title} to your stack`}
      title={on ? "On your stack" : "Add to your stack, pay for several at once"}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
        {on ? (
          <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
