import { describe, expect, it } from "vitest";
import { cpOut, exitValue, maxSpendUnder, realityCheck } from "../lib/engine/reality";

const base = { quotePriceUsd: 100, tokenReserve: 1_000_000, quoteReserve: 1_000, feeBps: 30, networkFeeQuote: 0 };

describe("constant-product swap", () => {
  it("keeps x*y=k (no fee) and never outputs more than the reserve", () => {
    const out = cpOut(100, 1000, 1_000_000, 0);
    expect(1100 * (1_000_000 - out)).toBeCloseTo(1000 * 1_000_000, 3);
    expect(cpOut(1e12, 1000, 1_000_000, 0)).toBeLessThan(1_000_000);
  });
  it("rejects bad inputs", () => {
    expect(cpOut(0, 1, 1, 0)).toBe(0); expect(cpOut(1, 0, 1, 0)).toBe(0);
    expect(realityCheck({ ...base, spendUsd: 0 })).toBeNull();
    expect(realityCheck({ ...base, spendUsd: 100, quoteReserve: 0 })).toBeNull();
    expect(realityCheck({ ...base, spendUsd: 100, quotePriceUsd: NaN })).toBeNull();
  });
});

describe("Transaction Reality Check", () => {
  it("tiny trade, zero fees: round trip ~0 and mid price equals Q/T", () => {
    const r = realityCheck({ ...base, feeBps: 0, spendUsd: 0.01 })!;
    expect(r.midPriceUsd).toBeCloseTo((1000 / 1_000_000) * 100, 12);
    expect(r.roundTripLossPct).toBeLessThan(0.001);
  });
  it("impact is paid on the way in and on the way out (zero fee)", () => {
    // spend 10 quote = 1% of Q -> ~1% impact each way -> ~2% round trip
    const r = realityCheck({ ...base, feeBps: 0, spendUsd: 1000 })!;
    expect(r.priceImpactPct).toBeCloseTo(1, 6);
    expect(r.roundTripLossPct).toBeGreaterThan(1.9); expect(r.roundTripLossPct).toBeLessThan(2.1);
  });
  it("fees add roughly 2x the pool fee to the round trip", () => {
    const a = realityCheck({ ...base, feeBps: 0, spendUsd: 1 })!; const b = realityCheck({ ...base, feeBps: 100, spendUsd: 1 })!;
    expect(b.roundTripLossPct - a.roundTripLossPct).toBeGreaterThan(1.95); expect(b.roundTripLossPct - a.roundTripLossPct).toBeLessThan(2.05);
  });
  it("round-trip loss grows with size", () => {
    const sizes = [10, 100, 1000, 10000, 100000].map((s) => realityCheck({ ...base, spendUsd: s })!.roundTripLossPct);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
  });
  it("Token-2022 transfer fee is taken on receive and on sell", () => {
    const a = realityCheck({ ...base, spendUsd: 100 })!; const b = realityCheck({ ...base, spendUsd: 100, transferFeeBps: 200 })!;
    expect(b.tokensReceived).toBeCloseTo(a.tokensOut * 0.98, 6);
    expect(b.roundTripLossPct - a.roundTripLossPct).toBeGreaterThan(3.9);
    const capped = realityCheck({ ...base, spendUsd: 100, transferFeeBps: 200, transferFeeMaxTokens: 1 })!;
    expect(capped.transferFeeOnBuy).toBe(1);
  });
  it("network fee counts on both legs", () => {
    const r = realityCheck({ ...base, spendUsd: 100, networkFeeQuote: 0.01 })!;
    expect(r.networkFeesUsd).toBeCloseTo(2, 9);
  });
  it("depth: buying impact1pctUsd moves the price exactly 1%", () => {
    const r = realityCheck({ ...base, spendUsd: 1 })!;
    expect(realityCheck({ ...base, spendUsd: r.depth.impact1pctUsd })!.priceImpactPct).toBeCloseTo(1, 9);
  });
  it("stress: a big holder selling first cuts the sell-back, more for bigger sales", () => {
    const r = realityCheck({ ...base, spendUsd: 100, stress: [{ label: "10%", tokens: 50_000, pct: 1 }, { label: "100%", tokens: 500_000, pct: 10 }] })!;
    expect(r.stress[0].sellBackUsd).toBeLessThan(r.sellBackUsd);
    expect(r.stress[1].sellBackUsd).toBeLessThan(r.stress[0].sellBackUsd);
    expect(r.exit.level).not.toBe("ok");
  });
  it("slippage setting bounds the worst-case fill", () => {
    const r = realityCheck({ ...base, spendUsd: 100, slippageBps: 500 })!;
    expect(r.minTokens).toBeCloseTo(r.tokensReceived * 0.95, 6);
    expect(r.worstCaseExtraUsd).toBeGreaterThan(0);
  });
  it("verdict levels follow published thresholds and the text never says 'safe'", () => {
    const lv = (s: number, q: number) => realityCheck({ ...base, quoteReserve: q, tokenReserve: q * 1000, spendUsd: s })!.verdict.level;
    expect(lv(10, 1e6)).toBe("ok"); expect(lv(100000, 1000)).toBe("danger");
    for (const s of [1, 100, 1e4, 1e6]) { const r = realityCheck({ ...base, spendUsd: s, stress: [{ label: "x", tokens: 1e5, pct: 1 }] })!; expect(r.verdict.plain + r.exit.plain + r.verdict.title + r.exit.title).not.toMatch(/\bsafe\b/i); }
  });
  it("exitValue equals the sell leg of a round trip on the pre-trade pool", () => {
    const r = realityCheck({ ...base, spendUsd: 100 })!;
    const e = exitValue(base, r.tokensReceived)!;
    expect(e.exitUsd).toBeCloseTo(r.sellBackUsd, 6);
    expect(exitValue(base, 0)).toBeNull();
  });
});

describe("size advice", () => {
  it("maxSpendUnder returns the largest size under the target, and 0 when fees alone exceed it", () => {
    const s = maxSpendUnder(base, 3);
    expect(realityCheck({ ...base, spendUsd: s })!.roundTripLossPct).toBeLessThan(3);
    expect(realityCheck({ ...base, spendUsd: s * 1.01 })!.roundTripLossPct).toBeGreaterThan(2.99);
    expect(maxSpendUnder({ ...base, feeBps: 200 }, 3)).toBe(0);
    // fixed network fee makes $1 fail while $25 passes: advice must still find the passing range
    const nf = { ...base, feeBps: 100, networkFeeQuote: 0.000126 };
    expect(realityCheck({ ...nf, spendUsd: 1 })!.roundTripLossPct).toBeGreaterThan(2.2);
    expect(maxSpendUnder(nf, 2.2)).toBeGreaterThan(1);
  });
});
