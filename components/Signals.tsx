import { Fragment } from "react";
import type { Signal } from "@/lib/types";
const GROUPS: [Signal["group"], string][] = [["reality", "Transaction reality"], ["authority", "Token authorities (on-chain)"], ["holders", "Holders"], ["liquidity", "Liquidity"], ["history", "Pool history"], ["flow", "Buy / sell flow"]];
const ST: Record<Signal["status"], string> = { found: "risk signal found", not_found: "not found", unknown: "could not check" };
export default function Signals({ signals }: { signals: Signal[] }) {
  return (<div>{GROUPS.map(([g, title]) => {
    const list = signals.filter((s) => s.group === g); if (!list.length) return null;
    return (<section key={g} id={"g-" + g}><h3 style={{ marginTop: 18 }}>{title}</h3>
      {list.map((s) => (<div key={s.id} className={`sig ${s.status} ${s.severity}`}>
        <div className="row spread"><b>{s.title}</b><span className={`st ${s.status} ${s.severity}`}>{ST[s.status]}{s.status === "found" ? ` · ${s.severity}` : ""}</span></div>
        <div className="small" style={{ marginTop: 4 }}>{s.plain}</div>
        <details style={{ marginTop: 6 }}><summary>Evidence · {s.source} · {s.observedAt.replace("T", " ").slice(0, 19)} UTC</summary>
          {s.evidence.length ? <div className="kv" style={{ marginTop: 6 }}>{s.evidence.map((e, i) => <Fragment key={i}><div>{e.label}</div><div className={e.value.length > 40 ? "mono" : ""}>{e.value}</div></Fragment>)}</div> : <p className="tiny muted">No evidence values (data not available).</p>}
        </details>
      </div>))}</section>);
  })}</div>);
}
