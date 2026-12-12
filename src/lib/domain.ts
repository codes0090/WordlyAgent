// Pure helpers shared by pages, server code and tests. No browser or server APIs beyond Web Crypto.

export const API_KEY_PATTERN = /^wa_live_[0-9a-f]{64}$/;

/** Extracts a well-formed WorldyAgent API key from an Authorization header, or null. */
export function parseBearerKey(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  const key = match?.[1];
  return key && API_KEY_PATTERN.test(key) ? key : null;
}

/** Hex SHA-256, identical to the database's encode(sha256(convert_to(key,'UTF8')),'hex'). */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

type StatusRow = { status: string };

/** Share of finished tasks that completed, 0-100 with one decimal; null when nothing has finished. */
export function successRate(tasks: StatusRow[]): number | null {
  const done = tasks.filter((t) => t.status === "Completed").length;
  const failed = tasks.filter((t) => t.status === "Failed").length;
  if (done + failed === 0) return null;
  return Math.round((done / (done + failed)) * 1000) / 10;
}

export function formatRate(rate: number | null): string {
  return rate === null ? "—" : `${rate}%`;
}

/** Percentage of a plan limit in use, clamped to 0-100. */
export function usagePercent(used: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((used / max) * 100)));
}

/** Counts rows per day for the last `days` days ending today (oldest first). */
export function countPerDay(rows: { created_at: string }[], days: number, now: Date = new Date()): number[] {
  const out = Array.from({ length: days }, () => 0);
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (const r of rows) {
    const d = new Date(r.created_at);
    const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const index = days - 1 - Math.round((end - day) / 86_400_000);
    if (index >= 0 && index < days) out[index] = (out[index] ?? 0) + 1;
  }
  return out;
}

/** Turns a database or network error into a sentence fit for a toast. */
export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
  if (!raw) return "Something went wrong. Please try again.";
  return raw.replace(/^PLAN_LIMIT:\s*/, "");
}

export function isPlanLimit(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
  return raw.startsWith("PLAN_LIMIT:");
}

export type Theme = "light" | "dark" | "system";

/** Anything unknown falls back to dark, the product's original look. */
export function parseTheme(value: unknown): Theme {
  return value === "light" || value === "system" ? value : "dark";
}

/** "System" follows the device; light and dark ignore it. */
export function isDarkTheme(theme: Theme, devicePrefersDark: boolean): boolean {
  return theme === "system" ? devicePrefersDark : theme === "dark";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** RFC 4180 CSV with a header row. */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
