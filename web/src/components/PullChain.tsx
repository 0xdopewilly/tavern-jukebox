import { useRef } from "react";
import { animate, motion, useMotionValue, useSpring, useTransform } from "motion/react";

/** The lamp's pull chain. Pull it (or press it) to switch the lights; it
 * swings after you let go. */
export function PullChain({ theme, onToggle }: { theme: "night" | "day"; onToggle: (x: number, y: number) => void }) {
  const pull = useMotionValue(0);
  const swing = useMotionValue(0);
  const y = useSpring(pull, { stiffness: 420, damping: 14, mass: 0.7 });
  const rot = useSpring(swing, { stiffness: 90, damping: 4, mass: 0.6 });
  const knob = useRef<SVGGElement>(null);
  const start = useRef<{ y: number; x: number } | null>(null);
  const len = 96;
  const knobY = useTransform(y, (v) => len + v);

  const fire = () => {
    const r = knob.current?.getBoundingClientRect();
    onToggle(r ? r.left + r.width / 2 : innerWidth - 40, r ? r.top + r.height / 2 : 100);
  };

  const release = (dy: number, dx: number) => {
    if (dy > 14) fire();
    pull.set(0);
    // Let go: the chain swings a little, then settles.
    swing.set(Math.max(-14, Math.min(14, -dx * 0.6 + (dy > 14 ? 9 : 0))));
    setTimeout(() => swing.set(0), 40);
  };

  return (
    <motion.div
      className="chain"
      style={{ rotate: rot }}
      role="button"
      tabIndex={0}
      aria-label={theme === "night" ? "Turn the lights up" : "Dim the lights"}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          animate(pull, [0, 26, 0], { duration: 0.35 });
          release(26, 0);
        }
      }}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        start.current = { y: e.clientY, x: e.clientX };
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const dy = Math.max(0, Math.min(44, e.clientY - start.current.y));
        pull.set(dy);
        swing.set(Math.max(-10, Math.min(10, (start.current.x - e.clientX) * 0.25)));
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        const dy = e.clientY - start.current.y;
        const dx = e.clientX - start.current.x;
        start.current = null;
        // A plain tap counts as a pull.
        if (Math.abs(dy) < 4 && Math.abs(dx) < 4) {
          animate(pull, [0, 24, 0], { duration: 0.32 });
          release(24, 0);
        } else release(dy, dx);
      }}
    >
      <svg width="28" height={len + 70} viewBox={`0 0 28 ${len + 70}`}>
        <motion.g>
          {Array.from({ length: 15 }, (_, i) => (
            <motion.circle
              key={i}
              cx={14}
              r={2.1}
              fill="var(--ink-3)"
              cy={useTransform(y, (v) => 4 + i * ((len - 8 + v) / 14))}
            />
          ))}
        </motion.g>
        <motion.g ref={knob} style={{ y: knobY }}>
          <path d="M14 0 C 9 6, 7 14, 7 20 a7 7 0 0 0 14 0 C21 14, 19 6, 14 0z" fill="var(--brass)" />
          <circle cx="11.5" cy="17" r="2" fill="rgba(255,255,255,.45)" />
        </motion.g>
      </svg>
    </motion.div>
  );
}
