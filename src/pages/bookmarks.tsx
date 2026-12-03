import { BookmarkIcon, PlayIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { QuestionCard } from "@/components/common/question-card"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { loadTrackQuestions } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { Question } from "@/lib/types"

export function BookmarksPage() {
  const { data, toggleBookmark } = useApp()
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})

  const bookmarkIds = useMemo(() => new Set(data?.bookmarks.keys() ?? []), [data?.bookmarks])

  useEffect(() => {
    if (!data) return
    if (bookmarkIds.size === 0) {
      setQuestions([])
      return
    }
    const trackIds = new Set(
      data.inventory.filter((entry) => bookmarkIds.has(entry.id)).map((entry) => entry.track),
    )
    let active = true
    setQuestions(null)
    setError(null)
    const tracks = data.manifest.tracks.filter((track) => trackIds.has(track.id))
    Promise.all(tracks.map((track) => loadTrackQuestions(track, data.manifest.version)))
      .then((lists) => {
        if (!active) return
        const byId = new Map(lists.flat().map((question) => [question.id, question]))
        const ordered = Array.from(bookmarkIds)
          .map((id) => byId.get(id))
          .filter((question): question is Question => Boolean(question))
        setQuestions(ordered)
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load bookmarked questions")
      })
    return () => {
      active = false
    }
  }, [data, bookmarkIds])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bookmarks"
        eyebrow="Saved questions"
        description="Questions you saved from the bank, practice sessions or exams. Bookmarks also drive the revision queue."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/practice?mode=bookmarked">
              <PlayIcon className="size-3.5" />
              Practise bookmarks
            </Link>
          </Button>
        }
      />

      {!questions ? <LoadingState label="Loading bookmarks…" /> : null}
      {error ? <ErrorState message={error} /> : null}

      {questions && questions.length === 0 ? (
        <EmptyState
          icon={BookmarkIcon}
          title="No bookmarks yet"
          description="Use the bookmark icon on any question in the bank, a practice session or an exam review to keep it here."
          action={
            <Button asChild size="sm">
              <Link to="/question-bank">Browse the question bank</Link>
            </Button>
          }
        />
      ) : null}

      <div className="space-y-3.5">
        {questions?.map((question, index) => (
          <QuestionCard
            key={question.id}
            question={question}
            index={index}
            compact
            revealed={revealed[question.id] ?? false}
            bookmarked
            onToggleBookmark={() => void toggleBookmark(question.id)}
            actions={
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setRevealed((current) => ({ ...current, [question.id]: !current[question.id] }))}
              >
                {revealed[question.id] ? "Hide answer" : "Show answer"}
              </Button>
            }
          />
        ))}
      </div>
    </div>
  )
}
