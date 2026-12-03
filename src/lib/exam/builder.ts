import type {
  Attempt,
  AttemptConfig,
  AttemptType,
  ExamTrack,
  Question,
} from "@/lib/types"
import { clamp, makeId, shuffle } from "@/lib/utils"

export interface BuildAttemptInput {
  type: AttemptType
  track: ExamTrack
  title: string
  pool: Question[]
  config: AttemptConfig
  subject?: string | null
  topic?: string | null
  random?: () => number
}

/** Questions that can be scored and displayed. */
export function isUsable(question: Question): boolean {
  return question.answer !== null && question.options.length === 4
}

export function buildAttempt(input: BuildAttemptInput): Attempt {
  const random = input.random ?? Math.random
  const usable = input.pool.filter(isUsable)
  const requested = clamp(input.config.questionCount, 1, Math.max(1, usable.length))
  const ordered = input.config.shuffleQuestions ? shuffle(usable, random) : usable
  const chosen = ordered.slice(0, requested)

  const now = new Date().toISOString()
  return {
    id: makeId("attempt"),
    type: input.type,
    status: "in-progress",
    trackId: input.track.id,
    subject: input.subject ?? null,
    topic: input.topic ?? null,
    title: input.title,
    questions: chosen.map((question) => ({
      questionId: question.id,
      optionOrder: input.config.shuffleOptions ? shuffle([0, 1, 2, 3], random) : [0, 1, 2, 3],
    })),
    answers: {},
    markedForReview: [],
    index: 0,
    startedAt: now,
    updatedAt: now,
    submittedAt: null,
    durationSeconds: input.config.durationMinutes * 60,
    remainingSeconds: input.config.durationMinutes * 60,
    config: { ...input.config, questionCount: chosen.length },
    result: null,
  }
}

/** Remaining seconds for a running attempt, tolerating reloads and tab sleeps. */
export function remainingSeconds(attempt: Attempt, now = Date.now()): number {
  if (attempt.durationSeconds <= 0) return 0
  const started = new Date(attempt.startedAt).getTime()
  const elapsed = Math.floor((now - started) / 1000)
  return Math.max(0, attempt.durationSeconds - elapsed)
}

export function attemptProgress(attempt: Attempt): { answered: number; marked: number; total: number } {
  const total = attempt.questions.length
  const answered = attempt.questions.filter((entry) => {
    const answer = attempt.answers[entry.questionId]
    return answer !== undefined && answer.selected !== null
  }).length
  return { answered, marked: attempt.markedForReview.length, total }
}
