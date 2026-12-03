import { CheckCircle2Icon, CircleSlashIcon, TargetIcon, TimerIcon, XCircleIcon } from "lucide-react"

import { StatCard } from "@/components/common/stat-card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { formatDuration, formatNumber, formatPercent } from "@/lib/utils"
import type { AttemptResult, ExamPattern } from "@/lib/types"

interface ResultsSummaryProps {
  result: AttemptResult
  pattern?: ExamPattern | null
  subjectNames?: Map<string, string>
}

export function ResultsSummary({ result, pattern, subjectNames }: ResultsSummaryProps) {
  const passed =
    pattern?.passPercent !== null && pattern?.passPercent !== undefined
      ? result.percentage >= pattern.passPercent
      : null

  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Marks"
          value={`${formatNumber(result.obtainedMarks)} / ${formatNumber(result.totalMarks)}`}
          hint={`${formatPercent(result.percentage)} of total`}
          icon={TargetIcon}
        />
        <StatCard label="Correct" value={result.correct} hint={`${formatPercent(result.accuracy)} accuracy`} icon={CheckCircle2Icon} tone="success" />
        <StatCard label="Incorrect" value={result.incorrect} hint={`−${formatNumber(result.negativeMarks)} marks deducted`} icon={XCircleIcon} tone={result.incorrect > 0 ? "destructive" : "default"} />
        <StatCard label="Unanswered" value={result.unanswered} hint={`${result.attempted} of ${result.correct + result.incorrect + result.unanswered} attempted`} icon={CircleSlashIcon} />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <TimerIcon className="size-3.5" />
          {formatDuration(result.timeConsumedSeconds)} used
        </span>
        {passed !== null ? (
          <Badge variant={passed ? "success" : "destructive"}>{passed ? "Above pass mark" : "Below pass mark"}</Badge>
        ) : null}
        {pattern ? <span className="ml-auto">Pattern: {pattern.name}</span> : null}
      </div>

      {result.bySubject.length > 0 ? (
        <div className="overflow-hidden rounded-lg border bg-card">
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/50 text-left text-[12.5px] uppercase tracking-[0.05em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Subject</th>
                <th className="px-4 py-3 text-right font-medium">Correct</th>
                <th className="px-4 py-3 text-right font-medium">Wrong</th>
                <th className="px-4 py-3 text-right font-medium">Accuracy</th>
                <th className="w-32 px-4 py-3 font-medium"> </th>
              </tr>
            </thead>
            <tbody>
              {result.bySubject.map((row) => (
                <tr key={row.subject} className="border-t">
                  <td className="px-4 py-3">{subjectNames?.get(row.subject) ?? row.subject}</td>
                  <td className="px-4 py-3 text-right tabular text-success">{row.correct}</td>
                  <td className="px-4 py-3 text-right tabular text-destructive">{row.incorrect}</td>
                  <td className="px-4 py-3 text-right tabular">{formatPercent(row.accuracy)}</td>
                  <td className="px-4 py-3">
                    <Progress
                      value={row.accuracy}
                      className="h-1"
                      indicatorClassName={row.accuracy < 50 ? "bg-destructive" : row.accuracy < 70 ? "bg-warning" : "bg-success"}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
