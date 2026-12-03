import type { ReactNode } from "react"

import { cn, isBangla } from "@/lib/utils"

/**
 * Minimal markdown renderer for the study notes: headings (##), bullets (-),
 * bold (**text**) and paragraphs. No HTML is injected.
 */

type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }

function parse(source: string): Block[] {
  const blocks: Block[] = []
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith("## ")) {
      blocks.push({ type: "heading", text: line.slice(3) })
      continue
    }
    if (line.startsWith("- ")) {
      const last = blocks[blocks.length - 1]
      if (last?.type === "list") last.items.push(line.slice(2))
      else blocks.push({ type: "list", items: [line.slice(2)] })
      continue
    }
    blocks.push({ type: "paragraph", text: line })
  }
  return blocks
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean)
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`${keyPrefix}-b${index}`} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return <span key={`${keyPrefix}-t${index}`}>{part}</span>
  })
}

export function SimpleMarkdown({ text, className }: { text: string; className?: string }) {
  const blocks = parse(text)
  return (
    <div className={cn("space-y-2 text-[14.5px] leading-[1.75]", className)} lang={isBangla(text) ? "bn" : undefined}>
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <p
              key={index}
              className={cn("pt-1 text-[12.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground", isBangla(block.text) && "bn normal-case tracking-normal text-[14px]")}
            >
              {block.text}
            </p>
          )
        }
        if (block.type === "list") {
          return (
            <ul key={index} className="space-y-1">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex gap-1.5">
                  <span className="mt-[7px] size-1 shrink-0 rounded-full bg-muted-foreground/60" />
                  <span className={cn("min-w-0", isBangla(item) && "bn")}>{inline(item, `${index}-${itemIndex}`)}</span>
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={index} className={cn(isBangla(block.text) && "bn")}>
            {inline(block.text, String(index))}
          </p>
        )
      })}
    </div>
  )
}
