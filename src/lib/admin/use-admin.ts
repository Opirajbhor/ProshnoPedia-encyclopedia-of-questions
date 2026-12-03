import { useCallback, useEffect, useState } from "react"

import { createAdminRepository } from "@/lib/admin/repo"
import { isAdminEmail } from "@/lib/admin/config"
import { useCloudSession } from "@/lib/supabase/auth"
import { isSupabaseConfigured } from "@/lib/supabase/client"

export type AdminStatus = "checking" | "enabled" | "not-admin" | "unavailable"

/**
 * Admin access, checked against the database rather than trusted from the email.
 * `emailMatch` only decides whether the panel is offered at all; writes are
 * authorised again by RLS on every row (see supabase/04_admin.sql).
 */
export function useAdminStatus(): {
  emailMatch: boolean
  status: AdminStatus
  message: string | null
  recheck: () => void
} {
  const session = useCloudSession()
  const emailMatch = isAdminEmail(session.email)
  const [status, setStatus] = useState<AdminStatus>("checking")
  const [message, setMessage] = useState<string | null>(null)

  const recheck = useCallback(() => {
    if (!isSupabaseConfigured || !session.userId || !emailMatch) {
      setStatus("not-admin")
      setMessage(null)
      return
    }
    setStatus("checking")
    setMessage(null)
    createAdminRepository()
      .isAdmin()
      .then((ok) => setStatus(ok ? "enabled" : "not-admin"))
      .catch((caught: unknown) => {
        setStatus("unavailable")
        setMessage(caught instanceof Error ? caught.message : "অ্যাডমিন অবস্থা জানা যায়নি")
      })
  }, [emailMatch, session.userId])

  useEffect(() => {
    recheck()
  }, [recheck])

  return { emailMatch, status, message, recheck }
}
