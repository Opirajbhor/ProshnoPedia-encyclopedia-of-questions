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

const NTRCA_LEVELS: { param: string; trackId: ExamTrackId; label: string }[] = [
  { param: "school", trackId: "ntrca-school", label: "School" },
  { param: "school-2", trackId: "ntrca-school2", label: "School-2" },
  { param: "college", trackId: "ntrca-college", label: "College" },
]

export function ExamOverviewPage({ trackId }: { trackId: "bcs" | "ntrca" }) {
  const data = useAppData()
  const navigate = useNavigate()
  const params = useParams<{ level?: string }>()
  const activeLevel = NTRCA_LEVELS.find((level) => level.param === params.level) ?? NTRCA_LEVELS[0]
  const resolvedTrackId: ExamTrackId = trackId === "bcs" ? "bcs" : activeLevel.trackId
  const track = data.manifest.tracks.find((entry) => entry.id === resolvedTrackId)

  if (!track) {
    return <p className="text-sm text-muted-foreground">This exam track is not available in the dataset.</p>
  }

  const performance = computeSubjectPerformance({
    manifest: data.manifest,
    inventory: data.inventory,
    questionStates: Array.from(data.questionStates.values()),
    trackId: resolvedTrackId,
  })

  const examSets = Array.from(
    data.inventory
      .filter((entry) => entry.track === resolvedTrackId)
      .reduce((map, entry) => {
        const existing = map.get(entry.examSet) ?? { examSet: entry.examSet, year: entry.year, count: 0 }
        existing.count += 1
        map.set(entry.examSet, existing)
        return map
      }, new Map<string, { examSet: string; year: number | null; count: number }>())
      .values(),
  ).sort((a, b) => (a.year ?? 0) - (b.year ?? 0))

  const subjects = data.manifest.subjects.filter((subject) => (subject.counts[resolvedTrackId] ?? 0) > 0)
  const pattern = data.patterns.find((entry) => entry.id === track.patternId) ?? null

  return (
    <div className="space-y-4">
      <PageHeader
        title={track.name}
        eyebrow={trackId === "bcs" ? "BCS preparation" : "NTRCA preparation"}
        description={track.description}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link to={`/practice?track=${resolvedTrackId}`}>
                <PlayIcon className="size-3.5" />
                Practise
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to={`/exams?track=${resolvedTrackId}`}>
                <ClipboardListIcon className="size-3.5" />
                Start exam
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
              <TabsTrigger key={level.param} value={level.param}>
                {level.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Questions" value={track.questionCount.toLocaleString()} hint={`${examSets.length} papers imported`} icon={LayersIcon} />
        <StatCard label="Subjects" value={subjects.length} hint="Subject-level classification in the source data" />
        <StatCard
          label="Years covered"
          value={track.years.length > 0 ? `${track.years[0]}–${track.years[track.years.length - 1]}` : "—"}
          hint={track.years.length > 0 ? `${track.years.length} distinct years` : "The source does not state years for this track"}
        />
        <StatCard
          label="Practised"
          value={performance.reduce((sum, row) => sum + row.practiced, 0).toLocaleString()}
          hint={`of ${track.questionCount.toLocaleString()} questions`}
        />
      </div>

      {pattern ? (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>{pattern.name}</CardTitle>
              <CardDescription>Default exam pattern for this track. Every value can be overridden when you start an exam.</CardDescription>
            </div>
            <Badge variant="outline">{pattern.durationMinutes} min</Badge>
          </CardHeader>
          <CardContent className="grid gap-2 text-[13.5px] sm:grid-cols-4">
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Questions</p>
              <p className="mt-0.5 font-medium tabular">{pattern.questionCount}</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Marks</p>
              <p className="mt-0.5 font-medium tabular">{pattern.totalMarks ?? "—"}</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Negative marking</p>
              <p className="mt-0.5 font-medium tabular">−{pattern.negativeMarkPerWrong} per wrong</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Pass mark</p>
              <p className="mt-0.5 font-medium tabular">{pattern.passPercent !== null ? `${pattern.passPercent}%` : "Not set"}</p>
            </div>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground sm:col-span-4">{pattern.note}</p>
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Subjects</h2>
          <Link to="/question-bank" className="text-[13px] text-muted-foreground hover:text-foreground">
            Search the whole bank
          </Link>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject) => {
            const row = performance.find((entry) => entry.subject === subject.id)
            return (
              <SubjectCard
                key={subject.id}
                trackId={resolvedTrackId}
                subjectId={subject.id}
                name={subject.name}
                nameBn={subject.nameBn}
                total={subject.counts[resolvedTrackId] ?? 0}
                practiced={row?.practiced ?? 0}
                accuracy={row?.accuracy ?? 0}
              />
            )
          })}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Exam papers</CardTitle>
          <CardDescription>Every paper held in the source dataset, with the number of questions imported.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 bg-muted/60 text-left text-[12px] uppercase tracking-[0.05em] text-muted-foreground backdrop-blur">
                <tr>
                  <th className="px-4 py-3 font-medium">Paper</th>
                  <th className="px-4 py-3 font-medium">Year</th>
                  <th className="px-4 py-3 text-right font-medium">Questions</th>
                  <th className="px-4 py-3 text-right font-medium"> </th>
                </tr>
              </thead>
              <tbody>
                {examSets.map((set) => (
                  <tr key={set.examSet} className="border-t">
                    <td className="px-4 py-3">{set.examSet}</td>
                    <td className="px-4 py-3 text-muted-foreground">{set.year ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular">{set.count}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/question-bank?track=${resolvedTrackId}&exam=${encodeURIComponent(set.examSet)}`}
                        className="inline-flex items-center gap-1 text-[12.5px] text-primary hover:underline"
                      >
                        Open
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
