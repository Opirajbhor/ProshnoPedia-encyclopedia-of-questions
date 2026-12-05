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
import { loadQuestionsByIds } from "@/lib/data/dataset"
import { remainingSeconds } from "@/lib/exam/builder"
import { scoreAttempt } from "@/lib/exam/scoring"
import { useApp } from "@/lib/state/app-context"
import type { Attempt, Question } from "@/lib/types"
import { assetUrl, cn, isBangla, toBanglaDigits } from "@/lib/utils"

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

  /*
   * The ids an attempt carries are fixed once it is built, so keying the load on
   * them keeps it from re-running on every autosave (the old whole-track read was
   * cached; a by-id read is not).
   */
  const attemptQuestionIds = useMemo(
    () => attempt?.questions.map((entry) => entry.questionId) ?? [],
    [attempt?.questions],
  )

  useEffect(() => {
    if (attemptQuestionIds.length === 0) return
    let active = true
    /* Resolve exactly the questions this attempt stored — never the whole track. */
    loadQuestionsByIds(attemptQuestionIds)
      .then((list) => {
        if (!active) return
        const byId = new Map(list.map((question) => [question.id, question]))
        setQuestions(attemptQuestionIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q)))
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "এই পরীক্ষার প্রশ্ন লোড করা যায়নি")
      })
    return () => {
      active = false
    }
  }, [attemptQuestionIds])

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
        title="পরীক্ষা পাওয়া যায়নি"
        description="এই অ্যাটেম্পট আর এই ডিভাইসে নেই। এটি মুছে ফেলা হয়েছে, বা ব্যাকআপ ফেরানোর সময় এটিও সঙ্গে আসেনি।"
        action={
          <Button asChild size="sm" className="bn">
            <Link to="/exams">পরীক্ষার তালিকায় ফিরুন</Link>
          </Button>
        }
      />
    )
  }

  if (attempt.status === "submitted") {
    return (
      <EmptyState
        icon={SendIcon}
        title="এই পরীক্ষা ইতিমধ্যেই জমা দেওয়া হয়েছে"
        description="উত্তরগুলো দেখতে ফলাফল খুলুন।"
        action={
          <Button asChild size="sm" className="bn">
            <Link to={`/exams/${attempt.id}/result`}>ফলাফল দেখুন</Link>
          </Button>
        }
      />
    )
  }

  if (error) return <ErrorState message={error} />
  if (!questions) return <LoadingState label="প্রশ্নপত্র লোড হচ্ছে…" />

  const question = current ? questions.find((entry) => entry.id === current.questionId) : undefined
  const selected = question ? draft.answers[question.id]?.selected ?? null : null
  const marked = question ? draft.markedForReview.includes(question.id) : false
  const optionOrder = current?.optionOrder ?? [0, 1, 2, 3]
  const remainingQuestions = draft.questions.length - answeredCount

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
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold">{draft.title}</p>
          <p className="bn text-[12.5px] text-muted-foreground tabular">
            {toBanglaDigits(answeredCount)}/{toBanglaDigits(draft.questions.length)} উত্তর দেওয়া ·{" "}
            {toBanglaDigits(draft.markedForReview.length)} চিহ্নিত · স্বয়ংক্রিয়ভাবে সংরক্ষিত
          </p>
          <p className="bn text-[12.5px] text-muted-foreground tabular">
            প্রতি প্রশ্নে {toBanglaDigits(draft.config.marksPerQuestion)} নম্বর · প্রতি ভুলে −
            {toBanglaDigits(draft.config.negativeMarkPerWrong)} নম্বর
          </p>
        </div>
        <ExamTimer remaining={remaining} total={draft.durationSeconds} compact className="w-24" />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-3.5">
          {question ? (
            <Card>
              <CardContent className="space-y-3 px-3.5 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="bn text-xs font-semibold text-muted-foreground tabular">
                    প্রশ্ন {toBanglaDigits((draft.index ?? 0) + 1)} / {toBanglaDigits(draft.questions.length)}
                  </span>
                  <Badge variant="outline">{question.examSet}</Badge>
                  <Badge variant="secondary">{question.subjectName}</Badge>
                  {marked ? (
                    <Badge variant="warning" className="bn">
                      রিভিউয়ের জন্য চিহ্নিত
                    </Badge>
                  ) : null}
                </div>

                {question.question ? (
                  <p
                    className={cn("text-[16.5px] leading-relaxed", isBangla(question.question) && "bn")}
                    lang={isBangla(question.question) ? "bn" : undefined}
                  >
                    {question.question}
                  </p>
                ) : (
                  <p className="bn text-xs text-muted-foreground">এই প্রশ্নের জন্য ছবিটি দেখুন।</p>
                )}

                {question.images.map((image) => (
                  <img
                    key={image}
                    src={assetUrl(image)}
                    alt="প্রশ্নের ছবি"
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
                    <Button size="sm" variant="outline" className="bn" onClick={() => goTo(Math.max(0, draft.index - 1))} disabled={draft.index === 0}>
                      <ArrowLeftIcon className="size-3.5" />
                      আগের
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="bn"
                      onClick={() => goTo(Math.min(draft.questions.length - 1, draft.index + 1))}
                      disabled={draft.index >= draft.questions.length - 1}
                    >
                      পরের
                      <ArrowRightIcon className="size-3.5" />
                    </Button>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" className="bn" onClick={clearAnswer} disabled={selected === null}>
                      মুছুন
                    </Button>
                    <Button size="sm" variant={marked ? "warning" : "ghost"} className="bn" onClick={toggleMark}>
                      <FlagIcon className={cn("size-3.5", marked && "fill-current")} />
                      {marked ? "চিহ্ন তুলুন" : "রিভিউয়ের জন্য চিহ্নিত করুন"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <ErrorState message="এই প্রশ্নটি ডেটাসেটে নেই। পরীক্ষা জমা দিন, বা অন্য প্রশ্নে চলে যান।" />
          )}
        </div>

        <Card className="h-fit">
          <CardContent className="space-y-3.5 px-3 py-3">
            <p className="bn text-[12.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground">
              প্রশ্ন প্যালেট
            </p>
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
                    aria-label={`প্রশ্ন ${toBanglaDigits(index + 1)}-এ যান`}
                    aria-current={isCurrent ? "true" : undefined}
                    className={cn(
                      "grid h-7 place-items-center rounded text-[12.5px] font-medium tabular transition-colors",
                      isCurrent && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                      isAnswered ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent",
                      isMarked && !isAnswered && "bg-warning text-warning-foreground",
                      isMarked && isAnswered && "bg-primary text-primary-foreground ring-1 ring-warning",
                    )}
                  >
                    {toBanglaDigits(index + 1)}
                  </button>
                )
              })}
            </div>
            <div className="space-y-1 border-t pt-2 text-[12px] text-muted-foreground">
              <p className="bn flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary" /> সবুজ — উত্তর দেওয়া ({toBanglaDigits(answeredCount)})
              </p>
              <p className="bn flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-muted" /> ধূসর — বাকি ({toBanglaDigits(remainingQuestions)})
              </p>
              <p className="bn flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-warning" /> হলুদ — চিহ্নিত ({toBanglaDigits(draft.markedForReview.length)})
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="sticky bottom-14 z-30 -mx-4 border-t bg-background/95 px-4 py-2.5 backdrop-blur md:bottom-0 lg:-mx-6 lg:px-6">
        <div className="flex items-center justify-between gap-2">
          <p className="bn text-[12.5px] text-muted-foreground">
            {remainingQuestions > 0
              ? `${toBanglaDigits(remainingQuestions)}টি প্রশ্নের উত্তর বাকি`
              : "সব প্রশ্নের উত্তর দেওয়া হয়েছে"}
          </p>
          <Button className="bn" onClick={() => setConfirmOpen(true)}>
            <SendIcon className="size-3.5" />
            জমা দিন
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="bn">
              {remainingQuestions > 0
                ? `আপনি কি নিশ্চিত? ${toBanglaDigits(remainingQuestions)}টি প্রশ্নের উত্তর বাকি আছে`
                : "সব প্রশ্নের উত্তর দেওয়া হয়ে গেছে"}
            </DialogTitle>
            <DialogDescription className="bn">
              জমা দেওয়ার পর উত্তর আর বদলানো যাবে না। আপনার ফলাফল ও পূর্ণ রিভিউ সংরক্ষিত থাকবে।
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-md border bg-muted/40 py-2">
              <p className="text-base font-semibold tabular">{toBanglaDigits(answeredCount)}</p>
              <p className="bn text-[12px] text-muted-foreground">উত্তর দেওয়া</p>
            </div>
            <div className="rounded-md border bg-muted/40 py-2">
              <p className="text-base font-semibold tabular">{toBanglaDigits(remainingQuestions)}</p>
              <p className="bn text-[12px] text-muted-foreground">বাকি</p>
            </div>
            <div className="rounded-md border bg-muted/40 py-2">
              <p className="text-base font-semibold tabular">{toBanglaDigits(draft.markedForReview.length)}</p>
              <p className="bn text-[12px] text-muted-foreground">চিহ্নিত</p>
            </div>
          </div>
          {remainingQuestions > 0 ? (
            <p className="bn text-[12.5px] leading-relaxed text-warning">
              এখনো {toBanglaDigits(remainingQuestions)}টি প্রশ্নের উত্তর বাকি। অনুত্তরিত প্রশ্নে শূন্য নম্বর হয় — এজন্য নেগেটিভ কাটা হয় না।
            </p>
          ) : (
            <p className="bn text-[12.5px] leading-relaxed text-success">সব প্রশ্নের উত্তর দেওয়া হয়েছে।</p>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" className="bn" onClick={() => setConfirmOpen(false)}>
              চালিয়ে যান
            </Button>
            <Button size="sm" className="bn" disabled={submitting} onClick={() => void submit("manual")}>
              <SendIcon className="size-3.5" />
              পরীক্ষা জমা দিন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
