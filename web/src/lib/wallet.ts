import { useSyncExternalStore } from "react";
import { NETS, gasPrice, type Net } from "./chain";

// Adena is gno.land's browser wallet. Without it, every action falls back to
// a gnoweb link that opens the same call in the chain's own page.

type AdenaRes<T = unknown> = {
  code: number;
  status: string;
  type: string;
  message: string;
  data: T;
};
type Adena = {
  AddEstablish(name: string): Promise<AdenaRes>;
  GetAccount(): Promise<AdenaRes<{ address: string; chainId: string; coins: string }>>;
  SwitchNetwork(chainId: string): Promise<AdenaRes>;
  AddNetwork(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaRes>;
  DoContract(tx: {
    messages: {
      type: "/vm.m_call";
      value: {
        caller: string;
        send: string;
        pkg_path: string;
        func: string;
        args: string[];
      };
    }[];
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }): Promise<AdenaRes<{ hash: string }>>;
};

declare global {
  interface Window {
    adena?: Adena;
  }
}

type WalletState = {
  address: string | null;
  chainId: string | null;
  busy: boolean;
};
let state: WalletState = { address: null, chainId: null, busy: false };
const subs = new Set<() => void>();
const set = (s: Partial<WalletState>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};

export const hasAdena = () => typeof window !== "undefined" && !!window.adena;

export async function connect(net: Net) {
  const a = window.adena;
  if (!a) throw new Error("Adena isn't installed in this browser.");
  set({ busy: true });
  try {
    await a.AddEstablish("Tavern Jukebox");
    let acc = await a.GetAccount();
    const want = NETS[net].chainId;
    if (acc.data?.chainId !== want) {
      const sw = await a.SwitchNetwork(want);
      if (sw.status !== "success") {
        await a.AddNetwork({
          chainId: want,
          chainName: NETS[net].label,
          rpcUrl: NETS[net].rpc,
        });
        await a.SwitchNetwork(want);
      }
      acc = await a.GetAccount();
    }
    set({
      address: acc.data?.address ?? null,
      chainId: acc.data?.chainId ?? null,
    });
  } finally {
    set({ busy: false });
  }
}

export type Call = { func: string; args: string[]; send?: number };

// Gas with room to spare: [the call on its own, each extra one in the same
// transaction]. Measured on a dev chain: one Queue with a dedication 11–19M
// (more as the queue fills), six Queues in one transaction about 26M.
const GAS: Record<string, [number, number]> = {
  Queue: [28_000_000, 8_000_000],
  Tip: [24_000_000, 6_000_000],
  Claim: [20_000_000, 8_000_000],
  Publish: [45_000_000, 35_000_000],
  Remix: [50_000_000, 38_000_000],
};
const gasOf = (func: string) => GAS[func] ?? [40_000_000, 30_000_000];

/** The gas a transaction of these calls asks for: the costliest call in
 * full, every other at its extra rate. */
export function gasFor(calls: Call[]) {
  if (!calls.length) return 0;
  const firsts = calls.map((c) => gasOf(c.func)[0] - gasOf(c.func)[1]);
  const extras = calls.reduce((n, c) => n + gasOf(c.func)[1], 0);
  return Math.min(250_000_000, Math.max(...firsts) + extras);
}

/** Sends one or more realm calls as a single transaction: one signature in
 * Adena, and if any call fails none of them happen. */
export async function callMany(net: Net, calls: Call[]) {
  const a = window.adena;
  if (!a || !state.address) throw new Error("Connect Adena first.");
  const gasWanted = gasFor(calls);
  // Offer a little over the going rate rather than a flat fee.
  const gasFee = Math.ceil(gasWanted * (await gasPrice(net)) * 1.3);
  const res = await a.DoContract({
    messages: calls.map((c) => ({
      type: "/vm.m_call" as const,
      value: {
        caller: state.address!,
        send: c.send ? `${c.send}ugnot` : "",
        pkg_path: NETS[net].pkg,
        func: c.func,
        args: c.args,
      },
    })),
    gasFee,
    gasWanted,
  });
  if (res.status !== "success") throw new Error(res.message || "The wallet didn't send it.");
  return res.data.hash;
}

/** The same call as a gnoweb page, for people without Adena. */
export function txlink(net: Net, func: string, args: Record<string, string>, sendUgnot = 0) {
  const path = NETS[net].pkg.replace(/^gno\.land/, "");
  const q = new URLSearchParams({ func, ...args });
  if (sendUgnot) q.set(".send", `${sendUgnot}ugnot`);
  return `${NETS[net].gnoweb}${path}$help&${q.toString()}`;
}

export function useWallet() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}
