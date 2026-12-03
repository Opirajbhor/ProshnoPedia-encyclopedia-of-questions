import { ClockIcon, PlayIcon, PlusIcon, TrashIcon, TrophyIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { attemptProgress, buildAttempt } from "@/lib/exam/builder"
import { loadTrackQuestions } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { AttemptConfig, AttemptType, ExamTrackId, Question } from "@/lib/types"
import { clamp, formatDuration, formatPercent, formatRelative } from "@/lib/utils"

type Scope = "mock" | "subject" | "custom" | "topic"

export function ExamsPage() {
  const { data, settings, saveAttempt, deleteAttempt } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [trackId, setTrackId] = useState<ExamTrackId>((params.get("track") as ExamTrackId) ?? settings.activeTrack)
  const [subjectId, setSubjectId] = useState<string>(params.get("subject") ?? "all")
  const [scope, setScope] = useState<Scope>(params.get("subject") ? "subject" : "mock")
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
  const pattern = data?.patterns.find((entry) => entry.id === track?.patternId) ?? null

  const [config, setConfig] = useState<AttemptConfig>({
    questionCount: pattern?.questionCount ?? 100,
    durationMinutes: pattern?.durationMinutes ?? 60,
    negativeMarkPerWrong: pattern?.negativeMarkPerWrong ?? 0.5,
    marksPerQuestion: pattern?.marksPerQuestion ?? 1,
    shuffleQuestions: true,
    shuffleOptions: false,
    reviewAllowed: true,
    showExplanationImmediately: false,
  })

  useEffect(() => {
    if (!pattern) return
    setConfig((current) => ({
      ...current,
      questionCount: pattern.questionCount,
      durationMinutes: pattern.durationMinutes,
      negativeMarkPerWrong: pattern.negativeMarkPerWrong,
      marksPerQuestion: pattern.marksPerQuestion,
    }))
  }, [pattern?.id])

  useEffect(() => {
    if (!open || !data || !track) return
    let active = true
    setLoading(true)
    setError(null)
    loadTrackQuestions(track, data.manifest.version)
      .then((list) => {
        if (active) setQuestions(list)
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load questions")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [open, data, track])

  const pool = useMemo(() => {
    if (!questions) return []
    let items = questions.filter((question) => question.answer !== null)
    if (subjectId !== "all") items = items.filter((question) => question.subject === subjectId)
    if (settings.skipFlagged) {
      items = items.filter((question) => !question.flags.includes("answer-conflict") && !question.flags.includes("missing-answer"))
    }
    if (settings.skipDuplicates) items = items.filter((question) => !question.flags.includes("duplicate"))
    return items
  }, [questions, subjectId, settings.skipDuplicates, settings.skipFlagged])

  const attempts = data?.attempts ?? []
  const inProgress = attempts.filter((attempt) => attempt.status === "in-progress")
  const submitted = attempts.filter((attempt) => attempt.status === "submitted")

  async function start() {
    if (!track) return
    setStarting(true)
    try {
      const type: AttemptType = scope === "mock" ? "mock" : scope === "subject" ? "subject" : "custom"
      const subjectLabel = subjectId === "all" ? null : data?.manifest.subjects.find((entry) => entry.id === subjectId)?.name
      const attempt = buildAttempt({
        type,
        track,
        title:
          scope === "mock"
            ? `${track.name} — full mock`
            : `${track.name} — ${subjectLabel ?? "mixed"} test`,
        pool,
        config: {
          ...config,
          questionCount: clamp(config.questionCount, 1, Math.max(1, pool.length)),
          durationMinutes: clamp(config.durationMinutes, 1, 360),
        },
        subject: subjectId === "all" ? null : subjectId,
      })
      await saveAttempt(attempt)
      setOpen(false)
      navigate(`/exams/${attempt.id}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Examinations"
        eyebrow="Timed practice"
        description="Full mocks, subject tests and custom papers. Every attempt is saved, resumable, and scored with the marking rules you choose."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <PlusIcon className="size-3.5" />
            New exam
          </Button>
        }
      />

      {inProgress.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>In progress</CardTitle>
            <CardDescription>Saved automatically — open an attempt to continue where you left off.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {inProgress.map((attempt) => {
              const progress = attemptProgress(attempt)
              return (
                <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{attempt.title}</p>
                    <p className="text-[12.5px] text-muted-foreground tabular">
                      {progress.answered}/{progress.total} answered · started {formatRelative(attempt.startedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="xs" variant="ghost" onClick={() => void deleteAttempt(attempt.id)}>
                      <TrashIcon className="size-3.5" />
                    </Button>
                    <Button asChild size="xs">
                      <Link to={`/exams/${attempt.id}`}>
                        <PlayIcon className="size-3" />
                        Resume
                      </Link>
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
          <CardDescription>{submitted.length} submitted attempt{submitted.length === 1 ? "" : "s"}.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {submitted.length === 0 ? (
            <div className="p-3">
              <EmptyState
                icon={TrophyIcon}
                title="No exams taken yet"
                description="Start with a full BCS mock, or a 30-question subject test if you want a shorter session."
                action={
                  <Button size="sm" onClick={() => setOpen(true)}>
                    Set up an exam
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="bg-muted/50 text-left text-[12px] uppercase tracking-[0.05em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Exam</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Score</th>
                    <th className="px-4 py-3 text-right font-medium">Accuracy</th>
                    <th className="px-4 py-3 text-right font-medium">Time</th>
                    <th className="px-4 py-3 text-right font-medium"> </th>
                  </tr>
                </thead>
                <tbody>
                  {submitted.map((attempt) => (
                    <tr key={attempt.id} className="border-t">
                      <td className="px-4 py-3">
                        <Link to={`/exams/${attempt.id}/result`} className="font-medium hover:text-primary">
                          {attempt.title}
                        </Link>
                        <span className="ml-1.5">
                          <Badge variant="outline">{attempt.type}</Badge>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{formatRelative(attempt.submittedAt)}</td>
                      <td className="px-4 py-3 text-right tabular">
                        {attempt.result ? `${attempt.result.obtainedMarks} / ${attempt.result.totalMarks}` : "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular">{formatPercent(attempt.result?.accuracy ?? 0)}</td>
                      <td className="px-4 py-3 text-right tabular text-muted-foreground">
                        {formatDuration(attempt.result?.timeConsumedSeconds ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="xs" variant="ghost" onClick={() => void deleteAttempt(attempt.id)} aria-label="Delete attempt">
                          <TrashIcon className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>New examination</DialogTitle>
            <DialogDescription>
              Marking rules are taken from the exam pattern below, and you can change every value for this attempt.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label>Examination</Label>
                <Select
                  value={trackId}
                  onValueChange={(value) => {
                    setTrackId(value as ExamTrackId)
                    setSubjectId("all")
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data?.manifest.tracks.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>
                        {entry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2.5">
                <Label>Type</Label>
                <Select value={scope} onValueChange={(value) => setScope(value as Scope)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mock">Full mock</SelectItem>
                    <SelectItem value="subject">Subject test</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                    <SelectItem value="topic" disabled>
                      Topic test — no topic-classified questions
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {scope !== "mock" ? (
              <div className="space-y-2.5">
                <Label>Subject</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Mixed (all subjects)</SelectItem>
                    {data?.manifest.subjects
                      .filter((subject) => track?.subjects.includes(subject.id))
                      .map((subject) => (
                        <SelectItem key={subject.id} value={subject.id}>
                          {subject.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2.5">
                <Label htmlFor="exam-count">Questions</Label>
                <Input
                  id="exam-count"
                  type="number"
                  min={1}
                  value={config.questionCount}
                  onChange={(event) =>
                    setConfig({ ...config, questionCount: Number(event.target.value) || 1 })
                  }
                />
                <p className="text-[12px] text-muted-foreground">
                  {loading ? "Loading pool…" : `${pool.length} available after filters`}
                </p>
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="exam-minutes">Duration (minutes)</Label>
                <Input
                  id="exam-minutes"
                  type="number"
                  min={1}
                  max={360}
                  value={config.durationMinutes}
                  onChange={(event) =>
                    setConfig({ ...config, durationMinutes: Number(event.target.value) || 1 })
                  }
                />
                <p className="text-[12px] text-muted-foreground">Timed; auto-submits at zero.</p>
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="exam-negative">Negative per wrong</Label>
                <Input
                  id="exam-negative"
                  type="number"
                  min={0}
                  step={0.05}
                  value={config.negativeMarkPerWrong}
                  onChange={(event) =>
                    setConfig({ ...config, negativeMarkPerWrong: Number(event.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="exam-marks">Marks per question</Label>
                <Input
                  id="exam-marks"
                  type="number"
                  min={0.25}
                  step={0.25}
                  value={config.marksPerQuestion}
                  onChange={(event) =>
                    setConfig({ ...config, marksPerQuestion: Number(event.target.value) || 1 })
                  }
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-md border bg-muted/30 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <Switch
                  id="shuffle-questions"
                  checked={config.shuffleQuestions}
                  onCheckedChange={(checked) => setConfig({ ...config, shuffleQuestions: checked })}
                />
                <Label htmlFor="shuffle-questions" className="text-[13px]">
                  Shuffle question order
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="shuffle-options"
                  checked={config.shuffleOptions}
                  onCheckedChange={(checked) => setConfig({ ...config, shuffleOptions: checked })}
                />
                <Label htmlFor="shuffle-options" className="text-[13px]">
                  Shuffle options within each question
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="review-allowed"
                  checked={config.reviewAllowed}
                  onCheckedChange={(checked) => setConfig({ ...config, reviewAllowed: checked })}
                />
                <Label htmlFor="review-allowed" className="text-[13px]">
                  Allow full answer review after submission
                </Label>
              </div>
            </div>

            {pattern ? (
              <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                <ClockIcon className="mt-0.5 size-3 shrink-0" />
                {pattern.name}: {pattern.questionCount} questions · {pattern.durationMinutes} min · −
                {pattern.negativeMarkPerWrong} per wrong. {pattern.note}
              </p>
            ) : null}
            {error ? <p className="text-[12.5px] text-destructive">{error}</p> : null}
            {loading ? <LoadingState label="Loading questions…" /> : null}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void start()} disabled={loading || starting || pool.length === 0}>
              <PlayIcon className="size-3.5" />
              Start exam
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {data && data.attempts.length === 0 ? (
        <p className="text-[12.5px] text-muted-foreground">
          Tip: these patterns are presets. If your circular differs, change questions, duration or negative marking
          before starting — the attempt stores its own rules.
        </p>
      ) : null}
    </div>
  )
}
