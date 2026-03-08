import { useState, useRef, type KeyboardEvent } from 'react'
import { Send, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { StreamStatus } from '@/types'

interface MessageInputProps {
  status: StreamStatus
  sessionExpired: boolean
  onSend: (query: string) => void
  onStop: () => void
}

export function MessageInput({ status, sessionExpired, onSend, onStop }: MessageInputProps) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const isStreaming = status === 'thinking' || status === 'streaming' || status === 'retrying'
  const disabled = isStreaming || sessionExpired

  function handleSend() {
    const trimmed = value.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setValue('')
    // Reset textarea height
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  function handleInput() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }

  return (
    <div className="border-t bg-background p-3">
      {sessionExpired && (
        <p className="text-xs text-destructive mb-2 text-center">
          This session has expired. Create a new session to continue.
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onInput={handleInput}
          disabled={disabled}
          placeholder={sessionExpired ? 'Session expired' : 'Message… (Shift+Enter for newline)'}
          rows={1}
          className={cn(
            'flex-1 resize-none rounded-md border bg-background px-3 py-2',
            'text-sm leading-relaxed min-h-[40px] max-h-[200px] outline-none',
            'placeholder:text-muted-foreground',
            'focus:ring-1 focus:ring-ring',
            'disabled:opacity-50',
          )}
        />

        {isStreaming ? (
          <Button
            variant="destructive"
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={onStop}
            aria-label="Stop generation"
          >
            <Square className="h-4 w-4 fill-current" />
          </Button>
        ) : (
          <Button
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={handleSend}
            disabled={!value.trim() || disabled}
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  )
}
