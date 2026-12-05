import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Format a percentage for display, e.g. 72.5 -> "72.5%" */
export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits
  return `${rounded}%`
}

/** Format a score without trailing ".0" for whole numbers. */
export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits
  return Number.isInteger(rounded) ? String(rounded) : String(rounded)
}

/** 3725 -> "1h 2m", 95 -> "1m 35s" */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s.toString().padStart(2, "0")}s"`
  return `${s}s`
}

/** "2 minutes ago" style relative time, falling back to a date for old entries. */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return "—"
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return "—"
  const diff = Date.now() - then
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return "just now"
  if (diff < hour) return `${Math.floor(diff / minute)} min ago`
  if (diff < day) return `${Math.floor(diff / hour)}h ago`
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`
  return new Date(then).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function unique<T>(items: readonly T[]): T[] {
  return Array.from(new Set(items))
}

/** Bangla digits are used in a lot of the source data; convert for display when needed. */
export function toBanglaDigits(input: string | number): string {
  const map = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"]
  return String(input).replace(/\d/g, (d) => map[Number(d)])
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** 1 → "1st", 11 → "11th", 102 → "102nd", 132 → "132nd". */
export function toOrdinal(value: number): string {
  const n = Math.abs(Math.trunc(value))
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")
  return `${n}${suffix}`
}

/**
 * The imported sources carry hand-typed paper titles, several with a broken
 * ordinal ("11st BCS", "102th NTRCA", "132th BCS"). Repair the leading ordinal
 * at the data layer so no screen can show the typo.
 */
export function normalizeExamTitle(title: string): string {
  return title.replace(/^(\d+)(st|nd|rd|th)\b/i, (_match, digits: string) => toOrdinal(Number(digits)))
}

/** True when the text contains Bengali script (used to pick the Bangla font). */
export function isBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text)
}

/** Resolves a dataset-relative path (e.g. `data/images/...`) against the app base URL. */
export function assetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const base = import.meta.env.BASE_URL || "/"
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
}

/** Stable short id for attempts and drafts. */
export function makeId(prefix = "id"): string {
  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}_${Date.now().toString(36)}${random}`
}
