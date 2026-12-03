import { LayersIcon, PencilIcon, PlusIcon, TrashIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
import { PageHeader } from "@/components/common/page-header"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { makeRowId } from "@/lib/admin/config"
import { createAdminRepository, describeWriteError } from "@/lib/admin/repo"
import { clearDatasetMemoryCache, fetchSyllabus } from "@/lib/data/dataset"
import { useAppData } from "@/lib/state/app-context"
import type { ExamTrackId, Syllabus } from "@/lib/types"

type EditorDialog =
  | { kind: "chapter"; name: string; position: number }
  | { kind: "new-topic"; chapterId: string; name: string; position: number }
  | { kind: "edit-topic"; topicId: string; chapterId: string; name: string; position: number }

function Editor() {
  const data = useAppData()
  const [trackId, setTrackId] = useState<ExamTrackId>(data.settings.activeTrack)
  const [subjectId, setSubjectId] = useState("")
  const [syllabus, setSyllabus] = useState<Syllabus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string } | null>(null)
  const [dialog, setDialog] = useState<EditorDialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmTopic, setConfirmTopic] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setSyllabus(await fetchSyllabus(trackId))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "সিলেবাস লোড করা যায়নি")
    } finally {
      setLoading(false)
    }
  }, [trackId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setSubjectId("")
  }, [trackId])

  const subject = syllabus?.subjects.find((entry) => entry.id === subjectId) ?? null

  async function commit() {
    if (!dialog || !subject) return
    if (!dialog.name.trim()) return setNotice({ tone: "error", text: "নাম দিন।" })
    setBusy(true)
    setNotice(null)
    try {
      const repo = createAdminRepository()
      if (dialog.kind === "chapter") {
        await repo.saveChapter({
          id: makeRowId(`${trackId}-${subjectId}-c`),
          trackId,
          subjectId,
          name: dialog.name.trim(),
          position: dialog.position,
        })
      } else if (dialog.kind === "new-topic") {
        await repo.saveTopic({
          id: makeRowId(`${trackId}-${subjectId}-t`),
          chapterId: dialog.chapterId,
          trackId,
          subjectId,
          name: dialog.name.trim(),
          position: dialog.position,
        })
      } else {
        await repo.saveTopic({
          id: dialog.topicId,
          chapterId: dialog.chapterId,
          trackId,
          subjectId,
          name: dialog.name.trim(),
          position: dialog.position,
        })
      }
      clearDatasetMemoryCache()
      setDialog(null)
      setNotice({ tone: "info", text: "সংরক্ষণ হয়েছে।" })
      await load()
    } catch (caught) {
      setNotice({ tone: "error", text: describeWriteError(caught) })
    } finally {
      setBusy(false)
    }
  }

  async function removeTopic(id: string) {
    setNotice(null)
    try {
      await createAdminRepository().deleteTopic(id)
      setConfirmTopic(null)
      setNotice({ tone: "info", text: "টপিক মুছে ফেলা হয়েছে।" })
      clearDatasetMemoryCache()
      await load()
    } catch (caught) {
      setNotice({ tone: "error", text: describeWriteError(caught) })
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="সিলেবাস"
        eyebrow="অ্যাডমিন"
        description="ট্র্যাক ও বিষয় বেছে নিয়ে অধ্যায় এবং টপিক যোগ করুন। প্রশ্নব্যাংকের টপিক ফিল্টার এই নামগুলো থেকেই তৈরি হয়।"
        actions={
          subject ? (
            <Button
              onClick={() =>
                setDialog({ kind: "chapter", name: "", position: (subject.chapters.length + 1) * 10 })
              }
            >
              <PlusIcon className="size-4" />
              নতুন অধ্যায়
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

      {loading ? <LoadingState label="সিলেবাস লোড হচ্ছে…" /> : null}
      {error ? <ErrorState message={error} /> : null}

      {!loading && !error && !subject ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-[14px] text-muted-foreground">
          উপরে একটি বিষয় বেছে নিন — তারপর অধ্যায় ও টপিক দেখা যাবে।
        </p>
      ) : null}

      {subject ? (
        <div className="space-y-4">
          {subject.chapters.length === 0 ? (
            <p className="rounded-xl border bg-card px-4 py-8 text-center text-[14px] text-muted-foreground">
              এই বিষয়ে এখনো কোনো অধ্যায় নেই। উপরের বোতাম দিয়ে একটি যোগ করুন।
            </p>
          ) : null}

          {subject.chapters.map((chapter) => (
            <div key={chapter.id} className="rounded-xl border bg-card shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <div className="min-w-0">
                  <p className="bn text-[15px] font-semibold">{chapter.nameBn ?? chapter.name}</p>
                  <p className="font-mono text-[12px] text-muted-foreground">{chapter.id}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDialog({
                      kind: "new-topic",
                      chapterId: chapter.id,
                      name: "",
                      position: (chapter.topics.length + 1) * 10,
                    })
                  }
                >
                  <PlusIcon className="size-3.5" />
                  টপিক যোগ
                </Button>
              </div>

              <ul className="divide-y">
                {chapter.topics.map((topic) => (
                  <li key={topic.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="bn text-[14px]">{topic.nameBn ?? topic.name}</p>
                      <p className="font-mono text-[11.5px] text-muted-foreground">{topic.id}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {confirmTopic === topic.id ? (
                        <>
                          <Button size="sm" variant="destructive" onClick={() => void removeTopic(topic.id)}>
                            মুছুন
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmTopic(null)}>
                            বাতিল
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="টপিক সম্পাদনা"
                            onClick={() =>
                              setDialog({
                                kind: "edit-topic",
                                topicId: topic.id,
                                chapterId: chapter.id,
                                name: topic.nameBn ?? topic.name,
                                position: 0,
                              })
                            }
                          >
                            <PencilIcon className="size-4" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="টপিক মুছুন"
                            onClick={() => setConfirmTopic(topic.id)}
                          >
                            <TrashIcon className="size-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
                {chapter.topics.length === 0 ? (
                  <li className="px-4 py-3 text-[13.5px] text-muted-foreground">এই অধ্যায়ে কোনো টপিক নেই।</li>
                ) : null}
              </ul>
            </div>
          ))}
        </div>
      ) : null}

      <Dialog open={dialog !== null} onOpenChange={(open) => (open ? null : setDialog(null))}>
        {dialog ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <LayersIcon className="size-4" />
                {dialog.kind === "chapter" ? "অধ্যায়" : dialog.kind === "new-topic" ? "নতুন টপিক" : "টপিক সম্পাদনা"}
              </DialogTitle>
              <DialogDescription>নাম এবং ক্রম (position) দিন।</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="node-name">নাম</Label>
                <Input
                  id="node-name"
                  className="bn"
                  value={dialog.name}
                  onChange={(event) => setDialog({ ...dialog, name: event.target.value })}
                />
              </div>
              {dialog.kind !== "edit-topic" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="node-position">ক্রম</Label>
                  <Input
                    id="node-position"
                    type="number"
                    value={dialog.position}
                    onChange={(event) => setDialog({ ...dialog, position: Number(event.target.value) })}
                  />
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
                বাতিল
              </Button>
              <Button onClick={() => void commit()} disabled={busy}>
                সংরক্ষণ
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  )
}

export function AdminSyllabusPage() {
  return (
    <AdminGate>
      <Editor />
    </AdminGate>
  )
}
