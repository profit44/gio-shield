import { describe, expect, it } from "vitest";
import { parseMint } from "../lib/solana/rpc";
import { fx } from "./helpers";

describe("parseMint on real mainnet responses (8 Dec 2026)", () => {
  it("BONK: classic SPL token, no mint or freeze authority", () => {
    const j = fx("rpc-mint-bonk-2026-12-08.json");
    const m = parseMint(j.result.value, j.result.context.slot, "t");
    expect(m.program).toBe("spl-token"); expect(m.mintAuthority).toBeNull(); expect(m.freezeAuthority).toBeNull(); expect(m.decimals).toBe(5); expect(m.extensions).toEqual([]);
  });
  it("PYUSD: Token-2022 with authorities, permanent delegate and a fee authority", () => {
    const j = fx("rpc-mint-pyusd-2026-12-08.json");
    const m = parseMint(j.result.value, j.result.context.slot, "t");
    expect(m.program).toBe("spl-token-2022"); expect(m.mintAuthority).toBeTruthy(); expect(m.freezeAuthority).toBeTruthy();
    const names = m.extensions.filter((e) => e.risky).map((e) => e.name);
    expect(names).toContain("permanentDelegate"); expect(names).toContain("transferFeeConfig");
    expect(names).not.toContain("transferHook"); // programId is null on this mint
    expect(m.transferFeeBps).toBe(0);
  });
  it("missing account / non-mint", () => {
    expect(parseMint(null, null, "t").exists).toBe(false);
    expect(parseMint({ owner: "x", data: { parsed: { type: "account", info: {} } } }, 1, "t").error).toMatch(/not a token mint/);
  });
  it("active transfer fee is read from the newer fee", () => {
    const m = parseMint({ owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", data: { parsed: { type: "mint", info: { decimals: 6, supply: "1", mintAuthority: null, freezeAuthority: null, extensions: [{ extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 250, maximumFee: 1000000 }, olderTransferFee: { transferFeeBasisPoints: 0, maximumFee: 0 }, transferFeeConfigAuthority: null } }] } } } }, 1, "t");
    expect(m.transferFeeBps).toBe(250); expect(m.transferFeeMax).toBe(1000000); expect(m.extensions[0].risky).toBe(true);
  });
});
