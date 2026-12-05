import { ArrowRightIcon, ClipboardListIcon, LayersIcon, PlayIcon } from "lucide-react"
import { Link, useNavigate, useParams } from "react-router-dom"

import { PageHeader } from "@/components/common/page-header"
import { StatCard } from "@/components/common/stat-card"
import { SubjectCard } from "@/components/common/subject-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { computeSubjectPerformance } from "@/lib/analytics"
import { useAppData } from "@/lib/state/app-context"
import type { ExamTrackId } from "@/lib/types"
import { normalizeExamTitle, toBanglaDigits } from "@/lib/utils"

const NTRCA_LEVELS: { param: string; trackId: ExamTrackId; label: string }[] = [
  { param: "school", trackId: "ntrca-school", label: "স্কুল" },
  { param: "school-2", trackId: "ntrca-school2", label: "স্কুল-২" },
  { param: "college", trackId: "ntrca-college", label: "কলেজ" },
]

/** Papers read 10th → latest: the numeric ordinal decides, not the alphabet. */
function leadingOrdinal(title: string): number {
  const match = /^(\d+)/.exec(title)
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER
}

export function ExamOverviewPage({ trackId }: { trackId: "bcs" | "ntrca" }) {
  const data = useAppData()
  const navigate = useNavigate()
  const params = useParams<{ level?: string }>()
  const activeLevel = NTRCA_LEVELS.find((level) => level.param === params.level) ?? NTRCA_LEVELS[0]
  const resolvedTrackId: ExamTrackId = trackId === "bcs" ? "bcs" : activeLevel.trackId
  const track = data.manifest.tracks.find((entry) => entry.id === resolvedTrackId)

  if (!track) {
    return <p className="text-sm text-muted-foreground">এই পরীক্ষার ট্র্যাকটি ডেটাসেটে পাওয়া যায়নি।</p>
  }

  const performance = computeSubjectPerformance({
    manifest: data.manifest,
    inventory: data.inventory,
    questionStates: Array.from(data.questionStates.values()),
    trackId: resolvedTrackId,
  })

  const examSetMap = data.inventory
    .filter((entry) => entry.track === resolvedTrackId)
    .reduce((map, entry) => {
      const title = normalizeExamTitle(entry.examSet)
      const existing = map.get(title) ?? { examSet: title, year: entry.year, count: 0 }
      existing.count += 1
      if (existing.year === null) existing.year = entry.year
      map.set(title, existing)
      return map
    }, new Map<string, { examSet: string; year: number | null; count: number }>())

  const examSets = Array.from(examSetMap.values()).sort((a, b) => {
    const diff = leadingOrdinal(a.examSet) - leadingOrdinal(b.examSet)
    if (diff !== 0) return diff
    return (a.year ?? 0) - (b.year ?? 0)
  })

  const subjects = data.manifest.subjects.filter((subject) => (subject.counts[resolvedTrackId] ?? 0) > 0)
  const pattern = data.patterns.find((entry) => entry.id === track.patternId) ?? null
  const practised = performance.reduce((sum, row) => sum + row.practiced, 0)
  const yearsLabel =
    track.years.length > 0
      ? `${toBanglaDigits(track.years[0])}–${toBanglaDigits(track.years[track.years.length - 1])}`
      : "এখনো শুরু হয়নি"

  return (
    <div className="space-y-4">
      <PageHeader
        title={track.nameBn}
        eyebrow={trackId === "bcs" ? "বিসিএস প্রস্তুতি" : "এনটিআরসি প্রস্তুতি"}
        description={track.description}
        actions={
          <>
            <Button asChild size="sm" variant="outline" className="bn">
              <Link to={`/practice?track=${resolvedTrackId}`}>
                <PlayIcon className="size-3.5" />
                অনুশীলন
              </Link>
            </Button>
            <Button asChild size="sm" className="bn">
              <Link to={`/exams?track=${resolvedTrackId}`}>
                <ClipboardListIcon className="size-3.5" />
                পরীক্ষা দিন
              </Link>
            </Button>
          </>
        }
      />

      {trackId === "ntrca" ? (
        <Tabs
          value={activeLevel.param}
          onValueChange={(value) => navigate(value === "school" ? "/ntrca" : `/ntrca/${value}`)}
        >
          <TabsList>
            {NTRCA_LEVELS.map((level) => (
              <TabsTrigger key={level.param} value={level.param} className="bn">
                {level.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="প্রশ্ন"
          value={toBanglaDigits(track.questionCount.toLocaleString())}
          hint={`${toBanglaDigits(examSets.length)}টি প্রশ্নপত্র`}
          icon={LayersIcon}
        />
        <StatCard
          label="বিষয়"
          value={toBanglaDigits(subjects.length)}
          hint="উৎস ডেটাসেটে বিষয়ভিত্তিক শ্রেণিবিন্যাস"
        />
        <StatCard
          label="সাল"
          value={yearsLabel}
          hint={track.years.length > 0 ? `${toBanglaDigits(track.years.length)}টি আলাদা সাল` : "এই ট্র্যাকের জন্য উৎসে সাল দেওয়া নেই"}
        />
        <StatCard
          label="অনুশীলিত"
          value={practised > 0 ? toBanglaDigits(practised.toLocaleString()) : "এখনো শুরু হয়নি"}
          hint={practised > 0 ? `${toBanglaDigits(track.questionCount.toLocaleString())} প্রশ্নের মধ্যে` : "প্রশ্ন অনুশীলন করলে এখানে দেখা যাবে"}
        />
      </div>

      {pattern ? (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>{pattern.name}</CardTitle>
              <CardDescription className="bn">
                এই ট্র্যাকের ডিফল্ট পরীক্ষার ধরন। পরীক্ষা শুরু করার সময় প্রতিটি মান বদলানো যায়।
              </CardDescription>
            </div>
            <Badge variant="outline" className="bn">
              {toBanglaDigits(pattern.durationMinutes)} মিনিট
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-2 text-[13.5px] sm:grid-cols-4">
            <div className="rounded-lg border bg-muted/30 px-3 py-2">
              <p className="bn text-[12.5px] text-muted-foreground">প্রশ্ন সংখ্যা</p>
              <p className="mt-0.5 font-medium tabular">{toBanglaDigits(pattern.questionCount)}</p>
            </div>
            <div className="rounded-lg border bg-muted/30 px-3 py-2">
              <p className="bn text-[12.5px] text-muted-foreground">মোট নম্বর</p>
              <p className="mt-0.5 font-medium tabular">
                {pattern.totalMarks ?? "নির্ধারিত নেই"}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/30 px-3 py-2">
              <p className="bn text-[12.5px] text-muted-foreground">ভুলের কাটা</p>
              <p className="mt-0.5 font-medium tabular">
                −{toBanglaDigits(pattern.negativeMarkPerWrong)} প্রতি ভুলে
              </p>
            </div>
            <div className="rounded-lg border bg-muted/30 px-3 py-2">
              <p className="bn text-[12.5px] text-muted-foreground">পাশ নম্বর</p>
              <p className="mt-0.5 font-medium tabular">
                {pattern.passPercent !== null ? `${toBanglaDigits(pattern.passPercent)}%` : "নির্ধারিত নেই"}
              </p>
            </div>
            <p className="bn text-[12.5px] leading-relaxed text-muted-foreground sm:col-span-4">{pattern.note}</p>
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="bn text-[17px] font-semibold">বিষয়</h2>
            <p className="bn text-[13.5px] text-muted-foreground">সিলেবাস ও নোট থেকে শেখা শুরু করুন।</p>
          </div>
          <Link to="/question-bank" className="bn text-[13px] text-muted-foreground hover:text-foreground">
            পুরো প্রশ্নব্যাংক খুঁজুন
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject) => {
            const row = performance.find((entry) => entry.subject === subject.id)
            return (
              <div key={subject.id} className="flex flex-col gap-1.5">
                <SubjectCard
                  trackId={resolvedTrackId}
                  subjectId={subject.id}
                  name={subject.name}
                  nameBn={subject.nameBn}
                  total={subject.counts[resolvedTrackId] ?? 0}
                  practiced={row?.practiced ?? 0}
                  accuracy={row?.accuracy ?? 0}
                />
                <Link
                  to={`/question-bank?track=${resolvedTrackId}&subject=${subject.id}`}
                  className="bn inline-flex items-center gap-1 px-1 text-[12.5px] text-muted-foreground hover:text-foreground"
                >
                  প্রশ্নব্যাংকে দেখুন
                  <ArrowRightIcon className="size-3" />
                </Link>
              </div>
            )
          })}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="bn">প্রশ্নপত্রের তালিকা</CardTitle>
          <CardDescription className="bn">
            উৎস ডেটাসেটের প্রতিটি প্রশ্নপত্র, আমদানি করা প্রশ্নের সংখ্যাসহ। ১০তম থেকে সর্বশেষ — বাড়তি ক্রমে।
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 bg-muted/60 text-left text-[12.5px] text-muted-foreground backdrop-blur">
                <tr>
                  <th className="bn px-4 py-3 font-medium">প্রশ্নপত্র</th>
                  <th className="bn px-4 py-3 font-medium">সাল</th>
                  <th className="bn px-4 py-3 text-right font-medium">প্রশ্ন</th>
                  <th className="px-4 py-3 text-right font-medium"> </th>
                </tr>
              </thead>
              <tbody>
                {examSets.map((set) => (
                  <tr key={set.examSet} className="border-t">
                    <td className="bn px-4 py-3">{normalizeExamTitle(set.examSet)}</td>
                    <td className="px-4 py-3 tabular text-muted-foreground">
                      {set.year !== null ? toBanglaDigits(set.year) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular">{toBanglaDigits(set.count)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/question-bank?track=${resolvedTrackId}&exam=${encodeURIComponent(set.examSet)}`}
                        className="bn inline-flex items-center gap-1 text-[12.5px] text-primary hover:underline"
                      >
                        দেখুন
                        <ArrowRightIcon className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
