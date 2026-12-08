/** Tiny dependency-free SVG charts (server-rendered). */
export function Spark({ values, w = 320, h = 70, color = "#38bdf8", label }: { values: number[]; w?: number; h?: number; color?: string; label: string }) {
  if (values.length < 2) return <p className="tiny muted">Not enough points to draw {label}.</p>;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`).join(" ");
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={label} preserveAspectRatio="none"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}
export function SplitBar({ a, b, la, lb }: { a: number; b: number; la: string; lb: string }) {
  const t = a + b || 1;
  return (<div><div className="bar"><span style={{ width: `${(a / t) * 100}%`, background: "var(--green)" }} /><span style={{ width: `${(b / t) * 100}%`, background: "var(--red)" }} /></div>
    <div className="row spread tiny muted" style={{ marginTop: 3 }}><span>{la}</span><span>{lb}</span></div></div>);
}
