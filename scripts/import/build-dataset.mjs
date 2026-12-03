/**
 * Builds the normalized question dataset that ships in `public/data`.
 *
 * Sources are NOT committed. Clone them next to this script (or pass paths):
 *   pnpm data:import -- --bcs <path/to/bcs-dataset> --ntrca <path/to/ntrc-questionsbank> --taxonomy <path/to/taxonomy.json>
 *
 * Output (public/data):
 *   manifest.json, patterns.json, syllabi/*.json, bcs/*.json, ntrca/*.json,
 *   images/bcs/**  (copied from the BCS dataset)
 *
 * The script never edits source files. It reports imported / rejected / duplicate /
 * unclassified records to `docs/import-report.json`.
 */
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../..")
const OUT = join(ROOT, "public", "data")
const DOCS = join(ROOT, "docs")
const DATASET_VERSION = "1.0.0"

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/* ------------------------------------------------------------------ */

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`)
  if (index !== -1 && process.argv[index + 1]) return process.argv[index + 1]
  return process.env[name.toUpperCase() + "_DIR"] || fallback
}

const SOURCES = {
  bcs: resolve(arg("bcs", join(HERE, "sources", "bcs-dataset"))),
  ntrca: resolve(arg("ntrca", join(HERE, "sources", "ntrc-questionsbank"))),
  taxonomy: resolve(arg("taxonomy", join(HERE, "sources", "taxonomy.json"))),
}

for (const [key, path] of Object.entries(SOURCES)) {
  if (!existsSync(path)) {
    console.error(`Missing ${key} source at ${path}`)
    console.error("Clone the source repositories into scripts/import/sources/ first (see scripts/import/sources/README.md).")
    process.exit(1)
  }
}

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

const BCS_SUBJECTS = [
  { id: "bangla", name: "Bangla Language & Literature", nameBn: "বাংলা ভাষা ও সাহিত্য" },
  { id: "english", name: "English Language & Literature", nameBn: "English Language & Literature" },
  { id: "bangladesh-affairs", name: "Bangladesh Affairs", nameBn: "বাংলাদেশ বিষয়াবলি" },
  { id: "international-affairs", name: "International Affairs", nameBn: "আন্তর্জাতিক বিষয়াবলি" },
  {
    id: "geography-environment",
    name: "Geography, Environment & Disaster Management",
    nameBn: "ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা",
  },
  { id: "general-science", name: "General Science", nameBn: "সাধারণ বিজ্ঞান" },
  { id: "ict", name: "Computer & Information Technology", nameBn: "কম্পিউটার ও তথ্যপ্রযুক্তি" },
  { id: "mathematics", name: "Mathematical Reasoning", nameBn: "গাণিতিক যুক্তি" },
  { id: "mental-ability", name: "Mental Ability", nameBn: "মানসিক দক্ষতা" },
  { id: "ethics-governance", name: "Ethics, Values & Good Governance", nameBn: "নৈতিকতা, মূল্যবোধ ও সুশাসন" },
]

const NTRCA_SUBJECTS = [
  { id: "bangla", name: "Bangla", nameBn: "বাংলা" },
  { id: "english", name: "English", nameBn: null },
  { id: "mathematics", name: "General Mathematics", nameBn: "সাধারণ গণিত" },
  { id: "general-knowledge", name: "General Knowledge", nameBn: "সাধারণ জ্ঞান" },
]

const NTRCA_SUBJECT_KEYS = {
  bangla: "bangla",
  english: "english",
  math: "mathematics",
  gk: "general-knowledge",
}

const SOURCE_INFO = {
  bcs: {
    dataset: "SangbitDas/bcs-dataset",
    url: "https://github.com/SangbitDas/bcs-dataset",
    file: "bcs_preliminary_question_bank.json",
    license:
      "Question data © original publisher (uttoron.academy / PSC). DATA_LICENSE.md permits personal, non-commercial study with attribution; not redistributable as a product.",
  },
  ntrca: {
    dataset: "shemolroy/ntrc-questionsbank",
    url: "https://github.com/shemolroy/ntrc-questionsbank",
    file: "src/data/{school,school-2,college}/questions.json",
    license: "No license file in repository. Treated as personal-use only; do not redistribute this data.",
  },
  taxonomy: {
    dataset: "9thgradeai/9th-grade-ai-next",
    url: "https://github.com/9thgradeai/9th-grade-ai-next",
    file: "database/data/taxonomy.json",
    license: "MIT",
  },
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const BANGLA_DIGITS = { "০": 0, "১": 1, "২": 2, "৩": 3, "৪": 4, "৫": 5, "৬": 6, "৭": 7, "৮": 8, "৯": 9 }

function toLatinDigits(value) {
  return String(value).replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS[d]))
}

function cleanText(value) {
  if (typeof value !== "string") return ""
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .trim()
}

function prettify(name) {
  return cleanText(name)
    .replace(/^[\d০-৯]+[.)_-]\s*/, "")
    .replace(/_/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
}

const MOJIBAKE = ["à¦", "à§", "â€", "Â", "�"]

function hasMojibake(text) {
  return MOJIBAKE.some((marker) => text.includes(marker))
}

function normalizeForDuplicate(text) {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[।|.,;:!?'"“”‘’()[\]{}<>/\\\-–—_+=*&^%$#@~`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function hash(text) {
  return createHash("sha1").update(text).digest("hex").slice(0, 12)
}

