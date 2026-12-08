import type { FlowView, Holder, HoldersView, HistoryView, PoolView, Token, TxWindow } from "../types";
import { num } from "../num";
import { USDC, USDT, WSOL } from "../solana/rpc";

const idAddr = (id: string | undefined | null) => (id ? id.replace(/^solana_/, "") : "");
const QUOTE_SYMBOLS: Record<string, string> = { [WSOL]: "SOL", [USDC]: "USDC", [USDT]: "USDT" };

/** Pools from /onchain/networks/solana/tokens/{t}?include=top_pools&include_composition=true (or a single pool response). */
export function normalizePools(tokenAddress: string, poolsRaw: any[]): PoolView[] {
  return poolsRaw.filter((p) => p?.type === "pool").map((p) => {
    const a = p.attributes ?? {}; const r = p.relationships ?? {};
    const base = idAddr(r.base_token?.data?.id); const quote = idAddr(r.quote_token?.data?.id);
    const tokenIsBase = base === tokenAddress;
    const quoteMint = tokenIsBase ? quote : base;
    const nameParts = String(a.name ?? "").split(" / ");
    const quoteSymbol = QUOTE_SYMBOLS[quoteMint] ?? (tokenIsBase ? nameParts[1] : nameParts[0]) ?? "?";
    const tokenReserve = num(tokenIsBase ? a.base_token_balance : a.quote_token_balance);
    const quoteReserve = num(tokenIsBase ? a.quote_token_balance : a.base_token_balance);
    const quotePriceUsd = num(tokenIsBase ? a.quote_token_price_usd : a.base_token_price_usd);
    const tokenPriceUsd = num(tokenIsBase ? a.base_token_price_usd : a.quote_token_price_usd);
    const quoteSideUsd = num(tokenIsBase ? a.quote_token_liquidity_usd : a.base_token_liquidity_usd) ?? (quoteReserve != null && quotePriceUsd != null ? quoteReserve * quotePriceUsd : null);
    const tx = (w: any): TxWindow | null => (w ? { buys: w.buys ?? 0, sells: w.sells ?? 0, buyers: w.buyers ?? 0, sellers: w.sellers ?? 0 } : null);
    // GeckoTerminal counts buys/sells of the pool's base token; flip when our token is the quote.
    const flip = (w: TxWindow | null): TxWindow | null => (w && !tokenIsBase ? { buys: w.sells, sells: w.buys, buyers: w.sellers, sellers: w.buyers } : w);
    return {
      address: a.address, name: a.name ?? "", dex: r.dex?.data?.id ?? "unknown", createdAt: a.pool_created_at ?? null,
      tokenIsBase, quoteMint, quoteSymbol, tokenReserve, quoteReserve, quotePriceUsd, tokenPriceUsd,
      reserveUsd: num(a.reserve_in_usd), quoteSideUsd, volume24hUsd: num(a.volume_usd?.h24),
      tx: { h1: flip(tx(a.transactions?.h1)), h24: flip(tx(a.transactions?.h24)) }, priceChange24h: num(a.price_change_percentage?.h24),
    } satisfies PoolView;
  });
}

export function normalizeToken(tokenRaw: any, infoRaw: any | null): Token {
  const a = tokenRaw?.data?.attributes ?? {}; const i = infoRaw?.data?.attributes ?? {};
  return {
    address: a.address, name: a.name ?? i.name ?? "?", symbol: a.symbol ?? i.symbol ?? "?", decimals: a.decimals ?? i.decimals ?? null,
    image: i.image?.small ?? (a.image_url && a.image_url !== "missing.png" ? a.image_url : null), coingeckoId: a.coingecko_coin_id ?? i.coingecko_coin_id ?? null,
    priceUsd: num(a.price_usd), fdvUsd: num(a.fdv_usd), mcapUsd: num(a.market_cap_usd), volume24hUsd: num(a.volume_usd?.h24), totalReserveUsd: num(a.total_reserve_in_usd),
    websites: Array.isArray(i.websites) ? i.websites.slice(0, 3) : [], twitter: i.twitter_handle ?? null, telegram: i.telegram_handle ?? null,
    gtScore: num(i.gt_score), gtVerified: typeof i.gt_verified === "boolean" ? i.gt_verified : null, isHoneypot: i.is_honeypot ?? null,
    cgMintAuthority: i.mint_authority ?? null, cgFreezeAuthority: i.freeze_authority ?? null,
  };
}

/** Holders from /info (count + distribution), /top_holders and /holders_chart. Pool vaults are detected by matching amounts to pool reserves. */
export function normalizeHolders(infoRaw: any | null, topRaw: any | null, chartRaw: any | null, pools: PoolView[], devPct: number | null): HoldersView {
  const h = infoRaw?.data?.attributes?.holders;
  const d = h?.distribution_percentage;
  const list: any[] = topRaw?.data?.attributes?.holders ?? [];
  const top: Holder[] = list.map((x) => {
    const amount = num(x.amount) ?? 0;
    const match = pools.find((p) => p.tokenReserve != null && p.tokenReserve > 0 && Math.abs(amount - p.tokenReserve) / p.tokenReserve < 0.02);
    const labelPool = /pool|amm|raydium|orca|meteora|pump\.?fun|pumpswap|whirlpool|lp\b|vault/i.test(String(x.label ?? ""));
    return { rank: x.rank, address: x.address, amount, label: x.label ?? null, pct: num(x.percentage) ?? 0, valueUsd: num(x.value), isPool: !!match || labelPool, poolNote: match ? `amount matches ${match.name} reserve (${match.dex})` : labelPool ? "labelled as a pool/program by CoinGecko" : undefined };
  });
  const exPool = top.filter((x) => !x.isPool);
  const chart = ((chartRaw?.data?.attributes?.token_holders_list ?? []) as [string, number][]).map(([t, n]) => ({ t, n }));
  const first = chart[0]?.n; const last = chart[chart.length - 1]?.n;
  return {
    observedAt: h?.last_updated ?? topRaw?.data?.attributes?.last_updated_at ?? null, count: num(h?.count),
    distribution: d ? { top10: num(d.top_10) ?? 0, r11_20: num(d["11_20"]) ?? 0, r21_40: num(d["21_40"]) ?? 0, rest: num(d.rest) ?? 0 } : null,
    top, topAvailable: top.length > 0,
    top10ExPoolPct: top.length ? exPool.slice(0, 10).reduce((s, x) => s + x.pct, 0) : null,
    largestExPool: exPool[0] ?? null, devHoldingPct: devPct,
    chart: chart.length > 120 ? chart.filter((_, i) => i % Math.ceil(chart.length / 120) === 0 || i === chart.length - 1) : chart,
    change7dPct: first && last ? ((last - first) / first) * 100 : null,
  };
}

