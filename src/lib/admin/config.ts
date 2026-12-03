/**
 * Who may author content.
 *
 * The client only uses this to decide whether to show the admin panel; the
 * database re-checks it on every write (public.is_admin(), see supabase/04_admin.sql).
 */
export const ADMIN_EMAIL = "opiraj6@gmail.com"

export function isAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
}

/** Slug ids the admin panel generates for new rows. */
export function makeRowId(prefix: string): string {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)
  const random = Math.random().toString(36).slice(2, 6)
  return `${prefix}-${stamp}-${random}`
}
