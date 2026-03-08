import { memo } from 'react'
import type { StreamStatus } from '@/types'

interface StreamingMessageProps {
  content: string
  status: StreamStatus
}

export const StreamingMessage = memo(function StreamingMessage({
  content,
  status,
}: StreamingMessageProps) {
  if (!content && status !== 'streaming') return null

  return (
    <div className="flex justify-start px-4 py-2">
      <div className="max-w-[80%] rounded-lg bg-secondary px-4 py-3">
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
          {content}
          {status === 'streaming' && (
            <span className="inline-block w-0.5 h-4 bg-foreground align-text-bottom animate-pulse ml-0.5" />
          )}
        </pre>
      </div>
    </div>
  )
})
