import { useCallback, useRef, useState } from 'react'
import { agentAPI } from '@/api/agentAPI'
import { handle401 } from '@/api/authInterceptor'
import { useHistoryStore } from '@/stores/historyStore'
import type { DoneEvent, RetrievalOptions, StreamStatus } from '@/types'

const MAX_RETRIES = 3
const RETRY_DELAY_MS = 1000

interface SSEStreamState {
  status: StreamStatus
  thinkingDetail: string | null
  partialContent: string
  retryCount: number
  error: string | null
}

interface UseSSEStreamResult extends SSEStreamState {
  startStream(sessionId: string, query: string, options?: RetrievalOptions): void
  stopStream(): void
}

export function useSSEStream(): UseSSEStreamResult {
  const [state, setState] = useState<SSEStreamState>({
    status: 'idle',
    thinkingDetail: null,
    partialContent: '',
    retryCount: 0,
    error: null,
  })

  // Refs to avoid stale closures
  const abortRef = useRef<AbortController | null>(null)
  const optionsRef = useRef<RetrievalOptions | undefined>(undefined)
  const tokenBufferRef = useRef<string>('')
  const rafRef = useRef<number | null>(null)
  const doneCommittedRef = useRef(false)
  const partialContentRef = useRef('') // mirrors state for stopStream

  const flushTokens = useCallback(() => {
    setState(prev => ({ ...prev, partialContent: tokenBufferRef.current }))
    partialContentRef.current = tokenBufferRef.current
    rafRef.current = null
  }, [])

  const startStream = useCallback((sessionId: string, query: string, options?: RetrievalOptions) => {
    // Abort any active stream
    abortRef.current?.abort()
    if (rafRef.current) cancelAnimationFrame(rafRef.current)

    // Reset for new turn
    tokenBufferRef.current = ''
    doneCommittedRef.current = false
    partialContentRef.current = ''
    optionsRef.current = options

    const controller = new AbortController()
    abortRef.current = controller

    setState({
      status: 'thinking',
      thinkingDetail: null,
      partialContent: '',
      retryCount: 0,
      error: null,
    })

    async function run(attempt: number): Promise<void> {
      try {
        const opts = optionsRef.current
        await agentAPI.stream(
          {
            session_id: sessionId,
            query,
            ...(opts?.topK != null && opts.topK >= 1 ? { top_k: opts.topK } : {}),
            ...(opts?.tags?.length ? { tags: opts.tags } : {}),
          },
          {
            onThinking(ev) {
              setState(prev => ({ ...prev, status: 'thinking', thinkingDetail: ev.detail }))
            },

            onToken(ev) {
              tokenBufferRef.current += ev.token
              if (!rafRef.current) {
                rafRef.current = requestAnimationFrame(flushTokens)
              }
              setState(prev =>
                prev.status !== 'streaming' ? { ...prev, status: 'streaming' } : prev,
              )
            },

            onDone(ev: DoneEvent) {
              if (doneCommittedRef.current) return // idempotency guard
              doneCommittedRef.current = true

              const message = {
                id: crypto.randomUUID(),
                role: 'assistant' as const,
                content: ev.answer || tokenBufferRef.current,
                grounded: ev.grounded,
                sources: ev.sources,
                ...(ev.status === 'awaiting_confirmation' && ev.content
                  ? { awaitingContent: ev.content }
                  : {}),
              }
              useHistoryStore.getState().appendMessage(sessionId, message)

              if (rafRef.current) cancelAnimationFrame(rafRef.current)
              tokenBufferRef.current = ''
              partialContentRef.current = ''

              setState({
                status: 'done',
                thinkingDetail: null,
                partialContent: '',
                retryCount: attempt,
                error: null,
              })
            },

            onError(ev) {
              setState(prev => ({
                ...prev,
                status: 'error',
                error: ev.detail,
              }))
            },
          },
          controller.signal,
        )
      } catch (err: unknown) {
        if (controller.signal.aborted) return

        // 401 → auth redirect (no retry)
        if (typeof err === 'object' && err !== null && 'status' in err && (err as { status: number }).status === 401) {
          handle401()
          return
        }

        if (attempt < MAX_RETRIES) {
          setState(prev => ({ ...prev, status: 'retrying', retryCount: attempt + 1 }))
          await new Promise(r => setTimeout(r, RETRY_DELAY_MS * (attempt + 1)))
          if (!controller.signal.aborted) await run(attempt + 1)
        } else {
          setState(prev => ({
            ...prev,
            status: 'error',
            error: 'Connection failed after multiple attempts. Please retry.',
          }))
        }
      }
    }

    void run(0)
  }, [flushTokens])

  const stopStream = useCallback(() => {
    abortRef.current?.abort()
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    // Read directly from tokenBufferRef — rAF may not have flushed yet
    setState(prev => ({
      ...prev,
      status: 'idle',
      partialContent: tokenBufferRef.current,
    }))
  }, [])

  return { ...state, startStream, stopStream }
}
