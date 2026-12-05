import {
  BookmarkIcon,
  ChevronDownIcon,
  ListChecksIcon,
  PlayIcon,
  RotateCcwIcon,
  Settings2Icon,
  ShuffleIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import { PageHeader } from "@/components/common/page-header"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { isRevisionDue } from "@/lib/analytics"
import { idbPut, STORES } from "@/lib/db/idb"
import { useTrackQuestions } from "@/lib/hooks/use-dataset"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, PracticeMode, Question } from "@/lib/types"
import { clamp, makeId, shuffle, toBanglaDigits } from "@/lib/utils"

export interface PracticeSession {
  id: string
  trackId: ExamTrackId
  subjectId: string | null
  mode: PracticeMode
  questionIds: string[]
  index: number
  answers: Record<string, number>
  startedAt: string
  updatedAt: string
}

const PRACTICE_KEY = "practice:current"

const MODES: { value: PracticeMode; label: string; description: string; icon: typeof PlayIcon }[] = [
  { value: "all", label: "সব প্রশ্ন", description: "স্কোপের প্রতিটি প্রশ্ন পরীক্ষার ক্রমে অনুশীলন করুন।", icon: PlayIcon },
  { value: "unanswered", label: "শুধু অনুত্তরিত", description: "যেসব প্রশ্নের উত্তর আপনি আগে কখনো দেননি।", icon: SparklesIcon },
  { value: "incorrect", label: "আগে ভুল হয়েছে", description: "যেসব প্রশ্নে আপনার শেষ উত্তরটি ভুল হয়েছিল।", icon: SparklesIcon },
  { value: "bookmarked", label: "সংরক্ষিত", description: "প্রশ্নব্যাংক থেকে সংরক্ষিত সব প্রশ্ন।", icon: BookmarkIcon },
  { value: "random", label: "এলোমেলো মিশ্রণ", description: "পুরো স্কোপ থেকে এলোমেলোভাবে বাছাই করা নমুনা।", icon: ShuffleIcon },
]

