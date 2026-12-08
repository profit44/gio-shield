import { NextResponse } from "next/server";
import { isSolanaAddress } from "@/lib/cg/client";
import { liveAnalysis } from "@/lib/live";
import { getSample } from "@/lib/data";
import { allow, ipFrom } from "@/lib/ratelimit";
export const dynamic = "force-dynamic";

/** JSON API: live analysis, or the stored sample (clearly marked) when live data is unavailable. */
export async function GET(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "Not a valid Solana address." }, { status: 400 });
  const lim = allow(ipFrom(req.headers));
  const live = lim.ok ? await liveAnalysis(address) : { report: null, error: lim.reason!, notFound: false };
  if (live.report) return NextResponse.json(live.report, { headers: { "cache-control": "no-store" } });
  const sample = await getSample(address);
  if (sample) return NextResponse.json({ ...sample, liveError: live.error }, { headers: { "cache-control": "no-store" } });
  return NextResponse.json({ error: live.error }, { status: live.notFound ? 404 : lim.ok ? 503 : 429 });
}
