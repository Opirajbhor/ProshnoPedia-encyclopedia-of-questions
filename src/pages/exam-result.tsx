import { ArrowLeftIcon, BarChart3Icon, RotateCcwIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { QuestionCard } from "@/components/common/question-card"
import { ResultsSummary } from "@/components/common/results-summary"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { loadQuestionsByIds } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { Question } from "@/lib/types"
import { formatDate, formatPercent } from "@/lib/utils"

export function ExamResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const { data, toggleBookmark } = useApp()
  const attempt = data?.attempts.find((entry) => entry.id === attemptId) ?? null
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<"all" | "wrong" | "unanswered">("all")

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
        if (active) setError(caught instanceof Error ? caught.message : "Could not load this exam's questions")
      })
    return () => {
      active = false
    }
  }, [attemptQuestionIds])

  const subjectNames = useMemo(
    () => new Map(data?.manifest.subjects.map((subject) => [subject.id, subject.name]) ?? []),
    [data?.manifest.subjects],
  )

  if (!attempt) {
    return (
      <EmptyState
        icon={BarChart3Icon}
        title="Result not found"
        description="This attempt is not stored on this device."
        action={
          <Button asChild size="sm">
            <Link to="/exams">Back to examinations</Link>
          </Button>
        }
      />
    )
  }

  if (attempt.status !== "submitted" || !attempt.result) {
    return (
      <EmptyState
        icon={BarChart3Icon}
        title="This exam is not submitted yet"
        description="Finish the paper to see your result."
        action={
          <Button asChild size="sm">
            <Link to={`/exams/${attempt.id}`}>Continue exam</Link>
          </Button>
        }
      />
    )
  }

  const result = attempt.result
  const pattern = data?.patterns.find((entry) => entry.id === data?.manifest.tracks.find((track) => track.id === attempt.trackId)?.patternId) ?? null

  const reviewable = (questions ?? []).filter((question) => {
    if (filter === "all") return true
    const answer = attempt.answers[question.id]
    if (filter === "wrong") return answer !== undefined && answer.selected !== null && answer.correct === false
    return answer === undefined || answer.selected === null
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title={attempt.title}
        eyebrow={`Result · ${formatDate(attempt.submittedAt)}`}
        description={`${attempt.questions.length} questions · ${attempt.config.durationMinutes} minutes · negative marking ${attempt.config.negativeMarkPerWrong} per wrong answer.`}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link to="/exams">
                <ArrowLeftIcon className="size-3.5" />
                All exams
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to={`/exams?track=${attempt.trackId}`}>
                <RotateCcwIcon className="size-3.5" />
                New attempt
              </Link>
            </Button>
          </>
        }
      />

      <ResultsSummary result={result} pattern={pattern} subjectNames={subjectNames} />

      {result.byTopic.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Topic-wise performance</CardTitle>
            <CardDescription>Only questions with a topic classification are grouped here.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {result.byTopic.map((row) => (
              <div key={row.topic} className="flex items-center justify-between text-[13.5px]">
                <span>{row.topic}</span>
                <span className="tabular text-muted-foreground">
                  {row.correct}/{row.total} · {formatPercent(row.accuracy)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Answer review</CardTitle>
          <CardDescription>
            Every question with the correct option and the explanation exactly as stored in the dataset.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={filter} onValueChange={(value) => setFilter(value as typeof filter)}>
            <TabsList>
              <TabsTrigger value="all">All ({attempt.questions.length})</TabsTrigger>
              <TabsTrigger value="wrong">Wrong ({result.incorrect})</TabsTrigger>
              <TabsTrigger value="unanswered">Unanswered ({result.unanswered})</TabsTrigger>
            </TabsList>

            <TabsContent value={filter} className="space-y-3.5">
              {!questions ? <LoadingState label="Loading answers…" /> : null}
              {error ? <ErrorState message={error} /> : null}
              {questions && reviewable.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Nothing to show in this filter.
                </p>
              ) : null}
              {reviewable.map((question, index) => {
                const answer = attempt.answers[question.id]
                return (
                  <QuestionCard
                    key={question.id}
                    question={question}
                    index={index}
                    compact
                    revealed
                    selected={answer?.selected ?? null}
                    bookmarked={data?.bookmarks.has(question.id) ?? false}
                    onToggleBookmark={() => void toggleBookmark(question.id)}
                    actions={
                      <Badge
                        variant={
                          answer?.selected === null || answer === undefined
                            ? "outline"
                            : answer.correct
                              ? "success"
                              : "destructive"
                        }
                      >
                        {answer?.selected === null || answer === undefined
                          ? "Unanswered"
                          : answer.correct
                            ? "Correct"
                            : "Wrong"}
                      </Badge>
                    }
                  />
                )
              })}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
