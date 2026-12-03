import { BarChart3Icon, ClipboardListIcon, TargetIcon, TrendingUpIcon } from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { StatCard } from "@/components/common/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { computeDashboardStats, computeSubjectPerformance, computeWeakSubjects } from "@/lib/analytics"
import { useAppData } from "@/lib/state/app-context"
import { formatDuration, formatPercent, formatRelative } from "@/lib/utils"

export function PerformancePage() {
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

  const submitted = attempts.filter((attempt) => attempt.status === "submitted" && attempt.result)
  const series = [...submitted].reverse().slice(-12)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Performance"
        eyebrow="Measured, not estimated"
        description="Accuracy, coverage and exam scores computed from your stored answers."
      />

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Questions answered" value={stats.practicedQuestions.toLocaleString()} hint={`of ${stats.totalQuestions.toLocaleString()} imported`} icon={TargetIcon} />
        <StatCard
          label="Accuracy"
          value={stats.correct + stats.incorrect > 0 ? formatPercent(stats.accuracy) : "—"}
          hint={`${stats.correct} correct · ${stats.incorrect} wrong`}
          icon={TrendingUpIcon}
          tone={stats.accuracy >= 60 ? "success" : "warning"}
        />
        <StatCard
          label="Exam average"
          value={submitted.length > 0 ? formatPercent(stats.averageExamPercentage) : "—"}
          hint={`${submitted.length} submitted attempt${submitted.length === 1 ? "" : "s"}`}
          icon={ClipboardListIcon}
        />
        <StatCard
          label="Study time in exams"
          value={formatDuration(submitted.reduce((sum, attempt) => sum + (attempt.result?.timeConsumedSeconds ?? 0), 0))}
          hint="Practice time is not timed"
          icon={BarChart3Icon}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Exam trend</CardTitle>
          <CardDescription>Percentage score of your last {series.length || 0} submitted exams.</CardDescription>
        </CardHeader>
        <CardContent>
          {series.length === 0 ? (
            <EmptyState
              className="border-0 py-4"
              icon={BarChart3Icon}
              title="No exams yet"
              description="Take a mock exam to start this chart."
              action={
                <Button asChild size="sm">
                  <Link to="/exams">Set up an exam</Link>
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
                    title={`${attempt.title}: ${formatPercent(value)}`}
                  >
                    <span className="text-[11.5px] tabular text-muted-foreground opacity-0 group-hover:opacity-100">
                      {formatPercent(value, 0)}
                    </span>
                    <span
                      className={
                        value >= 60
                          ? "w-full rounded-t bg-success/70 transition-colors group-hover:bg-success"
                          : "w-full rounded-t bg-warning/60 transition-colors group-hover:bg-warning"
                      }
                      style={{ height: `${Math.max(3, Math.min(100, value))}%` }}
                    />
                    <span className="w-full truncate text-center text-[11px] text-muted-foreground">
                      {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—"}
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
            <CardTitle>Subject accuracy</CardTitle>
            <CardDescription>Only subjects with at least one answered question.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {bySubject.length === 0 ? (
              <p className="text-[13.5px] text-muted-foreground">
                Nothing answered yet. Practice results appear here immediately.
              </p>
            ) : (
              bySubject.map((row) => {
                const subject = manifest.subjects.find((entry) => entry.id === row.subject)
                const track = manifest.tracks.find((entry) => entry.id === row.track)
                return (
                  <div key={`${row.track}:${row.subject}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[13.5px]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{subject?.name ?? row.subject}</span>
                        <Badge variant="outline">{track?.name ?? row.track}</Badge>
                      </span>
                      <span className="shrink-0 tabular text-muted-foreground">
                        {row.correct}/{row.correct + row.incorrect} · {formatPercent(row.accuracy)}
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
            <CardTitle>Weak areas</CardTitle>
            <CardDescription>Recommended revision order.</CardDescription>
          </CardHeader>
          <CardContent>
            {weak.length === 0 ? (
              <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                No subject is below 60% with 5+ answers.
              </p>
            ) : (
              <ol className="space-y-2.5">
                {weak.map((area, index) => (
                  <li key={area.subject} className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="grid size-4 shrink-0 place-items-center rounded bg-muted text-[11.5px] tabular text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="truncate">{area.subjectName}</span>
                    </span>
                    <span className="shrink-0 tabular text-warning">{formatPercent(area.accuracy)}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Exam history</CardTitle>
          <CardDescription>Every submitted attempt, newest first.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {submitted.length === 0 ? (
            <p className="px-3.5 pb-3.5 text-[13.5px] text-muted-foreground">No attempts yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="bg-muted/50 text-left text-[12px] uppercase tracking-[0.05em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Exam</th>
                    <th className="px-4 py-3 font-medium">Submitted</th>
                    <th className="px-4 py-3 text-right font-medium">Marks</th>
                    <th className="px-4 py-3 text-right font-medium">Accuracy</th>
                    <th className="px-4 py-3 text-right font-medium">Correct</th>
                    <th className="px-4 py-3 text-right font-medium">Wrong</th>
                    <th className="px-4 py-3 text-right font-medium">Time</th>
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
                      <td className="px-4 py-3 text-muted-foreground">{formatRelative(attempt.submittedAt)}</td>
                      <td className="px-4 py-3 text-right tabular">
                        {attempt.result?.obtainedMarks} / {attempt.result?.totalMarks}
                      </td>
                      <td className="px-4 py-3 text-right tabular">{formatPercent(attempt.result?.accuracy ?? 0)}</td>
                      <td className="px-4 py-3 text-right tabular text-success">{attempt.result?.correct}</td>
                      <td className="px-4 py-3 text-right tabular text-destructive">{attempt.result?.incorrect}</td>
                      <td className="px-4 py-3 text-right tabular text-muted-foreground">
                        {formatDuration(attempt.result?.timeConsumedSeconds ?? 0)}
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

function Divider() {
  return <div className="h-px w-full bg-border" />
}
