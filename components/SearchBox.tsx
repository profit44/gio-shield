"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function SearchBox({ initial = "" }: { initial?: string }) {
  const [v, setV] = useState(initial); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const router = useRouter();
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const a = v.trim().replace(/^.*\/(?=[1-9A-HJ-NP-Za-km-z]{32,44}$)/, "");
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) { setErr("That doesn't look like a Solana address (32–44 base58 characters)."); return; }
    setErr(null); setBusy(true); router.push("/t/" + a);
  };
  return (<form onSubmit={go}>
    <div className="search"><input value={v} onChange={(e) => setV(e.target.value)} placeholder="Paste a Solana token mint or pool address" aria-label="Token or pool address" autoComplete="off" spellCheck={false} /><button disabled={busy}>{busy ? "Checking…" : "Check"}</button></div>
    {err && <p className="small" style={{ color: "var(--amber)" }}>{err}</p>}
    {busy && <p className="small muted">Reading CoinGecko onchain data and the Solana mint account… usually 3–10 seconds.</p>}
  </form>);
}