const BUCKETS: [string, number][] = [["<$10", 10], ["$10–100", 100], ["$100–1K", 1000], ["$1K–10K", 10000], [">$10K", Infinity]];
/** Buy/sell flow from /pools/{pool}/trades (last 24h, up to 300 trades). "buy" = buying our token. */
export function normalizeFlow(tradesRaw: any | null, tokenAddress: string, observedAt: string): FlowView | null {
  const rows: any[] = tradesRaw?.data ?? [];
  if (!tradesRaw) return null;
  const buyers = new Map<string, number>(); const sellers = new Map<string, number>();
  let buys = 0, sells = 0, buyUsd = 0, sellUsd = 0, largest = 0, anomalous = 0;
  const bySize = BUCKETS.map(([bucket]) => ({ bucket, buys: 0, sells: 0 }));
  const times: string[] = [];
  for (const t of rows) {
    const a = t.attributes ?? {};
    if (a.is_anomalous) { anomalous++; continue; }
    const v = num(a.volume_in_usd) ?? 0;
    const isBuy = a.to_token_address === tokenAddress ? true : a.from_token_address === tokenAddress ? false : a.kind === "buy";
    const w = a.tx_from_address ?? "?";
    if (isBuy) { buys++; buyUsd += v; buyers.set(w, (buyers.get(w) ?? 0) + v); } else { sells++; sellUsd += v; sellers.set(w, (sellers.get(w) ?? 0) + v); }
    largest = Math.max(largest, v); times.push(a.block_timestamp);
    const bi = BUCKETS.findIndex(([, lim]) => v < lim); if (bi >= 0) (isBuy ? bySize[bi].buys++ : bySize[bi].sells++);
  }
  const both = [...buyers.keys()].filter((w) => sellers.has(w)).length;
  const active = new Set([...buyers.keys(), ...sellers.keys()]).size;
  const topBuy = [...buyers.values()].sort((a, b) => b - a).slice(0, 5).reduce((s, v) => s + v, 0);
  times.sort();
  return { observedAt, trades: buys + sells, windowFrom: times[0] ?? null, windowTo: times[times.length - 1] ?? null, buys, sells, buyUsd, sellUsd, uniqueBuyers: buyers.size, uniqueSellers: sellers.size, bothSidesWallets: both, activeWallets: active, top5BuyerSharePct: buyUsd > 0 ? (topBuy / buyUsd) * 100 : null, largestTradeUsd: largest, anomalous, bySize };
}

/** Daily OHLCV (/pools/{pool}/ohlcv/day) + pool ages + Shield's own liquidity snapshots. */
export function normalizeHistory(ohlcvRaw: any | null, pools: PoolView[], primary: PoolView | null, snapshots: { t: string; quoteSideUsd: number }[], observedAt: string): HistoryView {
  const now = Date.parse(observedAt);
  const list: number[][] = ohlcvRaw?.data?.attributes?.ohlcv_list ?? [];
  const closes = list.map((r) => ({ t: r[0], c: r[4], v: r[5] })).sort((a, b) => a.t - b.t);
  // When our token is the pool's quote, CoinGecko's OHLCV is for the base token; we request token=base/quote explicitly upstream.
  const maxClose = closes.length ? Math.max(...closes.map((x) => x.c)) : null; const lastClose = closes.length ? closes[closes.length - 1].c : null;
  const vol = (from: number, to: number) => closes.slice(Math.max(0, closes.length - to), closes.length - from).reduce((s, x) => s + x.v, 0);
  const ages = pools.map((p) => (p.createdAt ? (now - Date.parse(p.createdAt)) / 3.6e6 : null)).filter((x): x is number => x != null);
  const snaps = [...snapshots].sort((a, b) => a.t.localeCompare(b.t));
  return {
    observedAt, poolAgeHours: primary?.createdAt ? (now - Date.parse(primary.createdAt)) / 3.6e6 : null, oldestPoolAgeHours: ages.length ? Math.max(...ages) : null,
    days: closes.length, closes, maxClose, lastClose, drawdownPct: maxClose && lastClose != null ? ((lastClose - maxClose) / maxClose) * 100 : null,
    volume7d: closes.length >= 7 ? vol(0, 7) : null, volumePrev7d: closes.length >= 14 ? vol(7, 14) : null,
    liquidityTrend: snaps, liquidityChangePct: snaps.length >= 2 && snaps[0].quoteSideUsd > 0 ? ((snaps[snaps.length - 1].quoteSideUsd - snaps[0].quoteSideUsd) / snaps[0].quoteSideUsd) * 100 : null,
  };
}
