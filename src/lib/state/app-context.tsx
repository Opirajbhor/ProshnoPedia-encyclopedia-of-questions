import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import { fetchInventory, fetchManifest, fetchPatterns } from "@/lib/data/dataset"
import { createSupabaseRepository } from "@/lib/db/supabase-repo"
import { DEFAULT_SETTINGS, isExportBundle, type ExportBundle, type Repository } from "@/lib/db/repository"
import type { InventoryEntry } from "@/lib/analytics"
import { useCloudSession } from "@/lib/supabase/auth"
import type {
  Attempt,
  Bookmark,
  ExamPattern,
  ExamTrack,
  ExamTrackId,
  Manifest,
  QuestionState,
  Settings,
  TopicNote,
  TopicProgress,
  TopicStatus,
} from "@/lib/types"

interface AppData {
  manifest: Manifest
  inventory: InventoryEntry[]
  patterns: ExamPattern[]
  settings: Settings
  questionStates: Map<string, QuestionState>
  bookmarks: Map<string, Bookmark>
  topicProgress: Map<string, TopicProgress>
  notes: Map<string, TopicNote>
  attempts: Attempt[]
}

interface AppContextValue {
  status: "loading" | "ready" | "error"
  error: string | null
  data: AppData | null
  settings: Settings
  track: (trackId: ExamTrackId) => ExamTrack | null
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  recordAnswers: (items: { questionId: string; correct: boolean }[]) => Promise<void>
  toggleBookmark: (questionId: string) => Promise<boolean>
  /** Marks a question as learned (its answer was read). Never touches attempt counters. */
  setLearned: (questionId: string, learned: boolean) => Promise<void>
  setTopicStatus: (trackId: ExamTrackId, subjectId: string, topicId: string, status: TopicStatus) => Promise<void>
  saveNote: (topicId: string, content: string) => Promise<void>
  saveAttempt: (attempt: Attempt) => Promise<void>
  deleteAttempt: (id: string) => Promise<void>
  exportData: () => Promise<void>
  importData: (bundle: unknown) => Promise<void>
  resetProgress: () => Promise<void>
  reload: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

function toMap<T, K extends keyof T>(items: T[], key: K): Map<string, T> {
  return new Map(items.map((item) => [String(item[key]), item]))
}

async function loadAppData(repo: Repository): Promise<AppData> {
  const [manifest, inventory, patterns, settings, questionStates, bookmarks, topicProgress, notes, attempts] =
    await Promise.all([
      fetchManifest(),
      fetchInventory(),
      fetchPatterns(),
      repo.getSettings(),
      repo.listQuestionStates(),
      repo.listBookmarks(),
      repo.listTopicProgress(),
      repo.listNotes(),
      repo.listAttempts(),
    ])

  return {
    manifest,
    inventory,
    patterns,
    settings: { ...DEFAULT_SETTINGS, ...settings },
    questionStates: toMap(questionStates, "questionId"),
    bookmarks: toMap(bookmarks, "questionId"),
    topicProgress: toMap(topicProgress, "id"),
    notes: toMap(notes, "id"),
    attempts: attempts.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)),
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const session = useCloudSession()
  const repo = useMemo(
    () => (session.userId ? createSupabaseRepository(session.userId) : null),
    [session.userId],
  )

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<AppData | null>(null)

  const reload = useCallback(async () => {
    if (!repo) return
    try {
      setStatus("loading")
      setError(null)
      const next = await loadAppData(repo)
      setData(next)
      setStatus("ready")
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load application data")
      setStatus("error")
    }
  }, [repo])

  useEffect(() => {
    void reload()
  }, [reload])

  const settings = data?.settings ?? DEFAULT_SETTINGS

