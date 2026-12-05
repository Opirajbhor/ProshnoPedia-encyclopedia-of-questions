import { requireClient } from "@/lib/supabase/client"
import type { ExamTrackId } from "@/lib/types"

/** Drafts the admin panel sends to the database. Column names are mapped here, once. */

export interface AdminQuestionDraft {
  id: string
  trackId: ExamTrackId
  examSet: string
  examNumber: number | null
  year: number | null
  subject: string
  topic: string | null
  question: string
  options: string[]
  answer: number | null
  explanation: string
  difficulty: "easy" | "medium" | "hard" | null
  /** New rows default to draft so they can be reviewed before practice/exams use them. */
  status?: "draft" | "published"
}

export interface AdminSubjectDraft {
  id: string
  name: string
  nameBn: string | null
  position: number
}

export interface AdminChapterDraft {
  id: string
  trackId: ExamTrackId
  subjectId: string
  name: string
  position: number
}

export interface AdminTopicDraft {
  id: string
  chapterId: string
  trackId: ExamTrackId
  subjectId: string
  name: string
  position: number
}

export interface AdminMaterialDraft {
  id: string
  trackId: ExamTrackId
  subjectId: string
  topicKey: string
  kind: string
  title: string
  summary: string
  content: string
  sourceName: string
  sourceUrl: string
  position: number
}

/** Turns a Postgres error into something a human can act on. */
export function describeWriteError(caught: unknown): string {
  const message = caught instanceof Error ? caught.message : String(caught)
  if (/row-level security|permission denied|violates row-level/i.test(message)) {
    return "ডেটাবেস এই লেখাটি নিতে দেয়নি — অ্যাকাউন্টটি এখনো অ্যাডমিন নয়। Supabase SQL এডিটরে supabase/04_admin.sql চালান।"
  }
  if (/duplicate key/i.test(message)) return "এই আইডি আগেই ব্যবহৃত হয়েছে — অন্য একটি আইডি দিন।"
  if (/questions_four_options|array_length/i.test(message)) return "প্রশ্নে ঠিক চারটি অপশন থাকতে হবে।"
  if (/questions_answer_check/i.test(message)) return "উত্তর ০–৩ এর মধ্যে একটি অপশন হতে হবে।"
  if (/foreign key/i.test(message)) return "সম্পর্কিত সারি (পরীক্ষা বা বিষয়) খুঁজে পাওয়া যায়নি।"
  return message
}