function countFiles(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1
  }
  return total
}

function writeJson(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", "utf8")
}

/** Pretty top-level, one question per line — compact files that still diff well. */
function writeQuestionFile(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  const head = Object.entries(data)
    .filter(([key]) => key !== "questions")
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value, null, 2).replace(/\n/g, "\n  ")}`)
    .join(",\n")
  const questions = data.questions.map((q) => "    " + JSON.stringify(q)).join(",\n")
  const body = `{\n${head},\n  "questions": [\n${questions}\n  ]\n}\n`
  writeFileSync(path, body, "utf8")
}

/* ------------------------------------------------------------------ */
/* BCS import                                                          */
/* ------------------------------------------------------------------ */

const report = {
  generatedAt: new Date().toISOString(),
  sources: SOURCE_INFO,
  bcs: { files: 0, questions: 0, rejected: [], flags: {} },
  ntrca: { files: 0, questions: 0, rejected: [], flags: {} },
  duplicates: { groups: 0, questions: 0, byDataset: {} },
  unclassified: { topics: 0, questions: 0 },
  skippedRecords: [],
}

function letterToIndex(letter) {
  if (!letter) return null
  const normalized = String(letter).trim().toUpperCase()
  const index = ["A", "B", "C", "D"].indexOf(normalized)
  return index === -1 ? null : index
}

const bcsBank = JSON.parse(readFileSync(join(SOURCES.bcs, "bcs_preliminary_question_bank.json"), "utf8"))
const bcsExams = new Map(bcsBank.exams.map((exam) => [exam.slug, exam]))

const questions = []
const seenText = new Map()

function registerDuplicate(question) {
  const stem = normalizeForDuplicate(question.question)
  // Short/generic stems ("নিচের কোনটি সঠিক?") collide across unrelated questions,
  // so only long stems are compared on text alone.
  const key =
    stem.length >= 24
      ? stem
      : `${stem}::${question.options.map(normalizeForDuplicate).sort().join("|")}`
  if (stem.length < 8) return
  const existing = seenText.get(key)
  if (existing) {
    question.duplicateOf = existing.id
    question.flags.push("duplicate")
    report.duplicates.questions += 1
    report.duplicates.byDataset[question.exam] = (report.duplicates.byDataset[question.exam] ?? 0) + 1
    // Options may be ordered differently between papers, so compare answer *text*.
    const answerText = question.answer !== null ? normalizeForDuplicate(question.options[question.answer]) : ""
    const existingAnswerText =
      existing.answer !== null ? normalizeForDuplicate(existing.options[existing.answer]) : ""
    if (answerText && existingAnswerText && answerText !== existingAnswerText) {
      question.flags.push("answer-conflict")
    }
    return
  }
  seenText.set(key, question)
}

for (const row of bcsBank.questions) {
  const questionText = cleanText(row.question)
  const options = [row.option_a, row.option_b, row.option_c, row.option_d].map(cleanText)
  const explanation = cleanText(row.solve_note)
  const exam = bcsExams.get(row.exam_slug)
  const examNumber = Number(String(row.exam_slug).replace(/(\d+)(st|nd|rd|th)_bcs$/, "$1"))
  const subject = BCS_SUBJECTS[row.subject_id - 1]
  const flags = []

  if (!questionText && (row.question_image_paths ?? []).length === 0) {
    report.bcs.rejected.push({ source: row.exam_slug, questionNumber: row.question_number, reason: "empty question with no image" })
    continue
  }
  if (!subject) {
    report.bcs.rejected.push({ source: row.exam_slug, questionNumber: row.question_number, reason: `unknown subject_id ${row.subject_id}` })
    continue
  }
  if (options.some((option) => option.length === 0)) flags.push("empty-option")
  if (options.filter((option) => option.length > 0).length < 2) {
    report.bcs.rejected.push({ source: row.exam_slug, questionNumber: row.question_number, reason: "fewer than 2 usable options" })
    continue
  }
  if (!questionText) flags.push("empty-question-text")
  if (!explanation && (row.solve_note_image_paths ?? []).length === 0) flags.push("missing-explanation")
  if (row.has_image) flags.push("image-question")
  if (options.some(hasMojibake) || hasMojibake(questionText)) {
    report.bcs.rejected.push({ source: row.exam_slug, questionNumber: row.question_number, reason: "mojibake detected" })
    continue
  }

  const answer = letterToIndex(row.correct_answer)
  if (answer === null) flags.push("missing-answer")
  if (row.correct_answer && answer === null) flags.push("answer-out-of-range")

  const questionNumber = Number(row.question_number)
  const question = {
    id: `bcs-${examNumber}-${String(questionNumber).padStart(3, "0")}`,
    question: questionText,
    options,
    answer,
    answerLetter: row.correct_answer ? String(row.correct_answer).toUpperCase() : null,
    explanation,
    images: (row.question_image_paths ?? []).map((path) => `data/images/bcs/${path.replace(/^images\//, "")}`),
    explanationImages: (row.solve_note_image_paths ?? []).map(
      (path) => `data/images/bcs/${path.replace(/^images\//, "")}`,
    ),
    exam: "BCS",
    examTrack: "bcs",
    examSet: exam?.title ?? `${examNumber}th BCS`,
    examNumber: Number.isFinite(examNumber) ? examNumber : null,
    year: exam?.date ? Number(exam.date.slice(0, 4)) : null,
    subject: subject.id,
    subjectName: subject.name,
    subjectNameBn: subject.nameBn,
    topic: null,
    difficulty: null,
    source: SOURCE_INFO.bcs,
    duplicateOf: null,
    flags,
  }
  registerDuplicate(question)
  if (question.flags.length > 0) {
    for (const flag of question.flags) report.bcs.flags[flag] = (report.bcs.flags[flag] ?? 0) + 1
  }
  questions.push(question)
}

