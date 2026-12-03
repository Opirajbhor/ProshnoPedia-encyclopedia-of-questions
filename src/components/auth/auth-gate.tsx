import { ArrowLeftIcon, KeyRoundIcon, Loader2Icon, LogInIcon, MailIcon, ShieldCheckIcon } from "lucide-react"
import { useState, useEffect, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fetchAuthProviders, isSupabaseConfigured } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import {
  clearRecoveryLink,
  isRecoveryLink,
  sendPasswordReset,
  signIn,
  signInWithGoogle,
  signUp,
  updatePassword,
  useCloudSession,
} from "@/lib/supabase/auth"

type Message = { tone: "error" | "info"; text: string }

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z" />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <span className="bn text-base font-semibold leading-none">প্র</span>
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight">ProsnoPedia</p>
            <p className="text-[12.5px] text-muted-foreground">BCS &amp; NTRCA preparation</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

function MessageLine({ message }: { message: Message | null }) {
  if (!message) return null
  return (
    <p
      className={
        message.tone === "error" ? "text-[13px] leading-relaxed text-destructive" : "text-[13px] leading-relaxed text-muted-foreground"
      }
    >
      {message.text}
    </p>
  )
}

export function SetupRequiredScreen() {
  return (
    <Shell>
      <Card>
        <CardContent className="space-y-3 px-4 py-4">
          <p className="text-sm font-semibold">Supabase is not configured</p>
          <p className="text-[13.5px] leading-relaxed text-muted-foreground">
            This build reads every question from your Supabase database, so it cannot start without credentials.
            Add the project URL and publishable key to <code className="font-mono">.env.local</code>, then restart
            <code className="ml-1 font-mono">pnpm dev</code>.
          </p>
          <pre className="overflow-x-auto rounded-md bg-muted px-2.5 py-2 text-[12px] leading-relaxed">
{`VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...`}
          </pre>
        </CardContent>
      </Card>
    </Shell>
  )
}

