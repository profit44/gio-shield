import { getReportIndex, getRunReport } from "@/lib/data";
import VerifyButton from "@/components/VerifyButton";
export const revalidate = 120;
export default async function Reports() {
  const idx = await getReportIndex(); const latest = idx[0] ? await getRunReport(idx[0].id) : null;
  return (<div><h1>Evidence reports</h1>
    <p className="lead">Each watch run writes a report listing every stored analysis and its SHA-256. The run report's own hash is written to Solana devnet with the SPL Memo program (<code>gio-shield:v1:&lt;run&gt;:&lt;sha256&gt;</code>), so anyone can check the stored results were not edited later.</p>
    {latest && <div className="card hl"><div className="row spread"><h3 style={{ margin: 0 }}>Latest: {latest.id}</h3><span className="tiny muted">{latest.t}</span></div>
      <div className="tablewrap" style={{ marginTop: 8 }}><table><thead><tr><th>Token</th><th>Analysis id</th><th>SHA-256 of the stored analysis</th><th className="num">High</th><th className="num">Medium</th></tr></thead><tbody>
        {latest.samples.map((s: any) => <tr key={s.address}><td className="mono">{s.address.slice(0, 6)}…</td><td className="tiny">{s.reportId}</td><td className="mono">{s.hash}</td><td className="num">{s.high}</td><td className="num">{s.medium}</td></tr>)}
      </tbody></table></div>
      <div style={{ marginTop: 10 }}><VerifyButton id={latest.id} /></div></div>}
    <h2>All runs</h2>
    <div className="tablewrap"><table><thead><tr><th>Run</th><th>Time (UTC)</th><th className="num">Samples</th><th>Devnet transaction</th></tr></thead><tbody>
      {idx.map((r) => <tr key={r.id}><td>{r.id}</td><td className="tiny">{r.t.replace("T", " ").slice(0, 19)}</td><td className="num">{r.samples}</td><td>{r.anchor ? <a className="mono" href={`https://explorer.solana.com/tx/${r.anchor.signature}?cluster=devnet`} target="_blank" rel="noreferrer">{r.anchor.signature.slice(0, 20)}…</a> : <span className="muted tiny">not anchored</span>}</td></tr>)}
    </tbody></table></div></div>);
}