report.bcs.questions = questions.length
report.bcs.files = bcsBank.exams.length

/* ------------------------------------------------------------------ */
/* NTRCA import                                                        */
/* ------------------------------------------------------------------ */

const NTRCA_FILES = [
  { key: "school", track: "ntrca-school", label: "School" },
  { key: "school-2", track: "ntrca-school2", label: "School-2" },
  { key: "college", track: "ntrca-college", label: "College" },
]

const ntrcaQuestions = []

for (const file of NTRCA_FILES) {
  const path = join(SOURCES.ntrca, "src", "data", file.key, "questions.json")
  if (!existsSync(path)) {
    console.warn(`NTRCA ${file.key} file missing at ${path}`)
    continue
  }
  const bank = JSON.parse(readFileSync(path, "utf8"))
  report.ntrca.files += bank.exams.length

  for (const exam of bank.exams) {
    const examNumber = Number(toLatinDigits(String(exam.id)).replace(/[^\d]/g, "")) || null
    const yearMatch = toLatinDigits(exam.examSubtitle ?? "").match(/\b(20\d{2}|19\d{2})\b/)
    const year = yearMatch ? Number(yearMatch[1]) : null
    const ranges = (exam.subjects ?? []).map((subject) => ({
      key: NTRCA_SUBJECT_KEYS[subject.key] ?? subject.key,
      from: subject.range?.[0] ?? 0,
      to: subject.range?.[1] ?? 0,
    }))

    for (const row of exam.questions ?? []) {
      const numberInExam = Number(row.id)
      const range = ranges.find((r) => numberInExam >= r.from && numberInExam <= r.to)
      const subjectMeta =
        NTRCA_SUBJECTS.find((s) => s.id === range?.key) ?? NTRCA_SUBJECTS[0]
      const options = (row.options ?? []).map((option) => cleanText(option.text ?? option))
      const questionText = cleanText(String(row.prompt ?? "").replace(/^\s*[\d০-৯]+[.)]\s*/, ""))
      const explanation = cleanText(row.explanation ?? "")
      const flags = []

      if (!questionText) {
        report.ntrca.rejected.push({ source: exam.id, id: row.id, reason: "empty question text" })
        continue
      }
      if (options.length !== 4 || options.some((option) => option.length === 0)) {
        report.ntrca.rejected.push({ source: exam.id, id: row.id, reason: "options are not four non-empty values" })
        continue
      }
      const answerLetter = row.answer ? String(row.answer).toLowerCase() : null
      const answer = answerLetter ? ["a", "b", "c", "d"].indexOf(answerLetter) : null
      if (answer === null || answer < 0) flags.push("missing-answer")
      if (!explanation) flags.push("missing-explanation")
      if (!range) report.unclassified.questions += 1

      const question = {
        id: `ntrca-${file.key}-${examNumber ?? "x"}-${String(numberInExam).padStart(3, "0")}`,
        question: questionText,
        options,
        answer: answer !== null && answer >= 0 ? answer : null,
        answerLetter,
        explanation,
        images: [],
        explanationImages: [],
        exam: "NTRCA",
        examTrack: file.track,
        examSet: `${examNumber ?? "?"}th NTRCA — ${file.label}`,
        examNumber,
        year,
        subject: subjectMeta.id,
        subjectName: subjectMeta.name,
        subjectNameBn: subjectMeta.nameBn,
        topic: null,
        difficulty: null,
        source: SOURCE_INFO.ntrca,
        duplicateOf: null,
        flags,
      }
      registerDuplicate(question)
      for (const flag of question.flags) {
        report.ntrca.flags[flag] = (report.ntrca.flags[flag] ?? 0) + 1
      }
      ntrcaQuestions.push(question)
    }
  }
}

