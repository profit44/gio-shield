export const num = (v: unknown): number | null => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
export const fmtUsd = (v: number | null | undefined, digits = 0): string => {
  if (v == null || !Number.isFinite(v)) return "n/a";
  const a = Math.abs(v);
  if (a >= 1e9) return (v < 0 ? "-$" : "$") + (a / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (v < 0 ? "-$" : "$") + (a / 1e6).toFixed(2) + "M";
  if (a >= 1e4) return (v < 0 ? "-$" : "$") + (a / 1e3).toFixed(1) + "K";
  if (a >= 1) return (v < 0 ? "-$" : "$") + a.toFixed(Math.max(digits, a < 100 ? 2 : 0));
  if (a === 0) return "$0";
  return (v < 0 ? "-$" : "$") + a.toPrecision(3);
};
export const fmtPct = (v: number | null | undefined, d = 1): string => (v == null || !Number.isFinite(v) ? "n/a" : v.toFixed(d) + "%");
export const fmtNum = (v: number | null | undefined): string => {
  if (v == null || !Number.isFinite(v)) return "n/a";
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(2) + "T"; if (a >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (v / 1e6).toFixed(2) + "M"; if (a >= 1e3) return (v / 1e3).toFixed(1) + "K";
  if (a >= 1) return v.toFixed(2); if (a === 0) return "0"; return v.toPrecision(3);
};
export const short = (a: string) => (a.length > 12 ? a.slice(0, 4) + "…" + a.slice(-4) : a);
export const hoursSince = (iso: string | null, now: number) => (iso ? (now - Date.parse(iso)) / 3_600_000 : null);
