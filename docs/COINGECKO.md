# How GIO Shield uses the CoinGecko API

CoinGecko is the only source of market, pool, holder and trade data. All calls are server-side with `x-cg-pro-api-key`, and every call was checked against real responses on 8 Dec 2026. Recorded responses are kept in `tests/fixtures/`.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/{address}?include=top_pools&include_composition=true` | Token price, FDV and market cap, 24h volume. The top 3 pools come with **base/quote balances**, which are the reserves the Transaction Reality Check uses. |
| `/onchain/networks/solana/pools/{address}?include=base_token,quote_token,dex&include_composition=true` | Used when the user pastes a pool address: resolves the token and pins that pool |
| `/onchain/networks/solana/tokens/{address}/info` | Holder count and distribution, `mint_authority` and `freeze_authority` (cross-checked against RPC), `is_honeypot`, `developer_holding_percentage`, GT score, socials |
| `/onchain/networks/solana/tokens/{address}/top_holders?holders=20` | Concentration and the largest wallet. This list feeds the exit-liquidity stress test. Works on the Pro plan. |
| `/onchain/networks/solana/tokens/{address}/holders_chart?days=7` | Holder trend |
| `/onchain/networks/solana/pools/{pool}/trades` | Buy/sell flow: up to 300 trades from the last 24h, with wallet, size and `is_anomalous` |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day?limit=30&token={address}` | Pool history and drawdown |
| `/simple/price?ids=solana&vs_currencies=usd` | SOL price, used only when no SOL-quoted pool gives it (network fee, wallet value) |

`/tokens/{address}/top_traders` returned 404 for BONK on our plan, so we don't use it.

## Credits and rate limits

- **Calls per analysis:** about 6. Nothing is fetched twice within the cache window: 60 s for token, pools and trades, 10 min for holders and info, 30 min for the holder chart and OHLCV.
- **Concurrency:** at most 3 upstream calls run at once.
- **Retries:** 429 and 5xx are retried with backoff, and `Retry-After` is honoured. Other 4xx responses fail fast.
- **Abuse protection:** live analyses are limited to 8 per minute per IP and 150 per hour per server instance. Past those limits, the app shows the stored analysis instead.
- **Watch pipeline:** 8 tokens × 6 calls every 6 hours, about 200 calls a day.

## Attribution

The footer and every evidence panel name the CoinGecko endpoint and the fetch time. Each result's "Data sources" table lists every call with its status, timestamp and latency. Calls served from cache are marked as cached.
