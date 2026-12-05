import { CheckIcon, DownloadIcon, FileUpIcon, UploadIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
import { PageHeader } from "@/components/common/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createAdminRepository, describeWriteError, type AdminQuestionDraft } from "@/lib/admin/repo"
import { parseBulkFile, splitDuplicates, type ParsedQuestionRow, type RejectedRow } from "@/lib/admin/transfer"
import { fetchExamSets, fetchQuestionFingerprints } from "@/lib/data/dataset"
import { useApp, useAppData } from "@/lib/state/app-context"
import type { ExamTrackId } from "@/lib/types"
import { toBanglaDigits } from "@/lib/utils"

const IMPORT_DEFAULTS_KEY = "prosnopedia.admin.import.defaults"

interface ImportDefaults {
  trackId?: ExamTrackId
  subject?: string
  examSet?: string
}

function readImportDefaults(): ImportDefaults {
  try {
    const raw = window.localStorage.getItem(IMPORT_DEFAULTS_KEY)
    return raw ? (JSON.parse(raw) as ImportDefaults) : {}
  } catch {
    return {}
  }
}

function saveFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/* Exactly the columns the importer reads. Answer may be 0–3, A–D or ক–ঘ. */
const TEMPLATE_CSV = [
  "id,question,option1,option2,option3,option4,answer,explanation,track,subject,examSet,year,topic",
  'bcs-bangla-9001,"‘চর্যাপদ’ কোন শতকে রচিত হয়?",১০ম শতক,১১শ শতক,১২শ শতক,১৩শ শতক,B,চর্যাপদ দশম থেকে দ্বাদশ শতকে রচিত।,bcs,bangla,48th BCS,2025,',
].join("\n")

const TEMPLATE_JSON = `${JSON.stringify(
  {
    questions: [
      {
        id: "bcs-bangla-9001",
        question: "‘চর্যাপদ’ কোন শতকে রচিত হয়?",
        options: ["১০ম শতক", "১১শ শতক", "১২শ শতক", "১৩শ শতক"],
        answer: 1,
        explanation: "চর্যাপদ দশম থেকে দ্বাদশ শতকে রচিত।",
        track: "bcs",
        subject: "bangla",
        examSet: "48th BCS",
        year: 2025,
        topic: null,
        difficulty: "medium",
        status: "draft",
      },
    ],
  },
  null,
  2,
)}\n`

type RowState = "fresh" | "duplicate-id" | "duplicate-text"

const STATE_LABEL: Record<RowState, string> = {
  fresh: "নতুন",
  "duplicate-id": "আইডি আছে",
  "duplicate-text": "একই প্রশ্ন আছে",
}

function Importer() {
  const data = useAppData()
  const { reload } = useApp()
  const [savedDefaults] = useState(readImportDefaults)
  const [trackId, setTrackId] = useState<ExamTrackId>(savedDefaults.trackId ?? data.settings.activeTrack)
  const [subject, setSubject] = useState(savedDefaults.subject ?? "bangla")
  const [examSet, setExamSet] = useState(savedDefaults.examSet ?? "")
  const [papers, setPapers] = useState<string[]>([])
  const [parsed, setParsed] = useState<{ rows: ParsedQuestionRow[]; rejected: RejectedRow[] } | null>(null)
  const [states, setStates] = useState<Record<number, RowState>>({})
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string } | null>(null)

  /* Last-used defaults persist — a paper left over from another track was a real trap. */
  useEffect(() => {
    try {
      window.localStorage.setItem(
        IMPORT_DEFAULTS_KEY,
        JSON.stringify({ trackId, subject, examSet } satisfies ImportDefaults),
      )
    } catch {
      /* private mode: defaults just will not persist */
    }
  }, [trackId, subject, examSet])

  /* The paper list always belongs to the selected track. */
  useEffect(() => {
    let cancelled = false
    fetchExamSets(trackId)
      .then((sets) => {
        if (!cancelled) setPapers(sets.map((set) => set.title))
      })
      .catch(() => {
        if (!cancelled) setPapers([])
      })
    return () => {
      cancelled = true
    }
  }, [trackId])

  async function handleFile(file: File) {
    setBusy(true)
    setNotice(null)
    try {
      const text = await file.text()
      const result = parseBulkFile(text, file.name, { trackId, subject, examSet: examSet || undefined })
      const fingerprints = await fetchQuestionFingerprints(trackId)
      const split = splitDuplicates(result.rows, fingerprints.ids, fingerprints.texts)
      const nextStates: Record<number, RowState> = {}
      const nextSelected = new Set<number>()
      for (const row of split.fresh) {
        nextStates[row.line] = "fresh"
        nextSelected.add(row.line)
      }
      for (const row of split.duplicateId) nextStates[row.line] = "duplicate-id"
      for (const row of split.duplicateText) nextStates[row.line] = "duplicate-text"
      setParsed({ rows: result.rows, rejected: result.rejected })
      setStates(nextStates)
      setSelected(nextSelected)
      if (result.rows.length === 0) setNotice({ tone: "error", text: "ফাইলে কোনো বৈধ প্রশ্ন পাওয়া যায়নি।" })
    } catch (caught) {
      setNotice({ tone: "error", text: caught instanceof Error ? caught.message : "ফাইল পড়া যায়নি" })
    } finally {
      setBusy(false)
    }
  }

  async function commit() {
    if (!parsed) return
    const drafts: AdminQuestionDraft[] = parsed.rows
      .filter((row) => selected.has(row.line))
      .map((row) => ({
        id: row.id,
        trackId: row.trackId as ExamTrackId,
        examSet: row.examSet,
        examNumber: null,
        year: row.year,
        subject: row.subject,
        topic: row.topic,
        question: row.question,
        options: row.options,
        answer: row.answer,
        explanation: row.explanation,
        difficulty: row.difficulty,
        status: row.status,
      }))
    if (drafts.length === 0) {
      setNotice({ tone: "error", text: "আগে অন্তত একটি সারি বেছে নিন।" })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const inserted = await createAdminRepository().insertQuestions(drafts)
      await createAdminRepository().refreshCounts()
      setNotice({
        tone: "info",
        text: `${toBanglaDigits(inserted)} টি প্রশ্ন খসড়া হিসেবে যোগ হয়েছে। প্রশ্ন ব্যবস্থাপনা পাতায় দেখে প্রকাশ করুন।`,
      })
      setParsed(null)
      setStates({})
      setSelected(new Set())
      await reload()
    } catch (caught) {
      setNotice({ tone: "error", text: describeWriteError(caught) })
    } finally {
      setBusy(false)
    }
  }

  const counts = {
    fresh: Object.values(states).filter((state) => state === "fresh").length,
    duplicateId: Object.values(states).filter((state) => state === "duplicate-id").length,
    duplicateText: Object.values(states).filter((state) => state === "duplicate-text").length,
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="বাল্ক আমদানি"
        eyebrow="অ্যাডমিন"
        description="CSV বা JSON ফাইল থেকে একসাথে অনেক প্রশ্ন যোগ করুন। সংরক্ষণের আগে প্রতিটি সারি দেখা যাবে এবং ডেটাবেসের সাথে মিলিয়ে ডুপ্লিকেট চিহ্নিত হবে।"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileUpIcon className="size-4" />
            ফাইল ও ডিফল্ট মান
          </CardTitle>
          <CardDescription>
            CSV হেডার: id, question, option1…option4, answer, explanation, year, topic (ঐচ্ছিক id/track/subject/examSet)।
            উত্তর 0–3, A–D বা ক–ঘ — একই অর্থ।
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>ট্র্যাক</Label>
              <Select
                value={trackId}
                onValueChange={(value) => {
                  const next = value as ExamTrackId
                  setTrackId(next)
                  /* A paper from another track must never survive the switch. */
                  setExamSet("")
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
              <Label>বিষয় (ফাইলে না থাকলে)</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.manifest.subjects.map((entry) => (
                    <SelectItem key={entry.id} value={entry.id}>
                      {entry.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="import-exam">প্রশ্নপত্র (ফাইলে না থাকলে)</Label>
              <input
                id="import-exam"
                list="import-paper-options"
                value={examSet}
                onChange={(event) => setExamSet(event.target.value)}
                placeholder="প্রশ্নপত্র বেছে নিন বা লিখুন"
                className="h-9 w-full rounded-md border bg-background px-3 text-[14.5px]"
              />
              <datalist id="import-paper-options">
                {papers.map((title) => (
                  <option key={title} value={title} />
                ))}
              </datalist>
              <p className="text-[12.5px] text-muted-foreground">
                {toBanglaDigits(papers.length)} টি প্রশ্নপত্র পাওয়া গেছে এই ট্র্যাকে
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="import-file">ফাইল বেছে নিন (.csv / .json)</Label>
            <input
              id="import-file"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void handleFile(file)
              }}
              className="block w-full cursor-pointer rounded-lg border bg-background px-3 py-2 text-[14.5px] file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-[14px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13.5px] text-muted-foreground">নমুনা ফাইল নামান:</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => saveFile("prosnopedia-template.csv", TEMPLATE_CSV, "text/csv;charset=utf-8")}
            >
              <DownloadIcon className="size-3.5" />
              CSV নমুনা
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => saveFile("prosnopedia-template.json", TEMPLATE_JSON, "application/json")}
            >
              <DownloadIcon className="size-3.5" />
              JSON নমুনা
            </Button>
            <span className="text-[12.5px] text-muted-foreground">
              নমুনায় ঠিক যে কলামগুলো লাগে সেগুলোই আছে — এটাই ভরে পাঠান।
            </span>
          </div>

          {notice ? (
            <p className={notice.tone === "error" ? "text-[14px] text-destructive" : "text-[14px] text-success"}>
              {notice.text}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {parsed ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[14px]">
            <Badge variant="success">{toBanglaDigits(counts.fresh)} নতুন</Badge>
            <Badge variant="warning">{toBanglaDigits(counts.duplicateText)} একই প্রশ্ন আছে</Badge>
            <Badge variant="destructive">{toBanglaDigits(counts.duplicateId)} আইডি আগেই আছে</Badge>
            <Badge variant="outline">{toBanglaDigits(parsed.rejected.length)} বাতিল</Badge>
            <div className="ml-auto flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setSelected(new Set(parsed.rows.map((row) => row.line)))}>
                সব নির্বাচন
              </Button>
              <Button size="sm" onClick={() => void commit()} disabled={busy}>
                <UploadIcon className="size-3.5" />
                {toBanglaDigits(selected.size)} টি আমদানি করুন
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
            <table className="w-full text-[13.5px]">
              <thead className="bg-muted/50 text-left text-[12.5px] uppercase tracking-[0.05em] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium"> </th>
                  <th className="px-4 py-3 font-medium">লাইন</th>
                  <th className="px-4 py-3 font-medium">অবস্থা</th>
                  <th className="px-4 py-3 font-medium">প্রশ্ন</th>
                  <th className="px-4 py-3 font-medium">উত্তর</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map((row) => {
                  const state = states[row.line] ?? "fresh"
                  const duplicate = state !== "fresh"
                  return (
                    <tr key={row.line} className="border-t">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={selected.has(row.line)}
                          onChange={(event) =>
                            setSelected((current) => {
                              const next = new Set(current)
                              if (event.target.checked) next.add(row.line)
                              else next.delete(row.line)
                              return next
                            })
                          }
                        />
                      </td>
                      <td className="px-4 py-3 tabular text-muted-foreground">{toBanglaDigits(row.line)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={duplicate ? "warning" : "success"}>
                          {duplicate ? <XIcon className="size-3" /> : <CheckIcon className="size-3" />}
                          {STATE_LABEL[state]}
                        </Badge>
                      </td>
                      <td className="max-w-md px-4 py-3">
                        <span className="bn line-clamp-2">{row.question}</span>
                        <span className="mt-0.5 block font-mono text-[11.5px] text-muted-foreground">
                          {row.id} · {row.subject} · {row.examSet}
                        </span>
                      </td>
                      <td className="bn px-4 py-3">{row.answer === null ? "—" : ["ক", "খ", "গ", "ঘ"][row.answer]}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {parsed.rejected.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>বাতিল হওয়া সারি</CardTitle>
                <CardDescription>এগুলো সংরক্ষণ করা হবে না — ফাইল ঠিক করে আবার আমদানি করুন।</CardDescription>
              </CardHeader>
              <CardContent className="space-y-1.5 text-[14px]">
                {parsed.rejected.map((row) => (
                  <p key={`${row.line}-${row.message}`} className="text-muted-foreground">
                    লাইন {toBanglaDigits(row.line)}: {row.message} {row.preview ? `— ${row.preview}` : ""}
                  </p>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <p className="text-[13px] text-muted-foreground">
            আমদানি করা প্রশ্ন খসড়া হিসেবে থাকে — প্রশ্ন ব্যবস্থাপনা পাতায় যাচাই করে প্রকাশ করলে অনুশীলন ও পরীক্ষায় আসবে।
          </p>
        </>
      ) : null}
    </div>
  )
}

export function AdminImportPage() {
  return (
    <AdminGate>
      <Importer />
    </AdminGate>
  )
}
