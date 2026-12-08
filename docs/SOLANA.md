# How GIO Shield uses Solana

1. **Mint account, read-only (mainnet).** `getAccountInfo` with `jsonParsed` reads:
   - the owner program: SPL Token or Token-2022
   - `mintAuthority`, `freezeAuthority`, decimals and supply
   - all Token-2022 extensions

   When api.mainnet-beta keeps returning 429, the last retry goes to a second public RPC (SOLANA_RPC_FALLBACK_URL, default publicnode).

   Risky extensions are flagged: transfer fee and fee authority, permanent delegate, transfer hook with a program set, pausable, non-transferable, and default-frozen accounts. A transfer fee is also charged inside the Reality Check, on both the buy and the sell. Example: PYUSD shows a permanent delegate and a fee authority, read from slot 478948260 on 8 Dec 2026.

2. **Solana DEX economics.** The Reality Check models swaps on Solana pools:
   - PumpSwap, using the canonical-pool market-cap fee ladder
   - Raydium, Orca, Meteora and Pump.fun curves
   - Solana network fees: 5,000-lamport base fee plus an assumed 100,000-lamport priority fee
   - rent for the token account (~0.002 SOL, refundable)

3. **Read-only wallet.** The app uses the Phantom injected provider's `connect()`, which only shares the public key, or a pasted address. `getTokenAccountsByOwner` and `getBalance` then show the user's position and what selling it would really return. The code never calls `signTransaction`, `signAndSendTransaction` or `signMessage`.

4. **Devnet evidence anchoring.** Every watch run writes a report with the SHA-256 of each stored analysis. `scripts/anchor.ts` then writes `gio-shield:v1:<run>:<sha256>` to **devnet** with the SPL Memo program. It refuses to run on any non-devnet RPC and uses a throwaway devnet key. The Verify button on /reports re-reads the transaction and recomputes the hash.

   Anchored runs so far:

   | Run | Transaction | Anchored by |
   |---|---|---|
   | run-20261208T0919 | 3n9ztCbytHFg8nbwbgJf9EoxKqPXgpUGqhdoSVQjpBCU2u31EAsVT8DtY8CkFeomxLg1ug2rstwjvfqYQMJcHN6V | local |
   | run-20261208T0926 | 5ACGgnuqJh878dGyZCZGE4nvGnXf5W67D3ahoHomsb1rBVitsEh9xm93Xs2s95noyF94ftfRgBg1c1CWiAkyAVoV | local |
   | run-20261208T0929 | UPVcyYFgRz9BEbt5fdf7479YeV15jNya6sjmPEQKuo2EH27MZFMoiQdWeguEVLkNuzJBpEFt2Scc5Cp9xHcbkbC | GitHub Actions |

   Signer: BhaNoNBzdfNU4wBcAE3SvtR5gw5eDcTY1RmuNSMmZ8nh (devnet).

5. **Jupiter cross-check.** The public quote API, read-only, prices USDC → token → USDC across all Solana routes. This is an independent check on the model.
