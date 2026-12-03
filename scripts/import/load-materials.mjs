/**
 * Uploads curated learning material (notes + links) into public.learning_materials.
 *
 *   node scripts/import/load-materials.mjs
 *
 * Content files live in content/<track>/<subject>.json and are replaced wholesale
 * per exam+subject, so editing a file and re-running is safe.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { createClient } from "@supabase/supabase-js"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const CONTENT = join(ROOT, "content")

try {
  process.loadEnvFile(join(ROOT, ".env.local"))
} catch {
  // rely on the shell
}

const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error("Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (put them in .env.local).")
  process.exit(1)
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const files = []
for (const track of readdirSync(CONTENT, { withFileTypes: true })) {
  if (!track.isDirectory()) continue
  for (const file of readdirSync(join(CONTENT, track.name))) {
    if (file.endsWith(".json")) files.push(join(CONTENT, track.name, file))
  }
}

let total = 0
for (const path of files) {
  if (!existsSync(path)) continue
  const payload = JSON.parse(readFileSync(path, "utf8"))
  const scope = payload.scope
  const subject = payload.subject

  const rows = []
  for (const topic of payload.topics ?? []) {
    const topicKey = `${scope}:${subject}:${topic.topic}`
    topic.materials.forEach((material, index) => {
      rows.push({
        id: material.id,
        topic_key: topicKey,
        exam_scope: scope,
        track_id: payload.track,
        subject_id: subject,
        kind: material.kind ?? "note",
        title: material.title,
        summary: material.summary ?? "",
        content: material.content ?? "",
        source_name: material.source_name ?? null,
        source_url: material.source_url ?? null,
        position: index,
      })
    })
  }

  const { error: deleteError } = await supabase
    .from("learning_materials")
    .delete()
    .eq("exam_scope", scope)
    .eq("subject_id", subject)
  if (deleteError) throw new Error(`clear ${scope}/${subject}: ${deleteError.message}`)

  const { error } = await supabase.from("learning_materials").insert(rows)
  if (error) throw new Error(`insert ${scope}/${subject}: ${error.message}`)

  total += rows.length
  console.log(`  ${scope}/${subject}: ${rows.length} materials across ${(payload.topics ?? []).length} topics`)
}

console.log(`Done. ${total} learning materials in the database.`)
