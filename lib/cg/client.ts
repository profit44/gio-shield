import type { SourceRecord } from "../types";

/**
 * Minimal CoinGecko API client (server and scripts only).
 * - The key is read from process.env only and sent as a header; it is never returned to callers or logged.
 * - In-memory TTL cache + Next.js data cache (revalidate) to save credits.
 * - Max 3 concurrent upstream calls; retries 429 (honours Retry-After) and 5xx with exponential backoff; 4xx other than 429 fail fast.
 */
const PLAN = (process.env.COINGECKO_API_PLAN ?? "pro").toLowerCase();
export const CG_BASE = process.env.COINGECKO_API_BASE ?? (PLAN === "demo" ? "https://api.coingecko.com/api/v3" : "https://pro-api.coingecko.com/api/v3");
const HEADER = PLAN === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key";

const memo = new Map<string, { exp: number; data: unknown }>();
let inflight = 0; const queue: (() => void)[] = [];
const acquire = () => new Promise<void>((res) => { if (inflight < 3) { inflight++; res(); } else queue.push(() => { inflight++; res(); }); });
const release = () => { inflight--; const n = queue.shift(); if (n) n(); };

export class CoinGeckoError extends Error {
  constructor(public status: number, public endpoint: string, message: string) { super(message); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface CgOpts { ttlSeconds?: number; retries?: number; fetchImpl?: typeof fetch; log?: SourceRecord[] }

export async function cg<T = any>(path: string, opts: CgOpts = {}): Promise<T> {
  const ttl = opts.ttlSeconds ?? 120;
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CoinGeckoError(503, path, "COINGECKO_API_KEY is not configured on the server");
  const hit = memo.get(path);
  if (hit && hit.exp > Date.now()) { opts.log?.push({ endpoint: path, fetchedAt: new Date().toISOString(), status: 200, ms: 0, cached: true }); return hit.data as T; }
  const f = opts.fetchImpl ?? fetch;
  const retries = opts.retries ?? 3;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const started = Date.now();
    let res: Response;
    await acquire();
    try {
      res = await f(CG_BASE + path, { headers: { [HEADER]: key, accept: "application/json" }, next: { revalidate: ttl } } as RequestInit);
    } catch (e) { release(); lastErr = e; await sleep(400 * 2 ** attempt); continue; }
    release();
    const rec: SourceRecord = { endpoint: path, fetchedAt: new Date().toISOString(), status: res.status, ms: Date.now() - started };
    opts.log?.push(rec);
    if (res.ok) {
      const data = (await res.json()) as T;
      memo.set(path, { exp: Date.now() + ttl * 1000, data });
      if (memo.size > 400) memo.delete(memo.keys().next().value as string);
      return data;
    }
    if (res.status === 429 || res.status >= 500) {
      const ra = Number(res.headers.get("retry-after"));
      lastErr = new CoinGeckoError(res.status, path, `CoinGecko responded ${res.status}`);
      if (attempt < retries) await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra, 20) * 1000 : 800 * 2 ** attempt);
      continue;
    }
    throw new CoinGeckoError(res.status, path, `CoinGecko responded ${res.status}`);
  }
  throw lastErr instanceof Error ? lastErr : new CoinGeckoError(503, path, "CoinGecko unavailable");
}

/** Strict validation for user-supplied Solana addresses before they reach any upstream URL. */
export const isSolanaAddress = (s: string): boolean => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
