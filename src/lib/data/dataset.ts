import type { InventoryEntry } from "@/lib/analytics"
import { requireClient } from "@/lib/supabase/client"
import { normalizeExamTitle } from "@/lib/utils"
import type {
  Difficulty,
  ExamId,
  ExamPattern,
  ExamTrackId,
  Manifest,
  Question,
  QuestionFlag,
  QuestionSource,
  Syllabus,
} from "@/lib/types"

/**
 * Question content now lives in Supabase (`public.questions`, `public.syllabus_*`).
 * Reads go through security-definer RPCs so a page costs one round-trip.
 * Only an in-memory cache is used — nothing is persisted to disk.
 */

const manifestCache = new Map<string, Promise<Manifest>>()
const patternsCache = new Map<string, Promise<ExamPattern[]>>()
const syllabusCache = new Map<string, Promise<Syllabus>>()
const trackCache = new Map<string, Question[]>()
const trackLoads = new Map<string, Promise<Question[]>>()

let inventoryPromise: Promise<InventoryEntry[]> | null = null

export function clearDatasetMemoryCache(): void {
  manifestCache.clear()
  patternsCache.clear()
  syllabusCache.clear()
  trackCache.clear()
  trackLoads.clear()
  inventoryPromise = null
}

async function rpc<T>(fn: string, params?: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireClient().rpc(fn, params)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

export async function fetchManifest(version = "db"): Promise<Manifest> {
  const cached = manifestCache.get(version)
  if (cached) return cached
  const promise = rpc<Manifest>("get_manifest").then((manifest) => ({
    ...manifest,
    version: String(manifest.version ?? version),
    tracks: (manifest.tracks ?? []).map((track) => ({ ...track, years: track.years ?? [] })),
    subjects: manifest.subjects ?? [],
    sources: manifest.sources ?? [],
  }))
  manifestCache.set(version, promise)
  return promise
}

export async function fetchPatterns(): Promise<ExamPattern[]> {
  const cached = patternsCache.get("db")
  if (cached) return cached
  const promise = rpc<ExamPattern[]>("get_patterns").then((rows) =>
    rows.map((row) => ({
      ...row,
      marksPerQuestion: Number(row.marksPerQuestion),
      negativeMarkPerWrong: Number(row.negativeMarkPerWrong),
      totalMarks: row.totalMarks === null ? null : Number(row.totalMarks),
      passPercent: row.passPercent === null ? null : Number(row.passPercent),
    })),
  )
  patternsCache.set("db", promise)
  return promise
}

export async function fetchInventory(): Promise<InventoryEntry[]> {
  inventoryPromise ??= rpc<InventoryEntry[]>("get_inventory").then((rows) =>
    rows.map((row) => ({
      ...row,
      /* The inventory feeds public paper lists (exam-overview), so repair the
         ordinal here exactly as mapQuestion does for questions. */
      examSet: normalizeExamTitle(row.examSet ?? ""),
      flags: row.flags ?? [],
    })),
  )
  return inventoryPromise
}

export async function fetchSyllabus(trackId: ExamTrackId): Promise<Syllabus> {
  const cached = syllabusCache.get(trackId)
  if (cached) return cached
  const promise = rpc<Syllabus>("get_syllabus", { p_track: trackId }).then((syllabus) => ({
    ...syllabus,
    trackId,
    subjects: (syllabus.subjects ?? []).map((subject) => ({
      ...subject,
      chapters: (subject.chapters ?? []).map((chapter) => ({ ...chapter, topics: chapter.topics ?? [] })),
    })),
  }))
  syllabusCache.set(trackId, promise)
  return promise
}

interface QuestionRow {
  id: string
  exam: string
  track_id: string
  exam_set: string
  exam_number: number | string | null
  year: number | string | null
  subject: string
  topic: string | null
  question: string
  options: string[]
  answer: number | string | null
  answer_letter: string | null
  explanation: string
  images: string[] | null
  explanation_images: string[] | null
  difficulty: string | null
  flags: string[] | null
  duplicate_of: string | null
  source: QuestionSource
}

function mapQuestion(row: QuestionRow, subjectNames: Map<string, { name: string; nameBn: string | null }>): Question {
  const subject = subjectNames.get(row.subject)
  return {
    id: row.id,
    question: row.question ?? "",
    options: row.options ?? [],
    answer: row.answer === null ? null : Number(row.answer),
    answerLetter: row.answer_letter,
    explanation: row.explanation ?? "",
    images: row.images ?? [],
    explanationImages: row.explanation_images ?? [],
    exam: row.exam as ExamId,
    examTrack: row.track_id as ExamTrackId,
    examSet: normalizeExamTitle(row.exam_set),
    examNumber: row.exam_number === null ? null : Number(row.exam_number),
    year: row.year === null ? null : Number(row.year),
    subject: row.subject,
    subjectName: subject?.name ?? row.subject,
    subjectNameBn: subject?.nameBn ?? null,
    topic: row.topic,
    status: ((row as QuestionRow & { status?: string | null }).status === "draft" ? "draft" : "published"),
    difficulty: (row.difficulty as Difficulty | null) ?? null,
    source: row.source,
    duplicateOf: row.duplicate_of,
    flags: (row.flags as QuestionFlag[]) ?? [],
  }
}

export async function loadTrackQuestions(track: { id: ExamTrackId }, version: string): Promise<Question[]> {
  const cached = trackCache.get(track.id)
  if (cached) return cached
  const pending = trackLoads.get(track.id)
  if (pending) return pending

  const load = Promise.all([
    rpc<QuestionRow[]>("get_track_questions", { p_track: track.id }),
    fetchManifest(version),
  ])
    .then(([rows, manifest]) => {
      const subjectNames = new Map(
        manifest.subjects.map(
          (subject) => [subject.id, { name: subject.name, nameBn: subject.nameBn }] as const,
        ),
      )
      const questions = rows.map((row) => mapQuestion(row, subjectNames))
      trackCache.set(track.id, questions)
      return questions
    })
    .finally(() => {
      trackLoads.delete(track.id)
    })

  trackLoads.set(track.id, load)
  return load
}

export async function loadSubjectQuestions(
  trackId: ExamTrackId,
  subjectId: string,
  version: string,
): Promise<Question[]> {
  const all = await loadTrackQuestions({ id: trackId }, version)
  return all.filter((question) => question.subject === subjectId)
}

export interface ExamSetOption {
  title: string
  trackId: ExamTrackId
  year: number | null
  questionCount: number
}

/** Paper titles for the exam-paper filter (the manifest does not carry them). */
export async function fetchExamSets(trackId?: ExamTrackId | null): Promise<ExamSetOption[]> {
  const client = requireClient()
  let query = client
    .from("exam_sets")
    .select("title, track_id, year, question_count")
    .order("title", { ascending: true })
  if (trackId) query = query.eq("track_id", trackId)
  const { data, error } = await query
  if (error) throw new Error(`exam_sets: ${error.message}`)
  return ((data ?? []) as { title: string; track_id: string; year: number | null; question_count: number }[]).map(
    (row) => ({
      title: normalizeExamTitle(row.title),
      trackId: row.track_id as ExamTrackId,
      year: row.year,
      questionCount: row.question_count,
    }),
  )
}

export interface QuestionPageRequest {
  trackIds?: ExamTrackId[]
  subject?: string | null
  examSet?: string | null
  years?: number[]
  /** Restrict to an explicit id set (bookmarks, learned marks). */
  ids?: string[]
  search?: string | null
  /** Syllabus topic names: matched against the question text and explanation. */
  topics?: string[]
  /** Admin listings ask for drafts too; everything else hides them. */
  includeDrafts?: boolean
  /** Admin-only: restrict to one status. Ignored when the column is absent. */
  status?: "draft" | "published" | null
  flagsOnly?: boolean
  page: number
  pageSize: number
}

export interface QuestionPageResult {
  rows: Question[]
  total: number
}

/** False once we learn the status column is absent (05_questions_status.sql not run yet). */
let statusColumnMissing = false

/** Whether `questions.status` can actually be read yet — guards numbers that would otherwise be wrong. */
export function questionStatusAvailable(): boolean {
  return !statusColumnMissing
}

/**
 * A stored paper title can predate the ordinal repair (06_fix_ordinals.sql):
 * the UI shows "11th BCS" while the row still holds "11st BCS". Filter on every
 * plausible spelling so both states work — the extra variants simply match
 * nothing once the data is repaired.
 */
export function examTitleVariants(title: string): string[] {
  const match = /^(\d+)(st|nd|rd|th)(.*)$/i.exec(title)
  if (!match) return [title]
  const digits = match[1]
  const rest = match[3]
  return Array.from(
    new Set([title, `${digits}st${rest}`, `${digits}nd${rest}`, `${digits}rd${rest}`, `${digits}th${rest}`]),
  )
}

export interface QuestionFingerprints {
  ids: Set<string>
  texts: Set<string>
}

/** The whole track including drafts, for the admin question manager (paged under the hood). */
export async function loadAdminTrackQuestions(trackId: ExamTrackId): Promise<Question[]> {
 const all: Question[] = []
 const pageSize = 1000
 for (let page = 0; page < 40; page += 1) {
   const result = await fetchQuestionPage({ trackIds: [trackId], includeDrafts: true, page, pageSize })
   all.push(...result.rows)
   if (result.rows.length < pageSize) break
 }
 return all
}

/**
 * The smallest question pool that satisfies a session.
 *
 * `get_track_questions('bcs')` returns the entire track: 7.3 MB and 3.3 s of
 * server work, which is what made practice and mock exams take 8–10 s. A
 * 20-question practice run only needs one 500-row page, so pages are read until
 * `need` questions are collected. Drafts stay hidden exactly as everywhere else.
 */
export async function loadQuestionPool(request: {
  trackIds?: ExamTrackId[]
  subject?: string | null
  examSet?: string | null
  years?: number[]
  search?: string | null
  topics?: string[]
  need: number
  pageSize?: number
}): Promise<Question[]> {
  const pageSize = request.pageSize ?? 500
  const collected: Question[] = []
  for (let page = 0; collected.length < request.need && page < 40; page += 1) {
    const result = await fetchQuestionPage({
      trackIds: request.trackIds,
      subject: request.subject ?? null,
      examSet: request.examSet ?? null,
      years: request.years,
      search: request.search ?? null,
      topics: request.topics,
      page,
      pageSize,
    })
    if (result.rows.length === 0) break
    collected.push(...result.rows)
    if (result.rows.length < pageSize) break
  }
  return collected
}

/** Upper bound for an exhaustive track read. The paged loader stops on the first short page. */
const EXHAUSTIVE_TRACK_NEED = 20000

/**
 * Read every published question in a track through the paged loader.
 *
 * For screens that genuinely need the whole track — an exact filtered count, an
 * exhaustive list. Same rows as `get_track_questions`, just paged, so a single
 * 7 MB response never crosses the wire.
 */
export async function loadTrackQuestionPool(trackId: ExamTrackId): Promise<Question[]> {
  return loadQuestionPool({ trackIds: [trackId], need: EXHAUSTIVE_TRACK_NEED })
}

/**
 * A random slice of a pool, for mock papers.
 *
 * `loadQuestionPool` reads from the first page, so a mock built from it would
 * draw every question from the oldest papers in the track. This picks a page at
 * random across the whole track, then tops up from page 0 only if the slice came
 * back short — one or two pages in total, still never the whole track.
 */
export async function loadRandomQuestionPool(request: {
  trackIds?: ExamTrackId[]
  subject?: string | null
  examSet?: string | null
  years?: number[]
  search?: string | null
  topics?: string[]
  need: number
  pageSize?: number
}): Promise<Question[]> {
  const pageSize = request.pageSize ?? 500
  const query = (page: number, size: number) =>
    fetchQuestionPage({
      trackIds: request.trackIds,
      subject: request.subject ?? null,
      examSet: request.examSet ?? null,
      years: request.years,
      search: request.search ?? null,
      topics: request.topics,
      page,
      pageSize: size,
    })

  const probe = await query(0, 1)
  if (probe.total <= pageSize) return loadQuestionPool({ ...request, pageSize })

  const pages = Math.max(1, Math.ceil(probe.total / pageSize))
  const startPage = Math.floor(Math.random() * pages)
  const slice = await query(startPage, pageSize)

  const rows = [...slice.rows]
  const seen = new Set(rows.map((row) => row.id))
  if (rows.length < request.need) {
    const topUp = await query(0, pageSize)
    for (const row of topUp.rows) {
      if (!seen.has(row.id)) {
        rows.push(row)
        seen.add(row.id)
      }
    }
  }
  return rows.slice(0, request.need)
}

/**
 * Resolve specific questions straight from the bank — for bookmarks, exam review
 * and the revision queue. Paging a whole track to find a handful of ids was the
 * single most expensive thing the app did.
 */
export async function loadQuestionsByIds(ids: string[]): Promise<Question[]> {
  const wanted = Array.from(new Set(ids))
  const found: Question[] = []
  for (let index = 0; index < wanted.length; index += 300) {
    const result = await fetchQuestionPage({
      ids: wanted.slice(index, index + 300),
      page: 0,
      pageSize: 300,
    })
    found.push(...result.rows)
  }
  const order = new Map(wanted.map((id, position) => [id, position]))
  return found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}

/** Ids + normalised question text for the whole bank (or one track), used by the
* bulk importer to spot duplicates before anything is written. Text only, so the
* payload stays small even for BCS.
*/
export async function fetchQuestionFingerprints(trackId?: ExamTrackId | null): Promise<QuestionFingerprints> {
  const client = requireClient()
  const ids = new Set<string>()
  const texts = new Set<string>()
  const pageSize = 1000
  for (let page = 0; page < 40; page += 1) {
    let query = client
      .from("questions")
      .select("id, question")
      .order("id", { ascending: true })
      .range(page * pageSize, page * pageSize + pageSize - 1)
    if (trackId) query = query.eq("track_id", trackId)
    const { data, error } = await query
    if (error) throw new Error(`questions: ${error.message}`)
    const rows = (data ?? []) as { id: string; question: string | null }[]
    if (rows.length === 0) break
    for (const row of rows) {
      ids.add(row.id)
      texts.add(
        (row.question ?? "")
          .toLowerCase()
          .replace(/[\s\u200c\u200d]+/g, " ")
          .replace(/[।|,.?!·"'’‘“”()\-–—:;]/g, "")
          .trim()
          .slice(0, 180),
      )
    }
    if (rows.length < pageSize) break
  }
  return { ids, texts }
}

/**
 * One page of questions straight from Postgres.
 *
 * The RPCs return a whole track (BCS is ~7 MB of JSON), which is fine for exam
 * building but wrong for browsing. Here PostgREST does the filtering and paging,
 * so the browser only ever receives the rows it shows.
 *
 * The imported datasets carry no topic field, so `topics` is a name match
 * (question + explanation); option text cannot be matched in SQL.
 */
export async function fetchQuestionPage(request: QuestionPageRequest): Promise<QuestionPageResult> {
  const client = requireClient()
  const from = request.page * request.pageSize

  /** Commas, parens and quotes are filter syntax, so they are stripped from the needle. */
  const clean = (text: string) => text.replace(/[,()"\\%*]/g, " ").replace(/\s+/g, " ").trim()

  const build = (withStatus: boolean) => {
    let query = client
      .from("questions")
      .select("*", { count: "exact" })
      .order("id", { ascending: true })
      .range(from, from + request.pageSize - 1)

    /* Draft visibility: an explicit status always wins (so an admin can count
       just the drafts); otherwise drafts are hidden unless the caller asked for
       them. Skipped entirely while the column is known to be absent. */
    if (withStatus) {
      if (request.status) query = query.eq("status", request.status)
      else if (!request.includeDrafts) query = query.eq("status", "published")
    }
    if (request.trackIds && request.trackIds.length > 0) query = query.in("track_id", request.trackIds)
    if (request.subject) query = query.eq("subject", request.subject)
    if (request.examSet) query = query.in("exam_set", examTitleVariants(request.examSet))
    if (request.years && request.years.length > 0) query = query.in("year", request.years)
    if (request.flagsOnly) query = query.neq("flags", "{}")
    if (request.ids) query = query.in("id", request.ids)

    const clauses: string[] = []
    const needle = request.search ? clean(request.search) : ""
    if (needle.length > 1) clauses.push(`question.ilike.*${needle}*`, `explanation.ilike.*${needle}*`)
    for (const topic of (request.topics ?? []).slice(0, 8)) {
      const name = clean(topic)
      if (name.length > 1) clauses.push(`question.ilike.*${name}*`, `explanation.ilike.*${name}*`)
    }
    if (clauses.length > 0) query = query.or(clauses.join(","))
    return query
  }

  if (request.ids && request.ids.length === 0) return { rows: [], total: 0 }

  /* Status filtering needs the column; without 05_questions_status.sql it is absent. */
  let { data, error, count } = await build(!statusColumnMissing)
  if (error && /status/i.test(error.message)) {
    statusColumnMissing = true
    ;({ data, error, count } = await build(false))
  }
  if (error) throw new Error(`questions: ${error.message}`)

  const manifest = await fetchManifest("db")
  const subjectNames = new Map(
    manifest.subjects.map((subject) => [subject.id, { name: subject.name, nameBn: subject.nameBn }] as const),
  )
  const rows = ((data ?? []) as unknown as QuestionRow[]).map((row) => mapQuestion(row, subjectNames))
  return { rows, total: count ?? rows.length }
}
