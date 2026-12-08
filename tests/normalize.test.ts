import { describe, expect, it } from "vitest";
import { normalizeFlow, normalizeHistory, normalizeHolders, normalizePools, normalizeToken } from "../lib/engine/normalize";
import { fx, BONK } from "./helpers";

const tok = fx("cg-bonk-token-2026-12-08.json");
const pools = normalizePools(BONK, tok.included);

describe("normalize real CoinGecko responses (BONK, 8 Dec 2026)", () => {
  it("pools: token side, quote symbol and reserves", () => {
    expect(pools.length).toBe(3);
    const orca = pools.find((p) => p.address === "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9")!;
    expect(orca.tokenIsBase).toBe(true); expect(orca.quoteSymbol).toBe("SOL"); expect(orca.dex).toBe("orca");
    expect(orca.quoteReserve).toBeCloseTo(1065.842657201, 6); expect(orca.quoteSideUsd).toBeGreaterThan(60000);
  });
  it("token + info", () => {
    const t = normalizeToken(tok, fx("cg-bonk-info-2026-12-08.json"));
    expect(t.symbol).toBe("Bonk"); expect(t.cgMintAuthority).toBe("no"); expect(t.isHoneypot).toBe("unknown"); expect(t.gtScore).toBeGreaterThan(0);
  });
  it("holders: distribution, top list, pool vault exclusion by amount match", () => {
    const top = fx("cg-bonk-top-holders-2026-12-08.json");
    const h = normalizeHolders(fx("cg-bonk-info-2026-12-08.json"), top, fx("cg-bonk-holders-chart-2026-12-08.json"), pools, 0);
    expect(h.count).toBeGreaterThan(1_000_000); expect(h.distribution!.top10).toBeCloseTo(41.0457, 3);
    expect(h.top.length).toBe(20); expect(h.top10ExPoolPct).toBeGreaterThan(30);
    const amt = Number(top.data.attributes.holders[0].amount);
    const fake = [{ ...pools[0], tokenReserve: amt * 1.01 }];
    const h2 = normalizeHolders(null, top, null, fake, null);
    expect(h2.top[0].isPool).toBe(true); expect(h2.largestExPool!.rank).toBe(2);
    expect(h.change7dPct).not.toBeNull();
  });
  it("flow: every non-anomalous trade is counted once as buy or sell", () => {
    const raw = fx("cg-bonk-trades-2026-12-08.json");
    const f = normalizeFlow(raw, BONK, "t")!;
    const anomalous = raw.data.filter((t: any) => t.attributes.is_anomalous).length;
    expect(f.buys + f.sells).toBe(raw.data.length - anomalous);
    const buysByAddr = raw.data.filter((t: any) => !t.attributes.is_anomalous && t.attributes.to_token_address === BONK).length;
    expect(f.buys).toBe(buysByAddr);
    expect(f.bySize.reduce((s, b) => s + b.buys + b.sells, 0)).toBe(f.trades);
    expect(normalizeFlow(null, BONK, "t")).toBeNull();
  });
  it("history: daily closes sorted, drawdown <= 0, liquidity change from snapshots", () => {
    const hist = normalizeHistory(fx("cg-bonk-ohlcv-day-2026-12-08.json"), pools, pools[0], [{ t: "2026-12-01T00:00:00Z", quoteSideUsd: 100 }, { t: "2026-12-08T00:00:00Z", quoteSideUsd: 60 }], "2026-12-08T09:00:00Z");
    expect(hist.days).toBeGreaterThan(5);
    for (let i = 1; i < hist.closes.length; i++) expect(hist.closes[i].t).toBeGreaterThan(hist.closes[i - 1].t);
    expect(hist.drawdownPct!).toBeLessThanOrEqual(0); expect(hist.liquidityChangePct).toBeCloseTo(-40, 9);
  });
});