report.ntrca.questions = ntrcaQuestions.length

const allQuestions = [...questions, ...ntrcaQuestions]
report.duplicates.groups = new Set(allQuestions.filter((q) => q.duplicateOf).map((q) => q.duplicateOf)).size
report.unclassified.questions = allQuestions.filter((q) => q.topic === null).length

/* ------------------------------------------------------------------ */
/* Images                                                              */
/* ------------------------------------------------------------------ */

const bcsImages = join(SOURCES.bcs, "images")
const outImages = join(OUT, "images", "bcs")
if (existsSync(bcsImages)) {
  rmSync(outImages, { recursive: true, force: true })
  cpSync(bcsImages, outImages, { recursive: true })
  report.bcs.images = { copied: true, files: countFiles(outImages) }
}

/* ------------------------------------------------------------------ */
/* Write subject files                                                 */
/* ------------------------------------------------------------------ */

rmSync(join(OUT, "bcs"), { recursive: true, force: true })
rmSync(join(OUT, "ntrca"), { recursive: true, force: true })

const trackCounts = {
  bcs: {},
  ntrca: {},
}

for (const subject of BCS_SUBJECTS) {
  const items = questions.filter((q) => q.subject === subject.id)
  trackCounts.bcs[subject.id] = items.length
  if (items.length === 0) continue
  writeQuestionFile(join(OUT, "bcs", `${subject.id}.json`), {
    subject,
    track: "bcs",
    questionCount: items.length,
    questions: items,
  })
}

