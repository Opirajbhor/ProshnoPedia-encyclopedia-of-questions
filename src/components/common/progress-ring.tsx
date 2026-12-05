import { useEffect, useRef, useState } from "react"

import { cn, toBanglaDigits } from "@/lib/utils"

/** How long the ring takes to fill, once, when it first scrolls into view. */
const RING_DURATION_MS = 400

interface ProgressRingProps {
  value: number
  size?: number
  strokeWidth?: number
  className?: string
  label?: string
  sublabel?: string
}

/** True when the visitor asked their OS for less motion; every effect must then be static. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Motion keyframes for the whole app live here rather than in the shared stylesheet,
 * so this phase edits no global file. Everything animates transform/opacity (the tick
 * uses stroke-dashoffset, which is paint-only and never reflows) and is turned off
 * under prefers-reduced-motion, leaving each element in its final, usable state.
 */
const MOTION_CSS = `
@keyframes pp-pulse-success {
  from { transform: scale(0.97); opacity: 0.55; }
  to { transform: scale(1.035); opacity: 0; }
}
@keyframes pp-pulse-danger {
  from { transform: scale(0.99); opacity: 0.45; }
  to { transform: scale(1.015); opacity: 0; }
}
@keyframes pp-shake {
  0%, 100% { transform: translateX(0); }
  18% { transform: translateX(-5px); }
  36% { transform: translateX(5px); }
  54% { transform: translateX(-4px); }
  72% { transform: translateX(4px); }
  88% { transform: translateX(-2px); }
}
@keyframes pp-tick-draw {
  from { stroke-dashoffset: 30; }
  to { stroke-dashoffset: 0; }
}
@keyframes pp-float-up {
  from { transform: translateY(3px); opacity: 0; }
  30% { opacity: 1; }
  to { transform: translateY(-22px); opacity: 0; }
}
@keyframes pp-slide-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes pp-pop-in {
  0% { transform: scale(0.6); opacity: 0; }
  60% { transform: scale(1.12); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
.pp-pulse-success, .pp-pulse-danger { position: relative; }
.pp-pulse-success::after, .pp-pulse-danger::after {
  content: ""; position: absolute; inset: -1px; border-radius: inherit; pointer-events: none;
}
.pp-pulse-success::after { border: 2px solid var(--success); animation: pp-pulse-success 360ms ease-out; }
.pp-pulse-danger::after { border: 2px solid var(--destructive); animation: pp-pulse-danger 340ms ease-out; }
.pp-shake { animation: pp-shake 300ms ease-in-out; }
.pp-tick-draw path { stroke-dasharray: 30; stroke-dashoffset: 30; animation: pp-tick-draw 300ms ease-out forwards; }
.pp-float-up { animation: pp-float-up 400ms ease-out forwards; }
.pp-slide-in { animation: pp-slide-in 320ms ease-out; }
.pp-pop-in { animation: pp-pop-in 340ms cubic-bezier(0.34, 1.56, 0.64, 1); }
@media (prefers-reduced-motion: reduce) {
  .pp-pulse-success::after, .pp-pulse-danger::after, .pp-shake,
  .pp-tick-draw path, .pp-float-up, .pp-slide-in, .pp-pop-in { animation: none !important; }
}
`

const MOTION_STYLE_ID = "pp-motion-keyframes"

/** Injects the shared motion keyframes once; safe to call from any component effect. */
export function useMotionStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return
    if (document.getElementById(MOTION_STYLE_ID)) return
    const style = document.createElement("style")
    style.id = MOTION_STYLE_ID
    style.textContent = MOTION_CSS
    document.head.appendChild(style)
  }, [])
}

export function ProgressRing({ value, size = 96, strokeWidth = 8, className, label, sublabel }: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, value))
  const [reduced] = useState(() => prefersReducedMotion())
  const [revealed, setRevealed] = useState(() => prefersReducedMotion())
  const [count, setCount] = useState(() => (prefersReducedMotion() ? clamped : 0))
  const countRef = useRef(count)
  const containerRef = useRef<HTMLDivElement>(null)
  useMotionStyles()

  /* Fill once when the ring first scrolls into view. */
  useEffect(() => {
    if (reduced) return
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === "undefined") {
      setRevealed(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setRevealed(true)
        observer.disconnect()
      },
      { threshold: 0.4 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [reduced])

  /* Count the number up to the target alongside the stroke, then track later changes. */
  useEffect(() => {
    if (!revealed) return
    const target = clamped
    if (reduced) {
      countRef.current = target
      setCount(target)
      return
    }
    let frame = 0
    const from = countRef.current
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / RING_DURATION_MS)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = from + (target - from) * eased
      countRef.current = next
      setCount(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [revealed, clamped, reduced])

  const display = revealed ? clamped : 0
  const offset = circumference - (display / 100) * circumference
  const numberLabel = label ?? `${toBanglaDigits(Math.round(count))}%`

  return (
    <div
      ref={containerRef}
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-secondary"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn("stroke-primary", !reduced && "transition-[stroke-dashoffset] duration-[400ms] ease-out")}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-base font-semibold tabular leading-none">{numberLabel}</span>
        {sublabel ? <span className="mt-0.5 text-[11.5px] text-muted-foreground">{sublabel}</span> : null}
      </div>
      <span className="sr-only">{Math.round(clamped)} percent</span>
    </div>
  )
}
