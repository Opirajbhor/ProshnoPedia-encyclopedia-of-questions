import {
  ArrowRightIcon,
  BookmarkIcon,
  CheckCircle2Icon,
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
import { SubjectCard } from "@/components/common/subject-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { computeDashboardStats, computeSubjectPerformance, computeTrackProgress, computeWeakSubjects } from "@/lib/analytics"
import { useAppData } from "@/lib/state/app-context"
import type { ExamTrackId } from "@/lib/types"
import { cn, formatDuration, formatPercent, formatRelative } from "@/lib/utils"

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

  const trackProgress = computeTrackProgress({
    manifest,
    inventory,
    questionStates: Array.from(questionStates.values()),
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

  const visibleTracks = manifest.tracks.filter((track) => trackFilter === "all" || track.id === trackFilter)
  const needle = subjectQuery.trim().toLowerCase()

  const bcs = trackProgress.filter((row) => row.trackId === "bcs")
  const ntrca = trackProgress.filter((row) => row.trackId !== "bcs")

  const bcsSummary = {
    practiced: bcs.reduce((sum, row) => sum + row.practiced, 0),
    total: bcs.reduce((sum, row) => sum + row.total, 0),
    correct: bcs.reduce((sum, row) => sum + row.correct, 0),
    incorrect: bcs.reduce((sum, row) => sum + row.incorrect, 0),
  }
  const ntrcaSummary = {
    practiced: ntrca.reduce((sum, row) => sum + row.practiced, 0),
    total: ntrca.reduce((sum, row) => sum + row.total, 0),
    correct: ntrca.reduce((sum, row) => sum + row.correct, 0),
    incorrect: ntrca.reduce((sum, row) => sum + row.incorrect, 0),
  }

  const weak = computeWeakSubjects({
    manifest,
    inventory,
    questionStates: Array.from(questionStates.values()),
  })

  const recentResults = attempts.filter((attempt) => attempt.status === "submitted" && attempt.result).slice(0, 4)
  const running = attempts.find((attempt) => attempt.status === "in-progress")

  const lastPracticed = Array.from(questionStates.values())
    .filter((state) => state.lastSeenAt)
    .sort((a, b) => (a.lastSeenAt! < b.lastSeenAt! ? 1 : -1))[0]
  const lastEntry = lastPracticed ? inventory.find((entry) => entry.id === lastPracticed.questionId) : undefined
  const lastSubject = lastEntry ? nameById.get(lastEntry.subject) : undefined

  const goalPercent = settings.dailyQuestionGoal > 0 ? (stats.todayQuestions / settings.dailyQuestionGoal) * 100 : 0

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="অনুশীলিত প্রশ্ন"
          value={stats.practicedQuestions.toLocaleString()}
          hint={`মোট ${stats.totalQuestions.toLocaleString()} প্রশ্নের মধ্যে`}
          icon={TargetIcon}
        />
        <StatCard
          label="সামগ্রিক সঠিকতা"
          value={stats.correct + stats.incorrect > 0 ? formatPercent(stats.accuracy) : "—"}
          hint={`${stats.correct} সঠিক · ${stats.incorrect} ভুল`}
          icon={CheckCircle2Icon}
          tone={stats.accuracy >= 60 ? "success" : stats.accuracy > 0 ? "warning" : "default"}
        />
        <StatCard
          label="পরীক্ষা দেওয়া হয়েছে"
          value={stats.examsTaken}
          hint={stats.examsTaken > 0 ? `গড় স্কোর ${formatPercent(stats.averageExamPercentage)}` : "এখনো কোনো পরীক্ষা দেননি"}
          icon={ClipboardListIcon}
        />
        <StatCard
          label="পড়ার ধারাবাহিকতা"
          value={`${stats.studyDays} দিন`}
          hint={`আজ ${stats.todayQuestions} প্রশ্ন`}
          icon={FlameIcon}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>পরীক্ষার ট্র্যাক</CardTitle>
              <CardDescription>আপনি যত প্রশ্নের উত্তর দিয়েছেন তার ভিত্তিতে কভারেজ।</CardDescription>
            </div>
            <Badge variant="outline">{manifest.tracks.length} ট্র্যাক</Badge>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {[
              { key: "bcs", label: "বিসিএস প্রিলিমিনারি", summary: bcsSummary, to: "/bcs" },
              { key: "ntrca", label: "এনটিআরসি", summary: ntrcaSummary, to: "/ntrca" },
            ].map((item) => {
              const percent = item.summary.total > 0 ? (item.summary.practiced / item.summary.total) * 100 : 0
              const accuracy =
                item.summary.correct + item.summary.incorrect > 0
                  ? (item.summary.correct / (item.summary.correct + item.summary.incorrect)) * 100
                  : 0
              return (
                <div key={item.key} className="rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-3">
                    <ProgressRing value={percent} size={64} strokeWidth={6} sublabel="কভারেজ" />
                    <div className="min-w-0 flex-1">
                      <p className="bn text-[14.5px] font-medium">{item.label}</p>
                      <p className="bn mt-0.5 text-[13px] tabular text-muted-foreground">
                        {item.summary.practiced.toLocaleString()} / {item.summary.total.toLocaleString()} প্রশ্ন
                      </p>
                      <p className="bn mt-1 text-[13px] tabular text-muted-foreground">
                        সঠিকতা {item.summary.correct + item.summary.incorrect > 0 ? formatPercent(accuracy) : "—"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3.5 flex items-center justify-between">
                    <Link to={item.to} className="bn text-[13.5px] font-medium text-primary hover:underline">
                      প্রস্তুতি খুলুন
                    </Link>
                    <Link
                      to={`/practice?track=${item.key}`}
                      className="bn text-[13px] text-muted-foreground hover:text-foreground"
                    >
                      অনুশীলন
                    </Link>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>আজকের লক্ষ্য</CardTitle>
            <CardDescription>আপনার সেটিংস থেকে নেওয়া দৈনিক লক্ষ্য।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[13px]">
                <span className="bn text-muted-foreground">প্রশ্ন</span>
                <span className="tabular">
                  {stats.todayQuestions} / {settings.dailyQuestionGoal}
                </span>
              </div>
              <Progress value={Math.min(100, goalPercent)} className="h-1.5" />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-[13px]">
                <span className="bn text-muted-foreground">পরীক্ষার সময়</span>
                <span className="tabular">
                  {stats.todayMinutes} / {settings.dailyMinuteGoal} মিনিট
                </span>
              </div>
              <Progress
                value={settings.dailyMinuteGoal > 0 ? Math.min(100, (stats.todayMinutes / settings.dailyMinuteGoal) * 100) : 0}
                className="h-1.5"
                indicatorClassName="bg-success"
              />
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
                    ? "আজ এখনো কোনো প্রশ্নের উত্তর দেননি। ২০ প্রশ্নের একটি অনুশীলন সেটে প্রায় ১০ মিনিট লাগে।"
                    : `আজ ${stats.todayQuestions} প্রশ্নের উত্তর দিয়েছেন এবং পরীক্ষায় ${formatDuration(stats.todayMinutes * 60)} সময় দিয়েছেন।`}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="bn text-[18.5px] font-semibold tracking-tight">বিষয় নির্বাচন করুন</h2>
            <p className="bn mt-0.5 text-[14px] text-muted-foreground">
              বিষয় বেছে নিয়ে টপিক, নোট ও প্রশ্ন অনুশীলন শুরু করুন।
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
            সব বিষয়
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
            .filter((row) => {
              if (!needle) return true
              const meta = nameById.get(row.subject)
              return (
                (meta?.name ?? row.subject).toLowerCase().includes(needle) ||
                (meta?.nameBn ?? "").toLowerCase().includes(needle)
              )
            })
            .sort((a, b) => a.subject.localeCompare(b.subject))

          if (rows.length === 0) return null

          return (
            <div key={track.id} className="space-y-3.5">
              {trackFilter === "all" ? (
                <div className="flex items-center gap-2 pt-1">
                  <h3 className="bn text-[14.5px] font-semibold">{track.nameBn}</h3>
                  <span className="text-[12.5px] tabular text-muted-foreground">
                    {rows.length} বিষয় · {track.questionCount.toLocaleString()} প্রশ্ন
                  </span>
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map((row) => (
                  <SubjectCard
                    key={`${row.track}:${row.subject}`}
                    trackId={row.track}
                    subjectId={row.subject}
                    name={nameById.get(row.subject)?.name ?? row.subject}
                    nameBn={nameById.get(row.subject)?.nameBn ?? null}
                    total={row.total}
                    practiced={row.practiced}
                    accuracy={row.accuracy}
                  />
                ))}
              </div>
            </div>
          )
        })}

        {subjectRows.length > 0 &&
        visibleTracks.every(
          (track) =>
            subjectRows
              .filter((row) => row.track === track.id)
              .filter((row) => {
                if (!needle) return true
                const meta = nameById.get(row.subject)
                return (
                  (meta?.name ?? row.subject).toLowerCase().includes(needle) ||
                  (meta?.nameBn ?? "").toLowerCase().includes(needle)
                )
              }).length === 0,
        ) ? (
          <p className="bn rounded-xl border bg-card px-4 py-6 text-center text-[14px] text-muted-foreground">
            এই নামে কোনো বিষয় পাওয়া যায়নি।
          </p>
        ) : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>শেখা চালিয়ে যান</CardTitle>
            <CardDescription>যেখানে থেমেছিলেন সেখান থেকে শুরু করুন।</CardDescription>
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

            {lastEntry && lastSubject ? (
              <Link
                to={`/prep/${lastEntry.track}/${lastEntry.subject}`}
                className="flex items-center gap-2.5 rounded-lg border px-4 py-3 hover:bg-accent/40"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <TargetIcon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{lastSubject.nameBn ?? lastSubject.name}</span>
                  <span className="block text-[12.5px] text-muted-foreground">
                    শেষ উত্তর {formatRelative(lastPracticed.lastSeenAt)}
                  </span>
                </span>
              </Link>
            ) : null}

            {!running && !lastEntry ? (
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
                  {stats.bookmarks} সংরক্ষিত
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>দুর্বল জায়গা</CardTitle>
            <CardDescription>৫টির বেশি উত্তর দেওয়ার পর যেসব বিষয়ে সঠিকতা ৬০% এর নিচে।</CardDescription>
          </CardHeader>
          <CardContent>
            {weak.length === 0 ? (
              <p className="bn py-3 text-[13.5px] leading-relaxed text-muted-foreground">
                {stats.correct + stats.incorrect < 5
                  ? "এখনো যথেষ্ট প্রশ্নের উত্তর দেওয়া হয়নি। কোনো বিষয়ে অন্তত পাঁচটি উত্তর দিলে দুর্বল জায়গা এখানে দেখা যাবে।"
                  : "এখন ৬০% থ্রেশহোল্ডের নিচে কোনো বিষয় নেই।"}
              </p>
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
                        {formatPercent(area.accuracy)} · {area.attempted} টি
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>সাম্প্রতিক ফলাফল</CardTitle>
              <CardDescription>শেষ জমা দেওয়া পরীক্ষাগুলো।</CardDescription>
            </div>
            <Button asChild size="xs" variant="ghost" className="bn">
              <Link to="/performance">সব</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentResults.length === 0 ? (
              <p className="bn py-3 text-[13.5px] leading-relaxed text-muted-foreground">
                এখনো কোনো পরীক্ষা দেওয়া হয়নি।{" "}
                <Link to="/exams" className="font-medium text-primary hover:underline">
                  একটি মক পরীক্ষা সাজান
                </Link>
                ।
              </p>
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
                        {formatPercent(attempt.result?.percentage ?? 0)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
