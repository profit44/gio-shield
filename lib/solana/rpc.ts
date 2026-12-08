import type { MintInfo } from "../types";
/** Read-only Solana JSON-RPC helpers. Nothing here signs or sends a transaction. */
export const MAINNET_RPC = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
/** Second public mainnet endpoint tried on the last attempt when the default one is rate-limited or down. */
export const MAINNET_FALLBACK_RPC = process.env.SOLANA_RPC_FALLBACK_URL ?? "https://solana-rpc.publicnode.com";
export const DEVNET_RPC = process.env.SOLANA_DEVNET_RPC_URL ?? "https://api.devnet.solana.com";
export const WSOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export async function rpc<T = any>(method: string, params: unknown[], url = MAINNET_RPC, fetchImpl: typeof fetch = fetch): Promise<{ result: T; slot: number | null }> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const target = i === 2 && url === MAINNET_RPC ? MAINNET_FALLBACK_RPC : url;
      const r = await fetchImpl(target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store" } as RequestInit);
      if (r.status === 429) { last = new Error("RPC rate limited (429)"); await new Promise((s) => setTimeout(s, 700 * 2 ** i)); continue; }
      const j: any = await r.json();
      if (j.error) throw new Error(`RPC ${method}: ${j.error.message ?? "error"}`);
      return { result: j.result as T, slot: j.result?.context?.slot ?? null };
    } catch (e) { last = e; await new Promise((s) => setTimeout(s, 400 * 2 ** i)); }
  }
  throw last instanceof Error ? last : new Error("RPC failed");
}

/** Token-2022 extensions that can change what a buyer receives or can do with the token. */
const RISKY_EXT: Record<string, string> = {
  transferFeeConfig: "Transfer fee: a cut is taken on every transfer, including your buy and sell.",
  permanentDelegate: "Permanent delegate: one address can move or burn tokens from any holder's account.",
  transferHook: "Transfer hook: a custom program runs on every transfer and can block it.",
  pausableConfig: "Pausable: an authority can pause all transfers.",
  nonTransferable: "Non-transferable: the token cannot be moved or sold.",
  defaultAccountState: "Default account state: new token accounts may start frozen.",
  confidentialTransferMint: "Confidential transfers: balances can be hidden.",
};

/** Parse a jsonParsed mint account (pure, unit-tested on real responses). */
export function parseMint(value: any, slot: number | null, checkedAt: string): MintInfo {
  const base: MintInfo = { checkedAt, slot, exists: false, program: null, ownerProgram: null, mintAuthority: null, freezeAuthority: null, supply: null, decimals: null, extensions: [], transferFeeBps: 0, transferFeeMax: null };
  if (!value) return { ...base, error: "Mint account not found on Solana mainnet." };
  const owner: string = value.owner;
  const program = owner === TOKEN_PROGRAM ? "spl-token" : owner === TOKEN_2022 ? "spl-token-2022" : "other";
  const info = value.data?.parsed?.info;
  if (!info || value.data?.parsed?.type !== "mint") return { ...base, exists: true, program, ownerProgram: owner, error: "Account is not a token mint." };
  const out: MintInfo = { ...base, exists: true, program, ownerProgram: owner, mintAuthority: info.mintAuthority ?? null, freezeAuthority: info.freezeAuthority ?? null, supply: info.supply ?? null, decimals: info.decimals ?? null };
  for (const ext of (info.extensions ?? []) as any[]) {
    const name: string = ext.extension;
    let detail = RISKY_EXT[name] ?? "";
    let risky = name in RISKY_EXT;
    const st = ext.state ?? {};
    if (name === "transferFeeConfig") {
      const now = st.newerTransferFee ?? st.olderTransferFee ?? {};
      const bps = Number(now.transferFeeBasisPoints ?? 0);
      out.transferFeeBps = bps; out.transferFeeMax = now.maximumFee != null ? Number(now.maximumFee) : null;
      detail = `Transfer fee ${(bps / 100).toFixed(2)}% (authority: ${st.transferFeeConfigAuthority ?? "none"}). ${bps === 0 ? "Currently 0%, but the fee authority can raise it." : ""}`.trim();
      risky = bps > 0 || !!st.transferFeeConfigAuthority;
    } else if (name === "permanentDelegate") { detail = `Permanent delegate ${st.delegate ?? "?"} can move or burn any holder's tokens.`; risky = !!st.delegate; }
    else if (name === "transferHook") { risky = !!st.programId; detail = st.programId ? `Transfer hook program ${st.programId} runs on every transfer.` : "Transfer hook extension present with no program set."; }
    else if (name === "pausableConfig") { detail = `Pausable by ${st.authority ?? "?"}${st.paused ? " (currently PAUSED)" : ""}.`; risky = !!st.authority || !!st.paused; }
    else if (name === "defaultAccountState") { risky = String(st.accountState ?? "").toLowerCase() === "frozen"; detail = `New token accounts start ${st.accountState ?? "?"}.`; }
    out.extensions.push({ name, detail: detail || "Informational extension.", risky });
  }
  return out;
}

export async function inspectMint(mint: string, url = MAINNET_RPC, fetchImpl: typeof fetch = fetch): Promise<MintInfo> {
  const checkedAt = new Date().toISOString();
  try {
    const { result } = await rpc<any>("getAccountInfo", [mint, { encoding: "jsonParsed", commitment: "confirmed" }], url, fetchImpl);
    return parseMint(result?.value ?? null, result?.context?.slot ?? null, checkedAt);
  } catch (e) {
    return { ...parseMint(null, null, checkedAt), exists: false, error: "Solana RPC unavailable: " + (e as Error).message };
  }
}

/** Read-only wallet balance of one mint (used by the optional wallet panel). Never signs anything. */
export async function walletTokenBalance(owner: string, mint: string, url = MAINNET_RPC, fetchImpl: typeof fetch = fetch): Promise<{ amount: number; accounts: number; slot: number | null; checkedAt: string }> {
  const checkedAt = new Date().toISOString();
  const { result } = await rpc<any>("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed", commitment: "confirmed" }], url, fetchImpl);
  const accs: any[] = result?.value ?? [];
  const amount = accs.reduce((s, a) => s + Number(a.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0);
  return { amount, accounts: accs.length, slot: result?.context?.slot ?? null, checkedAt };
}
export async function walletSol(owner: string, url = MAINNET_RPC, fetchImpl: typeof fetch = fetch): Promise<number> {
  const { result } = await rpc<any>("getBalance", [owner, { commitment: "confirmed" }], url, fetchImpl);
  return Number(result?.value ?? 0) / 1e9;
}
