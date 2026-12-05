import { BookmarkIcon, CheckIcon, ImageIcon } from "lucide-react"

import { McqOption, optionLetter, type OptionState } from "@/components/common/mcq-option"
import { useMotionStyles } from "@/components/common/progress-ring"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn, assetUrl, isBangla, toBanglaDigits } from "@/lib/utils"
import type { Question } from "@/lib/types"

const LETTERS = ["A", "B", "C", "D"]

interface QuestionCardProps {
  question: Question
  index?: number
  selected?: number | null
  onSelect?: (optionIndex: number) => void
  revealed?: boolean
  optionOrder?: number[]
  bookmarked?: boolean
  /** True when the answer has been read and marked learned. */
  learned?: boolean
  onToggleBookmark?: () => void
  showExplanation?: boolean
  actions?: React.ReactNode
  className?: string
  compact?: boolean
}

export function QuestionCard({
  question,
  index,
  selected = null,
  onSelect,
  revealed = false,
  optionOrder,
  bookmarked = false,
  learned = false,
  onToggleBookmark,
  showExplanation = true,
  actions,
  className,
  compact = false,
}: QuestionCardProps) {
  useMotionStyles()
  const order = optionOrder ?? [0, 1, 2, 3]
  const questionIsBangla = isBangla(question.question)

  function optionState(originalIndex: number): OptionState {
    if (!revealed) return selected === originalIndex ? "selected" : "idle"
    if (question.answer === null) return selected === originalIndex ? "selected" : "muted"
    if (originalIndex === question.answer) return "correct"
    if (selected === originalIndex) return "incorrect"
    return "muted"
  }

  return (
    <article className={cn("rounded-xl border bg-card shadow-card", className)}>
      <div className="flex items-start justify-between gap-2 border-b px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {index !== undefined ? (
            <span className="text-[14.5px] font-semibold tabular text-foreground">{toBanglaDigits(index + 1)}.</span>
          ) : null}
          <Badge variant="outline">{question.examSet}</Badge>
          <Badge variant="secondary">{question.subjectName}</Badge>
          {question.year ? <Badge variant="outline">{toBanglaDigits(question.year)}</Badge> : null}
          {question.flags.includes("answer-conflict") ? (
            <Badge variant="warning" title="উৎসের উত্তরপত্র একই রকম প্রশ্নের উত্তরের সাথে মিলছে না">
              উত্তর দ্বিমত
            </Badge>
          ) : null}
          {question.flags.includes("missing-answer") ? <Badge variant="destructive">উত্তর নেই</Badge> : null}
          {question.flags.includes("options-repeated") ? (
            <Badge variant="warning" title="এই প্রশ্নের দুটি অপশন একই রকম — প্রশ্নটি যাচাই করা দরকার">
              অপশন একই রকম
            </Badge>
          ) : null}
          {learned ? (
            <Badge variant="success" title="উত্তর পড়া হয়ে গেছে">
              <CheckIcon className="size-3" strokeWidth={3} />
              শেখা হয়েছে
            </Badge>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {onToggleBookmark ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={bookmarked ? "সংরক্ষণ সরান" : "সংরক্ষণ করুন"}
              title={bookmarked ? "সংরক্ষণ সরান" : "সংরক্ষণ করুন"}
              aria-pressed={bookmarked}
              onClick={onToggleBookmark}
              className={cn(bookmarked && "text-primary")}
            >
              <BookmarkIcon className={cn("size-4", bookmarked && "fill-current")} />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="space-y-4 px-5 py-4">
        {question.question ? (
          <p
            className={cn(
              "leading-relaxed",
              compact ? "text-[15.5px]" : "text-[16.5px]",
              questionIsBangla && "bn font-medium",
            )}
            lang={questionIsBangla ? "bn" : undefined}
          >
            {question.question}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ImageIcon className="size-3.5" />
            প্রশ্নের লেখা নেই — নিচের ছবিতে দেখুন।
          </p>
        )}

        {question.images.map((image) => (
          <img
            key={image}
            src={assetUrl(image)}
            alt="প্রশ্নের চিত্র"
            loading="lazy"
            className="max-h-64 w-auto rounded-md border bg-white object-contain p-1"
          />
        ))}

        <div className={cn("grid gap-3", compact && order.length >= 3 && "sm:grid-cols-2")}>
          {order.map((originalIndex, position) => (
            <McqOption
              key={originalIndex}
              letter={LETTERS[position]}
              text={question.options[originalIndex] ?? ""}
              state={optionState(originalIndex)}
              compact={compact}
              bonus={revealed && question.answer !== null && selected === question.answer && originalIndex === question.answer}
              onClick={onSelect ? () => onSelect(originalIndex) : undefined}
              disabled={revealed}
            />
          ))}
        </div>

        {revealed && showExplanation ? (
          <div
            className={cn(
              "pp-slide-in rounded-lg border px-4 py-3",
              question.answer === null
                ? "border-border bg-muted/40"
                : "border-success/40 bg-success/[0.06]",
            )}
          >
            {question.answer === null ? (
              <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-muted-foreground">
                <ImageIcon className="size-3.5" />
                উৎসে এই প্রশ্নের নির্ভরযোগ্য উত্তর নেই — উত্তর অনুমান করা হয়নি।
              </p>
            ) : (
              <p className="flex items-start gap-1.5 text-[14px] font-semibold text-success">
                <CheckIcon className="mt-0.5 size-3.5 shrink-0" strokeWidth={3} />
                <span className={cn(isBangla(question.options[question.answer]) && "bn")}>
                  সঠিক উত্তর: {optionLetter(LETTERS[question.answer] ?? "A", question.options[question.answer] ?? "")} —{" "}
                  {question.options[question.answer]}
                </span>
              </p>
            )}

            {question.explanation ? (
              <p
                className={cn(
                  "mt-1.5 text-[14.5px] leading-relaxed text-foreground/80",
                  isBangla(question.explanation) && "bn",
                )}
                lang={isBangla(question.explanation) ? "bn" : undefined}
              >
                {question.explanation}
              </p>
            ) : (
              <p className={cn("text-[13.5px] text-muted-foreground", question.answer !== null && "mt-1.5")}>
                উৎস ডেটাসেটে এই প্রশ্নের কোনো ব্যাখ্যা নেই।
              </p>
            )}

            {question.explanationImages.map((image) => (
              <img
                key={image}
                src={assetUrl(image)}
                alt="ব্যাখ্যার চিত্র"
                loading="lazy"
                className="mt-2 max-h-56 w-auto rounded border bg-white object-contain p-1"
              />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  )
}
