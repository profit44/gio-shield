import { NextResponse } from "next/server";
import { isSolanaAddress } from "@/lib/cg/client";
import { jupiterRoundTrip } from "@/lib/jupiter";
import { allow, ipFrom } from "@/lib/ratelimit";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const u = new URL(req.url); const mint = u.searchParams.get("mint") ?? ""; const dec = Number(u.searchParams.get("dec")); const usd = Number(u.searchParams.get("usd"));
  if (!isSolanaAddress(mint) || !Number.isInteger(dec) || dec < 0 || dec > 18 || !(usd >= 1 && usd <= 1_000_000)) return NextResponse.json({ error: "Invalid parameters." }, { status: 400 });
  if (!allow("j:" + ipFrom(req.headers), 12, 3000).ok) return NextResponse.json({ error: "Too many quotes; wait a minute." }, { status: 429 });
  return NextResponse.json(await jupiterRoundTrip(mint, dec, usd), { headers: { "cache-control": "no-store" } });
}
