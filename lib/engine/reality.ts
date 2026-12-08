/**
 * TRANSACTION REALITY CHECK math (pure; runs in the browser and on the server).
 * Constant-product (x*y=k) swap on the pool's current reserves from CoinGecko's pool composition.
 * Fees: pool fee on input, optional Token-2022 transfer fee on each token transfer, Solana network fee per transaction.
 * For concentrated-liquidity pools this is an approximation, labelled as such in the UI.
 */
export interface RealityParams {
  spendUsd: number; quotePriceUsd: number; tokenReserve: number; quoteReserve: number; feeBps: number;
  transferFeeBps?: number; transferFeeMaxTokens?: number | null; networkFeeQuote?: number;
  stress?: { label: string; tokens: number; pct: number }[];
  /** The slippage tolerance the user would set in their wallet (default 1%). */
  slippageBps?: number;
}
export type Level = "ok" | "caution" | "warning" | "danger" | "unknown";
export interface RealityResult {
  spendUsd: number; spendQuote: number; poolFeeQuote: number; tokensOut: number; transferFeeOnBuy: number; tokensReceived: number;
  midPriceUsd: number; effectivePriceUsd: number; priceImpactPct: number; valueAtMidUsd: number; entryCostPct: number;
  slippageBps: number; minTokens: number; worstCaseExtraUsd: number;
  sellBackQuote: number; sellBackUsd: number; roundTripLossPct: number; roundTripLossUsd: number; networkFeesUsd: number;
  positionShareOfExitPct: number; stress: { label: string; pct: number; sellBackUsd: number; lossPct: number }[];
  depth: { impact1pctUsd: number; impact5pctUsd: number; impact10pctUsd: number };
  verdict: { level: Level; title: string; plain: string }; exit: { level: Level; title: string; plain: string };
}

export const cpOut = (amountIn: number, reserveIn: number, reserveOut: number, feeBps: number): number => {
  if (!(amountIn > 0) || !(reserveIn > 0) || !(reserveOut > 0)) return 0;
  const eff = amountIn * (1 - feeBps / 10_000);
  return (eff * reserveOut) / (reserveIn + eff);
};
const tfee = (amount: number, bps: number, max: number | null | undefined) => { if (!bps) return 0; const f = (amount * bps) / 10_000; return max != null && max >= 0 ? Math.min(f, max) : f; };
const usd = (v: number) => (Math.abs(v) >= 100 ? "$" + Math.round(v).toLocaleString("en-US") : "$" + v.toFixed(2));

