/**
 * Pushes the normalized dataset (public/data/**, built by build-dataset.mjs) into Supabase.
 *
 *   SUPABASE_SERVICE_ROLE_KEY=... pnpm data:load
 *
 * The service key stays in .env.local, is never VITE_-prefixed, and is never shipped to the browser.
 * Images are uploaded to the public `question-images` Storage bucket and rewritten to public URLs.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { createClient } from "@supabase/supabase-js"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const DATA = join(ROOT, "public", "data")

try {
  process.loadEnvFile(join(ROOT, ".env.local"))
} catch {
  // no env file — rely on the shell
}

const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error("Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (put them in .env.local).")
  process.exit(1)
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const BUCKET = "question-images"

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"))
const CHUNK = 400

function chunks(items) {
  const out = []
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK))
  return out
}

async function upsert(table, rows) {
  let done = 0
  for (const batch of chunks(rows)) {
    const { error } = await supabase.from(table).upsert(batch, { onConflict: "id" })
    if (error) throw new Error(`${table}: ${error.message}`)
    done += batch.length
    process.stdout.write(`\r  ${table}: ${done}/${rows.length}`)
  }
  if (rows.length > 0) process.stdout.write("\n")
}

async function ensureBucket() {
  const { data } = await supabase.storage.getBucket(BUCKET)
  if (data) {
    await supabase.storage.updateBucket(BUCKET, { public: true })
    return
  }
  const { error } = await supabase.storage.createBucket(BUCKET, { public: true })
  if (error && !/already exists/i.test(error.message)) throw new Error(`storage: ${error.message}`)
}

function walk(dir) {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

async function uploadImages() {
  const root = join(DATA, "images")
  if (!existsSync(root)) return new Map()
  await ensureBucket()
  const files = walk(root)
  const publicUrl = new Map()
  let index = 0

  async function worker() {
    while (index < files.length) {
      const file = files[index++]
      const key = relative(root, file).split(sep).join("/")
      const body = readFileSync(file)
      const contentType = file.endsWith(".png") ? "image/png" : "image/jpeg"
      const { error } = await supabase.storage.from(BUCKET).upload(key, body, { contentType, upsert: true })
      if (error && !/already exists/i.test(error.message)) throw new Error(`upload ${key}: ${error.message}`)
      publicUrl.set(key, supabase.storage.from(BUCKET).getPublicUrl(key).data.publicUrl)
      if (index % 50 === 0) process.stdout.write(`\r  images: ${index}/${files.length}`)
    }
  }

  await Promise.all(Array.from({ length: 8 }, worker))
  process.stdout.write(`\r  images: ${files.length}/${files.length}\n`)
  return publicUrl
}

function mapQuestion(question, imageUrls) {
  const mapImages = (paths) =>
    (paths ?? []).map((path) => {
      const key = path.replace(/^data\/images\//, "")
      return imageUrls.get(key) ?? path
    })

  return {
    id: question.id,
    exam: question.exam,
    track_id: question.examTrack,
    exam_set: question.examSet,
    exam_number: question.examNumber,
    year: question.year,
    subject: question.subject,
    topic: question.topic,
    question: question.question,
    options: question.options,
    answer: question.answer,
    answer_letter: question.answerLetter,
    explanation: question.explanation,
    images: mapImages(question.images),
    explanation_images: mapImages(question.explanationImages),
    difficulty: question.difficulty,
    flags: question.flags ?? [],
    duplicate_of: question.duplicateOf,
    source: question.source,
  }
}

async function countRows(table, filters) {
  let query = supabase.from(table).select("id", { count: "exact", head: true })
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value)
  const { count, error } = await query
  if (error) throw new Error(`count ${table}: ${error.message}`)
  return count ?? 0
}

/**
 * Denormalised counters, computed with REST head-counts.
 * (A single UPDATE … without WHERE is blocked by Supabase's safe-update guard.)
 */
async function refreshCounts() {
  const { data: exams, error: examsError } = await supabase.from("exams").select("id")
  if (examsError) throw new Error(`exams: ${examsError.message}`)
  for (const exam of exams ?? []) {
    const questionCount = await countRows("questions", { track_id: exam.id })
    const { error } = await supabase.from("exams").update({ question_count: questionCount }).eq("id", exam.id)
    if (error) throw new Error(`exams update: ${error.message}`)
  }

  const { data: sets, error: setsError } = await supabase.from("exam_sets").select("id, track_id, title")
  if (setsError) throw new Error(`exam_sets: ${setsError.message}`)
  for (const set of sets ?? []) {
    const questionCount = await countRows("questions", { track_id: set.track_id, exam_set: set.title })
    const { error } = await supabase.from("exam_sets").update({ question_count: questionCount }).eq("id", set.id)
    if (error) throw new Error(`exam_sets update: ${error.message}`)
  }

  const { data: subjects, error: subjectsError } = await supabase.from("subjects").select("id")
  if (subjectsError) throw new Error(`subjects: ${subjectsError.message}`)
  for (const subject of subjects ?? []) {
    // Syllabus rows exist once per track; report the richer of BCS / NTRCA rather than the sum.
    const bcsTopics = await countRows("syllabus_topics", { subject_id: subject.id, track_id: "bcs" })
    const ntrcaTopics = await countRows("syllabus_topics", { subject_id: subject.id, track_id: "ntrca-school" })
    const topicCount = Math.max(bcsTopics, ntrcaTopics)
    const { error } = await supabase.from("subjects").update({ topic_count: topicCount }).eq("id", subject.id)
    if (error) throw new Error(`subjects update: ${error.message}`)
  }

  console.log("  counters refreshed")
}

