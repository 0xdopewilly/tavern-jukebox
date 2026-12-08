import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { motion } from "motion/react";
import { Hero } from "./components/Hero";
import { LampWall } from "./components/LampWall";
import { MiniPlayer } from "./components/MiniPlayer";
import { NightStrip } from "./components/NightStrip";
import { PullChain } from "./components/PullChain";
import { Selections } from "./components/Selections";
import { Toasts } from "./components/toast";
import { NETS } from "./lib/chain";
import { startRoom, useRoom } from "./lib/room";
import { connect, hasAdena, useWallet } from "./lib/wallet";
import { short } from "./lib/tune";
import { toast } from "./components/toast";

type Theme = "night" | "day";

const NAV = [
  ["jukebox", "Jukebox"],
  ["wall", "Lamp wall"],
  ["selections", "Selections"],
  ["night", "Tonight"],
] as const;

export function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("tj-theme") as Theme) || "night");
  const [here, setHere] = useState("jukebox");
  const room = useRoom();
  const wallet = useWallet();

  useEffect(() => startRoom(), []);
  useEffect(() => {
    const on = () => document.documentElement.classList.toggle("scrolled", scrollY > 40);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("tj-theme", theme);
  }, [theme]);

  // The pill follows the section in view.
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setHere(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    NAV.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  // Lights: the new theme spreads out from the pull chain like lamp light.
  const toggle = (x: number, y: number) => {
    const next: Theme = theme === "night" ? "day" : "night";
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setTheme(next);
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = doc.startViewTransition(() => flushSync(() => setTheme(next)));
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    });
  };

  const onConnect = async () => {
    if (room.source === "demo") return toast("The demo room needs no wallet. Once the jukebox is on Onyx, Adena connects here.");
    if (!hasAdena()) return toast("Install the Adena wallet to pay from this page, or use the gnoweb links on each record.");
    try {
      await connect(room.source);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <>
      <header className="top">
        <a className="mark" href="#jukebox" aria-label="Tavern Jukebox, home">
          <Mark />
          <span className="mark-word">Tavern Jukebox</span>
        </a>
        <nav className="pill" aria-label="Sections">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={here === id ? "page" : undefined}>
              {here === id && <motion.span layoutId="here" className="here" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
              {label}
            </a>
          ))}
        </nav>
        <div className="top-right">
          <button className="btn ghost" onClick={onConnect} disabled={wallet.busy}>
            {wallet.address ? short(wallet.address) : (
              <span>
                Connect<span className="wide-only"> Adena</span>
              </span>
            )}
          </button>
        </div>
      </header>
      <PullChain theme={theme} onToggle={toggle} />

      <main>
        <Hero theme={theme} />
        {room.note && <p className="banner">{room.note}</p>}
        <LampWall />
        <NightStrip />
        <Selections />
      </main>
      <footer>
        <span>Tavern Jukebox · a realm on gno.land</span>
        <span>
          {room.source === "demo" ? "Demo room" : NETS[room.source].label} · no house cut, no admin
        </span>
      </footer>
      <MiniPlayer />
      <Toasts />
    </>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 26 26" aria-hidden>
      <circle cx="13" cy="13" r="12" fill="var(--ink)" />
      <circle cx="13" cy="13" r="8.6" fill="none" stroke="var(--bg)" strokeOpacity=".25" />
      <circle cx="13" cy="13" r="6" fill="none" stroke="var(--bg)" strokeOpacity=".25" />
      <circle cx="13" cy="13" r="3.6" fill="var(--vinyl)" />
      <circle cx="13" cy="13" r="1" fill="var(--bg)" />
    </svg>
  );
}
