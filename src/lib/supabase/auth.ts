import { useEffect, useState } from "react"

import { isSupabaseConfigured, requireClient, supabase } from "@/lib/supabase/client"

export interface CloudSession {
  userId: string | null
  email: string | null
  name: string | null
  avatarUrl: string | null
  ready: boolean
}

interface SessionUser {
  id: string
  email?: string | null
  user_metadata?: Record<string, unknown> | null
}

function toSession(user: SessionUser | null): Omit<CloudSession, "ready"> {
  const metadata = user?.user_metadata ?? {}
  const name =
    typeof metadata.full_name === "string"
      ? metadata.full_name
      : typeof metadata.name === "string"
        ? metadata.name
        : null
  const avatarUrl = typeof metadata.avatar_url === "string" ? metadata.avatar_url : null
  return { userId: user?.id ?? null, email: user?.email ?? null, name, avatarUrl }
}

export function useCloudSession(): CloudSession {
  const [session, setSession] = useState<CloudSession>({
    userId: null,
    email: null,
    name: null,
    avatarUrl: null,
    ready: !isSupabaseConfigured,
  })

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession({ ...toSession(data.session?.user ?? null), ready: true })
    })
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession({ ...toSession(next?.user ?? null), ready: true })
    })
    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  return session
}

/** Google OAuth — redirects to Google and back to this page with a session. */
export async function signInWithGoogle(): Promise<void> {
  const client = requireClient()
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
      queryParams: { prompt: "select_account" },
    },
  })
  if (error) throw new Error(error.message)
}

export async function signIn(email: string, password: string): Promise<void> {
  const client = requireClient()
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
}

export async function signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }> {
  const client = requireClient()
  const { data, error } = await client.auth.signUp({ email, password })
  if (error) throw new Error(error.message)
  return { needsConfirmation: !data.session }
}

export async function signOut(): Promise<void> {
  const client = requireClient()
  const { error } = await client.auth.signOut()
  if (error) throw new Error(error.message)
}

/**
 * Emails a password-recovery link that comes back to this app. The link carries
 * `type=recovery` in the URL hash, which `detectSessionInUrl` turns into a
 * short-lived session so the user can set a new password.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  const client = requireClient()
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}${window.location.pathname}`,
  })
  if (error) throw new Error(error.message)
}

/** Sets a new password for the current session (also used right after a recovery link). */
export async function updatePassword(password: string): Promise<void> {
  const client = requireClient()
  const { error } = await client.auth.updateUser({ password })
  if (error) throw new Error(error.message)
}

/**
 * Whether the current URL is a password-recovery link. Read once and cached,
 * because supabase-js clears the hash while it establishes the session.
 */
let recoveryFlag: boolean | null = null

export function isRecoveryLink(): boolean {
  if (recoveryFlag === null) {
    if (typeof window === "undefined") return false
    const hash = window.location.hash.replace(/^#/, "")
    recoveryFlag = new URLSearchParams(hash).get("type") === "recovery"
  }
  return recoveryFlag
}

/** Drops the recovery flag and the consumed tokens from the address bar. */
export function clearRecoveryLink(): void {
  recoveryFlag = false
  if (typeof window === "undefined") return
  window.history.replaceState(null, "", window.location.pathname + window.location.search)
}
