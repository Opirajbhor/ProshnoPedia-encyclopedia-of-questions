import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

interface PageHeaderProps {
  title: string
  description?: string
  eyebrow?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({ title, description, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-3 pb-1 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0 space-y-1">
        {eyebrow ? (
          <div className="text-[12.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{eyebrow}</div>
        ) : null}
        <h1 className="text-xl font-semibold leading-tight tracking-tight sm:text-[1.375rem]">{title}</h1>
        {description ? (
          <p className="max-w-2xl text-[14.5px] leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
