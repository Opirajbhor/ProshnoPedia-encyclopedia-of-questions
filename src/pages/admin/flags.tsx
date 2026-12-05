import { CheckCheckIcon, Loader2Icon, RefreshCwIcon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { AdminGate } from "@/components/admin/admin-gate"
import { PageHeader } from "@/components/common/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { createAdminRepository, describeWriteError } from "@/lib/admin/repo"
import { fetchQuestionPage } from "@/lib/data/dataset"
import { useApp } from "@/lib/state/app-context"
import type { Question } from "@/lib/types"
import { toBanglaDigits } from "@/lib/utils"

const FLAG_LABEL: Record<string, string> = {
  "answer-conflict": "উত্তর দ্বিমত",
  "missing-answer": "উত্তর নেই",
  "missing-explanation": "ব্যাখ্যা নেই",
  "explanation-weak": "ব্যাখ্যা দুর্বল",
  "duplicate": "ডুপ্লিকেট",
  "options-repeated": "একই অপশন বারবার",
  "image-question": "ছবি-নির্ভর প্রশ্ন",
  "image-missing": "ছবি নেই",
  "empty-option": "ফাঁকা অপশন",
  "empty-question-text": "প্রশ্নের লেখা নেই",
  "answer-out-of-range": "উত্তরের নম্বর সীমার বাইরে",
  "source-missing": "সোর্স নেই",
  "topic-missing": "টপিক নেই",
}

function Flags() {
  const { reload } = useApp()
  const [rows, setRows] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const pageSize = 25

  const load = useCallback(async () => {
    setBusy(true)
    setMessage(null)
    try {
      const result = await fetchQuestionPage({ flagsOnly: true, includeDrafts: true, page, pageSize })
      setRows(result.rows)
      setTotal(result.total)
    } catch (caught) {
      setMessage(describeWriteError(caught))
    } finally {
      setBusy(false)
    }
  }, [page])

  useEffect(() => {
    void load()
  }, [load])

  async function remove(id: string) {
    setBusy(true)
    setConfirmId(null)
    try {
      await createAdminRepository().deleteQuestions([id])
      await createAdminRepository().refreshCounts()
      await reload()
      await load()
      setMessage("প্রশ্নটি মুছে ফেলা হয়েছে")
    } catch (caught) {
      setMessage(describeWriteError(caught))
    } finally {
      setBusy(false)
    }
  }

  async function approve(ids: string[]) {
    if (ids.length === 0) return
    setBusy(true)
    try {
      await createAdminRepository().clearFlags(ids)
      await reload()
      await load()
      setMessage(`${toBanglaDigits(ids.length)} টি প্রশ্ন অনুমোদিত — চিহ্ন মুছে গেছে (উত্তর/ব্যাখ্যা অপরিবর্তিত)`)
    } catch (caught) {
      setMessage(describeWriteError(caught))
    } finally {
      setBusy(false)
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="space-y-5">
      <PageHeader
        title="চিহ্নিত প্রশ্নের সমাধান"
        eyebrow="অ্যাডমিন"
        description="যেসব প্রশ্নে সন্দেহ আছে — উত্তরের দ্বিমত, অনুপস্থিত উত্তর বা ডুপ্লিকেট — সব এক জায়গায়। পরীক্ষা করে ডেটা ঠিক রেখে চিহ্ন সরান, নয়তো মুছে ফেলুন।"
        actions={
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={busy}>
            {busy ? <Loader2Icon className="size-3.5 animate-spin" /> : <RefreshCwIcon className="size-3.5" />}
            রিফ্রেশ
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>মোট চিহ্নিত প্রশ্ন</CardTitle>
            <CardDescription className="tabular">
              {toBanglaDigits(total)} টি প্রশ্নে কমপক্ষে একটি চিহ্ন আছে
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => void approve(rows.map((row) => row.id))} disabled={busy || rows.length === 0}>
            <CheckCheckIcon className="size-3.5" />
            এই পাতার সব অনুমোদন
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {message ? <p className="text-[14px] text-muted-foreground">{message}</p> : null}
          {rows.length === 0 && !busy ? (
            <p className="text-[14px] text-muted-foreground">এই পাতায় আর কোনো চিহ্নিত প্রশ্ন নেই।</p>
          ) : null}

          {rows.map((row) => (
            <div key={row.id} className="rounded-xl border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12.5px] text-muted-foreground">{row.id}</span>
                <span className="text-[13px] text-muted-foreground">
                  {row.examSet} · {row.subjectName}
                  {row.topic ? ` · ${row.topic}` : ""}
                </span>
                {row.status === "draft" ? <Badge variant="warning">খসড়া</Badge> : null}
                {row.flags.map((flag) => (
                  <Badge key={flag} variant={flag.includes("conflict") || flag.includes("missing") ? "destructive" : "outline"}>
                    {FLAG_LABEL[flag] ?? flag}
                  </Badge>
                ))}
              </div>

              <p className="bn mt-3 text-[15px] leading-relaxed">{row.question}</p>
              <div className="mt-2 grid gap-1 sm:grid-cols-2">
                {row.options.map((option, index) => (
                  <p
                    key={option}
                    className={`bn rounded-lg px-3 py-1.5 text-[14px] ${
                      row.answer === index ? "bg-success/12 text-success" : "text-muted-foreground"
                    }`}
                  >
                    {["ক", "খ", "গ", "ঘ"][index]}. {option}
                  </p>
                ))}
              </div>
              {row.explanation ? (
                <p className="bn mt-2 text-[13.5px] text-muted-foreground">ব্যাখ্যা: {row.explanation}</p>
              ) : (
                <p className="mt-2 text-[13.5px] text-destructive">এই প্রশ্নে ব্যাখ্যা নেই — যোগ করা দরকার।</p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => void approve([row.id])} disabled={busy}>
                  <CheckCheckIcon className="size-3.5" />
                  ঠিক আছে, চিহ্ন সরান
                </Button>
                <a
                  className="text-[13.5px] text-primary underline-offset-4 hover:underline"
                  href={`/admin/questions?search=${encodeURIComponent(row.id)}`}
                >
                  সম্পাদনা করতে প্রশ্ন ব্যবস্থাপনায় খুলুন
                </a>
                {confirmId === row.id ? (
                  <span className="flex items-center gap-2">
                    <Button size="sm" variant="destructive" onClick={() => void remove(row.id)} disabled={busy}>
                      নিশ্চিত মুছুন
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                      বাতিল
                    </Button>
                  </span>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmId(row.id)} disabled={busy}>
                    <Trash2Icon className="size-3.5" />
                    মুছুন
                  </Button>
                )}
              </div>
            </div>
          ))}

          {pages > 1 ? (
            <div className="flex items-center justify-between border-t pt-3 text-[14px]">
              <span className="text-muted-foreground tabular">
                পাতা {toBanglaDigits(page + 1)} / {toBanglaDigits(pages)}
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page === 0 || busy} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                  আগের
                </Button>
                <Button size="sm" variant="outline" disabled={page + 1 >= pages || busy} onClick={() => setPage((p) => p + 1)}>
                  পরের
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <p className="text-[13px] text-muted-foreground">
        অনুমোদনে শুধু চিহ্ন মুছে যায় — সোর্স ডেটাসেটের উত্তর বা ব্যাখ্যা কখনো নিজে থেকে বদলানো হয় না।
      </p>
    </div>
  )
}

export function AdminFlagsPage() {
  return (
    <AdminGate>
      <Flags />
    </AdminGate>
  )
}
