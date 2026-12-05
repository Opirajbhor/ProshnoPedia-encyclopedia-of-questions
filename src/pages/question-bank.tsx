import { BookmarkIcon, CheckIcon, FilterXIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { QuestionCard } from "@/components/common/question-card"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { fetchExamSets, fetchQuestionPage, fetchSyllabus } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, Question } from "@/lib/types"
import { cn, toBanglaDigits } from "@/lib/utils"

const PAGE_SIZE = 20

const TRACK_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "সব পরীক্ষা" },
  { value: "bcs", label: "বিসিএস প্রিলিমিনারি" },
  { value: "ntrca-school", label: "এনটিআরসি — স্কুল" },
  { value: "ntrca-school2", label: "এনট্রসি — স্কুল-২" },
  { value: "ntrca-college", label: "এনটিআরসি — কলেজ" },
]

function CheckRow({
  label,
  checked,
  onChange,
  dimmed,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  dimmed?: boolean
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[14px] hover:bg-accent/50",
        dimmed && !checked && "opacity-55",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-3.5 shrink-0 accent-primary"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </label>
  )
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="bn px-2.5 text-[12.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

/** One sideways-scrolling line of choice chips — the phone way to change the reading scope. */
function ChipRow({
  title,
  options,
  value,
  onSelect,
}: {
  title: string
  options: { value: string; label: string }[]
  value: string
  onSelect: (value: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <p className="bn px-0.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{title}</p>
      <div role="group" aria-label={title} className="-mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 pb-0.5">
        {options.map((option) => {
          const active = option.value === value
          return (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              onClick={() => onSelect(option.value)}
              className="bn shrink-0 rounded-full"
            >
              {option.label}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

interface FiltersProps {
  track: string
  setTrack: (value: string) => void
  subject: string
  setSubject: (value: string) => void
  exam: string
  setExam: (value: string) => void
  years: number[]
  selectedYears: Set<number>
  toggleYear: (year: number) => void
  topics: string[]
  selectedTopics: Set<string>
  toggleTopic: (topic: string) => void
  subjectOptions: { id: string; name: string }[]
  examOptions: string[]
  bookmarkedOnly: boolean
  setBookmarkedOnly: (value: boolean) => void
  learnedOnly: boolean
  setLearnedOnly: (value: boolean) => void
  flaggedOnly: boolean
  setFlaggedOnly: (value: boolean) => void
  hasFilters: boolean
  onReset: () => void
  /** True on phones, where track / subject / paper already live in the always-visible chip rows. */
  secondaryOnly?: boolean
}

function FiltersPanel(props: FiltersProps) {
  return (
    <div className="space-y-4">
      {props.secondaryOnly ? null : (
        <div className="flex items-center justify-between">
          <p className="bn flex items-center gap-1.5 text-[14.5px] font-semibold">
            <SlidersHorizontalIcon className="size-3.5 text-muted-foreground" />
            ফিল্টার
          </p>
          {props.hasFilters ? (
            <Button size="xs" variant="ghost" onClick={props.onReset} className="bn">
              <FilterXIcon className="size-3.5" />
              মুছুন
            </Button>
          ) : null}
        </div>
      )}

      {props.secondaryOnly ? null : (
        <div className="space-y-2">
        <p className="bn px-2.5 text-[12.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">পরীক্ষা</p>
        <Select
          value={props.track}
          onValueChange={(value) => {
            props.setTrack(value)
            props.setSubject("all")
            props.setExam("all")
          }}
        >
          <SelectTrigger aria-label="পরীক্ষা" className="bn h-9">
            <SelectValue placeholder="পরীক্ষা" />
          </SelectTrigger>
          <SelectContent>
            {TRACK_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value} className="bn">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={props.subject} onValueChange={props.setSubject}>
          <SelectTrigger aria-label="বিষয়" className="bn h-9">
            <SelectValue placeholder="বিষয়" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="bn">
              সব বিষয়
            </SelectItem>
            {props.subjectOptions.map((entry) => (
              <SelectItem key={entry.id} value={entry.id} className="bn">
                {entry.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={props.exam} onValueChange={props.setExam}>
          <SelectTrigger aria-label="প্রশ্নপত্র" className="bn h-9">
            <SelectValue placeholder="প্রশ্নপত্র" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="bn">
              সব প্রশ্নপত্র
            </SelectItem>
            {props.examOptions.map((entry) => (
              <SelectItem key={entry} value={entry}>
                {entry}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        </div>
      )}

      <FilterGroup title="টপিক">
        {props.topics.length === 0 ? (
          <p className="bn px-2.5 text-[13px] leading-relaxed text-muted-foreground">
            টপিক ফিল্টার দেখতে উপরে একটি বিষয় বেছে নিন।
          </p>
        ) : (
          <>
            <div className="max-h-56 overflow-y-auto pr-1">
              {props.topics.map((topic) => (
                <CheckRow
                  key={topic}
                  label={topic}
                  checked={props.selectedTopics.has(topic)}
                  onChange={() => props.toggleTopic(topic)}
                />
              ))}
            </div>
            <p className="bn px-2.5 pt-1 text-[12px] leading-relaxed text-muted-foreground">
              আমদানি করা ডেটাসেটে টপিক আলাদা করা নেই — টপিকের নাম প্রশ্ন ও ব্যাখ্যার সাথে মিলিয়ে খোঁজা হয়।
            </p>
          </>
        )}
      </FilterGroup>

      {props.years.length > 0 ? (
        <FilterGroup title="সাল">
          <div className="max-h-44 overflow-y-auto pr-1">
            {props.years.map((year) => (
              <CheckRow
                key={year}
                label={toBanglaDigits(year)}
                checked={props.selectedYears.has(year)}
                onChange={() => props.toggleYear(year)}
              />
            ))}
          </div>
        </FilterGroup>
      ) : null}

      <FilterGroup title="অন্যান্য">
        <CheckRow label="শুধু সংরক্ষণ করা" checked={props.bookmarkedOnly} onChange={props.setBookmarkedOnly} />
        <CheckRow label="শুধু শেখা হয়েছে" checked={props.learnedOnly} onChange={props.setLearnedOnly} />
        <CheckRow label="শুধু চিহ্নিত রেকর্ড" checked={props.flaggedOnly} onChange={props.setFlaggedOnly} />
      </FilterGroup>

      <p className="bn rounded-lg border bg-muted/40 px-2.5 py-2 text-[12.5px] leading-relaxed text-muted-foreground">
        উৎস ডেটাসেটে প্রশ্নের কঠিনতা দেওয়া নেই, তাই কঠিনতা ফিল্টার নেই।
      </p>
    </div>
  )
}

export function QuestionBankPage() {
  const { data, settings, toggleBookmark, setLearned } = useApp()
  const [params] = useSearchParams()

  const [track, setTrack] = useState<string>(params.get("track") ?? settings.activeTrack)
  const [subject, setSubject] = useState<string>(params.get("subject") ?? "all")
  const [exam, setExam] = useState<string>(params.get("exam") ?? "all")
  const [searchInput, setSearchInput] = useState<string>(params.get("q") ?? "")
  const [search, setSearch] = useState<string>(params.get("q") ?? "")
  const [selectedYears, setSelectedYears] = useState<Set<number>>(new Set())
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(() => {
    const topic = params.get("topic")
    return topic ? new Set([topic]) : new Set()
  })
  const [topicNames, setTopicNames] = useState<string[]>([])
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)
  const [learnedOnly, setLearnedOnly] = useState(false)
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})

  /* Typing should not fire a query per keystroke. */
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    setSearchInput(params.get("q") ?? "")
  }, [params])

  /* Topic names come from the syllabus: the question rows carry no topic. */
  useEffect(() => {
    if (!data || subject === "all") {
      setTopicNames([])
      return
    }
    const trackIds: ExamTrackId[] =
      track === "all"
        ? data.manifest.tracks.filter((entry) => entry.subjects.includes(subject)).map((entry) => entry.id)
        : [track as ExamTrackId]

    if (trackIds.length === 0) {
      setTopicNames([])
      return
    }

    let active = true
    Promise.all(trackIds.map((id) => fetchSyllabus(id).catch(() => null)))
      .then((syllabi) => {
        if (!active) return
        const names = syllabi
          .filter((syllabus) => syllabus !== null)
          .flatMap((syllabus) =>
            syllabus.subjects
              .filter((entry) => entry.id === subject)
              .flatMap((entry) =>
                entry.chapters.flatMap((chapter) => chapter.topics.map((topic) => topic.nameBn ?? topic.name)),
              ),
          )
        setTopicNames(Array.from(new Set(names)))
      })
      .catch(() => {
        if (active) setTopicNames([])
      })
    return () => {
      active = false
    }
  }, [data, track, subject])

  const bookmarkedIds = useMemo(() => Array.from(data?.bookmarks.keys() ?? []), [data?.bookmarks])
  const learnedIds = useMemo(
    () =>
      Array.from(data?.questionStates.values() ?? [])
        .filter((state) => state.learnedAt)
        .map((state) => state.questionId),
    [data?.questionStates],
  )

  const load = useCallback(async () => {
    if (!data) return
    setLoading(true)
    setError(null)
    try {
      const trackIds =
        track === "all"
          ? data.manifest.tracks.map((entry) => entry.id)
          : ([track as ExamTrackId].filter((id) => data.manifest.tracks.some((entry) => entry.id === id)) as ExamTrackId[])

      const result = await fetchQuestionPage({
        trackIds,
        subject: subject === "all" ? null : subject,
        examSet: exam === "all" ? null : exam,
        years: Array.from(selectedYears),
        topics: Array.from(selectedTopics),
        ids: bookmarkedOnly ? bookmarkedIds : learnedOnly ? learnedIds : undefined,
        search: search.trim() || null,
        flagsOnly: flaggedOnly,
        page,
        pageSize: PAGE_SIZE,
      })
      setRows(result.rows)
      setTotal(result.total)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "প্রশ্ন লোড করা যায়নি")
      setRows([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [
    data,
    track,
    subject,
    exam,
    search,
    selectedYears,
    selectedTopics,
    bookmarkedOnly,
    learnedOnly,
    flaggedOnly,
    bookmarkedIds,
    learnedIds,
    page,
  ])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setPage(0)
  }, [track, subject, exam, search, bookmarkedOnly, learnedOnly, flaggedOnly, selectedYears, selectedTopics])

  const subjectOptions = useMemo(
    () =>
      (data?.manifest.subjects ?? [])
        .filter((entry) =>
          track === "all"
            ? Object.keys(entry.counts).length > 0
            : (entry.counts[track as ExamTrackId] ?? 0) > 0,
        )
        .map((entry) => ({ id: entry.id, name: entry.nameBn ?? entry.name })),
    [data?.manifest.subjects, track],
  )

  const [examOptions, setExamOptions] = useState<string[]>([])

  /* Paper titles come from exam_sets; the paged query never sees the whole track. */
  useEffect(() => {
    if (!data) return
    let active = true
    fetchExamSets(track === "all" ? null : (track as ExamTrackId))
      .then((sets) => {
        if (active) setExamOptions(Array.from(new Set(sets.map((set) => set.title))))
      })
      .catch(() => {
        if (active) setExamOptions([])
      })
    return () => {
      active = false
    }
  }, [data, track])

  const availableYears = useMemo(() => {
    const entry = data?.manifest.tracks.find((row) => row.id === track)
    if (entry) return entry.years
    return Array.from(new Set((data?.manifest.tracks ?? []).flatMap((row) => row.years))).sort((a, b) => b - a)
  }, [data?.manifest.tracks, track])

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters =
    track !== settings.activeTrack ||
    subject !== "all" ||
    exam !== "all" ||
    search !== "" ||
    bookmarkedOnly ||
    learnedOnly ||
    flaggedOnly ||
    selectedYears.size > 0 ||
    selectedTopics.size > 0

  function toggle<T>(set: Set<T>, value: T, apply: (next: Set<T>) => void) {
    const next = new Set(set)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    apply(next)
  }

  function resetFilters() {
    setTrack(settings.activeTrack)
    setSubject("all")
    setExam("all")
    setSearchInput("")
    setSearch("")
    setSelectedYears(new Set())
    setSelectedTopics(new Set())
    setBookmarkedOnly(false)
    setLearnedOnly(false)
    setFlaggedOnly(false)
  }

  const filterProps: FiltersProps = {
    track,
    setTrack,
    subject,
    setSubject,
    exam,
    setExam,
    years: availableYears,
    selectedYears,
    toggleYear: (year) => toggle(selectedYears, year, setSelectedYears),
    topics: topicNames,
    selectedTopics,
    toggleTopic: (topic) => toggle(selectedTopics, topic, setSelectedTopics),
    subjectOptions,
    examOptions,
    bookmarkedOnly,
    setBookmarkedOnly,
    learnedOnly,
    setLearnedOnly,
    flaggedOnly,
    setFlaggedOnly,
    hasFilters,
    onReset: resetFilters,
  }

  const subjectChipOptions = [
    { value: "all", label: "সব বিষয়" },
    ...subjectOptions.map((entry) => ({ value: entry.id, label: entry.name })),
  ]
  const examChipOptions = [
    { value: "all", label: "সব প্রশ্নপত্র" },
    ...examOptions.map((entry) => ({ value: entry, label: entry })),
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="প্রশ্নব্যাংক"
        eyebrow="আমদানি করা প্রশ্নপত্র"
        description={`বিসিএস ও এনটিআরসি ডেটাসেট থেকে আমদানি করা ${data ? toBanglaDigits(data.manifest.counts.total.toLocaleString()) : "—"} টি প্রশ্ন — মূল উত্তরপত্র ও ব্যাখ্যা সহ।`}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <div className="space-y-3.5 rounded-xl border bg-card p-4 shadow-card">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="প্রশ্ন বা ব্যাখ্যা খুঁজুন…"
                className="bn h-9 pl-9"
                aria-label="প্রশ্ন খুঁজুন"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              <Badge variant="outline" className="tabular">
                {loading ? "লোড হচ্ছে…" : `${toBanglaDigits(total.toLocaleString())} টি প্রশ্ন মিলেছে`}
              </Badge>
              {selectedTopics.size > 0 ? (
                <Badge variant="secondary" className="bn">
                  {toBanglaDigits(selectedTopics.size)} টপিক নির্বাচিত
                </Badge>
              ) : null}
              {selectedYears.size > 0 ? (
                <Badge variant="secondary" className="bn">
                  {toBanglaDigits(selectedYears.size)} সাল নির্বাচিত
                </Badge>
              ) : null}
              {learnedOnly ? (
                <Badge variant="success" className="bn">
                  শেখা হয়েছে
                </Badge>
              ) : null}
              {total > 0 ? (
                <span className="bn ml-auto tabular">
                  পাতা {toBanglaDigits(page + 1)} / {toBanglaDigits(pageCount)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Phones: the three reading filters are always visible, one scrollable chip row each. */}
          <div className="space-y-3 rounded-xl border bg-card p-3.5 shadow-card md:hidden">
            <div className="flex items-center justify-between">
              <p className="bn flex items-center gap-1.5 text-[14.5px] font-semibold">
                <SlidersHorizontalIcon className="size-3.5 text-muted-foreground" />
                ফিল্টার
              </p>
              {hasFilters ? (
                <Button size="xs" variant="ghost" onClick={resetFilters} className="bn">
                  <FilterXIcon className="size-3.5" />
                  মুছুন
                </Button>
              ) : null}
            </div>
            <ChipRow
              title="পরীক্ষা"
              options={TRACK_OPTIONS}
              value={track}
              onSelect={(value) => {
                setTrack(value)
                setSubject("all")
                setExam("all")
              }}
            />
            <ChipRow title="বিষয়" options={subjectChipOptions} value={subject} onSelect={setSubject} />
            <ChipRow title="প্রশ্নপত্র" options={examChipOptions} value={exam} onSelect={setExam} />
          </div>

          {/* Phones: the remaining refinements stay one tap away, never hidden behind the chips. */}
          <details className="rounded-xl border bg-card p-4 shadow-card md:hidden">
            <summary className="bn cursor-pointer text-[14px] font-medium text-muted-foreground">
              আরও ফিল্টার — বছর, টপিক, অন্যান্য
            </summary>
            <div className="pt-3">
              <FiltersPanel {...filterProps} secondaryOnly />
            </div>
          </details>

          {/* Tablets and small laptops keep the collapsible full panel. */}
          <details className="hidden rounded-xl border bg-card p-4 shadow-card md:block xl:hidden">
            <summary className="bn cursor-pointer text-[15px] font-semibold">ফিল্টার</summary>
            <div className="pt-3">
              <FiltersPanel {...filterProps} />
            </div>
          </details>

          {loading ? <LoadingState label="প্রশ্ন লোড হচ্ছে…" /> : null}
          {error ? <ErrorState message={error} /> : null}

          {!loading && !error && rows.length === 0 ? (
            <EmptyState
              icon={SearchIcon}
              title="এই ফিল্টারে কোনো প্রশ্ন নেই"
              description="অন্য বিষয় বা প্রশ্নপত্র বেছে নিন, লেখা মুছে দিন, বা ফিল্টার রিসেট করুন।"
              action={
                <Button size="sm" variant="outline" onClick={resetFilters} className="bn">
                  ফিল্টার রিসেট
                </Button>
              }
            />
          ) : null}

          <div className="space-y-4">
            {rows.map((question, index) => {
              const isRevealed = revealed[question.id] ?? false
              const isLearned = Boolean(data?.questionStates.get(question.id)?.learnedAt)
              const isBookmarked = data?.bookmarks.has(question.id) ?? false
              return (
                <QuestionCard
                  key={question.id}
                  question={question}
                  index={page * PAGE_SIZE + index}
                  compact
                  revealed={isRevealed}
                  learned={isLearned}
                  actions={
                    <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                      <Button
                        variant="success"
                        className="bn h-10 gap-2 rounded-lg px-4 text-[15px] font-semibold"
                        aria-pressed={isRevealed}
                        onClick={() => {
                          const nextRevealed = !isRevealed
                          setRevealed((current) => ({ ...current, [question.id]: nextRevealed }))
                          /* Reading the answer marks the question learned — that is a
                             deliberate effect, and the button says so. */
                          if (nextRevealed) void setLearned(question.id, true)
                        }}
                      >
                        <CheckIcon className="size-4" strokeWidth={2.5} />
                        {isRevealed ? "শেখা হয়েছে" : "উত্তর দেখুন — শেখা হিসেবে চিহ্নিত হবে"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={isBookmarked ? "secondary" : "outline"}
                        aria-pressed={isBookmarked}
                        title={isBookmarked ? "সংরক্ষণ সরান" : "সংরক্ষণ করুন"}
                        onClick={() => void toggleBookmark(question.id)}
                        className={cn("bn gap-1.5", isBookmarked && "text-primary")}
                      >
                        <BookmarkIcon className={cn("size-3.5", isBookmarked && "fill-current")} />
                        সংরক্ষণ
                      </Button>
                    </div>
                  }
                />
              )
            })}
          </div>

          {total > PAGE_SIZE ? (
            <div className="flex items-center justify-between">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 0 || loading}
                onClick={() => setPage((value) => value - 1)}
                className="bn"
              >
                পূর্ববর্তী
              </Button>
              <span className="text-[13px] tabular text-muted-foreground">
                {toBanglaDigits(page * PAGE_SIZE + 1)}–{toBanglaDigits(Math.min(total, (page + 1) * PAGE_SIZE))} /{" "}
                {toBanglaDigits(total)}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page + 1 >= pageCount || loading}
                onClick={() => setPage((value) => value + 1)}
                className="bn"
              >
                পরবর্তী
              </Button>
            </div>
          ) : null}

          {!loading && rows.length > 0 ? (
            <p className="bn flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
              <BookmarkIcon className="size-3" />
              প্রশ্ন সংরক্ষণ করলে সেটি রিভিশন তালিকায় যোগ হয়; উত্তর দেখলে প্রশ্নটি “শেখা হয়েছে” হিসেবে চিহ্নিত হয়।
            </p>
          ) : null}
        </div>

        <aside className="hidden xl:block">
          <div className="sticky top-[4.5rem] rounded-xl border bg-card p-4 shadow-card">
            <FiltersPanel {...filterProps} />
          </div>
        </aside>
      </div>
    </div>
  )
}
