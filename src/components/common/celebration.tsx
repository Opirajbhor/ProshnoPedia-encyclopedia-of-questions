import { BookOpenIcon, CheckIcon, RotateCcwIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { prefersReducedMotion, useMotionStyles } from "@/components/common/progress-ring"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn, toBanglaDigits } from "@/lib/utils"

interface CelebrationProps {
  /** A pass (>= passPercent) celebrates; a fail shows the calm retry screen. */
  passed: boolean
  /** Score as a whole-number percentage, e.g. 80. */
  percent: number
  correct: number
  total: number
  /** The pass threshold shown on screen; the caller decides pass/fail itself. */
  passPercent?: number
  /** "আবার পড়ুন" — back to the notes. */
  onReview?: () => void
  /** "আবার কুইজ দিন" — restart the quiz. */
  onRetry?: () => void
  className?: string
}

/**
 * The quiz result screen. A pass shows an animated ✓ in a green circle with a short
 * confetti burst; a fail stays calm — score only, no confetti. Purely presentational:
 * the caller owns the pass/fail decision and the two callbacks, so nothing here blocks
 * the next tap.
 */
export function Celebration({
  passed,
  percent,
  correct,
  total,
  passPercent = 70,
  onReview,
  onRetry,
  className,
}: CelebrationProps) {
  useMotionStyles()
  const [confetti, setConfetti] = useState(false)

  useEffect(() => {
    if (!passed || prefersReducedMotion()) {
      setConfetti(false)
      return
    }
    setConfetti(true)
  }, [passed])

  const handleConfettiDone = useCallback(() => setConfetti(false), [])

  return (
    <Card className={cn("relative overflow-hidden", className)}>
      {confetti ? <ConfettiBurst onDone={handleConfettiDone} /> : null}
      <CardContent className="relative z-10 space-y-4 px-5 py-7 text-center">
        <span
          className={cn(
            "mx-auto grid size-14 place-items-center rounded-full",
            passed ? "bg-success/12 text-success" : "bg-warning/15 text-warning",
          )}
        >
          {passed ? (
            <CheckIcon className="pp-pop-in size-7" strokeWidth={3} />
          ) : (
            <RotateCcwIcon className="size-7" />
          )}
        </span>
        <div className="space-y-1">
          <p className="bn text-lg font-semibold">
            {passed ? "অভিনন্দন! টপিক সম্পন্ন" : "এবার হলো না — আবার চেষ্টা করুন"}
          </p>
          <p className="bn text-[14.5px] text-muted-foreground">
            স্কোর <span className="tabular font-semibold text-foreground">{toBanglaDigits(percent)}%</span> ·{" "}
            {toBanglaDigits(correct)}/{toBanglaDigits(total)} সঠিক · পাশ {toBanglaDigits(passPercent)}%
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {onReview ? (
            <Button variant="outline" className="bn" onClick={onReview}>
              <BookOpenIcon className="size-4" />
              আবার পড়ুন
            </Button>
          ) : null}
          {onRetry ? (
            <Button className="bn" onClick={onRetry}>
              <RotateCcwIcon className="size-4" />
              আবার কুইজ দিন
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

interface ConfettiPiece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vr: number
  color: string
}

const CONFETTI_COUNT = 34
const CONFETTI_DURATION_MS = 900

/** A few dozen hand-drawn pieces on a small canvas; gone from the DOM in under a second. */
function ConfettiBurst({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) {
      onDone()
      return
    }
    const width = parent.clientWidth
    const height = parent.clientHeight
    if (width === 0 || height === 0) {
      onDone()
      return
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      onDone()
      return
    }
    ctx.scale(dpr, dpr)

    /* Colours are read from the theme tokens, never hard-coded. */
    const tokens = ["--success", "--primary", "--warning", "--highlight"]
    const palette = tokens
      .map((token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim())
      .filter((value) => value.length > 0)
    if (palette.length === 0) {
      onDone()
      return
    }

    const rand = (min: number, max: number) => min + Math.random() * (max - min)
    const pieces: ConfettiPiece[] = Array.from({ length: CONFETTI_COUNT }, () => ({
      x: rand(width * 0.15, width * 0.85),
      y: rand(height * 0.05, height * 0.2),
      vx: rand(-1.6, 1.6),
      vy: rand(-2.6, -0.7),
      size: rand(3, 6),
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.22, 0.22),
      color: palette[Math.floor(Math.random() * palette.length)] ?? palette[0],
    }))

    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const elapsed = now - start
      const progress = elapsed / CONFETTI_DURATION_MS
      ctx.clearRect(0, 0, width, height)
      for (const piece of pieces) {
        piece.x += piece.vx
        piece.y += piece.vy
        piece.vy += 0.09
        piece.rot += piece.vr
        ctx.save()
        ctx.globalAlpha = Math.max(0, 1 - progress)
        ctx.translate(piece.x, piece.y)
        ctx.rotate(piece.rot)
        ctx.fillStyle = piece.color
        ctx.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6)
        ctx.restore()
      }
      if (elapsed < CONFETTI_DURATION_MS) {
        frame = requestAnimationFrame(step)
      } else {
        ctx.clearRect(0, 0, width, height)
        onDone()
      }
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [onDone])

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 size-full" />
}