export function PracticePage() {
  const { data, settings, updateSettings } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()

  const initialTrack = (params.get("track") as ExamTrackId | null) ?? settings.activeTrack
  const requestedMode = params.get("mode") as PracticeMode | null
  const [trackId, setTrackId] = useState<ExamTrackId>(initialTrack)
  const [subjectId, setSubjectId] = useState<string>(params.get("subject") ?? "all")
  const [mode, setMode] = useState<PracticeMode>(
    requestedMode && MODES.some((entry) => entry.value === requestedMode) ? requestedMode : "all",
  )
  const [count, setCount] = useState(20)

  const { status, data: questions, error, reload } = useTrackQuestions(trackId)

  useEffect(() => {
    if (trackId !== settings.activeTrack) void updateSettings({ activeTrack: trackId })
    // Only persist the track choice; do not fight the user's other settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId])

  const scope = useMemo(() => {
    if (!questions) return []
    return subjectId === "all" ? questions : questions.filter((question) => question.subject === subjectId)
  }, [questions, subjectId])

  const computePool = useCallback(
    (modeValue: PracticeMode): Question[] => {
      const states = data?.questionStates ?? new Map()
      let items = scope.filter((question) => question.answer !== null)
      if (settings.skipFlagged) {
        items = items.filter(
          (question) => !question.flags.includes("missing-answer") && !question.flags.includes("answer-conflict"),
        )
      }
      if (settings.skipDuplicates) {
        items = items.filter((question) => !question.flags.includes("duplicate"))
      }
      switch (modeValue) {
        case "unanswered":
          return items.filter((question) => !states.has(question.id))
        case "incorrect":
          return items.filter((question) => states.get(question.id)?.lastResult === "incorrect")
        case "bookmarked":
          return items.filter((question) => data?.bookmarks.has(question.id))
        case "revision-due":
          return items.filter((question) => {
            const state = states.get(question.id)
            return state ? isRevisionDue(state) : false
          })
        case "random":
        case "all":
        default:
          return items
      }
    },
    [scope, data?.questionStates, data?.bookmarks, settings.skipDuplicates, settings.skipFlagged],
  )

  const pool = useMemo(() => computePool(mode), [computePool, mode])
  const totalAvailable = useMemo(() => computePool("all").length, [computePool])
  const wrongCount = useMemo(() => computePool("incorrect").length, [computePool])
  const unansweredCount = useMemo(() => computePool("unanswered").length, [computePool])
  const bookmarkCount = useMemo(() => computePool("bookmarked").length, [computePool])

  const availableSubjects = useMemo(() => {
    const present = new Set(scope.map((question) => question.subject))
    return data?.manifest.subjects.filter((subject) => present.has(subject.id) || subjectId === subject.id) ?? []
  }, [scope, data?.manifest.subjects, subjectId])

  const allSubjectOptions = useMemo(() => {
    const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
    return data?.manifest.subjects.filter((subject) => track?.subjects.includes(subject.id)) ?? []
  }, [data?.manifest, trackId])

  const trackLabel = data?.manifest.tracks.find((entry) => entry.id === trackId)?.nameBn || "নির্বাচিত ট্র্যাক"
  const selectedSubject = allSubjectOptions.find((entry) => entry.id === subjectId)
  const subjectLabel =
    subjectId === "all" ? "সব বিষয়" : selectedSubject?.nameBn || selectedSubject?.name || "নির্বাচিত বিষয়"

  async function start(overrides?: { mode?: PracticeMode; count?: number }) {
    const useMode = overrides?.mode ?? mode
    const useCount = overrides?.count ?? count
    const source = computePool(useMode)
    const questionsToUse = useMode === "random" ? shuffle(source) : source
    const selected = questionsToUse.slice(0, clamp(useCount, 1, Math.max(1, questionsToUse.length)))
    if (selected.length === 0) return
    const session: PracticeSession = {
      id: makeId("practice"),
      trackId,
      subjectId: subjectId === "all" ? null : subjectId,
      mode: useMode,
      questionIds: selected.map((question) => question.id),
      index: 0,
      answers: {},
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await idbPut(STORES.kv, { id: PRACTICE_KEY, value: session })
    navigate(`/practice/session?mode=${useMode}${subjectId !== "all" ? `&subject=${subjectId}` : ""}`)
  }

  const ready = status === "ready"

  return (
    <div className="space-y-4">
      <PageHeader
        title="অনুশীলন"
        eyebrow="উত্তর দিয়ে শেখা"
        description="প্রতিটি উত্তরের সঙ্গে সঙ্গে ফলাফল ও মূল ব্যাখ্যা দেখুন। অনুশীলনের ফলাফলই আপনার সঠিকতা, দুর্বল বিষয় ও রিভিশনের হিসাব তৈরি করে।"
      />

      <Card>
        <CardHeader>
          <CardTitle className="bn">দ্রুত অনুশীলন শুরু করুন</CardTitle>
          <CardDescription className="bn">এক ট্যাপেই শুরু করুন — কোনো সেটআপ লাগবে না।</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button
            size="lg"
            className="bn w-full"
            onClick={() => void start({ mode: "random", count: 20 })}
            disabled={!ready || totalAvailable === 0}
          >
            <PlayIcon className="size-4" />
            আজকের ২০টি প্রশ্ন শুরু করুন
          </Button>

          <div className="grid gap-2 sm:grid-cols-3">
            <Button
              variant="outline"
              className="bn justify-start"
              onClick={() => void start({ mode: "incorrect", count: 20 })}
              disabled={!ready || wrongCount === 0}
            >
              <RotateCcwIcon className="size-3.5 text-warning" />
              আগে ভুল হয়েছে ({toBanglaDigits(wrongCount)})
            </Button>
            <Button
              variant="outline"
              className="bn justify-start"
              onClick={() => void start({ mode: "unanswered", count: 20 })}
              disabled={!ready || unansweredCount === 0}
            >
              <ListChecksIcon className="size-3.5 text-primary" />
              শুধু অনুত্তরিত ({toBanglaDigits(unansweredCount)})
            </Button>
            <Button
              variant="outline"
              className="bn justify-start"
              onClick={() => void start({ mode: "bookmarked", count: 20 })}
              disabled={!ready || bookmarkCount === 0}
            >
              <BookmarkIcon className="size-3.5 text-primary" />
              সংরক্ষিত ({toBanglaDigits(bookmarkCount)})
            </Button>
          </div>

          <p className="bn text-[13px] leading-relaxed text-muted-foreground">
            {status === "loading"
              ? "প্রশ্ন লোড হচ্ছে…"
              : `${toBanglaDigits(totalAvailable)}টি প্রশ্ন আছে এই স্কোপে (${trackLabel} · ${subjectLabel})`}
            {ready && subjectId === "all" && availableSubjects.length > 0
              ? ` · ${toBanglaDigits(availableSubjects.length)}টি বিষয়জুড়ে`
              : null}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="bn">নিজের মতো সাজান</CardTitle>
            <CardDescription className="bn">
              চাইলে ট্র্যাক, বিষয়, ধরন ও প্রশ্নসংখ্যা বদলে নিন — তারপর অনুশীলন শুরু করুন।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <details className="group rounded-lg border bg-muted/20 px-3 py-2.5">
              <summary className="bn flex cursor-pointer list-none items-center justify-between gap-2 text-[14px] font-medium [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <SlidersHorizontalIcon className="size-4 text-muted-foreground" />
                  স্কোপ, ধরন ও প্রশ্নসংখ্যা
                </span>
                <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-3 pt-3.5">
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
                        {data?.manifest.tracks.map((track) => (
                          <SelectItem key={track.id} value={track.id}>
                            {track.nameBn || track.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2.5">
                    <Label className="bn">বিষয়</Label>
                    <Select value={subjectId} onValueChange={setSubjectId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">এই ট্র্যাকের সব বিষয়</SelectItem>
                        {allSubjectOptions.map((subject) => (
                          <SelectItem key={subject.id} value={subject.id}>
                            {subject.nameBn || subject.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label className="bn">ধরন</Label>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {MODES.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setMode(option.value)}
                        className={
                          mode === option.value
                            ? "rounded-md border border-primary bg-primary/[0.06] px-2.5 py-2 text-left ring-1 ring-primary/20"
                            : "rounded-md border px-2.5 py-2 text-left hover:bg-accent/40"
                        }
                      >
                        <span className="bn flex items-center gap-1.5 text-[14px] font-medium">
                          <option.icon className="size-3.5" />
                          {option.label}
                        </span>
                        <span className="bn mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">
                          {option.description}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label htmlFor="practice-count" className="bn">
                    কতটি প্রশ্ন
                  </Label>
                  <Input
                    id="practice-count"
                    type="number"
                    min={1}
                    max={200}
                    value={count}
                    onChange={(event) => setCount(Number(event.target.value) || 1)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div className="bn text-[13px] text-muted-foreground">
                    {status === "loading"
                      ? "প্রশ্ন লোড হচ্ছে…"
                      : `${toBanglaDigits(pool.length)}টি প্রশ্ন পাওয়া গেছে এই সেটিংসে`}
                  </div>
                  <Button className="bn" onClick={() => void start()} disabled={!ready || pool.length === 0}>
                    <PlayIcon className="size-3.5" />
                    এই সেটিংসে শুরু করুন
                  </Button>
                </div>
              </div>
            </details>

            <details className="group rounded-lg border bg-muted/20 px-3 py-2.5">
              <summary className="bn flex cursor-pointer list-none items-center justify-between gap-2 text-[14px] font-medium [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <Settings2Icon className="size-4 text-muted-foreground" />
                  অ্যাডভান্সড
                </span>
                <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-3 pt-3.5">
                <div className="flex items-start gap-2.5">
                  <Switch
                    id="skip-duplicates"
                    checked={settings.skipDuplicates}
                    onCheckedChange={(checked) => void updateSettings({ skipDuplicates: checked })}
                  />
                  <div className="space-y-0.5">
                    <Label htmlFor="skip-duplicates" className="bn text-[13px]">
                      ডুপ্লিকেট প্রশ্ন বাদ দিন
                    </Label>
                    <p className="bn text-[12px] leading-relaxed text-muted-foreground">
                      একই প্রশ্ন একাধিকবার থাকলে শুধু একটি রাখা হবে।
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Switch
                    id="skip-flagged"
                    checked={settings.skipFlagged}
                    onCheckedChange={(checked) => void updateSettings({ skipFlagged: checked })}
                  />
                  <div className="space-y-0.5">
                    <Label htmlFor="skip-flagged" className="bn text-[13px]">
                      সমস্যাযুক্ত প্রশ্ন বাদ দিন
                    </Label>
                    <p className="bn text-[12px] leading-relaxed text-muted-foreground">
                      যেসব প্রশ্নে উত্তর নেই বা উত্তর নিয়ে দ্বন্দ্ব আছে সেগুলো বাদ যাবে।
                    </p>
                  </div>
                </div>
              </div>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="bn">অনুশীলন কীভাবে কাজ করে</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5 text-[13px] leading-relaxed text-muted-foreground">
            <p className="bn">প্রতিটি উত্তর সঙ্গে সঙ্গে যাচাই হয় এবং ডেটাসেটে সংরক্ষিত মূল ব্যাখ্যাটি দেখানো হয়।</p>
            <p className="bn">ভুল উত্তর সংরক্ষিত হয়, রিভিশনে দেখা যায় এবং ওই বিষয়ের সঠিকতা কমায়।</p>
            <p className="bn">অনুশীলন কোনো পরীক্ষার অ্যাটেম্পট তৈরি করে না, তাই আপনার পরীক্ষার ইতিহাস পরিষ্কার থাকে।</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Badge variant="outline" className="bn">
                টাইমার নেই
              </Badge>
              <Badge variant="outline" className="bn">
                সঙ্গে সঙ্গে ফলাফল
              </Badge>
              <Badge variant="outline" className="bn">
                পরে চালিয়ে যাওয়া যায়
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {status === "error" ? <ErrorState message={error ?? "প্রশ্ন লোড করা যায়নি"} onRetry={reload} /> : null}
      {status === "loading" ? <LoadingState label="অনুশীলনের প্রশ্ন লোড হচ্ছে…" /> : null}
    </div>
  )
}
