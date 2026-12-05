import { GraduationCapIcon, LogOutIcon, MenuIcon, MoonIcon, PlayIcon, SearchIcon, SunIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"

import { ADMIN_NAV, NAV_GROUPS, SETTINGS_ITEM, type NavItem } from "@/components/layout/nav-items"
import { BottomNav } from "@/components/layout/bottom-nav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { isAdminEmail } from "@/lib/admin/config"
import { useApp } from "@/lib/state/app-context"
import { signOut, useCloudSession } from "@/lib/supabase/auth"
import { cn } from "@/lib/utils"

const itemClass = (isActive: boolean) =>
  cn(
    "group relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-[14.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-primary/60",
    isActive
      ? "bg-sidebar-accent text-white"
      : "text-sidebar-foreground hover:bg-white/[0.07] hover:text-white",
  )

function Brand() {
  return (
    <Link to="/" className="flex h-14 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-white">
        <GraduationCapIcon className="size-4.5" />
      </span>
      <span className="min-w-0">
        <span className="bn block text-[15.5px] font-semibold leading-tight text-white">প্রশ্নপিডিয়া</span>
        <span className="bn block text-[12px] leading-tight text-sidebar-muted">বিসিএস ও এনটিআরসি প্রস্তুতি</span>
      </span>
    </Link>
  )
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { data } = useApp()
  const session = useCloudSession()
  const runningAttempt = data?.attempts.find((attempt) => attempt.status === "in-progress")
  /* The authoring group is offered to the admin account only. */
  const groups = isAdminEmail(session.email) ? [...NAV_GROUPS, ADMIN_NAV] : NAV_GROUPS

  function counterValue(item: NavItem): string | null {
    if (!data || !item.counter) return null
    if (item.counter === "bookmarks") return data.bookmarks.size > 0 ? String(data.bookmarks.size) : null
    return data.manifest.counts.total > 0 ? data.manifest.counts.total.toLocaleString() : null
  }

  return (
    <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="bn px-3 pb-1.5 text-[12px] font-medium uppercase tracking-[0.06em] text-sidebar-muted">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const count = counterValue(item)
              return (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} onClick={onNavigate} className={({ isActive }) => itemClass(isActive)}>
                    {({ isActive }) => (
                      <>
                        {isActive ? (
                          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sidebar-primary" />
                        ) : null}
                        <item.icon
                          className={cn("size-4 shrink-0", isActive ? "text-sidebar-primary" : "text-sidebar-muted")}
                        />
                        <span className={cn("truncate", isActive && "text-white")}>{item.label}</span>
                        {count ? (
                          <span className="ml-auto shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[11.5px] tabular text-sidebar-foreground">
                            {count}
                          </span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </div>
      ))}

      {runningAttempt ? (
        <Link
          to={`/exams/${runningAttempt.id}`}
          onClick={onNavigate}
          className="bn flex items-center gap-2 rounded-lg border border-sidebar-primary/35 bg-white/[0.06] px-4 py-3 text-[13px] font-medium text-white"
        >
          <PlayIcon className="size-3.5 shrink-0 text-sidebar-primary" />
          <span className="truncate">চলমান পরীক্ষা: {runningAttempt.title}</span>
        </Link>
      ) : null}
    </nav>
  )
}

function SidebarFooter({ onNavigate }: { onNavigate?: () => void }) {
  const { data } = useApp()
  const session = useCloudSession()

  return (
    <div className="shrink-0 border-t border-sidebar-border px-3 py-3">
      <NavLink to={SETTINGS_ITEM.to} onClick={onNavigate} className={({ isActive }) => itemClass(isActive)}>
        {({ isActive }) => (
          <>
            {isActive ? (
              <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sidebar-primary" />
            ) : null}
            <SETTINGS_ITEM.icon className={cn("size-4 shrink-0", isActive ? "text-sidebar-primary" : "text-sidebar-muted")} />
            <span className="truncate">{SETTINGS_ITEM.label}</span>
          </>
        )}
      </NavLink>

      {session.userId ? (
        <div className="flex items-center gap-2 px-1 pt-2">
          {session.avatarUrl ? (
            <img src={session.avatarUrl} alt="" className="size-7 rounded-full border border-sidebar-border" referrerPolicy="no-referrer" />
          ) : (
            <span className="grid size-7 place-items-center rounded-full bg-white/10 text-[12.5px] font-semibold uppercase text-white">
              {(session.name ?? session.email ?? "?").slice(0, 1)}
            </span>
          )}
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-sidebar-foreground">
            {session.name ?? session.email ?? "Signed in"}
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="সাইন আউট"
            onClick={() => void signOut()}
            className="size-7 text-sidebar-foreground hover:bg-white/10 hover:text-white"
          >
            <LogOutIcon className="size-3.5" />
          </Button>
        </div>
      ) : null}

      <p className="px-1 pt-2 text-[11.5px] text-sidebar-muted">
        {data ? `${data.manifest.counts.total.toLocaleString()} প্রশ্ন · v${data.manifest.version}` : "লোড হচ্ছে…"}
      </p>
    </div>
  )
}

function TopSearch() {
  const navigate = useNavigate()
  const [value, setValue] = useState("")

  return (
    <form
      role="search"
      className="relative hidden min-w-0 flex-1 md:block md:max-w-md"
      onSubmit={(event) => {
        event.preventDefault()
        const query = value.trim()
        navigate(query ? `/question-bank?q=${encodeURIComponent(query)}` : "/question-bank")
      }}
    >
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="প্রশ্ন খুঁজুন…"
        aria-label="প্রশ্ন খুঁজুন"
        className="bn h-9 pl-9"
      />
    </form>
  )
}

export function AppShell() {
  const { settings, updateSettings, data } = useApp()
  const session = useCloudSession()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  const nextTheme = settings.theme === "dark" ? "light" : "dark"
  const running = data?.attempts.find((attempt) => attempt.status === "in-progress")

  return (
    <div className="min-h-svh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col bg-sidebar lg:flex">
        <Brand />
        <NavList />
        <SidebarFooter />
      </aside>

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-card px-4 lg:px-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="hidden md:inline-flex lg:hidden" aria-label="নেভিগেশন খুলুন">
                <MenuIcon className="size-4.5" />
              </Button>
            </SheetTrigger>
            <SheetContent className="flex w-[260px] flex-col border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
              <SheetTitle className="sr-only">নেভিগেশন</SheetTitle>
              <Brand />
              <NavList onNavigate={() => setMobileOpen(false)} />
              <SidebarFooter onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <TopSearch />

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {running ? (
              <Button asChild size="sm" variant="outline" className="bn hidden sm:inline-flex">
                <Link to={`/exams/${running.id}`}>
                  <PlayIcon className="size-3.5 text-primary" />
                  পরীক্ষা চালিয়ে যান
                </Link>
              </Button>
            ) : null}

            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={nextTheme === "dark" ? "ডার্ক থিম" : "লাইট থিম"}
              onClick={() => void updateSettings({ theme: nextTheme })}
            >
              {settings.theme === "dark" ? <SunIcon className="size-4" /> : <MoonIcon className="size-4" />}
            </Button>

            <Link
              to="/settings"
              className="ml-0.5 block rounded-full ring-offset-2 ring-offset-card transition-shadow hover:ring-2 hover:ring-border"
              aria-label="প্রোফাইল ও সেটিংস"
            >
              {session.avatarUrl ? (
                <img
                  src={session.avatarUrl}
                  alt=""
                  className="size-8 rounded-full border"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="grid size-8 place-items-center rounded-full bg-muted text-[13.5px] font-semibold uppercase">
                  {(settings.displayName || "প্র").slice(0, 1)}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 pt-5 pb-[calc(56px+env(safe-area-inset-bottom)+1rem)] md:pb-5 lg:px-6">
          <Outlet />
        </main>
      </div>

      <BottomNav />
    </div>
  )
}
