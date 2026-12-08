import type { PoolView, ShieldReport } from "./types";
import { feeForPool } from "./engine/fees";
export interface PoolOption { key: string; label: string; quoteSymbol: string; quoteReserve: number; tokenReserve: number; quotePriceUsd: number; feeBps: number; feeNote: string; poolType: string }
/** Options for the Reality Check pool selector: each top pool with reserves, plus all of them combined (closer to an aggregator). */
export function poolOptions(r: ShieldReport): PoolOption[] {
  const ri = r.reality; if (!ri) return [];
  const px = ri.tokenPriceUsd;
  const opt = (p: PoolView): PoolOption | null => {
    if (!p.quoteReserve || !p.quotePriceUsd || !px) return null;
    const f = p.address === ri.pool ? { bps: ri.feeBps, note: ri.feeSource, poolType: ri.poolType } : feeForPool(p.dex, { tokenMint: r.token.address, quoteMint: p.quoteMint, tokenPriceUsd: p.tokenPriceUsd, solUsd: ri.solUsd });
    return { key: p.address, quoteSymbol: p.quoteSymbol, label: `${p.name} · ${p.dex}${p.address === ri.pool ? " (deepest SOL/USD pool)" : ""}`, quoteReserve: p.quoteReserve, tokenReserve: (p.quoteReserve * p.quotePriceUsd) / px, quotePriceUsd: p.quotePriceUsd, feeBps: f.bps, feeNote: f.note, poolType: f.poolType };
  };
  const list = r.pools.map(opt).filter((x): x is PoolOption => !!x).sort((a, b) => (a.key === ri.pool ? -1 : b.key === ri.pool ? 1 : b.quoteReserve * b.quotePriceUsd - a.quoteReserve * a.quotePriceUsd));
  if (ri.combined && list.length > 1) list.push({ key: "combined", quoteSymbol: ri.quoteSymbol, label: `All ${ri.combined.pools} top pools combined (≈ best-case aggregator)`, quoteReserve: ri.combined.quoteReserve, tokenReserve: ri.combined.tokenReserve, quotePriceUsd: ri.quotePriceUsd, feeBps: ri.feeBps, feeNote: "Primary pool's fee applied to the combined depth", poolType: "combined" });
  return list;
}
