import type { JupiterCheck } from "./types";
import { USDC } from "./solana/rpc";
/**
 * Independent cross-check of the Reality Check: Jupiter's public quote API (read-only, no key, no transaction built).
 * Buys the token with USDC across all routes, then quotes selling the received amount straight back to USDC.
 */
export const JUP_BASE = process.env.JUPITER_QUOTE_URL ?? "https://lite-api.jup.ag/swap/v1/quote";
export async function jupiterRoundTrip(tokenMint: string, tokenDecimals: number, spendUsd: number, fetchImpl: typeof fetch = fetch): Promise<JupiterCheck> {
  const observedAt = new Date().toISOString();
  const base: JupiterCheck = { observedAt, spendUsd, ok: false, outTokens: null, priceImpactPct: null, route: [], sellBackQuote: null, roundTripPct: null, note: "" };
  if (tokenMint === USDC) return { ...base, note: "Token is USDC." };
  try {
    const q = async (inM: string, outM: string, amt: string) => {
      const r = await fetchImpl(`${JUP_BASE}?inputMint=${inM}&outputMint=${outM}&amount=${amt}&slippageBps=100&swapMode=ExactIn`, { cache: "no-store", signal: AbortSignal.timeout(8000) } as RequestInit);
      if (!r.ok) throw new Error(`Jupiter ${r.status}`);
      return r.json() as Promise<any>;
    };
    const buy = await q(USDC, tokenMint, String(Math.round(spendUsd * 1e6)));
    const out = BigInt(buy.outAmount);
    const sell = await q(tokenMint, USDC, out.toString());
    const back = Number(sell.outAmount) / 1e6;
    return { ...base, ok: true, outTokens: Number(out) / 10 ** tokenDecimals, priceImpactPct: Number(buy.priceImpactPct) * 100,
      route: (buy.routePlan ?? []).map((r: any) => r.swapInfo?.label).filter(Boolean), sellBackQuote: back, roundTripPct: ((spendUsd - back) / spendUsd) * 100,
      note: "Jupiter routes across many pools, so it can beat a single-pool estimate. Quotes exclude network fees." };
  } catch (e) { return { ...base, note: "Jupiter quote unavailable: " + (e as Error).message }; }
}
