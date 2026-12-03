import type {
  Attempt,
  Bookmark,
  QuestionState,
  Settings,
  TopicNote,
  TopicProgress,
} from "@/lib/types"

export interface ExportBundle {
  format: "prep-platform-backup"
  version: 1
  exportedAt: string
  settings: Settings
  questionStates: QuestionState[]
  bookmarks: Bookmark[]
  topicProgress: TopicProgress[]
  notes: TopicNote[]
  attempts: Attempt[]
}

export const DEFAULT_SETTINGS: Settings = {
  displayName: "",
  activeTrack: "bcs",
  theme: "system",
  defaultNegativeMark: 0.5,
  skipDuplicates: true,
  skipFlagged: true,
  showExplanationInPractice: true,
  dailyQuestionGoal: 50,
  dailyMinuteGoal: 60,
  syncEnabled: false,
  lastSyncAt: null,
  updatedAt: new Date().toISOString(),
}

export interface Repository {
  getSettings(): Promise<Settings>
  saveSettings(settings: Settings): Promise<void>
  listQuestionStates(): Promise<QuestionState[]>
  saveQuestionStates(states: QuestionState[]): Promise<void>
  listBookmarks(): Promise<Bookmark[]>
  saveBookmark(bookmark: Bookmark): Promise<void>
  deleteBookmark(questionId: string): Promise<void>
  listTopicProgress(): Promise<TopicProgress[]>
  saveTopicProgress(progress: TopicProgress): Promise<void>
  listNotes(): Promise<TopicNote[]>
  saveNote(note: TopicNote): Promise<void>
  listAttempts(): Promise<Attempt[]>
  saveAttempt(attempt: Attempt): Promise<void>
  deleteAttempt(id: string): Promise<void>
  exportAll(): Promise<ExportBundle>
  importAll(bundle: ExportBundle): Promise<void>
}

export function isExportBundle(value: unknown): value is ExportBundle {
  if (!value || typeof value !== "object") return false
  const bundle = value as Partial<ExportBundle>
  return (
    bundle.format === "prep-platform-backup" &&
    bundle.version === 1 &&
    Array.isArray(bundle.questionStates) &&
    Array.isArray(bundle.bookmarks) &&
    Array.isArray(bundle.topicProgress) &&
    Array.isArray(bundle.notes) &&
    Array.isArray(bundle.attempts)
  )
}
