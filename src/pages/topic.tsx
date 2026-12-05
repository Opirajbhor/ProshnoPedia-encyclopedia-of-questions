import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  InfoIcon,
  PlayIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { Celebration } from "@/components/common/celebration"
import { PageHeader } from "@/components/common/page-header"
import { QuestionCard } from "@/components/common/question-card"
import { SimpleMarkdown } from "@/components/common/simple-markdown"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { topicKeyFor } from "@/lib/data/materials"
import { useSyllabus, useTopicMaterials, useTrackQuestions } from "@/lib/hooks/use-dataset"
import { subjectLabel } from "@/lib/subject-labels"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, Question, TopicStatus } from "@/lib/types"
import { cn, shuffle, toBanglaDigits } from "@/lib/utils"

const STATUSES: { value: TopicStatus; label: string }[] = [
  { value: "not-started", label: "বাকি" },
  { value: "learning", label: "চলছে" },
  { value: "revised", label: "রিভিশন" },
  { value: "completed", label: "সম্পন্ন" },
]

/** A topic quiz is capped and passes on the same majority rule the owner asked for. */
const QUIZ_MAX = 50
const QUIZ_PASS_PERCENT = 70

export function TopicPage() {
  const { trackId, subjectId, topicId } = useParams<{ trackId: string; subjectId: string; topicId: string }>()
  const { data, setTopicStatus, recordAnswers } = useApp()
  const syllabus = useSyllabus(trackId as ExamTrackId)
  const questions = useTrackQuestions(trackId as ExamTrackId)
  const materialsKey = trackId && subjectId && topicId ? topicKeyFor(trackId, subjectId, topicId) : null
  const materials = useTopicMaterials(materialsKey)

  const [quizQuestions, setQuizQuestions] = useState<Question[] | null>(null)
  const [quizIndex, setQuizIndex] = useState(0)
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({})
  const [quizFinished, setQuizFinished] = useState(false)

  const subject = data?.manifest.subjects.find((entry) => entry.id === subjectId)
  const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
  const label = subject ? subjectLabel(subject.id, { name: subject.name, nameBn: subject.nameBn }, trackId) : null

  const located = useMemo(() => {
    const syllabusSubject = syllabus.data?.subjects.find((entry) => entry.id === subjectId)
    for (const chapter of syllabusSubject?.chapters ?? []) {
      const topic = chapter.topics.find((entry) => entry.id === topicId)
      if (topic) return { chapter, topic }
    }
    return null
  }, [syllabus.data, subjectId, topicId])

  const progressKey = `${trackId}:${subjectId}:${topicId}`
  const status = data?.topicProgress.get(progressKey)?.status ?? "not-started"

  const subjectQuestions = useMemo(
    () => (questions.data ?? []).filter((question) => question.subject === subjectId),
    [questions.data, subjectId],
  )

  const topicTagged = useMemo(
    () => subjectQuestions.some((question) => question.topic === topicId),
    [subjectQuestions, topicId],
  )

  /*
   * Questions tagged to this topic are used when they exist. The imported datasets
   * classify by subject only, so otherwise the topic name is matched the same way
   * the question bank does. The pool is only ever the loaded rows — nothing invented.
   */
  const quizPool = useMemo(() => {
    if (!located || !topicId) return []
    const names = [located.topic.name, located.topic.nameBn].filter((value): value is string => Boolean(value))
    const strict = subjectQuestions.filter((question) => question.topic === topicId)
    const matched = names.length
      ? subjectQuestions.filter((question) =>
          names.some(
            (name) =>
              name.length >= 3 && (question.question.includes(name) || question.explanation.includes(name)),
          ),
        )
      : []
    const base = strict.length > 0 ? strict : matched.length > 0 ? matched : subjectQuestions
    return base.filter((question) => question.answer !== null && question.question.trim().length > 0)
  }, [located, subjectQuestions, topicId])

  useEffect(() => {
    setQuizQuestions(null)
    setQuizIndex(0)
    setQuizAnswers({})
    setQuizFinished(false)
  }, [topicId])

  if (!subject || !track || !subjectId || !topicId) {
    return <p className="text-sm text-muted-foreground">এই টপিকটি খুঁজে পাওয়া যায়নি।</p>
  }

  if (syllabus.status === "loading") return <LoadingState label="টপিক লোড হচ্ছে…" />
  if (syllabus.status === "error") return <ErrorState message={syllabus.error ?? "সিলেবাস পাওয়া যায়নি"} />
  if (!located) {
    return (
      <EmptyState
        icon={InfoIcon}
        title="টপিকটি খুঁজে পাওয়া যায়নি"
        description="এই ট্র্যাকের সংরক্ষিত সিলেবাসে টপিকটি নেই। বিষয় পাতায় ফিরে সিলেবাস থেকে একটি টপিক বেছে নিন।"
        action={
          <Button asChild size="sm" variant="outline" className="bn">
            <Link to={`/prep/${trackId}/${subjectId}`}>{label?.nameBn ?? subject.name} পাতায় ফিরুন</Link>
          </Button>
        }
      />
    )
  }

  const { chapter, topic } = located
  const notes = (materials.data ?? []).filter((material) => material.kind === "note")
  const links = (materials.data ?? []).filter((material) => material.kind === "link")
  const quizActive = quizQuestions !== null
  const currentQuestion = quizActive ? quizQuestions[quizIndex] : undefined
  const currentAnswer = currentQuestion ? quizAnswers[currentQuestion.id] : undefined
  const isLastQuestion = quizActive ? quizIndex + 1 >= quizQuestions.length : false
  const quizCount = Math.min(QUIZ_MAX, quizPool.length)

  function startQuiz() {
    if (quizPool.length === 0) return
    setQuizQuestions(shuffle(quizPool).slice(0, QUIZ_MAX))
    setQuizIndex(0)
    setQuizAnswers({})
    setQuizFinished(false)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  function exitQuiz() {
    setQuizQuestions(null)
    setQuizFinished(false)
  }

  function choose(optionIndex: number) {
    if (!currentQuestion) return
    setQuizAnswers((previous) => ({ ...previous, [currentQuestion.id]: optionIndex }))
    /* Answering feeds the same practice stats the practice flow writes. */
    if (currentQuestion.answer !== null) {
      void recordAnswers([{ questionId: currentQuestion.id, correct: optionIndex === currentQuestion.answer }])
    }
  }

  function advanceQuiz() {
    if (!quizQuestions) return
    if (quizIndex + 1 >= quizQuestions.length) {
      const correct = quizQuestions.filter(
        (question) => question.answer !== null && quizAnswers[question.id] === question.answer,
      ).length
      const percent = quizQuestions.length > 0 ? (correct / quizQuestions.length) * 100 : 0
      setQuizFinished(true)
      /* Passing the quiz is what marks the topic সম্পন্ন, through the existing write path. */
      if (percent >= QUIZ_PASS_PERCENT) {
        void setTopicStatus(trackId as ExamTrackId, subjectId!, topicId!, "completed")
      }
      return
    }
    setQuizIndex((value) => value + 1)
  }

  const resultCorrect = quizQuestions
    ? quizQuestions.filter((question) => question.answer !== null && quizAnswers[question.id] === question.answer).length
    : 0
  const resultTotal = quizQuestions?.length ?? 0
  const resultPercent = resultTotal > 0 ? Math.round((resultCorrect / resultTotal) * 100) : 0
  const resultPassed = resultPercent >= QUIZ_PASS_PERCENT

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24 md:pb-0">
      <PageHeader
        eyebrow={
          <span className="flex flex-wrap items-center gap-1.5">
            <Link to={`/prep/${trackId}/${subjectId}`} className="inline-flex items-center gap-1 hover:text-foreground">
              <ArrowLeftIcon className="size-3" />
              {label?.nameBn ?? label?.name ?? subject.name}
            </Link>
            <ArrowRightIcon className="size-3" />
            <span className={cn("bn normal-case tracking-normal")}>{chapter.name}</span>
          </span>
        }
        title={topic.name}
        actions={
          <>
            <Button asChild size="sm" variant="outline" className="bn hidden sm:inline-flex">
              <Link to={`/question-bank?track=${trackId}&subject=${subjectId}`}>বিষয়ের প্রশ্ন</Link>
            </Button>
            {!quizActive ? (
              <Button size="sm" className="bn hidden md:inline-flex" onClick={startQuiz} disabled={quizCount === 0}>
                <PlayIcon className="size-3.5" />
                কুইজ শুরু করুন
              </Button>
            ) : null}
          </>
        }
      />

      {quizActive && quizQuestions ? (
        quizFinished ? (
          <Celebration
            passed={resultPassed}
            percent={resultPercent}
            correct={resultCorrect}
            total={resultTotal}
            passPercent={QUIZ_PASS_PERCENT}
            onReview={exitQuiz}
            onRetry={startQuiz}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Button size="sm" variant="ghost" className="bn" onClick={exitQuiz}>
                <ArrowLeftIcon className="size-3.5" />
                পড়ায় ফিরুন
              </Button>
              <span className="text-[13.5px] tabular text-muted-foreground">
                প্রশ্ন {toBanglaDigits(quizIndex + 1)} / {toBanglaDigits(quizQuestions.length)}
              </span>
            </div>
            <Progress value={((quizIndex + 1) / quizQuestions.length) * 100} className="h-1.5" />
            {currentQuestion ? (
              <QuestionCard
                question={currentQuestion}
                index={quizIndex}
                revealed={currentAnswer !== undefined}
                selected={currentAnswer ?? null}
                onSelect={choose}
                showExplanation
              />
            ) : (
              <ErrorState message="প্রশ্নটি খুঁজে পাওয়া যায়নি।" />
            )}
            {isLastQuestion ? (
              <p className="bn text-center text-[13px] text-muted-foreground">
                এরপর ফলাফল দেখুন — পাশ করতে {toBanglaDigits(QUIZ_PASS_PERCENT)}% লাগবে।
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button onClick={advanceQuiz} disabled={currentAnswer === undefined} className="bn">
                {isLastQuestion ? "ফলাফল দেখুন" : "পরের প্রশ্ন"}
                <ArrowRightIcon className="size-3.5" />
              </Button>
            </div>
          </div>
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="bn text-[13px] font-medium text-muted-foreground">অবস্থা</span>
            <div className="flex flex-wrap gap-1">
              {STATUSES.map((option) => (
                <Button
                  key={option.value}
                  size="xs"
                  variant={status === option.value ? "default" : "outline"}
                  className="bn"
                  onClick={() => void setTopicStatus(trackId as ExamTrackId, subjectId!, topicId!, option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <BookOpenIcon className="size-3.5 text-muted-foreground" />
                পড়ার উপকরণ
              </CardTitle>
              <CardDescription className="bn">
                {notes.length > 0
                  ? `${toBanglaDigits(notes.length)}টি নোট${links.length > 0 ? ` · ${toBanglaDigits(links.length)}টি সহায়ক লিংক` : ""}`
                  : "এই টপিকের জন্য এখনো নোট লেখা হয়নি।"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {materials.status === "loading" ? (
                <p className="text-[13px] text-muted-foreground">উপকরণ লোড হচ্ছে…</p>
              ) : null}
              {materials.status === "error" ? <p className="text-[13px] text-destructive">{materials.error}</p> : null}

              {notes.map((material) => (
                <article key={material.id} className="rounded-lg border bg-card px-4 py-4">
                  <p className="bn text-[16px] font-semibold leading-snug">{material.title}</p>
                  {material.summary ? (
                    <p className="bn mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{material.summary}</p>
                  ) : null}
                  <SimpleMarkdown text={material.content} className="mt-2.5 text-[17px] leading-[1.85]" />
                  {material.sourceUrl ? (
                    <a
                      href={material.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] text-primary hover:underline"
                    >
                      সূত্র: {material.sourceName ?? "রেফারেন্স"}
                      <ExternalLinkIcon className="size-2.5" />
                    </a>
                  ) : null}
                </article>
              ))}

              {links.length > 0 ? (
                <div>
                  <p className="text-[13px] font-semibold text-muted-foreground">আরও পড়ুন</p>
                  <ul className="mt-1 divide-y">
                    {links.map((material) => (
                      <li key={material.id}>
                        <a
                          href={material.sourceUrl ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-2 py-2 text-[14px] hover:text-primary"
                        >
                          <span className="min-w-0">
                            <span className="bn block truncate">{material.title}</span>
                            {material.summary ? (
                              <span className="bn block truncate text-[12.5px] text-muted-foreground">
                                {material.summary}
                              </span>
                            ) : null}
                          </span>
                          <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {materials.status === "ready" && materials.data?.length === 0 ? (
                <div className="rounded-lg border border-dashed px-4 py-5">
                  <p className="bn text-[14.5px] font-medium">এই টপিকের জন্য এখনো কোনো উপকরণ লেখা হয়নি</p>
                  <p className="bn mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    উপকরণ টপিক অনুযায়ী যোগ করা হয় এবং থাকলে তবেই দেখা যায়। ততক্ষণ নিচের কুইজ দিয়ে নিজেকে যাচাই করুন।
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="bn text-[15.5px] font-semibold">প্রস্তুত হলে কুইজ দিয়ে যাচাই করুন</p>
                <p className="bn text-[13.5px] text-muted-foreground">
                  {quizCount > 0
                    ? `এই টপিক থেকে ${toBanglaDigits(quizCount)}টি প্রশ্ন · পাশ ${toBanglaDigits(QUIZ_PASS_PERCENT)}%`
                    : "এই টপিকের জন্য এখনো কোনো প্রশ্ন নেই।"}
                </p>
                {quizCount > 0 && !topicTagged ? (
                  <p className="bn mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                    ডেটাসেটে টপিক আলাদা করা নেই — টপিকের নাম মিলিয়ে বিষয়ের প্রশ্ন থেকে কুইজ সাজানো হয়।
                  </p>
                ) : null}
              </div>
              <Button className="bn shrink-0" size="lg" onClick={startQuiz} disabled={quizCount === 0}>
                <PlayIcon className="size-4" />
                কুইজ শুরু করুন
              </Button>
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="bn">
              {topic.name}
            </Badge>
            {status === "completed" ? (
              <Badge variant="success" className="bn">
                <CheckCircle2Icon className="size-3" strokeWidth={3} />
                সম্পন্ন
              </Badge>
            ) : null}
          </div>
        </>
      )}

      {!quizActive && quizCount > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t bg-card/95 px-4 py-2.5 backdrop-blur md:hidden">
          <Button className="bn w-full" size="lg" onClick={startQuiz}>
            <PlayIcon className="size-4" />
            কুইজ শুরু করুন
          </Button>
        </div>
      ) : null}
    </div>
  )
}
