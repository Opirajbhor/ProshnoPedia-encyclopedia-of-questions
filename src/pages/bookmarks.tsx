import { BookmarkIcon, PlayIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { QuestionCard } from "@/components/common/question-card"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { loadQuestionsByIds } from "@/lib/data/dataset"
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
    let active = true
    setQuestions(null)
    setError(null)
    /* Straight by id: paging whole tracks (7.3 MB for BCS) was the slow path. */
    loadQuestionsByIds(Array.from(bookmarkIds))
      .then((ordered) => {
        if (active) setQuestions(ordered)
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "সংরক্ষিত প্রশ্নগুলো আনা যায়নি")
      })
    return () => {
      active = false
    }
  }, [data, bookmarkIds])

  return (
    <div className="space-y-4">
      <PageHeader
        title="সংরক্ষিত প্রশ্ন"
        eyebrow="আপনার সংগ্রহ"
        description="প্রশ্নব্যাংক, অনুশীলন বা পরীক্ষা থেকে আপনি যেসব প্রশ্ন সংরক্ষণ করেছেন। এগুলো দিয়েই রিভিশন তালিকা তৈরি হয়।"
        actions={
          questions && questions.length > 0 ? (
            <Button asChild size="sm" variant="outline">
              <Link to="/practice?mode=bookmarked">
                <PlayIcon className="size-3.5" />
                সংরক্ষিত প্রশ্ন অনুশীলন করুন
              </Link>
            </Button>
          ) : (
            /* No bookmarks: a live link that leads nowhere is a dead tap. */
            <Button size="sm" variant="outline" disabled>
              <PlayIcon className="size-3.5" />
              সংরক্ষিত প্রশ্ন অনুশীলন করুন
            </Button>
          )
        }
      />

      {!questions ? <LoadingState label="সংরক্ষিত প্রশ্ন লোড হচ্ছে…" /> : null}
      {error ? <ErrorState message={error} /> : null}

      {questions && questions.length === 0 ? (
        <EmptyState
          icon={BookmarkIcon}
          title="এখনো কোনো প্রশ্ন সংরক্ষণ করেননি"
          description="প্রশ্নব্যাংক, অনুশীলন বা পরীক্ষার রিভিউতে যেকোনো প্রশ্নের সংরক্ষণ চিহ্নে চাপ দিলে সেটি এখানে জমা হবে।"
          action={
            <Button asChild size="sm">
              <Link to="/question-bank">প্রশ্নব্যাংক দেখুন</Link>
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
                {revealed[question.id] ? "উত্তর লুকান" : "উত্তর দেখুন"}
              </Button>
            }
          />
        ))}
      </div>
    </div>
  )
}
