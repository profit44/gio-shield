import "server-only";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { ShieldReport } from "./types";

/**
 * Stored data: the public "data" branch written by the watch pipeline (GitHub Actions), with a bundled copy
 * (./bundle, committed at build time) as a fallback so the app still demonstrates real, timestamped analyses offline.
 */
const BASE = process.env.DATA_BASE_URL ?? "https://raw.githubusercontent.com/profit44/gio-shield/data";
const BUNDLE = join(process.cwd(), "bundle");

async function load<T>(path: string, revalidate = 300): Promise<{ data: T | null; from: "data-branch" | "bundle" | null }> {
  try {
    const r = await fetch(`${BASE}/${path}`, { next: { revalidate } } as RequestInit);
    if (r.ok) return { data: (await r.json()) as T, from: "data-branch" };
  } catch { /* fall back */ }
  const p = join(BUNDLE, path);
  if (existsSync(p)) return { data: JSON.parse(readFileSync(p, "utf8")) as T, from: "bundle" };
  return { data: null, from: null };
}

export interface SampleRow { address: string; symbol?: string; name?: string; image?: string | null; why: string; generatedAt: string; reportId?: string; hash?: string; summary?: ShieldReport["summary"]; primaryPool?: string | null; error?: string }
export const getSampleIndex = async () => (await load<SampleRow[]>("samples/index.json")).data ?? [];
export const getSample = async (address: string) => (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) ? (await load<ShieldReport>(`samples/${address}.json`)).data : null);
export const getSnapshots = async (pool: string): Promise<{ t: string; quoteSideUsd: number }[]> => ((await load<any[]>(`snapshots/${pool}.json`)).data ?? []).filter((s) => s && typeof s.quoteSideUsd === "number");
export interface ReportRow { id: string; t: string; hash: string; samples: number; anchor?: { cluster: string; signature: string; memo: string; signer: string; slot: number | null; at: string } }
export const getReportIndex = async () => (await load<ReportRow[]>("reports/index.json", 120)).data ?? [];
export const getRunReport = async (id: string) => (/^run-[0-9T]+$/.test(id) ? (await load<any>(`reports/${id}.json`, 3600)).data : null);
