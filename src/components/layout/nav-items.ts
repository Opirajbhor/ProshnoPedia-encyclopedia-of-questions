import {
  BarChart3Icon,
  BookmarkIcon,
  BookOpenCheckIcon,
  ClipboardListIcon,
  GraduationCapIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  NotebookPenIcon,
  PencilLineIcon,
  RotateCcwIcon,
  SettingsIcon,
  ShieldIcon,
  UserRoundIcon,
  FileUpIcon,
  DownloadIcon,
  FlagIcon,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  /** Live count rendered on the right of the item, read from the loaded data. */
  counter?: "bookmarks" | "questions"
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "পড়াশোনা",
    items: [
      { to: "/", label: "হোম", icon: LayoutDashboardIcon, end: true },
      { to: "/bcs", label: "শিখুন", icon: BookOpenCheckIcon },
      { to: "/ntrca", label: "এনটিআরসি প্রস্তুতি", icon: GraduationCapIcon },
      { to: "/question-bank", label: "প্রশ্নব্যাংক", icon: LibraryIcon, counter: "questions" },
    ],
  },
  {
    title: "অনুশীলন",
    items: [
      { to: "/practice", label: "অনুশীলন", icon: PencilLineIcon },
      { to: "/exams", label: "পরীক্ষা", icon: ClipboardListIcon },
      { to: "/revision", label: "রিভিশন", icon: RotateCcwIcon },
    ],
  },
  {
    title: "অগ্রগতি",
    items: [
      { to: "/bookmarks", label: "বুকমার্ক", icon: BookmarkIcon, counter: "bookmarks" },
      { to: "/performance", label: "পারফরম্যান্স", icon: BarChart3Icon },
      { to: "/profile", label: "প্রোফাইল", icon: UserRoundIcon },
    ],
  },
]

export const SETTINGS_ITEM: NavItem = { to: "/settings", label: "সেটিংস", icon: SettingsIcon }

/**
 * Authoring screens. Shown only when the signed-in email is the admin account;
 * the database checks the same account again on every write (supabase/04_admin.sql).
 */
export const ADMIN_NAV: NavGroup = {
  title: "অ্যাডমিন",
  items: [
    { to: "/admin", label: "অ্যাডমিন প্যানেল", icon: ShieldIcon, end: true },
    { to: "/admin/questions", label: "প্রশ্ন ব্যবস্থাপনা", icon: LibraryIcon },
    { to: "/admin/subjects", label: "বিষয়", icon: BookOpenCheckIcon },
    { to: "/admin/syllabus", label: "সিলেবাস", icon: LayersIcon },
    { to: "/admin/materials", label: "নোট ও লিংক", icon: NotebookPenIcon },
    { to: "/admin/import", label: "বাল্ক আমদানি", icon: FileUpIcon },
    { to: "/admin/export", label: "এক্সপোর্ট", icon: DownloadIcon },
    { to: "/admin/flags", label: "চিহ্নিত প্রশ্ন", icon: FlagIcon },
  ],
}
