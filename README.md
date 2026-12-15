# GIO Shield

**Before you buy a Solana token: what would you actually get, and could you get back out?**

GIO Shield is pre-trade due diligence for ordinary Solana users. Paste a token mint or pool address and it reports the risk signals it **found** and **did not find** in public data, each with its evidence, source endpoint and data timestamp. It never says a token is safe.

Built for the CoinGecko "Long Tail" hackathon on Superteam Earn, Consumer Apps track.

- Live app: https://gio-shield.vercel.app
- Data branch (written by GitHub Actions every 6 h): https://github.com/profit44/gio-shield/tree/data
- Demo video: `SHIELD_DEMO.mp4` (delivered with the submission)

## The unique feature: Transaction Reality Check

For **your** trade size, on the pool's current reserves:

| You pay | You receive | Sell right back |
|---|---|---|
| USD amount + network fee | tokens after pool fee, price impact and any Token-2022 transfer fee, plus their value at market and the worst case at your slippage setting | what selling those tokens back into the pool would return, and the round-trip loss |

It also shows:

- where the money goes: price impact, pool fee, transfer fee, network fees and sandwich exposure
- **exit-liquidity stress**: what you'd get back if the largest holder sold 10%, 25% or 100% of their tokens before you
- the buy size that moves the price 1%, 5% or 10%
- a cost ladder from $25 to $25K, and the largest size that keeps the round trip under 3% or 10%
- a plain-language verdict: *Normal trading friction*, *Expensive round trip*, *Very expensive round trip* or *Most of this money would not come back*
- an **independent cross-check** against a live Jupiter quote for the same round trip (read-only). When the model and the live quote disagree, the app says so and tells you to trust the worse number.

Optional read-only wallet: connect Phantom or paste an address. Shield then reads your SOL and token balance from Solana RPC and shows what selling your whole position would really return, compared with its quoted value. It never asks the wallet to sign or send anything.

## Other checks

Every check reports *found*, *not found* or *could not check*.

| Group | Checks |
|---|---|
| Authorities (on-chain) | Mint authority and freeze authority, read from the mint account on Solana mainnet. Token-2022 extensions: transfer fee or fee authority, permanent delegate, transfer hook, pausable, non-transferable, frozen default state. CoinGecko honeypot flag. |
| Holders | Top-10 concentration with pool vaults excluded, largest wallet, developer holding, 7-day holder trend |
| Liquidity | Exit (quote-side) liquidity of the deepest pool, and liquidity compared with market cap |
| Pool history | Pool age, 30-day drawdown, liquidity trend from Shield's own snapshots |
| Buy/sell flow | Activity, whether sells go through, sell pressure, buy-side concentration, wallets churning both sides |

All thresholds and formulas are in [docs/METHODOLOGY.md](docs/METHODOLOGY.md) and on the app's /method page.

## Architecture

```
app/                Next.js 15 App Router (token page, samples, reports, method, API routes)
components/         RealityCheck (client, the same engine runs in the browser), ReportView, Signals, charts
lib/analyze.ts      orchestrates the CoinGecko calls, Solana RPC mint read and Jupiter cross-check
lib/engine/         reality.ts (swap math), signals.ts (thresholds), normalize.ts, fees.ts
lib/cg/client.ts    server-only CoinGecko client: TTL cache, 3 concurrent, 429/Retry-After + 5xx backoff
lib/solana/rpc.ts   read-only RPC: mint parsing (Token-2022 extensions), wallet balances
scripts/watch.ts    GitHub Action every 6 h: re-analyses 8 real tokens, stores samples and liquidity snapshots
scripts/anchor.ts   writes each run report's SHA-256 to Solana devnet (SPL Memo)
bundle/             committed copy of stored analyses, used when the data branch is unreachable
```

**Graceful degradation.** If live CoinGecko calls fail (for example no API key, 401, 429, a timeout or rate-limit protection), the page explains why in plain language. It then shows the stored analysis of that real token, labelled with its timestamp. Stored analyses exist for 8 watchlist tokens.

## Run locally

```bash
cp .env.example .env.local   # set COINGECKO_API_KEY (server-side only)
npm ci
npm run dev                  # http://localhost:3000
npm test                     # 37 tests
npm run build && npm start
```

## Docs

[CoinGecko usage](docs/COINGECKO.md) · [Solana usage](docs/SOLANA.md) · [Methodology](docs/METHODOLOGY.md) · [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md)

## How to test in 60 seconds

1. Open https://gio-shield.vercel.app and paste a token mint or pool address, e.g. BONK `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` (try a pool address too: Shield resolves the token). If you don't have an address handy, use the **New here? Try an example** links under the search box (BONK, WIF, PYUSD, or a BONK pool address).
2. Read the **Result** counts: high / medium risk signals found, checks where nothing was found, checks that could not be completed. Expand *Evidence* under any check to see the source and timestamp.
3. In the **Transaction Reality Check**, change the spend ($25 to $5,000 presets), the pool or the fee, and compare *You pay → You receive → Sell right back*.
4. Click **Get a live Jupiter quote** to compare the model with a live route quote (read-only).
5. Optional: paste any public wallet address under **Your wallet** to see what selling its position would really return.
6. **Reports**: click **Verify against Solana devnet** to check a run report's hash against its on-chain memo. **Method** lists every formula and threshold.

JSON: https://gio-shield.vercel.app/api/analyze/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 · Health: https://gio-shield.vercel.app/api/health

## CoinGecko and Solana integration

- CoinGecko (server-side, cached): onchain token + top pools with composition, token info, top holders, holders chart, pool trades, daily OHLCV, `/simple/price`. Full list: [docs/COINGECKO.md](docs/COINGECKO.md).
- Solana: mint/freeze authority and Token-2022 extensions read from mainnet RPC, read-only wallet balances, devnet Memo anchoring of report hashes. Details: [docs/SOLANA.md](docs/SOLANA.md).

## Status (9 Dec 2026)

- **Deployed:** https://gio-shield.vercel.app. `/api/health` reports the CoinGecko key configured, and `/api/analyze/<BONK>` returned a live analysis (`mode: live`).
- **Screenshots and video:** recorded from a local production build (`next build && next start`) of this repository before the public deploy.

## Disclaimer

GIO Shield reports risk signals found or not found in public data at the stated time. "Not found" does not mean safe, and a token with zero signals can still go to zero. This is not financial advice.

Data: [CoinGecko API](https://www.coingecko.com/en/api) (GeckoTerminal onchain endpoints), Solana mainnet RPC, Jupiter quote API (cross-check only).

MIT License.
