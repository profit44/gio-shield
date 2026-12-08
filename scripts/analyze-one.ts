import { analyze } from "../lib/analyze";
import { realityCheck } from "../lib/engine/reality";
const addr = process.argv[2];
async function main() {
const r = await analyze(addr);
const out = process.argv[3];
if (out) { require("node:fs").writeFileSync(out, JSON.stringify(r, null, 2)); }
console.log(r.token.symbol, r.primaryPool, r.summary.headline);
for (const s of r.signals) console.log(s.status.padEnd(9), s.severity.padEnd(6), s.id.padEnd(16), s.plain.slice(0, 160));
console.log("jup", JSON.stringify(r.jupiter));
if (r.reality) console.log("rc", JSON.stringify(realityCheck({ spendUsd: 100, ...r.reality, stress: r.reality.stressHolders })));
console.log("sources", r.sources.map((s) => s.status + " " + s.endpoint.split("?")[0].slice(-40)).join(" | "));
}
main();
