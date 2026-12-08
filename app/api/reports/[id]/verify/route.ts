import { NextResponse } from "next/server";
import { verifyReport } from "@/lib/verify";
export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^run-[0-9T]+$/.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  return NextResponse.json(await verifyReport(id), { headers: { "cache-control": "no-store" } });
}