export function realityCheck(p: RealityParams): RealityResult | null {
  const { spendUsd, quotePriceUsd: qp, tokenReserve: T, quoteReserve: Q, feeBps } = p;
  if (!(spendUsd > 0) || !(qp > 0) || !(T > 0) || !(Q > 0) || !(feeBps >= 0)) return null;
  const tfBps = p.transferFeeBps ?? 0; const tfMax = p.transferFeeMaxTokens ?? null; const net = p.networkFeeQuote ?? 0;
  const f = feeBps / 10_000;
  const spendQuote = spendUsd / qp;
  const tokensOut = cpOut(spendQuote, Q, T, feeBps);
  const transferFeeOnBuy = tfee(tokensOut, tfBps, tfMax);
  const tokensReceived = tokensOut - transferFeeOnBuy;
  const mid = Q / T; const midPriceUsd = mid * qp;
  const effectivePriceUsd = tokensReceived > 0 ? spendUsd / tokensReceived : Infinity;
  const priceImpactPct = ((spendQuote * (1 - f)) / Q) * 100;
  const valueAtMidUsd = tokensReceived * midPriceUsd;
  const networkFeesUsd = 2 * net * qp;
  const entryCostPct = (1 - valueAtMidUsd / (spendUsd + net * qp)) * 100;
  // Exit value: sell the tokens into the pool as it stands at the market price (before your own buy).
  // Arbitrage normally pulls the price back within seconds after a buy, so you pay impact on the way in AND on the way out.
  // (Selling in the very same block against your own price move would recover part of the impact; we don't count on that.)
  const sellIn = tokensReceived - tfee(tokensReceived, tfBps, tfMax);
  const sellBackQuote = Math.max(0, cpOut(sellIn, T, Q, feeBps) - net);
  const slip = (p.slippageBps ?? 100) / 10_000;
  const minTokens = tokensReceived * (1 - slip);
  const worstCaseExtraUsd = (tokensReceived - minTokens) * midPriceUsd;
  const sellBackUsd = sellBackQuote * qp;
  const cost = spendUsd + net * qp;
  const roundTripLossUsd = cost - sellBackUsd; const roundTripLossPct = (roundTripLossUsd / cost) * 100;
  const positionShareOfExitPct = (valueAtMidUsd / (Q * qp)) * 100;
  const stress = (p.stress ?? []).filter((s) => s.tokens > 0).map((s) => {
    const out = cpOut(s.tokens - tfee(s.tokens, tfBps, tfMax), T, Q, feeBps);
    const Q2 = Q - out; const T2 = T + s.tokens;
    const back = Math.max(0, cpOut(sellIn, T2, Q2, feeBps) - net) * qp;
    return { label: s.label, pct: s.pct, sellBackUsd: back, lossPct: ((cost - back) / cost) * 100 };
  });
  const depthAt = (pct: number) => ((pct / 100) * Q / (1 - f)) * qp;
  const depth = { impact1pctUsd: depthAt(1), impact5pctUsd: depthAt(5), impact10pctUsd: depthAt(10) };

  const rt = roundTripLossPct;
  const level: Level = rt < 3 ? "ok" : rt < 10 ? "caution" : rt < 30 ? "warning" : "danger";
  const titles: Record<Level, string> = { ok: "Normal trading friction", caution: "Expensive round trip", warning: "Very expensive round trip", danger: "Most of this money would not come back", unknown: "Cannot estimate" };
  const verdict = { level, title: titles[level], plain: `You pay ${usd(cost)} (incl. network fee). Selling those tokens back into the pool at today's price would return about ${usd(sellBackUsd)}: ${rt >= 0 ? "a loss of " + usd(roundTripLossUsd) + " (" + rt.toFixed(1) + "%)" : "no loss"} even if the price doesn't move. Price impact: ${priceImpactPct.toFixed(2)}% on the way in, and again on the way out.` };
  const worstAll = stress.reduce<{ label: string; pct: number; sellBackUsd: number; lossPct: number } | null>((w, s) => (!w || s.lossPct > w.lossPct ? s : w), null);
  // The verdict uses the "largest holder sells 25%" scenario when present (same as the published signal); the table shows all of them.
  const worst = stress.find((s) => /25%/.test(s.label)) ?? worstAll;
  let exit: RealityResult["exit"];
  if (worst && worst.lossPct >= 50) exit = { level: "danger", title: "High exit-liquidity risk", plain: `If ${worst.label} (${worst.pct.toFixed(1)}% of supply) before you sell, your tokens would return about ${usd(worst.sellBackUsd)} (−${Math.min(100, worst.lossPct).toFixed(0)}%). One wallet's sale could drain most of this pool.` };
  else if (positionShareOfExitPct >= 5 || (worst && worst.lossPct >= 20)) exit = { level: "warning", title: "Your exit depends on big holders not selling", plain: `Your position would be ${positionShareOfExitPct.toFixed(1)}% of the pool's ${"quote"} side${worst ? `; if ${worst.label} first, you'd get back about ${usd(worst.sellBackUsd)}` : ""}.` };
  else exit = { level: "ok", title: "Exit liquidity large relative to this trade", plain: `Your position would be ${positionShareOfExitPct.toFixed(2)}% of the pool's quote side${worst ? `; even if ${worst.label} first, you'd get back about ${usd(worst.sellBackUsd)}` : ""}. Liquidity can still be withdrawn later.` };
  return { slippageBps: slip * 10_000, minTokens, worstCaseExtraUsd, spendUsd, spendQuote, poolFeeQuote: spendQuote * f, tokensOut, transferFeeOnBuy, tokensReceived, midPriceUsd, effectivePriceUsd, priceImpactPct, valueAtMidUsd, entryCostPct, sellBackQuote, sellBackUsd, roundTripLossPct, roundTripLossUsd, networkFeesUsd, positionShareOfExitPct, stress, depth, verdict, exit };
}

/** What selling an existing position returns in this pool right now (wallet panel). */
export function exitValue(p: Omit<RealityParams, "spendUsd" | "stress">, tokens: number): { quotedUsd: number; exitUsd: number; lossPct: number; shareOfExitPct: number } | null {
  const { quotePriceUsd: qp, tokenReserve: T, quoteReserve: Q, feeBps } = p;
  if (!(tokens > 0) || !(qp > 0) || !(T > 0) || !(Q > 0)) return null;
  const tfBps = p.transferFeeBps ?? 0; const net = p.networkFeeQuote ?? 0;
  const quotedUsd = tokens * (Q / T) * qp;
  const exitUsd = Math.max(0, cpOut(tokens - tfee(tokens, tfBps, p.transferFeeMaxTokens), T, Q, feeBps) - net) * qp;
  return { quotedUsd, exitUsd, lossPct: quotedUsd > 0 ? ((quotedUsd - exitUsd) / quotedUsd) * 100 : 0, shareOfExitPct: (quotedUsd / (Q * qp)) * 100 };
}
/**
 * Largest spend (USD) whose round-trip loss stays under targetPct. Tiny trades can also fail the target because the
 * fixed network fee dominates, so we scan a geometric grid for the largest passing size, then refine by bisection.
 * Returns 0 if no size passes (fees alone too high).
 */
export function maxSpendUnder(p: Omit<RealityParams, "spendUsd" | "stress">, targetPct: number): number {
  const rt = (s: number) => realityCheck({ ...p, spendUsd: s })?.roundTripLossPct ?? Infinity;
  const hi = Math.max(10, p.quoteReserve * p.quotePriceUsd * 4);
  const grid: number[] = []; for (let s = 1; s <= hi; s *= 1.25) grid.push(s); grid.push(hi);
  let k = -1; for (let i = 0; i < grid.length; i++) if (rt(grid[i]) < targetPct) k = i;
  if (k < 0) return 0;
  if (k === grid.length - 1) return hi;
  let lo = grid[k], up = grid[k + 1];
  for (let i = 0; i < 50 && up - lo > Math.max(0.5, lo * 0.001); i++) { const mid = (lo + up) / 2; if (rt(mid) < targetPct) lo = mid; else up = mid; }
  return lo;
}
export const LADDER_USD = [25, 100, 500, 1000, 5000, 25000];
