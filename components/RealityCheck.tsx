"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import { realityCheck, exitValue, maxSpendUnder, LADDER_USD, type RealityResult } from "@/lib/engine/reality";
import type { JupiterCheck, RealityInputs } from "@/lib/types";
import type { PoolOption } from "@/lib/poolOptions";
import { fmtNum, fmtPct, fmtUsd } from "@/lib/num";

const PRESETS = [25, 100, 500, 1000, 5000];
type Props = { inputs: RealityInputs; options: PoolOption[]; jupiter: JupiterCheck | null; tokenSymbol: string; tokenMint: string; decimals: number | null; observedAt: string; mode: "live" | "sample" };

export default function RealityCheck({ inputs, options, jupiter, tokenSymbol, tokenMint, decimals, observedAt, mode }: Props) {
  const [spend, setSpend] = useState(100);
  const [poolKey, setPoolKey] = useState(options[0]?.key ?? "");
  const pool = options.find((o) => o.key === poolKey) ?? options[0];
  const [feeBps, setFeeBps] = useState(pool?.feeBps ?? inputs.feeBps);
  const [slipBps, setSlipBps] = useState(100);
  useEffect(() => { if (pool) setFeeBps(pool.feeBps); }, [poolKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const params = pool ? { quotePriceUsd: pool.quotePriceUsd, tokenReserve: pool.tokenReserve, quoteReserve: pool.quoteReserve, feeBps, transferFeeBps: inputs.transferFeeBps, transferFeeMaxTokens: inputs.transferFeeMaxTokens, networkFeeQuote: (inputs.networkFeeQuote * inputs.quotePriceUsd) / pool.quotePriceUsd, stress: inputs.stressHolders, slippageBps: slipBps } : null;
  const r: RealityResult | null = useMemo(() => (params ? realityCheck({ ...params, spendUsd: spend }) : null), [spend, poolKey, feeBps, slipBps]); // eslint-disable-line react-hooks/exhaustive-deps
  const ladder = useMemo(() => (params ? LADDER_USD.map((u) => ({ u, r: realityCheck({ ...params, spendUsd: u }) })) : []), [poolKey, feeBps, slipBps]); // eslint-disable-line react-hooks/exhaustive-deps
  const sizes = useMemo(() => (params ? { s3: maxSpendUnder(params, 3), s10: maxSpendUnder(params, 10) } : null), [poolKey, feeBps, slipBps]); // eslint-disable-line react-hooks/exhaustive-deps
  const [jq, setJq] = useState<JupiterCheck | null>(jupiter);
  const [jBusy, setJBusy] = useState(false);
  const requote = async () => {
    if (decimals == null) return; setJBusy(true);
    try { const res = await fetch(`/api/jupiter?mint=${tokenMint}&dec=${decimals}&usd=${spend}`); setJq(await res.json()); } catch { /* keep previous */ } finally { setJBusy(false); }
  };
  if (!pool || !r) return <div className="card"><h2 style={{ marginTop: 0 }}>Transaction Reality Check</h2><p className="muted">Pool reserves are unavailable for this token, so the Reality Check can't be computed. That by itself means there may be no reliable place to sell.</p></div>;
  const lvClass = "lv lv-" + r.verdict.level; const exClass = "lv lv-" + r.exit.level;
  const gap = jq?.ok && jq.spendUsd === spend && jq.roundTripPct != null ? jq.roundTripPct - r.roundTripLossPct : null;
  return (
    <div className="card hl" id="reality">
      <div className="row spread"><h2 style={{ margin: 0 }}>Transaction Reality Check</h2><span className="tiny muted">Pool data {mode === "sample" ? "stored" : "fetched"} {observedAt.replace("T", " ").slice(0, 16)} UTC</span></div>
      <p className="small muted" style={{ marginTop: 6 }}>What would you actually get, and what would you get back if you changed your mind and sold right away? Same pool, today's reserves, fees included.</p>
      <div className="form" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))" }}>
        <div><label>I want to spend (USD)</label><input type="number" min={1} step={1} value={spend} onChange={(e) => setSpend(Math.max(1, Number(e.target.value) || 1))} aria-label="Trade size in USD" /></div>
        <div style={{ gridColumn: "span 2" }}><label>Pool</label><select value={poolKey} onChange={(e) => setPoolKey(e.target.value)} aria-label="Pool">{options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></div>
        <div><label>Pool fee (%)</label><input type="number" min={0} max={10} step={0.05} value={feeBps / 100} onChange={(e) => setFeeBps(Math.max(0, Math.round(Number(e.target.value) * 100)))} aria-label="Pool fee percent" /></div>
        <div><label>Your slippage setting (%)</label><input type="number" min={0} max={50} step={0.1} value={slipBps / 100} onChange={(e) => setSlipBps(Math.max(0, Math.round(Number(e.target.value) * 100)))} aria-label="Slippage tolerance percent" /></div>
      </div>
      <div className="row" style={{ marginTop: 8 }}>{PRESETS.map((p) => <button key={p} className={"btn" + (p === spend ? "" : " ghost")} onClick={() => setSpend(p)}>{fmtUsd(p)}</button>)}</div>
      <p className="tiny muted" style={{ marginTop: 6 }}>Fee: {pool.feeNote}{feeBps !== pool.feeBps ? " (edited by you)" : ""}.</p>

      <div className={lvClass} style={{ marginTop: 12 }}>
        <div className="lvt">{r.verdict.title}</div>
        <div style={{ marginTop: 4 }}>{r.verdict.plain}</div>
        {sizes && <div className="small" style={{ marginTop: 8 }} id="size-advice"><b>Size this pool can take:</b> {sizes.s3 > 0 ? <>up to about <b>{fmtUsd(sizes.s3)}</b> keeps the round trip under 3%</> : <>no trade size keeps the round trip under 3% here (fees alone are too high)</>}; {sizes.s10 > 0 ? <>up to about <b>{fmtUsd(sizes.s10)}</b> keeps it under 10%.</> : <>no size stays under 10%.</>}</div>}
      </div>

      <div className="flow3" style={{ marginTop: 12 }}>
        <div className="card"><div className="label">You pay</div><div className="big">{fmtUsd(r.spendUsd + r.networkFeesUsd / 2, 2)}</div><div className="small muted">{fmtNum(r.spendQuote)} {pool.quoteSymbol} + network fee</div></div>
        <div className="arrow">→</div>
        <div className="card"><div className="label">You receive</div><div className="big">{fmtNum(r.tokensReceived)} <span style={{ fontSize: 16 }}>{tokenSymbol}</span></div><div className="small muted">worth {fmtUsd(r.valueAtMidUsd, 2)} at the market price · at worst {fmtNum(r.minTokens)} with your {fmtPct(r.slippageBps / 100)} slippage setting</div></div>
        <div className="arrow">→</div>
        <div className="card"><div className="label">Sell right back</div><div className="big" style={{ color: r.roundTripLossPct >= 10 ? "var(--red)" : r.roundTripLossPct >= 3 ? "var(--amber)" : "var(--green)" }}>{fmtUsd(r.sellBackUsd, 2)}</div><div className="small muted">round-trip loss {fmtUsd(r.roundTripLossUsd, 2)} ({fmtPct(r.roundTripLossPct, 2)})</div></div>
      </div>

      <div className="grid g2" style={{ marginTop: 12 }}>
        <div className="card">
          <h3>Where the money goes</h3>
          <div className="kv">
            <div>Price impact (buy)</div><div>{fmtPct(r.priceImpactPct, 2)}</div>
            <div>Pool fee (buy)</div><div>{fmtUsd(r.poolFeeQuote * pool.quotePriceUsd, 2)}</div>
            <div>Token-2022 transfer fee</div><div>{inputs.transferFeeBps ? `${fmtPct(inputs.transferFeeBps / 100, 2)} per transfer (${fmtNum(r.transferFeeOnBuy)} ${tokenSymbol} on the buy)` : "none"}</div>
            <div>Network fees (2 tx)</div><div>{fmtUsd(r.networkFeesUsd, 3)}</div>
            <div>Cost to enter</div><div>{fmtPct(r.entryCostPct, 2)} of what you pay</div>
            <div>Sandwich exposure</div><div>up to {fmtUsd(r.worstCaseExtraUsd, 2)} more if a bot fills you at your slippage limit</div>
          </div>
          <p className="tiny muted" style={{ marginTop: 8 }}>{inputs.networkFeeNote} {pool.poolType === "concentrated" ? "Concentrated-liquidity pool: modelled as x*y=k on its quote reserve; real impact can be lower for small trades and higher for large ones." : pool.poolType === "bonding-curve" ? "Bonding-curve pool: modelled as x*y=k on its current reserves (approximation)." : ""} {inputs.reserveNote}</p>
        </div>
        <div className={exClass}>
          <div className="lvt" style={{ fontSize: 17 }}>{r.exit.title}</div>
          <p className="small" style={{ margin: "6px 0" }}>{r.exit.plain}</p>
          <div className="kv">
            <div>Your position vs pool exit liquidity</div><div>{fmtPct(r.positionShareOfExitPct, 2)}</div>
            {r.stress.map((s) => <Fragment key={s.label}><div>If {s.label} first</div><div>you get back {fmtUsd(s.sellBackUsd, 2)} ({s.lossPct >= 0 ? "−" : "+"}{Math.abs(s.lossPct).toFixed(1)}%)</div></Fragment>)}
            <div>Buy size that moves price 1% / 5% / 10%</div><div>{fmtUsd(r.depth.impact1pctUsd)} / {fmtUsd(r.depth.impact5pctUsd)} / {fmtUsd(r.depth.impact10pctUsd)}</div>
          </div>
          <p className="tiny muted" style={{ marginTop: 8 }}>The largest holder is the largest non-pool wallet in CoinGecko's holder list; it may be an exchange or custodian that would not sell on-chain.</p>
        </div>
      </div>

      <h3 style={{ marginTop: 16 }}>How cost grows with size (this pool)</h3>
      <div className="tablewrap"><table><thead><tr><th>Spend</th><th className="num">You receive</th><th className="num">Price impact</th><th className="num">Sell right back</th><th className="num">Round-trip loss</th><th>Verdict</th></tr></thead>
        <tbody>{ladder.map(({ u, r: x }) => x && <tr key={u}><td>{fmtUsd(u)}</td><td className="num">{fmtNum(x.tokensReceived)}</td><td className="num">{fmtPct(x.priceImpactPct, 2)}</td><td className="num">{fmtUsd(x.sellBackUsd, 2)}</td><td className="num">{fmtPct(x.roundTripLossPct, 2)}</td><td><span className={"badge " + (x.verdict.level === "ok" ? "b-low" : x.verdict.level === "caution" ? "b-medium" : "b-high")}>{x.verdict.title}</span></td></tr>)}</tbody></table></div>

      <h3 style={{ marginTop: 16 }}>Independent check: Jupiter live quote</h3>
      {jq ? (jq.ok ? <div className="small">
        At {jq.observedAt.replace("T", " ").slice(0, 19)} UTC, Jupiter quoted {fmtUsd(jq.spendUsd)} USDC → {fmtNum(jq.outTokens)} {tokenSymbol} (price impact {fmtPct(jq.priceImpactPct, 2)}, route {jq.route.join(" → ") || "?"}), and selling those back → {fmtUsd(jq.sellBackQuote, 2)}: a round-trip loss of <b>{fmtPct(jq.roundTripPct, 2)}</b>.
        {gap != null && <span className="muted"> Model for the same size: {fmtPct(r.roundTripLossPct, 2)}{Math.abs(gap) > 2 ? " — the gap is large: liquidity may have changed since the pool snapshot, or the fee assumption is off. Trust the worse number." : " — consistent."}</span>}
        {jq.spendUsd !== spend && <span className="muted"> (Quote was for {fmtUsd(jq.spendUsd)}.)</span>}
      </div> : <p className="small muted">{jq.note}</p>) : <p className="small muted">Not checked.</p>}
      <div className="row" style={{ marginTop: 6 }}><button className="btn ghost" onClick={requote} disabled={jBusy || decimals == null}>{jBusy ? "Quoting…" : `Get a live Jupiter quote for ${fmtUsd(spend)}`}</button><span className="tiny muted">Read-only quote; no transaction is built or signed.</span></div>

      <WalletPanel params={params} tokenMint={tokenMint} tokenSymbol={tokenSymbol} spendUsd={spend} />
    </div>
  );
}

type PhantomProvider = { isPhantom?: boolean; connect: (o?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString(): string } }>; disconnect: () => Promise<void> };
function WalletPanel({ params, tokenMint, tokenSymbol, spendUsd }: { params: Parameters<typeof exitValue>[0] | null; tokenMint: string; tokenSymbol: string; spendUsd: number }) {
  const [owner, setOwner] = useState("");
  const [via, setVia] = useState<"phantom" | "manual" | null>(null);
  const [data, setData] = useState<{ amount: number; sol: number; solUsd: number | null; checkedAt: string; slot: number | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const provider = (): PhantomProvider | null => { const w = window as any; const p = w.phantom?.solana ?? w.solana; return p?.isPhantom ? p : null; };
  const load = async (addr: string, how: "phantom" | "manual") => {
    setBusy(true); setErr(null);
    try { const r = await fetch(`/api/wallet?owner=${encodeURIComponent(addr)}&mint=${tokenMint}`); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "failed"); setOwner(addr); setVia(how); setData(j); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const connect = async () => {
    const p = provider(); if (!p) { setErr("Phantom not detected in this browser. You can paste a wallet address instead (read-only)."); return; }
    try { const res = await p.connect(); await load(res.publicKey.toString(), "phantom"); } catch { setErr("Connection was cancelled."); }
  };
  const disconnect = async () => { try { await provider()?.disconnect(); } catch { /* ignore */ } setData(null); setVia(null); setOwner(""); };
  const ev = data && params ? exitValue(params, data.amount) : null;
  return (
    <div className="card" style={{ marginTop: 16, background: "var(--panel2)" }}>
      <h3>Your wallet (optional, read-only)</h3>
      <p className="tiny muted" style={{ marginTop: 0 }}>Connecting only shares your public address. GIO Shield never asks Phantom to sign or send anything. Balances are read from Solana mainnet RPC.</p>
      {!data ? <div className="row">
        <button onClick={connect} disabled={busy}>Connect Phantom (read-only)</button>
        <span className="muted small">or</span>
        <form className="row" style={{ flex: 1, minWidth: 240 }} onSubmit={(e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem("w") as HTMLInputElement).value.trim(); if (v) load(v, "manual"); }}>
          <input name="w" placeholder="Paste a wallet address" style={{ flex: 1 }} aria-label="Wallet address" /><button className="btn ghost" disabled={busy}>Check</button>
        </form>
      </div> : <div>
        <div className="row spread"><span className="mono">{owner}</span><button className="btn ghost" onClick={disconnect}>{via === "phantom" ? "Disconnect" : "Clear"}</button></div>
        <div className="kv" style={{ marginTop: 8 }}>
          <div>{tokenSymbol} held</div><div>{fmtNum(data.amount)}{ev ? ` (≈ ${fmtUsd(ev.quotedUsd, 2)} at the quoted price)` : ""}</div>
          {ev && <><div>If you sold all of it now</div><div><b>{fmtUsd(ev.exitUsd, 2)}</b> ({ev.lossPct.toFixed(1)}% below the quoted value) · {fmtPct(ev.shareOfExitPct, 2)} of the pool's exit liquidity</div></>}
          <div>SOL balance</div><div>{data.sol.toFixed(4)} SOL{data.solUsd ? ` (≈ ${fmtUsd(data.sol * data.solUsd, 2)})` : ""}</div>
          {data.solUsd ? <><div>This {fmtUsd(spendUsd)} trade</div><div>{data.sol * data.solUsd < spendUsd ? "more than this wallet's SOL balance" : fmtPct((spendUsd / (data.sol * data.solUsd)) * 100, 1) + " of this wallet's SOL balance"}</div></> : null}
          <div>Read at</div><div>{data.checkedAt.replace("T", " ").slice(0, 19)} UTC{data.slot ? `, slot ${data.slot}` : ""}</div>
        </div>
      </div>}
      {err && <p className="small" style={{ color: "var(--amber)" }}>{err}</p>}
    </div>
  );
}
