/** Best-effort in-memory limiter (per server instance) protecting CoinGecko credits and public RPC from abuse. */
const hits = new Map<string, number[]>();
let global: number[] = [];
export function allow(ip: string, perMin = 8, globalPerHour = 150): { ok: boolean; reason?: string } {
  const now = Date.now();
  global = global.filter((t) => now - t < 3_600_000);
  if (global.length >= globalPerHour) return { ok: false, reason: "This deployment's hourly budget for live analyses is used up (it protects the API credits). Showing stored data where available." };
  const h = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (h.length >= perMin) { hits.set(ip, h); return { ok: false, reason: "Too many live analyses from your connection in the last minute. Please wait a moment." }; }
  h.push(now); hits.set(ip, h); global.push(now);
  if (hits.size > 5000) hits.clear();
  return { ok: true };
}
export const ipFrom = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