for (const subject of NTRCA_SUBJECTS) {
  const items = ntrcaQuestions.filter((q) => q.subject === subject.id)
  trackCounts.ntrca[subject.id] = items.length
  if (items.length === 0) continue
  writeQuestionFile(join(OUT, "ntrca", `${subject.id}.json`), {
    subject,
    track: "ntrca",
    questionCount: items.length,
    questions: items,
  })
}

/* ------------------------------------------------------------------ */
/* Manifest                                                            */
/* ------------------------------------------------------------------ */

function yearList(items) {
  return Array.from(new Set(items.map((q) => q.year).filter((y) => typeof y === "number"))).sort((a, b) => a - b)
}

const TRACKS = [
  {
    id: "bcs",
    exam: "BCS",
    name: "BCS Preliminary",
    nameBn: "বিসিএস প্রিলিমিনারি",
    description: "Bangladesh Civil Service preliminary questions, 10th to 50th BCS.",
    patternId: "bcs-preliminary-current",
    subjects: BCS_SUBJECTS.map((s) => s.id),
    years: yearList(questions),
    questionCount: questions.length,
  },
  {
    id: "ntrca-school",
    exam: "NTRCA",
    name: "NTRCA School",
    nameBn: "স্কুল পর্যায়",
    description: "Non-government teacher registration — School level preliminary papers.",
    patternId: "ntrca-preliminary",
    subjects: NTRCA_SUBJECTS.map((s) => s.id),
    years: yearList(ntrcaQuestions.filter((q) => q.examTrack === "ntrca-school")),
    questionCount: ntrcaQuestions.filter((q) => q.examTrack === "ntrca-school").length,
  },
  {
    id: "ntrca-school2",
    exam: "NTRCA",
    name: "NTRCA School-2",
    nameBn: "স্কুল পর্যায়-২",
    description: "Non-government teacher registration — School level-2 preliminary papers.",
    patternId: "ntrca-preliminary",
    subjects: NTRCA_SUBJECTS.map((s) => s.id),
    years: yearList(ntrcaQuestions.filter((q) => q.examTrack === "ntrca-school2")),
    questionCount: ntrcaQuestions.filter((q) => q.examTrack === "ntrca-school2").length,
  },
  {
    id: "ntrca-college",
    exam: "NTRCA",
    name: "NTRCA College",
    nameBn: "কলেজ পর্যায়",
    description: "Non-government teacher registration — College level (lecturer) preliminary papers.",
    patternId: "ntrca-preliminary",
    subjects: NTRCA_SUBJECTS.map((s) => s.id),
    years: yearList(ntrcaQuestions.filter((q) => q.examTrack === "ntrca-college")),
    questionCount: ntrcaQuestions.filter((q) => q.examTrack === "ntrca-college").length,
  },
]

/* ------------------------------------------------------------------ */
/* Syllabus                                                            */
/* ------------------------------------------------------------------ */

const taxonomy = JSON.parse(readFileSync(SOURCES.taxonomy, "utf8"))

function flattenTopics(node, chapterId) {
  const topics = []
  const visit = (current) => {
    const children = current.children ?? []
    if (children.length === 0) {
      topics.push({ id: `${chapterId}-t${topics.length + 1}`, name: prettify(current.name), nameBn: null })
      return
    }
    for (const child of children) visit(child)
  }
  visit(node)
  return topics
}

