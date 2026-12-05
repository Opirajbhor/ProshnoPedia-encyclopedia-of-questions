import {
  ArrowRightIcon,
  BookMarkedIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleIcon,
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
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useSyllabus, useTrackQuestions } from "@/lib/hooks/use-dataset"
import { subjectLabel } from "@/lib/subject-labels"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, Question, TopicStatus } from "@/lib/types"
import { cn, formatPercent, isBangla, toBanglaDigits } from "@/lib/utils"

const PAGE_SIZE = 10

/** Topics whose questions the datasets do not tag are matched by name, as the question bank does. */
function matchesTopic(question: Question, topicId: string, names: string[]): boolean {
  if (question.topic === topicId) return true
  return names.some(
    (name) => name.length >= 3 && (question.question.includes(name) || question.explanation.includes(name)),
  )
}

function StatusMark({ status }: { status: TopicStatus }) {
  if (status === "completed") {
    return <CheckCircle2Icon className="size-5 shrink-0 text-success" strokeWidth={2.5} aria-label="সম্পন্ন" />
  }
  if (status === "learning" || status === "revised") {
    return <PlayIcon className="size-5 shrink-0 text-warning" strokeWidth={2.5} aria-label="চলছে" />
  }
  return <CircleIcon className="size-5 shrink-0 text-muted-foreground" aria-label="বাকি" />
}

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

  const topicCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const chapter of chapterData) {
      for (const topic of chapter.topics) {
        const names = [topic.name, topic.nameBn].filter((value): value is string => Boolean(value))
        map.set(topic.id, subjectQuestions.filter((question) => matchesTopic(question, topic.id, names)).length)
      }
    }
    return map
  }, [chapterData, subjectQuestions])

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
    return <p className="text-sm text-muted-foreground">এই ট্র্যাকে বিষয়টি খুঁজে পাওয়া যায়নি।</p>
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
              {track.nameBn ?? track.name}
            </Link>
            <ArrowRightIcon className="size-3" />
            <span className="bn">বিষয়</span>
          </span>
        }
        title={label?.nameBn ?? label?.name ?? subject.name}
        description={label?.nameBn ? label.name : undefined}
        actions={
          <>
            <Button asChild size="sm" variant="outline" className="bn">
              <Link to={`/question-bank?track=${trackId}&subject=${subjectId}`}>
                <SearchIcon className="size-3.5" />
                প্রশ্ন ব্যাংক
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="bn">
              <Link to={`/practice?track=${trackId}&subject=${subjectId}`}>
                <PlayIcon className="size-3.5" />
                অনুশীলন
              </Link>
            </Button>
            <Button asChild size="sm" className="bn">
              <Link to={`/exams?track=${trackId}&subject=${subjectId}`}>
                <ClipboardListIcon className="size-3.5" />
                বিষয় পরীক্ষা
              </Link>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card px-4 py-3.5">
        <ProgressRing
          value={coverage}
          size={64}
          strokeWidth={6}
          label={`${toBanglaDigits(Math.round(coverage))}%`}
          sublabel="কভারেজ"
        />
        <div className="grid flex-1 grid-cols-2 gap-3 text-[13.5px] sm:grid-cols-4">
          <div>
            <p className="bn text-[12.5px] text-muted-foreground">মোট প্রশ্ন</p>
            <p className="mt-0.5 font-medium tabular">{toBanglaDigits(total.toLocaleString())}</p>
          </div>
          <div>
            <p className="bn text-[12.5px] text-muted-foreground">অনুশীলিত</p>
            <p className="mt-0.5 font-medium tabular">
              {toBanglaDigits(states.practiced.toLocaleString())}{" "}
              <span className="text-muted-foreground">({toBanglaDigits(formatPercent(coverage))})</span>
            </p>
          </div>
          <div>
            <p className="bn text-[12.5px] text-muted-foreground">সঠিকতা</p>
            <p className="mt-0.5 font-medium tabular">
              {states.correct + states.incorrect > 0 ? toBanglaDigits(formatPercent(accuracy)) : "এখনো শুরু হয়নি"}
            </p>
          </div>
          <div>
            <p className="bn text-[12.5px] text-muted-foreground">অধ্যায়</p>
            <p className="mt-0.5 font-medium tabular">{toBanglaDigits(chapterData.length)}</p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="syllabus">
        <TabsList>
          <TabsTrigger value="syllabus" className="bn">
            <BookMarkedIcon className="size-3.5" />
            সিলেবাস ও নোট
          </TabsTrigger>
          <TabsTrigger value="questions" className="bn">
            <ClipboardListIcon className="size-3.5" />
            প্রশ্ন
          </TabsTrigger>
        </TabsList>

        <TabsContent value="syllabus" className="space-y-4">
          {syllabus.status === "loading" ? <LoadingState label="সিলেবাস লোড হচ্ছে…" /> : null}
          {syllabus.status === "error" ? <ErrorState message={syllabus.error ?? "সিলেবাস পাওয়া যায়নি"} /> : null}
          {syllabus.status === "ready" && chapterData.length === 0 ? (
            <EmptyState
              icon={NotebookPenIcon}
              title="এই বিষয়ের জন্য সিলেবাস নেই"
              description="উৎস সিলেবাসে এই বিষয়ের কোনো অধ্যায় নেই। তবুও আপনি প্রশ্ন অনুশীলন ও বিষয় পরীক্ষা দিতে পারেন।"
            />
          ) : null}

          {chapterData.map((chapter, chapterIndex) => {
            const doneTopics = chapter.topics.filter((topic) => topicStatus(topic.id) === "completed").length
            const chapterPercent = chapter.topics.length > 0 ? (doneTopics / chapter.topics.length) * 100 : 0
            return (
              <Card key={chapter.id}>
                <div className="space-y-2 px-4 pt-4">
                  <p className="bn text-[15.5px] font-semibold leading-snug">
                    অধ্যায় {toBanglaDigits(chapterIndex + 1)} · {toBanglaDigits(doneTopics)}/
                    {toBanglaDigits(chapter.topics.length)} টপিক শেষ
                  </p>
                  {chapter.name ? (
                    <p className={cn("text-[12.5px] text-muted-foreground", isBangla(chapter.name) && "bn")}>
                      {chapter.name}
                    </p>
                  ) : null}
                  <Progress value={chapterPercent} className="h-1.5" />
                </div>
                <CardContent className="pt-3.5">
                  {chapter.topics.length === 0 ? (
                    <p className="bn text-[13px] text-muted-foreground">এই অধ্যায়ে কোনো টপিক নেই।</p>
                  ) : (
                    <ul className="space-y-2">
                      {chapter.topics.map((topic) => {
                        const statusValue = topicStatus(topic.id)
                        const note = data?.notes.get(topic.id)
                        const count = topicCounts.get(topic.id) ?? 0
                        return (
                          <li key={topic.id}>
                            <Link
                              to={`/prep/${trackId}/${subjectId}/${topic.id}`}
                              className="flex items-center gap-3 rounded-lg border bg-card px-3.5 py-3 transition-colors hover:border-primary/40 hover:bg-accent/40"
                            >
                              <StatusMark status={statusValue} />
                              <span className="min-w-0 flex-1">
                                <span className="bn flex items-center gap-1.5 text-[15px] font-medium leading-tight">
                                  <span className="truncate">{topic.name}</span>
                                  {note ? <NotebookPenIcon className="size-3.5 shrink-0 text-muted-foreground" /> : null}
                                </span>
                                <span className="bn mt-0.5 block text-[12.5px] text-muted-foreground">
                                  {toBanglaDigits(count)} প্রশ্ন
                                </span>
                              </span>
                              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </TabsContent>

        <TabsContent value="questions" className="space-y-3.5">
          {status === "loading" ? <LoadingState label={`${subject.name} প্রশ্ন লোড হচ্ছে…`} /> : null}
          {status === "error" ? <ErrorState message={error ?? "প্রশ্ন পাওয়া যায়নি"} onRetry={reload} /> : null}
          {status === "ready" && total === 0 ? (
            <EmptyState
              icon={SearchIcon}
              title="এই বিষয়ের কোনো প্রশ্ন নেই"
              description="এই ট্র্যাকের ডেটাসেটে এই বিষয়ে এখনো কোনো প্রশ্ন আমদানি হয়নি।"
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
                    className="bn"
                    onClick={() => setRevealed((current) => ({ ...current, [question.id]: !isRevealed }))}
                  >
                    {isRevealed ? "উত্তর লুকান" : "উত্তর দেখুন"}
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
                {toBanglaDigits(page * PAGE_SIZE + 1)}–{toBanglaDigits(Math.min(total, (page + 1) * PAGE_SIZE))} /{" "}
                {toBanglaDigits(total.toLocaleString())}
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="xs"
                  variant="outline"
                  className="bn"
                  disabled={page === 0}
                  onClick={() => setPage((value) => value - 1)}
                >
                  পূর্ববর্তী
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  className="bn"
                  disabled={page + 1 >= pageCount}
                  onClick={() => setPage((value) => value + 1)}
                >
                  পরবর্তী
                </Button>
              </div>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>

      {data?.topicProgress.size ? (
        <p className="bn text-[12.5px] text-muted-foreground">
          <Badge variant="outline" className="bn mr-1.5">
            {toBanglaDigits(data.topicProgress.size)} টপিক আপডেট
          </Badge>
          তোমার শেখার অগ্রগতি এখানে সংরক্ষিত থাকে।
        </p>
      ) : null}
    </div>
  )
}
