import { BookmarkIcon, CalendarClockIcon, ClipboardXIcon, PlayIcon, TrendingDownIcon, XCircleIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { PageHeader } from "@/components/common/page-header"
import { StatCard } from "@/components/common/stat-card"
import { ErrorState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { computeWeakSubjects, isRevisionDue } from "@/lib/analytics"
import { useTrackQuestions } from "@/lib/hooks/use-dataset"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId } from "@/lib/types"
import { formatPercent, toBanglaDigits } from "@/lib/utils"

export function RevisionPage() {
  const { data, settings } = useApp()
  const [trackId, setTrackId] = useState<ExamTrackId>(settings.activeTrack)
  const { status, data: questions, error, reload } = useTrackQuestions(trackId)

  const sets = useMemo(() => {
    if (!questions || !data) return { wrong: 0, bookmarked: 0, unanswered: 0, due: 0 }
    const states = data.questionStates
    let wrong = 0
    let bookmarked = 0
    let unanswered = 0
    let due = 0
    for (const question of questions) {
      const state = states.get(question.id)
      if (!state) unanswered += 1
      else {
        if (state.lastResult === "incorrect") wrong += 1
        if (isRevisionDue(state)) due += 1
      }
      if (data.bookmarks.has(question.id)) bookmarked += 1
    }
    return { wrong, bookmarked, unanswered, due }
  }, [questions, data])

  const weak = useMemo(() => {
    if (!data) return []
    return computeWeakSubjects({
      manifest: data.manifest,
      inventory: data.inventory,
      questionStates: Array.from(data.questionStates.values()),
    })
  }, [data])

  const nameBnById = useMemo(
    () => new Map((data?.manifest.subjects ?? []).map((subject) => [subject.id, subject.nameBn ?? subject.name])),
    [data],
  )

  const queue = [
    {
      key: "wrong",
      mode: "incorrect",
      title: "ভুল উত্তর",
      description: "গতবার আপনার উত্তর ভুল হয়েছিল এমন প্রশ্ন। আগে এগুলোই শেষ করুন।",
      count: sets.wrong,
      icon: XCircleIcon,
      to: `/practice?track=${trackId}&mode=incorrect`,
      actionLabel: "ভুল উত্তর",
      actionVerb: "আবার করুন",
    },
    {
      key: "due",
      mode: "revision-due",
      title: "রিভিশনের সময় হয়েছে",
      description: "আগে সঠিক হয়েছিল, এখন আবার ফিরে আসার সময়।",
      count: sets.due,
      icon: CalendarClockIcon,
      to: `/practice?track=${trackId}&mode=revision-due`,
      actionLabel: "রিভিশন বাকি",
      actionVerb: "শুরু করুন",
    },
    {
      key: "bookmarked",
      mode: "bookmarked",
      title: "সংরক্ষিত প্রশ্ন",
      description: "আপনার সেভ করা প্রশ্ন, সব ট্র্যাক মিলিয়ে।",
      count: sets.bookmarked,
      icon: BookmarkIcon,
      to: `/practice?track=${trackId}&mode=bookmarked`,
      actionLabel: "সংরক্ষিত",
      actionVerb: "অনুশীলন করুন",
    },
    {
      key: "unanswered",
      mode: "unanswered",
      title: "কখনো উত্তর দেওয়া হয়নি",
      description: "এই ট্র্যাকের নতুন প্রশ্ন — কভারেজ বাড়ানোর দ্রুততম পথ।",
      count: sets.unanswered,
      icon: ClipboardXIcon,
      to: `/practice?track=${trackId}&mode=unanswered`,
      actionLabel: "না-উত্তরা",
      actionVerb: "শুরু করুন",
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="রিভিশন"
        eyebrow="দুর্বল জায়গা ঠিক করুন"
        description="আপনার নিজের উত্তর-ইতিহাস থেকে তৈরি ছোট, সৎ একটি রিভিশন তালিকা — আগে ভুল উত্তর, তারপর নির্ধারিত পুনরাবৃত্তি।"
        actions={
          <Select value={trackId} onValueChange={(value) => setTrackId(value as ExamTrackId)}>
            <SelectTrigger className="w-48" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data?.manifest.tracks.map((track) => (
                <SelectItem key={track.id} value={track.id}>
                  {track.nameBn ?? track.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {status === "error" ? <ErrorState message={error ?? "প্রশ্ন লোড করা যায়নি"} onRetry={reload} /> : null}
      {status === "loading" ? <RevisionSkeleton /> : null}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="গতবার ভুল" value={toBanglaDigits(sets.wrong)} hint="এগুলো সবার আগে দিন" icon={XCircleIcon} tone={sets.wrong > 0 ? "destructive" : "default"} />
        <StatCard label="রিভিশনের সময়" value={toBanglaDigits(sets.due)} hint="নির্ধারিত পুনরাবৃত্তি" icon={CalendarClockIcon} />
        <StatCard label="সংরক্ষিত" value={toBanglaDigits(sets.bookmarked)} hint="আপনার সেভ করা" icon={BookmarkIcon} />
        <StatCard label="না-উত্তরা" value={toBanglaDigits(sets.unanswered)} hint="এই ট্র্যাকের অদেখা প্রশ্ন" icon={ClipboardXIcon} />
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {queue.map((item) => (
          <Card key={item.key}>
            <CardContent className="flex items-start gap-3 px-3.5 py-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <item.icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="bn text-[14.5px] font-medium">{item.title}</p>
                  <Badge variant="outline">{toBanglaDigits(item.count)}</Badge>
                </div>
                <p className="bn mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
              {item.count === 0 ? (
                <Button size="xs" variant="outline" disabled>
                  {item.actionLabel} ({toBanglaDigits(item.count)}) — {item.actionVerb}
                </Button>
              ) : (
                <Button asChild size="xs">
                  <Link to={item.to}>
                    <PlayIcon className="size-3" />
                    {item.actionLabel} ({toBanglaDigits(item.count)}) — {item.actionVerb}
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="bn">দুর্বল বিষয়</CardTitle>
          <CardDescription className="bn">কমপক্ষে পাঁচটি উত্তর দেওয়ার পর যেসব বিষয়ে সঠিকতা ৬০% এর নিচে।</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {weak.length === 0 ? (
            <p className="bn text-[13.5px] leading-relaxed text-muted-foreground">
              এখনো কোনো বিষয় থ্রেশহোল্ডের নিচে নেই। আরও প্রশ্নের উত্তর দিন — আপনার আসল ফলাফল থেকেই এই তালিকা নিজে থেকে ভরে উঠবে।
            </p>
          ) : (
            weak.map((area) => (
              <div key={area.subject} className="space-y-1">
                <div className="flex items-center justify-between text-[13.5px]">
                  <span className="flex items-center gap-1.5">
                    <TrendingDownIcon className="size-3.5 text-warning" />
                    {nameBnById.get(area.subject) ?? area.subjectName}
                  </span>
                  <span className="tabular text-muted-foreground">
                    {toBanglaDigits(area.correct)}/{toBanglaDigits(area.attempted)} · {toBanglaDigits(formatPercent(area.accuracy))}
                  </span>
                </div>
                <Progress value={area.accuracy} className="h-1" indicatorClassName="bg-warning" />
                <div className="flex justify-end">
                  <Link
                    to={`/practice?track=${trackId}&subject=${area.subject}&mode=incorrect`}
                    className="bn text-[12.5px] text-primary hover:underline"
                  >
                    ভুলগুলো অনুশীলন করুন
                  </Link>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function RevisionSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[74px] rounded-lg" />
        ))}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-lg border bg-card px-3.5 py-3">
            <div className="flex items-start gap-3">
              <Skeleton className="size-8 shrink-0 rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-lg border bg-card p-4">
        <Skeleton className="mb-3 h-5 w-32" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-4 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
