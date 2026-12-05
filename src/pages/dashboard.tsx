import {
  ArrowRightIcon,
  BookmarkIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  ClipboardListIcon,
  FlameIcon,
  PlayIcon,
  SearchIcon,
  TargetIcon,
  TrendingDownIcon,
  TrophyIcon,
} from "lucide-react"
import { useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { ProgressRing } from "@/components/common/progress-ring"
import { StatCard } from "@/components/common/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import {
  computeDashboardStats,
  computeSubjectPerformance,
  computeWeakSubjects,
} from "@/lib/analytics"
import { useSyllabus } from "@/lib/hooks/use-dataset"
import { useAppData } from "@/lib/state/app-context"
import { subjectLabel } from "@/lib/subject-labels"
import type { ExamTrackId } from "@/lib/types"
import { cn, formatDuration, formatPercent, formatRelative, toBanglaDigits } from "@/lib/utils"

/** The last topic the learner touched, resolved back to its subject and name. */
function ContinueLearningCard({
  trackId,
  subjectId,
  topicId,
}: {
  trackId: ExamTrackId
  subjectId: string
  topicId: string
}) {
  const data = useAppData()
  const syllabus = useSyllabus(trackId)
  const subject = data.manifest.subjects.find((entry) => entry.id === subjectId)
  const label = subject ? subjectLabel(subject.id, { name: subject.name, nameBn: subject.nameBn }, trackId) : null

  const topicName = useMemo(() => {
    const subjectEntry = syllabus.data?.subjects.find((entry) => entry.id === subjectId)
    for (const chapter of subjectEntry?.chapters ?? []) {
      const topic = chapter.topics.find((entry) => entry.id === topicId)
      if (topic) return topic.name
    }
    return null
  }, [syllabus.data, subjectId, topicId])

  const subjectName = label?.nameBn ?? label?.name ?? subject?.name ?? subjectId

  return (
    <Card className="border-primary/25 bg-primary/[0.04]">
      <CardContent className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="bn flex items-center gap-1.5 text-[13px] font-semibold text-primary">
            <TargetIcon className="size-3.5" />
            যেখানে থেমেছিলেন
          </p>
          {syllabus.status === "loading" ? (
            <Skeleton className="h-6 w-52" />
          ) : (
            <p className="bn text-[18px] font-semibold leading-snug">{topicName ?? "টপিক"}</p>
          )}
          <p className="bn text-[13.5px] text-muted-foreground">{subjectName}</p>
        </div>
        <Button asChild size="lg" className="bn w-full shrink-0 sm:w-auto">
          <Link to={`/prep/${trackId}/${subjectId}/${topicId}`}>
            <PlayIcon className="size-4" />
            পড়া চালিয়ে যান
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

/** A subject card that speaks the learning flow: syllabus progress + the next topic. */
function LearningSubjectCard({
  trackId,
  subjectId,
  name,
  nameBn,
  total,
}: {
  trackId: ExamTrackId
  subjectId: string
  name: string
  nameBn: string | null
  total: number
}) {
  const data = useAppData()
  const syllabus = useSyllabus(trackId)
  const topics = useMemo(
    () =>
      syllabus.data?.subjects
        .find((entry) => entry.id === subjectId)
        ?.chapters.flatMap((chapter) => chapter.topics) ?? [],
    [syllabus.data, subjectId],
  )
  const completed = topics.filter(
    (topic) => data.topicProgress.get(`${trackId}:${subjectId}:${topic.id}`)?.status === "completed",
  ).length
  const nextTopic = topics.find(
    (topic) => data.topicProgress.get(`${trackId}:${subjectId}:${topic.id}`)?.status !== "completed",
  )
  const percent = topics.length > 0 ? (completed / topics.length) * 100 : 0
  const to = nextTopic ? `/prep/${trackId}/${subjectId}/${nextTopic.id}` : `/prep/${trackId}/${subjectId}`
  const loading = syllabus.status === "loading"
  const allDone = topics.length > 0 && completed === topics.length

  return (
    <Link
      to={to}
      className="group flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised"
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("text-[16px] font-semibold leading-tight", nameBn && "bn")}>{nameBn ?? name}</p>
        {!loading && allDone ? (
          <Badge variant="success" className="bn shrink-0">
            <CheckCircle2Icon className="size-3" strokeWidth={3} />
            সম্পন্ন
          </Badge>
        ) : null}
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-32" />
        </div>
      ) : (
        <div className="space-y-2">
          <Progress value={percent} className="h-1.5" />
          <div className="flex items-center justify-between gap-2 text-[12.5px]">
            <span className="bn font-semibold text-foreground">{toBanglaDigits(Math.round(percent))}% শেষ</span>
            <span className="tabular text-muted-foreground">{toBanglaDigits(total.toLocaleString())} প্রশ্ন</span>
          </div>
          <p className="bn flex items-center gap-1 text-[12.5px] text-muted-foreground">
            {nextTopic ? (
              <>
                <ChevronRightIcon className="size-3.5 shrink-0 text-primary" />
                পরের টপিক: <span className="truncate font-medium text-foreground">{nextTopic.name}</span>
              </>
            ) : (
              "সব টপিক শেষ হয়েছে ✓"
            )}
          </p>
        </div>
      )}
    </Link>
  )
}

