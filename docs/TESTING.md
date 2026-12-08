# Testing (real results, 8 Dec 2026 WIB)

These are the outputs of the commands, not targets. All UTC times in this document were converted to WIB (UTC+7).

## Static checks and unit tests
```
npx tsc --noEmit                      -> no errors
npx vitest run                        -> Test Files 5 passed (5), Tests 37 passed (37)
npx tsx scripts/security-scan.ts      -> [scan] clean (live secret values checked: 2)
grep signTransaction|signAndSend|signMessage in app/ components/ lib/ -> 0 matches
npx next build                        -> compiled successfully (11 routes)
```
GitHub Actions `ci` runs typecheck, tests, scan and build on every push. It passed on the pushes from 8 Dec 2026.

The test files are:

| File | Tests | What it covers |
|---|---|---|
| reality.test.ts | 14 | x*y=k invariant; invalid inputs; impact charged both ways; about 2× the pool fee per round trip; cost grows with size; Token-2022 fee on both legs plus the cap; network fee; the depth formula gives exactly 1%; stress ordering; slippage bound; verdict wording never says "safe"; exitValue matches the sell leg; size advice (incl. the case where the fixed network fee makes tiny trades fail) |
| mint.test.ts | 4 | Real mainnet `getAccountInfo` for BONK (SPL, no authorities) and PYUSD (Token-2022, permanent delegate, fee authority, hook with a null program not flagged); missing and non-mint accounts; an active transfer fee |
| normalize.test.ts | 5 | Recorded CoinGecko responses for BONK: pools and reserves, token info, holders with pool-vault exclusion, trade flow counting, OHLCV history |
| pipeline.test.ts | 8 | `analyze()` end to end on recorded responses (stubbed fetch); pool-address input; the API key never appears in output or errors; 429 retry with Retry-After; 404 fails fast; cache; refuses to run without a key; address validation |
| misc.test.ts | 6 | PumpSwap fee ladder; canonical-pool rule; report hash canonicalisation and memo format; rate limit; wording of the zero-signal summary; mainnet RPC falls back to a second public endpoint after repeated 429s |

## Live smoke test against a local production build (`next start`, with key)
| Request | Result |
|---|---|
| GET /api/analyze/HebauSrhg2LqS1RGrP6mnXKDTYnUgJhJE1nUPiWQpump | 200, live report, 4.2 s |
| GET /api/analyze/not-an-address | 400, "Not a valid Solana address." |
| GET /api/analyze/11111111111111111111111111111111 | 404, "CoinGecko has no Solana token or pool with this address." |
| GET /api/jupiter?mint=…SATINU&dec=6&usd=250 | 200, round trip 3.51% via BisonFi → Pump.fun Amm |
| GET /api/wallet?owner=bad | 400 |
| GET /api/reports/run-20261208T0929/verify | 200, verified: the recomputed hash equals the devnet memo |

## Degradation test (`next start` with no COINGECKO_API_KEY)
| Request | Result |
|---|---|
| /api/analyze/<BONK> | Returns the stored sample (mode "sample", analysed 8 Dec 2026 16:19 WIB) with liveError "Live CoinGecko data is not configured on this deployment yet…" |
| /t/<BONK> | Renders with the banner "Stored analysis, not live." |
| Unknown token, no key | 503 with the reason |
| /api/health | `coingeckoKeyConfigured: false`, 8 samples, newest run anchored |

## Pipeline
- **GitHub Action `shield-watch`** (manual run on 8 Dec 2026 at 16:29 WIB): success. It analysed 8/8 tokens and anchored run-20261208T0929 on devnet (tx UPVcyY…kbC).
- **Model vs live Jupiter** on real tokens: see METHODOLOGY.md, "Calibration".

## Not tested
- A real Phantom connection: there is no browser wallet on the build machine. The read-only path was tested with a pasted address.
- The Vercel deployment: not deployed yet.
- Load beyond single-user use.
