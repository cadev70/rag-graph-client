import { useRef, useEffect, useState, type KeyboardEvent } from 'react'
import { Send, Square, ListChecks, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { TagsCombobox } from './TagsCombobox'
import { useAvailableTags } from '@/hooks/useAvailableTags'
import type { RetrievalOptions, StreamStatus } from '@/types'

interface MessageInputProps {
  value: string
  onValueChange: (value: string) => void
  status: StreamStatus
  sessionExpired: boolean
  onSend: (query: string, options: RetrievalOptions) => void
  onStop: () => void
  selectionMode: boolean
  onToggleSelectionMode: () => void
  textareaRef?: React.RefObject<HTMLTextAreaElement>
}

export function MessageInput({
  value,
  onValueChange,
  status,
  sessionExpired,
  onSend,
  onStop,
  selectionMode,
  onToggleSelectionMode,
  textareaRef: externalRef,
}: MessageInputProps) {
  const internalRef = useRef<HTMLTextAreaElement>(null)
  const textareaRef = externalRef ?? internalRef

  const isStreaming = status === 'thinking' || status === 'streaming' || status === 'retrying'
  const disabled = isStreaming || sessionExpired

  // Options state
  const [showOptions, setShowOptions] = useState(false)
  const [topK, setTopK] = useState('10')
  const [tags, setTags] = useState<string[]>([])

  const { availableTags, loading: tagsLoading, fetchError: tagsFetchError } =
    useAvailableTags(showOptions)

  const topKNum = parseInt(topK, 10)
  const topKValid = topK === '' || (Number.isInteger(topKNum) && topKNum >= 1)

  function buildOptions(): RetrievalOptions {
    return {
      ...(topK !== '' && topKValid ? { topK: topKNum } : {}),
      ...(tags.length > 0 ? { tags } : {}),
    }
  }

  function handleSend() {
    const trimmed = value.trim()
    if (!trimmed || disabled || !topKValid) return
    onSend(trimmed, buildOptions())
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  function resizeTextarea() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }

  useEffect(() => { resizeTextarea() }, [value])

  function handleInput() {
    resizeTextarea()
  }

  return (
    <div className="px-4 pb-4 pt-2 bg-background">
      {sessionExpired && (
        <p className="text-xs text-destructive mb-2 text-center">
          This session has expired. Create a new session to continue.
        </p>
      )}
      <div className={cn(
        'flex flex-col rounded-2xl border bg-background px-4 py-3 gap-2',
        'focus-within:ring-1 focus-within:ring-ring',
      )}>
        {showOptions && (
          <div className="flex flex-wrap items-start gap-4 border-b pb-2">
            {/* top_k */}
            <div className="flex items-center gap-2">
              <label htmlFor="top-k-input" className="text-xs text-muted-foreground whitespace-nowrap">
                Top K
              </label>
              <input
                id="top-k-input"
                type="number"
                min={1}
                step={1}
                value={topK}
                onChange={e => setTopK(e.target.value)}
                disabled={isStreaming}
                placeholder="default"
                className={cn(
                  'w-20 rounded-md border bg-background px-2 py-1 text-sm outline-none',
                  'focus:ring-1 focus:ring-ring',
                  'disabled:opacity-50',
                  !topKValid && 'border-destructive',
                )}
              />
            </div>

            {/* tags */}
            <div className="flex flex-1 items-center gap-2 min-w-0">
              <label className="text-xs text-muted-foreground whitespace-nowrap">
                Tags
              </label>
              <div className="flex-1 min-w-0">
                <TagsCombobox
                  value={tags}
                  onChange={setTags}
                  disabled={isStreaming}
                  availableTags={availableTags}
                  loading={tagsLoading}
                  fetchError={tagsFetchError}
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={e => onValueChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            disabled={disabled}
            placeholder={sessionExpired ? 'Session expired' : 'Ask anything'}
            rows={1}
            className={cn(
              'flex-1 resize-none bg-transparent',
              'text-sm leading-relaxed min-h-[24px] max-h-[200px] outline-none',
              'placeholder:text-muted-foreground',
              'disabled:opacity-50',
            )}
          />

          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'h-8 w-8 shrink-0 rounded-full',
              showOptions && 'bg-primary/10 text-primary',
            )}
            onClick={() => setShowOptions(v => !v)}
            aria-label="Toggle retrieval options"
            data-active={showOptions ? 'true' : undefined}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'h-8 w-8 shrink-0 rounded-full',
              selectionMode && 'bg-primary/10 text-primary',
            )}
            onClick={onToggleSelectionMode}
            aria-label="Toggle selection mode"
            data-active={selectionMode ? 'true' : undefined}
          >
            <ListChecks className="h-4 w-4" />
          </Button>

          {isStreaming ? (
            <Button
              variant="destructive"
              size="icon"
              className="h-8 w-8 shrink-0 rounded-full"
              onClick={onStop}
              aria-label="Stop generation"
            >
              <Square className="h-4 w-4 fill-current" />
            </Button>
          ) : (
            <Button
              size="icon"
              className="h-8 w-8 shrink-0 rounded-full"
              onClick={handleSend}
              disabled={!value.trim() || disabled || !topKValid}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
