import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { isSolanaAddress } from "@/lib/cg/client";
import { liveAnalysis } from "@/lib/live";
import { getSample, getSampleIndex } from "@/lib/data";
import { allow, ipFrom } from "@/lib/ratelimit";
import ReportView from "@/components/ReportView";
import SearchBox from "@/components/SearchBox";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params; return { title: `GIO Shield · ${address.slice(0, 6)}… pre-trade check` };
}

export default async function TokenPage({ params, searchParams }: { params: Promise<{ address: string }>; searchParams: Promise<{ view?: string }> }) {
  const { address } = await params; const sp = await searchParams;
  if (!isSolanaAddress(address)) return <div><h1>Not a Solana address</h1><p className="muted">Addresses are 32–44 base58 characters.</p><SearchBox /></div>;
  let liveError: string | null = null; let report = null;
  if (sp.view !== "stored") {
    const lim = allow(ipFrom(await headers()));
    if (!lim.ok) liveError = lim.reason!;
    else { const live = await liveAnalysis(address); report = live.report; liveError = live.error; }
  }
  if (!report) report = await getSample(address);
  if (!report) {
    const samples = (await getSampleIndex()).filter((s) => s.summary);
    return (<div>
      <h1>Couldn't analyse this address</h1>
      <div className="notice">{liveError ?? "No data."}</div>
      <p className="muted small" style={{ marginTop: 12 }}>Try another address, or open a stored analysis of a real token:</p>
      <div className="row">{samples.map((s) => <Link key={s.address} className="pill" href={`/t/${s.address}`}>{s.symbol}</Link>)}</div>
      <div className="card" style={{ marginTop: 14 }}><SearchBox initial={address} /></div>
    </div>);
  }
  return (<div>
    <div className="card" style={{ marginBottom: 14, padding: 10 }}><SearchBox /></div>
    <ReportView r={report} liveError={liveError} />
    <p className="tiny muted" style={{ marginTop: 14 }}>{report.mode === "live" ? <Link href={`/t/${address}?view=stored`}>Show the stored analysis instead</Link> : <Link href={`/t/${address}`}>Try live again</Link>} · <a href={`/api/analyze/${address}`}>JSON</a></p>
  </div>);
}
