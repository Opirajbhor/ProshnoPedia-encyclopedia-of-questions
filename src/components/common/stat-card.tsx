import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  className?: string
  tone?: "default" | "success" | "warning" | "destructive"
}

const toneClass: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "text-foreground",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
}

export function StatCard({ label, value, hint, icon: Icon, className, tone = "default" }: StatCardProps) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <CardContent className="flex items-start justify-between gap-2 px-4 py-3.5">
        <div className="min-w-0">
          <p className="bn truncate text-[13px] font-medium uppercase tracking-[0.05em] text-muted-foreground">{label}</p>
          <p className={cn("bn mt-1.5 text-2xl font-semibold tabular leading-none", toneClass[tone])}>{value}</p>
          {hint ? <p className="bn mt-2 truncate text-[13px] text-muted-foreground">{hint}</p> : null}
        </div>
        {Icon ? (
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
            <Icon className="size-4" />
          </span>
        ) : null}
      </CardContent>
    </Card>
  )
}
