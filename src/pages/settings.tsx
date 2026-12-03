import { DatabaseIcon, DownloadIcon, LogOutIcon, RefreshCwIcon, TrashIcon, UploadIcon } from "lucide-react"
import { useRef, useState } from "react"

import { PageHeader } from "@/components/common/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { useApp } from "@/lib/state/app-context"
import { signOut, useCloudSession } from "@/lib/supabase/auth"
import { formatRelative } from "@/lib/utils"
import type { ExamTrackId } from "@/lib/types"

export function SettingsPage() {
  const { data, settings, updateSettings, exportData, importData, resetProgress, reload } = useApp()
  const session = useCloudSession()
  const fileInput = useRef<HTMLInputElement>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [status, setStatus] = useState<{ tone: "info" | "error" | "success"; message: string } | null>(null)

  async function handleImport(file: File) {
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      await importData(parsed)
      setStatus({ tone: "success", message: "Backup imported and views reloaded." })
    } catch (error) {
      setStatus({ tone: "error", message: error instanceof Error ? error.message : "Import failed" })
    }
  }

  const counts = {
    progress: data?.questionStates.size ?? 0,
    bookmarks: data?.bookmarks.size ?? 0,
    attempts: data?.attempts.length ?? 0,
    notes: data?.notes.size ?? 0,
    topics: data?.topicProgress.size ?? 0,
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        eyebrow="Preferences and data"
        description="Questions and your progress both live in your Supabase project. Nothing is bundled with the app."
      />

      {status ? (
        <p
          className={
            status.tone === "error"
              ? "rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13.5px] text-destructive"
              : status.tone === "success"
                ? "rounded-md border border-success/30 bg-success/5 px-4 py-3 text-[13.5px] text-success"
                : "rounded-md border bg-muted/40 px-4 py-3 text-[13.5px] text-muted-foreground"
          }
        >
          {status.message}
        </p>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>Only used to greet you on the dashboard.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2.5">
              <Label htmlFor="display-name">Name</Label>
              <Input
                id="display-name"
                value={settings.displayName}
                placeholder={session.name ?? "Your name"}
                onChange={(event) => void updateSettings({ displayName: event.target.value })}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label>Theme</Label>
                <Select
                  value={settings.theme}
                  onValueChange={(value) => void updateSettings({ theme: value as typeof settings.theme })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="system">System</SelectItem>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2.5">
                <Label>Default track</Label>
                <Select
                  value={settings.activeTrack}
                  onValueChange={(value) => void updateSettings({ activeTrack: value as ExamTrackId })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data?.manifest.tracks.map((track) => (
                      <SelectItem key={track.id} value={track.id}>
                        {track.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Study goals</CardTitle>
            <CardDescription>Used by the dashboard rings. No penalties, just targets.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label htmlFor="goal-questions">Questions per day</Label>
                <Input
                  id="goal-questions"
                  type="number"
                  min={0}
                  value={settings.dailyQuestionGoal}
                  onChange={(event) => void updateSettings({ dailyQuestionGoal: Number(event.target.value) || 0 })}
                />
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="goal-minutes">Exam minutes per day</Label>
                <Input
                  id="goal-minutes"
                  type="number"
                  min={0}
                  value={settings.dailyMinuteGoal}
                  onChange={(event) => void updateSettings({ dailyMinuteGoal: Number(event.target.value) || 0 })}
                />
              </div>
            </div>
            <Separator />
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Switch
                  id="settings-skip-duplicates"
                  checked={settings.skipDuplicates}
                  onCheckedChange={(checked) => void updateSettings({ skipDuplicates: checked })}
                />
                <Label htmlFor="settings-skip-duplicates" className="text-[13px]">
                  Skip duplicates in practice and exams
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="settings-skip-flagged"
                  checked={settings.skipFlagged}
                  onCheckedChange={(checked) => void updateSettings({ skipFlagged: checked })}
                />
                <Label htmlFor="settings-skip-flagged" className="text-[13px]">
                  Skip flagged records (missing or conflicting answer keys)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="settings-explanations"
                  checked={settings.showExplanationInPractice}
                  onCheckedChange={(checked) => void updateSettings({ showExplanationInPractice: checked })}
                />
                <Label htmlFor="settings-explanations" className="text-[13px]">
                  Show explanations during practice
                </Label>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <DatabaseIcon className="size-3.5 text-muted-foreground" />
            Data and backup
          </CardTitle>
          <CardDescription>
            {counts.progress} question records · {counts.attempts} attempts · {counts.bookmarks} bookmarks ·{" "}
            {counts.notes} notes · {counts.topics} topic statuses — all stored in Supabase.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void exportData()}>
            <DownloadIcon className="size-3.5" />
            Export backup
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
            <UploadIcon className="size-3.5" />
            Import backup
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void handleImport(file)
              event.target.value = ""
            }}
          />
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setResetOpen(true)}>
            <TrashIcon className="size-3.5" />
            Reset progress
          </Button>
          <p className="w-full text-[12.5px] leading-relaxed text-muted-foreground">
            A backup contains progress, bookmarks, notes, settings and exam attempts. Questions are not included — they
            live in the database and are restored by re-running the import script.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <RefreshCwIcon className="size-3.5 text-muted-foreground" />
            Account
            <Badge variant={session.userId ? "success" : "outline"}>{session.userId ? "signed in" : "signed out"}</Badge>
          </CardTitle>
          <CardDescription>Authentication is handled by Supabase Auth (Google or email).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <div className="flex items-center gap-2.5">
            {session.avatarUrl ? (
              <img src={session.avatarUrl} alt="" className="size-8 rounded-full border" referrerPolicy="no-referrer" />
            ) : (
              <span className="grid size-8 place-items-center rounded-full bg-muted text-[12.5px] font-semibold uppercase">
                {(session.name ?? session.email ?? "?").slice(0, 1)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium">{session.name ?? "Signed-in user"}</p>
              <p className="truncate text-[12.5px] text-muted-foreground">{session.email ?? "—"}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() =>
                void signOut().then(() => setStatus({ tone: "info", message: "Signed out on this device." }))
              }
            >
              <LogOutIcon className="size-3.5" />
              Sign out
            </Button>
          </div>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            Signing out only clears this browser session — your progress stays in the database and returns when you sign
            back in.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dataset</CardTitle>
          <CardDescription>
            Version {data?.manifest.version} · live from Supabase · generated{" "}
            {data ? formatRelative(data.manifest.generatedAt) : "—"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <div className="grid gap-2 text-[13.5px] sm:grid-cols-3">
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">Total questions</p>
              <p className="mt-0.5 font-medium tabular">{data?.manifest.counts.total.toLocaleString()}</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">BCS</p>
              <p className="mt-0.5 font-medium tabular">{data?.manifest.counts.bcs.toLocaleString()}</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-2.5 py-2">
              <p className="text-[12px] uppercase tracking-[0.05em] text-muted-foreground">NTRCA</p>
              <p className="mt-0.5 font-medium tabular">{data?.manifest.counts.ntrca.toLocaleString()}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {data?.manifest.sources.map((source) => (
              <div key={source.dataset} className="rounded-md border px-2.5 py-2">
                <p className="text-[13.5px] font-medium">
                  {source.dataset}
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1.5 text-[12.5px] text-primary hover:underline"
                  >
                    repository
                  </a>
                </p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{source.license}</p>
              </div>
            ))}
          </div>

          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            {data?.manifest.flags.total} imported rows carry a quality flag and {data?.manifest.duplicates.questions} are
            duplicates. Refresh the database with <code className="font-mono">pnpm data:load</code>.
          </p>
          <Button size="sm" variant="outline" onClick={() => void reload()}>
            <RefreshCwIcon className="size-3.5" />
            Reload from database
          </Button>
        </CardContent>
      </Card>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset all progress?</DialogTitle>
            <DialogDescription>
              This deletes every answer record, bookmark, note, topic status and exam attempt for your account — in the
              database, not just this device. Export a backup first if you might want it back.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                void resetProgress().then(() => {
                  setResetOpen(false)
                  setStatus({ tone: "info", message: "Progress reset." })
                })
              }}
            >
              Delete everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
