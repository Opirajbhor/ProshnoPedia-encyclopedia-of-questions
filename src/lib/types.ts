/**
 * Shared domain types for the preparation platform.
 *
 * Question content lives in static JSON under `public/data` (see DATA_SCHEMA.md);
 * everything in this file that is *personal* data lives in IndexedDB and is
 * optionally mirrored to Supabase.
 */

export type ExamId = "bcs" | "ntrca"

export type ExamTrackId = "bcs" | "ntrca-school" | "ntrca-school2" | "ntrca-college"

export type QuestionFlag =
  | "missing-answer"
  | "missing-explanation"
  | "image-question"
  | "duplicate"
  | "answer-conflict"
  | "empty-option"
  | "empty-question-text"
  | "answer-out-of-range"
  | "options-repeated"

export type Difficulty = "easy" | "medium" | "hard"

/** A single normalized MCQ record. */
export interface Question {
  /** Stable id, e.g. `bcs-35-012` or `ntrca-school-18th-007`. */
  id: string
  /** Bangla/English question text. May be empty for image-only questions. */
  question: string
  /** Exactly four options in display order. */
  options: string[]
  /** 0-based index into `options`, or null when the source has no usable answer. */
  answer: number | null
  /** Original answer token from the source (`A`-`D` for BCS, `a`-`d` for NTRCA). */
  answerLetter: string | null
  /** Explanation/solution text. Never dropped, may be empty when the source has none. */
  explanation: string
  /** Image paths relative to the site root, e.g. `data/images/bcs/35th_bcs/q9_img1.png`. */
  images: string[]
  /** Images that belong to the explanation rather than the question. */
  explanationImages: string[]
  exam: ExamId
  examTrack: ExamTrackId
  /** Human readable exam name, e.g. `35th BCS` or `18th NTRCA — School`. */
  examSet: string
  /** Exam ordinal (35 for 35th BCS). */
  examNumber: number | null
  /** Year the exam was held, when the source states it. */
  year: number | null
  /** Subject slug, e.g. `bangla`. */
  subject: string
  subjectName: string
  subjectNameBn: string | null
  /** Topic slug when the source classifies at topic level; null otherwise. */
  topic: string | null
  /** `draft` rows are hidden from practice, exams, analytics and every count. */
  status?: "draft" | "published"
  difficulty: Difficulty | null
  source: QuestionSource
  /** Set when an earlier identical question exists in the dataset. */
  duplicateOf: string | null
  flags: QuestionFlag[]
}

export interface QuestionSource {
  dataset: string
  url: string
  file: string
  license: string
}

export interface SubjectSummary {
  id: string
  name: string
  nameBn: string | null
  counts: Partial<Record<ExamTrackId, number>>
  topics: number
}

export interface ExamTrack {
  id: ExamTrackId
  exam: ExamId
  name: string
  nameBn: string
  description: string
  /** Mock/practice defaults for this track. */
  patternId: string
  subjects: string[]
  years: number[]
  questionCount: number
}

export interface Manifest {
  version: string
  generatedAt: string
  counts: { total: number; bcs: number; ntrca: number }
  tracks: ExamTrack[]
  subjects: SubjectSummary[]
  flags: { total: number; byFlag: Record<string, number> }
  duplicates: { groups: number; questions: number }
  sources: QuestionSource[]
}

export interface ExamPattern {
  id: string
  name: string
  questionCount: number
  durationMinutes: number
  marksPerQuestion: number
  negativeMarkPerWrong: number
  totalMarks: number | null
  passPercent: number | null
  note: string
  source: string
}

export interface SyllabusTopic {
  id: string
  name: string
  nameBn: string | null
}

export interface SyllabusChapter {
  id: string
  name: string
  nameBn: string | null
  topics: SyllabusTopic[]
}

export interface SyllabusSubject {
  id: string
  name: string
  nameBn: string | null
  chapters: SyllabusChapter[]
}

export interface Syllabus {
  trackId: ExamTrackId
  title: string
  source: string
  note: string
  subjects: SyllabusSubject[]
}

