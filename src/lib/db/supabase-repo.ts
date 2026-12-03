import { DEFAULT_SETTINGS, type ExportBundle, type Repository } from "@/lib/db/repository"
import { requireClient } from "@/lib/supabase/client"
import type { Attempt, QuestionState, Settings, TopicProgress } from "@/lib/types"

/** Personal data repository backed by Supabase, scoped to the signed-in user by RLS. */

interface ProgressRow {
  question_id: string
  attempts: number
  correct: number
  incorrect: number
  last_result: string | null
  last_seen_at: string | null
  first_seen_at: string | null
  review_count: number
  updated_at: string
}

interface BookmarkRow {
  question_id: string
  note: string
  created_at: string
}

interface TopicProgressRow {
  id: string
  track_id: string
  subject_id: string
  topic_id: string
  status: string
  updated_at: string
}

interface NoteRow {
  id: string
  content: string
  updated_at: string
}

interface AttemptRow {
  id: string
  payload: Attempt
  started_at: string
  updated_at: string
}

const CHUNK = 300

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = []
  for (let index = 0; index < items.length; index += CHUNK) out.push(items.slice(index, index + CHUNK))
  return out
}

export function createSupabaseRepository(userId: string): Repository {
  const client = requireClient()

  /**
   * `progress.learned_at` arrives with supabase/03_learned.sql. Until that runs we
   * fall back to the old column set instead of failing the whole data load.
   */
  let learnedColumnMissing = false
  const isMissingLearnedColumn = (caught: unknown) =>
    /learned_at/i.test(caught instanceof Error ? caught.message : String(caught))

  async function upsert(table: string, rows: object[], onConflict: string) {
    for (const batch of chunks(rows)) {
      const { error } = await client.from(table).upsert(batch as never, { onConflict })
      if (error) throw new Error(`${table}: ${error.message}`)
    }
  }

  const repository: Repository = {
    async getSettings() {
      const { data, error } = await client.from("settings").select("payload").eq("user_id", userId).maybeSingle()
      if (error) throw new Error(`settings: ${error.message}`)
      return { ...DEFAULT_SETTINGS, ...((data?.payload as Settings | undefined) ?? {}) }
    },

    async saveSettings(settings) {
      const { error } = await client
        .from("settings")
        .upsert({ user_id: userId, payload: settings, updated_at: new Date().toISOString() })
      if (error) throw new Error(`settings: ${error.message}`)
    },

    async listQuestionStates() {
      const columns = (extra: string) =>
        `question_id, attempts, correct, incorrect, last_result, last_seen_at, first_seen_at, review_count, updated_at${extra}`

      type Row = ProgressRow & { learned_at?: string | null }
      let rows: Row[] | null = null

      if (!learnedColumnMissing) {
        const { data, error } = await client
          .from("progress")
          .select(columns(", learned_at"))
          .eq("user_id", userId)
        if (!error) rows = data as unknown as Row[]
        else if (isMissingLearnedColumn(error.message)) learnedColumnMissing = true
        else throw new Error(`progress: ${error.message}`)
      }

      if (!rows) {
        const { data, error } = await client.from("progress").select(columns("")).eq("user_id", userId)
        if (error) throw new Error(`progress: ${error.message}`)
        rows = data as unknown as Row[]
      }

      return rows.map((row) => ({
        questionId: row.question_id,
        attempts: row.attempts,
        correct: row.correct,
        incorrect: row.incorrect,
        lastResult: (row.last_result as QuestionState["lastResult"]) ?? null,
        lastSeenAt: row.last_seen_at,
        firstSeenAt: row.first_seen_at,
        reviewCount: row.review_count,
        learnedAt: row.learned_at ?? null,
        updatedAt: row.updated_at,
      }))
    },

    async saveQuestionStates(states) {
      const rows = states.map((state) => ({
        user_id: userId,
        question_id: state.questionId,
        attempts: state.attempts,
        correct: state.correct,
        incorrect: state.incorrect,
        last_result: state.lastResult,
        last_seen_at: state.lastSeenAt,
        first_seen_at: state.firstSeenAt,
        review_count: state.reviewCount,
        learned_at: state.learnedAt,
        updated_at: state.updatedAt,
      }))
      try {
        await upsert("progress", rows, "user_id,question_id")
      } catch (caught) {
        if (!isMissingLearnedColumn(caught)) throw caught
        learnedColumnMissing = true
        await upsert(
          "progress",
          rows.map(({ learned_at: _learnedAt, ...rest }) => rest),
          "user_id,question_id",
        )
      }
    },

    async listBookmarks() {
      const { data, error } = await client
        .from("bookmarks")
        .select("question_id, note, created_at")
        .eq("user_id", userId)
      if (error) throw new Error(`bookmarks: ${error.message}`)
      return ((data ?? []) as BookmarkRow[]).map((row) => ({
        questionId: row.question_id,
        note: row.note,
        createdAt: row.created_at,
      }))
    },

    async saveBookmark(bookmark) {
      const { error } = await client.from("bookmarks").upsert({
        user_id: userId,
        question_id: bookmark.questionId,
        note: bookmark.note,
        created_at: bookmark.createdAt,
      })
      if (error) throw new Error(`bookmarks: ${error.message}`)
    },

    async deleteBookmark(questionId) {
      const { error } = await client
        .from("bookmarks")
        .delete()
        .eq("user_id", userId)
        .eq("question_id", questionId)
      if (error) throw new Error(`bookmarks: ${error.message}`)
    },

    async listTopicProgress() {
      const { data, error } = await client
        .from("topic_progress")
        .select("id, track_id, subject_id, topic_id, status, updated_at")
        .eq("user_id", userId)
      if (error) throw new Error(`topic_progress: ${error.message}`)
      return ((data ?? []) as TopicProgressRow[]).map((row) => ({
        id: row.id,
        trackId: row.track_id as TopicProgress["trackId"],
        subjectId: row.subject_id,
        topicId: row.topic_id,
        status: row.status as TopicProgress["status"],
        updatedAt: row.updated_at,
      }))
    },

    async saveTopicProgress(progress) {
      const { error } = await client.from("topic_progress").upsert({
        user_id: userId,
        id: progress.id,
        track_id: progress.trackId,
        subject_id: progress.subjectId,
        topic_id: progress.topicId,
        status: progress.status,
        updated_at: progress.updatedAt,
      })
      if (error) throw new Error(`topic_progress: ${error.message}`)
    },

    async listNotes() {
      const { data, error } = await client.from("topic_notes").select("id, content, updated_at").eq("user_id", userId)
      if (error) throw new Error(`topic_notes: ${error.message}`)
      return ((data ?? []) as NoteRow[]).map((row) => ({
        id: row.id,
        content: row.content,
        updatedAt: row.updated_at,
      }))
    },

    async saveNote(note) {
      const { error } = await client.from("topic_notes").upsert({
        user_id: userId,
        id: note.id,
        content: note.content,
        updated_at: note.updatedAt,
      })
      if (error) throw new Error(`topic_notes: ${error.message}`)
    },

    async listAttempts() {
      const { data, error } = await client.from("attempts").select("payload").eq("user_id", userId)
      if (error) throw new Error(`attempts: ${error.message}`)
      return ((data ?? []) as AttemptRow[]).map((row) => row.payload)
    },

    async saveAttempt(attempt) {
      const { error } = await client.from("attempts").upsert({
        user_id: userId,
        id: attempt.id,
        payload: attempt,
        started_at: attempt.startedAt,
        updated_at: attempt.updatedAt,
      })
      if (error) throw new Error(`attempts: ${error.message}`)
    },

    async deleteAttempt(id) {
      const { error } = await client.from("attempts").delete().eq("user_id", userId).eq("id", id)
      if (error) throw new Error(`attempts: ${error.message}`)
    },

    async exportAll(): Promise<ExportBundle> {
      const [settings, questionStates, bookmarks, topicProgress, notes, attempts] = await Promise.all([
        repository.getSettings(),
        repository.listQuestionStates(),
        repository.listBookmarks(),
        repository.listTopicProgress(),
        repository.listNotes(),
        repository.listAttempts(),
      ])
      return {
        format: "prep-platform-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
        questionStates,
        bookmarks,
        topicProgress,
        notes,
        attempts,
      }
    },

    async importAll(bundle) {
      await repository.saveSettings({ ...bundle.settings, updatedAt: new Date().toISOString() })
      await repository.saveQuestionStates(bundle.questionStates)
      if (bundle.bookmarks.length > 0) {
        await upsert(
          "bookmarks",
          bundle.bookmarks.map((bookmark) => ({
            user_id: userId,
            question_id: bookmark.questionId,
            note: bookmark.note,
            created_at: bookmark.createdAt,
          })),
          "user_id,question_id",
        )
      }
      for (const progress of bundle.topicProgress) await repository.saveTopicProgress(progress)
      for (const note of bundle.notes) await repository.saveNote(note)
      for (const attempt of bundle.attempts) await repository.saveAttempt(attempt)
    },
  }

  return repository
}
