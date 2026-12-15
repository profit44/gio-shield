import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import { getSampleIndex } from "@/lib/data";
export const revalidate = 300;

export default async function Home() {
  const samples = await getSampleIndex();
  const poolExample = samples.find((s) => s.symbol === "Bonk")?.primaryPool ?? null;
  return (<div>
    <p className="label" style={{ marginTop: 10 }}>Pre-trade due diligence for Solana</p>
    <h1 className="hero">Before you buy: what would you <span style={{ color: "var(--teal)" }}>actually</span> get, and could you get out?</h1>
    <p className="lead">Paste a token or pool address. GIO Shield reads CoinGecko onchain data and the token's mint account on Solana, then shows the risk signals it found (and didn't), with evidence and timestamps. The <b>Transaction Reality Check</b> tells you, for your trade size, how many tokens you'd receive after fees and price impact, what selling them straight back would return, and what happens to your exit if a big holder sells first.</p>
    <div className="card hl" style={{ marginTop: 14 }}><SearchBox /><p className="tiny muted" style={{ marginTop: 8 }}>Read-only. GIO Shield never asks you to sign anything and never says a token is "safe".</p>
      <div className="row tiny" style={{ marginTop: 8 }}><span className="muted">New here? Try an example:</span>{samples.filter((s) => s.summary && ["Bonk", "$WIF", "PYUSD"].includes(s.symbol ?? "")).map((s) => <Link key={s.address} className="pill" href={"/t/" + s.address}>{s.symbol} <span className="muted">(token)</span></Link>)}{poolExample && <Link className="pill" href={"/t/" + poolExample}>A Bonk pool <span className="muted">(pool address)</span></Link>}</div></div>

    <h2>Recent analyses of real tokens</h2>
    <p className="small muted" style={{ marginTop: -4 }}>Made by the watch pipeline every 6 hours and stored with their timestamps. Open one to see the full evidence, even when live data is unavailable.</p>
    <div className="grid g4">
      {samples.filter((s) => s.summary).map((s) => (
        <Link key={s.address} href={`/t/${s.address}`} className="card samplecard">
          <div className="row">{s.image ? <img src={s.image} alt="" width={28} height={28} style={{ borderRadius: "50%" }} /> : null}<b>{s.symbol}</b></div>
          <div className="tiny muted" style={{ margin: "4px 0 8px" }}>{s.why}</div>
          <div className="row" style={{ gap: 6 }}><span className="badge b-high">{s.summary!.high} high</span><span className="badge b-medium">{s.summary!.medium} medium</span><span className="badge b-organic">{s.summary!.notFound} not found</span></div>
          <div className="tiny muted" style={{ marginTop: 8 }}>{s.generatedAt.replace("T", " ").slice(0, 16)} UTC</div>
        </Link>))}
    </div>

    <h2>What it checks</h2>
    <div className="grid g3">
      <div className="card"><h3>Transaction Reality Check</h3><p className="small muted">Tokens received after pool fee, price impact, Token-2022 transfer fees and network fees; immediate sell-back value; round-trip loss; sandwich exposure at your slippage setting; exit-liquidity stress if the largest holder sells first; cross-checked against a live Jupiter quote.</p></div>
      <div className="card"><h3>Authorities, on-chain</h3><p className="small muted">Mint and freeze authority read directly from the mint account on Solana mainnet, plus Token-2022 extensions that can take fees, move or freeze your tokens (transfer fee, permanent delegate, transfer hook, pausable).</p></div>
      <div className="card"><h3>Holders</h3><p className="small muted">Top-holder concentration with liquidity-pool vaults excluded, largest single wallet, developer holding and the 7-day holder trend.</p></div>
      <div className="card"><h3>Liquidity</h3><p className="small muted">Exit liquidity (the SOL/USDC side you can actually sell into), liquidity vs market cap, and the trade size that moves the price 1% / 5% / 10%.</p></div>
      <div className="card"><h3>Pool history</h3><p className="small muted">Pool age, 30-day drawdown, and a liquidity trend from GIO Shield's own snapshots.</p></div>
      <div className="card"><h3>Buy / sell flow</h3><p className="small muted">Whether sells are going through, sell pressure, buy-side concentration and wallets churning both sides, from the latest trades.</p></div>
    </div>
  </div>);
}