/* ------------------------------------------------------------------ */
/* Personal data                                                       */
/* ------------------------------------------------------------------ */

export type PracticeMode =
  | "all"
  | "unanswered"
  | "incorrect"
  | "bookmarked"
  | "random"
  | "revision-due"

export type AttemptType = "topic" | "subject" | "custom" | "mock" | "practice"

export type AttemptStatus = "in-progress" | "submitted" | "abandoned"

export interface AttemptQuestion {
  questionId: string
  /** Option indices in the order the candidate sees them (identical to source unless shuffled). */
  optionOrder: number[]
}

export interface AttemptAnswer {
  questionId: string
  /** Selected option index in *original* option space, or null when unanswered. */
  selected: number | null
  correct: boolean | null
}

export interface Attempt {
  id: string
  type: AttemptType
  status: AttemptStatus
  trackId: ExamTrackId
  subject: string | null
  topic: string | null
  title: string
  questions: AttemptQuestion[]
  answers: Record<string, AttemptAnswer>
  markedForReview: string[]
  /** Index of the question the candidate last viewed. */
  index: number
  startedAt: string
  updatedAt: string
  submittedAt: string | null
  durationSeconds: number
  remainingSeconds: number | null
  config: AttemptConfig
  result: AttemptResult | null
}

export interface AttemptConfig {
  questionCount: number
  durationMinutes: number
  negativeMarkPerWrong: number
  marksPerQuestion: number
  shuffleQuestions: boolean
  shuffleOptions: boolean
  reviewAllowed: boolean
  showExplanationImmediately: boolean
}

export interface AttemptResult {
  correct: number
  incorrect: number
  unanswered: number
  attempted: number
  totalMarks: number
  obtainedMarks: number
  negativeMarks: number
  accuracy: number
  percentage: number
  timeConsumedSeconds: number
  bySubject: SubjectResult[]
  byTopic: TopicResult[]
}

export interface SubjectResult {
  subject: string
  correct: number
  incorrect: number
  total: number
  accuracy: number
}

export interface TopicResult {
  topic: string
  correct: number
  incorrect: number
  total: number
  accuracy: number
}

/** Aggregate per-question learning record. */
export interface QuestionState {
  questionId: string
  attempts: number
  correct: number
  incorrect: number
  lastResult: "correct" | "incorrect" | null
  lastSeenAt: string | null
  firstSeenAt: string | null
  /** Number of times the question appeared in an exam attempt (for revision scheduling). */
  reviewCount: number
  /** Set when the answer has been read and marked as learned. Never touches attempt counters. */
  learnedAt: string | null
  updatedAt: string
}

export interface Bookmark {
  questionId: string
  createdAt: string
  note: string
}

export type TopicStatus = "not-started" | "learning" | "revised" | "completed"

export interface TopicProgress {
  /** `${trackId}:${subjectId}:${topicId}` */
  id: string
  trackId: ExamTrackId
  subjectId: string
  topicId: string
  status: TopicStatus
  updatedAt: string
}

export interface TopicNote {
  id: string
  content: string
  updatedAt: string
}

export interface Settings {
  displayName: string
  activeTrack: ExamTrackId
  theme: "light" | "dark" | "system"
  defaultNegativeMark: number
  skipDuplicates: boolean
  skipFlagged: boolean
  showExplanationInPractice: boolean
  dailyQuestionGoal: number
  dailyMinuteGoal: number
  syncEnabled: boolean
  lastSyncAt: string | null
  updatedAt: string
}

export interface QuestionQuery {
  search?: string
  tracks?: ExamTrackId[]
  subjects?: string[]
  topic?: string | null
  years?: number[]
  examSets?: string[]
  difficulties?: Difficulty[]
  datasets?: string[]
  flaggedOnly?: boolean
  withExplanationOnly?: boolean
  limit?: number
  offset?: number
}

export interface DatasetSlice {
  trackCounts: Partial<Record<ExamTrackId, number>>
  questions: Question[]
}
