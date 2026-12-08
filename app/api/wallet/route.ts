import { NextResponse } from "next/server";
import { isSolanaAddress } from "@/lib/cg/client";
import { walletSol, walletTokenBalance } from "@/lib/solana/rpc";
import { allow, ipFrom } from "@/lib/ratelimit";
import { cg } from "@/lib/cg/client";
export const dynamic = "force-dynamic";

/** Read-only wallet balances (SOL + one token). No signing, no transaction building. */
export async function GET(req: Request) {
  const u = new URL(req.url); const owner = u.searchParams.get("owner") ?? ""; const mint = u.searchParams.get("mint") ?? "";
  if (!isSolanaAddress(owner) || !isSolanaAddress(mint)) return NextResponse.json({ error: "Invalid wallet or token address." }, { status: 400 });
  if (!allow("w:" + ipFrom(req.headers), 20, 2000).ok) return NextResponse.json({ error: "Too many wallet reads; wait a minute." }, { status: 429 });
  try {
    const [tok, sol, px] = await Promise.all([walletTokenBalance(owner, mint), walletSol(owner), cg<any>("/simple/price?ids=solana&vs_currencies=usd", { ttlSeconds: 300 }).catch(() => null)]);
    const solUsd = Number(px?.solana?.usd) || null;
    return NextResponse.json({ amount: tok.amount, accounts: tok.accounts, sol, solUsd, checkedAt: tok.checkedAt, slot: tok.slot }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: "Solana RPC unavailable: " + (e as Error).message }, { status: 503 }); }
}
