import { Fragment, useEffect, useRef, type ElementType, type ReactNode } from "react";

// The motion kit, after the gno.land faucet hub: letters rise into place, cards
// slide in with a small overshoot, and cards lean toward the cursor under a
// moving light.

const fine = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A headline whose letters rise one after another. `when` replays it. */
export function Rise({
  as: Tag = "h2",
  text,
  className = "",
  inView = false,
  spread = 0.4,
}: {
  as?: ElementType;
  text: string;
  className?: string;
  inView?: boolean;
  spread?: number;
}) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    if (!inView || still()) {
      node.classList.add("go");
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          node.classList.add("go");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [inView, text]);

  const letters = [...text].length;
  const step = letters > 1 ? spread / (letters - 1) : 0;
  let i = 0;
  return (
    <Tag ref={el} className={`rise ${className}`} aria-label={text}>
      {text.split(" ").map((w, wi, all) => (
        <Fragment key={wi}>
          <span className="w" aria-hidden>
            {[...w].map((ch) => (
              <span className="l" key={i} style={{ ["--d" as string]: `${(i++ * step).toFixed(3)}s` }}>
                {ch}
              </span>
            ))}
          </span>
          {wi < all.length - 1 && " "}
        </Fragment>
      ))}
    </Tag>
  );
}

/** The faucet card's lean: eases toward the cursor, lights up where it points,
 * and casts a soft shadow the other way. */
export function useTilt<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !fine() || still()) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let over = false;
    const frame = () => {
      x += (tx - x) * 0.09;
      y += (ty - y) * 0.09;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--ry", `${(x / 18).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-y / 22).toFixed(2)}deg`);
      el.style.setProperty("--tx", `${(x / 50).toFixed(2)}px`);
      el.style.setProperty("--ty", `${(y / 50).toFixed(2)}px`);
      el.style.setProperty("--mx", `${(((x + r.width / 2) / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(((y + r.height / 2) / r.height) * 100).toFixed(1)}%`);
      if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3 || over) raf = requestAnimationFrame(frame);
      else raf = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = e.clientX - r.left - r.width / 2;
      ty = e.clientY - r.top - r.height / 2;
      over = true;
      el.classList.add("lit");
      kick();
    };
    const leave = () => {
      tx = 0;
      ty = 0;
      over = false;
      el.classList.remove("lit");
      kick();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);
  return ref;
}

/** Slides children in from the right with the faucet's overshoot, one after
 * another, when they scroll into view. */
export function Arrive({ children, className = "", as: Tag = "div" }: { children: ReactNode; className?: string; as?: ElementType }) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    Array.from(node.children).forEach((c, i) => {
      const h = c as HTMLElement;
      if (!h.style.getPropertyValue("--i")) h.style.setProperty("--i", String(i));
    });
    if (still()) return void node.classList.add("go");
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          node.classList.add("go");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={el} className={`arrive ${className}`}>
      {children}
    </Tag>
  );
}
