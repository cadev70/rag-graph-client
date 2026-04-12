import {
  Brain,
  ChevronDown,
  Cpu,
  Database,
  ListOrdered,
  Star,
  Pencil,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { cn } from '@/lib/utils'
import type { ThinkingBlock } from '@/types'

const STEP_LABELS: Record<string, string> = {
  reasoning:  'Reasoning',
  generating: 'Generating',
  retrieving: 'Retrieving',
  grading:    'Grading',
  rewriting:  'Rewriting',
  verifying:  'Verifying',
}

const STEP_ICONS: Record<string, LucideIcon> = {
  reasoning:  Brain,
  generating: Cpu,
  retrieving: Database,
  reranking:  ListOrdered,
  grading:    Star,
  rewriting:  Pencil,
  verifying:  ShieldCheck,
}

interface ReasoningBlocksProps {
  blocks: ThinkingBlock[]
  className?: string
}

export function ReasoningBlocks({ blocks, className }: ReasoningBlocksProps) {
  if (blocks.length === 0) return null

  return (
    <details className={cn('group/outer mb-2 rounded-md border border-border bg-muted/30 text-xs', className)}>
      <summary className="flex cursor-pointer select-none list-none items-center gap-1.5 px-3 py-2 text-muted-foreground hover:text-foreground">
        <Cpu className="h-3.5 w-3.5 shrink-0" />
        <span className="flex-1 font-medium">Processes</span>
        <span className="text-muted-foreground/60">{blocks.length} step{blocks.length !== 1 ? 's' : ''}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open/outer:rotate-180 ml-1" />
      </summary>

      <div className="flex flex-col gap-1 px-2 pb-2">
        {blocks.map((block, i) => {
          const Icon = STEP_ICONS[block.step] ?? Brain
          return (
            <details key={i} className="group/inner rounded border border-border bg-background/50">
              <summary className="flex cursor-pointer select-none list-none items-center gap-1.5 px-2.5 py-1.5 text-muted-foreground hover:text-foreground">
                <Icon className="h-3 w-3 shrink-0" />
                <span className="flex-1 font-medium">{STEP_LABELS[block.step] ?? block.step}</span>
                {block.detail && (
                  <span className="text-muted-foreground/60 truncate max-w-[200px]">{block.detail}</span>
                )}
                {block.content && (
                  <ChevronDown className="h-3 w-3 shrink-0 transition-transform group-open/inner:rotate-180 ml-1" />
                )}
              </summary>
              {block.content && (
                <div className="prose prose-sm dark:prose-invert max-w-none px-3 pb-3 pt-1 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                  <ReactMarkdown>{block.content}</ReactMarkdown>
                </div>
              )}
            </details>
          )
        })}
      </div>
    </details>
  )
}
