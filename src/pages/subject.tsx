import {
  ArrowRightIcon,
  BookMarkedIcon,
  ClipboardListIcon,
  NotebookPenIcon,
  PlayIcon,
  SearchIcon,
} from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { ProgressRing } from "@/components/common/progress-ring"
import { QuestionCard } from "@/components/common/question-card"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useSyllabus, useTrackQuestions } from "@/lib/hooks/use-dataset"
import { subjectLabel } from "@/lib/subject-labels"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, TopicStatus } from "@/lib/types"
import { cn, formatPercent, isBangla } from "@/lib/utils"

const PAGE_SIZE = 10

export function SubjectPage() {
  const { trackId, subjectId } = useParams<{ trackId: string; subjectId: string }>()
  const { data, settings, toggleBookmark } = useApp()
  const { status, data: questions, error, reload } = useTrackQuestions(trackId as ExamTrackId)
  const syllabus = useSyllabus(trackId as ExamTrackId)
  const [page, setPage] = useState(0)
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})

  const subject = data?.manifest.subjects.find((entry) => entry.id === subjectId)
  const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
  const label = subject ? subjectLabel(subject.id, { name: subject.name, nameBn: subject.nameBn }, trackId) : null

  const subjectQuestions = useMemo(
    () => (questions ?? []).filter((question) => question.subject === subjectId),
    [questions, subjectId],
  )

  const chapterData = useMemo(
    () => syllabus.data?.subjects.find((entry) => entry.id === subjectId)?.chapters ?? [],
    [syllabus.data, subjectId],
  )

  const states = useMemo(() => {
    const correct = subjectQuestions.reduce((sum, question) => sum + (data?.questionStates.get(question.id)?.correct ?? 0), 0)
    const incorrect = subjectQuestions.reduce(
      (sum, question) => sum + (data?.questionStates.get(question.id)?.incorrect ?? 0),
      0,
    )
    const practiced = subjectQuestions.filter((question) => data?.questionStates.has(question.id)).length
    return { correct, incorrect, practiced }
  }, [subjectQuestions, data?.questionStates])

  if (!subject || !track) {
    return <p className="text-sm text-muted-foreground">Subject not found in this track.</p>
  }

  const total = subjectQuestions.length
  const coverage = total > 0 ? (states.practiced / total) * 100 : 0
  const accuracy = states.correct + states.incorrect > 0 ? (states.correct / (states.correct + states.incorrect)) * 100 : 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const visible = subjectQuestions.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)

  function topicStatus(topicId: string): TopicStatus {
    const entry = data?.topicProgress.get(`${trackId}:${subjectId}:${topicId}`)
    return entry?.status ?? "not-started"
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <Link to={`/${trackId === "bcs" ? "bcs" : "ntrca"}`} className="hover:text-foreground">
              {track.name}
            </Link>
            <ArrowRightIcon className="size-3" />
            Subject
          </span>
        }
        title={label?.name ?? subject.name}
        description={label?.nameBn && isBangla(label.nameBn) ? undefined : "Questions in this subject, with syllabus tracking and notes."}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link to={`/question-bank?track=${trackId}&subject=${subjectId}`}>
                <SearchIcon className="size-3.5" />
                Browse
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to={`/practice?track=${trackId}&subject=${subjectId}`}>
                <PlayIcon className="size-3.5" />
                Practise
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to={`/exams?track=${trackId}&subject=${subjectId}`}>
                <ClipboardListIcon className="size-3.5" />
                Subject test
              </Link>
            </Button>
          </>
        }
      />

      {label?.nameBn ? <p className="bn -mt-2 text-sm text-muted-foreground">{label.nameBn}</p> : null}

      <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-card px-3.5 py-3">
        <ProgressRing value={coverage} size={64} strokeWidth={6} sublabel="covered" />
        <div className="grid flex-1 grid-cols-2 gap-3 text-[13.5px] sm:grid-cols-4">
          <div>
            <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Questions</p>
            <p className="mt-0.5 font-medium tabular">{total.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Practised</p>
            <p className="mt-0.5 font-medium tabular">
              {states.practiced.toLocaleString()} <span className="text-muted-foreground">({formatPercent(coverage)})</span>
            </p>
          </div>
          <div>
            <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Accuracy</p>
            <p className="mt-0.5 font-medium tabular">
              {states.correct + states.incorrect > 0 ? formatPercent(accuracy) : "—"}
            </p>
          </div>
          <div>
            <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Chapters</p>
            <p className="mt-0.5 font-medium tabular">{chapterData.length}</p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="syllabus">
        <TabsList>
          <TabsTrigger value="syllabus">
            <BookMarkedIcon className="size-3.5" />
            Syllabus &amp; notes
          </TabsTrigger>
          <TabsTrigger value="questions">
            <ClipboardListIcon className="size-3.5" />
            Questions
          </TabsTrigger>
        </TabsList>

        <TabsContent value="syllabus" className="space-y-3.5">
          {syllabus.status === "loading" ? <LoadingState label="Loading syllabus…" /> : null}
          {syllabus.status === "error" ? <ErrorState message={syllabus.error ?? "Syllabus not available"} /> : null}
          {syllabus.status === "ready" && chapterData.length === 0 ? (
            <EmptyState
              icon={NotebookPenIcon}
              title="No syllabus tree for this subject"
              description="The syllabus source does not define chapters for this subject. You can still practise and take subject tests."
            />
          ) : null}

          {chapterData.map((chapter) => (
            <Card key={chapter.id}>
              <CardHeader className="pb-2">
                <CardTitle className={cn("text-[14.5px]", isBangla(chapter.name) && "bn")}>{chapter.name}</CardTitle>
                <CardDescription>
                  {chapter.topics.length} topic{chapter.topics.length === 1 ? "" : "s"}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                {chapter.topics.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">
                    This chapter has no sub-topics in the syllabus source.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {chapter.topics.map((topic) => {
                      const statusValue = topicStatus(topic.id)
                      const note = data?.notes.get(topic.id)
                      return (
                        <li key={topic.id}>
                          <Link
                            to={`/prep/${trackId}/${subjectId}/${topic.id}`}
                            className="flex items-center justify-between gap-2 py-1.5 text-[14px] hover:text-primary"
                          >
                            <span className={cn("flex min-w-0 items-center gap-1.5", isBangla(topic.name) && "bn")}>
                              <span className="truncate">{topic.name}</span>
                              {note ? <NotebookPenIcon className="size-3 shrink-0 text-muted-foreground" /> : null}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              {statusValue !== "not-started" ? (
                                <Badge
                                  variant={
                                    statusValue === "completed" ? "success" : statusValue === "revised" ? "info" : "warning"
                                  }
                                >
                                  {statusValue === "completed" ? "Done" : statusValue === "revised" ? "Revised" : "Learning"}
                                </Badge>
                              ) : null}
                              <ArrowRightIcon className="size-3 text-muted-foreground" />
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="questions" className="space-y-3.5">
          {status === "loading" ? <LoadingState label={`Loading ${subject.name} questions…`} /> : null}
          {status === "error" ? <ErrorState message={error ?? "Questions not available"} onRetry={reload} /> : null}
          {status === "ready" && total === 0 ? (
            <EmptyState
              icon={SearchIcon}
              title="No questions imported for this subject"
              description="The dataset for this track has no questions in this subject yet."
            />
          ) : null}

          {visible.map((question, index) => {
            const selected = data?.questionStates.get(question.id)
            const isRevealed = revealed[question.id] ?? false
            return (
              <QuestionCard
                key={question.id}
                question={question}
                index={page * PAGE_SIZE + index}
                revealed={isRevealed}
                selected={null}
                bookmarked={data?.bookmarks.has(question.id) ?? false}
                onToggleBookmark={() => void toggleBookmark(question.id)}
                actions={
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setRevealed((current) => ({ ...current, [question.id]: !isRevealed }))}
                  >
                    {isRevealed ? "Hide answer" : "Show answer"}
                  </Button>
                }
                compact
                showExplanation={settings.showExplanationInPractice}
                className={cn(selected?.lastResult === "incorrect" && "border-warning/40")}
              />
            )
          })}

          {total > PAGE_SIZE ? (
            <div className="flex items-center justify-between text-[13px] text-muted-foreground">
              <span className="tabular">
                {page * PAGE_SIZE + 1}–{Math.min(total, (page + 1) * PAGE_SIZE)} of {total.toLocaleString()}
              </span>
              <div className="flex gap-1.5">
                <Button size="xs" variant="outline" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
                  Previous
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={page + 1 >= pageCount}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  )
}
