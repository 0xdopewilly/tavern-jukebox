import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";

let msg: { id: number; text: string } | null = null;
const subs = new Set<() => void>();
let timer = 0;

export function toast(text: string) {
  msg = { id: Date.now(), text };
  subs.forEach((f) => f());
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    msg = null;
    subs.forEach((f) => f());
  }, 5200);
}

export function Toasts() {
  const m = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => msg,
  );
  return (
    <AnimatePresence>
      {m && (
        <motion.div
          key={m.id}
          className="toast"
          role="status"
          initial={{ y: 30, opacity: 0, x: "-50%" }}
          animate={{ y: 0, opacity: 1, x: "-50%" }}
          exit={{ y: 20, opacity: 0, x: "-50%" }}
          transition={{ type: "spring", stiffness: 260, damping: 24 }}
        >
          {m.text}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
