/**
 * Pool fee assumptions by CoinGecko dex id. CoinGecko does not publish pool fee tiers, so these are ASSUMPTIONS,
 * shown as such in the UI and editable by the user. Sources: each DEX's public docs (see docs/METHODOLOGY.md).
 */
export const DEX_FEES: Record<string, { bps: number; note: string; poolType: "constant-product" | "concentrated" | "bonding-curve" | "unknown" }> = {
  pumpswap: { bps: 30, note: "PumpSwap: 0.30% assumed (fee tiers vary by market cap since 2025)", poolType: "constant-product" },
  "pump-fun": { bps: 100, note: "Pump.fun bonding curve: ~1% assumed; curve is not x*y=k exactly", poolType: "bonding-curve" },
  raydium: { bps: 25, note: "Raydium AMM v4: 0.25%", poolType: "constant-product" },
  "raydium-cp": { bps: 25, note: "Raydium CPMM: 0.25% assumed (tier set per pool)", poolType: "constant-product" },
  "raydium-launchlab": { bps: 100, note: "Raydium LaunchLab curve: ~1% assumed", poolType: "bonding-curve" },
  "raydium-clmm": { bps: 25, note: "Raydium CLMM: 0.25% assumed (tier set per pool)", poolType: "concentrated" },
  orca: { bps: 30, note: "Orca Whirlpools: 0.30% assumed (tiers 0.01%–2%)", poolType: "concentrated" },
  "meteora": { bps: 30, note: "Meteora DLMM: 0.30% assumed (dynamic fee, can be higher in volatility)", poolType: "concentrated" },
  "meteora-damm-v2": { bps: 30, note: "Meteora DAMM v2: 0.30% assumed (may have a decaying anti-sniper fee)", poolType: "constant-product" },
  "meteora-dbc": { bps: 100, note: "Meteora DBC curve: ~1% assumed", poolType: "bonding-curve" },
};
/**
 * PumpSwap canonical-pool fee ladder (pump.fun Fees page as summarised by pumpfyi.com, 17 Oct 2026):
 * market cap = price in SOL × 1e9 tokens. Selected tiers: 0–420 SOL 1.25%, 420–1,470 1.20%, 4,420–9,820 1.00%,
 * 29,470–34,380 0.75%, 68,770–73,681 0.45%, ≥98,240 0.30%. Between published tiers we use the next-lower published tier's fee
 * (conservative: never lower than the true fee by more than one 0.05% step).
 */
const PUMP_LADDER: [number, number][] = [[0, 125], [420, 120], [4420, 100], [29470, 75], [68770, 45], [98240, 30]];
export function pumpswapCanonicalFeeBps(mcapSol: number): number {
  let bps = 125; for (const [from, b] of PUMP_LADDER) if (mcapSol >= from) bps = b; return bps;
}
export function feeForPool(dex: string, ctx: { tokenMint: string; quoteMint: string; tokenPriceUsd: number | null; solUsd: number | null }) {
  if (dex === "pumpswap" && ctx.tokenMint.endsWith("pump") && ctx.quoteMint === "So11111111111111111111111111111111111111112" && ctx.tokenPriceUsd && ctx.solUsd) {
    const mcapSol = (ctx.tokenPriceUsd / ctx.solUsd) * 1e9;
    const bps = pumpswapCanonicalFeeBps(mcapSol);
    return { bps, note: `PumpSwap canonical pool: ${(bps / 100).toFixed(2)}% from the market-cap fee ladder (market cap ≈ ${Math.round(mcapSol).toLocaleString("en-US")} SOL)`, poolType: "constant-product" as const };
  }
  return feeFor(dex);
}
export const feeFor = (dex: string) => DEX_FEES[dex] ?? { bps: 30, note: `${dex}: fee unknown, 0.30% assumed`, poolType: "unknown" as const };
/** Base fee 5,000 lamports + an assumed 100,000-lamport priority fee per swap transaction. */
export const NETWORK_FEE_SOL = 0.000105;
