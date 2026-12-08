/** Tokens analysed on a schedule by the watch pipeline (samples for the app + liquidity snapshots). Chosen on 8 Dec 2026 to cover very different profiles. */
export const WATCHLIST: { address: string; why: string }[] = [
  { address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", why: "Large, established memecoin (BONK)" },
  { address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", why: "Established memecoin (WIF)" },
  { address: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", why: "Token-2022 stablecoin with freeze, mint, permanent delegate (PYUSD)" },
  { address: "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM", why: "Graduated pump.fun token on PumpSwap, mid cap (CLAUDIA)" },
  { address: "wjtfbqJa2fGybxjmL7gqft2fW8S7mBRnx6aXDNTpump", why: "Day-old PumpSwap token (SATINU)" },
  { address: "HebauSrhg2LqS1RGrP6mnXKDTYnUgJhJE1nUPiWQpump", why: "Hours-old PumpSwap token (GRINDOOR)" },
  { address: "6AJ1bDKRAabChS8UkLj2bc2zYdFVUketp6BmYJufpump", why: "Hours-old PumpSwap token, thin liquidity (MIM)" },
  { address: "3wLmF5BmzmaithBme5C2U7269NkXLGU7w7tx2fEopump", why: "Tiny pump.fun bonding-curve token (weirdcat)" },
];
