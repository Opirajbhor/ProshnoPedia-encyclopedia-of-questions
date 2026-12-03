import { ArrowRightIcon, BookOpenCheckIcon, BookOpenIcon, CalculatorIcon, FlaskConicalIcon, GlobeIcon, LanguagesIcon, type LucideIcon } from "lucide-react"
import { Link } from "react-router-dom"

import { Progress } from "@/components/ui/progress"
import { cn, formatPercent, isBangla } from "@/lib/utils"

/** Pastel icon tile tones, matching the reference card grid. */
const TONES = [
  "bg-primary/10 text-primary",
  "bg-success/12 text-success",
  "bg-warning/15 text-warning",
  "bg-info/12 text-info",
  "bg-destructive/10 text-destructive",
] as const

const SUBJECT_ICONS: Record<string, LucideIcon> = {
  bangla: LanguagesIcon,
  english: LanguagesIcon,
  mathematics: CalculatorIcon,
  math: CalculatorIcon,
  "general-mathematics": CalculatorIcon,
  "general-knowledge": GlobeIcon,
  science: FlaskConicalIcon,
  "general-science": FlaskConicalIcon,
  ict: BookOpenCheckIcon,
}

function toneFor(key: string): (typeof TONES)[number] {
  let hash = 0
  for (let index = 0; index < key.length; index += 1) hash = (hash * 31 + key.charCodeAt(index)) % 997
  return TONES[hash % TONES.length] ?? TONES[0]
}

interface SubjectCardProps {
  trackId: string
  subjectId: string
  name: string
  nameBn: string | null
  total: number
  practiced: number
  accuracy: number
  className?: string
}

export function SubjectCard({
  trackId,
  subjectId,
  name,
  nameBn,
  total,
  practiced,
  accuracy,
  className,
}: SubjectCardProps) {
  const percent = total > 0 ? (practiced / total) * 100 : 0
  const Icon = SUBJECT_ICONS[subjectId] ?? BookOpenIcon
  const displayName = nameBn ?? name
  const secondary = nameBn ? name : null

  return (
    <Link
      to={`/prep/${trackId}/${subjectId}`}
      className={cn(
        "group flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised",
        className,
      )}
    >
      <span className={cn("grid size-11 place-items-center rounded-lg", toneFor(subjectId))}>
        <Icon className="size-5" />
      </span>

      <div className="min-w-0">
        <p className={cn("truncate text-[16px] font-semibold leading-tight", isBangla(displayName) && "bn")}>
          {displayName}
        </p>
        {secondary ? <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{secondary}</p> : null}
        <p className="mt-2.5 text-[13.5px] tabular text-muted-foreground">
          {practiced} / {total} প্রশ্ন অনুশীলিত · {practiced > 0 ? formatPercent(accuracy) : "—"} সঠিক
        </p>
      </div>

      <Progress value={percent} className="mt-auto h-1.5" />

      <span className="flex items-center gap-1 text-[13.5px] font-medium text-primary group-hover:underline">
        প্রশ্ন দেখুন
        <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  )
}