const bcsSyllabusSubjects = (taxonomy.children ?? []).map((subjectNode, index) => {
  const meta = BCS_SUBJECTS[index] ?? BCS_SUBJECTS[0]
  const chapters = (subjectNode.children ?? []).map((chapterNode, chapterIndex) => {
    const id = `${meta.id}-c${chapterIndex + 1}`
    return {
      id,
      name: prettify(chapterNode.name),
      nameBn: null,
      topics: flattenTopics(chapterNode, id),
    }
  })
  return { ...meta, chapters }
})

writeJson(join(OUT, "syllabi", "bcs.json"), {
  trackId: "bcs",
  title: "BCS Preliminary syllabus",
  source: `${SOURCE_INFO.taxonomy.url} (MIT) — subject/chapter/topic tree`,
  note: "The syllabus tree is used for study tracking and notes. Question records from the BCS dataset are classified at subject level only, so topic question counts stay 0 until questions are classified.",
  subjects: bcsSyllabusSubjects,
})

const ntrcaSyllabus = JSON.parse(readFileSync(join(HERE, "ntrca-syllabus.json"), "utf8"))

function buildNtrcaSyllabus(variantKey, trackId) {
  const variant = ntrcaSyllabus.variants[variantKey]
  return {
    trackId,
    title: "NTRCA preliminary syllabus",
    source: ntrcaSyllabus.source,
    note: variant.note,
    subjects: variant.subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      nameBn: subject.nameBn ?? null,
      chapters: subject.chapters.map((chapter, chapterIndex) => {
        const chapterId = `${subject.id}-c${chapterIndex + 1}`
        return {
          id: chapterId,
          name: chapter.name,
          nameBn: chapter.nameBn ?? null,
          topics: chapter.topics.map((topic, topicIndex) => ({
            id: `${chapterId}-t${topicIndex + 1}`,
            name: topic,
            nameBn: null,
          })),
        }
      }),
    })),
  }
}

writeJson(join(OUT, "syllabi", "ntrca-school.json"), buildNtrcaSyllabus("school", "ntrca-school"))
writeJson(join(OUT, "syllabi", "ntrca-college.json"), buildNtrcaSyllabus("college", "ntrca-college"))

/* ------------------------------------------------------------------ */
/* Patterns                                                            */
/* ------------------------------------------------------------------ */

const patterns = [
  {
    id: "bcs-preliminary-current",
    name: "BCS Preliminary (35th BCS onwards)",
    questionCount: 200,
    durationMinutes: 120,
    marksPerQuestion: 1,
    negativeMarkPerWrong: 0.5,
    totalMarks: 200,
    passPercent: null,
    note: "200 MCQs, 200 marks, 120 minutes, 0.50 deducted per wrong answer. Confirm against your own BCS circular before a mock.",
    source: "BPSC preliminary pattern (35th BCS onwards)",
  },
  {
    id: "bcs-preliminary-legacy",
    name: "BCS Preliminary (10th–34th BCS)",
    questionCount: 100,
    durationMinutes: 90,
    marksPerQuestion: 1,
    negativeMarkPerWrong: 0.5,
    totalMarks: 100,
    passPercent: null,
    note: "Legacy 100-question, 90-minute paper. The 19th BCS paper had 50 questions.",
    source: "BPSC preliminary pattern (pre-35th BCS)",
  },
  {
    id: "ntrca-preliminary",
    name: "NTRCA Preliminary (School / School-2 / College)",
    questionCount: 100,
    durationMinutes: 60,
    marksPerQuestion: 1,
    negativeMarkPerWrong: 0.25,
    totalMarks: 100,
    passPercent: 40,
    note: "100 MCQs — Bangla 25, English 25, General Mathematics 25, General Knowledge 25. Published sources disagree on the wrong-answer deduction (0.05 vs 0.25); 0.25 is the default and can be changed when starting an exam.",
    source: "NTRCA 19th circular marks distribution",
  },
]

writeJson(join(OUT, "patterns.json"), patterns)

/* ------------------------------------------------------------------ */
/* Inventory (lightweight index for analytics without loading all text) */
/* ------------------------------------------------------------------ */

