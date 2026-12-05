import { BarChart3Icon, ClipboardListIcon, TargetIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { StatCard } from "@/components/common/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { computeDashboardStats, computeSubjectPerformance, computeWeakSubjects } from "@/lib/analytics"
import { useApp, useAppData } from "@/lib/state/app-context"
import { formatPercent, toBanglaDigits } from "@/lib/utils"

export function PerformancePage() {
  const { status, data } = useApp()
  /* The page owns its loading state, so this skeleton can really show while the
     shared dataset is still arriving (App no longer blocks the route). */
  if (status !== "ready" || !data) return <PerformanceSkeleton />
  return <PerformanceContent />
}

function PerformanceContent() {
  const data = useAppData()
  const { manifest, inventory, questionStates, attempts, bookmarks, topicProgress } = data

  const stats = useMemo(
    () =>
      computeDashboardStats({
        manifest,
        inventory,
        questionStates: Array.from(questionStates.values()),
        attempts,
        bookmarks: Array.from(bookmarks.values()),
        topicProgress: Array.from(topicProgress.values()),
      }),
    [manifest, inventory, questionStates, attempts, bookmarks, topicProgress],
  )

  const bySubject = useMemo(
    () =>
      computeSubjectPerformance({
        manifest,
        inventory,
        questionStates: Array.from(questionStates.values()),
      }).filter((row) => row.practiced > 0),
    [manifest, inventory, questionStates],
  )

  const weak = useMemo(
    () =>
      computeWeakSubjects({
        manifest,
        inventory,
        questionStates: Array.from(questionStates.values()),
      }),
    [manifest, inventory, questionStates],
  )

  const weakest = useMemo(() => {
    const rows = bySubject.filter((row) => row.correct + row.incorrect > 0)
    if (rows.length === 0) return null
    return rows.reduce((min, row) => (row.accuracy < min.accuracy ? row : min))
  }, [bySubject])

  const nameBnById = useMemo(
    () => new Map(manifest.subjects.map((subject) => [subject.id, subject.nameBn ?? subject.name])),
    [manifest.subjects],
  )

  const submitted = attempts.filter((attempt) => attempt.status === "submitted" && attempt.result)
  const series = [...submitted].reverse().slice(-12)

  return (
    <div className="space-y-4">
      <PageHeader
        title="আমার অগ্রগতি"
        eyebrow="মাপা, অনুমান করা নয়"
        description="আপনার সংরক্ষিত উত্তর থেকে হিসাব করা সঠিকতা, কভারেজ ও পরীক্ষার স্কোর।"
      />

      <div className="rounded-lg border border-primary/20 bg-primary/[0.04] px-4 py-3">
        {weakest ? (
          <p className="bn flex flex-wrap items-center gap-x-1.5 text-[13.5px] leading-relaxed">
            <TrendingDownIcon className="size-4 shrink-0 text-warning" />
            <span>
              সবচেয়ে দুর্বল বিষয় <span className="font-medium">{nameBnById.get(weakest.subject) ?? weakest.subject}</span> — সঠিকতা{" "}
              {toBanglaDigits(formatPercent(weakest.accuracy))}।
            </span>
            <Link
              to={`/practice?track=${weakest.track}&subject=${weakest.subject}&mode=incorrect`}
              className="font-medium text-primary hover:underline"
            >
              ওই বিষয়ের ভুলগুলো অনুশীলন করুন
            </Link>
          </p>
        ) : (
          <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
            এখনো কোনো বিষয়ের ফলাফল নেই, তাই কোনটি সবচেয়ে দুর্বল তা এই অ্যাপ এখনই বলতে পারছে না। প্রথমে কিছু প্রশ্ন অনুশীলন করুন।
          </p>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="উত্তর দেওয়া প্রশ্ন" value={toBanglaDigits(stats.practicedQuestions.toLocaleString())} hint={`মোট ${toBanglaDigits(stats.totalQuestions.toLocaleString())} প্রশ্নের মধ্যে`} icon={TargetIcon} />
        <StatCard
          label="সঠিকতা"
          value={stats.correct + stats.incorrect > 0 ? toBanglaDigits(formatPercent(stats.accuracy)) : "—"}
          hint={`${toBanglaDigits(stats.correct)} সঠিক · ${toBanglaDigits(stats.incorrect)} ভুল`}
          icon={TrendingUpIcon}
          tone={stats.accuracy >= 60 ? "success" : "warning"}
        />
        <StatCard
          label="পরীক্ষার গড়"
          value={submitted.length > 0 ? toBanglaDigits(formatPercent(stats.averageExamPercentage)) : "—"}
          hint={`${toBanglaDigits(submitted.length)} টি জমা দেওয়া পরীক্ষা`}
          icon={ClipboardListIcon}
        />
        <StatCard
          label="পরীক্ষায় সময়"
          value={formatDurationBn(submitted.reduce((sum, attempt) => sum + (attempt.result?.timeConsumedSeconds ?? 0), 0))}
          hint="অনুশীলনের সময় মাপা হয় না"
          icon={BarChart3Icon}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>পরীক্ষার ধারা</CardTitle>
          <CardDescription>আপনার শেষ {toBanglaDigits(series.length || 0)} টি জমা দেওয়া পরীক্ষার শতকরা স্কোর।</CardDescription>
        </CardHeader>
        <CardContent>
          {series.length === 0 ? (
            <EmptyState
              className="border-0 py-4"
              icon={BarChart3Icon}
              title="এখনো কোনো পরীক্ষা নেই"
              description="এই চার্ট শুরু করতে একটি মক পরীক্ষা দিন।"
              action={
                <Button asChild size="sm" className="bn">
                  <Link to="/exams">একটি পরীক্ষা সাজান</Link>
                </Button>
              }
            />
          ) : (
            <div className="flex h-36 items-end gap-1.5">
              {series.map((attempt) => {
                const value = attempt.result?.percentage ?? 0
                return (
                  <Link
                    key={attempt.id}
                    to={`/exams/${attempt.id}/result`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${attempt.title}: ${toBanglaDigits(formatPercent(value))}`}
                  >
                    <span className="text-[12px] tabular text-muted-foreground opacity-0 group-hover:opacity-100">
                      {toBanglaDigits(formatPercent(value, 0))}
                    </span>
                    <span
                      className={
                        value >= 60
                          ? "w-full rounded-t bg-success/70 transition-colors group-hover:bg-success"
                          : "w-full rounded-t bg-warning/60 transition-colors group-hover:bg-warning"
                      }
                      style={{ height: `${Math.max(3, Math.min(100, value))}%` }}
                    />
                    <span className="w-full truncate text-center text-[12px] text-muted-foreground">
                      {attempt.submittedAt ? formatDayLabel(attempt.submittedAt) : "—"}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Divider />

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>বিষয়ভিত্তিক সঠিকতা</CardTitle>
            <CardDescription>কমপক্ষে একটি প্রশ্নের উত্তর দেওয়া বিষয়গুলো।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {bySubject.length === 0 ? (
              <p className="bn text-[13.5px] text-muted-foreground">
                এখনো কোনো উত্তর দেওয়া হয়নি। অনুশীলনের ফলাফল এখানে সঙ্গে সঙ্গে দেখা যাবে।
              </p>
            ) : (
              bySubject.map((row) => {
                const subject = manifest.subjects.find((entry) => entry.id === row.subject)
                const track = manifest.tracks.find((entry) => entry.id === row.track)
                return (
                  <div key={`${row.track}:${row.subject}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[13.5px]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{subject?.nameBn ?? subject?.name ?? row.subject}</span>
                        <Badge variant="outline">{track?.nameBn ?? track?.name ?? row.track}</Badge>
                      </span>
                      <span className="shrink-0 tabular text-muted-foreground">
                        {toBanglaDigits(row.correct)}/{toBanglaDigits(row.correct + row.incorrect)} · {toBanglaDigits(formatPercent(row.accuracy))}
                      </span>
                    </div>
                    <Progress
                      value={row.accuracy}
                      className="h-1"
                      indicatorClassName={row.accuracy < 50 ? "bg-destructive" : row.accuracy < 70 ? "bg-warning" : "bg-success"}
                    />
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>দুর্বল জায়গা</CardTitle>
            <CardDescription>সুপারিশকৃত রিভিশন ক্রম।</CardDescription>
          </CardHeader>
          <CardContent>
            {weak.length === 0 ? (
              <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
                ৫টির বেশি উত্তর দিয়েও ৬০% এর নিচে কোনো বিষয় নেই।
              </p>
            ) : (
              <ol className="space-y-2.5">
                {weak.map((area, index) => (
                  <li key={area.subject} className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="grid size-4 shrink-0 place-items-center rounded bg-muted text-[12px] tabular text-muted-foreground">
                        {toBanglaDigits(index + 1)}
                      </span>
                      <span className="truncate">{nameBnById.get(area.subject) ?? area.subjectName}</span>
                    </span>
                    <span className="shrink-0 tabular text-warning">{toBanglaDigits(formatPercent(area.accuracy))}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>পরীক্ষার ইতিহাস</CardTitle>
          <CardDescription>প্রতিটি জমা দেওয়া পরীক্ষা, নতুনটি আগে।</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {submitted.length === 0 ? (
            <p className="px-3.5 pb-3.5 text-[13.5px] text-muted-foreground">এখনো কোনো পরীক্ষা দেওয়া হয়নি।</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="bg-muted/50 text-left text-[12px] tracking-[0.05em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">পরীক্ষা</th>
                    <th className="px-4 py-3 font-medium">জমা দেওয়ার সময়</th>
                    <th className="px-4 py-3 text-right font-medium">নম্বর</th>
                    <th className="px-4 py-3 text-right font-medium">সঠিকতা</th>
                    <th className="px-4 py-3 text-right font-medium">সঠিক</th>
                    <th className="px-4 py-3 text-right font-medium">ভুল</th>
                    <th className="px-4 py-3 text-right font-medium">সময়</th>
                  </tr>
                </thead>
                <tbody>
                  {submitted.map((attempt) => (
                    <tr key={attempt.id} className="border-t">
                      <td className="px-4 py-3">
                        <Link to={`/exams/${attempt.id}/result`} className="hover:text-primary">
                          {attempt.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{formatRelativeBn(attempt.submittedAt)}</td>
                      <td className="px-4 py-3 text-right tabular">
                        {toBanglaDigits(attempt.result?.obtainedMarks ?? 0)} / {toBanglaDigits(attempt.result?.totalMarks ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right tabular">{toBanglaDigits(formatPercent(attempt.result?.accuracy ?? 0))}</td>
                      <td className="px-4 py-3 text-right tabular text-success">{toBanglaDigits(attempt.result?.correct ?? 0)}</td>
                      <td className="px-4 py-3 text-right tabular text-destructive">{toBanglaDigits(attempt.result?.incorrect ?? 0)}</td>
                      <td className="px-4 py-3 text-right tabular text-muted-foreground">
                        {formatDurationBn(attempt.result?.timeConsumedSeconds ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function formatDurationBn(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${toBanglaDigits(h)} ঘণ্টা ${toBanglaDigits(m)} মিনিট`
  if (m > 0) return `${toBanglaDigits(m)} মিনিট ${toBanglaDigits(s)} সেকেন্ড`
  return `${toBanglaDigits(s)} সেকেন্ড`
}

function formatRelativeBn(iso: string | null | undefined): string {
  if (!iso) return "—"
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return "—"
  const diff = Date.now() - then
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return "এইমাত্র"
  if (diff < hour) return `${toBanglaDigits(Math.floor(diff / minute))} মিনিট আগে`
  if (diff < day) return `${toBanglaDigits(Math.floor(diff / hour))} ঘণ্টা আগে`
  if (diff < 7 * day) return `${toBanglaDigits(Math.floor(diff / day))} দিন আগে`
  return new Date(then).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" })
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("bn-BD", { month: "short", day: "numeric" })
}

function PerformanceSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[74px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-56 rounded-lg" />
      <div className="grid gap-3 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-lg lg:col-span-2" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
      <Skeleton className="h-64 rounded-lg" />
    </div>
  )
}

function Divider() {
  return <div className="h-px w-full bg-border" />
}
