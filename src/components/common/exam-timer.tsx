import { ClockIcon } from "lucide-react"

import { Progress } from "@/components/ui/progress"
import { cn, toBanglaDigits } from "@/lib/utils"

interface ExamTimerProps {
  remaining: number
  total: number
  className?: string
  compact?: boolean
}

function parts(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return { h, m, s }
}

export function formatClock(seconds: number): string {
  const { h, m, s } = parts(Math.max(0, seconds))
  const pad = (value: number) => value.toString().padStart(2, "0")
  /* The clock reads in Bangla digits like every other number in the app. */
  return toBanglaDigits(h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`)
}

export function ExamTimer({ remaining, total, className, compact }: ExamTimerProps) {
  const ratio = total > 0 ? remaining / total : 0
  const critical = remaining <= 60
  const warning = ratio <= 0.2

  return (
    <div className={cn("space-y-2.5", className)}>
      <div
        className={cn(
          "flex items-center gap-1.5 font-semibold tabular",
          compact ? "text-sm" : "text-base",
          critical ? "text-destructive" : warning ? "text-warning" : "text-foreground",
        )}
        aria-live={critical ? "assertive" : "off"}
      >
        <ClockIcon className={cn("size-4", critical && "animate-pulse")} />
        {formatClock(remaining)}
      </div>
      <Progress
        value={Math.max(0, Math.min(100, ratio * 100))}
        className="h-1"
        indicatorClassName={critical ? "bg-destructive" : warning ? "bg-warning" : "bg-primary"}
      />
    </div>
  )
}
