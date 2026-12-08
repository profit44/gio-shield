import { describe, expect, it } from "vitest";
import { pumpswapCanonicalFeeBps, feeForPool, feeFor } from "../lib/engine/fees";
import { canonicalJson, reportHash, memoText } from "../lib/report";
import { allow } from "../lib/ratelimit";
import { summarize } from "../lib/engine/signals";

describe("fees", () => {
  it("PumpSwap ladder", () => {
    expect(pumpswapCanonicalFeeBps(100)).toBe(125); expect(pumpswapCanonicalFeeBps(1000)).toBe(120); expect(pumpswapCanonicalFeeBps(5000)).toBe(100);
    expect(pumpswapCanonicalFeeBps(30000)).toBe(75); expect(pumpswapCanonicalFeeBps(70000)).toBe(45); expect(pumpswapCanonicalFeeBps(1e6)).toBe(30);
  });
  it("ladder only for canonical pump SOL pools; unknown DEX defaults with a note", () => {
    const sol = "So11111111111111111111111111111111111111112";
    expect(feeForPool("pumpswap", { tokenMint: "abcpump", quoteMint: sol, tokenPriceUsd: 0.0001, solUsd: 60 }).bps).toBe(120);
    expect(feeForPool("pumpswap", { tokenMint: "abcxyz", quoteMint: sol, tokenPriceUsd: 0.0001, solUsd: 60 }).bps).toBe(30);
    expect(feeFor("newdex").note).toMatch(/unknown/);
  });
});
describe("report hashing", () => {
  it("is independent of key order and changes with content", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    expect(reportHash({ a: 1, b: 2 })).toBe(reportHash({ b: 2, a: 1 }));
    expect(reportHash({ a: 1 })).not.toBe(reportHash({ a: 2 }));
    expect(memoText("run-1", "ab")).toBe("gio-shield:v1:run-1:ab");
  });
});
describe("rate limit", () => {
  it("blocks after the per-minute budget", () => {
    const ip = "ip-" + Math.random();
    for (let i = 0; i < 3; i++) expect(allow(ip, 3, 1000).ok).toBe(true);
    expect(allow(ip, 3, 1000).ok).toBe(false);
  });
});
describe("summary wording", () => {
  it("zero signals still says it's not a guarantee", () => {
    expect(summarize([]).headline).toMatch(/not a guarantee/);
  });
});
