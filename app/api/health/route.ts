import { NextResponse } from "next/server";
import { getReportIndex, getSampleIndex } from "@/lib/data";
import { rpc, MAINNET_RPC } from "@/lib/solana/rpc";
export const dynamic = "force-dynamic";
/** Health: configuration (booleans only, never values), stored data freshness and upstream reachability. */
export async function GET() {
  const [samples, reports, slot] = await Promise.all([getSampleIndex(), getReportIndex(), rpc<number>("getSlot", [], MAINNET_RPC).then((r) => r.result).catch(() => null)]);
  return NextResponse.json({
    ok: true, coingeckoKeyConfigured: !!process.env.COINGECKO_API_KEY, plan: process.env.COINGECKO_API_PLAN ?? "pro",
    samples: samples.length, newestSample: samples.map((s) => s.generatedAt).sort().pop() ?? null, newestRun: reports[0]?.t ?? null, newestRunAnchored: !!reports[0]?.anchor,
    solanaMainnetSlot: slot, checkedAt: new Date().toISOString(),
  }, { headers: { "cache-control": "no-store" } });
}
