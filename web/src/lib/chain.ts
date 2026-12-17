import type { FeedEvent, Now, Regular, Song } from "./tune";

export type Net = "mainnet" | "onyx" | "local";
export type Source = Net | "demo";

const ONYX_PKG = "gno.land/r/nym-jukebox777/jukebox/v2";

// On mainnet a realm lives under its deployer's address: the same key that
// deployed on Onyx.
export const NETS: Record<Net, { rpc: string; chainId: string; gnoweb: string; label: string; pkg: string }> = {
  mainnet: {
    rpc: "https://rpc.gno.land:443",
    chainId: "gnoland-1",
    gnoweb: "https://gno.land",
    label: "gno.land mainnet",
    pkg: "gno.land/r/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/jukebox",
  },
  onyx: {
    rpc: "https://rpc.onyx.testnets.gno.land:443",
    chainId: "onyx-1",
    gnoweb: "https://onyx.testnets.gno.land",
    label: "Onyx testnet",
    pkg: ONYX_PKG,
  },
  local: {
    rpc: "http://127.0.0.1:26657",
    chainId: "dev",
    gnoweb: "http://127.0.0.1:8888",
    label: "local chain",
    pkg: import.meta.env.VITE_PKG || ONYX_PKG,
  },
};

const isNet = (s: string | null | undefined): s is Net => s === "mainnet" || s === "onyx" || s === "local";

/** The room a visitor lands in when the address doesn't name one. */
export const DEFAULT_NET: Net = isNet(import.meta.env.VITE_NET) ? import.meta.env.VITE_NET : "mainnet";

/** The realm's gnoweb page on a network. */
export const realmUrl = (net: Net) => `${NETS[net].gnoweb}/r/${NETS[net].pkg.replace("gno.land/r/", "")}`;

/** ?net=mainnet|onyx|local|demo, else the default network with a demo fallback. */
export function wantedSource(): Source {
  const q = new URLSearchParams(location.search).get("net");
  return q === "demo" || isNet(q) ? q : DEFAULT_NET;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (s: string) => btoa(String.fromCharCode(...enc.encode(s)));
const unb64 = (s: string) => dec.decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

/** Turns qeval's `("…" string)` / `(12 int64)` output into a plain value. */
function unwrap(raw: string): string {
  const str = raw.match(/^\("([\s\S]*)" string\)\s*$/);
  if (str) return JSON.parse(`"${str[1].replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1")}"`);
  const num = raw.match(/^\((-?\d+) \w+\)\s*$/);
  if (num) return num[1];
  throw new Error(`unexpected query result: ${raw.slice(0, 80)}`);
}

/** Onyx's public RPC sits in front of several nodes, and now and then one
 * hangs, fails or lags behind. Each read gets a deadline and two more tries,
 * which usually land on a healthy node. */
export async function qeval(net: Net, expr: string, signal?: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await qevalOnce(net, expr, withDeadline(signal, 12_000));
    } catch (e) {
      // "Too many requests" means wait for the next poll, not try again now.
      if (signal?.aborted || attempt === 2 || (e as Error).message === BUSY) throw e;
      await new Promise((r) => setTimeout(r, 400 + attempt * 800));
    }
  }
}

const BUSY = "the chain's RPC is busy; trying again shortly";

function withDeadline(signal: AbortSignal | undefined, ms: number): AbortSignal | undefined {
  if (typeof AbortSignal.timeout !== "function") return signal;
  const t = AbortSignal.timeout(ms);
  if (!signal) return t;
  return typeof AbortSignal.any === "function" ? AbortSignal.any([signal, t]) : signal;
}

async function qevalOnce(net: Net, expr: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(NETS[net].rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "abci_query",
      params: { path: "vm/qeval", data: b64(`${NETS[net].pkg}.${expr}`) },
    }),
    signal,
  });
  if (res.status === 429) throw new Error(BUSY);
  const body = await res.json();
  const base = body?.result?.response?.ResponseBase;
  if (!base) throw new Error(body?.error?.message || "no response from the chain");
  if (base.Error) throw new Error(base.Log || "the query failed");
  return unwrap(unb64(base.Data));
}

/** The chain's going gas price, in ugnot per unit of gas. */
export async function gasPrice(net: Net): Promise<number> {
  try {
    const res = await fetch(NETS[net].rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "abci_query",
        params: { path: "auth/gasprice", data: "" },
      }),
    });
    const base = (await res.json())?.result?.response?.ResponseBase;
    const gp = JSON.parse(unb64(base.Data)) as { gas: string; price: string };
    const per = parseInt(gp.price, 10) / Number(gp.gas);
    return per > 0 && Number.isFinite(per) ? per : 0.001;
  } catch {
    return 0.001; // Onyx's floor: 1 ugnot per 1000 gas
  }
}

const q = (s: string) => JSON.stringify(s);

export const reads = {
  now: async (net: Net, signal?: AbortSignal) => JSON.parse(await qeval(net, "NowJSON()", signal)) as Now,
  songs: async (net: Net, order: "new" | "top" | "tips", offset = 0, limit = 50) =>
    JSON.parse(await qeval(net, `SongsJSON(${q(order)},${offset},${limit})`)) as { total: number; songs: Song[] },
  song: async (net: Net, id: number) => JSON.parse(await qeval(net, `SongJSON(${id})`)) as Song | null,
  composer: async (net: Net, addr: string) =>
    JSON.parse(await qeval(net, `ComposerJSON(${q(addr)})`)) as {
      address: string;
      name: string;
      claimable: number;
      earned: number;
      played?: number;
      tipped?: number;
      spent?: number;
      last?: number;
      songs: Song[];
    },
  feed: async (net: Net, limit = 40) => JSON.parse(await qeval(net, `FeedJSON(${limit})`)) as FeedEvent[],
  regulars: async (net: Net, limit = 8) =>
    JSON.parse(await qeval(net, `PatronsJSON(${limit})`)) as {
      total: number;
      patrons: Regular[];
    },
  stats: async (net: Net) =>
    JSON.parse(await qeval(net, "StatsJSON()")) as {
      songs: number;
      paidIn: number;
      claimed: number;
      owed: number;
      queuePrice: number;
      minTip: number;
      remixShare: number;
      patrons?: number;
    },
};
