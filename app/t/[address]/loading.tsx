export default function Loading() {
  return (<div className="card" style={{ marginTop: 20 }}><h2 style={{ marginTop: 0 }}>Checking…</h2><p className="muted">Reading CoinGecko onchain data (token, pools, holders, trades, daily prices), the mint account on Solana mainnet and a Jupiter quote. Usually 3–10 seconds.</p></div>);
}
