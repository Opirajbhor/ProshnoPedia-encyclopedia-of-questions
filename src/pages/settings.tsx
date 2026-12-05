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
import type { ExamTrackId } from "@/lib/types"

export function SettingsPage() {
  const { data, settings, updateSettings, exportData, importData, resetProgress } = useApp()
  const session = useCloudSession()
  const fileInput = useRef<HTMLInputElement>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [status, setStatus] = useState<{ tone: "info" | "error" | "success"; message: string } | null>(null)

  async function handleImport(file: File) {
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      await importData(parsed)
      setStatus({ tone: "success", message: "ব্যাকআপ ইমপোর্ট হয়েছে এবং ভিউগুলো নতুন করে লোড হয়েছে।" })
    } catch (error) {
      setStatus({ tone: "error", message: error instanceof Error ? error.message : "ইমপোর্ট ব্যর্থ হয়েছে" })
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="সেটিংস"
        eyebrow="পছন্দ ও ডেটা"
        description="প্রশ্ন ও আপনার অগ্রগতি — দুটোই অনলাইনে নিরাপদে সংরক্ষিত থাকে। অ্যাপে কোনো তথ্য জমা রাখা হয় না।"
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
            <CardTitle className="bn">প্রোফাইল</CardTitle>
            <CardDescription className="bn">শুধু ড্যাশবোর্ডে আপনাকে সম্বোধন করতেই এটি ব্যবহৃত হয়।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2.5">
              <Label htmlFor="display-name" className="bn">নাম</Label>
              <Input
                id="display-name"
                value={settings.displayName}
                placeholder={session.name ?? "আপনার নাম"}
                className="bn"
                onChange={(event) => void updateSettings({ displayName: event.target.value })}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label className="bn">থিম</Label>
                <Select
                  value={settings.theme}
                  onValueChange={(value) => void updateSettings({ theme: value as typeof settings.theme })}
                >
                  <SelectTrigger className="bn">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="system">সিস্টেম</SelectItem>
                    <SelectItem value="light">লাইট</SelectItem>
                    <SelectItem value="dark">ডার্ক</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2.5">
                <Label className="bn">ডিফল্ট ট্র্যাক</Label>
                <Select
                  value={settings.activeTrack}
                  onValueChange={(value) => void updateSettings({ activeTrack: value as ExamTrackId })}
                >
                  <SelectTrigger className="bn">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data?.manifest.tracks.map((track) => (
                      <SelectItem key={track.id} value={track.id}>
                        {track.nameBn ?? track.name}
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
            <CardTitle className="bn">পড়ার লক্ষ্য</CardTitle>
            <CardDescription className="bn">ড্যাশবোর্ডের রিংগুলো এই লক্ষ্য থেকেই হিসাব করে। কোনো শাস্তি নেই, শুধু লক্ষ্য।</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2.5">
                <Label htmlFor="goal-questions" className="bn">প্রতিদিন কতটি প্রশ্ন</Label>
                <Input
                  id="goal-questions"
                  type="number"
                  min={0}
                  value={settings.dailyQuestionGoal}
                  onChange={(event) => void updateSettings({ dailyQuestionGoal: Number(event.target.value) || 0 })}
                />
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="goal-minutes" className="bn">প্রতিদিন কত মিনিট পরীক্ষা</Label>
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
                <Label htmlFor="settings-skip-duplicates" className="bn text-[13px]">
                  অনুশীলন ও পরীক্ষায় ডুপ্লিকেট প্রশ্ন এড়িয়ে যান
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="settings-skip-flagged"
                  checked={settings.skipFlagged}
                  onCheckedChange={(checked) => void updateSettings({ skipFlagged: checked })}
                />
                <Label htmlFor="settings-skip-flagged" className="bn text-[13px]">
                  সমস্যাযুক্ত রেকর্ড এড়িয়ে যান (উত্তর অনুপস্থিত বা পরস্পরবিরোধী)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="settings-explanations"
                  checked={settings.showExplanationInPractice}
                  onCheckedChange={(checked) => void updateSettings({ showExplanationInPractice: checked })}
                />
                <Label htmlFor="settings-explanations" className="bn text-[13px]">
                  অনুশীলনের সময় ব্যাখ্যা দেখান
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
            ডেটা ও ব্যাকআপ
          </CardTitle>
          <CardDescription className="bn">
            আপনার অগ্রগতি, সংরক্ষিত প্রশ্ন, নোট, সেটিংস ও পরীক্ষার রেকর্ড একসাথে ব্যাকআপ হিসেবে রাখুন — প্রয়োজনে আবার ফিরিয়েও আনুন।
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void exportData()}>
            <DownloadIcon className="size-3.5" />
            ব্যাকআপ এক্সপোর্ট
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
            <UploadIcon className="size-3.5" />
            ব্যাকআপ ইমপোর্ট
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
          <p className="bn w-full text-[12.5px] leading-relaxed text-muted-foreground">
            ব্যাকআপে আপনার অগ্রগতি, সংরক্ষিত প্রশ্ন, নোট, সেটিংস ও পরীক্ষার রেকর্ড থাকে। প্রশ্নগুলো এতে থাকে না — সেগুলো ডেটাবেসেই থেকে যায়।
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <RefreshCwIcon className="size-3.5 text-muted-foreground" />
            অ্যাকাউন্ট
            <Badge variant={session.userId ? "success" : "outline"}>
              {session.userId ? "লগইন করা আছে" : "লগইন করা নেই"}
            </Badge>
          </CardTitle>
          <CardDescription className="bn">Google অথবা ইমেইল দিয়ে লগইন করা হয়।</CardDescription>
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
              <p className="truncate text-[14px] font-medium">{session.name ?? "লগইন করা ব্যবহারকারী"}</p>
              <p className="truncate text-[12.5px] text-muted-foreground">{session.email ?? "—"}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() =>
                void signOut().then(() => setStatus({ tone: "info", message: "এই ডিভাইসে লগআউট করা হয়েছে।" }))
              }
            >
              <LogOutIcon className="size-3.5" />
              লগআউট
            </Button>
          </div>
          <p className="bn text-[12.5px] leading-relaxed text-muted-foreground">
            লগআউট করলে শুধু এই ব্রাউজারের সেশন মুছে যায় — আপনার অগ্রগতি ডেটাবেসে থেকে যায় এবং আবার লগইন করলেই ফিরে আসে।
          </p>
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-destructive">
            <TrashIcon className="size-3.5" />
            অগ্রগতি মুছে ফেলুন
          </CardTitle>
          <CardDescription className="bn">
            আপনার সব উত্তর, সংরক্ষিত প্রশ্ন, নোট, টপিক স্ট্যাটাস ও পরীক্ষার রেকর্ড ডেটাবেস থেকে মুছে যাবে — শুধু এই ডিভাইস থেকে নয়। ফেরাতে চাইলে আগে একটি ব্যাকআপ এক্সপোর্ট করে রাখুন।
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" variant="destructive" onClick={() => setResetOpen(true)}>
            <TrashIcon className="size-3.5" />
            সব অগ্রগতি মুছুন
          </Button>
        </CardContent>
      </Card>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="bn">সব অগ্রগতি মুছে ফেলবেন?</DialogTitle>
            <DialogDescription className="bn">
              এতে আপনার অ্যাকাউন্টের প্রতিটি উত্তর, সংরক্ষিত প্রশ্ন, নোট, টপিক স্ট্যাটাস ও পরীক্ষার রেকর্ড ডেটাবেস থেকে মুছে যাবে — শুধু এই ডিভাইস থেকে নয়। ফেরাতে চাইলে আগে একটি ব্যাকআপ এক্সপোর্ট করে রাখুন।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setResetOpen(false)}>
              বাতিল
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                void resetProgress().then(() => {
                  setResetOpen(false)
                  setStatus({ tone: "info", message: "অগ্রগতি মুছে ফেলা হয়েছে।" })
                })
              }}
            >
              সব মুছে ফেলুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
