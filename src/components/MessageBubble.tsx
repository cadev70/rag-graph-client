import { memo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { Copy, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SourceCitations } from './SourceCitations'
import { ReasoningBlocks } from './ReasoningBlocks'
import { cn } from '@/lib/utils'
import type { Message } from '@/types'

interface MessageBubbleProps {
  message: Message
  selectionMode?: boolean
  selectionIndex?: number   // 1-based; undefined = not selected
  onSelect?: (id: string) => void
}

export const MessageBubble = memo(function MessageBubble({
  message,
  selectionMode = false,
  selectionIndex,
  onSelect,
}: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const [copied, setCopied] = useState(false)
  const isSelected = selectionIndex !== undefined

  async function handleCopy() {
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleClick() {
    if (selectionMode) {
      onSelect?.(message.id)
    }
  }

  return (
    <div
      className={cn('py-2', selectionMode && 'cursor-pointer')}
      onClick={handleClick}
    >
      {isUser ? (
        <div
          className={cn(
            'relative rounded-2xl bg-secondary px-4 py-3',
            selectionMode && !isSelected && 'opacity-60',
            isSelected && 'ring-2 ring-primary',
          )}
        >
          {isSelected && (
            <span
              data-testid="selection-badge"
              className="absolute -top-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground"
            >
              {selectionIndex}
            </span>
          )}
          <p className="whitespace-pre-wrap">{message.content}</p>
          <div className="flex items-center justify-end mt-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 shrink-0"
              onClick={e => { e.stopPropagation(); void handleCopy() }}
              aria-label="Copy message"
            >
              {copied
                ? <Check className="h-3 w-3 text-green-500" />
                : <Copy className="h-3 w-3" />
              }
            </Button>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            'relative group',
            selectionMode && !isSelected && 'opacity-60',
            isSelected && 'rounded-lg ring-2 ring-primary px-2 py-1',
          )}
        >
          {isSelected && (
            <span
              data-testid="selection-badge"
              className="absolute -top-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground"
            >
              {selectionIndex}
            </span>
          )}
          {message.thinkingBlocks && message.thinkingBlocks.length > 0 && (
            <ReasoningBlocks blocks={message.thinkingBlocks} />
          )}
          {message.awaitingContent && (
            <div className="mb-3 rounded-md border border-border bg-muted/30 px-3 py-2">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Revised content</p>
              <pre className="whitespace-pre-wrap font-sans leading-relaxed">{message.awaitingContent}</pre>
            </div>
          )}
          <div className="prose dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeHighlight, rehypeKatex]}>
              {message.content}
            </ReactMarkdown>
          </div>

          {message.grounded !== undefined && (
            <SourceCitations grounded={message.grounded} sources={message.sources ?? []} />
          )}

          <div className="flex items-center justify-start mt-1 gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 shrink-0"
              onClick={e => { e.stopPropagation(); void handleCopy() }}
              aria-label="Copy message"
            >
              {copied
                ? <Check className="h-3 w-3 text-green-500" />
                : <Copy className="h-3 w-3" />
              }
            </Button>
          </div>
        </div>
      )}
    </div>
  )
})
