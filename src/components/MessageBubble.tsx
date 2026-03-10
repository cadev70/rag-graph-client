import { memo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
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
      {isUser ? (
        <div className="relative max-w-[80%] rounded-2xl bg-secondary px-4 py-3">
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
          <div className="flex items-center justify-end mt-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 shrink-0"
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
      ) : (
        <div className="max-w-[80%] group">
          <div className="text-sm [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-0.5 [&_p]:mb-2 [&_p:last-child]:mb-0 [&_a]:underline [&_strong]:font-semibold [&_code]:font-mono [&_code]:text-xs [&_pre]:overflow-x-auto">
            <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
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
      )}
    </div>
  )
})
