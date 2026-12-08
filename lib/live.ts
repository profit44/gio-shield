import "server-only";
import { analyze } from "./analyze";
import { CoinGeckoError } from "./cg/client";
import { getSnapshots } from "./data";
import type { ShieldReport } from "./types";

/** Run a live analysis with a time limit and turn failures into a plain-language reason. */
export async function liveAnalysis(address: string, timeoutMs = 25_000): Promise<{ report: ShieldReport | null; error: string | null; notFound: boolean }> {
  if (!process.env.COINGECKO_API_KEY) return { report: null, error: "Live CoinGecko data is not configured on this deployment yet (the owner still has to add the API key).", notFound: false };
  try {
    const report = await Promise.race([
      analyze(address, { snapshots: getSnapshots }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs)),
    ]);
    return { report, error: null, notFound: false };
  } catch (e) {
    if (e instanceof CoinGeckoError) {
      if (e.status === 404) return { report: null, error: "CoinGecko has no Solana token or pool with this address.", notFound: true };
      if (e.status === 401 || e.status === 403) return { report: null, error: "CoinGecko rejected this deployment's API key, so live data is unavailable.", notFound: false };
      if (e.status === 429) return { report: null, error: "CoinGecko rate limit reached. Try again in a minute.", notFound: false };
      return { report: null, error: `CoinGecko is not responding normally (HTTP ${e.status}).`, notFound: false };
    }
    return { report: null, error: (e as Error).message === "timeout" ? "The live analysis took too long (upstream APIs slow)." : "Live analysis failed: " + (e as Error).message, notFound: false };
  }
}
