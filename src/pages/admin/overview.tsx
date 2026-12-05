import { ArrowRightIcon, BookOpenCheckIcon, DownloadIcon, FileUpIcon, FlagIcon, LayersIcon, LibraryIcon, NotebookPenIcon } from "lucide-react"
import { Link } from "react-router-dom"

import { AdminGate } from "@/components/admin/admin-gate"
import { PageHeader } from "@/components/common/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useAdminStatus } from "@/lib/admin/use-admin"
import { fetchExamSets, fetchQuestionPage, questionStatusAvailable } from "@/lib/data/dataset"
import { useAppData } from "@/lib/state/app-context"
import { formatRelative, toBanglaDigits } from "@/lib/utils"
import { useEffect, useState } from "react"

const SECTIONS = [
  {
    to: "/admin/questions",
    title: "প্রশ্ন",
    description: "নতুন প্রশ্ন লিখুন, বিদ্যমান প্রশ্ন সম্পাদনা বা মুছে ফেলুন।",
    icon: LibraryIcon,
  },
  {
    to: "/admin/subjects",
    title: "বিষয়",
    description: "নতুন বিষয় যোগ করুন ও নাম ঠিক করুন।",
    icon: BookOpenCheckIcon,
  },
  {
    to: "/admin/syllabus",
    title: "সিলেবাস",
    description: "ট্র্যাক ও বিষয়ভিত্তিক অধ্যায়/টপিক যোগ করুন।",
    icon: LayersIcon,
  },
  {
    to: "/admin/materials",
    title: "নোট ও লিংক",
    description: "টপিকের পড়ার নোট, সারসংক্ষেপ ও সূত্র যোগ করুন।",
    icon: NotebookPenIcon,
  },
  {
    to: "/admin/import",
    title: "বাল্ক আমদানি",
    description: "CSV/JSON থেকে একসাথে অনেক প্রশ্ন — সংরক্ষণের আগে প্রিভিউ ও ডুপ্লিকেট যাচাই।",
    icon: FileUpIcon,
  },
  {
    to: "/admin/export",
    title: "এক্সপোর্ট",
    description: "প্রশ্নপত্র বা বিষয়ভিত্তিক প্রশ্ন JSON/CSV-এ নামান, সোর্সের সাথে মিলিয়ে দেখুন।",
    icon: DownloadIcon,
  },
  {
    to: "/admin/flags",
    title: "চিহ্নিত প্রশ্ন",
    description: "সন্দেহভাজন, ডুপ্লিকেট বা অসম্পূর্ণ প্রশ্ন একসাথে যাচাই করে ঠিক করুন।",
    icon: FlagIcon,
  },
]

function Overview() {
  const data = useAppData()
  const { status } = useAdminStatus()
  /* Paper count comes from exam_sets — summing year arrays undercounted it (56 vs 71). */
  const [paperCount, setPaperCount] = useState<number | null>(null)
  /* Draft count comes from an admin status filter; null while that query is unavailable. */
  const [draftCount, setDraftCount] = useState<number | null>(null)

  useEffect(() => {
    fetchExamSets(null)
      .then((sets) => setPaperCount(sets.length))
      .catch(() => setPaperCount(null))
  }, [])

  useEffect(() => {
    fetchQuestionPage({ includeDrafts: true, status: "draft", page: 0, pageSize: 1 })
      .then((result) =>
        /* Without 05_questions_status.sql the status filter cannot apply, and the total would
           be every question — show "—" instead of a number that is wrong. */
        setDraftCount(questionStatusAvailable() ? result.total : null),
      )
      .catch(() => setDraftCount(null))
  }, [])

  const stats = [
    { label: "প্রশ্ন", value: data.manifest.counts.total.toLocaleString() },
    { label: "বিষয়", value: data.manifest.subjects.length },
    { label: "প্রশ্নপত্র", value: paperCount === null ? "—" : paperCount.toLocaleString() },
    { label: "ট্র্যাক", value: data.manifest.tracks.length },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="অ্যাডমিন প্যানেল"
        eyebrow="বিষয়বস্তু ব্যবস্থাপনা"
        description="প্রশ্ন, বিষয়, সিলেবাস ও নোট এখান থেকে যোগ বা সম্পাদনা করুন। প্রতিটি লেখা ডেটাবেসে অ্যাডমিন হিসেবে যাচাই হয়।"
      />

      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="rounded-full bg-success/12 px-3 py-1 font-medium text-success">
          অ্যাডমিন সক্রিয় ({status === "enabled" ? "ডেটাবেস নিশ্চিত করেছে" : "যাচাই চলছে"})
        </span>
        <span className="text-muted-foreground">
          নতুন প্রশ্ন যোগ করার পর কাউন্টার নিজে থেকেই হালনাগাদ হয় (refresh_counts)।
        </span>
        <Link
          to="/admin/questions?status=draft"
          className="group inline-flex items-center gap-1 rounded-full bg-warning/15 px-3 py-1 font-medium text-warning transition hover:underline"
        >
          খসড়া: {draftCount === null ? "—" : toBanglaDigits(draftCount)}
          <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="gap-0 py-0">
            <CardContent className="px-4 py-3.5">
              <p className="text-[13px] font-medium uppercase tracking-[0.05em] text-muted-foreground">{stat.label}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular leading-none">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map((section) => (
          <Link
            key={section.to}
            to={section.to}
            className="group flex items-start gap-3 rounded-xl border bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <section.icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{section.title}</span>
              <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
                {section.description}
              </span>
              <span className="mt-2 flex items-center gap-1 text-[13px] font-medium text-primary group-hover:underline">
                খুলুন
                <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>সতর্কতা</CardTitle>
          <CardDescription>আমদানি করা ডেটার নিয়ম এই প্যানেলেও প্রযোজ্য।</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          <p>• উৎসে উত্তর বা ব্যাখ্যা না থাকলে সেটি খালি রাখুন — অনুমান করে লিখবেন না।</p>
          <p>• কোনো ব্যাখ্যা হুবহু কপি করবেন না; নিজের ভাষায় লিখুন এবং সূত্রের লিংক দিন।</p>
          <p>• প্রশ্ন যোগ করার পর প্রশ্নব্যাংক পাতায় সেটি সাথে সাথে দেখা যাবে।</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ডেটাসেট</CardTitle>
          <CardDescription>লার্নার সেটিংস থেকে সরানো ডেটাসেটের প্রযুক্তিগত তথ্য — শুধু অ্যাডমিনের জন্য।</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          <p>
            Version {data.manifest.version} · live from Supabase · generated {formatRelative(data.manifest.generatedAt)}
          </p>
          <p>
            {data.questionStates.size.toLocaleString()} question records · {data.attempts.length.toLocaleString()} attempts ·{" "}
            {data.bookmarks.size.toLocaleString()} bookmarks · {data.notes.size.toLocaleString()} notes ·{" "}
            {data.topicProgress.size.toLocaleString()} topic statuses — all stored in Supabase.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

export function AdminOverviewPage() {
  return (
    <AdminGate>
      <Overview />
    </AdminGate>
  )
}
