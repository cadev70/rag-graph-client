import { useEffect, useRef, useCallback, useState } from 'react'
import type { RetrievalOptions } from '@/types'
import { MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from 'sonner'
import { MessageBubble } from './MessageBubble'
import { StreamingMessage } from './StreamingMessage'
import { ThinkingIndicator } from './ThinkingIndicator'
import { ReasoningBlocks } from './ReasoningBlocks'
import { MessageInput } from './MessageInput'
import { ComposeBar } from './ComposeBar'
import { useSSEStream } from '@/hooks/useSSEStream'
import { useMessageSelection } from '@/hooks/useMessageSelection'
import { useSessionStore } from '@/stores/sessionStore'
import { useHistoryStore } from '@/stores/historyStore'
import { sessionAPI } from '@/api/sessionAPI'
import type { Message } from '@/types'

const NO_MESSAGES: Message[] = []

export function ChatPanel() {
  const activeSessionId = useSessionStore(s => s.activeSessionId)
  const sessions = useSessionStore(s => s.sessions)
  const history = useHistoryStore(s => (activeSessionId && s.histories[activeSessionId]) || NO_MESSAGES)
  const appendMessage = useHistoryStore(s => s.appendMessage)
  const setHistory = useHistoryStore(s => s.setHistory)
  const stream = useSSEStream()
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Lifted textarea value (controlled input)
  const [inputValue, setInputValue] = useState('')
  const [lastOptions, setLastOptions] = useState<RetrievalOptions>({})

  // Selection state
  const {
    selectionMode,
    selectedIds,
    toggleSelectionMode,
    toggleMessage,
    clearSelection,
    getSelectionIndex,
    composeText,
  } = useMessageSelection()

  const activeSession = sessions.find(s => s.session_id === activeSessionId)
  const sessionExpired = activeSession?.expired ?? false

  const fetchMessages = useCallback((sessionId: string) => {
    let cancelled = false
    sessionAPI.getMessages(sessionId)
      .then(res => {
        if (cancelled) return
        const messages = res.messages.map(m => ({
          id: crypto.randomUUID(),
          role: m.role === 'human' ? 'user' as const : 'assistant' as const,
          content: m.content,
          sources: m.sources ?? [],
          grounded: (m.sources?.length ?? 0) > 0,
        }))
        setHistory(sessionId, messages)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [setHistory])

  useEffect(() => {
    if (!activeSessionId) return
    return fetchMessages(activeSessionId)
  }, [activeSessionId, fetchMessages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history.length, stream.status])

  function handleSend(query: string, options: RetrievalOptions) {
    if (!activeSessionId || sessionExpired) return

    setLastOptions(options)
    appendMessage(activeSessionId, {
      id: crypto.randomUUID(),
      role: 'user',
      content: query,
    })

    clearSelection()
    setInputValue('')
    stream.startStream(activeSessionId, query, options)
  }

  function handleCompose() {
    const composed = composeText(history)
    if (!composed) return
    setInputValue(prev => prev ? `${prev}\n\n${composed}` : composed)
    clearSelection()
    textareaRef.current?.focus()
  }

  const handleSelect = useCallback((id: string) => {
    toggleMessage(id)
  }, [toggleMessage])

  if (!activeSessionId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
        <MessageSquare className="h-12 w-12 opacity-30" />
        <p>Select or create a session to start chatting.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ScrollArea className="flex-1">
        <div className="max-w-3xl mx-auto w-full px-4 md:px-8 py-6 flex flex-col gap-1">
          {history.length === 0 && stream.status === 'idle' && (
            <div className="flex items-center justify-center text-sm text-muted-foreground py-16 text-center">
              Start the conversation below.
            </div>
          )}

          {history.map(msg => (
            <MessageBubble
              key={msg.id}
              message={msg}
              selectionMode={selectionMode}
              selectionIndex={getSelectionIndex(msg.id)}
              onSelect={handleSelect}
            />
          ))}

          {stream.thinkingBlocks.length > 0 && (
            <ReasoningBlocks blocks={stream.thinkingBlocks} />
          )}
          <ThinkingIndicator
            status={stream.status}
            thinkingStep={stream.thinkingStep}
            thinkingDetail={stream.thinkingDetail}
            retryCount={stream.retryCount}
          />

          <StreamingMessage content={stream.partialContent} status={stream.status} />

          {stream.status === 'error' && (
            <div className="py-2 text-sm text-destructive flex items-center gap-2">
              <span>{stream.error}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const lastUser = [...history].reverse().find(m => m.role === 'user')
                  if (lastUser && activeSessionId) {
                    stream.startStream(activeSessionId, lastUser.content, lastOptions)
                  } else {
                    toast.error('Nothing to retry')
                  }
                }}
              >
                Retry
              </Button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <ComposeBar
        selectedCount={selectedIds.length}
        onCompose={handleCompose}
        onClear={clearSelection}
      />

      <MessageInput
        value={inputValue}
        onValueChange={setInputValue}
        status={stream.status}
        sessionExpired={sessionExpired}
        onSend={handleSend}
        onStop={stream.stopStream}
        selectionMode={selectionMode}
        onToggleSelectionMode={toggleSelectionMode}
        textareaRef={textareaRef}
      />
    </div>
  )
}
