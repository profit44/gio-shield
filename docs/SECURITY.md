# Security review (8 Dec 2026)

## Keys and secrets
- **COINGECKO_API_KEY**
  - Read from `process.env` on the server only, never with a `NEXT_PUBLIC_` prefix.
  - Sent only as a request header.
  - Never returned to clients and never logged. Error messages carry only the HTTP status.
  - Source logs contain endpoint paths only.
  - Tested: the key does not appear in the report JSON, the source log or error messages.
- **Devnet anchoring key**
  - Throwaway, devnet only, stored as a GitHub Actions secret.
  - `anchor.ts` refuses any non-devnet RPC.
- **Secret scan** (`scripts/security-scan.ts`, also run in CI)
  - Covers tracked files and `bundle/`.
  - Matches API-key, GitHub-token, PEM and Solana keypair-array patterns, plus the live secret values themselves.
  - Result on 8 Dec 2026: clean, with 2 live values checked.
- `.env*` files are git-ignored. Only `.env.example` (empty values) is committed.

## Wallet safety
- The app only calls `connect()` on the Phantom provider, which shares the public key.
- No signing method is referenced anywhere in the code. You can check this with `grep -r "sign" components lib`, which matches only "signal".
- There is no transaction building, no token approvals and no transfers.
- Pasted addresses are read-only.

## Input handling
- Every address is validated against the base58 32–44 regex before it reaches any upstream URL. This blocks path traversal and URL injection.
- `/api/jupiter` also bounds-checks decimals (0–18) and size ($1–$1M).
- Stored-data paths are built only from validated addresses or from `run-` ids that match a regex.

## Abuse and cost controls
- In-memory rate limits per IP and per instance on live analyses, wallet reads and Jupiter quotes.
- CoinGecko caching keeps upstream use low.

## HTTP headers
- CSP: default-src 'self', connect-src 'self', frame-ancestors 'none'
- X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy
- `poweredByHeader` off

## Honesty rules enforced in code
- Statuses are only found, not_found or unknown.
- Tests assert that no generated text says a token "is safe", "guaranteed" or "risk-free".
- The summary for zero signals always adds "This is not a guarantee of safety."

## Residual risks
- The rate limiter is per instance and in memory, so it is best-effort on serverless.
- The public mainnet RPC can rate-limit. When it does, the mint checks show "could not check" instead of guessing.
- Third-party data (CoinGecko, Jupiter) may be wrong or stale. Timestamps are shown for every value.
