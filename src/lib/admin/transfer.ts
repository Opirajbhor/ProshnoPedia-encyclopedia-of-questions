/**
 * File transfer for the admin panel: parse CSV/JSON, validate, detect duplicates,
 * serialise back out. Pure functions only — no React, no network — so the rules are
 * testable and the UI stays a thin wrapper.
 */

export interface ParsedQuestionRow {
  /** 1-based line in the source file, for error messages. */
  line: number
  id: string
  trackId: string
  examSet: string
  year: number | null
  subject: string
  topic: string | null
  question: string
  options: string[]
  answer: number | null
  explanation: string
  difficulty: "easy" | "medium" | "hard" | null
  status: "draft" | "published"
}

export interface RejectedRow {
  line: number
  message: string
  preview: string
}

export interface ParseResult {
  rows: ParsedQuestionRow[]
  rejected: RejectedRow[]
}

/** Columns accepted in a CSV header, and the aliases the sources actually use. */
const HEADER_ALIASES: Record<string, string> = {
  id: "id",
  track: "trackId",
  trackid: "trackId",
  "track id": "trackId",
  exam: "examSet",
  examset: "examSet",
  "exam set": "examSet",
  paper: "examSet",
  year: "year",
  subject: "subject",
  topic: "topic",
  question: "question",
  questiontext: "question",
  "question text": "question",
  option1: "option1",
  option2: "option2",
  option3: "option3",
  option4: "option4",
  a: "option1",
  b: "option2",
  c: "option3",
  d: "option4",
  optiona: "option1",
  optionb: "option2",
  optionc: "option3",
  optiond: "option4",
  answer: "answer",
  answerletter: "answerLetter",
  "answer letter": "answerLetter",
  explanation: "explanation",
  difficulty: "difficulty",
  status: "status",
  options: "options",
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let current = ""
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"'
          index += 1
        } else quoted = false
      } else current += char
    } else if (char === '"') quoted = true
    else if (char === ",") {
      out.push(current)
      current = ""
    } else current += char
  }
  out.push(current)
  return out.map((value) => value.trim())
}

/** CSV with a header row. Handles quoted fields and RFC-4180 doubled quotes. */
export function parseCsv(text: string): { header: string[]; rows: string[][]; lineOf: number[] } {
  const lines = text.replace(/\r\n?/g, "\n").split("\n")
  const headerIndex = lines.findIndex((line) => line.trim().length > 0)
  if (headerIndex < 0) return { header: [], rows: [], lineOf: [] }
  const header = splitCsvLine(lines[headerIndex]).map((cell) => cell.toLowerCase())
  const rows: string[][] = []
  const lineOf: number[] = []
  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    if (!lines[index].trim()) continue
    rows.push(splitCsvLine(lines[index]))
    lineOf.push(index + 1)
  }
  return { header, rows, lineOf }
}

const LETTERS = ["a", "b", "c", "d"]

function toAnswer(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 && value <= 3 ? value : null
  const text = String(value).trim().toLowerCase()
  if (/^[0-3]$/.test(text)) return Number(text)
  const letterIndex = LETTERS.indexOf(text.replace(/[).।\s]/g, ""))
  if (letterIndex >= 0) return letterIndex
  const bangla = ["ক", "খ", "গ", "ঘ"].indexOf(text.replace(/[).।\s]/g, ""))
  return bangla >= 0 ? bangla : null
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : value === null || value === undefined ? "" : String(value).trim()
}

function normaliseQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\u200c\u200d]+/g, " ")
    .replace(/[।|,.?!·"'’‘“”()\-–—:;]/g, "")
    .trim()
}

/** Same question text (ignoring punctuation/spacing) = duplicate. */
export function duplicateKey(text: string): string {
  return normaliseQuestion(text).slice(0, 180)
}

function buildRow(
  source: Record<string, unknown>,
  line: number,
  fallback: { trackId?: string; subject?: string; examSet?: string },
): ParsedQuestionRow | RejectedRow {
  const options = Array.isArray(source.options)
    ? (source.options as unknown[]).map(clean).filter(Boolean)
    : [source.option1, source.option2, source.option3, source.option4].map(clean)

  const answerFromLetter = source.answerLetter !== undefined ? toAnswer(source.answerLetter) : null
  const answer = toAnswer(source.answer) ?? answerFromLetter

  const row: ParsedQuestionRow = {
    line,
    id: clean(source.id) || `admin-${Date.now().toString(36)}-${line}`,
    trackId: clean(source.trackId ?? source.track) || fallback.trackId || "",
    examSet: clean(source.examSet ?? source.exam) || fallback.examSet || "",
    year: clean(source.year) ? Number(clean(source.year)) : null,
    subject: clean(source.subject) || fallback.subject || "",
    topic: clean(source.topic) || null,
    question: clean(source.question ?? source.questionText),
    options: options.length >= 4 ? options.slice(0, 4) : [...options, ...Array(4 - options.length).fill("")],
    answer,
    explanation: clean(source.explanation),
    difficulty: (["easy", "medium", "hard"].includes(clean(source.difficulty).toLowerCase())
      ? (clean(source.difficulty).toLowerCase() as "easy" | "medium" | "hard")
      : null),
    status: clean(source.status).toLowerCase() === "published" ? "published" : "draft",
  }

  const preview = row.question.slice(0, 70)
  if (!row.question) return { line, message: "প্রশ্নের লেখা নেই", preview }
  if (!row.trackId) return { line, message: "ট্র্যাক নেই", preview }
  if (!row.subject) return { line, message: "বিষয় নেই", preview }
  if (!row.examSet) return { line, message: "প্রশ্নপত্রের নাম নেই", preview }
  if (row.options.some((option) => !option)) return { line, message: "চারটি অপশনের কম", preview }
  if (row.answer === null) return { line, message: "উত্তর সনাক্ত করা যায়নি (0–3 বা ক/খ/গ/ঘ দিন)", preview }
  return row
}

/**
 * Bulk file → rows. JSON: an array of objects (or `{ questions: [...] }`).
 * CSV: header row with id/question/option1..4/answer/… (aliases tolerated).
 */
export function parseBulkFile(
  text: string,
  fileName: string,
  fallback: { trackId?: string; subject?: string; examSet?: string } = {},
): ParseResult {
  const rows: ParsedQuestionRow[] = []
  const rejected: RejectedRow[] = []

  const push = (result: ParsedQuestionRow | RejectedRow) => {
    if ("message" in result) rejected.push(result)
    else rows.push(result)
  }

  if (fileName.toLowerCase().endsWith(".json") || text.trimStart().startsWith("[") || text.trimStart().startsWith("{")) {
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (caught) {
      rejected.push({ line: 0, message: `JSON পড়া যায়নি: ${caught instanceof Error ? caught.message : "?"}`, preview: "" })
      return { rows, rejected }
    }
    const list = Array.isArray(parsed)
      ? parsed
      : ((parsed as { questions?: unknown[] }).questions ?? (parsed as { rows?: unknown[] }).rows ?? [])
    if (!Array.isArray(list)) {
      rejected.push({ line: 0, message: "JSON-এ প্রশ্নের তালিকা পাওয়া যায়নি", preview: "" })
      return { rows, rejected }
    }
    list.forEach((entry, index) => push(buildRow((entry ?? {}) as Record<string, unknown>, index + 1, fallback)))
    return { rows, rejected }
  }

  const { header, rows: csvRows, lineOf } = parseCsv(text)
  if (header.length === 0) {
    rejected.push({ line: 0, message: "ফাইল খালি", preview: "" })
    return { rows, rejected }
  }
  const mapped = header.map((name) => HEADER_ALIASES[name] ?? name)
  csvRows.forEach((cells, index) => {
    const source: Record<string, unknown> = {}
    mapped.forEach((key, column) => {
      source[key] = cells[column] ?? ""
    })
    push(buildRow(source, lineOf[index] ?? index + 2, fallback))
  })
  return { rows, rejected }
}

/** Duplicate check: ids already in the bank, plus question text already stored. */
export function splitDuplicates(
  rows: ParsedQuestionRow[],
  existingIds: Set<string>,
  existingTextKeys: Set<string>,
): { fresh: ParsedQuestionRow[]; duplicateId: ParsedQuestionRow[]; duplicateText: ParsedQuestionRow[] } {
  const fresh: ParsedQuestionRow[] = []
  const duplicateId: ParsedQuestionRow[] = []
  const duplicateText: ParsedQuestionRow[] = []
  const seenInFile = new Set<string>()
  for (const row of rows) {
    const key = duplicateKey(row.question)
    if (existingIds.has(row.id)) duplicateId.push(row)
    else if (existingTextKeys.has(key) || seenInFile.has(key)) duplicateText.push(row)
    else {
      seenInFile.add(key)
      fresh.push(row)
    }
  }
  return { fresh, duplicateId, duplicateText }
}

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Export shape: one row per question, same columns the importer reads. */
export interface ExportRow {
  id: string
  track: string
  examSet: string
  year: number | null
  subject: string
  topic: string | null
  question: string
  options: string[]
  answer: number | null
  explanation: string
  flags: string[]
}

export function toCsv(rows: ExportRow[]): string {
  const header = [
    "id", "track", "examSet", "year", "subject", "topic", "question",
    "option1", "option2", "option3", "option4", "answer", "explanation", "flags",
  ]
  const lines = rows.map((row) =>
    [
      row.id, row.track, row.examSet, row.year ?? "", row.subject, row.topic ?? "", row.question,
      row.options[0] ?? "", row.options[1] ?? "", row.options[2] ?? "", row.options[3] ?? "",
      row.answer === null ? "" : row.answer, row.explanation, row.flags.join(" "),
    ]
      .map(csvCell)
      .join(","),
  )
  /* BOM so Excel opens Bangla text correctly. */
  return `\uFEFF${[header.join(","), ...lines].join("\n")}\n`
}

export function toJson(rows: ExportRow[]): string {
  return `${JSON.stringify({ exportedAt: new Date().toISOString(), count: rows.length, questions: rows }, null, 2)}\n`
}
