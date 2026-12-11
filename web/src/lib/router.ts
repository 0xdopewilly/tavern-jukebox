import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

// Plain path routes: /, /song/4, /remix/4, /studio, /composer/g1…, /docs.
// gnoweb links straight to /song/<id> and /remix/<id>.

export type Route =
  | { name: "home"; hash: string }
  | { name: "song"; id: number }
  | { name: "studio"; remix: number | null }
  | { name: "composer"; addr: string }
  | { name: "docs" }
  | { name: "missing" };

export function parse(path: string, hash = ""): Route {
  const p = path.replace(/\/+$/, "") || "/";
  let m: RegExpMatchArray | null;
  if (p === "/") return { name: "home", hash };
  if ((m = p.match(/^\/song\/(\d+)$/))) return { name: "song", id: Number(m[1]) };
  if ((m = p.match(/^\/remix\/(\d+)$/))) return { name: "studio", remix: Number(m[1]) };
  if (p === "/studio") return { name: "studio", remix: null };
  if ((m = p.match(/^\/composer\/(g1[a-z0-9]{38})$/))) return { name: "composer", addr: m[1] };
  if (p === "/docs") return { name: "docs" };
  return { name: "missing" };
}

let route = parse(location.pathname, location.hash.slice(1));
let key = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

addEventListener("popstate", () => {
  swap(() => {
    route = parse(location.pathname, location.hash.slice(1));
    key++;
  });
});

/** Moves to a path. The page change rides a view transition where the
 * browser has one: the old page sinks back, the new one is wiped in. */
export function go(to: string) {
  const url = new URL(to, location.href);
  if (url.origin !== location.origin) return void (location.href = to);
  const same = url.pathname === location.pathname;
  history.pushState(null, "", url.pathname + url.search + url.hash);
  if (same) {
    route = parse(url.pathname, url.hash.slice(1));
    emit();
    // Same page: a hash scrolls to its section, no hash goes back to the top
    // (e.g. "Back to the room" from the selections on the home page).
    if (url.hash) document.getElementById(url.hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
    else scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  swap(() => {
    route = parse(url.pathname, url.hash.slice(1));
    key++;
    scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  });
}

function swap(change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    change();
    emit();
    return;
  }
  document.documentElement.dataset.vt = "page";
  const vt = doc.startViewTransition(() => flushSync(() => {
    change();
    emit();
  })) as { finished: Promise<void> };
  vt.finished.finally(() => delete document.documentElement.dataset.vt);
}

/** Catches clicks on same-site links so pages change without a reload. */
export function interceptLinks() {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest("a");
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    const href = a.getAttribute("href");
    if (!href || href.startsWith("http") || href.startsWith("mailto:")) return;
    e.preventDefault();
    go(href);
  });
}

export function useRoute(): [Route, number] {
  const r = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => route,
  );
  return [r, key];
}
