import { AlertTriangleIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

export function LoadingState({ label = "লোড হচ্ছে…" }: { label?: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="bn flex items-center gap-2 text-[12.5px] text-muted-foreground">
        <Loader2Icon className="size-3.5 animate-spin" />
        {label}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[74px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-56 rounded-lg" />
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-5">
      <div className="bn flex items-center gap-2 text-[13.5px] font-medium text-destructive">
        <AlertTriangleIcon className="size-4" />
        এই অংশটি লোড করা যায়নি
      </div>
      <p className="bn max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">{message}</p>
      {onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry}>
          আবার চেষ্টা করুন
        </Button>
      ) : null}
    </div>
  )
}
