import { requireClient } from "@/lib/supabase/client"

export interface LearningMaterial {
  id: string
  kind: "note" | "link"
  title: string
  summary: string
  content: string
  sourceName: string | null
  sourceUrl: string | null
}

interface MaterialRow {
  id: string
  kind: string
  title: string
  summary: string | null
  content: string | null
  source_name: string | null
  source_url: string | null
}

const cache = new Map<string, Promise<LearningMaterial[]>>()

/** Drops the cached material lookups (used by the admin panel after an edit). */
export function clearMaterialCache(): void {
  cache.clear()
}

export interface AdminMaterialRow {
  id: string
  topicKey: string
  kind: string
  title: string
  summary: string
  content: string
  sourceName: string | null
  sourceUrl: string | null
  position: number
}

interface AdminMaterialQueryRow {
  id: string
  topic_key: string
  kind: string
  title: string
  summary: string | null
  content: string | null
  source_name: string | null
  source_url: string | null
  position: number | null
}

/** Admin listing: every learning item of one track + subject, by topic. */
export async function listSubjectMaterials(trackId: string, subjectId: string): Promise<AdminMaterialRow[]> {
  const { data, error } = await requireClient()
    .from("learning_materials")
    .select("id, topic_key, kind, title, summary, content, source_name, source_url, position")
    .eq("track_id", trackId)
    .eq("subject_id", subjectId)
    .order("topic_key", { ascending: true })
    .order("position", { ascending: true })
  if (error) throw new Error(`learning_materials: ${error.message}`)
  return ((data ?? []) as AdminMaterialQueryRow[]).map((row) => ({
    id: row.id,
    topicKey: row.topic_key,
    kind: row.kind,
    title: row.title,
    summary: row.summary ?? "",
    content: row.content ?? "",
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    position: row.position ?? 0,
  }))
}

/** Materials are keyed `exam:subject:topic`, e.g. ntrca:bangla:bangla-c1-t1. */
export function topicKeyFor(trackId: string, subjectId: string, topicId: string): string {
  const scope = trackId.startsWith("bcs") ? "bcs" : "ntrca"
  const parts = topicId.split(":")
  const subject = parts[1] ?? subjectId
  const slug = parts.length > 2 ? parts.slice(2).join(":") : topicId
  return `${scope}:${subject}:${slug}`
}

export function loadTopicMaterials(topicKey: string): Promise<LearningMaterial[]> {
  const cached = cache.get(topicKey)
  if (cached) return cached

  const promise = (async () => {
    const { data, error } = await requireClient()
      .from("learning_materials")
      .select("id, kind, title, summary, content, source_name, source_url")
      .eq("topic_key", topicKey)
      .order("position", { ascending: true })
    if (error) throw new Error(`learning_materials: ${error.message}`)
    return ((data ?? []) as MaterialRow[]).map((row) => ({
      id: row.id,
      kind: row.kind === "link" ? ("link" as const) : ("note" as const),
      title: row.title,
      summary: row.summary ?? "",
      content: row.content ?? "",
      sourceName: row.source_name,
      sourceUrl: row.source_url,
    }))
  })()

  cache.set(topicKey, promise)
  return promise
}
