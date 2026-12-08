import { T, METHOD_VERSION } from "@/lib/engine/signals";
import { DEX_FEES, NETWORK_FEE_SOL } from "@/lib/engine/fees";
export const metadata = { title: "GIO Shield · Method" };
export default function Method() {
  return (<div style={{ maxWidth: 900 }}>
    <h1>Method ({METHOD_VERSION})</h1>
    <p className="lead">Every rule, threshold, formula and limit. A check either finds a risk signal, finds nothing, or could not be completed. GIO Shield never rates a token as safe.</p>
    <h2>Transaction Reality Check</h2>
    <div className="card small">
      <p><b>Pool state.</b> The pool's quote reserve Q (the SOL/USDC side sellers take out) comes from CoinGecko's pool composition. The token-side reserve is set to T = Q × quote price ÷ token price, so the model's price equals the market price. For x*y=k pools this equals the real balance; for concentrated-liquidity pools it is an approximation (we print when vault balances differ by more than 5%).</p>
      <p><b>Buy.</b> tokens_out = s(1−f)·T ÷ (Q + s(1−f)), s = spend in the quote token, f = pool fee. Token-2022 transfer fee is deducted from what arrives. Price impact = s(1−f) ÷ Q.</p>
      <p><b>Sell right back.</b> The received tokens (minus any transfer fee) are sold into the pool at today's price: quote_out = t(1−f)·Q ÷ (T + t(1−f)), minus the network fee. Arbitrage normally pulls the price back within seconds after your buy, so the model charges price impact on the way in and on the way out. Round-trip loss = (paid − returned) ÷ paid.</p>
      <p><b>Verdicts.</b> Round-trip loss &lt; 3%: normal friction · 3–10%: expensive · 10–30%: very expensive · ≥ 30%: most of this money would not come back.</p>
      <p><b>Sandwich exposure.</b> With slippage tolerance x, a bot can legally fill you at up to x worse: shown as the extra dollars at risk.</p>
      <p><b>Exit-liquidity stress.</b> The largest non-pool holder sells 10%, 25% or 100% of their tokens into the same pool (or all top pools combined) before you; then you sell. Signal threshold: your sell-back loses ≥ {T.stressHigh}% when the largest holder sells 25%, computed on all top pools combined.</p>
      <p><b>Depth.</b> Buy size that moves the price p% = p × Q ÷ (1 − f).</p>
      <p><b>Cross-check.</b> Jupiter's public quote API (read-only) quotes USDC → token and the received amount back to USDC across all routes. The signal uses the worse of model and Jupiter.</p>
      <p><b>Network fee.</b> {NETWORK_FEE_SOL} SOL per swap (5,000-lamport base + 100,000-lamport priority, assumed). First-time buyers also lock ~0.002 SOL rent for a token account (refundable).</p>
    </div>
    <h3>Pool fee assumptions (CoinGecko does not publish fee tiers)</h3>
    <div className="tablewrap"><table><thead><tr><th>CoinGecko dex id</th><th className="num">Fee</th><th>Note</th></tr></thead><tbody>
      {Object.entries(DEX_FEES).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{(v.bps / 100).toFixed(2)}%</td><td className="small">{v.note}</td></tr>)}
      <tr><td>pumpswap (canonical, SOL pair)</td><td className="num">1.25%→0.30%</td><td className="small">Market-cap fee ladder (pump.fun fees page): 0–420 SOL 1.25%, 420–1,470 1.20%, 4,420+ 1.00%, 29,470+ 0.75%, 68,770+ 0.45%, 98,240+ 0.30%; between published tiers we use the next-lower published tier.</td></tr>
      <tr><td>other</td><td className="num">0.30%</td><td className="small">Unknown DEX: 0.30% assumed. Users can edit the fee in the Reality Check.</td></tr>
    </tbody></table></div>
    <h2>Signals and thresholds</h2>
    <div className="tablewrap"><table><thead><tr><th>Check</th><th>Found when</th><th>Severity</th><th>Source</th></tr></thead><tbody>
      <tr><td>Mint authority</td><td>mintAuthority is set on the mint account</td><td>high</td><td>Solana RPC getAccountInfo (jsonParsed); CoinGecko info shown as cross-check</td></tr>
      <tr><td>Freeze authority</td><td>freezeAuthority is set</td><td>high</td><td>Solana RPC</td></tr>
      <tr><td>Token-2022 extensions</td><td>transfer fee (or fee authority), permanent delegate, transfer hook, pausable, non-transferable, frozen default state</td><td>high / medium</td><td>Solana RPC</td></tr>
      <tr><td>Honeypot flag</td><td>CoinGecko is_honeypot = yes ("unknown" when CoinGecko has no verdict)</td><td>high</td><td>CoinGecko token info</td></tr>
      <tr><td>Top-10 concentration</td><td>top-10 non-pool wallets ≥ {T.top10ExPoolMed}% (high ≥ {T.top10ExPoolHigh}%)</td><td>medium / high</td><td>CoinGecko top_holders; pool vaults excluded when the amount matches a pool reserve within 2% or the label names a pool</td></tr>
      <tr><td>Largest wallet</td><td>≥ {T.singleMed}% (high ≥ {T.singleHigh}%)</td><td>medium / high</td><td>CoinGecko top_holders</td></tr>
      <tr><td>Developer holding</td><td>≥ {T.devMed}%</td><td>medium</td><td>CoinGecko token info</td></tr>
      <tr><td>Holder trend</td><td>holder count falls ≥ {Math.abs(T.holderDropMed)}% over 7 days</td><td>medium</td><td>CoinGecko holders_chart</td></tr>
      <tr><td>Exit liquidity</td><td>deepest pool's quote side &lt; {"$"}{T.quoteSideMed.toLocaleString()} (high &lt; {"$"}{T.quoteSideHigh.toLocaleString()})</td><td>medium / high</td><td>CoinGecko pool composition</td></tr>
      <tr><td>Liquidity vs value</td><td>quote side of top pools &lt; {T.liqToMcapMed}% of market cap (FDV if no market cap)</td><td>medium</td><td>CoinGecko</td></tr>
      <tr><td>Pool age</td><td>&lt; 7 days (high &lt; 24 h)</td><td>medium / high</td><td>CoinGecko pool_created_at</td></tr>
      <tr><td>Drawdown</td><td>last daily close ≤ {T.drawdownMed}% from the 30-day high</td><td>medium</td><td>CoinGecko OHLCV (day)</td></tr>
      <tr><td>Liquidity trend</td><td>quote-side liquidity falls ≥ {Math.abs(T.liqDropHigh)}% across GIO Shield snapshots (needs 2+)</td><td>high</td><td>GIO Shield snapshot log</td></tr>
      <tr><td>Activity</td><td>&lt; {T.minTrades} trades in the sample</td><td>medium</td><td>CoinGecko trades (last 24 h, up to 300)</td></tr>
      <tr><td>Sells happening</td><td>≥ {T.noSellMinBuys} buys and zero sells</td><td>high</td><td>CoinGecko trades</td></tr>
      <tr><td>Sell pressure</td><td>sell USD ≥ {T.sellPressure}× buy USD</td><td>medium</td><td>CoinGecko trades</td></tr>
      <tr><td>Buy concentration</td><td>top-5 buyers ≥ {T.top5BuyersMed}% of buy volume with ≥ 10 buyers</td><td>medium</td><td>CoinGecko trades</td></tr>
      <tr><td>Churn</td><td>≥ {T.bothSidesMed}% of ≥ 10 active wallets both bought and sold</td><td>medium</td><td>CoinGecko trades</td></tr>
      <tr><td>Round-trip cost ({"$"}{T.defaultSpendUsd})</td><td>≥ {T.roundTripMed}% (high ≥ {T.roundTripHigh}%), worse of model and Jupiter</td><td>medium / high</td><td>Model + Jupiter</td></tr>
      <tr><td>Exit-liquidity stress</td><td>see above</td><td>high</td><td>Model on all top pools</td></tr>
    </tbody></table></div>
    <h2>Limits</h2>
    <ul className="small">
      <li>Holder lists come from CoinGecko and may label exchanges or custodians as ordinary wallets; the stress test may then overstate risk. Labels are shown when known.</li>
      <li>The trade sample is the last 24 hours, up to 300 trades, of the main pool only.</li>
      <li>Pool fees are assumptions per DEX (editable). Concentrated-liquidity and bonding-curve pools are approximated as x*y=k.</li>
      <li>Liquidity trend needs at least two snapshots; it exists only for pools the watch pipeline has seen or that were analysed before.</li>
      <li>Nothing here can detect every scam: a token with zero signals can still lose all its value.</li>
    </ul>
  </div>);
}
