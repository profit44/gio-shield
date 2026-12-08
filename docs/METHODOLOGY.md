# Methodology (shield-method-1.0)

The /method page in the app renders the same thresholds from code (`lib/engine/signals.ts`, `lib/engine/fees.ts`).

## Transaction Reality Check
- **Pool state.** The quote reserve Q is the SOL or USDC side, taken from CoinGecko's pool composition. The token-side reserve is set to T = Q × quote price ÷ token price, so the model's price equals the market price. For x*y=k pools this matches the real vault balance. For concentrated-liquidity (CLMM/DLMM/Whirlpool) and bonding-curve pools it is an approximation. The UI says which pool type applies and prints a note when the vault balances differ from x*y=k by more than 5%.
- **Buy.** tokens_out = s(1−f)T ÷ (Q + s(1−f)). A Token-2022 transfer fee is deducted from what arrives, capped at its maximum. Price impact = s(1−f)/Q.
- **Sell right back.** The received tokens are sold into the pool at today's price, minus the network fee. Arbitrage pulls the price back seconds after a buy, so the model charges impact on the way in and again on the way out. Round-trip loss = (paid − returned) ÷ paid.
- **Verdicts:**

  | Round-trip loss | Verdict |
  |---|---|
  | < 3% | Normal trading friction |
  | 3–10% | Expensive round trip |
  | 10–30% | Very expensive round trip |
  | ≥ 30% | Most of this money would not come back |

- **Sandwich exposure.** tokens × slippage tolerance × market price.
- **Exit stress.** The largest non-pool holder sells 10%, 25% or 100% of their tokens first, then you sell. The verdict and the signal use the 25% case on all top pools combined. A signal is raised when your sell-back loses 50% or more.
- **Size this pool can take.** The largest spend with a round trip under 3% and under 10%. Found by scanning a geometric grid, then bisecting; tiny sizes can fail because of the fixed network fee.
- **Depth.** Buy size that moves the price p% = pQ/(1−f).
- **Cross-check.** Jupiter quotes $X USDC → token and back. The signal uses the worse of the model and Jupiter.
- **Fees.** CoinGecko does not publish pool fee tiers, so fees are per-DEX assumptions, shown in the UI and editable by the user. PumpSwap canonical SOL pools use the market-cap ladder from pump.fun's fees page: 1.25% → 0.30%.

## Calibration on real data (8 Dec 2026, $100 round trip: model vs live Jupiter quote)

| Token | Model | Jupiter |
|---|---|---|
| GRINDOOR | 2.49% | 2.46% |
| SATINU | 2.69% | 2.53% |
| CLAUDIA | 0.69% | 0.62% |
| MIM (later run) | 3.06% | 3.03% |
| MIM (fast-moving, hours-old pool) | 4.3% | 9.2% |

MIM moved fast: its liquidity changed between the cached pool snapshot and the live quote. This is why the signal takes the worse number. Before the PumpSwap fee ladder was added, the model under-estimated MIM's fee (0.30% instead of 1.20%). The fee ladder fixed that.

## Signals
| Check | Found when | Severity |
|---|---|---|
| Mint authority | set on the mint account | high |
| Freeze authority | set | high |
| Token-2022 extensions | risky extension present | high (delegate, hook, pausable, non-transferable) / medium |
| Honeypot | CoinGecko is_honeypot = yes | high |
| Top-10 ex-pools | ≥ 30% | medium; high ≥ 50% |
| Largest wallet | ≥ 10% | medium; high ≥ 20% |
| Developer holding | ≥ 5% | medium |
| Holder trend | count falls ≥ 5% over 7 days | medium |
| Exit liquidity | deepest pool quote side < $50K | medium; high < $10K |
| Liquidity vs value | quote side of top pools < 2% of market cap | medium |
| Pool age | < 7 days | medium; high < 24 h |
| Drawdown | ≤ −70% from 30-day high | medium |
| Liquidity trend | ≥ 30% drop across Shield snapshots (needs 2+) | high |
| Activity | < 10 trades | medium |
| Sells happening | ≥ 20 buys and 0 sells | high |
| Sell pressure | sell USD ≥ 2× buy USD | medium |
| Buy concentration | top-5 buyers ≥ 75% of buy volume, ≥ 10 buyers | medium |
| Churn | ≥ 50% of ≥ 10 wallets both bought and sold | medium |
| Round trip ($100) | ≥ 3% | medium; high ≥ 10% |
| Exit stress | see above | high |

Pool vaults are excluded from the holder checks in two cases: the holder's amount matches a pool reserve within 2%, or CoinGecko labels the address as a pool.

## Known limits
- **Holder lists.** CoinGecko's list can include exchange or custodian wallets, so the stress test may overstate risk. The UI says this, and shows labels where CoinGecko provides them.
- **Trades.** The trade sample covers only the main pool: the last 24 hours, up to 300 trades.
- **Liquidity trend.** It needs at least 2 snapshots, so it exists only for pools the watch pipeline has seen.
- **Fees.** Pool fees are assumptions, so the Jupiter cross-check is shown next to the model.
- **Signal thresholds.** The flow-signal thresholds were calibrated by hand on 8 real tokens. That is not a statistical validation.
