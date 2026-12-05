import type {
  Attempt,
  ExamTrackId,
  Manifest,
  Question,
  QuestionState,
  Bookmark,
  TopicProgress,
  TopicStatus,
} from "@/lib/types"

export interface InventoryEntry {
  id: string
  track: ExamTrackId
  subject: string
  examSet: string
  year: number | null
  topic: string | null
  flags: string[]
}

export interface DashboardStats {
  practicedQuestions: number
  totalQuestions: number
  accuracy: number
  correct: number
  incorrect: number
  subjectsStudied: number
  topicsCompleted: number
  topicsLearning: number
  examsTaken: number
  averageExamPercentage: number
  bookmarks: number
  wrongQuestions: number
  unansweredQuestions: number
  learnedQuestions: number
  studyDays: number
  yesterdayQuestions: number
  todayQuestions: number
  todayMinutes: number
}

export function computeDashboardStats(input: {
  manifest: Manifest
  inventory: InventoryEntry[]
  questionStates: QuestionState[]
  attempts: Attempt[]
  bookmarks: Bookmark[]
  topicProgress: TopicProgress[]
}): DashboardStats {
  const { manifest, inventory, questionStates, attempts, bookmarks, topicProgress } = input
  const subjectByQuestion = new Map(inventory.map((entry) => [entry.id, entry.subject]))

  let correct = 0
  let incorrect = 0
  const subjects = new Set<string>()
  let wrong = 0
  let unanswered = 0
  let practised = 0
  let learned = 0

  for (const state of questionStates) {
    correct += state.correct
    incorrect += state.incorrect
    if (state.incorrect > 0) wrong += 1
    /* Reading an answer is learning, not practice: only attempts feed the practice counters. */
    if (state.attempts > 0) practised += 1
    if (state.learnedAt) learned += 1
    if (state.attempts === 0 && !state.learnedAt) unanswered += 1
    const subject = subjectByQuestion.get(state.questionId)
    if (subject) subjects.add(subject)
  }

  const submitted = attempts.filter((attempt) => attempt.status === "submitted" && attempt.result)
  const averageExamPercentage =
    submitted.length > 0
      ? submitted.reduce((sum, attempt) => sum + (attempt.result?.percentage ?? 0), 0) / submitted.length
      : 0

  const today = new Date()
  const todayKey = today.toISOString().slice(0, 10)
  const yesterdayKey = new Date(today.getTime() - 86_400_000).toISOString().slice(0, 10)
  const days = new Set<string>()
  /* Questions answered today: a started exam is not an answer, and ids must not double count. */
  const answeredToday = new Set<string>()
  const answeredYesterday = new Set<string>()
  for (const state of questionStates) {
    if (state.lastSeenAt) days.add(state.lastSeenAt.slice(0, 10))
  }
  for (const attempt of attempts) {
    days.add(attempt.startedAt.slice(0, 10))
    const key = attempt.startedAt.slice(0, 10)
    if (key !== todayKey && key !== yesterdayKey) continue
    for (const answer of Object.values(attempt.answers)) {
      if (answer.selected === null) continue
      if (key === todayKey) answeredToday.add(answer.questionId)
      else answeredYesterday.add(answer.questionId)
    }
  }
  for (const state of questionStates) {
    if (state.lastSeenAt?.slice(0, 10) === todayKey) answeredToday.add(state.questionId)
    if (state.lastSeenAt?.slice(0, 10) === yesterdayKey) answeredYesterday.add(state.questionId)
  }
  const todayQuestions = answeredToday.size
  const yesterdayQuestions = answeredYesterday.size

  const todayMinutes = Math.round(
    attempts
      .filter((attempt) => attempt.startedAt.slice(0, 10) === todayKey)
      .reduce((sum, attempt) => sum + (attempt.result?.timeConsumedSeconds ?? 0), 0) / 60,
  )

  const completed = topicProgress.filter((entry) => entry.status === "completed").length
  const learning = topicProgress.filter((entry) => entry.status === "learning" || entry.status === "revised").length

  return {
    practicedQuestions: practised,
    totalQuestions: manifest.counts.total,
    accuracy: correct + incorrect > 0 ? (correct / (correct + incorrect)) * 100 : 0,
    correct,
    incorrect,
    subjectsStudied: subjects.size,
    topicsCompleted: completed,
    topicsLearning: learning,
    examsTaken: submitted.length,
    averageExamPercentage,
    bookmarks: bookmarks.length,
    wrongQuestions: wrong,
    unansweredQuestions: unanswered,
    learnedQuestions: learned,
    studyDays: days.size,
    yesterdayQuestions,
    todayQuestions,
    todayMinutes,
  }
}

export interface TrackProgress {
  trackId: ExamTrackId
  name: string
  practiced: number
  total: number
  correct: number
  incorrect: number
  accuracy: number
  percent: number
}

