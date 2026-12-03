/**
 * Subject display names differ per exam: the BCS list uses the official long names
 * ("Bangla Language & Literature") while NTRCA uses short ones ("Bangla").
 * `subjects` stores one canonical row per id, so NTRCA pages use this override map.
 * A future schema change can move these into a per-exam label table.
 */

interface Label {
  name: string
  nameBn: string | null
}

const NTRCA_LABELS: Record<string, Label> = {
  bangla: { name: "Bangla", nameBn: "বাংলা" },
  english: { name: "English", nameBn: null },
  mathematics: { name: "General Mathematics", nameBn: "সাধারণ গণিত" },
  "general-knowledge": { name: "General Knowledge", nameBn: "সাধারণ জ্ঞান" },
}

export function subjectLabel(
  subjectId: string,
  fallback: Label,
  trackId: string | undefined,
): Label {
  if (!trackId || trackId.startsWith("bcs")) return fallback
  return NTRCA_LABELS[subjectId] ?? fallback
}