  /* Theme ---------------------------------------------------------- */
  useEffect(() => {
    if (typeof window === "undefined") return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const apply = () => {
      const dark = settings.theme === "dark" || (settings.theme === "system" && media.matches)
      document.documentElement.classList.toggle("dark", dark)
      document.documentElement.style.colorScheme = dark ? "dark" : "light"
    }
    apply()
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [settings.theme])

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      if (!repo) return
      const current = data?.settings ?? DEFAULT_SETTINGS
      const next: Settings = { ...current, ...patch, updatedAt: new Date().toISOString() }
      setData((previous) => (previous ? { ...previous, settings: next } : previous))
      await repo.saveSettings(next)
    },
    [data?.settings, repo],
  )

  const recordAnswers = useCallback(
    async (items: { questionId: string; correct: boolean }[]) => {
      if (!repo || items.length === 0) return
      const now = new Date().toISOString()
      const previous = data?.questionStates ?? new Map<string, QuestionState>()
      const changed: QuestionState[] = []
      const next = new Map(previous)

      for (const item of items) {
        const existing = next.get(item.questionId)
        const state: QuestionState = existing
          ? {
              ...existing,
              attempts: existing.attempts + 1,
              correct: existing.correct + (item.correct ? 1 : 0),
              incorrect: existing.incorrect + (item.correct ? 0 : 1),
              lastResult: item.correct ? "correct" : "incorrect",
              lastSeenAt: now,
              reviewCount: existing.reviewCount + 1,
              learnedAt: existing.learnedAt ?? null,
              updatedAt: now,
            }
          : {
              questionId: item.questionId,
              attempts: 1,
              correct: item.correct ? 1 : 0,
              incorrect: item.correct ? 0 : 1,
              lastResult: item.correct ? "correct" : "incorrect",
              lastSeenAt: now,
              firstSeenAt: now,
              reviewCount: 1,
              learnedAt: null,
              updatedAt: now,
            }
        next.set(item.questionId, state)
        changed.push(state)
      }

      setData((current) => (current ? { ...current, questionStates: next } : current))
      await repo.saveQuestionStates(changed)
    },
    [data?.questionStates, repo],
  )

  const toggleBookmark = useCallback(
    async (questionId: string) => {
      if (!repo) return false
      const existing = data?.bookmarks.get(questionId)
      const next = new Map(data?.bookmarks ?? [])
      if (existing) {
        next.delete(questionId)
        setData((current) => (current ? { ...current, bookmarks: next } : current))
        await repo.deleteBookmark(questionId)
        return false
      }
      const bookmark: Bookmark = { questionId, createdAt: new Date().toISOString(), note: "" }
      next.set(questionId, bookmark)
      setData((current) => (current ? { ...current, bookmarks: next } : current))
      await repo.saveBookmark(bookmark)
      return true
    },
    [data?.bookmarks, repo],
  )

  const setLearned = useCallback(
    async (questionId: string, learned: boolean) => {
      if (!repo) return
      const now = new Date().toISOString()
      const existing = data?.questionStates.get(questionId)
      /* A learned mark must never masquerade as an attempt: the counters stay at zero. */
      const state: QuestionState = existing
        ? { ...existing, learnedAt: learned ? now : null, updatedAt: now }
        : {
            questionId,
            attempts: 0,
            correct: 0,
            incorrect: 0,
            lastResult: null,
            lastSeenAt: null,
            firstSeenAt: null,
            reviewCount: 0,
            learnedAt: learned ? now : null,
            updatedAt: now,
          }
      const next = new Map(data?.questionStates ?? [])
      next.set(questionId, state)
      setData((current) => (current ? { ...current, questionStates: next } : current))
      await repo.saveQuestionStates([state])
    },
    [data?.questionStates, repo],
  )

  const setTopicStatus = useCallback(
    async (trackId: ExamTrackId, subjectId: string, topicId: string, topicStatus: TopicStatus) => {
      if (!repo) return
      const progress: TopicProgress = {
        id: `${trackId}:${subjectId}:${topicId}`,
        trackId,
        subjectId,
        topicId,
        status: topicStatus,
        updatedAt: new Date().toISOString(),
      }
      const next = new Map(data?.topicProgress ?? [])
      next.set(progress.id, progress)
      setData((current) => (current ? { ...current, topicProgress: next } : current))
      await repo.saveTopicProgress(progress)
    },
    [data?.topicProgress, repo],
  )

  const saveNote = useCallback(
    async (topicId: string, content: string) => {
      if (!repo) return
      const note: TopicNote = { id: topicId, content, updatedAt: new Date().toISOString() }
      const next = new Map(data?.notes ?? [])
      if (content.trim().length === 0) next.delete(topicId)
      else next.set(topicId, note)
      setData((current) => (current ? { ...current, notes: next } : current))
      if (content.trim().length > 0) await repo.saveNote(note)
    },
    [data?.notes, repo],
  )

  const saveAttempt = useCallback(
    async (attempt: Attempt) => {
      if (!repo) return
      setData((current) => {
        if (!current) return current
        const attempts = current.attempts.filter((entry) => entry.id !== attempt.id)
        return { ...current, attempts: [attempt, ...attempts].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)) }
      })
      await repo.saveAttempt(attempt)
    },
    [repo],
  )

  const deleteAttempt = useCallback(
    async (id: string) => {
      if (!repo) return
      setData((current) =>
        current ? { ...current, attempts: current.attempts.filter((attempt) => attempt.id !== id) } : current,
      )
      await repo.deleteAttempt(id)
    },
    [repo],
  )

  const exportData = useCallback(async () => {
    if (!repo) return
    const bundle = await repo.exportAll()
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `prep-backup-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }, [repo])

  const importData = useCallback(
    async (bundle: unknown) => {
      if (!repo) return
      if (!isExportBundle(bundle)) throw new Error("This file is not a Prep Platform backup")
      await repo.importAll(bundle as ExportBundle)
      await reload()
    },
    [repo, reload],
  )

  const resetProgress = useCallback(async () => {
    if (!repo || !data) return
    await repo.importAll({
      format: "prep-platform-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: data.settings,
      questionStates: [],
      bookmarks: [],
      topicProgress: [],
      notes: [],
      attempts: [],
    })
    await reload()
  }, [data, repo, reload])

  const value = useMemo<AppContextValue>(
    () => ({
      status,
      error,
      data,
      settings,
      track: (trackId) => data?.manifest.tracks.find((entry) => entry.id === trackId) ?? null,
      updateSettings,
      recordAnswers,
      toggleBookmark,
      setLearned,
      setTopicStatus,
      saveNote,
      saveAttempt,
      deleteAttempt,
      exportData,
      importData,
      resetProgress,
      reload,
    }),
    [
      status,
      error,
      data,
      settings,
      updateSettings,
      recordAnswers,
      toggleBookmark,
      setLearned,
      setTopicStatus,
      saveNote,
      saveAttempt,
      deleteAttempt,
      exportData,
      importData,
      resetProgress,
      reload,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error("useApp must be used inside AppProvider")
  return context
}

/** Non-null accessor for pages that only render after the provider is ready. */
export function useAppData(): AppData {
  const { data } = useApp()
  if (!data) throw new Error("Application data is not loaded yet")
  return data
}
