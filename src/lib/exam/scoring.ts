import type { Attempt, AttemptResult, Question, SubjectResult, TopicResult } from "@/lib/types"

export interface ScoreOptions {
  /** Lookup for question content; questions missing from the dataset are skipped. */
  lookup: (questionId: string) => Question | undefined
}

/**
 * Pure scoring. Rules come from the attempt's own config, never from a global
 * constant, so BCS and NTRCA papers can use different marking schemes.
 */
export function scoreAttempt(attempt: Attempt, options: ScoreOptions): AttemptResult {
  const { marksPerQuestion, negativeMarkPerWrong } = attempt.config
  const bySubject = new Map<string, { correct: number; incorrect: number; total: number }>()
  const byTopic = new Map<string, { correct: number; incorrect: number; total: number }>()

  let correct = 0
  let incorrect = 0
  let unanswered = 0
  let attempted = 0

  for (const entry of attempt.questions) {
    const question = options.lookup(entry.questionId)
    const answer = attempt.answers[entry.questionId]
    const selected = answer?.selected ?? null
    const subjectKey = question?.subject ?? "unknown"
    const topicKey = question?.topic ?? null

    const subjectBucket = bySubject.get(subjectKey) ?? { correct: 0, incorrect: 0, total: 0 }
    subjectBucket.total += 1

    let outcome: "correct" | "incorrect" | "unanswered" = "unanswered"
    if (selected !== null && question && question.answer !== null) {
      attempted += 1
      if (selected === question.answer) {
        outcome = "correct"
        correct += 1
        subjectBucket.correct += 1
      } else {
        outcome = "incorrect"
        incorrect += 1
        subjectBucket.incorrect += 1
      }
    } else if (selected !== null) {
      // Answered, but the source record has no verified answer key: it cannot be
      // scored, so it is reported as unanswered instead of guessing.
      unanswered += 1
    } else {
      unanswered += 1
    }

    bySubject.set(subjectKey, subjectBucket)

    if (topicKey) {
      const topicBucket = byTopic.get(topicKey) ?? { correct: 0, incorrect: 0, total: 0 }
      topicBucket.total += 1
      if (outcome === "correct") topicBucket.correct += 1
      if (outcome === "incorrect") topicBucket.incorrect += 1
      byTopic.set(topicKey, topicBucket)
    }
  }

  const totalMarks = attempt.questions.length * marksPerQuestion
  const negativeMarks = incorrect * negativeMarkPerWrong
  const obtainedMarks = correct * marksPerQuestion - negativeMarks
  const percentage = totalMarks > 0 ? (obtainedMarks / totalMarks) * 100 : 0
  const accuracy = attempted > 0 ? (correct / attempted) * 100 : 0
  const elapsedSeconds = Math.max(
    0,
    Math.round((new Date(attempt.submittedAt ?? new Date().toISOString()).getTime() - new Date(attempt.startedAt).getTime()) / 1000),
  )
  // A backdated or resumed attempt must not report more time than the paper allowed.
  const timeConsumedSeconds = attempt.durationSeconds > 0 ? Math.min(elapsedSeconds, attempt.durationSeconds) : elapsedSeconds

  const subjectResults: SubjectResult[] = Array.from(bySubject.entries())
    .map(([subject, bucket]) => ({
      subject,
      correct: bucket.correct,
      incorrect: bucket.incorrect,
      total: bucket.total,
      accuracy: bucket.correct + bucket.incorrect > 0 ? (bucket.correct / (bucket.correct + bucket.incorrect)) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total)

  const topicResults: TopicResult[] = Array.from(byTopic.entries())
    .map(([topic, bucket]) => ({
      topic,
      correct: bucket.correct,
      incorrect: bucket.incorrect,
      total: bucket.total,
      accuracy: bucket.correct + bucket.incorrect > 0 ? (bucket.correct / (bucket.correct + bucket.incorrect)) * 100 : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy)

  return {
    correct,
    incorrect,
    unanswered,
    attempted,
    totalMarks,
    obtainedMarks: round(obtainedMarks),
    negativeMarks: round(negativeMarks),
    accuracy: round(accuracy),
    percentage: round(percentage),
    timeConsumedSeconds,
    bySubject: subjectResults,
    byTopic: topicResults,
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

export function answeredCount(attempt: Attempt): number {
  return attempt.questions.filter((entry) => attempt.answers[entry.questionId]?.selected !== null && attempt.answers[entry.questionId] !== undefined).length
}

export function isPassed(result: AttemptResult, passPercent: number | null): boolean | null {
  if (passPercent === null) return null
  return result.percentage >= passPercent
}
