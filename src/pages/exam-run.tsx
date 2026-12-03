import { AlertTriangleIcon, ArrowLeftIcon, ArrowRightIcon, FlagIcon, SendIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { ExamTimer } from "@/components/common/exam-timer"
import { McqOption } from "@/components/common/mcq-option"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { loadTrackQuestions } from "@/lib/data/dataset"
import { remainingSeconds } from "@/lib/exam/builder"
import { scoreAttempt } from "@/lib/exam/scoring"
import { useApp } from "@/lib/state/app-context"
import type { Attempt, Question } from "@/lib/types"
import { assetUrl, cn, isBangla } from "@/lib/utils"

const LETTERS = ["A", "B", "C", "D"]

export function ExamRunPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const { data, saveAttempt, recordAnswers } = useApp()
  const navigate = useNavigate()
  const attempt = data?.attempts.find((entry) => entry.id === attemptId) ?? null
  const [draft, setDraft] = useState<Attempt | null>(attempt)
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [remaining, setRemaining] = useState(attempt ? remainingSeconds(attempt) : 0)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submittedRef = useRef(false)

  useEffect(() => {
    setDraft(attempt)
  }, [attempt?.id])

  useEffect(() => {
    if (!data || !attempt) return
    const track = data.manifest.tracks.find((entry) => entry.id === attempt.trackId)
    if (!track) return
    let active = true
    loadTrackQuestions(track, data.manifest.version)
      .then((list) => {
        if (!active) return
        const byId = new Map(list.map((question) => [question.id, question]))
        setQuestions(attempt.questions.map((entry) => byId.get(entry.questionId)).filter((q): q is Question => Boolean(q)))
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load this exam's questions")
      })
    return () => {
      active = false
    }
  }, [data, attempt])

  const current = draft?.questions[draft.index] ?? null

  const submit = useCallback(
    async (reason: "manual" | "timeout") => {
      if (!draft || submittedRef.current) return
      submittedRef.current = true
      setSubmitting(true)
      const byId = new Map((questions ?? []).map((question) => [question.id, question]))
      const submittedAt = new Date().toISOString()
      const candidate: Attempt = {
        ...draft,
        status: "submitted",
        submittedAt,
        updatedAt: submittedAt,
        remainingSeconds: reason === "timeout" ? 0 : remainingSeconds(draft),
        result: null,
      }
      candidate.result = scoreAttempt(candidate, { lookup: (id) => byId.get(id) })
      await saveAttempt(candidate)

      const answers = Object.values(candidate.answers).filter((answer) => answer.selected !== null && answer.correct !== null)
      if (answers.length > 0) {
        await recordAnswers(
          answers.map((answer) => ({ questionId: answer.questionId, correct: answer.correct === true })),
        )
      }
      navigate(`/exams/${candidate.id}/result`, { replace: true })
    },
    [draft, questions, saveAttempt, recordAnswers, navigate],
  )

  /* Timer ---------------------------------------------------------- */
  useEffect(() => {
    if (!draft || draft.status !== "in-progress") return
    const tick = () => {
      const left = remainingSeconds(draft)
      setRemaining(left)
      if (left <= 0) void submit("timeout")
    }
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [draft, submit])

  /* Warn before closing the tab while the exam is running -------- */
  useEffect(() => {
    if (!draft || draft.status !== "in-progress") return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [draft?.status])

  const answeredCount = useMemo(
    () =>
      draft
        ? draft.questions.filter((entry) => {
            const answer = draft.answers[entry.questionId]
            return answer !== undefined && answer.selected !== null
          }).length
        : 0,
    [draft],
  )

  if (!attempt || !draft) {
    return (
      <EmptyState
        icon={AlertTriangleIcon}
        title="Exam not found"
        description="This attempt is no longer stored on this device. It may have been deleted, or the backup was restored without it."
        action={
          <Button asChild size="sm">
            <Link to="/exams">Back to examinations</Link>
          </Button>
        }
      />
    )
  }

  if (attempt.status === "submitted") {
    return (
      <EmptyState
        icon={SendIcon}
        title="This exam is already submitted"
        description="Open the result to review your answers."
        action={
          <Button asChild size="sm">
            <Link to={`/exams/${attempt.id}/result`}>View result</Link>
          </Button>
        }
      />
    )
  }

  if (error) return <ErrorState message={error} />
  if (!questions) return <LoadingState label="Loading exam paper…" />

  const question = current ? questions.find((entry) => entry.id === current.questionId) : undefined
  const selected = question ? draft.answers[question.id]?.selected ?? null : null
  const marked = question ? draft.markedForReview.includes(question.id) : false
  const optionOrder = current?.optionOrder ?? [0, 1, 2, 3]

  function updateAnswer(optionIndex: number) {
    if (!draft || !question) return
    const next: Attempt = {
      ...draft,
      answers: {
        ...draft.answers,
        [question.id]: {
          questionId: question.id,
          selected: optionIndex,
          correct: question.answer === null ? null : optionIndex === question.answer,
        },
      },
      updatedAt: new Date().toISOString(),
    }
    setDraft(next)
    void saveAttempt(next)
  }

  function clearAnswer() {
    if (!draft || !question) return
    const answers = { ...draft.answers }
    delete answers[question.id]
    const next: Attempt = { ...draft, answers, updatedAt: new Date().toISOString() }
    setDraft(next)
    void saveAttempt(next)
  }

  function toggleMark() {
    if (!draft || !question) return
    const markedNow = !draft.markedForReview.includes(question.id)
    const next: Attempt = {
      ...draft,
      markedForReview: markedNow
        ? [...draft.markedForReview, question.id]
        : draft.markedForReview.filter((id) => id !== question.id),
      updatedAt: new Date().toISOString(),
    }
    setDraft(next)
    void saveAttempt(next)
  }

  function goTo(index: number) {
    if (!draft) return
    const next = { ...draft, index, updatedAt: new Date().toISOString() }
    setDraft(next)
    void saveAttempt(next)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-semibold">{draft.title}</p>
          <p className="text-[12.5px] text-muted-foreground tabular">
            {answeredCount}/{draft.questions.length} answered · {draft.markedForReview.length} marked · saved automatically
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ExamTimer remaining={remaining} total={draft.durationSeconds} compact className="w-24" />
          <Button size="sm" onClick={() => setConfirmOpen(true)}>
            <SendIcon className="size-3.5" />
            Submit
          </Button>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-3.5">
          {question ? (
            <Card>
              <CardContent className="space-y-3 px-3.5 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold tabular text-muted-foreground">
                    Q{(draft.index ?? 0) + 1} of {draft.questions.length}
                  </span>
                  <Badge variant="outline">{question.examSet}</Badge>
                  <Badge variant="secondary">{question.subjectName}</Badge>
                  {marked ? <Badge variant="warning">marked for review</Badge> : null}
                </div>

                {question.question ? (
                  <p
                    className={cn("text-[16.5px] leading-relaxed", isBangla(question.question) && "bn")}
                    lang={isBangla(question.question) ? "bn" : undefined}
                  >
                    {question.question}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">See the image for this question.</p>
                )}

                {question.images.map((image) => (
                  <img
                    key={image}
                    src={assetUrl(image)}
                    alt="Question figure"
                    loading="lazy"
                    className="max-h-64 w-auto rounded-md border bg-white p-1 object-contain"
                  />
                ))}

                <div className="grid gap-1.5">
                  {optionOrder.map((originalIndex, position) => (
                    <McqOption
                      key={originalIndex}
                      letter={LETTERS[position]}
                      text={question.options[originalIndex] ?? ""}
                      state={selected === originalIndex ? "selected" : "idle"}
                      onClick={() => updateAnswer(originalIndex)}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => goTo(Math.max(0, draft.index - 1))} disabled={draft.index === 0}>
                      <ArrowLeftIcon className="size-3.5" />
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => goTo(Math.min(draft.questions.length - 1, draft.index + 1))}
                      disabled={draft.index >= draft.questions.length - 1}
                    >
                      Next
                      <ArrowRightIcon className="size-3.5" />
                    </Button>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" onClick={clearAnswer} disabled={selected === null}>
                      Clear
                    </Button>
                    <Button size="sm" variant={marked ? "warning" : "ghost"} onClick={toggleMark}>
                      <FlagIcon className={cn("size-3.5", marked && "fill-current")} />
                      {marked ? "Unmark" : "Mark for review"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <ErrorState message="This question is missing from the dataset. Submit the paper or skip to another question." />
          )}
        </div>

        <Card className="h-fit">
          <CardContent className="space-y-3.5 px-3 py-3">
            <p className="text-[12.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground">Question palette</p>
            <div className="grid grid-cols-6 gap-1 lg:grid-cols-5">
              {draft.questions.map((entry, index) => {
                const answer = draft.answers[entry.questionId]
                const isAnswered = answer !== undefined && answer.selected !== null
                const isMarked = draft.markedForReview.includes(entry.questionId)
                const isCurrent = index === draft.index
                return (
                  <button
                    key={entry.questionId}
                    type="button"
                    onClick={() => goTo(index)}
                    aria-label={`Go to question ${index + 1}`}
                    aria-current={isCurrent ? "true" : undefined}
                    className={cn(
                      "grid h-7 place-items-center rounded text-[12.5px] font-medium tabular transition-colors",
                      isCurrent && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                      isAnswered ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent",
                      isMarked && !isAnswered && "bg-warning/25 text-warning-foreground",
                      isMarked && isAnswered && "bg-primary text-primary-foreground ring-1 ring-warning",
                    )}
                  >
                    {index + 1}
                  </button>
                )
              })}
            </div>
            <div className="space-y-1 border-t pt-2 text-[12px] text-muted-foreground">
              <p className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary" /> answered ({answeredCount})
              </p>
              <p className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-muted" /> not answered ({draft.questions.length - answeredCount})
              </p>
              <p className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-warning/50" /> marked ({draft.markedForReview.length})
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Submit this exam?</DialogTitle>
            <DialogDescription>
              You cannot change answers after submitting. Your result and full review are saved.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-md border bg-muted/40 py-2">
              <p className="text-base font-semibold tabular">{answeredCount}</p>
              <p className="text-[12px] text-muted-foreground">answered</p>
            </div>
            <div className="rounded-md border bg-muted/40 py-2">
              <p className="text-base font-semibold tabular">{draft.questions.length - answeredCount}</p>
              <p className="text-[12px] text-muted-foreground">unanswered</p>
            </div>
            <div className="rounded-md border bg-muted/40 py-2">
              <p className="text-base font-semibold tabular">{draft.markedForReview.length}</p>
              <p className="text-[12px] text-muted-foreground">marked</p>
            </div>
          </div>
          {draft.questions.length - answeredCount > 0 ? (
            <p className="text-[12.5px] text-warning">
              {draft.questions.length - answeredCount} question(s) are still unanswered. Unanswered questions score zero —
              they are not penalised.
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmOpen(false)}>
              Keep working
            </Button>
            <Button size="sm" disabled={submitting} onClick={() => void submit("manual")}>
              <SendIcon className="size-3.5" />
              Submit exam
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
