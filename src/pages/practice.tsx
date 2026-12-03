import { BookmarkIcon, PlayIcon, ShuffleIcon, SparklesIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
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
import type { ExamTrackId, PracticeMode } from "@/lib/types"
import { clamp, makeId, shuffle } from "@/lib/utils"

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
  { value: "all", label: "All questions", description: "Work through every question in the scope, in exam order.", icon: PlayIcon },
  { value: "unanswered", label: "Unanswered only", description: "Questions you have never answered before.", icon: SparklesIcon },
  { value: "incorrect", label: "Previously wrong", description: "Only questions your last answer got wrong.", icon: SparklesIcon },
  { value: "bookmarked", label: "Bookmarked", description: "Everything you saved from the question bank.", icon: BookmarkIcon },
  { value: "random", label: "Random mix", description: "A shuffled sample from the whole scope.", icon: ShuffleIcon },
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

  const pool = useMemo(() => {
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
    switch (mode) {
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
        return items
      case "all":
      default:
        return items
    }
  }, [scope, data?.questionStates, data?.bookmarks, mode, settings.skipDuplicates, settings.skipFlagged])

  const availableSubjects = useMemo(() => {
    const present = new Set(scope.map((question) => question.subject))
    return data?.manifest.subjects.filter((subject) => present.has(subject.id) || subjectId === subject.id) ?? []
  }, [scope, data?.manifest.subjects, subjectId])

  const allSubjectOptions = useMemo(() => {
    const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
    return data?.manifest.subjects.filter((subject) => track?.subjects.includes(subject.id)) ?? []
  }, [data?.manifest, trackId])

  async function start() {
    const questionsToUse = mode === "random" ? shuffle(pool) : pool
    const selected = questionsToUse.slice(0, clamp(count, 1, Math.max(1, questionsToUse.length)))
    if (selected.length === 0) return
    const session: PracticeSession = {
      id: makeId("practice"),
      trackId,
      subjectId: subjectId === "all" ? null : subjectId,
      mode,
      questionIds: selected.map((question) => question.id),
      index: 0,
      answers: {},
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await idbPut(STORES.kv, { id: PRACTICE_KEY, value: session })
    navigate(`/practice/session?mode=${mode}${subjectId !== "all" ? `&subject=${subjectId}` : ""}`)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Practice"
        eyebrow="Learn by answering"
        description="Immediate feedback and the original explanation after every answer. Practice results feed your accuracy, weak-area and revision data."
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Practice scope</CardTitle>
            <CardDescription>Choose what to practise and how many questions to take.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label>Examination</Label>
                <Select value={trackId} onValueChange={(value) => {
                  setTrackId(value as ExamTrackId)
                  setSubjectId("all")
                }}>
                  <SelectTrigger>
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
              </div>

              <div className="space-y-2.5">
                <Label>Subject</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All subjects in this track</SelectItem>
                    {allSubjectOptions.map((subject) => (
                      <SelectItem key={subject.id} value={subject.id}>
                        {subject.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2.5">
              <Label>Mode</Label>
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
                    <span className="flex items-center gap-1.5 text-[14px] font-medium">
                      <option.icon className="size-3.5" />
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">
                      {option.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label htmlFor="practice-count">How many questions</Label>
                <Input
                  id="practice-count"
                  type="number"
                  min={1}
                  max={200}
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value) || 1)}
                />
              </div>
              <div className="flex flex-col justify-end gap-1.5 pb-1">
                <div className="flex items-center gap-2">
                  <Switch
                    id="skip-duplicates"
                    checked={settings.skipDuplicates}
                    onCheckedChange={(checked) => void updateSettings({ skipDuplicates: checked })}
                  />
                  <Label htmlFor="skip-duplicates" className="text-[13px]">
                    Skip duplicate questions
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="skip-flagged"
                    checked={settings.skipFlagged}
                    onCheckedChange={(checked) => void updateSettings({ skipFlagged: checked })}
                  />
                  <Label htmlFor="skip-flagged" className="text-[13px]">
                    Skip flagged records (missing/conflicting answers)
                  </Label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <div className="text-[13px] text-muted-foreground">
                {status === "loading" ? "Loading questions…" : `${pool.length.toLocaleString()} questions available in this scope`}
                {availableSubjects.length > 0 && subjectId === "all" ? (
                  <span className="ml-1">across {availableSubjects.length} subjects</span>
                ) : null}
              </div>
              <Button onClick={() => void start()} disabled={status !== "ready" || pool.length === 0}>
                <PlayIcon className="size-3.5" />
                Start practice
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>How practice works</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5 text-[13px] leading-relaxed text-muted-foreground">
            <p>
              Each answer is checked immediately and the source explanation is shown, exactly as stored in the dataset.
            </p>
            <p>Wrong answers are recorded, appear in Revision and lower the accuracy of that subject.</p>
            <p>Practice does not create an exam attempt, so your exam history stays clean.</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Badge variant="outline">No timer</Badge>
              <Badge variant="outline">Instant feedback</Badge>
              <Badge variant="outline">Resumable</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {status === "error" ? <ErrorState message={error ?? "Could not load questions"} onRetry={reload} /> : null}
      {status === "loading" ? <LoadingState label="Loading practice pool…" /> : null}
    </div>
  )
}