async function loadSyllabus() {
  const bcsSyllabus = readJson(join(DATA, "syllabi", "bcs.json"))
  const ntrcaSchool = readJson(join(DATA, "syllabi", "ntrca-school.json"))
  const ntrcaCollege = readJson(join(DATA, "syllabi", "ntrca-college.json"))
  const tracks = ["bcs", "ntrca-school", "ntrca-school2", "ntrca-college"]

  // Replace, don't merge: topic ids can be renumbered when the syllabus changes.
  const { error: deleteError } = await supabase.from("syllabus_chapters").delete().in("track_id", tracks)
  if (deleteError) throw new Error(`syllabus reset: ${deleteError.message}`)

  const chapters = []
  const topics = []
  for (const [trackId, syllabus] of [
    ["bcs", bcsSyllabus],
    ["ntrca-school", ntrcaSchool],
    ["ntrca-school2", ntrcaSchool],
    ["ntrca-college", ntrcaCollege],
  ]) {
    for (const subject of syllabus.subjects) {
      subject.chapters.forEach((chapter, chapterIndex) => {
        const chapterId = `${trackId}:${subject.id}:${chapter.id}`
        chapters.push({
          id: chapterId,
          track_id: trackId,
          subject_id: subject.id,
          name: chapter.name,
          position: chapterIndex,
        })
        chapter.topics.forEach((topic, topicIndex) => {
          topics.push({
            id: `${trackId}:${subject.id}:${topic.id}`,
            chapter_id: chapterId,
            track_id: trackId,
            subject_id: subject.id,
            name: topic.name,
            position: topicIndex,
          })
        })
      })
    }
  }

  await upsert("syllabus_chapters", chapters)
  await upsert("syllabus_topics", topics)
  console.log(`  syllabus: ${chapters.length} chapters, ${topics.length} topics`)
}

if (process.argv.includes("--syllabus")) {
  await loadSyllabus()
  await refreshCounts()
  process.exit(0)
}

if (process.argv.includes("--counts")) {
  await refreshCounts()
  const { count } = await supabase.from("questions").select("*", { count: "exact", head: true })
  console.log(`Done. questions in database: ${count}`)
  process.exit(0)
}

const manifest = readJson(join(DATA, "manifest.json"))
const patterns = readJson(join(DATA, "patterns.json"))

console.log("Uploading figures…")
const imageUrls = await uploadImages()

console.log("Loading exams, subjects and patterns…")
await upsert(
  "exams",
  manifest.tracks.map((track, index) => ({
    id: track.id,
    exam: track.exam,
    name: track.name,
    name_bn: track.nameBn,
    description: track.description,
    pattern_id: track.patternId,
    years: track.years,
    question_count: track.questionCount,
    position: index,
  })),
)

await upsert(
  "subjects",
  manifest.subjects.map((subject, index) => ({
    id: subject.id,
    name: subject.name,
    name_bn: subject.nameBn,
    topic_count: subject.topics,
    position: index,
  })),
)

await upsert(
  "exam_patterns",
  patterns.map((pattern) => ({
    id: pattern.id,
    name: pattern.name,
    question_count: pattern.questionCount,
    duration_minutes: pattern.durationMinutes,
    marks_per_question: pattern.marksPerQuestion,
    negative_mark_per_wrong: pattern.negativeMarkPerWrong,
    total_marks: pattern.totalMarks,
    pass_percent: pattern.passPercent,
    note: pattern.note,
    source: pattern.source,
  })),
)

console.log("Loading questions…")
const questions = []
const examSets = new Map()

for (const folder of ["bcs", "ntrca"]) {
  const dir = join(DATA, folder)
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
    const payload = readJson(join(dir, file))
    for (const question of payload.questions) {
      questions.push(mapQuestion(question, imageUrls))
      const key = `${question.examTrack}::${question.examSet}`
      const existing = examSets.get(key) ?? {
        id: key,
        track_id: question.examTrack,
        title: question.examSet,
        year: question.year,
        question_count: 0,
      }
      existing.question_count += 1
      examSets.set(key, existing)
    }
  }
}

await upsert("questions", questions)
await upsert("exam_sets", Array.from(examSets.values()))

console.log("Loading syllabi…")
await loadSyllabus()

console.log("Recomputing counters…")
await refreshCounts()

const { count } = await supabase.from("questions").select("*", { count: "exact", head: true })
console.log(`\nDone. questions in database: ${count}`)
console.log(`images uploaded: ${imageUrls.size}`)