export function createAdminRepository() {
  const client = requireClient()

  async function save(table: string, row: Record<string, unknown>) {
    const { error } = await client.from(table).upsert(row as never)
    if (error) throw new Error(`${table}: ${error.message}`)
  }

  return {
    /** True only when the database recognises this account as an admin. */
    async isAdmin(): Promise<boolean> {
      const { data, error } = await client.rpc("is_admin")
      if (error) throw new Error(`is_admin: ${error.message}`)
      return Boolean(data)
    },

    async saveQuestion(draft: AdminQuestionDraft) {
      const exam = draft.trackId.startsWith("bcs") ? "bcs" : "ntrca"
      const answerLetter = draft.answer === null ? null : ["A", "B", "C", "D"][draft.answer] ?? null
      const row = {
        id: draft.id,
        exam,
        track_id: draft.trackId,
        exam_set: draft.examSet,
        exam_number: draft.examNumber,
        year: draft.year,
        subject: draft.subject,
        topic: draft.topic,
        question: draft.question,
        options: draft.options,
        answer: draft.answer,
        answer_letter: answerLetter,
        explanation: draft.explanation,
        difficulty: draft.difficulty,
        flags: [],
        status: draft.status ?? "draft",
        source: {
          dataset: "admin panel",
          url: "",
          file: "",
          license: "Original entry",
        },
      }
      const { error } = await client.from("questions").upsert(row as never)
      if (error && /status/i.test(error.message)) {
        /* Without 05_questions_status.sql the column is absent — save without it. */
        const { status: _status, ...rest } = row
        const retry = await client.from("questions").upsert(rest as never)
        if (retry.error) throw new Error(`questions: ${retry.error.message}`)
        return
      }
      if (error) throw new Error(`questions: ${error.message}`)
    },

    /** Bulk import: rows are already validated by src/lib/admin/transfer.ts. */
    async insertQuestions(drafts: AdminQuestionDraft[]) {
      let inserted = 0
      for (let index = 0; index < drafts.length; index += 200) {
        const batch = drafts.slice(index, index + 200)
        const rows = batch.map((draft) => ({
          id: draft.id,
          exam: draft.trackId.startsWith("bcs") ? "bcs" : "ntrca",
          track_id: draft.trackId,
          exam_set: draft.examSet,
          exam_number: draft.examNumber,
          year: draft.year,
          subject: draft.subject,
          topic: draft.topic,
          question: draft.question,
          options: draft.options,
          answer: draft.answer,
          answer_letter: draft.answer === null ? null : ["A", "B", "C", "D"][draft.answer] ?? null,
          explanation: draft.explanation,
          difficulty: draft.difficulty,
          flags: [],
          status: draft.status ?? "draft",
          source: { dataset: "bulk import", url: "", file: "", license: "Original entry" },
        }))
        const { error } = await client.from("questions").insert(rows as never)
        if (error) {
          if (!/status/i.test(error.message)) throw new Error(`questions: ${error.message}`)
          const stripped = rows.map(({ status: _status, ...rest }) => rest)
          const retry = await client.from("questions").insert(stripped as never)
          if (retry.error) throw new Error(`questions: ${retry.error.message}`)
        }
        inserted += batch.length
      }
      return inserted
    },

    /** Approving a flagged row clears its flags; the source answer key is left untouched. */
    async clearFlags(ids: string[]) {
      const { error } = await client.from("questions").update({ flags: [] }).in("id", ids)
      if (error) throw new Error(`questions: ${error.message}`)
    },

    async setStatus(ids: string[], status: "draft" | "published") {
      const { error } = await client.from("questions").update({ status }).in("id", ids)
      if (error) throw new Error(`questions: ${error.message}`)
    },

    async deleteQuestions(ids: string[]) {
      const { error } = await client.from("questions").delete().in("id", ids)
      if (error) throw new Error(`questions: ${error.message}`)
    },

    async deleteQuestion(id: string) {
      const { error } = await client.from("questions").delete().eq("id", id)
      if (error) throw new Error(`questions: ${error.message}`)
    },

    async saveSubject(draft: AdminSubjectDraft) {
      await save("subjects", { id: draft.id, name: draft.name, name_bn: draft.nameBn, position: draft.position })
    },

    async deleteSubject(id: string) {
      const { error } = await client.from("subjects").delete().eq("id", id)
      if (error) throw new Error(`subjects: ${error.message}`)
    },

    async saveChapter(draft: AdminChapterDraft) {
      await save("syllabus_chapters", {
        id: draft.id,
        track_id: draft.trackId,
        subject_id: draft.subjectId,
        name: draft.name,
        position: draft.position,
      })
    },

    async saveTopic(draft: AdminTopicDraft) {
      await save("syllabus_topics", {
        id: draft.id,
        chapter_id: draft.chapterId,
        track_id: draft.trackId,
        subject_id: draft.subjectId,
        name: draft.name,
        position: draft.position,
      })
    },

    async deleteTopic(id: string) {
      const { error } = await client.from("syllabus_topics").delete().eq("id", id)
      if (error) throw new Error(`syllabus_topics: ${error.message}`)
    },

    async saveMaterial(draft: AdminMaterialDraft) {
      await save("learning_materials", {
        id: draft.id,
        track_id: draft.trackId,
        subject_id: draft.subjectId,
        topic_key: draft.topicKey,
        kind: draft.kind,
        title: draft.title,
        summary: draft.summary,
        content: draft.content,
        source_name: draft.sourceName,
        source_url: draft.sourceUrl,
        position: draft.position,
      })
    },

    async deleteMaterial(id: string) {
      const { error } = await client.from("learning_materials").delete().eq("id", id)
      if (error) throw new Error(`learning_materials: ${error.message}`)
    },

    /** Recomputes the denormalised counters (questions per paper/subject/track). */
    async refreshCounts() {
      const { error } = await client.rpc("refresh_counts")
      if (error) throw new Error(`refresh_counts: ${error.message}`)
    },
  }
}

export type AdminRepository = ReturnType<typeof createAdminRepository>
