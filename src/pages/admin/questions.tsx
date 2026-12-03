import { PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { makeRowId } from "@/lib/admin/config"
import { createAdminRepository, describeWriteError, type AdminQuestionDraft } from "@/lib/admin/repo"
import { loadTrackQuestions } from "@/lib/data/dataset"
import { useApp, useAppData } from "@/lib/state/app-context"
import type { ExamTrackId, Question } from "@/lib/types"
import { toBanglaDigits } from "@/lib/utils"

const MARKERS = ["ক", "খ", "গ", "ঘ"]
const PAGE_SIZE = 15

function newDraft(trackId: ExamTrackId, subject: string, examSet: string): AdminQuestionDraft {
  return {
    id: makeRowId("admin"),
    trackId,
    examSet,
    examNumber: null,
    year: null,
    subject,
    topic: null,
    question: "",
    options: ["", "", "", ""],
    answer: null,
    explanation: "",
    difficulty: null,
  }
}

function QuestionForm({ draft, onClose, onSaved }: { draft: AdminQuestionDraft; onClose: () => void; onSaved: () => void }) {
  const data = useAppData()
  const [form, setForm] = useState<AdminQuestionDraft>(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isNew = draft.question === "" && draft.options.every((option) => option === "")

  function setOption(index: number, value: string) {
    setForm((current) => ({ ...current, options: current.options.map((option, i) => (i === index ? value : option)) }))
  }

  async function submit() {
    if (!form.question.trim()) return setError("প্রশ্নের লেখা দিন।")
    if (!form.examSet.trim()) return setError("প্রশ্নপত্রের নাম দিন (যেমন 35th BCS)।")
    if (!form.subject) return setError("বিষয় বেছে নিন।")
    if (form.options.some((option) => !option.trim())) return setError("চারটি অপশনই পূরণ করুন।")
    if (form.answer === null) return setError("সঠিক উত্তর বেছে নিন।")

    setBusy(true)
    setError(null)
    try {
      await createAdminRepository().saveQuestion({
        ...form,
        question: form.question.trim(),
        examSet: form.examSet.trim(),
        options: form.options.map((option) => option.trim()),
        explanation: form.explanation.trim(),
      })
      await createAdminRepository().refreshCounts()
      onSaved()
    } catch (caught) {
      setError(describeWriteError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{isNew ? "নতুন প্রশ্ন" : "প্রশ্ন সম্পাদনা"}</DialogTitle>
        <DialogDescription>
          আইডি: <span className="font-mono">{form.id}</span> — সংরক্ষণের পর প্রশ্নব্যাংকে দেখা যাবে।
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>ট্র্যাক</Label>
            <Select
              value={form.trackId}
              onValueChange={(value) => setForm((current) => ({ ...current, trackId: value as ExamTrackId }))}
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
            <Label htmlFor="exam-set">প্রশ্নপত্র</Label>
            <Input
              id="exam-set"
              value={form.examSet}
              onChange={(event) => setForm((current) => ({ ...current, examSet: event.target.value }))}
              placeholder="35th BCS"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="year">সাল</Label>
            <Input
              id="year"
              type="number"
              value={form.year ?? ""}
              onChange={(event) =>
                setForm((current) => ({ ...current, year: event.target.value === "" ? null : Number(event.target.value) }))
              }
              placeholder="2024"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>বিষয়</Label>
            <Select value={form.subject} onValueChange={(value) => setForm((current) => ({ ...current, subject: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="বিষয় বেছে নিন" />
              </SelectTrigger>
              <SelectContent>
                {data.manifest.subjects.map((subject) => (
                  <SelectItem key={subject.id} value={subject.id}>
                    {subject.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="topic">টপিক (ঐচ্ছিক)</Label>
            <Input
              id="topic"
              value={form.topic ?? ""}
              onChange={(event) => setForm((current) => ({ ...current, topic: event.target.value || null }))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="question">প্রশ্ন</Label>
          <Textarea
            id="question"
            value={form.question}
            onChange={(event) => setForm((current) => ({ ...current, question: event.target.value }))}
            rows={3}
            className="bn"
          />
        </div>

        <div className="space-y-2">
          <Label>চারটি অপশন</Label>
          {form.options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="bn grid size-7 shrink-0 place-items-center rounded-full border bg-muted/60 text-[14px]">
                {MARKERS[index]}
              </span>
              <Input
                value={option}
                onChange={(event) => setOption(index, event.target.value)}
                className="bn"
                aria-label={`অপশন ${MARKERS[index]}`}
              />
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>সঠিক উত্তর</Label>
            <Select
              value={form.answer === null ? "" : String(form.answer)}
              onValueChange={(value) => setForm((current) => ({ ...current, answer: Number(value) }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="বেছে নিন" />
              </SelectTrigger>
              <SelectContent>
                {MARKERS.map((marker, index) => (
                  <SelectItem key={marker} value={String(index)}>
                    {marker} — {form.options[index]?.slice(0, 40) || "…"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>কঠিনতা (ঐচ্ছিক)</Label>
            <Select
              value={form.difficulty ?? "none"}
              onValueChange={(value) =>
                setForm((current) => ({
                  ...current,
                  difficulty: value === "none" ? null : (value as AdminQuestionDraft["difficulty"]),
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">নির্ধারিত নয়</SelectItem>
                <SelectItem value="easy">সহজ</SelectItem>
                <SelectItem value="medium">মধ্যম</SelectItem>
                <SelectItem value="hard">কঠিন</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="explanation">ব্যাখ্যা</Label>
          <Textarea
            id="explanation"
            value={form.explanation}
            onChange={(event) => setForm((current) => ({ ...current, explanation: event.target.value }))}
            rows={3}
            className="bn"
            placeholder="ব্যাখ্যা না থাকলে খালি রাখুন — অনুমান করে লিখবেন না।"
          />
        </div>

        {error ? <p className="text-[13.5px] leading-relaxed text-destructive">{error}</p> : null}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          বাতিল
        </Button>
        <Button onClick={() => void submit()} disabled={busy}>
          সংরক্ষণ
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function Editor() {
  const data = useAppData()
  const { reload } = useApp()
  const [trackId, setTrackId] = useState<ExamTrackId>(data.settings.activeTrack)
  const [subject, setSubject] = useState("all")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const [questions, setQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string } | null>(null)
  const [draft, setDraft] = useState<AdminQuestionDraft | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const track = data.manifest.tracks.find((entry) => entry.id === trackId)
    if (!track) return
    setLoading(true)
    setError(null)
    try {
      const list = await loadTrackQuestions(track, data.manifest.version)
      setQuestions(list.slice(0, 1000))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "প্রশ্ন লোড করা যায়নি")
    } finally {
      setLoading(false)
    }
  }, [data.manifest.tracks, data.manifest.version, trackId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setPage(0)
  }, [subject, search, trackId])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return questions.filter((question) => {
      if (subject !== "all" && question.subject !== subject) return false
      if (!needle) return true
      return question.question.toLowerCase().includes(needle) || question.id.toLowerCase().includes(needle)
    })
  }, [questions, search, subject])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const visible = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  const subjectFiltered = useMemo(
    () => data.manifest.subjects.filter((entry) => questions.some((question) => question.subject === entry.id)),
    [data.manifest.subjects, questions],
  )

  async function remove(id: string) {
    setNotice(null)
    try {
      await createAdminRepository().deleteQuestion(id)
      await createAdminRepository().refreshCounts()
      setConfirmId(null)
      setNotice({ tone: "info", text: "প্রশ্নটি মুছে ফেলা হয়েছে।" })
      await load()
      await reload()
    } catch (caught) {
      setNotice({ tone: "error", text: describeWriteError(caught) })
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="প্রশ্ন ব্যবস্থাপনা"
        eyebrow="অ্যাডমিন"
        description={`${trackId} ট্র্যাকের প্রথম ১০০০ প্রশ্ন দেখানো হচ্ছে — সার্চ ও বিষয় দিয়ে সীমিত করুন।`}
        actions={
          <Button
            onClick={() => setDraft(newDraft(trackId, subject === "all" ? "bangla" : subject, ""))}
            className="bn"
          >
            <PlusIcon className="size-4" />
            নতুন প্রশ্ন
          </Button>
        }
      />

      <div className="grid gap-3 rounded-xl border bg-card p-4 shadow-card sm:grid-cols-3">
        <Select value={trackId} onValueChange={(value) => setTrackId(value as ExamTrackId)}>
          <SelectTrigger aria-label="ট্র্যাক">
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
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger aria-label="বিষয়">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব বিষয়</SelectItem>
            {subjectFiltered.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="প্রশ্ন বা আইডি খুঁজুন…"
            className="bn pl-9"
            aria-label="প্রশ্ন খুঁজুন"
          />
        </div>
      </div>

      {notice ? (
        <p className={notice.tone === "error" ? "text-[13.5px] text-destructive" : "text-[13.5px] text-success"}>
          {notice.text}
        </p>
      ) : null}

      {loading ? <LoadingState label="প্রশ্ন লোড হচ্ছে…" /> : null}
      {error ? <ErrorState message={error} /> : null}

      {!loading && !error && filtered.length === 0 ? (
        <EmptyState icon={SearchIcon} title="কোনো প্রশ্ন পাওয়া যায়নি" description="সার্চ বা বিষয় ফিল্টার বদলে দেখুন।" />
      ) : null}

      {!loading && !error && filtered.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/50 text-left text-[12.5px] uppercase tracking-[0.05em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">আইডি</th>
                <th className="px-4 py-3 font-medium">প্রশ্নপত্র</th>
                <th className="px-4 py-3 font-medium">বিষয়</th>
                <th className="px-4 py-3 font-medium">প্রশ্ন</th>
                <th className="px-4 py-3 font-medium">উত্তর</th>
                <th className="px-4 py-3 text-right font-medium"> </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((question) => (
                <tr key={question.id} className="border-t align-top">
                  <td className="px-4 py-3 font-mono text-[12.5px] text-muted-foreground">{question.id}</td>
                  <td className="px-4 py-3">
                    {question.examSet}
                    {question.year ? <span className="text-muted-foreground"> · {toBanglaDigits(question.year)}</span> : null}
                  </td>
                  <td className="px-4 py-3">{question.subjectName}</td>
                  <td className="max-w-md px-4 py-3">
                    <span className="bn line-clamp-2">{question.question}</span>
                    {question.flags.length > 0 ? (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {question.flags.slice(0, 3).map((flag) => (
                          <Badge key={flag} variant="outline">
                            {flag}
                          </Badge>
                        ))}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {question.answer === null ? (
                      <Badge variant="destructive">নেই</Badge>
                    ) : (
                      <span className="bn">{MARKERS[question.answer]}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      {confirmId === question.id ? (
                        <>
                          <Button size="sm" variant="destructive" onClick={() => void remove(question.id)}>
                            মুছুন
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                            বাতিল
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="সম্পাদনা"
                            onClick={() =>
                              setDraft({
                                id: question.id,
                                trackId: question.examTrack,
                                examSet: question.examSet,
                                examNumber: question.examNumber,
                                year: question.year,
                                subject: question.subject,
                                topic: question.topic,
                                question: question.question,
                                options: [0, 1, 2, 3].map((index) => question.options[index] ?? ""),
                                answer: question.answer,
                                explanation: question.explanation,
                                difficulty: question.difficulty,
                              })
                            }
                          >
                            <PencilIcon className="size-4" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="মুছুন"
                            onClick={() => setConfirmId(question.id)}
                          >
                            <TrashIcon className="size-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {filtered.length > PAGE_SIZE ? (
        <div className="flex items-center justify-between">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
            পূর্ববর্তী
          </Button>
          <span className="text-[13px] tabular text-muted-foreground">
            পাতা {page + 1} / {pageCount} · {filtered.length} প্রশ্ন
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= pageCount}
            onClick={() => setPage((value) => value + 1)}
          >
            পরবর্তী
          </Button>
        </div>
      ) : null}

      <Dialog open={draft !== null} onOpenChange={(open) => (open ? null : setDraft(null))}>
        {draft ? (
          <QuestionForm
            draft={draft}
            onClose={() => setDraft(null)}
            onSaved={() => {
              setDraft(null)
              setNotice({ tone: "info", text: "সংরক্ষণ হয়েছে।" })
              void load().then(() => reload())
            }}
          />
        ) : null}
      </Dialog>
    </div>
  )
}

export function AdminQuestionsPage() {
  return (
    <AdminGate>
      <Editor />
    </AdminGate>
  )
}
