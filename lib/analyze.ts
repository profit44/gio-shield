import type { PoolView, ShieldReport, SourceRecord } from "./types";
import { cg, CoinGeckoError } from "./cg/client";
import { inspectMint, USDC, USDT, WSOL } from "./solana/rpc";
import { normalizeFlow, normalizeHistory, normalizeHolders, normalizePools, normalizeToken } from "./engine/normalize";
import { feeForPool, NETWORK_FEE_SOL } from "./engine/fees";
import { realityCheck } from "./engine/reality";
import { buildSignals, METHOD_VERSION, summarize, T } from "./engine/signals";
import { jupiterRoundTrip } from "./jupiter";
import { num } from "./num";
export const STRESS_FRACTIONS = [0.1, 0.25, 1];

export interface AnalyzeDeps { snapshots?: (pool: string) => Promise<{ t: string; quoteSideUsd: number }[]>; mainnetRpc?: string; now?: () => Date; jupiter?: boolean }
const STABLE = new Set([WSOL, USDC, USDT]);
const soft = async <X>(p: Promise<X>): Promise<X | null> => { try { return await p; } catch (e) { if (e instanceof CoinGeckoError && (e.status === 404 || e.status === 400 || e.status === 401 || e.status === 403)) return null; throw e; } };

/** Pick the pool a typical user would trade in: SOL/USDC/USDT quote with the deepest quote side. */
export function pickPrimary(pools: PoolView[]): PoolView | null {
  const ok = pools.filter((p) => p.quoteReserve && p.tokenReserve && p.quotePriceUsd);
  const pref = ok.filter((p) => STABLE.has(p.quoteMint));
  return [...(pref.length ? pref : ok)].sort((a, b) => (b.quoteSideUsd ?? 0) - (a.quoteSideUsd ?? 0))[0] ?? null;
}

