import { memo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import { format } from 'date-fns'
import { Copy, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SourceCitations } from './SourceCitations'
import { cn } from '@/lib/utils'
import type { Message } from '@/types'

interface MessageBubbleProps {
  message: Message
}

export const MessageBubble = memo(function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className={cn('flex px-4 py-2', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'relative max-w-[80%] group',
          isUser
            ? 'rounded-lg bg-primary text-primary-foreground px-4 py-3'
            : 'rounded-lg bg-secondary px-4 py-3',
        )}
      >
        {isUser ? (
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
              {message.content}
            </ReactMarkdown>
          </div>
        )}

        {!isUser && message.grounded !== undefined && (
          <SourceCitations grounded={message.grounded} sources={message.sources ?? []} />
        )}

        <div className="flex items-center justify-between mt-1 gap-2">
          {message.timestamp && (
            <time className="text-[10px] text-muted-foreground/70 shrink-0">
              {format(new Date(message.timestamp), 'HH:mm')}
            </time>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
            onClick={handleCopy}
            aria-label="Copy message"
          >
            {copied
              ? <Check className="h-3 w-3 text-green-500" />
              : <Copy className="h-3 w-3" />
            }
          </Button>
        </div>
      </div>
    </div>
  )
})
