import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom"

import { AuthGate } from "@/components/auth/auth-gate"
import { ErrorState, LoadingState } from "@/components/common/states"
import { AppShell } from "@/components/layout/app-shell"
import { AppProvider, useApp } from "@/lib/state/app-context"
import { AdminExportPage } from "@/pages/admin/export"
import { AdminFlagsPage } from "@/pages/admin/flags"
import { AdminImportPage } from "@/pages/admin/import"
import { AdminMaterialsPage } from "@/pages/admin/materials"
import { AdminOverviewPage } from "@/pages/admin/overview"
import { AdminQuestionsPage } from "@/pages/admin/questions"
import { AdminSubjectsPage } from "@/pages/admin/subjects"
import { AdminSyllabusPage } from "@/pages/admin/syllabus"
import { BookmarksPage } from "@/pages/bookmarks"
import { DashboardPage } from "@/pages/dashboard"
import { ExamOverviewPage } from "@/pages/exam-overview"
import { ExamResultPage } from "@/pages/exam-result"
import { ExamRunPage } from "@/pages/exam-run"
import { ExamsPage } from "@/pages/exams"
import { NotFoundPage } from "@/pages/not-found"
import { PerformancePage } from "@/pages/performance"
import { PracticePage } from "@/pages/practice"
import { PracticeSessionPage } from "@/pages/practice-session"
import { ProfilePage } from "@/pages/profile"
import { QuestionBankPage } from "@/pages/question-bank"
import { RevisionPage } from "@/pages/revision"
import { SettingsPage } from "@/pages/settings"
import { SubjectPage } from "@/pages/subject"
import { TopicPage } from "@/pages/topic"

/**
 * The dataset screens still need the shared data, so the app keeps a loading
 * screen for them — but as a layout route, not a whole-app gate. The
 * Performance page sits outside this gate and owns its own loading skeleton.
 */
function DatasetGate() {
  const { status } = useApp()

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <LoadingState label="প্রশ্নব্যাংক লোড হচ্ছে…" />
      </div>
    )
  }

  return <Outlet />
}

function Bootstrap() {
  const { status, error, reload } = useApp()

  if (status === "error") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <ErrorState message={error ?? "ডেটা লোড করা যায়নি"} onRetry={() => void reload()} />
      </div>
    )
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route element={<DatasetGate />}>
          <Route index element={<DashboardPage />} />
          <Route path="bcs" element={<ExamOverviewPage trackId="bcs" />} />
          <Route path="ntrca" element={<ExamOverviewPage trackId="ntrca" />} />
          <Route path="ntrca/:level" element={<ExamOverviewPage trackId="ntrca" />} />
          <Route path="prep/:trackId/:subjectId" element={<SubjectPage />} />
          <Route path="prep/:trackId/:subjectId/:topicId" element={<TopicPage />} />
          <Route path="question-bank" element={<QuestionBankPage />} />
          <Route path="practice" element={<PracticePage />} />
          <Route path="practice/session" element={<PracticeSessionPage />} />
          <Route path="exams" element={<ExamsPage />} />
          <Route path="exams/:attemptId" element={<ExamRunPage />} />
          <Route path="exams/:attemptId/result" element={<ExamResultPage />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="revision" element={<RevisionPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="admin" element={<AdminOverviewPage />} />
          <Route path="admin/questions" element={<AdminQuestionsPage />} />
          <Route path="admin/subjects" element={<AdminSubjectsPage />} />
          <Route path="admin/syllabus" element={<AdminSyllabusPage />} />
          <Route path="admin/materials" element={<AdminMaterialsPage />} />
          <Route path="admin/import" element={<AdminImportPage />} />
          <Route path="admin/export" element={<AdminExportPage />} />
          <Route path="admin/flags" element={<AdminFlagsPage />} />
        </Route>
        <Route path="performance" element={<PerformancePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthGate>
        <AppProvider>
          <Bootstrap />
        </AppProvider>
      </AuthGate>
    </BrowserRouter>
  )
}