export async function analyze(address: string, deps: AnalyzeDeps = {}): Promise<ShieldReport> {
  const log: SourceRecord[] = [];
  const o = { log };
  let tokenAddr = address; let pastedPool: string | null = null;
  let tok = await soft(cg(`/onchain/networks/solana/tokens/${address}?include=top_pools&include_composition=true`, { ...o, ttlSeconds: 60 }));
  let extraPools: any[] = [];
  if (!tok) {
    const pool = await soft(cg(`/onchain/networks/solana/pools/${address}?include=base_token,quote_token,dex&include_composition=true`, { ...o, ttlSeconds: 60 }));
    if (!pool) throw new CoinGeckoError(404, "token/pool", "Not found on CoinGecko as a Solana token or pool address.");
    const r = pool.data.relationships; const b = r.base_token.data.id.replace("solana_", ""); const q = r.quote_token.data.id.replace("solana_", "");
    tokenAddr = STABLE.has(b) && !STABLE.has(q) ? q : b; pastedPool = address; extraPools = [pool.data];
    tok = await cg(`/onchain/networks/solana/tokens/${tokenAddr}?include=top_pools&include_composition=true`, { ...o, ttlSeconds: 60 });
  }
  const now = (deps.now ?? (() => new Date()))(); const generatedAt = now.toISOString();
  const [info, top, chart, mint] = await Promise.all([
    soft(cg(`/onchain/networks/solana/tokens/${tokenAddr}/info`, { ...o, ttlSeconds: 600 })),
    soft(cg(`/onchain/networks/solana/tokens/${tokenAddr}/top_holders?holders=20`, { ...o, ttlSeconds: 600 })),
    soft(cg(`/onchain/networks/solana/tokens/${tokenAddr}/holders_chart?days=7`, { ...o, ttlSeconds: 1800 })),
    inspectMint(tokenAddr, deps.mainnetRpc),
  ]);
  const token = normalizeToken(tok, info);
  const rawPools = [...extraPools, ...(tok.included ?? [])].filter((p, i, a) => a.findIndex((x: any) => x.id === p.id) === i);
  const pools = normalizePools(tokenAddr, rawPools);
  const primary = (pastedPool ? pools.find((p) => p.address === pastedPool && p.quoteReserve) : null) ?? pickPrimary(pools);
  const [trades, ohlcv, snaps] = await Promise.all([
    primary ? soft(cg(`/onchain/networks/solana/pools/${primary.address}/trades`, { ...o, ttlSeconds: 60 })) : Promise.resolve(null),
    primary ? soft(cg(`/onchain/networks/solana/pools/${primary.address}/ohlcv/day?aggregate=1&limit=30&currency=usd&token=${tokenAddr}`, { ...o, ttlSeconds: 1800 })) : Promise.resolve(null),
    primary && deps.snapshots ? deps.snapshots(primary.address).catch(() => []) : Promise.resolve([]),
  ]);
  const holders = normalizeHolders(info, top, chart, pools, num(info?.data?.attributes?.developer_holding_percentage));
  const flow = normalizeFlow(trades, tokenAddr, generatedAt);
  const snapshots = primary?.quoteSideUsd != null ? [...snaps.filter((s) => s.t < generatedAt), { t: generatedAt, quoteSideUsd: primary.quoteSideUsd }] : snaps;
  const history = normalizeHistory(ohlcv, pools, primary, snapshots, generatedAt);

  let reality: ShieldReport["reality"] = null;
  if (primary && primary.tokenReserve && primary.quoteReserve && primary.quotePriceUsd) {
    const solUsd = pools.find((p) => p.quoteMint === WSOL)?.quotePriceUsd ?? (primary.quoteMint === WSOL ? primary.quotePriceUsd : null)
      ?? num((await soft(cg<any>("/simple/price?ids=solana&vs_currencies=usd", { ...o, ttlSeconds: 300 })))?.solana?.usd);
    const fee = feeForPool(primary.dex, { tokenMint: tokenAddr, quoteMint: primary.quoteMint, tokenPriceUsd: primary.tokenPriceUsd ?? token.priceUsd, solUsd });
    const networkFeeQuote = solUsd ? (NETWORK_FEE_SOL * solUsd) / primary.quotePriceUsd : 0;
    const dec = mint.decimals ?? token.decimals ?? 0;
    // Mid price = the pool's market price. Token-side "virtual" reserve = quote reserve / price, so the model's mid matches the market
    // (exact for x*y=k pools; an approximation for concentrated-liquidity pools whose vault balances don't reflect the price).
    const tokenPx = primary.tokenPriceUsd ?? token.priceUsd ?? (primary.quoteReserve * primary.quotePriceUsd) / primary.tokenReserve;
    const virtualT = (primary.quoteReserve * primary.quotePriceUsd) / tokenPx;
    const dev = Math.abs(virtualT - primary.tokenReserve) / primary.tokenReserve * 100;
    const reserveNote = dev <= 5 ? "Pool balances are consistent with x*y=k at the market price." : `Pool token balance differs ${dev.toFixed(0)}% from what x*y=k implies at the market price (typical of concentrated-liquidity pools); the model uses the quote reserve and the market price.`;
    const combinedPools = pools.filter((p) => p.quoteSideUsd && p.quoteSideUsd > 0);
    const combinedQ = combinedPools.reduce((s, p) => s + (p.quoteSideUsd ?? 0), 0) / primary.quotePriceUsd;
    reality = {
      pool: primary.address, quoteMint: primary.quoteMint, quoteSymbol: primary.quoteSymbol, tokenSymbol: token.symbol, quotePriceUsd: primary.quotePriceUsd,
      tokenReserve: virtualT, tokenReserveReported: primary.tokenReserve, quoteReserve: primary.quoteReserve, reserveNote,
      combined: combinedQ > 0 ? { quoteReserve: combinedQ, tokenReserve: (combinedQ * primary.quotePriceUsd) / tokenPx, pools: combinedPools.length } : null, feeBps: fee.bps, feeSource: fee.note, poolType: fee.poolType,
      transferFeeBps: mint.transferFeeBps, transferFeeMaxTokens: mint.transferFeeMax != null ? mint.transferFeeMax / 10 ** dec : null,
      networkFeeQuote, solUsd: solUsd ?? null, tokenPriceUsd: tokenPx, networkFeeNote: `${NETWORK_FEE_SOL} SOL per swap (5,000-lamport base fee + 100,000-lamport priority fee, assumed)${solUsd ? ` at SOL $${solUsd.toFixed(2)}` : "; SOL price unavailable"}. First-time buyers also lock ~0.002 SOL of refundable rent for the token account.`,
      stressHolders: holders.largestExPool ? STRESS_FRACTIONS.map((f) => ({ label: `the largest holder sells ${f * 100}% of their tokens`, tokens: holders.largestExPool!.amount * f, pct: holders.largestExPool!.pct * f })) : [],
      observedAt: generatedAt,
    };
  }
  const stressRc = reality?.combined ? realityCheck({ spendUsd: T.defaultSpendUsd, quotePriceUsd: reality.quotePriceUsd, tokenReserve: reality.combined.tokenReserve, quoteReserve: reality.combined.quoteReserve, feeBps: reality.feeBps, transferFeeBps: reality.transferFeeBps, transferFeeMaxTokens: reality.transferFeeMaxTokens, networkFeeQuote: reality.networkFeeQuote, stress: reality.stressHolders }) : null;
  const rc = reality ? realityCheck({ spendUsd: T.defaultSpendUsd, quotePriceUsd: reality.quotePriceUsd, tokenReserve: reality.tokenReserve, quoteReserve: reality.quoteReserve, feeBps: reality.feeBps, transferFeeBps: reality.transferFeeBps, transferFeeMaxTokens: reality.transferFeeMaxTokens, networkFeeQuote: reality.networkFeeQuote, stress: reality.stressHolders }) : null;
  const jupiter = deps.jupiter === false || mint.decimals == null ? null : await jupiterRoundTrip(tokenAddr, mint.decimals, T.defaultSpendUsd);
  const signals = buildSignals({ token, mint, holders, pools, primary, flow, history, reality: rc, stressReality: stressRc, jupiter, realitySpend: T.defaultSpendUsd, generatedAt });
  return {
    id: `sh-${tokenAddr.slice(0, 8)}-${generatedAt.replace(/[-:]/g, "").slice(0, 13)}`, version: METHOD_VERSION, generatedAt, mode: "live", query: address,
    token, pools, primaryPool: primary?.address ?? null, mint, holders, flow, history, reality, jupiter, signals, summary: summarize(signals),
    sources: log.map(({ endpoint, fetchedAt, status, ms, cached }) => ({ endpoint, fetchedAt, status, ms, cached })),
  };
}
