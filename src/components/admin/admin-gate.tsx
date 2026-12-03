import { CheckIcon, CopyIcon, ExternalLinkIcon, KeyRoundIcon, Loader2Icon, RefreshCwIcon, ShieldAlertIcon } from "lucide-react"
import { useState, type ReactNode } from "react"

import adminSql from "../../../supabase/04_admin.sql?raw"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useAdminStatus } from "@/lib/admin/use-admin"

const SQL_EDITOR_URL = "https://supabase.com/dashboard/project/rmxmpunvvjmqlgfhqgrt/sql/new"

function SetupCard({ message, onRecheck }: { message: string | null; onRecheck: () => void }) {
  const [copied, setCopied] = useState(false)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRoundIcon className="size-4 text-warning" />
          অ্যাডমিন এখনো সক্রিয় নয়
        </CardTitle>
        <CardDescription>
          বিষয়বস্তু লেখার অনুমতি ডেটাবেসেই দেওয়া হয়। এই অ্যাকাউন্টটি এখনো অ্যাডমিন হিসেবে যোগ করা হয়নি, তাই প্রতিটি
          লেখা RLS আটকে দেবে।
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ol className="list-decimal space-y-1.5 pl-5 text-[14px] leading-relaxed">
          <li>
            <a
              href={SQL_EDITOR_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              Supabase SQL Editor
            </a>{" "}
            খুলুন।
          </li>
          <li>নিচের SQL কপি করে পেস্ট করুন এবং Run চাপুন — একবারই চালাতে হবে।</li>
          <li>এখানে ফিরে “আবার যাচাই করুন” চাপুন — প্যানেল খুলে যাবে।</li>
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[12.5px] text-muted-foreground">supabase/04_admin.sql</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard?.writeText(adminSql)
                setCopied(true)
              }}
            >
              {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
              {copied ? "কপি হয়েছে" : "SQL কপি"}
            </Button>
            <Button asChild size="sm" variant="ghost">
              <a href={SQL_EDITOR_URL} target="_blank" rel="noreferrer">
                <ExternalLinkIcon className="size-3.5" />
                SQL Editor
              </a>
            </Button>
          </div>
        </div>

        <pre className="max-h-72 overflow-auto rounded-lg bg-muted px-3 py-2 text-[12.5px] leading-relaxed">
          {adminSql}
        </pre>

        {message ? <p className="text-[13px] leading-relaxed text-destructive">{message}</p> : null}
        <Button size="sm" variant="outline" onClick={onRecheck}>
          <RefreshCwIcon className="size-3.5" />
          আবার যাচাই করুন
        </Button>
      </CardContent>
    </Card>
  )
}

/**
 * Blocks the authoring screens until the database confirms this account is an
 * admin. The email match alone only decides whether the panel is offered.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const { emailMatch, status, message, recheck } = useAdminStatus()

  if (!emailMatch) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlertIcon className="size-4 text-destructive" />
            প্রবেশাধিকার নেই
          </CardTitle>
          <CardDescription>এই অংশটি শুধু অ্যাডমিন অ্যাকাউন্টের জন্য।</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (status === "checking") {
    return (
      <div className="flex items-center gap-2 py-10 text-[14px] text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        অ্যাডমিন অধিকার যাচাই হচ্ছে…
      </div>
    )
  }

  if (status !== "enabled") return <SetupCard message={message} onRecheck={recheck} />

  return <>{children}</>
}
