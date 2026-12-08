import { useSyncExternalStore } from "react";
import { NETS, PKG, type Net } from "./chain";

// Adena is gno.land's browser wallet. Without it, every action falls back to
// a gnoweb link that opens the same call in the chain's own page.

type AdenaRes<T = unknown> = { code: number; status: string; type: string; message: string; data: T };
type Adena = {
  AddEstablish(name: string): Promise<AdenaRes>;
  GetAccount(): Promise<AdenaRes<{ address: string; chainId: string; coins: string }>>;
  SwitchNetwork(chainId: string): Promise<AdenaRes>;
  AddNetwork(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaRes>;
  DoContract(tx: {
    messages: { type: "/vm.m_call"; value: { caller: string; send: string; pkg_path: string; func: string; args: string[] } }[];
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

type WalletState = { address: string | null; chainId: string | null; busy: boolean };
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
        await a.AddNetwork({ chainId: want, chainName: NETS[net].label, rpcUrl: NETS[net].rpc });
        await a.SwitchNetwork(want);
      }
      acc = await a.GetAccount();
    }
    set({ address: acc.data?.address ?? null, chainId: acc.data?.chainId ?? null });
  } finally {
    set({ busy: false });
  }
}

export async function call(func: string, args: string[], sendUgnot = 0) {
  const a = window.adena;
  if (!a || !state.address) throw new Error("Connect Adena first.");
  const res = await a.DoContract({
    messages: [
      {
        type: "/vm.m_call",
        value: { caller: state.address, send: sendUgnot ? `${sendUgnot}ugnot` : "", pkg_path: PKG, func, args },
      },
    ],
    gasFee: 1_000_000,
    gasWanted: 30_000_000,
  });
  if (res.status !== "success") throw new Error(res.message || "The wallet didn't send it.");
  return res.data.hash;
}

/** The same call as a gnoweb page, for people without Adena. */
export function txlink(net: Net, func: string, args: Record<string, string>, sendUgnot = 0) {
  const path = PKG.replace(/^gno\.land/, "");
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
