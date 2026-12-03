import { createClient, type SupabaseClient } from "@supabase/supabase-js"

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Supabase is optional: without env vars the app runs fully local. */
export const isSupabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null

export function requireClient(): SupabaseClient {
  if (!supabase) {
    throw new Error("Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.")
  }
  return supabase
}

/**
 * Which sign-in providers the project actually has enabled.
 *
 * The login screen asks before offering Google: a provider that is switched off
 * in the dashboard would otherwise hand the user "provider is not enabled".
 */
export async function fetchAuthProviders(): Promise<Record<string, boolean>> {
  if (!url || !anonKey) return {}
  try {
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } })
    if (!response.ok) return {}
    const body = (await response.json()) as { external?: Record<string, boolean> }
    return body.external ?? {}
  } catch {
    return {}
  }
}
