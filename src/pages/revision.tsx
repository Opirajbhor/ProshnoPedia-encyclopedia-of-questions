import { BookmarkIcon, CalendarClockIcon, ClipboardXIcon, PlayIcon, TrendingDownIcon, XCircleIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { PageHeader } from "@/components/common/page-header"
import { StatCard } from "@/components/common/stat-card"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { computeWeakSubjects, isRevisionDue } from "@/lib/analytics"
import { useTrackQuestions } from "@/lib/hooks/use-dataset"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId } from "@/lib/types"
import { formatPercent } from "@/lib/utils"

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

  const queue = [
    {
      key: "wrong",
      mode: "incorrect",
      title: "Incorrect questions",
      description: "Questions your last answer got wrong. Clear these first.",
      count: sets.wrong,
      icon: XCircleIcon,
      to: `/practice?track=${trackId}&mode=incorrect`,
    },
    {
      key: "due",
      mode: "revision-due",
      title: "Due for revision",
      description: "Answered correctly before, scheduled to come back now.",
      count: sets.due,
      icon: CalendarClockIcon,
      to: `/practice?track=${trackId}&mode=revision-due`,
    },
    {
      key: "bookmarked",
      mode: "bookmarked",
      title: "Bookmarked",
      description: "Saved questions, across every track.",
      count: sets.bookmarked,
      icon: BookmarkIcon,
      to: `/practice?track=${trackId}&mode=bookmarked`,
    },
    {
      key: "unanswered",
      mode: "unanswered",
      title: "Never answered",
      description: "Fresh questions in this track — the fastest way to widen coverage.",
      count: sets.unanswered,
      icon: ClipboardXIcon,
      to: `/practice?track=${trackId}&mode=unanswered`,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Revision"
        eyebrow="Fix what is weak"
        description="A short, honest revision queue built from your own answer history — wrong answers first, then scheduled repeats."
        actions={
          <Select value={trackId} onValueChange={(value) => setTrackId(value as ExamTrackId)}>
            <SelectTrigger className="w-48" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data?.manifest.tracks.map((track) => (
                <SelectItem key={track.id} value={track.id}>
                  {track.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {status === "error" ? <ErrorState message={error ?? "Could not load questions"} onRetry={reload} /> : null}
      {status === "loading" ? <LoadingState label="Building your revision queue…" /> : null}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Wrong last time" value={sets.wrong} hint="Answer these first" icon={XCircleIcon} tone={sets.wrong > 0 ? "destructive" : "default"} />
        <StatCard label="Due for revision" value={sets.due} hint="Scheduled repeats" icon={CalendarClockIcon} />
        <StatCard label="Bookmarked" value={sets.bookmarked} hint="Saved by you" icon={BookmarkIcon} />
        <StatCard label="Never answered" value={sets.unanswered} hint="Unseen questions in this track" icon={ClipboardXIcon} />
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
                  <p className="text-[14.5px] font-medium">{item.title}</p>
                  <Badge variant="outline">{item.count}</Badge>
                </div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
              <Button asChild size="xs" disabled={item.count === 0}>
                <Link to={item.to}>
                  <PlayIcon className="size-3" />
                  Start
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Weak subjects</CardTitle>
          <CardDescription>Below 60% accuracy after at least five answers.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {weak.length === 0 ? (
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">
              No subject is below the threshold yet. Answer more questions and this list fills itself from real results.
            </p>
          ) : (
            weak.map((area) => (
              <div key={area.subject} className="space-y-1">
                <div className="flex items-center justify-between text-[13.5px]">
                  <span className="flex items-center gap-1.5">
                    <TrendingDownIcon className="size-3.5 text-warning" />
                    {area.subjectName}
                  </span>
                  <span className="tabular text-muted-foreground">
                    {area.correct}/{area.attempted} · {formatPercent(area.accuracy)}
                  </span>
                </div>
                <Progress value={area.accuracy} className="h-1" indicatorClassName="bg-warning" />
                <div className="flex justify-end">
                  <Link
                    to={`/practice?track=${trackId}&subject=${area.subject}&mode=incorrect`}
                    className="text-[12.5px] text-primary hover:underline"
                  >
                    Practise mistakes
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
