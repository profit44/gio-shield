import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fx, BONK } from "./helpers";

const KEY = "test-key-should-never-leak-123";
const json = (b: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", ...headers } });

function router(opts: { tokenStatus?: number; poolPath?: boolean } = {}) {
  const calls: string[] = [];
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(url);
    if (url.includes("api.mainnet-beta") || url.includes("rpc")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      if (body.method === "getAccountInfo") return json(fx("rpc-mint-bonk-2026-12-08.json"));
      return json({ result: null });
    }
    if (url.includes("jup.ag")) return json({ error: "no route" }, 400);
    const u = url.replace(/^https:\/\/[^/]+\/api\/v3/, "");
    if (u.startsWith(`/onchain/networks/solana/tokens/${BONK}?`)) return opts.tokenStatus ? json({}, opts.tokenStatus) : json(fx("cg-bonk-token-2026-12-08.json"));
    if (u.startsWith("/onchain/networks/solana/tokens/POOLADDRxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx?")) return json({}, 404);
    if (u.startsWith("/onchain/networks/solana/pools/POOLADDRxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx?")) { const p = fx("cg-bonk-token-2026-12-08.json").included[0]; return json({ data: { ...p, attributes: { ...p.attributes, address: "POOLADDRxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" } } }); }
    if (u.includes("/info")) return json(fx("cg-bonk-info-2026-12-08.json"));
    if (u.includes("/top_holders")) return json(fx("cg-bonk-top-holders-2026-12-08.json"));
    if (u.includes("/holders_chart")) return json(fx("cg-bonk-holders-chart-2026-12-08.json"));
    if (u.includes("/trades")) return json(fx("cg-bonk-trades-2026-12-08.json"));
    if (u.includes("/ohlcv/day")) return json(fx("cg-bonk-ohlcv-day-2026-12-08.json"));
    if (u.startsWith("/simple/price")) return json({ solana: { usd: 60 } });
    return json({ status: { error_code: 404 } }, 404);
  });
  return { f, calls };
}

beforeEach(() => { vi.resetModules(); process.env.COINGECKO_API_KEY = KEY; });
afterEach(() => { vi.unstubAllGlobals(); delete process.env.COINGECKO_API_KEY; });

describe("analyze() end to end on recorded real responses", () => {
  it("builds a full report with evidence, timestamps and no secret", async () => {
    const { f } = router(); vi.stubGlobal("fetch", f);
    const { analyze } = await import("../lib/analyze");
    const r = await analyze(BONK, { snapshots: async () => [{ t: "2026-12-07T00:00:00Z", quoteSideUsd: 70000 }] });
    expect(r.token.symbol).toBe("Bonk"); expect(r.primaryPool).toBeTruthy(); expect(r.reality).not.toBeNull();
    expect(r.signals.length).toBeGreaterThanOrEqual(18);
    for (const s of r.signals) { expect(["found", "not_found", "unknown"]).toContain(s.status); expect(s.source.length).toBeGreaterThan(5); expect(Number.isNaN(Date.parse(s.observedAt))).toBe(false); }
    expect(r.signals.find((s) => s.id === "auth.mint")!.status).toBe("not_found");
    expect(r.signals.find((s) => s.id === "hist.liqtrend")!.status).not.toBe("unknown");
    expect(r.jupiter?.ok).toBe(false); // Jupiter failure degrades to a note, not an error
    expect(JSON.stringify(r)).not.toContain(KEY);
    expect(r.sources.every((s) => !s.endpoint.includes(KEY))).toBe(true);
  });
  it("accepts a pool address and resolves the token", async () => {
    const { f } = router(); vi.stubGlobal("fetch", f);
    const { analyze } = await import("../lib/analyze");
    const r = await analyze("POOLADDRxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
    expect(r.token.address).toBe(BONK); expect(r.primaryPool).toBe("POOLADDRxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
  });
  it("never claims safety in any generated text", async () => {
    const { f } = router(); vi.stubGlobal("fetch", f);
    const { analyze } = await import("../lib/analyze");
    const r = await analyze(BONK);
    const text = r.signals.map((s) => s.plain + " " + s.title).join(" ") + r.summary.headline;
    expect(text).not.toMatch(/\b(is|are|looks|seems) safe\b/i);
    expect(text).not.toMatch(/guaranteed|risk[- ]free/i);
  });
});

describe("CoinGecko client", () => {
  it("retries 429 honouring Retry-After, then succeeds; header carries the key, errors don't", async () => {
    let n = 0; const seen: any[] = [];
    const f = vi.fn(async (_u: string, init?: RequestInit) => { seen.push(init?.headers); n++; return n === 1 ? json({}, 429, { "retry-after": "0" }) : json({ ok: 1 }); });
    const { cg } = await import("../lib/cg/client");
    expect(await cg("/x?a=1", { fetchImpl: f as any, ttlSeconds: 1 })).toEqual({ ok: 1 });
    expect(n).toBe(2); expect(seen[0]["x-cg-pro-api-key"]).toBe(KEY);
  });
  it("fails fast on 404 without retrying and without leaking the key", async () => {
    const f = vi.fn(async () => json({}, 404));
    const { cg } = await import("../lib/cg/client");
    await expect(cg("/y", { fetchImpl: f as any })).rejects.toThrow(/404/);
    expect(f).toHaveBeenCalledTimes(1);
    try { await cg("/y2", { fetchImpl: f as any }); } catch (e) { expect(String((e as Error).message)).not.toContain(KEY); }
  });
  it("serves repeated calls from cache (saves credits)", async () => {
    const f = vi.fn(async () => json({ v: 1 }));
    const { cg } = await import("../lib/cg/client");
    await cg("/z", { fetchImpl: f as any, ttlSeconds: 60 }); await cg("/z", { fetchImpl: f as any, ttlSeconds: 60 });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("refuses to call without a key", async () => {
    delete process.env.COINGECKO_API_KEY;
    const { cg } = await import("../lib/cg/client");
    await expect(cg("/w")).rejects.toThrow(/not configured/);
  });
  it("validates Solana addresses", async () => {
    const { isSolanaAddress } = await import("../lib/cg/client");
    expect(isSolanaAddress(BONK)).toBe(true); expect(isSolanaAddress("../../etc/passwd")).toBe(false); expect(isSolanaAddress("0OIl" + "1".repeat(30))).toBe(false);
  });
});
