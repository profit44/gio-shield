import type { ShieldReport } from "@/lib/types";
import { fmtNum, fmtPct, fmtUsd, short } from "@/lib/num";
import { poolOptions } from "@/lib/poolOptions";
import RealityCheck from "./RealityCheck";
import Signals from "./Signals";
import { Spark, SplitBar } from "./Charts";

const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

export default function ReportView({ r, liveError }: { r: ShieldReport; liveError?: string | null }) {
  const t = r.token; const primary = r.pools.find((p) => p.address === r.primaryPool) ?? null;
  const opts = poolOptions(r);
  return (<div>
    {r.mode === "sample" && <div className="notice" style={{ marginBottom: 12 }}>
      <b>Stored analysis, not live.</b> {liveError ? liveError + " " : ""}This is a real analysis of this token made at {r.generatedAt.replace("T", " ").slice(0, 16)} UTC ({ago(r.generatedAt)}) by the watch pipeline. Prices, liquidity and holders have likely changed since.
    </div>}
    <div className="row" style={{ gap: 14 }}>
      {t.image ? <img className="tokimg" src={t.image} alt="" /> : <div className="tokimg" />}
      <div style={{ minWidth: 0 }}>
        <h1 style={{ margin: 0 }}>{t.name} <span className="muted" style={{ fontSize: 18 }}>{t.symbol}</span></h1>
        <div className="mono muted">{t.address}</div>
      </div>
    </div>
    <div className="grid g4" style={{ marginTop: 12 }}>
      <div className="card"><div className="label">Price</div><div className="stat">{fmtUsd(t.priceUsd, 2)}</div></div>
      <div className="card"><div className="label">{t.mcapUsd ? "Market cap" : "FDV"}</div><div className="stat">{fmtUsd(t.mcapUsd ?? t.fdvUsd)}</div></div>
      <div className="card"><div className="label">Volume 24h</div><div className="stat">{fmtUsd(t.volume24hUsd)}</div></div>
      <div className="card"><div className="label">Exit liquidity (deepest pool)</div><div className="stat">{fmtUsd(primary?.quoteSideUsd)}</div><div className="tiny muted">{primary ? `${primary.quoteSymbol} side of ${primary.name}` : "no pool"}</div></div>
    </div>

    <div className="card" style={{ marginTop: 14 }}>
      <div className="row spread"><h2 style={{ margin: 0 }}>Result</h2><span className="tiny muted">{r.mode === "live" ? "Live" : "Stored"} · {r.generatedAt.replace("T", " ").slice(0, 19)} UTC · method {r.version}</span></div>
      <p style={{ fontSize: 17, margin: "8px 0 10px" }}>{r.summary.headline}</p>
      <div className="counts">
        <a className="c" href="#signals"><div className="n" style={{ color: "var(--red)" }}>{r.summary.high}</div><div className="tiny muted">high-severity signals found</div></a>
        <a className="c" href="#signals"><div className="n" style={{ color: "var(--amber)" }}>{r.summary.medium}</div><div className="tiny muted">medium signals found</div></a>
        <a className="c" href="#signals"><div className="n" style={{ color: "var(--green)" }}>{r.summary.notFound}</div><div className="tiny muted">checks: nothing found</div></a>
        <a className="c" href="#signals"><div className="n">{r.summary.unknown}</div><div className="tiny muted">could not check</div></a>
      </div>
      <div className="row" style={{ marginTop: 10 }}>{r.signals.filter((s) => s.status === "found").map((s) => <span key={s.id} className={"badge " + (s.severity === "high" ? "b-high" : "b-medium")}>{s.title}</span>)}</div>
      <p className="disclaimer" style={{ marginTop: 12 }}>"Not found" means GIO Shield did not see that risk in the data it read; it does not mean the token is safe. Tokens with no signals can still go to zero. Not financial advice.</p>
    </div>

    <nav className="row tiny" style={{ marginTop: 12, gap: 14 }} aria-label="Sections"><a href="#reality">Reality Check</a><a href="#signals">All checks</a><a href="#holders">Holders &amp; flow</a><a href="#history">History &amp; mint</a><a href="#pools">Pools</a></nav>
    <div style={{ marginTop: 14 }}>
      {r.reality ? <RealityCheck inputs={r.reality} options={opts} jupiter={r.jupiter} tokenSymbol={t.symbol} tokenMint={t.address} decimals={r.mint.decimals ?? t.decimals} observedAt={r.reality.observedAt} mode={r.mode} />
        : <div className="card"><h2 style={{ marginTop: 0 }}>Transaction Reality Check</h2><p className="muted">No pool with usable reserves was found, so there is no reliable estimate of what you'd receive. That alone is a reason for caution.</p></div>}
    </div>

    <h2 id="signals">All checks, with evidence</h2>
    <Signals signals={r.signals} />

    <div className="grid g2" style={{ marginTop: 18 }} id="holders">
      <div className="card">
        <h3>Top holders (CoinGecko)</h3>
        {r.holders.topAvailable ? <div className="tablewrap"><table><thead><tr><th>#</th><th>Wallet</th><th className="num">Share</th><th className="num">Value</th></tr></thead><tbody>
          {r.holders.top.slice(0, 12).map((h) => <tr key={h.rank}><td>{h.rank}</td><td><span className="mono">{short(h.address)}</span>{h.label ? <span className="pill">{h.label}</span> : null}{h.isPool ? <span className="pill" title={h.poolNote}>pool</span> : null}</td><td className="num">{fmtPct(h.pct, 2)}</td><td className="num">{fmtUsd(h.valueUsd)}</td></tr>)}
        </tbody></table></div> : <p className="muted small">No holder list from CoinGecko for this token.</p>}
        <p className="tiny muted">Holders: {fmtNum(r.holders.count)} · distribution top-10 {fmtPct(r.holders.distribution?.top10)}, 11–20 {fmtPct(r.holders.distribution?.r11_20)}, 21–40 {fmtPct(r.holders.distribution?.r21_40)} · updated {r.holders.observedAt ?? "n/a"}</p>
        <Spark values={r.holders.chart.map((c) => c.n)} label="holder count, last 7 days" color="#a78bfa" />
        <p className="tiny muted">Holder count over 7 days ({r.holders.chart[0]?.t?.slice(0, 10) ?? "?"} → {r.holders.chart[r.holders.chart.length - 1]?.t?.slice(0, 10) ?? "?"}).</p>
      </div>
      <div className="card">
        <h3>Buy / sell flow (last {r.flow?.trades ?? 0} trades)</h3>
        {r.flow ? <>
          <SplitBar a={r.flow.buyUsd} b={r.flow.sellUsd} la={`Buys ${fmtUsd(r.flow.buyUsd)} · ${r.flow.buys} trades · ${r.flow.uniqueBuyers} wallets`} lb={`Sells ${fmtUsd(r.flow.sellUsd)} · ${r.flow.sells} · ${r.flow.uniqueSellers}`} />
          <div className="tablewrap" style={{ marginTop: 10 }}><table><thead><tr><th>Trade size</th><th className="num">Buys</th><th className="num">Sells</th></tr></thead><tbody>{r.flow.bySize.map((b) => <tr key={b.bucket}><td>{b.bucket}</td><td className="num">{b.buys}</td><td className="num">{b.sells}</td></tr>)}</tbody></table></div>
          <p className="tiny muted">Window {r.flow.windowFrom?.replace("T", " ").slice(0, 16) ?? "?"} → {r.flow.windowTo?.replace("T", " ").slice(0, 16) ?? "?"} UTC · largest trade {fmtUsd(r.flow.largestTradeUsd)} · {r.flow.anomalous} anomalous trades excluded</p>
        </> : <p className="muted small">No trade data.</p>}
        {primary && <p className="tiny muted">Pool counters (CoinGecko): 1h {primary.tx.h1?.buys ?? "?"} buys / {primary.tx.h1?.sells ?? "?"} sells · 24h {primary.tx.h24?.buys ?? "?"} / {primary.tx.h24?.sells ?? "?"} ({primary.tx.h24?.buyers ?? "?"} buyers, {primary.tx.h24?.sellers ?? "?"} sellers)</p>}
      </div>
    </div>

    <div className="grid g2" style={{ marginTop: 14 }} id="history">
      <div className="card">
        <h3>Pool history</h3>
        {r.history && r.history.closes.length > 1 ? <><Spark values={r.history.closes.map((c) => c.c)} label="daily close price" /><p className="tiny muted">Daily close, last {r.history.days} days (CoinGecko OHLCV of the main pool). Drawdown from high: {fmtPct(r.history.drawdownPct)}.</p></> : <p className="small muted">Less than two days of daily price history.</p>}
        {r.history && r.history.liquidityTrend.length > 1 ? <><Spark values={r.history.liquidityTrend.map((s) => s.quoteSideUsd)} label="exit liquidity snapshots" color="#4ade80" /><p className="tiny muted">Exit liquidity across {r.history.liquidityTrend.length} GIO Shield snapshots: {fmtPct(r.history.liquidityChangePct)} change.</p></> : <p className="tiny muted">Liquidity trend: GIO Shield has {r.history?.liquidityTrend.length ?? 0} snapshot(s) of this pool; the trend appears after 2+ (watch pipeline runs every 6 hours).</p>}
      </div>
      <div className="card">
        <h3>Mint account (Solana mainnet, read-only)</h3>
        <div className="kv">
          <div>Program</div><div>{r.mint.program ?? "n/a"}</div>
          <div>Mint authority</div><div className="mono">{r.mint.mintAuthority ?? "none"}</div>
          <div>Freeze authority</div><div className="mono">{r.mint.freezeAuthority ?? "none"}</div>
          <div>Decimals / supply</div><div>{r.mint.decimals ?? "?"} / {r.mint.supply ?? "?"}</div>
          <div>Extensions</div><div>{r.mint.extensions.length ? r.mint.extensions.map((e) => <span key={e.name} className="pill" title={e.detail}>{e.name}{e.risky ? " ⚠" : ""}</span>) : "none"}</div>
          <div>Read at</div><div>{r.mint.checkedAt.replace("T", " ").slice(0, 19)} UTC, slot {r.mint.slot ?? "?"}</div>
        </div>
        {r.mint.error && <p className="small" style={{ color: "var(--amber)" }}>{r.mint.error}</p>}
      </div>
    </div>

    <div className="card" style={{ marginTop: 14 }}>
      <h3 id="pools">Pools (CoinGecko, top by liquidity)</h3>
      <div className="tablewrap"><table><thead><tr><th>Pool</th><th>DEX</th><th className="num">Exit side</th><th className="num">Total reserve</th><th className="num">Vol 24h</th><th>Created</th></tr></thead><tbody>
        {r.pools.map((p) => <tr key={p.address}><td>{p.name}{p.address === r.primaryPool ? <span className="pill">main</span> : null}<div className="mono muted">{p.address}</div></td><td>{p.dex}</td><td className="num">{fmtUsd(p.quoteSideUsd)}</td><td className="num">{fmtUsd(p.reserveUsd)}</td><td className="num">{fmtUsd(p.volume24hUsd)}</td><td className="tiny">{p.createdAt?.slice(0, 10) ?? "?"}</td></tr>)}
      </tbody></table></div>
    </div>

    <details className="card" style={{ marginTop: 14 }}>
      <summary>Data sources for this result ({r.sources.length} calls)</summary>
      <div className="tablewrap"><table><thead><tr><th>Endpoint (CoinGecko API)</th><th>Status</th><th>Fetched (UTC)</th><th className="num">ms</th></tr></thead><tbody>
        {r.sources.map((s, i) => <tr key={i}><td className="mono">{s.endpoint}</td><td>{s.status}{s.cached ? " (cache)" : ""}</td><td className="tiny">{s.fetchedAt.replace("T", " ").slice(0, 19)}</td><td className="num">{s.ms}</td></tr>)}
      </tbody></table></div>
      <p className="tiny muted">Also: Solana mainnet getAccountInfo for the mint (slot {r.mint.slot ?? "?"}){r.jupiter ? "; Jupiter quote API for the cross-check" : ""}. Report id {r.id}.</p>
    </details>
  </div>);
}