export function computeTrackProgress(input: {
  manifest: Manifest
  inventory: InventoryEntry[]
  questionStates: QuestionState[]
}): TrackProgress[] {
  const { manifest, inventory, questionStates } = input
  const stateById = new Map(questionStates.map((state) => [state.questionId, state]))

  return manifest.tracks.map((track) => {
    const ids = inventory.filter((entry) => entry.track === track.id)
    let practiced = 0
    let correct = 0
    let incorrect = 0
    for (const entry of ids) {
      const state = stateById.get(entry.id)
      if (!state) continue
      if (state.attempts > 0) practiced += 1
      correct += state.correct
      incorrect += state.incorrect
    }
    return {
      trackId: track.id,
      name: track.name,
      practiced,
      total: track.questionCount,
      correct,
      incorrect,
      accuracy: correct + incorrect > 0 ? (correct / (correct + incorrect)) * 100 : 0,
      percent: track.questionCount > 0 ? (practiced / track.questionCount) * 100 : 0,
    }
  })
}

export interface SubjectPerformance {
  subject: string
  track: ExamTrackId
  practiced: number
  total: number
  correct: number
  incorrect: number
  accuracy: number
}

export function computeSubjectPerformance(input: {
  manifest: Manifest
  inventory: InventoryEntry[]
  questionStates: QuestionState[]
  trackId?: ExamTrackId
}): SubjectPerformance[] {
  const { manifest, inventory, questionStates, trackId } = input
  const stateById = new Map(questionStates.map((state) => [state.questionId, state]))
  const rows = new Map<string, SubjectPerformance>()

  for (const entry of inventory) {
    if (trackId && entry.track !== trackId) continue
    const key = `${entry.track}:${entry.subject}`
    const row =
      rows.get(key) ??
      ({
        subject: entry.subject,
        track: entry.track,
        practiced: 0,
        total: 0,
        correct: 0,
        incorrect: 0,
        accuracy: 0,
      } satisfies SubjectPerformance)
    row.total += 1
    const state = stateById.get(entry.id)
    if (state) {
      if (state.attempts > 0) row.practiced += 1
      row.correct += state.correct
      row.incorrect += state.incorrect
    }
    rows.set(key, row)
  }

  for (const row of rows.values()) {
    row.accuracy = row.correct + row.incorrect > 0 ? (row.correct / (row.correct + row.incorrect)) * 100 : 0
  }

  const subjectOrder = new Map(manifest.subjects.map((subject, index) => [subject.id, index]))
  return Array.from(rows.values()).sort(
    (a, b) => (subjectOrder.get(a.subject) ?? 99) - (subjectOrder.get(b.subject) ?? 99),
  )
}

export interface WeakArea {
  subject: string
  subjectName: string
  attempted: number
  correct: number
  accuracy: number
}

/** Subjects with enough attempts and an accuracy below the threshold. */
export function computeWeakSubjects(input: {
  manifest: Manifest
  inventory: InventoryEntry[]
  questionStates: QuestionState[]
  minimumAttempts?: number
  threshold?: number
}): WeakArea[] {
  const minimumAttempts = input.minimumAttempts ?? 5
  const threshold = input.threshold ?? 60
  const nameById = new Map(input.manifest.subjects.map((subject) => [subject.id, subject.name]))
  return computeSubjectPerformance(input)
    .filter((row) => row.correct + row.incorrect >= minimumAttempts)
    .filter((row) => row.accuracy < threshold)
    .map((row) => ({
      subject: row.subject,
      subjectName: nameById.get(row.subject) ?? row.subject,
      attempted: row.correct + row.incorrect,
      correct: row.correct,
      accuracy: row.accuracy,
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 6)
}

const DAY = 86_400_000

/**
 * Simple spaced repetition: a question comes back sooner when it was answered
 * wrong, later each time it is answered right. No ML, just a schedule.
 */
export function revisionDueAt(state: QuestionState): number | null {
  if (!state.lastSeenAt) return null
  const seen = new Date(state.lastSeenAt).getTime()
  const ease = Math.max(0, Math.min(5, state.correct))
  const interval = state.lastResult === "incorrect" ? 2 : Math.min(30, 3 * Math.pow(2, ease))
  return seen + interval * DAY
}

export function isRevisionDue(state: QuestionState, now = Date.now()): boolean {
  const due = revisionDueAt(state)
  return due !== null && due <= now
}

export function topicStatusLabel(status: TopicStatus): string {
  switch (status) {
    case "not-started":
      return "Not started"
    case "learning":
      return "Learning"
    case "revised":
      return "Revised"
    case "completed":
      return "Completed"
  }
}

/** Questions missing from a practice/answer history, based on the loaded catalog. */
export function unansweredQuestions(all: Question[], states: Map<string, QuestionState>): Question[] {
  /* A question whose answer was only read (learned, never attempted) is still unanswered. */
  return all.filter((question) => (states.get(question.id)?.attempts ?? 0) === 0)
}