mkdirSync(OUT, { recursive: true })
writeFileSync(
  join(OUT, "inventory.json"),
  JSON.stringify({
    version: DATASET_VERSION,
    generatedAt: new Date().toISOString(),
    questions: allQuestions.map((q) => ({
      id: q.id,
      track: q.examTrack,
      subject: q.subject,
      examSet: q.examSet,
      year: q.year,
      topic: q.topic,
      flags: q.flags,
    })),
  }),
  "utf8",
)

/* ------------------------------------------------------------------ */
/* Manifest                                                            */
/* ------------------------------------------------------------------ */

const subjects = [...BCS_SUBJECTS, ...NTRCA_SUBJECTS]
  .filter((subject, index, list) => list.findIndex((s) => s.id === subject.id) === index)
  .map((subject) => {
    const counts = {}
    if (trackCounts.bcs[subject.id]) counts.bcs = trackCounts.bcs[subject.id]
    for (const track of ["ntrca-school", "ntrca-school2", "ntrca-college"]) {
      const count = ntrcaQuestions.filter((q) => q.examTrack === track && q.subject === subject.id).length
      if (count > 0) counts[track] = count
    }
    const syllabus = bcsSyllabusSubjects.find((s) => s.id === subject.id)
    const ntrcaSubject = ntrcaSyllabus.variants.school.subjects.find((s) => s.id === subject.id)
    const topicCount =
      (syllabus?.chapters.reduce((sum, chapter) => sum + chapter.topics.length, 0) ?? 0) ||
      (ntrcaSubject?.chapters.reduce((sum, chapter) => sum + chapter.topics.length, 0) ?? 0)
    return { ...subject, counts, topics: topicCount }
  })

const flagCounts = { ...report.bcs.flags }
for (const [flag, count] of Object.entries(report.ntrca.flags)) {
  flagCounts[flag] = (flagCounts[flag] ?? 0) + count
}

const manifest = {
  version: DATASET_VERSION,
  generatedAt: new Date().toISOString(),
  counts: {
    total: allQuestions.length,
    bcs: questions.length,
    ntrca: ntrcaQuestions.length,
  },
  tracks: TRACKS,
  subjects,
  flags: {
    total: allQuestions.filter((q) => q.flags.length > 0).length,
    byFlag: flagCounts,
  },
  duplicates: {
    groups: new Set(allQuestions.filter((q) => q.duplicateOf).map((q) => q.duplicateOf)).size,
    questions: allQuestions.filter((q) => q.duplicateOf !== null).length,
  },
  sources: [SOURCE_INFO.bcs, SOURCE_INFO.ntrca, SOURCE_INFO.taxonomy],
}

writeJson(join(OUT, "manifest.json"), manifest)

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

report.counts = manifest.counts
report.tracks = TRACKS.map((track) => ({ id: track.id, questions: track.questionCount }))
report.exams = {
  bcs: Array.from(new Set(questions.map((q) => q.examSet))).length,
  ntrca: Array.from(new Set(ntrcaQuestions.map((q) => q.examSet))).length,
}
report.topicClassification = {
  classified: allQuestions.filter((q) => q.topic !== null).length,
  unclassified: allQuestions.filter((q) => q.topic === null).length,
  note: "Neither source classifies questions below subject level; topic stays null and is reported as unclassified.",
}

mkdirSync(DOCS, { recursive: true })
writeJson(join(DOCS, "import-report.json"), report)

console.log("Dataset built")
console.log(`  BCS    : ${questions.length} questions from ${report.bcs.files} exams`)
console.log(`  NTRCA  : ${ntrcaQuestions.length} questions from ${report.ntrca.files} exams`)
console.log(`  flags  : ${JSON.stringify(flagCounts)}`)
console.log(`  dupes  : ${report.duplicates.questions} duplicate rows in ${report.duplicates.groups} groups`)
console.log(`  reject : bcs ${report.bcs.rejected.length}, ntrca ${report.ntrca.rejected.length}`)
console.log(`  out    : ${OUT}`)
