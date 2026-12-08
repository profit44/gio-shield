"use client";
import { useState } from "react";
export default function VerifyButton({ id }: { id: string }) {
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false);
  return (<div>
    <button onClick={async () => { setBusy(true); try { setR(await (await fetch(`/api/reports/${id}/verify`)).json()); } finally { setBusy(false); } }} disabled={busy}>{busy ? "Checking devnet…" : "Verify against Solana devnet"}</button>
    {r && <div className={r.verified ? "ok" : "notice"} style={{ marginTop: 8 }}><b>{r.verified ? "Verified" : "Not verified"}</b>: {r.note}
      <div className="kv" style={{ marginTop: 6 }}><div>Recomputed SHA-256</div><div className="mono">{r.recomputedHash}</div><div>Memo on devnet</div><div className="mono">{r.memoOnChain ?? "n/a"}</div><div>Slot</div><div>{r.slot ?? "n/a"}</div></div></div>}
  </div>);
}
