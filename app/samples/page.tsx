import Link from "next/link";
import { getSampleIndex } from "@/lib/data";
export const revalidate = 300;
export default async function Samples() {
  const s = await getSampleIndex();
  return (<div><h1>Stored analyses</h1><p className="lead">The watch pipeline (GitHub Actions, every 6 hours) analyses these real tokens with the same code as the live app, stores each result with its timestamp, and adds a liquidity snapshot for the main pool. The run report's SHA-256 is written to Solana devnet (see Reports).</p>
    <div className="tablewrap"><table><thead><tr><th>Token</th><th>Why it's here</th><th className="num">High</th><th className="num">Medium</th><th className="num">Not found</th><th className="num">Unknown</th><th>Analysed (UTC)</th></tr></thead><tbody>
      {s.map((x) => <tr key={x.address}><td><Link href={`/t/${x.address}?view=stored`}>{x.symbol ?? x.address.slice(0, 6)}</Link></td><td className="small">{x.why}{x.error ? <span className="muted"> · last run failed: {x.error}</span> : null}</td><td className="num">{x.summary?.high ?? "–"}</td><td className="num">{x.summary?.medium ?? "–"}</td><td className="num">{x.summary?.notFound ?? "–"}</td><td className="num">{x.summary?.unknown ?? "–"}</td><td className="tiny">{x.generatedAt.replace("T", " ").slice(0, 16)}</td></tr>)}
    </tbody></table></div></div>);
}
