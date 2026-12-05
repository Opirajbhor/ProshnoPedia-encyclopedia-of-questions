import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, RotateCcwIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { ProgressRing } from "@/components/common/progress-ring"
import { QuestionCard } from "@/components/common/question-card"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { idbDelete, idbGet, idbPut, STORES } from "@/lib/db/idb"
import { loadQuestionsByIds } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { Question } from "@/lib/types"
import type { PracticeSession } from "@/pages/practice"

const PRACTICE_KEY = "practice:current"

export function PracticeSessionPage() {
  const { data, toggleBookmark, recordAnswers, settings } = useApp()
  const navigate = useNavigate()
  const [session, setSession] = useState<PracticeSession | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">("loading")
  const [error, setError] = useState<string | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const stored = await idbGet<{ id: string; value: PracticeSession }>(STORES.kv, PRACTICE_KEY)
        if (!active) return
        if (!stored?.value || stored.value.questionIds.length === 0) {
          setStatus("empty")
          return
        }
        if (!data) {
          setStatus("empty")
          return
        }
        /* Resolve exactly the questions this session stored — never the whole track. */
        const resolved = await loadQuestionsByIds(stored.value.questionIds)
        if (!active) return
        const byId = new Map(resolved.map((question) => [question.id, question]))
        const ordered = stored.value.questionIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q))
        if (ordered.length === 0) {
          setStatus("empty")
          return
        }
        setQuestions(ordered)
        setSession(stored.value)
        setStatus("ready")
      } catch (caught) {
        if (!active) return
        setError(caught instanceof Error ? caught.message : "Could not restore the practice session")
        setStatus("error")
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [data])

  const current = session ? questions[session.index] : undefined
  const answered = session && current ? session.answers[current.id] : undefined
  const revealed = answered !== undefined

  const stats = useMemo(() => {
    if (!session) return { correct: 0, wrong: 0, done: 0 }
    let correct = 0
    let wrong = 0
    for (const [questionId, choice] of Object.entries(session.answers)) {
      const question = questions.find((entry) => entry.id === questionId)
      if (!question) continue
      if (question.answer === null) continue
      if (choice === question.answer) correct += 1
      else wrong += 1
    }
    return { correct, wrong, done: Object.keys(session.answers).length }
  }, [session, questions])

  async function persist(next: PracticeSession) {
    setSession(next)
    await idbPut(STORES.kv, { id: PRACTICE_KEY, value: next })
  }

  async function choose(optionIndex: number) {
    if (!session || !current || revealed) return
    const next: PracticeSession = {
      ...session,
      answers: { ...session.answers, [current.id]: optionIndex },
      updatedAt: new Date().toISOString(),
    }
    await persist(next)
    if (current.answer !== null) {
      await recordAnswers([{ questionId: current.id, correct: optionIndex === current.answer }])
    }
  }

  async function next() {
    if (!session) return
    if (session.index + 1 >= session.questionIds.length) {
      setFinished(true)
      await idbDelete(STORES.kv, PRACTICE_KEY)
      return
    }
    await persist({ ...session, index: session.index + 1, updatedAt: new Date().toISOString() })
  }

  async function previous() {
    if (!session || session.index === 0) return
    await persist({ ...session, index: session.index - 1, updatedAt: new Date().toISOString() })
  }

  async function restartWithMistakes() {
    if (!session) return
    const wrongIds = Object.entries(session.answers)
      .filter(([questionId, choice]) => {
        const question = questions.find((entry) => entry.id === questionId)
        return question && question.answer !== null && choice !== question.answer
      })
      .map(([questionId]) => questionId)
    if (wrongIds.length === 0) return
    const next: PracticeSession = {
      ...session,
      id: `${session.id}-retry`,
      questionIds: wrongIds,
      index: 0,
      answers: {},
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await idbPut(STORES.kv, { id: PRACTICE_KEY, value: next })
    setQuestions(questions.filter((question) => wrongIds.includes(question.id)))
    setSession(next)
    setFinished(false)
  }

  if (status === "loading") return <LoadingState label="Restoring practice session…" />
  if (status === "error") return <ErrorState message={error ?? "Practice session error"} />
  if (status === "empty" || !session) {
    return (
      <div className="space-y-4">
        <PageHeader title="Practice" />
        <EmptyState
          icon={RotateCcwIcon}
          title="No practice session in progress"
          description="Set up a new practice run to start answering questions."
          action={
            <Button asChild size="sm">
              <Link to="/practice">Set up practice</Link>
            </Button>
          }
        />
      </div>
    )
  }

  if (finished) {
    const accuracy = stats.correct + stats.wrong > 0 ? (stats.correct / (stats.correct + stats.wrong)) * 100 : 0
    return (
      <div className="space-y-4">
        <PageHeader
          title="Practice complete"
          eyebrow={`${session.questionIds.length} questions`}
          description="These answers are now part of your accuracy and revision history."
          actions={
            <Button size="sm" onClick={() => navigate("/practice")} variant="outline">
              New practice
            </Button>
          }
        />

        <div className="flex flex-wrap items-center gap-5 rounded-lg border bg-card px-4 py-4">
          <ProgressRing value={accuracy} size={88} strokeWidth={7} sublabel="accuracy" />
          <div className="grid flex-1 grid-cols-2 gap-3 text-[13.5px] sm:grid-cols-4">
            <div>
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Answered</p>
              <p className="mt-0.5 font-medium tabular">
                {stats.done} / {session.questionIds.length}
              </p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Correct</p>
              <p className="mt-0.5 font-medium tabular text-success">{stats.correct}</p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Wrong</p>
              <p className="mt-0.5 font-medium tabular text-destructive">{stats.wrong}</p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Skipped</p>
              <p className="mt-0.5 font-medium tabular">{session.questionIds.length - stats.done}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {stats.wrong > 0 ? (
            <Button size="sm" onClick={() => void restartWithMistakes()}>
              <RotateCcwIcon className="size-3.5" />
              Practise the {stats.wrong} mistakes
            </Button>
          ) : null}
          <Button asChild size="sm" variant="outline">
            <Link to="/revision">Open revision</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link to="/">Back to dashboard</Link>
          </Button>
        </div>

        <div className="space-y-3.5">
          <h2 className="text-sm font-semibold">Review</h2>
          {questions
            .filter((question) => session.answers[question.id] !== undefined)
            .map((question, index) => (
              <QuestionCard
                key={question.id}
                question={question}
                index={index}
                compact
                revealed
                selected={session.answers[question.id]}
                bookmarked={data?.bookmarks.has(question.id) ?? false}
                onToggleBookmark={() => void toggleBookmark(question.id)}
                showExplanation={settings.showExplanationInPractice}
              />
            ))}
        </div>
      </div>
    )
  }

  if (!current) return <ErrorState message="This practice question is not available in the dataset." />

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button size="icon-sm" variant="outline" onClick={() => void previous()} disabled={session.index === 0} aria-label="Previous question">
            <ArrowLeftIcon className="size-3.5" />
          </Button>
          <Button
            size="icon-sm"
            variant="outline"
            onClick={() => void next()}
            aria-label="Next question"
          >
            <ArrowRightIcon className="size-3.5" />
          </Button>
          <span className="text-[13.5px] tabular text-muted-foreground">
            Question {session.index + 1} of {session.questionIds.length}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[13px] tabular">
          <Badge variant="success">
            <CheckIcon className="size-3" />
            {stats.correct}
          </Badge>
          <Badge variant="destructive">
            <XIcon className="size-3" />
            {stats.wrong}
          </Badge>
          <Button size="xs" variant="ghost" onClick={() => navigate("/practice")}>
            End session
          </Button>
        </div>
      </div>

      <Progress value={((session.index + 1) / session.questionIds.length) * 100} className="h-1" />

      <QuestionCard
        key={current.id}
        question={current}
        index={session.index}
        revealed={revealed}
        selected={answered ?? null}
        onSelect={(option) => void choose(option)}
        bookmarked={data?.bookmarks.has(current.id) ?? false}
        onToggleBookmark={() => void toggleBookmark(current.id)}
        showExplanation={settings.showExplanationInPractice}
        actions={
          answered !== undefined ? (
            <Badge variant={answered === current.answer ? "success" : "destructive"}>
              {answered === current.answer ? "Correct" : "Incorrect"}
            </Badge>
          ) : null
        }
      />

      <div className="flex items-center justify-between">
        <Button size="sm" variant="ghost" onClick={() => void next()} disabled={revealed}>
          Skip
        </Button>
        <Button size="sm" onClick={() => void next()} disabled={!revealed}>
          {session.index + 1 >= session.questionIds.length ? "Finish" : "Next question"}
          <ArrowRightIcon className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}
