import { PencilIcon, PlusIcon, TrashIcon } from "lucide-react"
import { useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
import { PageHeader } from "@/components/common/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createAdminRepository, describeWriteError, type AdminSubjectDraft } from "@/lib/admin/repo"
import { useApp, useAppData } from "@/lib/state/app-context"

function SubjectForm({
  draft,
  onClose,
  onSaved,
}: {
  draft: AdminSubjectDraft
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!form.id.trim() || !form.name.trim()) return setError("আইডি ও নাম দুটোই দরকার।")
    setBusy(true)
    setError(null)
    try {
      await createAdminRepository().saveSubject({
        id: form.id.trim().toLowerCase().replace(/\s+/g, "-"),
        name: form.name.trim(),
        nameBn: form.nameBn?.trim() || null,
        position: form.position,
      })
      onSaved()
    } catch (caught) {
      setError(describeWriteError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>বিষয়</DialogTitle>
        <DialogDescription>আইডি ছোট হাতের অক্ষরে হবে (যেমন general-knowledge)।</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="subject-id">আইডি</Label>
          <Input
            id="subject-id"
            value={form.id}
            onChange={(event) => setForm((current) => ({ ...current, id: event.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="subject-name">নাম</Label>
          <Input
            id="subject-name"
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="subject-name-bn">বাংলা নাম</Label>
          <Input
            id="subject-name-bn"
            className="bn"
            value={form.nameBn ?? ""}
            onChange={(event) => setForm((current) => ({ ...current, nameBn: event.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="subject-position">ক্রম</Label>
          <Input
            id="subject-position"
            type="number"
            value={form.position}
            onChange={(event) => setForm((current) => ({ ...current, position: Number(event.target.value) }))}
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
  const [draft, setDraft] = useState<AdminSubjectDraft | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string } | null>(null)

  async function remove(id: string) {
    setNotice(null)
    try {
      await createAdminRepository().deleteSubject(id)
      setConfirmId(null)
      setNotice({ tone: "info", text: "বিষয়টি মুছে ফেলা হয়েছে।" })
      await reload()
    } catch (caught) {
      setNotice({ tone: "error", text: describeWriteError(caught) })
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="বিষয়"
        eyebrow="অ্যাডমিন"
        description="বিষয়ের তালিকা। কোনো বিষয়ে প্রশ্ন থাকলে ডেটাবেস সেটি মুছতে দেবে না — আগে প্রশ্ন সরান।"
        actions={
          <Button onClick={() => setDraft({ id: "", name: "", nameBn: "", position: data.manifest.subjects.length })}>
            <PlusIcon className="size-4" />
            নতুন বিষয়
          </Button>
        }
      />

      {notice ? (
        <p className={notice.tone === "error" ? "text-[13.5px] text-destructive" : "text-[13.5px] text-success"}>
          {notice.text}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
        <table className="w-full text-[13.5px]">
          <thead className="bg-muted/50 text-left text-[12.5px] uppercase tracking-[0.05em] text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">আইডি</th>
              <th className="px-4 py-3 font-medium">নাম</th>
              <th className="px-4 py-3 font-medium">বাংলা নাম</th>
              <th className="px-4 py-3 text-right font-medium">প্রশ্ন</th>
              <th className="px-4 py-3 text-right font-medium">টপিক</th>
              <th className="px-4 py-3 text-right font-medium"> </th>
            </tr>
          </thead>
          <tbody>
            {data.manifest.subjects.map((subject) => {
              const total = Object.values(subject.counts).reduce<number>((sum, value) => sum + (value ?? 0), 0)
              return (
                <tr key={subject.id} className="border-t">
                  <td className="px-4 py-3 font-mono text-[12.5px] text-muted-foreground">{subject.id}</td>
                  <td className="px-4 py-3">{subject.name}</td>
                  <td className="bn px-4 py-3">{subject.nameBn ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular">{total.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right tabular">{subject.topics}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      {confirmId === subject.id ? (
                        <>
                          <Button size="sm" variant="destructive" onClick={() => void remove(subject.id)}>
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
                                id: subject.id,
                                name: subject.name,
                                nameBn: subject.nameBn,
                                position: data.manifest.subjects.indexOf(subject),
                              })
                            }
                          >
                            <PencilIcon className="size-4" />
                          </Button>
                          <Button size="icon-sm" variant="ghost" aria-label="মুছুন" onClick={() => setConfirmId(subject.id)}>
                            <TrashIcon className="size-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Badge variant="outline">{data.manifest.subjects.length} বিষয়</Badge>
        নতুন বিষয় যোগ করার পর প্রশ্নের ফর্মে সেটি সাথে সাথে দেখা যাবে।
      </p>

      <Dialog open={draft !== null} onOpenChange={(open) => (open ? null : setDraft(null))}>
        {draft ? (
          <SubjectForm
            draft={draft}
            onClose={() => setDraft(null)}
            onSaved={() => {
              setDraft(null)
              setNotice({ tone: "info", text: "সংরক্ষণ হয়েছে।" })
              void reload()
            }}
          />
        ) : null}
      </Dialog>
    </div>
  )
}

export function AdminSubjectsPage() {
  return (
    <AdminGate>
      <Editor />
    </AdminGate>
  )
}
