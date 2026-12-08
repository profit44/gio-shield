import type { FlowView, HistoryView, HoldersView, MintInfo, PoolView, Signal, Token, Severity, SignalStatus } from "../types";
import type { RealityResult } from "./reality";
import { fmtPct, fmtUsd, fmtNum, short } from "../num";

/** Published thresholds. Changing any of these changes the method version. */
export const T = {
  top10ExPoolHigh: 50, top10ExPoolMed: 30, singleHigh: 20, singleMed: 10, devMed: 5, holderDropMed: -5,
  quoteSideHigh: 10_000, quoteSideMed: 50_000, liqToMcapMed: 2,
  ageHighH: 24, ageMedH: 24 * 7, drawdownMed: -70, liqDropHigh: -30,
  noSellMinBuys: 20, sellPressure: 2, top5BuyersMed: 75, bothSidesMed: 50, minTrades: 10,
  roundTripHigh: 10, roundTripMed: 3, stressHigh: 50, defaultSpendUsd: 100,
};
export const METHOD_VERSION = "shield-method-1.0";

const sig = (s: Omit<Signal, "status" | "severity"> & { status: SignalStatus; severity: Severity }): Signal => s;

export function buildSignals(x: { token: Token; mint: MintInfo; holders: HoldersView; pools: PoolView[]; primary: PoolView | null; flow: FlowView | null; history: HistoryView | null; reality: RealityResult | null; stressReality: RealityResult | null; jupiter?: import("../types").JupiterCheck | null; realitySpend: number; generatedAt: string }): Signal[] {
  const { token, mint, holders, primary, flow, history, reality } = x;
  const out: Signal[] = [];
  const rpcSrc = `Solana mainnet RPC getAccountInfo (slot ${mint.slot ?? "?"})`;
  const at = mint.checkedAt;
  // ---- authority (read on-chain; CoinGecko flags shown as a cross-check)
  if (!mint.exists) {
    out.push(sig({ id: "auth.mint", group: "authority", title: "Mint authority", status: "unknown", severity: "high", plain: "Could not read the mint account on Solana, so we can't tell whether more tokens can be created.", evidence: [{ label: "RPC", value: mint.error ?? "no data" }, { label: "CoinGecko says mint authority", value: token.cgMintAuthority ?? "n/a" }], source: rpcSrc, observedAt: at }));
    out.push(sig({ id: "auth.freeze", group: "authority", title: "Freeze authority", status: "unknown", severity: "high", plain: "Could not read the mint account, so we can't tell whether your tokens could be frozen.", evidence: [{ label: "RPC", value: mint.error ?? "no data" }, { label: "CoinGecko says freeze authority", value: token.cgFreezeAuthority ?? "n/a" }], source: rpcSrc, observedAt: at }));
  } else {
    out.push(sig({ id: "auth.mint", group: "authority", title: "Mint authority", status: mint.mintAuthority ? "found" : "not_found", severity: "high",
      plain: mint.mintAuthority ? "Someone can still create new tokens at any time, diluting every holder." : "No mint authority on-chain: the supply can't be increased by an authority.",
      evidence: [{ label: "mintAuthority (on-chain)", value: mint.mintAuthority ?? "null" }, { label: "CoinGecko mint_authority", value: token.cgMintAuthority ?? "n/a" }, { label: "Supply (raw)", value: mint.supply ?? "n/a" }], source: rpcSrc, observedAt: at }));
    out.push(sig({ id: "auth.freeze", group: "authority", title: "Freeze authority", status: mint.freezeAuthority ? "found" : "not_found", severity: "high",
      plain: mint.freezeAuthority ? "An address can freeze token accounts. Frozen tokens cannot be sold. Common for regulated stablecoins, rare for honest memecoins." : "No freeze authority on-chain: nobody can freeze your token account.",
      evidence: [{ label: "freezeAuthority (on-chain)", value: mint.freezeAuthority ?? "null" }, { label: "CoinGecko freeze_authority", value: token.cgFreezeAuthority ?? "n/a" }], source: rpcSrc, observedAt: at }));
    const risky = mint.extensions.filter((e) => e.risky);
    out.push(sig({ id: "auth.t22", group: "authority", title: "Token-2022 extensions", status: mint.program !== "spl-token-2022" ? "not_found" : risky.length ? "found" : "not_found", severity: risky.some((e) => /permanentDelegate|nonTransferable|pausable|transferHook/.test(e.name)) ? "high" : "medium",
      plain: mint.program !== "spl-token-2022" ? "Classic SPL token program: no Token-2022 extensions." : risky.length ? "This token uses extensions that can take a fee, move your tokens or block transfers:" + risky.map((e) => " " + e.detail).join("") : "Token-2022 mint with no risky extensions found.",
      evidence: [{ label: "Program", value: mint.program ?? "n/a" }, ...mint.extensions.map((e) => ({ label: e.name, value: e.detail }))], source: rpcSrc, observedAt: at }));
  }
  out.push(sig({ id: "auth.honeypot", group: "authority", title: "CoinGecko honeypot flag", status: token.isHoneypot === "yes" ? "found" : token.isHoneypot === "no" ? "not_found" : "unknown", severity: "high",
    plain: token.isHoneypot === "yes" ? "CoinGecko flags this token as a honeypot (buys work, sells may not)." : token.isHoneypot === "no" ? "CoinGecko's honeypot check did not flag this token." : "CoinGecko has no honeypot verdict for this token. Use the sell-side evidence below instead.",
    evidence: [{ label: "is_honeypot", value: token.isHoneypot ?? "n/a" }, { label: "GT score", value: token.gtScore != null ? token.gtScore.toFixed(1) : "n/a" }], source: "CoinGecko /onchain/networks/solana/tokens/{address}/info", observedAt: x.generatedAt }));

  // ---- holders
  const hSrc = "CoinGecko /tokens/{address}/top_holders + /info"; const hAt = holders.observedAt ?? x.generatedAt;
  if (holders.top10ExPoolPct != null) {
    const v = holders.top10ExPoolPct;
    out.push(sig({ id: "hold.top10", group: "holders", title: "Top-10 holder concentration", status: v >= T.top10ExPoolMed ? "found" : "not_found", severity: v >= T.top10ExPoolHigh ? "high" : "medium",
      plain: `The 10 largest wallets (liquidity pools excluded) hold ${fmtPct(v)} of supply.` + (v >= T.top10ExPoolMed ? " A few wallets selling could crash the price." : ""),
      evidence: [{ label: "Top-10 ex-pools", value: fmtPct(v) }, { label: "Pools excluded", value: String(holders.top.filter((h) => h.isPool).length) }, { label: "CoinGecko top-10 (incl. pools)", value: fmtPct(holders.distribution?.top10) }], source: hSrc, observedAt: hAt }));
  } else if (holders.distribution) {
    const v = holders.distribution.top10;
    out.push(sig({ id: "hold.top10", group: "holders", title: "Top-10 holder concentration", status: v >= T.top10ExPoolMed ? "found" : "not_found", severity: "medium",
      plain: `The 10 largest holders hold ${fmtPct(v)} of supply (may include liquidity pools; holder list unavailable).`, evidence: [{ label: "CoinGecko top-10", value: fmtPct(v) }], source: hSrc, observedAt: hAt }));
  } else out.push(sig({ id: "hold.top10", group: "holders", title: "Top-10 holder concentration", status: "unknown", severity: "medium", plain: "CoinGecko returned no holder data for this token.", evidence: [], source: hSrc, observedAt: hAt }));
  const L = holders.largestExPool;
  out.push(L ? sig({ id: "hold.single", group: "holders", title: "Largest single wallet", status: L.pct >= T.singleMed ? "found" : "not_found", severity: L.pct >= T.singleHigh ? "high" : "medium",
      plain: `The largest non-pool wallet holds ${fmtPct(L.pct)} of supply${L.valueUsd != null ? " (" + fmtUsd(L.valueUsd) + ")" : ""}.`, evidence: [{ label: "Wallet", value: L.address }, { label: "Label", value: L.label ?? "none" }, { label: "Share", value: fmtPct(L.pct, 2) }], source: hSrc, observedAt: hAt })
    : sig({ id: "hold.single", group: "holders", title: "Largest single wallet", status: "unknown", severity: "medium", plain: "No holder list available.", evidence: [], source: hSrc, observedAt: hAt }));
  out.push(sig({ id: "hold.dev", group: "holders", title: "Developer holding", status: holders.devHoldingPct == null ? "unknown" : holders.devHoldingPct >= T.devMed ? "found" : "not_found", severity: "medium",
    plain: holders.devHoldingPct == null ? "CoinGecko has no developer-holding figure for this token." : `The creator wallet still holds ${fmtPct(holders.devHoldingPct, 2)} of supply.`, evidence: [{ label: "developer_holding_percentage", value: holders.devHoldingPct != null ? fmtPct(holders.devHoldingPct, 2) : "n/a" }], source: "CoinGecko /tokens/{address}/info", observedAt: hAt }));
  out.push(sig({ id: "hold.trend", group: "holders", title: "Holder count trend (7d)", status: holders.change7dPct == null ? "unknown" : holders.change7dPct <= T.holderDropMed ? "found" : "not_found", severity: "medium",
    plain: holders.change7dPct == null ? "No holder history available." : `Holder count ${holders.change7dPct >= 0 ? "rose" : "fell"} ${fmtPct(Math.abs(holders.change7dPct))} over the charted period (${fmtNum(holders.chart[0]?.n)} → ${fmtNum(holders.chart[holders.chart.length - 1]?.n)}).`,
    evidence: [{ label: "From", value: holders.chart[0]?.t ?? "n/a" }, { label: "To", value: holders.chart[holders.chart.length - 1]?.t ?? "n/a" }], source: "CoinGecko /tokens/{address}/holders_chart", observedAt: hAt }));

  // ---- liquidity
  const pSrc = "CoinGecko /tokens/{address}?include=top_pools&include_composition=true";
  if (primary && primary.quoteSideUsd != null) {
    const q = primary.quoteSideUsd;
    out.push(sig({ id: "liq.thin", group: "liquidity", title: "Exit liquidity (quote side)", status: q < T.quoteSideMed ? "found" : "not_found", severity: q < T.quoteSideHigh ? "high" : "medium",
      plain: `The deepest pool holds ${fmtUsd(q)} of ${primary.quoteSymbol} that sellers can take out.` + (q < T.quoteSideMed ? " That is thin: modest sells move the price a lot." : ""),
      evidence: [{ label: "Pool", value: `${primary.name} (${primary.dex}) ${short(primary.address)}` }, { label: "Quote reserve", value: `${fmtNum(primary.quoteReserve)} ${primary.quoteSymbol}` }, { label: "Total reserve (both sides)", value: fmtUsd(primary.reserveUsd) }], source: pSrc, observedAt: x.generatedAt }));
    const mcap = token.mcapUsd ?? token.fdvUsd;
    const totalQuote = x.pools.reduce((s, p) => s + (p.quoteSideUsd ?? 0), 0);
    const ratio = mcap ? (totalQuote / mcap) * 100 : null;
    out.push(sig({ id: "liq.ratio", group: "liquidity", title: "Liquidity vs market value", status: ratio == null ? "unknown" : ratio < T.liqToMcapMed ? "found" : "not_found", severity: "medium",
      plain: ratio == null ? "No market cap/FDV to compare." : `Exit liquidity across the top pools is ${fmtPct(ratio, 2)} of the token's ${token.mcapUsd ? "market cap" : "FDV"} (${fmtUsd(mcap)}).` + (ratio < T.liqToMcapMed ? " Only a small fraction of holders could sell at today's price." : ""),
      evidence: [{ label: "Quote side, top pools", value: fmtUsd(totalQuote) }, { label: token.mcapUsd ? "Market cap" : "FDV", value: fmtUsd(mcap) }], source: pSrc, observedAt: x.generatedAt }));
  } else out.push(sig({ id: "liq.thin", group: "liquidity", title: "Exit liquidity (quote side)", status: "unknown", severity: "high", plain: "No pool with reserve data was found for this token.", evidence: [], source: pSrc, observedAt: x.generatedAt }));

  // ---- history
  if (history) {
    const a = history.poolAgeHours;
    out.push(sig({ id: "hist.age", group: "history", title: "Pool age", status: a == null ? "unknown" : a < T.ageMedH ? "found" : "not_found", severity: a != null && a < T.ageHighH ? "high" : "medium",
      plain: a == null ? "Pool creation time unknown." : `The main pool was created ${a < 48 ? a.toFixed(1) + " hours" : (a / 24).toFixed(0) + " days"} ago.` + (a < T.ageMedH ? " Very new pools have no track record; most launches fail within days." : ""),
      evidence: [{ label: "pool_created_at", value: primary?.createdAt ?? "n/a" }, { label: "Oldest top pool age (days)", value: history.oldestPoolAgeHours != null ? (history.oldestPoolAgeHours / 24).toFixed(1) : "n/a" }], source: pSrc, observedAt: history.observedAt }));
    out.push(sig({ id: "hist.drawdown", group: "history", title: "Drawdown from recent high", status: history.drawdownPct == null ? "unknown" : history.drawdownPct <= T.drawdownMed ? "found" : "not_found", severity: "medium",
      plain: history.drawdownPct == null ? "No daily price history." : `Price is ${fmtPct(Math.abs(history.drawdownPct))} below its highest daily close in the last ${history.days} days.`,
      evidence: [{ label: "Max daily close", value: fmtUsd(history.maxClose) }, { label: "Last close", value: fmtUsd(history.lastClose) }, { label: "Days", value: String(history.days) }], source: "CoinGecko /pools/{pool}/ohlcv/day", observedAt: history.observedAt }));
    out.push(sig({ id: "hist.liqtrend", group: "history", title: "Liquidity trend", status: history.liquidityChangePct == null ? "unknown" : history.liquidityChangePct <= T.liqDropHigh ? "found" : "not_found", severity: "high",
      plain: history.liquidityChangePct == null ? "Not enough GIO Shield snapshots of this pool yet to measure a liquidity trend (needs 2+)." : `The pool's quote-side liquidity changed ${history.liquidityChangePct >= 0 ? "+" : ""}${fmtPct(history.liquidityChangePct)} across ${history.liquidityTrend.length} snapshots.`,
      evidence: history.liquidityTrend.slice(-4).map((s) => ({ label: s.t, value: fmtUsd(s.quoteSideUsd) })), source: "GIO Shield snapshot log (CoinGecko pool composition over time)", observedAt: history.observedAt }));
  }

  // ---- flow
  const fSrc = "CoinGecko /pools/{pool}/trades (last 24h, up to 300)";
  if (flow) {
    const fa = flow.observedAt;
    out.push(sig({ id: "flow.activity", group: "flow", title: "Trading activity", status: flow.trades < T.minTrades ? "found" : "not_found", severity: "medium",
      plain: flow.trades < T.minTrades ? `Only ${flow.trades} trades in the last 24h: you may not find buyers when you want to sell.` : `${flow.trades} trades in the sample (${flow.buys} buys, ${flow.sells} sells) from ${flow.activeWallets} wallets.`,
      evidence: [{ label: "Window", value: `${flow.windowFrom ?? "?"} → ${flow.windowTo ?? "?"}` }, { label: "Anomalous trades excluded", value: String(flow.anomalous) }], source: fSrc, observedAt: fa }));
    out.push(sig({ id: "flow.nosells", group: "flow", title: "Sells are happening", status: flow.buys >= T.noSellMinBuys && flow.sells === 0 ? "found" : flow.trades === 0 ? "unknown" : "not_found", severity: "high",
      plain: flow.buys >= T.noSellMinBuys && flow.sells === 0 ? `${flow.buys} buys and zero sells: a classic sign that selling may be blocked.` : flow.trades === 0 ? "No trades to check." : `${flow.uniqueSellers} different wallets sold in the sample, so selling worked for them.`,
      evidence: [{ label: "Sells", value: String(flow.sells) }, { label: "Unique sellers", value: String(flow.uniqueSellers) }, { label: "Sell volume", value: fmtUsd(flow.sellUsd) }], source: fSrc, observedAt: fa }));
    const ratio = flow.buyUsd > 0 ? flow.sellUsd / flow.buyUsd : null;
    out.push(sig({ id: "flow.pressure", group: "flow", title: "Sell pressure", status: ratio == null ? "unknown" : ratio >= T.sellPressure ? "found" : "not_found", severity: "medium",
      plain: ratio == null ? "No buy volume in the sample." : `Sellers moved ${fmtUsd(flow.sellUsd)} vs buyers ${fmtUsd(flow.buyUsd)} (${ratio.toFixed(2)}×).` + (ratio >= T.sellPressure ? " Holders are leaving faster than buyers arrive." : ""),
      evidence: [{ label: "Buy USD", value: fmtUsd(flow.buyUsd) }, { label: "Sell USD", value: fmtUsd(flow.sellUsd) }], source: fSrc, observedAt: fa }));
    out.push(sig({ id: "flow.concentrated", group: "flow", title: "Buy-side concentration", status: flow.top5BuyerSharePct == null ? "unknown" : flow.top5BuyerSharePct >= T.top5BuyersMed && flow.uniqueBuyers >= 10 ? "found" : "not_found", severity: "medium",
      plain: flow.top5BuyerSharePct == null ? "No buys in the sample." : `The 5 biggest buyers made ${fmtPct(flow.top5BuyerSharePct)} of buy volume (${flow.uniqueBuyers} buyers).` + (flow.top5BuyerSharePct >= T.top5BuyersMed && flow.uniqueBuyers >= 10 ? " Demand depends on a handful of wallets." : ""),
      evidence: [{ label: "Unique buyers", value: String(flow.uniqueBuyers) }, { label: "Largest trade", value: fmtUsd(flow.largestTradeUsd) }], source: fSrc, observedAt: fa }));
    const both = flow.activeWallets ? (flow.bothSidesWallets / flow.activeWallets) * 100 : null;
    out.push(sig({ id: "flow.churn", group: "flow", title: "Same wallets buying and selling", status: both == null ? "unknown" : both >= T.bothSidesMed && flow.activeWallets >= 10 ? "found" : "not_found", severity: "medium",
      plain: both == null ? "No wallets in the sample." : `${fmtPct(both)} of active wallets both bought and sold in the sample.` + (both >= T.bothSidesMed && flow.activeWallets >= 10 ? " Heavy churn by the same wallets can be bots or wash trading inflating volume." : ""),
      evidence: [{ label: "Both sides", value: String(flow.bothSidesWallets) }, { label: "Active wallets", value: String(flow.activeWallets) }], source: fSrc, observedAt: fa }));
  } else out.push(sig({ id: "flow.activity", group: "flow", title: "Trading activity", status: "unknown", severity: "medium", plain: "Trade data unavailable.", evidence: [], source: fSrc, observedAt: x.generatedAt }));

  // ---- reality (at the default trade size)
  const rSrc = "GIO Shield constant-product model on CoinGecko pool composition";
  if (reality) {
    const j = x.jupiter?.ok ? x.jupiter : null;
    const worse = Math.max(reality.roundTripLossPct, j?.roundTripPct ?? -Infinity);
    const gap = j?.roundTripPct != null ? j.roundTripPct - reality.roundTripLossPct : null;
    out.push(sig({ id: "real.roundtrip", group: "reality", title: `Round-trip cost for a ${fmtUsd(x.realitySpend)} trade`, status: worse >= T.roundTripMed ? "found" : "not_found", severity: worse >= T.roundTripHigh ? "high" : "medium",
      plain: reality.verdict.plain + (j ? ` Jupiter's live quote for the same round trip: ${fmtPct(j.roundTripPct, 1)} loss.` + (gap != null && gap > 2 ? " The live quote is worse than the model (liquidity just changed or fees are higher than assumed): trust the worse number." : "") : ""),
      evidence: [{ label: "Model price impact", value: fmtPct(reality.priceImpactPct, 2) }, { label: "Model sell-back", value: fmtUsd(reality.sellBackUsd, 2) }, { label: "Model round-trip loss", value: fmtPct(reality.roundTripLossPct, 2) },
        { label: "Jupiter round-trip loss", value: j ? `${fmtPct(j.roundTripPct, 2)} via ${j.route.join(" → ") || "?"} (at ${j.observedAt})` : x.jupiter?.note ?? "not checked" }], source: rSrc + " + Jupiter quote API cross-check", observedAt: x.generatedAt }));
    const sr = x.stressReality; const s25 = sr?.stress.find((s) => /25%/.test(s.label)) ?? null;
    out.push(sig({ id: "real.exit", group: "reality", title: "Exit-liquidity stress", status: s25 ? (s25.lossPct >= T.stressHigh ? "found" : "not_found") : "unknown", severity: "high",
      plain: s25 ? `If ${s25.label} (${fmtPct(s25.pct, 2)} of supply) into all top pools combined before you sell, your ${fmtUsd(x.realitySpend)} position would return about ${fmtUsd(s25.sellBackUsd, 2)} (${s25.lossPct >= 0 ? "−" : "+"}${Math.abs(s25.lossPct).toFixed(1)}%).` + (s25.lossPct >= T.stressHigh ? " On-chain liquidity is small next to what single wallets hold." : "") : "No non-pool holder data to stress-test.",
      evidence: sr ? [...sr.stress.map((s) => ({ label: s.label, value: `sell-back ${fmtUsd(s.sellBackUsd, 2)} (${s.lossPct.toFixed(1)}% loss)` })), { label: "Note", value: "Large holders can be exchanges or custodians that would not dump on-chain; labels shown where CoinGecko knows them." }] : [], source: rSrc + " (all top pools combined)", observedAt: x.generatedAt }));
  } else out.push(sig({ id: "real.roundtrip", group: "reality", title: "Round-trip cost", status: "unknown", severity: "high", plain: "Pool reserves unavailable, so the Reality Check can't be computed.", evidence: [], source: rSrc, observedAt: x.generatedAt }));
  return out;
}

export function summarize(signals: Signal[]) {
  const found = signals.filter((s) => s.status === "found");
  const high = found.filter((s) => s.severity === "high").length, medium = found.filter((s) => s.severity === "medium").length, low = found.filter((s) => s.severity === "low").length;
  const notFound = signals.filter((s) => s.status === "not_found").length, unknown = signals.filter((s) => s.status === "unknown").length;
  const headline = found.length === 0 ? `No risk signals found in ${notFound} checks (${unknown} could not be completed). This is not a guarantee of safety.` : `${high} high and ${medium} medium risk signals found; ${notFound} checks found nothing; ${unknown} could not be completed.`;
  return { high, medium, low, notFound, unknown, headline };
}
