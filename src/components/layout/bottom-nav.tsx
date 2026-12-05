import {
  BookOpenCheckIcon,
  ClipboardListIcon,
  LayoutDashboardIcon,
  PencilLineIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"
import { NavLink } from "react-router-dom"

import { cn } from "@/lib/utils"

interface MobileTab {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

/** The five learner destinations, mirroring the desktop sidebar labels. */
const MOBILE_TABS: MobileTab[] = [
  { to: "/", label: "হোম", icon: LayoutDashboardIcon, end: true },
  { to: "/bcs", label: "শিখুন", icon: BookOpenCheckIcon },
  { to: "/practice", label: "অনুশীলন", icon: PencilLineIcon },
  { to: "/exams", label: "পরীক্ষা", icon: ClipboardListIcon },
  { to: "/profile", label: "প্রোফাইল", icon: UserRoundIcon },
]

/**
 * Thumb-friendly navigation for phones. It is shown only below the md
 * breakpoint; from md upward the sidebar (and its drawer) take over. The active
 * tab is driven by the route through NavLink and carries the primary colour.
 */
export function BottomNav() {
  return (
    <nav
      aria-label="প্রধান নেভিগেশন"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex min-h-[56px] max-w-[640px] items-stretch">
        {MOBILE_TABS.map((tab) => (
          <li key={tab.to} className="flex flex-1">
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  "bn relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2 text-[13px] font-medium leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50",
                  isActive ? "text-primary" : "text-muted-foreground",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-0 top-0 mx-auto h-0.5 w-8 rounded-full bg-primary transition-opacity",
                      isActive ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <tab.icon className="size-5 shrink-0" />
                  <span>{tab.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