export function LoginScreen() {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  function switchMode(next: "signin" | "signup" | "reset") {
    setMode(next)
    setMessage(null)
    if (next !== "signin") setPassword("")
  }

  const [googleAvailable, setGoogleAvailable] = useState(true)

  /* Only offer Google when the project reports the provider as enabled. */
  useEffect(() => {
    void fetchAuthProviders().then((providers) => setGoogleAvailable(providers.google !== false))
  }, [])

  async function handleGoogle() {
    setBusy(true)
    setMessage(null)
    try {
      await signInWithGoogle()
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Google sign-in failed" })
      setBusy(false)
    }
  }

  async function handleEmail() {
    setBusy(true)
    setMessage(null)
    try {
      if (mode === "signup") {
        const result = await signUp(email, password)
        if (result.needsConfirmation) {
          setMessage({ tone: "info", text: "Account created. Confirm the email Supabase sent, then sign in." })
          setMode("signin")
        }
      } else {
        await signIn(email, password)
      }
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Sign-in failed" })
    } finally {
      setBusy(false)
    }
  }

  async function handleReset() {
    setBusy(true)
    setMessage(null)
    try {
      await sendPasswordReset(email.trim())
      setMessage({
        tone: "info",
        text: `If an account exists for ${email.trim()}, a password-reset link is on its way. Open the link in this browser to set a new password.`,
      })
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not send the reset email" })
    } finally {
      setBusy(false)
    }
  }

  if (mode === "reset") {
    return (
      <Shell>
        <Card>
          <CardContent className="space-y-3 px-4 py-4">
            <div className="space-y-1">
              <p className="text-base font-semibold">Reset password</p>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                Enter the email you registered with. Supabase sends a one-time link; opening it lets you choose a new
                password.
              </p>
            </div>

            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault()
                void handleReset()
              }}
            >
              <div className="space-y-2.5">
                <Label htmlFor="reset-email">Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy || email.trim() === ""}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <MailIcon className="size-4" />}
                Send reset link
              </Button>
            </form>

            <MessageLine message={message} />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-center"
              onClick={() => switchMode("signin")}
            >
              <ArrowLeftIcon className="size-3.5" />
              Back to sign in
            </Button>

            <p className="text-[12px] leading-relaxed text-muted-foreground">
              No email arriving? Supabase&apos;s built-in SMTP only sends a few messages per hour. Set the new password
              instead from the Supabase dashboard: Authentication → Users → your account.
            </p>
          </CardContent>
        </Card>
      </Shell>
    )
  }

  return (
    <Shell>
      <Card>
        <CardContent className="space-y-3 px-4 py-4">
          <div className="space-y-1">
            <p className="text-base font-semibold">Sign in</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              Your progress, notes and exam attempts are stored in your own Supabase project.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            className={cn("w-full justify-center gap-2", !googleAvailable && "hidden")}
            onClick={() => void handleGoogle()}
            disabled={busy}
          >
            <GoogleIcon />
            Continue with Google
          </Button>

          <div
            className={cn(
              "flex items-center gap-2 text-[12px] uppercase tracking-[0.05em] text-muted-foreground",
              !googleAvailable && "hidden",
            )}
          >
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>

          <Tabs value={mode} onValueChange={(value) => switchMode(value as typeof mode)}>
            <TabsList className="w-full">
              <TabsTrigger value="signin" className="flex-1">
                Sign in
              </TabsTrigger>
              <TabsTrigger value="signup" className="flex-1">
                Create account
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              void handleEmail()
            }}
          >
            <div className="space-y-2.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="login-password">Password</Label>
                {mode === "signin" ? (
                  <button
                    type="button"
                    className="text-[12.5px] font-medium text-primary underline-offset-4 hover:underline"
                    onClick={() => switchMode("reset")}
                  >
                    Forgot password?
                  </button>
                ) : null}
              </div>
              <Input
                id="login-password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={6}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : <LogInIcon className="size-4" />}
              {mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>

          <MessageLine message={message} />

          <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
            <ShieldCheckIcon className="mt-0.5 size-3 shrink-0" />
            Passwords are handled by Supabase Auth and never stored by this app.
          </p>
        </CardContent>
      </Card>
    </Shell>
  )
}

/** Shown when the app is opened from a password-recovery link. */
export function ResetPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  async function handleSave() {
    if (password.length < 6) {
      setMessage({ tone: "error", text: "Use at least 6 characters." })
      return
    }
    if (password !== confirm) {
      setMessage({ tone: "error", text: "The two passwords do not match." })
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      await updatePassword(password)
      setMessage({ tone: "info", text: "Password updated. You are signed in." })
      onDone()
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not update the password" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Card>
        <CardContent className="space-y-3 px-4 py-4">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-base font-semibold">
              <KeyRoundIcon className="size-4" />
              Choose a new password
            </p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              You opened a recovery link. Set a new password for your account — you will stay signed in.
            </p>
          </div>

          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              void handleSave()
            }}
          >
            <div className="space-y-2.5">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={6}
                required
              />
            </div>
            <div className="space-y-2.5">
              <Label htmlFor="new-password-confirm">Confirm new password</Label>
              <Input
                id="new-password-confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                minLength={6}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : <KeyRoundIcon className="size-4" />}
              Save password
            </Button>
          </form>

          <MessageLine message={message} />

          <Button type="button" variant="ghost" size="sm" className="w-full justify-center" onClick={onDone}>
            Skip for now
          </Button>
        </CardContent>
      </Card>
    </Shell>
  )
}

export function AuthGate({ children }: { children: ReactNode }) {
  const session = useCloudSession()
  const [recovery, setRecovery] = useState(() => isRecoveryLink())

  if (!isSupabaseConfigured) return <SetupRequiredScreen />

  if (!session.ready) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Checking session…
      </div>
    )
  }

  function finishRecovery() {
    clearRecoveryLink()
    setRecovery(false)
  }

  if (session.userId && recovery) return <ResetPasswordScreen onDone={finishRecovery} />

  if (!session.userId) return <LoginScreen />
  return <>{children}</>
}
