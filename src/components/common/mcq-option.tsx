import { CheckIcon, XIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { prefersReducedMotion, useMotionStyles } from "@/components/common/progress-ring"
import { cn, isBangla, toBanglaDigits } from "@/lib/utils"

export type OptionState = "idle" | "selected" | "correct" | "incorrect" | "muted"

const LATIN_LETTERS = ["A", "B", "C", "D"]
/** Bangla MCQ markers, used whenever the option text is Bengali. */
const BANGLA_LETTERS = ["ক", "খ", "গ", "ঘ"]

/** The marker shown next to an option: ক খ গ ঘ for Bangla text, A B C D otherwise. */
export function optionLetter(letter: string, text: string): string {
  if (!isBangla(text)) return letter
  const position = LATIN_LETTERS.indexOf(letter.toUpperCase())
  return position >= 0 ? (BANGLA_LETTERS[position] ?? letter) : letter
}

interface McqOptionProps {
  letter: string
  text: string
  state?: OptionState
  onClick?: () => void
  disabled?: boolean
  compact?: boolean
  /** Set when this option was the learner's own correct pick: shows the floating "+১". */
  bonus?: boolean
}

const stateClass: Record<OptionState, string> = {
  idle: "border-border bg-card hover:border-primary/40 hover:bg-accent/50",
  selected: "border-primary bg-primary/[0.06] ring-1 ring-primary/30",
  correct: "border-success/50 bg-success/[0.07]",
  incorrect: "border-destructive/50 bg-destructive/[0.05]",
  muted: "border-border bg-card opacity-60",
}

const markerClass: Record<OptionState, string> = {
  idle: "border-border bg-muted/60 text-muted-foreground",
  selected: "border-primary bg-primary text-primary-foreground",
  correct: "border-success bg-success text-success-foreground",
  incorrect: "border-destructive bg-destructive text-destructive-foreground",
  muted: "border-border bg-muted/60 text-muted-foreground",
}

export function McqOption({ letter, text, state = "idle", onClick, disabled, compact, bonus }: McqOptionProps) {
  const interactive = Boolean(onClick) && !disabled
  const Tag = interactive ? "button" : "div"
  const marker = optionLetter(letter, text)

  useMotionStyles()
  /* One-shot feedback: replays only when this option's state turns correct or incorrect. */
  const [fx, setFx] = useState<"correct" | "incorrect" | null>(null)
  const previousState = useRef<OptionState>(state)

  useEffect(() => {
    const from = previousState.current
    previousState.current = state
    if (from === state) return
    if (state !== "correct" && state !== "incorrect") {
      setFx(null)
      return
    }
    if (prefersReducedMotion()) return
    setFx(state)
    const timer = window.setTimeout(() => setFx(null), 560)
    return () => window.clearTimeout(timer)
  }, [state])

  return (
    <Tag
      type={interactive ? "button" : undefined}
      onClick={onClick}
      disabled={interactive ? disabled : undefined}
      aria-pressed={state === "selected" ? true : undefined}
      className={cn(
        "relative flex w-full items-start gap-3 rounded-lg border px-3 text-left transition-colors",
        compact ? "py-2.5" : "py-3",
        stateClass[state],
        interactive && "cursor-pointer",
        disabled && "cursor-default",
        fx === "correct" && "pp-pulse-success",
        fx === "incorrect" && "pp-pulse-danger pp-shake",
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-[13.5px] font-semibold leading-none",
          isBangla(text) && "bn text-[15px] font-medium",
          markerClass[state],
        )}
      >
        {state === "correct" ? (
          <CheckIcon className={cn("size-3.5", fx === "correct" && "pp-tick-draw")} strokeWidth={3} />
        ) : state === "incorrect" ? (
          <XIcon className="size-3.5" strokeWidth={3} />
        ) : (
          marker
        )}
      </span>
      <span
        className={cn("min-w-0 flex-1 leading-snug", compact ? "text-[15px]" : "text-[15.5px]", isBangla(text) && "bn")}
        lang={isBangla(text) ? "bn" : undefined}
      >
        {text}
      </span>
      {fx === "correct" && bonus ? (
        <span
          aria-hidden="true"
          className="pp-float-up pointer-events-none absolute left-2.5 top-0.5 text-[13px] font-semibold text-success"
        >
          {`+${toBanglaDigits(1)}`}
        </span>
      ) : null}
    </Tag>
  )
}
