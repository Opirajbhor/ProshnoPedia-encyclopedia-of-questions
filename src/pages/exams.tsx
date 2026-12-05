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
import { loadRandomQuestionPool, loadTrackQuestionPool } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { AttemptConfig, AttemptType, ExamTrackId, Question } from "@/lib/types"
import { clamp, formatPercent, toBanglaDigits } from "@/lib/utils"

type Scope = "mock" | "subject" | "custom" | "topic"

const TYPE_LABEL: Record<AttemptType, string> = {
  mock: "পূর্ণ মক",
  subject: "বিষয়ভিত্তিক",
  custom: "কাস্টম",
  topic: "টপিক",
  practice: "অনুশীলন",
}

/**
 * A preset mock only ever consumes its own question count. Read that many rows
 * plus a margin (so the missing-answer / flagged filters cannot starve the
 * paper) instead of the whole track.
 */
const MOCK_POOL_MARGIN = 100

/** Relative time in Bengali with Bangla digits (keeps the screen free of English). */
function formatRelativeBn(iso: string | null | undefined): string {
  if (!iso) return "—"
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return "—"
  const diff = Date.now() - then
  if (diff < 60_000) return "এইমাত্র"
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return `${toBanglaDigits(minutes)} মিনিট আগে`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${toBanglaDigits(hours)} ঘণ্টা আগে`
  const days = Math.floor(hours / 24)
  return `${toBanglaDigits(days)} দিন আগে`
}

/** Duration in Bengali units (e.g. "১ ঘণ্টা ২০ মিনিট"). */
function formatDurationBn(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${toBanglaDigits(h)} ঘণ্টা ${toBanglaDigits(m)} মিনিট`
  if (m > 0) return `${toBanglaDigits(m)} মিনিট ${toBanglaDigits(s)} সেকেন্ড`
  return `${toBanglaDigits(s)} সেকেন্ড`
}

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
    /* The dialog shows an exact "after filters N found" count, so it needs the
       whole track — read through the paged loader rather than one 7 MB RPC. */
    loadTrackQuestionPool(track.id)
      .then((list) => {
        if (active) setQuestions(list)
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "প্রশ্ন লোড করা যায়নি")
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

  /** Start a full mock for a track straight from a ready-made card. */
  async function startPaper(paperTrackId: ExamTrackId) {
    if (!data) return
    const paperTrack = data.manifest.tracks.find((entry) => entry.id === paperTrackId)
    if (!paperTrack) return
    const paperPattern = data.patterns.find((entry) => entry.id === paperTrack.patternId) ?? null
    const mockCount = paperPattern?.questionCount ?? paperTrack.questionCount ?? 100
    setStarting(true)
    setError(null)
    try {
      /* A preset mock needs only `mockCount` rows, not the whole track — and the
         page is picked at random so the paper is not drawn from the oldest exams. */
      const list = await loadRandomQuestionPool({ trackIds: [paperTrackId], need: mockCount + MOCK_POOL_MARGIN })
      let paperPool = list.filter((question) => question.answer !== null)
      if (settings.skipFlagged) {
        paperPool = paperPool.filter(
          (question) => !question.flags.includes("answer-conflict") && !question.flags.includes("missing-answer"),
        )
      }
      if (settings.skipDuplicates) paperPool = paperPool.filter((question) => !question.flags.includes("duplicate"))
      if (paperPool.length === 0) return
      const attempt = buildAttempt({
        type: "mock",
        track: paperTrack,
        title: `${paperTrack.nameBn || paperTrack.name} — পূর্ণ মক`,
        pool: paperPool,
        config: {
          questionCount: mockCount,
          durationMinutes: paperPattern?.durationMinutes ?? 60,
          negativeMarkPerWrong: paperPattern?.negativeMarkPerWrong ?? 0.5,
          marksPerQuestion: paperPattern?.marksPerQuestion ?? 1,
          shuffleQuestions: true,
          shuffleOptions: false,
          reviewAllowed: true,
          showExplanationImmediately: false,
        },
        subject: null,
      })
      await saveAttempt(attempt)
      navigate(`/exams/${attempt.id}`)
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "প্রশ্ন লোড করা যায়নি")
    } finally {
      setStarting(false)
    }
  }

  async function start() {
    if (!track) return
    setStarting(true)
    try {
      const type: AttemptType = scope === "mock" ? "mock" : scope === "subject" ? "subject" : "custom"
      const subjectLabel = subjectId === "all" ? null : data?.manifest.subjects.find((entry) => entry.id === subjectId)?.nameBn
      const attempt = buildAttempt({
        type,
        track,
        title:
          scope === "mock"
            ? `${track.nameBn || track.name} — পূর্ণ মক`
            : `${track.nameBn || track.name} — ${subjectLabel ?? "মিশ্র"} পরীক্ষা`,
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
        title="পরীক্ষা"
        eyebrow="সময়বদ্ধ অনুশীলন"
        description="পূর্ণ মক, বিষয়ভিত্তিক ও কাস্টম প্রশ্নপত্র। প্রতিটি পরীক্ষা সংরক্ষিত থাকে, পরে চালিয়ে যাওয়া যায় এবং আপনার বেছে নেওয়া নম্বর-নিয়মে মূল্যায়ন হয়।"
        actions={
          <Button size="sm" className="bn" onClick={() => setOpen(true)}>
            <PlusIcon className="size-3.5" />
            নতুন পরীক্ষা
          </Button>
        }
      />

      <section className="space-y-3">
        <div className="min-w-0">
          <h2 className="bn text-[16px] font-semibold tracking-tight">প্রস্তুত পরীক্ষা</h2>
          <p className="bn mt-0.5 text-[13px] text-muted-foreground">
            এক ট্যাপেই পুরো মক শুরু করুন। শুরু করলে টাইমার চালু হয়ে যাবে।
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data?.manifest.tracks.map((entry) => {
            const trackPattern = data.patterns.find((item) => item.id === entry.patternId) ?? null
            const questionCount = trackPattern?.questionCount ?? entry.questionCount
            const duration = trackPattern?.durationMinutes ?? 60
            const negative = trackPattern?.negativeMarkPerWrong ?? 0
            return (
              <Card key={entry.id}>
                <CardHeader>
                  <CardTitle className="bn text-[15px]">{entry.nameBn || entry.name}</CardTitle>
                  <CardDescription className="bn">{entry.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="bn tabular">
                      {toBanglaDigits(questionCount)}টি প্রশ্ন
                    </Badge>
                    <Badge variant="outline" className="bn tabular">
                      {toBanglaDigits(duration)} মিনিট
                    </Badge>
                    {negative > 0 ? (
                      <Badge variant="outline" className="bn tabular">
                        প্রতি ভুলে −{toBanglaDigits(negative)}
                      </Badge>
                    ) : null}
                  </div>
                  <Button className="bn w-full" onClick={() => void startPaper(entry.id)} disabled={starting}>
                    <PlayIcon className="size-3.5" />
                    শুরু করুন
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {inProgress.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="bn">চলমান পরীক্ষা</CardTitle>
            <CardDescription className="bn">স্বয়ংক্রিয়ভাবে সংরক্ষিত — যেখানে থেমেছিলেন সেখান থেকে চালিয়ে যান।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {inProgress.map((attempt) => {
              const progress = attemptProgress(attempt)
              return (
                <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{attempt.title}</p>
                    <p className="bn text-[12.5px] text-muted-foreground tabular">
                      {toBanglaDigits(progress.answered)}/{toBanglaDigits(progress.total)} উত্তর দেওয়া হয়েছে · শুরু{" "}
                      {formatRelativeBn(attempt.startedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="xs" variant="ghost" onClick={() => void deleteAttempt(attempt.id)} aria-label="পরীক্ষা মুছুন">
                      <TrashIcon className="size-3.5" />
                    </Button>
                    <Button asChild size="xs" className="bn">
                      <Link to={`/exams/${attempt.id}`}>
                        <PlayIcon className="size-3" />
                        চালিয়ে যান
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
          <CardTitle className="bn">পরীক্ষার ইতিহাস</CardTitle>
          <CardDescription className="bn">
            {toBanglaDigits(submitted.length)}টি পরীক্ষা জমা দেওয়া হয়েছে।
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {submitted.length === 0 ? (
            <div className="p-3">
              <EmptyState
                icon={TrophyIcon}
                title="এখনো কোনো পরীক্ষা দেওয়া হয়নি"
                description="একটি পূর্ণ বিসিএস মক দিয়ে শুরু করুন, বা ছোট করে ৩০ প্রশ্নের বিষয়ভিত্তিক পরীক্ষা নিন।"
                action={
                  <Button size="sm" className="bn" onClick={() => setOpen(true)}>
                    পরীক্ষা সাজান
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="bg-muted/50 text-left text-[12px] uppercase tracking-[0.05em] text-muted-foreground">
                  <tr>
                    <th className="bn px-4 py-3 font-medium">পরীক্ষা</th>
                    <th className="bn px-4 py-3 font-medium">তারিখ</th>
                    <th className="bn px-4 py-3 text-right font-medium">স্কোর</th>
                    <th className="bn px-4 py-3 text-right font-medium">সঠিকতা</th>
                    <th className="bn px-4 py-3 text-right font-medium">সময়</th>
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
                        <span className="bn ml-1.5">
                          <Badge variant="outline">{TYPE_LABEL[attempt.type]}</Badge>
                        </span>
                      </td>
                      <td className="bn px-4 py-3 text-muted-foreground">{formatRelativeBn(attempt.submittedAt)}</td>
                      <td className="px-4 py-3 text-right tabular">
                        {attempt.result
                          ? `${toBanglaDigits(attempt.result.obtainedMarks)} / ${toBanglaDigits(attempt.result.totalMarks)}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular">
                        {toBanglaDigits(formatPercent(attempt.result?.accuracy ?? 0))}
                      </td>
                      <td className="px-4 py-3 text-right tabular text-muted-foreground">
                        {formatDurationBn(attempt.result?.timeConsumedSeconds ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => void deleteAttempt(attempt.id)}
                          aria-label="পরীক্ষা মুছুন"
                        >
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
            <DialogTitle className="bn">নতুন পরীক্ষা</DialogTitle>
            <DialogDescription className="bn">
              নিচের পরীক্ষা-নমুনা থেকেই নম্বর-নিয়ম নেওয়া হয়; চাইলে এই পরীক্ষার জন্য প্রতিটি মান বদলে নিতে পারেন।
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label className="bn">পরীক্ষা</Label>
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
                        {entry.nameBn || entry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2.5">
                <Label className="bn">ধরন</Label>
                <Select value={scope} onValueChange={(value) => setScope(value as Scope)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mock">পূর্ণ মক</SelectItem>
                    <SelectItem value="subject">বিষয়ভিত্তিক পরীক্ষা</SelectItem>
                    <SelectItem value="custom">কাস্টম</SelectItem>
                    <SelectItem value="topic" disabled>
                      টপিক পরীক্ষা — টপিক-ভিত্তিক প্রশ্ন নেই
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {scope !== "mock" ? (
              <div className="space-y-2.5">
                <Label className="bn">বিষয়</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">মিশ্র (সব বিষয়)</SelectItem>
                    {data?.manifest.subjects
                      .filter((subject) => track?.subjects.includes(subject.id))
                      .map((subject) => (
                        <SelectItem key={subject.id} value={subject.id}>
                          {subject.nameBn || subject.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2.5">
                <Label htmlFor="exam-count" className="bn">
                  প্রশ্নসংখ্যা
                </Label>
                <Input
                  id="exam-count"
                  type="number"
                  min={1}
                  value={config.questionCount}
                  onChange={(event) =>
                    setConfig({ ...config, questionCount: Number(event.target.value) || 1 })
                  }
                />
                <p className="bn text-[12px] text-muted-foreground">
                  {loading ? "প্রশ্ন লোড হচ্ছে…" : `ফিল্টারের পর ${toBanglaDigits(pool.length)}টি পাওয়া গেছে`}
                </p>
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="exam-minutes" className="bn">
                  সময় (মিনিট)
                </Label>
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
                <p className="bn text-[12px] text-muted-foreground">নির্ধারিত সময় শেষ হলে স্বয়ংক্রিয়ভাবে জমা হবে।</p>
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="exam-negative" className="bn">
                  প্রতি ভুলে নেগেটিভ
                </Label>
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
                <Label htmlFor="exam-marks" className="bn">
                  প্রতি প্রশ্নে নম্বর
                </Label>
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

            <div className="space-y-3 rounded-md border bg-muted/30 px-2.5 py-2.5">
              <div className="flex items-start gap-2">
                <Switch
                  id="shuffle-questions"
                  checked={config.shuffleQuestions}
                  onCheckedChange={(checked) => setConfig({ ...config, shuffleQuestions: checked })}
                />
                <Label htmlFor="shuffle-questions" className="bn text-[13px]">
                  প্রশ্নের ক্রম এলোমেলো করুন
                </Label>
              </div>
              <div className="flex items-start gap-2">
                <Switch
                  id="shuffle-options"
                  checked={config.shuffleOptions}
                  onCheckedChange={(checked) => setConfig({ ...config, shuffleOptions: checked })}
                />
                <Label htmlFor="shuffle-options" className="bn text-[13px]">
                  প্রতিটি প্রশ্নের অপশন এলোমেলো করুন
                </Label>
              </div>
              <div className="flex items-start gap-2">
                <Switch
                  id="review-allowed"
                  checked={config.reviewAllowed}
                  onCheckedChange={(checked) => setConfig({ ...config, reviewAllowed: checked })}
                />
                <Label htmlFor="review-allowed" className="bn text-[13px]">
                  জমা দেওয়ার পর পূর্ণ উত্তর রিভিউ দেখান
                </Label>
              </div>
            </div>

            {pattern ? (
              <p className="bn flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                <ClockIcon className="mt-0.5 size-3 shrink-0" />
                {pattern.name}: {toBanglaDigits(pattern.questionCount)}টি প্রশ্ন · {toBanglaDigits(pattern.durationMinutes)}{" "}
                মিনিট · প্রতি ভুলে −{toBanglaDigits(pattern.negativeMarkPerWrong)}। {pattern.note}
              </p>
            ) : null}
            {error ? <p className="bn text-[12.5px] text-destructive">{error}</p> : null}
            {loading ? <LoadingState label="প্রশ্ন লোড হচ্ছে…" /> : null}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" className="bn" onClick={() => setOpen(false)}>
              বাতিল
            </Button>
            <Button size="sm" className="bn" onClick={() => void start()} disabled={loading || starting || pool.length === 0}>
              <PlayIcon className="size-3.5" />
              পরীক্ষা শুরু করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {data && data.attempts.length === 0 ? (
        <p className="bn text-[12.5px] leading-relaxed text-muted-foreground">
          টিপস: এই নমুনাগুলো কেবল প্রিসেট। আপনার সার্কুলার আলাদা হলে শুরু করার আগে প্রশ্নসংখ্যা, সময় বা নেগেটিভ নম্বর বদলে নিন — প্রতিটি
          পরীক্ষা নিজের নিয়ম সংরক্ষণ করে।
        </p>
      ) : null}
    </div>
  )
}
