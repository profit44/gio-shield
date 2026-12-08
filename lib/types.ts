export type SignalStatus = "found" | "not_found" | "unknown";
export type Severity = "high" | "medium" | "low";
export type Group = "authority" | "holders" | "liquidity" | "history" | "flow" | "reality";
export interface Evidence { label: string; value: string }
/** One due-diligence check. "found" means a risk signal was observed; "not_found" never means "safe". */
export interface Signal {
  id: string; group: Group; title: string; status: SignalStatus; severity: Severity;
  plain: string; evidence: Evidence[]; source: string; observedAt: string;
}
export interface SourceRecord { endpoint: string; fetchedAt: string; status: number; ms: number; cached?: boolean }

export interface TxWindow { buys: number; sells: number; buyers: number; sellers: number }
export interface PoolView {
  address: string; name: string; dex: string; createdAt: string | null;
  tokenIsBase: boolean; quoteMint: string; quoteSymbol: string;
  tokenReserve: number | null; quoteReserve: number | null; quotePriceUsd: number | null; tokenPriceUsd: number | null;
  reserveUsd: number | null; quoteSideUsd: number | null; volume24hUsd: number | null;
  tx: { h1: TxWindow | null; h24: TxWindow | null }; priceChange24h: number | null;
}
export interface MintInfo {
  checkedAt: string; slot: number | null; exists: boolean; program: "spl-token" | "spl-token-2022" | "other" | null; ownerProgram: string | null;
  mintAuthority: string | null; freezeAuthority: string | null; supply: string | null; decimals: number | null;
  extensions: { name: string; detail: string; risky: boolean }[];
  transferFeeBps: number; transferFeeMax: number | null; error?: string;
}
export interface Holder { rank: number; address: string; amount: number; label: string | null; pct: number; valueUsd: number | null; isPool: boolean; poolNote?: string }
export interface HoldersView {
  observedAt: string | null; count: number | null; distribution: { top10: number; r11_20: number; r21_40: number; rest: number } | null;
  top: Holder[]; topAvailable: boolean; top10ExPoolPct: number | null; largestExPool: Holder | null; devHoldingPct: number | null;
  chart: { t: string; n: number }[]; change7dPct: number | null;
}
export interface FlowView {
  observedAt: string; trades: number; windowFrom: string | null; windowTo: string | null;
  buys: number; sells: number; buyUsd: number; sellUsd: number; uniqueBuyers: number; uniqueSellers: number;
  bothSidesWallets: number; activeWallets: number; top5BuyerSharePct: number | null; largestTradeUsd: number; anomalous: number;
  bySize: { bucket: string; buys: number; sells: number }[];
}
export interface HistoryView {
  observedAt: string; poolAgeHours: number | null; oldestPoolAgeHours: number | null; days: number;
  closes: { t: number; c: number; v: number }[]; maxClose: number | null; lastClose: number | null; drawdownPct: number | null;
  volume7d: number | null; volumePrev7d: number | null; liquidityTrend: { t: string; quoteSideUsd: number }[]; liquidityChangePct: number | null;
}
export interface RealityInputs {
  pool: string; quoteMint: string; quoteSymbol: string; tokenSymbol: string; quotePriceUsd: number; tokenReserve: number; tokenReserveReported: number; reserveNote: string; quoteReserve: number;
  combined: { quoteReserve: number; tokenReserve: number; pools: number } | null;
  feeBps: number; feeSource: string; transferFeeBps: number; transferFeeMaxTokens: number | null; networkFeeQuote: number; networkFeeNote: string; solUsd: number | null; tokenPriceUsd: number;
  stressHolders: { label: string; tokens: number; pct: number }[]; poolType: string; observedAt: string;
}
export interface JupiterCheck {
  observedAt: string; spendUsd: number; ok: boolean; outTokens: number | null; priceImpactPct: number | null; route: string[];
  sellBackQuote: number | null; roundTripPct: number | null; note: string;
}
export interface Token {
  address: string; name: string; symbol: string; decimals: number | null; image: string | null; coingeckoId: string | null;
  priceUsd: number | null; fdvUsd: number | null; mcapUsd: number | null; volume24hUsd: number | null; totalReserveUsd: number | null;
  websites: string[]; twitter: string | null; telegram: string | null; gtScore: number | null; gtVerified: boolean | null; isHoneypot: string | null;
  cgMintAuthority: string | null; cgFreezeAuthority: string | null;
}
export interface ShieldReport {
  id: string; version: string; generatedAt: string; mode: "live" | "sample"; query: string;
  token: Token; pools: PoolView[]; primaryPool: string | null;
  mint: MintInfo; holders: HoldersView; flow: FlowView | null; history: HistoryView | null;
  reality: RealityInputs | null; jupiter: JupiterCheck | null;
  signals: Signal[]; summary: { high: number; medium: number; low: number; notFound: number; unknown: number; headline: string };
  sources: SourceRecord[];
}
