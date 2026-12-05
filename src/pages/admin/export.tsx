import { DownloadIcon, FileJsonIcon, Loader2Icon } from "lucide-react"
import { useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
import { PageHeader } from "@/components/common/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toCsv, toJson, type ExportRow } from "@/lib/admin/transfer"
import { fetchExamSets, fetchQuestionPage } from "@/lib/data/dataset"
import { useAppData } from "@/lib/state/app-context"
import type { ExamTrackId } from "@/lib/types"
import { toBanglaDigits } from "@/lib/utils"

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function Exporter() {
  const data = useAppData()
  const [trackId, setTrackId] = useState<ExamTrackId>(data.settings.activeTrack)
  const [subject, setSubject] = useState("all")
  const [examSet, setExamSet] = useState("all")
  const [flagsOnly, setFlagsOnly] = useState(false)
  const [includeDrafts, setIncludeDrafts] = useState(false)
  const [papers, setPapers] = useState<string[]>([])
  const [rows, setRows] = useState<ExportRow[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function loadPapers(nextTrack: ExamTrackId) {
    try {
      const sets = await fetchExamSets(nextTrack)
      setPapers(sets.map((set) => set.title))
    } catch {
      setPapers([])
    }
  }

  async function collect() {
    setBusy(true)
    setMessage(null)
    try {
      const collected: ExportRow[] = []
      const pageSize = 1000
      for (let page = 0; page < 40; page += 1) {
        const result = await fetchQuestionPage({
          trackIds: [trackId],
          subject: subject === "all" ? null : subject,
          examSet: examSet === "all" ? null : examSet,
          flagsOnly,
          includeDrafts,
          page,
          pageSize,
        })
        collected.push(
          ...result.rows.map((question) => ({
            id: question.id,
            track: question.examTrack,
            examSet: question.examSet,
            year: question.year,
            subject: question.subjectName,
            topic: question.topic,
            question: question.question,
            options: question.options,
            answer: question.answer,
            explanation: question.explanation,
            flags: question.flags,
          })),
        )
        if (result.rows.length < pageSize) break
      }
      setRows(collected)
      setMessage(`${toBanglaDigits(collected.length)} টি প্রশ্ন প্রস্তুত — এখন JSON বা CSV নামান।`)
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "ডেটা আনা যায়নি")
      setRows(null)
    } finally {
      setBusy(false)
    }
  }

  const scopeName = [trackId, subject === "all" ? "all-subjects" : subject, examSet === "all" ? null : examSet]
    .filter(Boolean)
    .join("-")

  return (
    <div className="space-y-5">
      <PageHeader
        title="এক্সপোর্ট"
        eyebrow="অ্যাডমিন"
        description="প্রশ্নপত্র বা বিষয়ভিত্তিক প্রশ্ন নামিয়ে সোর্স ডেটাসেটের সাথে মিলিয়ে দেখুন কোন প্রশ্ন বাদ পড়েছে।"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileJsonIcon className="size-4" />
            সীমা বেছে নিন
          </CardTitle>
          <CardDescription>
            এক প্রশ্নপত্র = এক ফাইল: বাদ পড়া প্রশ্ন খুঁজে বের করা সহজ। ড্রাফট বাদ থাকে, চাইলে চালু করুন।
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>ট্র্যাক</Label>
              <Select
                value={trackId}
                onValueChange={(value) => {
                  setTrackId(value as ExamTrackId)
                  setSubject("all")
                  setExamSet("all")
                  void loadPapers(value as ExamTrackId)
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.manifest.tracks.map((track) => (
                    <SelectItem key={track.id} value={track.id}>
                      {track.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>বিষয়</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">সব বিষয়</SelectItem>
                  {data.manifest.subjects
                    .filter((entry) => (entry.counts[trackId] ?? 0) > 0)
                    .map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>
                        {entry.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>প্রশ্নপত্র</Label>
              <Select value={examSet} onValueChange={setExamSet}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">সব প্রশ্নপত্র</SelectItem>
                  {papers.map((title) => (
                    <SelectItem key={title} value={title}>
                      {title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-[14px]">
              <Switch checked={flagsOnly} onCheckedChange={setFlagsOnly} id="export-flags" />
              শুধু চিহ্নিত প্রশ্ন
            </label>
            <label className="flex items-center gap-2 text-[14px]">
              <Switch checked={includeDrafts} onCheckedChange={setIncludeDrafts} id="export-drafts" />
              খসড়াও ধরুন
            </label>
            <Button size="sm" onClick={() => void collect()} disabled={busy} className="ml-auto">
              {busy ? <Loader2Icon className="size-3.5 animate-spin" /> : <DownloadIcon className="size-3.5" />}
              ডেটা আনুন
            </Button>
          </div>

          {message ? <p className="text-[14px] text-muted-foreground">{message}</p> : null}

          {rows && rows.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="tabular">
                {toBanglaDigits(rows.length)} প্রশ্ন
              </Badge>
              <Button size="sm" variant="outline" onClick={() => download(`${scopeName}.json`, toJson(rows), "application/json")}>
                JSON নামান
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => download(`${scopeName}.csv`, toCsv(rows), "text/csv;charset=utf-8")}
              >
                CSV নামান
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {rows && rows.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/50 text-left text-[12.5px] uppercase tracking-[0.05em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">আইডি</th>
                <th className="px-4 py-3 font-medium">প্রশ্নপত্র</th>
                <th className="px-4 py-3 font-medium">বিষয়</th>
                <th className="px-4 py-3 font-medium">প্রশ্ন</th>
                <th className="px-4 py-3 font-medium">উত্তর</th>
                <th className="px-4 py-3 font-medium">চিহ্ন</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 200).map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="px-4 py-3 font-mono text-[12.5px] text-muted-foreground">{row.id}</td>
                  <td className="px-4 py-3">
                    {row.examSet}
                    {row.year ? <span className="text-muted-foreground"> · {toBanglaDigits(row.year)}</span> : null}
                  </td>
                  <td className="px-4 py-3">{row.subject}</td>
                  <td className="max-w-md px-4 py-3">
                    <span className="bn line-clamp-2">{row.question}</span>
                  </td>
                  <td className="bn px-4 py-3">{row.answer === null ? "—" : ["ক", "খ", "গ", "ঘ"][row.answer]}</td>
                  <td className="px-4 py-3">
                    {row.flags.length > 0 ? (
                      <span className="flex flex-wrap gap-1">
                        {row.flags.map((flag) => (
                          <Badge key={flag} variant="outline">
                            {flag}
                          </Badge>
                        ))}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 200 ? (
            <p className="border-t px-4 py-3 text-[13px] text-muted-foreground">
              প্রথম ২০০ সারি দেখানো হচ্ছে — ফাইলে সবগুলোই থাকবে।
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function AdminExportPage() {
  return (
    <AdminGate>
      <Exporter />
    </AdminGate>
  )
}
