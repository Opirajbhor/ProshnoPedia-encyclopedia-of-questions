import {
  ArrowRightIcon,
  AwardIcon,
  BarChart3Icon,
  BookmarkIcon,
  CheckCircle2Icon,
  RotateCcwIcon,
  SettingsIcon,
  ShieldCheckIcon,
  type LucideIcon,
} from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { PageHeader } from "@/components/common/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAdminStatus } from "@/lib/admin/use-admin"
import { useSyllabus } from "@/lib/hooks/use-dataset"
import { subjectLabel } from "@/lib/subject-labels"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, TopicProgress } from "@/lib/types"
import { cn, isBangla, toBanglaDigits } from "@/lib/utils"

interface HubLink {
  to: string
  label: string
  hint: string
  icon: LucideIcon
}

const HUB_LINKS: HubLink[] = [
  { to: "/bookmarks", label: "সংরক্ষিত প্রশ্ন", hint: "পরে দেখার জন্য রাখা প্রশ্নগুলো", icon: BookmarkIcon },
  { to: "/revision", label: "রিভিশন", hint: "আগের ভুল প্রশ্ন আবার ঝালিয়ে নিন", icon: RotateCcwIcon },
  { to: "/performance", label: "আমার অগ্রগতি", hint: "কতটা এগোলেন ও কোথায় দুর্বলতা", icon: BarChart3Icon },
  { to: "/settings", label: "সেটিংস", hint: "নাম, থিম ও পছন্দ বদলান", icon: SettingsIcon },
]

function HubRow({ to, label, hint, icon: Icon }: HubLink) {
  return (
    <Link
      to={to}
      className="flex min-h-14 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-accent focus-visible:bg-accent"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="bn block text-[14.5px] font-medium leading-tight">{label}</span>
        <span className="bn block text-[13px] leading-snug text-muted-foreground">{hint}</span>
      </span>
      <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  )
}

/** Completed topics for one track, resolving their real subject/chapter/topic names from the syllabus. */
function TrackAchievements({
  trackId,
  trackName,
  entries,
  subjectNames,
}: {
  trackId: ExamTrackId
  trackName: string
  entries: TopicProgress[]
  subjectNames: Map<string, { name: string; nameBn: string | null }>
}) {
  const syllabus = useSyllabus(trackId)
  const nameByTopic = useMemo(() => {
    const map = new Map<string, { topic: string; chapter: string | null }>()
    for (const subject of syllabus.data?.subjects ?? []) {
      for (const chapter of subject.chapters) {
        for (const topic of chapter.topics) {
          map.set(topic.id, { topic: topic.nameBn ?? topic.name, chapter: chapter.nameBn ?? chapter.name })
        }
      }
    }
    return map
  }, [syllabus.data])

  return (
    <>
      {entries.map((entry) => {
        const meta = nameByTopic.get(entry.topicId)
        const subject = subjectNames.get(entry.subjectId)
        const label = subjectLabel(
          entry.subjectId,
          { name: subject?.name ?? entry.subjectId, nameBn: subject?.nameBn ?? null },
          entry.trackId,
        )
        const topicName = meta?.topic ?? entry.topicId
        return (
          <Link
            key={entry.id}
            to={`/prep/${entry.trackId}/${entry.subjectId}/${entry.topicId}`}
            className="flex w-56 shrink-0 items-center gap-2 rounded-lg border bg-card px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <CheckCircle2Icon className="size-4 shrink-0 text-success" strokeWidth={2.5} />
            <span className="min-w-0">
              <span className={cn("block truncate text-[14px] font-medium leading-tight", isBangla(topicName) && "bn")}>
                {topicName}
              </span>
              <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                {trackName} · {label.nameBn ?? label.name}
                {meta?.chapter ? ` · ${meta.chapter}` : ""}
              </span>
            </span>
          </Link>
        )
      })}
    </>
  )
}

/**
 * The "অর্জন" strip: the learner's completed topics, read straight from their own
 * topic progress — never an invented count. An honest empty state stands in until the
 * first topic is completed.
 */
function AchievementStrip() {
  const { data } = useApp()

  const completed = useMemo(() => {
    if (!data) return []
    return Array.from(data.topicProgress.values())
      .filter((entry) => entry.status === "completed")
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  }, [data])

  const byTrack = useMemo(() => {
    const map = new Map<ExamTrackId, TopicProgress[]>()
    for (const entry of completed) {
      const list = map.get(entry.trackId)
      if (list) list.push(entry)
      else map.set(entry.trackId, [entry])
    }
    return map
  }, [completed])

  if (!data) return null

  const subjectNames = new Map<string, { name: string; nameBn: string | null }>()
  for (const subject of data.manifest.subjects) {
    subjectNames.set(subject.id, { name: subject.name, nameBn: subject.nameBn })
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <span className="bn flex items-center gap-1.5 text-[14.5px] font-semibold">
          <AwardIcon className="size-4 text-primary" />
          অর্জন
        </span>
        {completed.length > 0 ? (
          <Badge variant="success" className="bn">
            {toBanglaDigits(completed.length)} টপিক সম্পন্ন
          </Badge>
        ) : null}
      </div>

      {completed.length === 0 ? (
        <div className="px-4 py-5">
          <p className="bn text-[14.5px] font-medium">এখনো কোনো টপিক সম্পন্ন হয়নি</p>
          <p className="bn mt-1 text-[13px] leading-relaxed text-muted-foreground">
            টপিকের কুইজ পাশ করলে টপিকটি এখানে অর্জন হিসেবে জমা হবে — সংখ্যা আপনার নিজের অগ্রগতি থেকেই আসে।
          </p>
          <Button asChild size="sm" variant="outline" className="bn mt-3">
            <Link to="/bcs">পড়া শুরু করুন</Link>
          </Button>
        </div>
      ) : (
        <div className="flex gap-2.5 overflow-x-auto px-4 py-3.5">
          {data.manifest.tracks
            .filter((track) => byTrack.has(track.id))
            .map((track) => (
              <TrackAchievements
                key={track.id}
                trackId={track.id}
                trackName={track.nameBn ?? track.name}
                entries={byTrack.get(track.id) ?? []}
                subjectNames={subjectNames}
              />
            ))}
        </div>
      )}
    </Card>
  )
}

/**
 * A simple hub that gathers the learner's personal screens in one place. The
 * authoring panel is offered only when the database confirms this account is an
 * admin (useAdminStatus), never from the email alone.
 */
export function ProfilePage() {
  const { status } = useAdminStatus()
  const isAdmin = status === "enabled"

  return (
    <div className="space-y-4">
      <PageHeader
        title="প্রোফাইল"
        eyebrow="আপনার হিসাব"
        description="সংরক্ষিত প্রশ্ন, অগ্রগতি ও সেটিংস — সব এক জায়গায়। নিচের যেকোনো একটি বেছে নিন।"
      />

      <AchievementStrip />

      <Card className="overflow-hidden">
        <nav className="divide-y">
          {HUB_LINKS.map((link) => (
            <HubRow key={link.to} {...link} />
          ))}
        </nav>
      </Card>

      {isAdmin ? (
        <Card className="overflow-hidden">
          <nav>
            <HubRow
              to="/admin"
              label="অ্যাডমিন প্যানেল"
              hint="প্রশ্ন, বিষয় ও বিষয়বস্তু পরিচালনা করুন"
              icon={ShieldCheckIcon}
            />
          </nav>
        </Card>
      ) : null}
    </div>
  )
}