export function DashboardPage() {
  const data = useAppData()
  const { manifest, inventory, questionStates, attempts, bookmarks, topicProgress, settings } = data

  const [trackFilter, setTrackFilter] = useState<ExamTrackId | "all">(settings.activeTrack)
  const [subjectQuery, setSubjectQuery] = useState("")

  const stats = computeDashboardStats({
    manifest,
    inventory,
    questionStates: Array.from(questionStates.values()),
    attempts,
    bookmarks: Array.from(bookmarks.values()),
    topicProgress: Array.from(topicProgress.values()),
  })

  const subjectRows = useMemo(
    () =>
      computeSubjectPerformance({
        manifest,
        inventory,
        questionStates: Array.from(questionStates.values()),
      }),
    [manifest, inventory, questionStates],
  )

  const nameById = useMemo(() => new Map(manifest.subjects.map((subject) => [subject.id, subject])), [manifest.subjects])
  const inventoryById = useMemo(() => new Map(inventory.map((entry) => [entry.id, entry])), [inventory])

  const weak = computeWeakSubjects({
    manifest,
    inventory,
    questionStates: Array.from(questionStates.values()),
  })

  const recentResults = attempts.filter((attempt) => attempt.status === "submitted" && attempt.result).slice(0, 4)
  const running = attempts.find((attempt) => attempt.status === "in-progress")

  /* Where the learner stopped: the newest topic progress row, else the newest topic attempt. */
  const recentTopic = useMemo(() => {
    let best: { trackId: ExamTrackId; subjectId: string; topicId: string; at: string } | null = null
    for (const entry of topicProgress.values()) {
      if (!best || entry.updatedAt > best.at) {
        best = { trackId: entry.trackId, subjectId: entry.subjectId, topicId: entry.topicId, at: entry.updatedAt }
      }
    }
    for (const attempt of attempts) {
      if (!attempt.topic || !attempt.subject) continue
      if (!best || attempt.updatedAt > best.at) {
        best = {
          trackId: attempt.trackId,
          subjectId: attempt.subject,
          topicId: attempt.topic,
          at: attempt.updatedAt,
        }
      }
    }
    return best
  }, [topicProgress, attempts])

  const recentPractice = useMemo(
    () =>
      Array.from(questionStates.values())
        .filter((state) => state.lastSeenAt)
        .sort((a, b) => (a.lastSeenAt! < b.lastSeenAt! ? 1 : -1))
        .slice(0, 4),
    [questionStates],
  )

  const todayKey = new Date().toISOString().slice(0, 10)
  const todayWrong = useMemo(
    () =>
      Array.from(questionStates.values()).filter(
        (state) => state.lastResult === "incorrect" && state.lastSeenAt?.slice(0, 10) === todayKey,
      ),
    [questionStates, todayKey],
  )

  const visibleTracks = manifest.tracks.filter((track) => trackFilter === "all" || track.id === trackFilter)
  const needle = subjectQuery.trim().toLowerCase()

  const goalPercent = settings.dailyQuestionGoal > 0 ? (stats.todayQuestions / settings.dailyQuestionGoal) * 100 : 0
  const minutePercent =
    settings.dailyMinuteGoal > 0 ? (stats.todayMinutes / settings.dailyMinuteGoal) * 100 : 0

  function matchesQuery(row: { subject: string }): boolean {
    if (!needle) return true
    const meta = nameById.get(row.subject)
    return (
      (meta?.name ?? row.subject).toLowerCase().includes(needle) ||
      (meta?.nameBn ?? "").toLowerCase().includes(needle)
    )
  }

  const hasVisibleSubjects = visibleTracks.some((track) =>
    subjectRows.filter((row) => row.track === track.id).some(matchesQuery),
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="ড্যাশবোর্ড"
        eyebrow="প্রস্তুতির সারসংক্ষেপ"
        description="এই পাতার প্রতিটি সংখ্যা আপনার নিজের উত্তর ও পরীক্ষার হিসাব থেকে আসে — কোনো নমুনা সংখ্যা নেই।"
        actions={
          <>
            <Button asChild size="sm" variant="outline" className="bn">
              <Link to="/question-bank">
                প্রশ্নব্যাংক
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </Button>
            <Button asChild size="sm" className="bn">
              <Link to="/practice">
                <PlayIcon className="size-3.5" />
                অনুশীলন শুরু
              </Link>
            </Button>
          </>
        }
      />

      {recentTopic ? (
        <ContinueLearningCard
          trackId={recentTopic.trackId}
          subjectId={recentTopic.subjectId}
          topicId={recentTopic.topicId}
        />
      ) : (
        <Card className="border-dashed bg-card/60">
          <CardContent className="flex flex-col items-start gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="bn text-[13px] font-semibold text-primary">যেখানে থেমেছিলেন</p>
              <p className="bn text-[16px] font-semibold leading-snug">এখনো পড়া শুরু করেননি</p>
              <p className="bn text-[13.5px] text-muted-foreground">
                সিলেবাস থেকে একটি বিষয় ও টপিক বেছে নিয়ে পড়া শুরু করুন।
              </p>
            </div>
            <Button asChild size="lg" className="bn w-full shrink-0 sm:w-auto">
              <Link to="/bcs">
                <PlayIcon className="size-4" />
                পড়া শুরু করুন
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="অনুশীলিত প্রশ্ন"
          value={toBanglaDigits(stats.practicedQuestions.toLocaleString())}
          hint={`মোট ${toBanglaDigits(stats.totalQuestions.toLocaleString())} প্রশ্নের মধ্যে`}
          icon={TargetIcon}
        />
        <StatCard
          label="সামগ্রিক সঠিকতা"
          value={stats.correct + stats.incorrect > 0 ? toBanglaDigits(formatPercent(stats.accuracy)) : "এখনো শুরু হয়নি"}
          hint={`${toBanglaDigits(stats.correct)} সঠিক · ${toBanglaDigits(stats.incorrect)} ভুল`}
          icon={CheckCircle2Icon}
          tone={stats.accuracy >= 60 ? "success" : stats.accuracy > 0 ? "warning" : "default"}
        />
        <StatCard
          label="মক পরীক্ষা"
          value={`${toBanglaDigits(stats.examsTaken)}টি`}
          hint={stats.examsTaken > 0 ? `গড় স্কোর ${toBanglaDigits(formatPercent(stats.averageExamPercentage))}` : "এখনো শুরু হয়নি"}
          icon={ClipboardListIcon}
        />
        <StatCard
          label="পড়ার ধারাবাহিকতা"
          value={`${toBanglaDigits(stats.studyDays)} দিন`}
          hint={`আজ ${toBanglaDigits(stats.todayQuestions)}টি প্রশ্ন`}
          icon={FlameIcon}
        />
      </div>

      <section className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="bn text-[18.5px] font-semibold tracking-tight">বিষয় বেছে নিয়ে শিখুন</h2>
            <p className="bn mt-0.5 text-[14px] text-muted-foreground">
              প্রতিটি বিষয়ে কতটুকু শেষ হয়েছে আর পরের টপিক কোনটি — এক নজরে দেখুন।
            </p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={subjectQuery}
              onChange={(event) => setSubjectQuery(event.target.value)}
              placeholder="বিষয় খুঁজুন…"
              aria-label="বিষয় খুঁজুন"
              className="bn h-9 pl-9"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTrackFilter("all")}
            className={cn(
              "bn h-9 rounded-full border px-3.5 text-[14px] font-medium transition-colors",
              trackFilter === "all"
                ? "border-transparent bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            সব ট্র্যাক
          </button>
          {manifest.tracks.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => setTrackFilter(track.id)}
              className={cn(
                "bn h-9 rounded-full border px-3.5 text-[14px] font-medium transition-colors",
                trackFilter === track.id
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {track.nameBn}
            </button>
          ))}
        </div>

        {visibleTracks.map((track) => {
          const rows = subjectRows
            .filter((row) => row.track === track.id)
            .filter(matchesQuery)
            .sort((a, b) => a.subject.localeCompare(b.subject))

          if (rows.length === 0) return null

          return (
            <div key={track.id} className="space-y-3.5">
              {trackFilter === "all" ? (
                <div className="flex items-center gap-2 pt-1">
                  <h3 className="bn text-[14.5px] font-semibold">{track.nameBn}</h3>
                  <span className="bn text-[12.5px] tabular text-muted-foreground">
                    {toBanglaDigits(rows.length)} বিষয় · {toBanglaDigits(track.questionCount.toLocaleString())} প্রশ্ন
                  </span>
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map((row) => (
                  <LearningSubjectCard
                    key={`${row.track}:${row.subject}`}
                    trackId={row.track}
                    subjectId={row.subject}
                    name={nameById.get(row.subject)?.name ?? row.subject}
                    nameBn={nameById.get(row.subject)?.nameBn ?? null}
                    total={row.total}
                  />
                ))}
              </div>
            </div>
          )
        })}

        {!hasVisibleSubjects ? (
          <p className="bn rounded-xl border bg-card px-4 py-6 text-center text-[14px] text-muted-foreground">
            এই নামে কোনো বিষয় পাওয়া যায়নি।
          </p>
        ) : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="bn">আজকের লক্ষ্য</CardTitle>
            <CardDescription className="bn">সেটিংসে ঠিক করা দৈনিক লক্ষ্য।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-5">
              <ProgressRing
                value={goalPercent}
                size={88}
                strokeWidth={7}
                label={`${toBanglaDigits(Math.round(Math.min(100, goalPercent)))}%`}
                sublabel="প্রশ্ন"
              />
              <ProgressRing
                value={minutePercent}
                size={88}
                strokeWidth={7}
                label={`${toBanglaDigits(Math.round(Math.min(100, minutePercent)))}%`}
                sublabel="মিনিট"
              />
            </div>
            <div className="space-y-1 text-[13px]">
              <p className="bn flex items-center justify-between">
                <span className="text-muted-foreground">প্রশ্ন</span>
                <span className="tabular">
                  {toBanglaDigits(stats.todayQuestions)} / {toBanglaDigits(settings.dailyQuestionGoal)}
                </span>
              </p>
              <p className="bn flex items-center justify-between">
                <span className="text-muted-foreground">সময়</span>
                <span className="tabular">
                  {toBanglaDigits(stats.todayMinutes)} / {toBanglaDigits(settings.dailyMinuteGoal)} মিনিট
                </span>
              </p>
            </div>
            <div className="bn rounded-lg border bg-muted/40 px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
              {running ? (
                <span>
                  একটি পরীক্ষা চলছে।{" "}
                  <Link to={`/exams/${running.id}`} className="font-medium text-primary hover:underline">
                    {running.title} চালিয়ে যান
                  </Link>
                </span>
              ) : (
                <span>
                  {stats.todayQuestions === 0
                    ? "আজ এখনো কোনো প্রশ্নের উত্তর দেননি — ছোট একটা সেট দিয়ে শুরু করুন।"
                    : `আজ ${toBanglaDigits(stats.todayQuestions)}টি প্রশ্নের উত্তর দিয়েছেন এবং পড়ায় ${formatDuration(stats.todayMinutes * 60)} সময় দিয়েছেন।`}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="bn">সাম্প্রতিক অনুশীলন</CardTitle>
            <CardDescription className="bn">আপনি সবচেয়ে সম্প্রতি যেসব প্রশ্নের উত্তর দিয়েছেন।</CardDescription>
          </CardHeader>
          <CardContent>
            {recentPractice.length === 0 ? (
              <div className="space-y-3 py-3">
                <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
                  এখনো কোনো প্রশ্নের উত্তর দেননি। একটি বিষয় বেছে অনুশীলন শুরু করুন।
                </p>
                <Button asChild size="sm" className="bn">
                  <Link to="/practice">
                    <PlayIcon className="size-3.5" />
                    অনুশীলন শুরু করুন
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {recentPractice.map((state) => {
                  const entry = inventoryById.get(state.questionId)
                  const meta = entry ? nameById.get(entry.subject) : undefined
                  return (
                    <li key={state.questionId}>
                      <Link
                        to={entry ? `/question-bank?track=${entry.track}&subject=${entry.subject}` : "/question-bank"}
                        className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-[13.5px] hover:bg-accent/50"
                      >
                        <span className="bn flex min-w-0 items-center gap-1.5">
                          <TargetIcon className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{meta?.nameBn ?? meta?.name ?? entry?.subject ?? "প্রশ্ন"}</span>
                        </span>
                        <span className="shrink-0 text-[12.5px] text-muted-foreground">
                          {formatRelative(state.lastSeenAt)}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="bn">আজকের ভুলগুলো</CardTitle>
            <CardDescription className="bn">আজ যেসব প্রশ্নে ভুল হয়েছে — আবার দেখে নিন।</CardDescription>
          </CardHeader>
          <CardContent>
            {todayWrong.length === 0 ? (
              <div className="space-y-3 py-3">
                <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
                  আজ এখনো কোনো ভুল নেই। অনুশীলন করলে ভুলগুলো এখানে জমা হবে।
                </p>
                <Button asChild size="sm" className="bn">
                  <Link to="/practice">
                    <PlayIcon className="size-3.5" />
                    আজ অনুশীলন করুন
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <ul className="space-y-2.5">
                  {todayWrong.slice(0, 5).map((state) => {
                    const entry = inventoryById.get(state.questionId)
                    const meta = entry ? nameById.get(entry.subject) : undefined
                    return (
                      <li key={state.questionId}>
                        <Link
                          to={entry ? `/question-bank?track=${entry.track}&subject=${entry.subject}` : "/question-bank"}
                          className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-[13.5px] hover:bg-accent/50"
                        >
                          <span className="bn flex min-w-0 items-center gap-1.5">
                            <TrendingDownIcon className="size-3.5 shrink-0 text-warning" />
                            <span className="truncate">{meta?.nameBn ?? meta?.name ?? entry?.subject ?? "প্রশ্ন"}</span>
                          </span>
                          <span className="shrink-0 tabular text-muted-foreground">
                            {toBanglaDigits(state.incorrect)} বার
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
                <Button asChild size="xs" variant="ghost" className="bn">
                  <Link to="/revision">রিভিশনে যান</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="bn">সাম্প্রতিক ফলাফল</CardTitle>
              <CardDescription className="bn">শেষ জমা দেওয়া পরীক্ষাগুলো।</CardDescription>
            </div>
            <Button asChild size="xs" variant="ghost" className="bn">
              <Link to="/performance">সব</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentResults.length === 0 ? (
              <div className="space-y-3 py-3">
                <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
                  এখনো কোনো পরীক্ষা দেওয়া হয়নি। একটি মক পরীক্ষা সাজিয়ে শুরু করুন।
                </p>
                <Button asChild size="sm" className="bn">
                  <Link to="/exams">
                    <ClipboardListIcon className="size-3.5" />
                    মক পরীক্ষা দিন
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {recentResults.map((attempt) => (
                  <li key={attempt.id}>
                    <Link
                      to={`/exams/${attempt.id}/result`}
                      className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-[13.5px] hover:bg-accent/50"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <TrophyIcon className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{attempt.title}</span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 tabular font-medium",
                          (attempt.result?.percentage ?? 0) >= 60 ? "text-success" : "text-warning",
                        )}
                      >
                        {toBanglaDigits(formatPercent(attempt.result?.percentage ?? 0))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="bn">দুর্বল জায়গা</CardTitle>
            <CardDescription className="bn">৫টির বেশি উত্তর দেওয়ার পর যেসব বিষয়ে সঠিকতা ৬০% এর নিচে।</CardDescription>
          </CardHeader>
          <CardContent>
            {weak.length === 0 ? (
              <div className="space-y-3 py-3">
                <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
                  {stats.correct + stats.incorrect < 5
                    ? "এখনো যথেষ্ট প্রশ্নের উত্তর দেওয়া হয়নি। কোনো বিষয়ে অন্তত পাঁচটি উত্তর দিলে দুর্বল জায়গা এখানে দেখা যাবে।"
                    : "এখন ৬০% থ্রেশহোল্ডের নিচে কোনো বিষয় নেই।"}
                </p>
                <Button asChild size="sm" className="bn">
                  <Link to="/practice">
                    <PlayIcon className="size-3.5" />
                    অনুশীলন শুরু করুন
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {weak.map((area) => (
                  <li key={area.subject}>
                    <Link
                      to={`/question-bank?subject=${area.subject}`}
                      className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-[13.5px] hover:bg-accent/50"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <TrendingDownIcon className="size-3.5 shrink-0 text-warning" />
                        <span className="bn truncate">{nameById.get(area.subject)?.nameBn ?? area.subjectName}</span>
                      </span>
                      <span className="shrink-0 tabular text-muted-foreground">
                        {toBanglaDigits(formatPercent(area.accuracy))} · {toBanglaDigits(area.attempted)} টি
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="bn">শেখা চালিয়ে যান</CardTitle>
            <CardDescription className="bn">সংরক্ষিত প্রশ্ন ও রিভিশন এক জায়গায়।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {running ? (
              <Link
                to={`/exams/${running.id}`}
                className="flex items-center gap-2.5 rounded-lg border border-primary/30 bg-primary/[0.05] px-4 py-3"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <PlayIcon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{running.title}</span>
                  <span className="block text-[12.5px] text-muted-foreground">{formatRelative(running.updatedAt)}</span>
                </span>
              </Link>
            ) : null}

            {!running && recentPractice.length === 0 ? (
              <EmptyState
                className="border-0 bg-transparent py-4"
                icon={PlayIcon}
                title="এখনো কিছু শুরু হয়নি"
                description="বাংলা বিষয়ের ২০ প্রশ্নের একটি সেট দিয়ে শুরু করুন।"
                action={
                  <Button asChild size="sm" className="bn">
                    <Link to="/practice">অনুশীলন শুরু</Link>
                  </Button>
                }
              />
            ) : null}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button asChild size="sm" variant="outline" className="bn">
                <Link to="/revision">রিভিশন</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="bn">
                <Link to="/bookmarks">
                  <BookmarkIcon className="size-3.5" />
                  {toBanglaDigits(stats.bookmarks)} সংরক্ষিত
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
