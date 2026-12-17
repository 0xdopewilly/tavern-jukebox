import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { motion } from "motion/react";
import { AtTheBar } from "./components/AtTheBar";
import { Hero } from "./components/Hero";
import { LampWall } from "./components/LampWall";
import { MiniPlayer } from "./components/MiniPlayer";
import { NightStrip } from "./components/NightStrip";
import { PullChain } from "./components/PullChain";
import { Selections } from "./components/Selections";
import { Sheet } from "./components/sheet";
import { StackBar } from "./components/StackBar";
import { Toasts } from "./components/toast";
import { Rise } from "./components/motion";
import { NETS, realmUrl } from "./lib/chain";
import { startRoom, useRoom } from "./lib/room";
import { go, interceptLinks, useRoute, type Route } from "./lib/router";
import { connect, hasAdena, useWallet } from "./lib/wallet";
import { short } from "./lib/tune";
import { toast } from "./components/toast";
import { ComposerPage } from "./pages/Composer";
import { Docs } from "./pages/Docs";
import { SongPage } from "./pages/Song";
import { Studio } from "./pages/Studio";

type Theme = "night" | "day";

const NAV = [
  ["jukebox", "Jukebox", "/"],
  ["wall", "Lamp wall", "/#wall"],
  ["night", "Tonight", "/#night"],
  ["bar", "The bar", "/#bar"],
  ["selections", "Selections", "/#selections"],
  ["studio", "Studio", "/studio"],
  ["docs", "Docs", "/docs"],
] as const;

// The home page's sections, top to bottom; each has its own pill.
const HOME_SECTIONS = ["jukebox", "wall", "night", "bar", "selections"];

export function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("tj-theme") as Theme) || "night");
  const [spy, setSpy] = useState("jukebox");
  const room = useRoom();
  const wallet = useWallet();
  const [route, routeKey] = useRoute();

  useEffect(() => startRoom(), []);
  useEffect(() => interceptLinks(), []);

  // Arriving on the home page with #section scrolls to it once it's drawn.
  useEffect(() => {
    if (route.name !== "home" || !route.hash) return;
    const id = route.hash;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 80);
    return () => clearTimeout(t);
  }, [routeKey, route]);

  useEffect(() => {
    const names: Record<Route["name"], string> = {
      home: "",
      song: "A record",
      studio: "Studio",
      composer: "Composer",
      docs: "How it works",
      missing: "Not here",
    };
    const n = names[route.name];
    document.title = n ? `${n} · Tavern Jukebox` : "Tavern Jukebox · a shared jukebox on gno.land";
  }, [route]);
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

  // On the home page the pill follows the section under the reading line,
  // 40% down the screen, checked on every scroll frame so a fast scroll
  // can't skip one. At the very bottom the last section wins.
  useEffect(() => {
    if (route.name !== "home") return;
    let raf = 0;
    const check = () => {
      raf = 0;
      const line = innerHeight * 0.4;
      let pick = HOME_SECTIONS[0];
      for (const id of HOME_SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) pick = id;
      }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) pick = HOME_SECTIONS[HOME_SECTIONS.length - 1];
      setSpy(pick);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
    };
  }, [route.name, routeKey]);

  // On a phone the pill scrolls sideways; keep the lit one in view.
  const pill = useRef<HTMLElement>(null);

  const here =
    route.name === "home"
      ? spy
      : route.name === "studio"
        ? "studio"
        : route.name === "docs"
          ? "docs"
          : route.name === "missing"
            ? ""
            : "selections";

  useEffect(() => {
    const nav = pill.current;
    const lit = nav?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!nav || !lit || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({
      left: lit.offsetLeft - (nav.clientWidth - lit.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [here]);

  // Lights: the new theme spreads out from the pull chain like lamp light.
  const toggle = (x: number, y: number) => {
    const next: Theme = theme === "night" ? "day" : "night";
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setTheme(next);
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = doc.startViewTransition(() => flushSync(() => setTheme(next)));
    vt.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`],
        },
        {
          duration: 900,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  };

  const onConnect = async () => {
    if (wallet.address) return go(`/composer/${wallet.address}`);
    if (room.source === "demo") return toast("The demo room needs no wallet. Open the site without ?net=demo to use the chain.");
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
        <a className="mark" href="/" aria-label="Tavern Jukebox, home">
          <Mark />
          <span className="mark-word">Tavern Jukebox</span>
        </a>
        <nav className="pill" aria-label="Sections" ref={pill}>
          {NAV.map(([id, label, href]) => (
            <a key={id} href={href} aria-current={here === id ? "page" : undefined}>
              {here === id && (
                <motion.span layoutId="here" className="here" transition={{ type: "spring", stiffness: 380, damping: 30 }} />
              )}
              {label}
            </a>
          ))}
        </nav>
        <div className="top-right">
          <button
            className="btn ghost"
            onClick={onConnect}
            disabled={wallet.busy}
            title={wallet.address ? "Your shelf" : undefined}
          >
            {wallet.address ? (
              short(wallet.address)
            ) : (
              <span>
                Connect<span className="wide-only"> Adena</span>
              </span>
            )}
          </button>
        </div>
      </header>
      <PullChain theme={theme} onToggle={toggle} />

      <main key={routeKey} className={`route-${route.name}`}>
        {room.note && route.name !== "home" && <p className="banner">{room.note}</p>}
        {route.name === "home" ? (
          <>
            <Hero theme={theme} />
            {room.note && <p className="banner">{room.note}</p>}
            <LampWall />
            <NightStrip />
            <AtTheBar />
            <Selections />
          </>
        ) : route.name === "song" ? (
          <SongPage id={route.id} />
        ) : route.name === "studio" ? (
          <Studio remix={route.remix} />
        ) : route.name === "composer" ? (
          <ComposerPage addr={route.addr} />
        ) : route.name === "docs" ? (
          <Docs />
        ) : (
          <Missing />
        )}
      </main>
      <footer>
        <span>Tavern Jukebox · a realm on gno.land</span>
        <nav className="foot-links" aria-label="More">
          <a href="/studio">Write a song</a>
          <a href="/docs">How it works</a>
          <a href="https://youtu.be/Zp4B-pDF7ew" target="_blank" rel="noreferrer">
            Watch the film ↗
          </a>
          <a href="https://github.com/0xdopewilly/tavern-jukebox" target="_blank" rel="noreferrer">
            Source ↗
          </a>
          {room.source !== "demo" && (
            <a href={realmUrl(room.source)} target="_blank" rel="noreferrer">
              gnoweb ↗
            </a>
          )}
          {/* A full URL, so the page reloads into the other room. */}
          {room.source === "mainnet" && <a href={`${location.origin}/?net=onyx`}>The testnet room</a>}
          {room.source === "onyx" && <a href={`${location.origin}/`}>The mainnet room</a>}
        </nav>
        <span>{room.source === "demo" ? "Demo room" : NETS[room.source].label} · no house cut, no admin</span>
      </footer>
      <MiniPlayer />
      <StackBar />
      <Sheet />
      <Toasts />
    </>
  );
}

function Missing() {
  return (
    <div className="page gone">
      <p className="mono kicker">Wrong door</p>
      <Rise as="h1" className="page-title" text="Nothing plays in here." />
      <p className="lede">This room doesn't exist. The jukebox is back through the main door.</p>
      <div className="actions">
        <a className="btn brass" href="/">
          Back to the jukebox
        </a>
      </div>
    </div>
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
