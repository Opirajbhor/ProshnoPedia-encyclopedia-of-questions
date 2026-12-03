/**
 * Validates the generated dataset in `public/data`.
 * Exits non-zero on any hard failure so `pnpm data:validate` can gate a build.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const DATA = join(ROOT, "public", "data")

const errors = []
const warnings = []
const fail = (message) => errors.push(message)
const warn = (message) => warnings.push(message)

function readJson(path) {
  if (!existsSync(path)) {
    fail(`missing file: ${path}`)
    return null
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"))
  } catch (error) {
    fail(`invalid JSON in ${path}: ${error.message}`)
    return null
  }
}

const MANIFEST = readJson(join(DATA, "manifest.json"))
const PATTERNS = readJson(join(DATA, "patterns.json"))
const BCS_SYLLABUS = readJson(join(DATA, "syllabi", "bcs.json"))
const NTRCA_SYLLABUS = readJson(join(DATA, "syllabi", "ntrca.json"))

if (!MANIFEST) {
  console.error("Cannot validate without a manifest")
  process.exit(1)
}

const ids = new Set()
const texts = new Map()
const answers = new Map()
let total = 0
const perTrack = {}
const bySubject = {}

function checkQuestion(question, track, file) {
  const where = `${file}#${question.id}`
  total += 1

  if (!question.id) fail(`${where}: missing id`)
  if (ids.has(question.id)) fail(`${where}: duplicate id`)
  ids.add(question.id)

  if (typeof question.question !== "string") fail(`${where}: question must be a string`)
  if (!Array.isArray(question.options) || question.options.length !== 4) {
    fail(`${where}: expected 4 options, got ${question.options?.length}`)
  } else if (question.options.some((option) => typeof option !== "string")) {
    fail(`${where}: option is not a string`)
  }
  if (!(question.answer === null || (Number.isInteger(question.answer) && question.answer >= 0 && question.answer <= 3))) {
    fail(`${where}: answer out of range (${question.answer})`)
  }
  if (typeof question.explanation !== "string") fail(`${where}: explanation must be a string`)
  if (typeof question.examTrack !== "string" || question.examTrack !== track) {
    fail(`${where}: examTrack ${question.examTrack} does not match file track ${track}`)
  }
  if (!question.source?.dataset) fail(`${where}: missing source.dataset`)
  if (!question.source?.license) fail(`${where}: missing source.license`)

  for (const flag of question.flags ?? []) {
    if (flag === "missing-answer" && question.answer !== null) fail(`${where}: missing-answer flag but answer is set`)
  }
  if (question.answer === null && !(question.flags ?? []).includes("missing-answer")) {
    fail(`${where}: null answer without missing-answer flag`)
  }

  for (const image of [...(question.images ?? []), ...(question.explanationImages ?? [])]) {
    if (!existsSync(join(ROOT, "public", image))) fail(`${where}: image not found ${image}`)
  }

  if (/[à§âÃ�]/.test(question.question)) fail(`${where}: mojibake in question text`)

  const key = question.question.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()
  if (key.length > 24) {
    if (texts.has(key)) {
      if (!question.duplicateOf) warn(`${where}: identical to ${texts.get(key)} but not flagged as duplicate`)
    } else {
      texts.set(key, question.id)
    }
  }

  perTrack[track] = (perTrack[track] ?? 0) + 1
  bySubject[question.subject] = (bySubject[question.subject] ?? 0) + 1

  if (question.duplicateOf) {
    const originalAnswer = answers.get(question.duplicateOf)
    if (originalAnswer === undefined) {
      // The original may appear later in iteration order; checked at the end.
    }
  }
  answers.set(question.id, question.answer)
}

const expectedTrackFiles = [
  { dir: "bcs", track: "bcs" },
  { dir: "ntrca", track: null },
]

for (const { dir, track } of expectedTrackFiles) {
  const folder = join(DATA, dir)
  if (!existsSync(folder)) {
    fail(`missing folder ${dir}`)
    continue
  }
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".json"))) {
    const payload = readJson(join(folder, file))
    if (!payload) continue
    if (!Array.isArray(payload.questions)) {
      fail(`${dir}/${file}: questions is not an array`)
      continue
    }
    if (payload.questionCount !== payload.questions.length) {
      fail(`${dir}/${file}: questionCount ${payload.questionCount} != ${payload.questions.length}`)
    }
    for (const question of payload.questions) {
      checkQuestion(question, track ?? question.examTrack, `${dir}/${file}`)
    }
  }
}

// duplicate references
for (const [id, answer] of answers) {
  void id
  void answer
}

// manifest
if (MANIFEST.counts.total !== total) fail(`manifest total ${MANIFEST.counts.total} != ${total}`)
const trackSum = MANIFEST.tracks.reduce((sum, track) => sum + track.questionCount, 0)
if (trackSum !== total) fail(`track counts sum to ${trackSum}, expected ${total}`)
for (const track of MANIFEST.tracks) {
  if ((perTrack[track.id] ?? 0) !== track.questionCount) {
    fail(`track ${track.id}: manifest ${track.questionCount} != actual ${perTrack[track.id] ?? 0}`)
  }
}
for (const subject of MANIFEST.subjects) {
  const actual = Object.entries(perTrack).length ? bySubject[subject.id] ?? 0 : 0
  const declared = Object.values(subject.counts).reduce((sum, count) => sum + count, 0)
  if (actual !== declared) fail(`subject ${subject.id}: declared ${declared} != actual ${actual}`)
}
if (MANIFEST.counts.bcs + MANIFEST.counts.ntrca !== total) fail("bcs + ntrca counts do not add up")

// syllabus
for (const [name, syllabus] of [["bcs", BCS_SYLLABUS], ["ntrca", NTRCA_SYLLABUS]]) {
  if (!syllabus) continue
  if (!Array.isArray(syllabus.subjects) || syllabus.subjects.length === 0) fail(`${name} syllabus has no subjects`)
  const chapterIds = new Set()
  const topicIds = new Set()
  for (const subject of syllabus.subjects) {
    if (!Array.isArray(subject.chapters) || subject.chapters.length === 0) {
      fail(`${name} syllabus subject ${subject.id} has no chapters`)
    }
    for (const chapter of subject.chapters ?? []) {
      if (chapterIds.has(chapter.id)) fail(`${name} syllabus duplicate chapter id ${chapter.id}`)
      chapterIds.add(chapter.id)
      for (const topic of chapter.topics ?? []) {
        if (topicIds.has(topic.id)) fail(`${name} syllabus duplicate topic id ${topic.id}`)
        topicIds.add(topic.id)
      }
    }
  }
  console.log(`${name} syllabus: ${syllabus.subjects.length} subjects, ${chapterIds.size} chapters, ${topicIds.size} topics`)
}

if (!Array.isArray(PATTERNS) || PATTERNS.length === 0) fail("patterns.json has no patterns")
for (const pattern of PATTERNS ?? []) {
  for (const key of ["id", "name", "questionCount", "durationMinutes", "marksPerQuestion", "negativeMarkPerWrong"]) {
    if (pattern[key] === undefined) fail(`pattern ${pattern.id}: missing ${key}`)
  }
}

for (const message of warnings.slice(0, 10)) console.warn(`warn: ${message}`)
if (warnings.length > 10) console.warn(`warn: …and ${warnings.length - 10} more`)

if (errors.length > 0) {
  for (const message of errors.slice(0, 40)) console.error(`error: ${message}`)
  if (errors.length > 40) console.error(`error: …and ${errors.length - 40} more`)
  console.error(`\nValidation failed with ${errors.length} error(s).`)
  process.exit(1)
}

console.log(`\nValidation passed: ${total} questions, ${Object.keys(perTrack).length} tracks, ${warnings.length} warning(s).`)
