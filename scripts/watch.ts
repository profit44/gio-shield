/**
 * Watch pipeline (GitHub Actions, every 6 hours): analyse the watchlist, append a liquidity snapshot per primary pool,
 * store each analysis as a sample, and write a run report whose SHA-256 is anchored on Solana devnet by scripts/anchor.ts.
 * Credits: ~7 CoinGecko calls per token -> ~56 per run, ~224 per day.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "../lib/analyze";
import { WATCHLIST } from "../lib/watchlist";
import { reportHash } from "../lib/report";
import { METHOD_VERSION } from "../lib/engine/signals";

const args = process.argv.slice(2);
const STORE = args.includes("--store") ? args[args.indexOf("--store") + 1] : "./store";
const rd = (p: string, d: any) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : d);
for (const d of ["samples", "snapshots", "reports"]) mkdirSync(join(STORE, d), { recursive: true });

async function main() {
  const runAt = new Date().toISOString();
  const rows: any[] = [];
  for (const w of WATCHLIST) {
    try {
      const rep = await analyze(w.address, { snapshots: async (pool) => rd(join(STORE, "snapshots", pool + ".json"), []) });
      const sample = { ...rep, mode: "sample" as const };
      const hash = reportHash(sample);
      writeFileSync(join(STORE, "samples", w.address + ".json"), JSON.stringify(sample));
      if (rep.primaryPool) {
        const p = rep.pools.find((x) => x.address === rep.primaryPool)!;
        const sp = join(STORE, "snapshots", rep.primaryPool + ".json");
        const snaps = rd(sp, []);
        snaps.push({ t: rep.generatedAt, quoteSideUsd: p.quoteSideUsd, reserveUsd: p.reserveUsd, quoteReserve: p.quoteReserve, tokenReserve: p.tokenReserve });
        writeFileSync(sp, JSON.stringify(snaps.slice(-400)));
      }
      rows.push({ address: w.address, symbol: rep.token.symbol, name: rep.token.name, image: rep.token.image, why: w.why, generatedAt: rep.generatedAt, reportId: rep.id, hash, summary: rep.summary, primaryPool: rep.primaryPool, calls: rep.sources.filter((s) => !s.cached && !s.endpoint.startsWith("/simple")).length });
      console.log(`[watch] ${rep.token.symbol}: ${rep.summary.headline}`);
    } catch (e) { console.log(`[watch] ${w.address} failed: ${(e as Error).message}`); rows.push({ address: w.address, why: w.why, error: (e as Error).message, generatedAt: runAt }); }
  }
  writeFileSync(join(STORE, "samples", "index.json"), JSON.stringify(rows, null, 2));
  const id = "run-" + runAt.replace(/[-:]/g, "").slice(0, 13);
  const report = { id, t: runAt, methodVersion: METHOD_VERSION, title: "GIO Shield watch run", samples: rows.filter((r) => r.hash).map((r) => ({ address: r.address, reportId: r.reportId, hash: r.hash, high: r.summary.high, medium: r.summary.medium })), disclaimer: "Risk signals found/not found from public data at the stated time. Not a safety rating and not financial advice." };
  writeFileSync(join(STORE, "reports", id + ".json"), JSON.stringify(report, null, 2));
  const idxP = join(STORE, "reports", "index.json");
  const idx = rd(idxP, []);
  idx.unshift({ id, t: runAt, hash: reportHash(report), samples: report.samples.length });
  writeFileSync(idxP, JSON.stringify(idx.slice(0, 500), null, 2));
  console.log(`[watch] run ${id}: ${report.samples.length}/${WATCHLIST.length} samples`);
}
main().catch((e) => { console.error(e); process.exit(1); });
