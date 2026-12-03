import { NotebookPenIcon, PencilIcon, PlusIcon, TrashIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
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
import { createAdminRepository, describeWriteError, type AdminMaterialDraft } from "@/lib/admin/repo"
import { clearDatasetMemoryCache, fetchSyllabus } from "@/lib/data/dataset"
import { clearMaterialCache, listSubjectMaterials, topicKeyFor, type AdminMaterialRow } from "@/lib/data/materials"
import { useAppData } from "@/lib/state/app-context"
import type { ExamTrackId, Syllabus } from "@/lib/types"

function MaterialForm({
  draft,
  topicOptions,
  onClose,
  onSaved,
}: {
  draft: AdminMaterialDraft
  topicOptions: { key: string; label: string }[]
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!form.topicKey) return setError("টপিক বেছে নিন।")
    if (!form.title.trim()) return setError("শিরোনাম দিন।")
    if (/^https?:\/\//i.test(form.content.trim())) return setError("নোটের লেখা দিন, লিংক নয়।")
    setBusy(true)
    setError(null)
    try {
      await createAdminRepository().saveMaterial({
        ...form,
        title: form.title.trim(),
        summary: form.summary.trim(),
        content: form.content.trim(),
        sourceName: form.sourceName.trim(),
        sourceUrl: form.sourceUrl.trim(),
      })
      onSaved()
    } catch (caught) {
      setError(describeWriteError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <NotebookPenIcon className="size-4" />
          পড়ার নোট / লিংক
        </DialogTitle>
        <DialogDescription>
          নোট নিজের ভাষায় লিখুন এবং সূত্রের লিংক দিন — হুবহু কপি করবেন না (AGENTS.md)।
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>টপিক</Label>
          <Select value={form.topicKey} onValueChange={(value) => setForm((current) => ({ ...current, topicKey: value }))}>
            <SelectTrigger>
              <SelectValue placeholder="টপিক বেছে নিন" />
            </SelectTrigger>
            <SelectContent>
              {topicOptions.map((option) => (
                <SelectItem key={option.key} value={option.key}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>ধরন</Label>
            <Select value={form.kind} onValueChange={(value) => setForm((current) => ({ ...current, kind: value }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="note">নোট</SelectItem>
                <SelectItem value="link">লিংক</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="material-position">ক্রম</Label>
            <Input
              id="material-position"
              type="number"
              value={form.position}
              onChange={(event) => setForm((current) => ({ ...current, position: Number(event.target.value) }))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="material-title">শিরোনাম</Label>
          <Input
            id="material-title"
            className="bn"
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="material-summary">সারসংক্ষেপ</Label>
          <Input
            id="material-summary"
            className="bn"
            value={form.summary}
            onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="material-content">নোটের লেখা</Label>
          <Textarea
            id="material-content"
            rows={7}
            className="bn"
            value={form.content}
            onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))}
            placeholder={"## উপশিরোনাম\n- পয়েন্ট\n**গুরুত্বপূর্ণ**"}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="material-source">সূত্রের নাম</Label>
            <Input
              id="material-source"
              value={form.sourceName}
              onChange={(event) => setForm((current) => ({ ...current, sourceName: event.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="material-url">সূত্রের লিংক</Label>
            <Input
              id="material-url"
              value={form.sourceUrl}
              onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))}
              placeholder="https://…"
            />
          </div>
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
  const [trackId, setTrackId] = useState<ExamTrackId>(data.settings.activeTrack)
  const [subjectId, setSubjectId] = useState("")
  const [syllabus, setSyllabus] = useState<Syllabus | null>(null)
  const [rows, setRows] = useState<AdminMaterialRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string } | null>(null)
  const [draft, setDraft] = useState<AdminMaterialDraft | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchSyllabus(trackId)
      .then((next) => {
        if (active) setSyllabus(next)
      })
      .catch(() => {
        if (active) setSyllabus(null)
      })
    return () => {
      active = false
    }
  }, [trackId])

  useEffect(() => {
    setSubjectId("")
  }, [trackId])

  const load = useCallback(async () => {
    if (!subjectId) {
      setRows([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      setRows(await listSubjectMaterials(trackId, subjectId))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "নোট লোড করা যায়নি")
    } finally {
      setLoading(false)
    }
  }, [subjectId, trackId])

  useEffect(() => {
    void load()
  }, [load])

  const subject = syllabus?.subjects.find((entry) => entry.id === subjectId) ?? null

  const topicOptions = useMemo(
    () =>
      (subject?.chapters ?? []).flatMap((chapter) =>
        chapter.topics.map((topic) => ({
          key: topicKeyFor(trackId, subjectId, topic.id),
          label: `${chapter.nameBn ?? chapter.name} → ${topic.nameBn ?? topic.name}`,
        })),
      ),
    [subject, subjectId, trackId],
  )

  function newDraft(): AdminMaterialDraft {
    return {
      id: makeRowId("material"),
      trackId,
      subjectId,
      topicKey: topicOptions[0]?.key ?? "",
      kind: "note",
      title: "",
      summary: "",
      content: "",
      sourceName: "",
      sourceUrl: "",
      position: rows.length * 10,
    }
  }

  async function remove(id: string) {
    setNotice(null)
    try {
      await createAdminRepository().deleteMaterial(id)
      setConfirmId(null)
      setNotice({ tone: "info", text: "মুছে ফেলা হয়েছে।" })
      clearMaterialCache()
      await load()
    } catch (caught) {
      setNotice({ tone: "error", text: describeWriteError(caught) })
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="নোট ও লিংক"
        eyebrow="অ্যাডমিন"
        description="টপিকভিত্তিক পড়ার নোট ও সূত্র। টপিক পাতা এই তালিকা থেকেই দেখায়।"
        actions={
          subject ? (
            <Button onClick={() => setDraft(newDraft())} className="bn">
              <PlusIcon className="size-4" />
              নতুন নোট
            </Button>
          ) : null
        }
      />

      <div className="grid gap-3 rounded-xl border bg-card p-4 shadow-card sm:grid-cols-2">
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
        <Select value={subjectId} onValueChange={setSubjectId}>
          <SelectTrigger aria-label="বিষয়">
            <SelectValue placeholder="বিষয় বেছে নিন" />
          </SelectTrigger>
          <SelectContent>
            {(syllabus?.subjects ?? []).map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.nameBn ?? entry.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {notice ? (
        <p className={notice.tone === "error" ? "text-[13.5px] text-destructive" : "text-[13.5px] text-success"}>
          {notice.text}
        </p>
      ) : null}

      {!subjectId ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-[14px] text-muted-foreground">
          ট্র্যাক ও বিষয় বেছে নিন — তারপর সেই বিষয়ের নোট দেখা যাবে।
        </p>
      ) : null}

      {loading ? <LoadingState label="নোট লোড হচ্ছে…" /> : null}
      {error ? <ErrorState message={error} /> : null}

      {subjectId && !loading && !error ? (
        rows.length === 0 ? (
          <p className="rounded-xl border bg-card px-4 py-8 text-center text-[14px] text-muted-foreground">
            এই বিষয়ে এখনো কোনো নোট যোগ করা হয়নি।
          </p>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.id} className="rounded-xl border bg-card p-4 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="bn text-[15px] font-semibold">{row.title}</p>
                    <p className="font-mono text-[12px] text-muted-foreground">{row.topicKey}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={row.kind === "link" ? "info" : "secondary"}>{row.kind}</Badge>
                    {confirmId === row.id ? (
                      <>
                        <Button size="sm" variant="destructive" onClick={() => void remove(row.id)}>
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
                              id: row.id,
                              trackId,
                              subjectId,
                              topicKey: row.topicKey,
                              kind: row.kind,
                              title: row.title,
                              summary: row.summary,
                              content: row.content ?? "",
                              sourceName: row.sourceName ?? "",
                              sourceUrl: row.sourceUrl ?? "",
                              position: row.position,
                            })
                          }
                        >
                          <PencilIcon className="size-4" />
                        </Button>
                        <Button size="icon-sm" variant="ghost" aria-label="মুছুন" onClick={() => setConfirmId(row.id)}>
                          <TrashIcon className="size-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {row.summary ? (
                  <p className="bn mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{row.summary}</p>
                ) : null}
                {row.sourceUrl ? (
                  <a
                    href={row.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-[13px] text-primary hover:underline"
                  >
                    {row.sourceName || row.sourceUrl}
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}

      <Dialog open={draft !== null} onOpenChange={(open) => (open ? null : setDraft(null))}>
        {draft ? (
          <MaterialForm
            draft={draft}
            topicOptions={topicOptions}
            onClose={() => setDraft(null)}
            onSaved={() => {
              setDraft(null)
              setNotice({ tone: "info", text: "সংরক্ষণ হয়েছে।" })
              clearMaterialCache()
              clearDatasetMemoryCache()
              void load()
            }}
          />
        ) : null}
      </Dialog>
    </div>
  )
}

export function AdminMaterialsPage() {
  return (
    <AdminGate>
      <Editor />
    </AdminGate>
  )
}
