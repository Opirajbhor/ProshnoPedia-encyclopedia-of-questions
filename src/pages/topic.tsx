import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenIcon,
  ClipboardListIcon,
  ExternalLinkIcon,
  InfoIcon,
  NotebookPenIcon,
  PlayIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { SimpleMarkdown } from "@/components/common/simple-markdown"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { topicKeyFor } from "@/lib/data/materials"
import { useSyllabus, useTopicMaterials, useTrackQuestions } from "@/lib/hooks/use-dataset"
import { useApp } from "@/lib/state/app-context"
import { subjectLabel } from "@/lib/subject-labels"
import type { ExamTrackId, TopicStatus } from "@/lib/types"
import { cn, formatRelative, isBangla } from "@/lib/utils"

const STATUSES: { value: TopicStatus; label: string }[] = [
  { value: "not-started", label: "Not started" },
  { value: "learning", label: "Learning" },
  { value: "revised", label: "Revised" },
  { value: "completed", label: "Completed" },
]

export function TopicPage() {
  const { trackId, subjectId, topicId } = useParams<{ trackId: string; subjectId: string; topicId: string }>()
  const { data, setTopicStatus, saveNote } = useApp()
  const syllabus = useSyllabus(trackId as ExamTrackId)
  const questions = useTrackQuestions(trackId as ExamTrackId)
  const materialsKey = trackId && subjectId && topicId ? topicKeyFor(trackId, subjectId, topicId) : null
  const materials = useTopicMaterials(materialsKey)
  const [draft, setDraft] = useState("")
  const [saved, setSaved] = useState(false)

  const subject = data?.manifest.subjects.find((entry) => entry.id === subjectId)
  const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
  const label = subject ? subjectLabel(subject.id, { name: subject.name, nameBn: subject.nameBn }, trackId) : null

  const located = useMemo(() => {
    const syllabusSubject = syllabus.data?.subjects.find((entry) => entry.id === subjectId)
    for (const chapter of syllabusSubject?.chapters ?? []) {
      const topic = chapter.topics.find((entry) => entry.id === topicId)
      if (topic) return { chapter, topic }
    }
    return null
  }, [syllabus.data, subjectId, topicId])

  const progressKey = `${trackId}:${subjectId}:${topicId}`
  const status = data?.topicProgress.get(progressKey)?.status ?? "not-started"
  const note = data?.notes.get(topicId ?? "")
  const topicQuestions = useMemo(
    () => (questions.data ?? []).filter((question) => question.topic === topicId),
    [questions.data, topicId],
  )
  const subjectQuestionCount = useMemo(
    () => (questions.data ?? []).filter((question) => question.subject === subjectId).length,
    [questions.data, subjectId],
  )

  useEffect(() => {
    setDraft(note?.content ?? "")
    setSaved(false)
  }, [note?.content, topicId])

  if (!subject || !track || !subjectId || !topicId) {
    return <p className="text-sm text-muted-foreground">Topic not found.</p>
  }

  if (syllabus.status === "loading") return <LoadingState label="Loading topic…" />
  if (syllabus.status === "error") return <ErrorState message={syllabus.error ?? "Syllabus not available"} />
  if (!located) {
    return (
      <EmptyState
        icon={InfoIcon}
        title="Topic not found"
        description="This topic is not part of the stored syllabus for this track. Return to the subject and pick a topic from the syllabus list."
        action={
          <Button asChild size="sm" variant="outline">
            <Link to={`/prep/${trackId}/${subjectId}`}>Back to {subject.name}</Link>
          </Button>
        }
      />
    )
  }

  const { chapter, topic } = located
  const notes = (materials.data ?? []).filter((material) => material.kind === "note")
  const links = (materials.data ?? []).filter((material) => material.kind === "link")
  const dirty = draft !== (note?.content ?? "")

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex flex-wrap items-center gap-1.5">
            <Link to={`/prep/${trackId}/${subjectId}`} className="inline-flex items-center gap-1 hover:text-foreground">
              <ArrowLeftIcon className="size-3" />
              {label?.name ?? subject.name}
            </Link>
            <ArrowRightIcon className="size-3" />
            <span className={cn(isBangla(chapter.name) && "bn normal-case tracking-normal")}>{chapter.name}</span>
          </span>
        }
        title={topic.name}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link to={`/question-bank?track=${trackId}&subject=${subjectId}`}>Subject questions</Link>
            </Button>
            <Button asChild size="sm">
              <Link to={`/exams?track=${trackId}&subject=${subjectId}`}>
                <ClipboardListIcon className="size-3.5" />
                Subject test
              </Link>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground">Study status</span>
        <div className="flex flex-wrap gap-1">
          {STATUSES.map((option) => (
            <Button
              key={option.value}
              size="xs"
              variant={status === option.value ? "default" : "outline"}
              onClick={() => void setTopicStatus(trackId as ExamTrackId, subjectId, topicId, option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        {data?.topicProgress.get(progressKey) ? (
          <span className="text-[12.5px] text-muted-foreground">
            updated {formatRelative(data.topicProgress.get(progressKey)?.updatedAt)}
          </span>
        ) : null}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <BookOpenIcon className="size-3.5 text-muted-foreground" />
              Learning material
            </CardTitle>
            <CardDescription>
              {notes.length > 0
                ? `${notes.length} note${notes.length === 1 ? "" : "s"}${links.length > 0 ? ` · ${links.length} external link${links.length === 1 ? "" : "s"}` : ""}`
                : "Curated notes and links for this topic."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {materials.status === "loading" ? (
              <p className="text-[13px] text-muted-foreground">Loading material…</p>
            ) : null}
            {materials.status === "error" ? (
              <p className="text-[13px] text-destructive">{materials.error}</p>
            ) : null}

            {notes.map((material) => (
              <article key={material.id} className="rounded-md border bg-card px-4 py-3.5">
                <p className="text-[14.5px] font-semibold leading-tight">{material.title}</p>
                {material.summary ? (
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{material.summary}</p>
                ) : null}
                <SimpleMarkdown text={material.content} className="mt-2" />
                {material.sourceUrl ? (
                  <a
                    href={material.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-[12px] text-primary hover:underline"
                  >
                    Source: {material.sourceName ?? "reference"}
                    <ExternalLinkIcon className="size-2.5" />
                  </a>
                ) : null}
              </article>
            ))}

            {links.length > 0 ? (
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                  Further reading
                </p>
                <ul className="mt-1 divide-y">
                  {links.map((material) => (
                    <li key={material.id}>
                      <a
                        href={material.sourceUrl ?? "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 py-1.5 text-[13.5px] hover:text-primary"
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{material.title}</span>
                          {material.summary ? (
                            <span className="block truncate text-[12px] text-muted-foreground">{material.summary}</span>
                          ) : null}
                        </span>
                        <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {materials.status === "ready" && materials.data?.length === 0 ? (
              <div className="rounded-md border border-dashed px-3 py-4">
                <p className="text-[14px] font-medium">No material written for this topic yet</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  Material is added per topic and only shows when it exists — nothing is generated to fill the gap. Use
                  the notes box below for your own summary in the meantime.
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <NotebookPenIcon className="size-3.5 text-muted-foreground" />
              My notes
            </CardTitle>
            <CardDescription>{note ? `Last saved ${formatRelative(note.updatedAt)}` : "Nothing saved for this topic yet."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Textarea
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setSaved(false)
              }}
              placeholder="Write your own summary, formulas, or mistakes to remember…"
              className={cn("min-h-32 text-[14.5px]", isBangla(draft) && "bn")}
            />
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] text-muted-foreground">{saved ? "Saved" : dirty ? "Unsaved changes" : ""}</span>
              <Button
                size="xs"
                disabled={!dirty}
                onClick={() => {
                  void saveNote(topicId, draft).then(() => setSaved(true))
                }}
              >
                Save note
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Questions for this topic</CardTitle>
            <CardDescription>
              Questions classified exactly to this topic in the source dataset.
            </CardDescription>
          </div>
          <Badge variant={topicQuestions.length > 0 ? "default" : "outline"}>{topicQuestions.length}</Badge>
        </CardHeader>
        <CardContent>
          {questions.status === "loading" ? (
            <p className="text-xs text-muted-foreground">Loading question index…</p>
          ) : topicQuestions.length === 0 ? (
            <div className="space-y-3.5">
              <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                Both imported datasets classify questions at <strong>subject</strong> level only, so no question is
                tagged to this topic. That is a data limitation, not an empty bank: {subjectQuestionCount.toLocaleString()}{" "}
                {subject.name} questions are available and can be practised or tested as a subject set.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link to={`/practice?track=${trackId}&subject=${subjectId}`}>
                    <PlayIcon className="size-3.5" />
                    Practise {subject.name}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to={`/question-bank?track=${trackId}&subject=${subjectId}`}>Open question bank</Link>
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {topicQuestions.length} question{topicQuestions.length === 1 ? "" : "s"} classified to this topic.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
