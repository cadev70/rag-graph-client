import { useCallback, useRef, useState } from 'react'
import { agentAPI } from '@/api/agentAPI'
import { handle401 } from '@/api/authInterceptor'
import { useHistoryStore } from '@/stores/historyStore'
import type { DoneEvent, RetrievalOptions, StreamStatus, ThinkingBlock } from '@/types'

const MAX_RETRIES = 3
const RETRY_DELAY_MS = 1000

interface SSEStreamState {
  status: StreamStatus
  thinkingStep: string | null
  thinkingDetail: string | null
  thinkingBlocks: ThinkingBlock[]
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
    thinkingStep: null,
    thinkingDetail: null,
    thinkingBlocks: [],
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
  const thinkingBlocksRef = useRef<ThinkingBlock[]>([])
  const thoughtBufferRef = useRef<string>('')  // accumulated content for current block between rAF flushes
  const thoughtRafRef = useRef<number | null>(null)

  const flushTokens = useCallback(() => {
    setState(prev => ({ ...prev, partialContent: tokenBufferRef.current }))
    partialContentRef.current = tokenBufferRef.current
    rafRef.current = null
  }, [])

  const flushThoughtTokens = useCallback(() => {
    const blocks = thinkingBlocksRef.current
    if (blocks.length === 0) return
    const updated = [...blocks]
    updated[updated.length - 1] = { ...updated[updated.length - 1], content: thoughtBufferRef.current }
    thinkingBlocksRef.current = updated
    setState(prev => ({ ...prev, thinkingBlocks: updated }))
    thoughtRafRef.current = null
  }, [])

  const startStream = useCallback((sessionId: string, query: string, options?: RetrievalOptions) => {
    // Abort any active stream
    abortRef.current?.abort()
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    if (thoughtRafRef.current) cancelAnimationFrame(thoughtRafRef.current)

    // Reset for new turn
    tokenBufferRef.current = ''
    doneCommittedRef.current = false
    partialContentRef.current = ''
    thinkingBlocksRef.current = []
    thoughtBufferRef.current = ''
    optionsRef.current = options

    const controller = new AbortController()
    abortRef.current = controller

    setState({
      status: 'thinking',
      thinkingStep: null,
      thinkingDetail: null,
      thinkingBlocks: [],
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
              // Flush any pending thought tokens into the previous block before starting a new one
              if (thoughtRafRef.current) {
                cancelAnimationFrame(thoughtRafRef.current)
                thoughtRafRef.current = null
                const blocks = thinkingBlocksRef.current
                if (blocks.length > 0) {
                  const updated = [...blocks]
                  updated[updated.length - 1] = { ...updated[updated.length - 1], content: thoughtBufferRef.current }
                  thinkingBlocksRef.current = updated
                }
              }
              thoughtBufferRef.current = ''
              thinkingBlocksRef.current = [...thinkingBlocksRef.current, { step: ev.step, detail: ev.detail, content: '' }]
              setState(prev => ({
                ...prev,
                status: 'thinking',
                thinkingStep: ev.step,
                thinkingDetail: ev.detail,
                thinkingBlocks: thinkingBlocksRef.current,
              }))
            },

            onThoughtToken(ev) {
              // If tokens arrive before any thinking event, create a default block
              if (thinkingBlocksRef.current.length === 0) {
                thinkingBlocksRef.current = [{ step: 'reasoning', detail: '', content: '' }]
              }
              thoughtBufferRef.current += ev.content
              if (!thoughtRafRef.current) {
                thoughtRafRef.current = requestAnimationFrame(flushThoughtTokens)
              }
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

              // Flush any unflushed thought tokens into the last block before committing
              if (thoughtRafRef.current) {
                cancelAnimationFrame(thoughtRafRef.current)
                thoughtRafRef.current = null
                const blocks = thinkingBlocksRef.current
                if (blocks.length > 0) {
                  const updated = [...blocks]
                  updated[updated.length - 1] = { ...updated[updated.length - 1], content: thoughtBufferRef.current }
                  thinkingBlocksRef.current = updated
                }
              }

              const committedBlocks = thinkingBlocksRef.current
              const message = {
                id: crypto.randomUUID(),
                role: 'assistant' as const,
                content: ev.answer || tokenBufferRef.current,
                grounded: ev.grounded,
                sources: ev.sources,
                ...(committedBlocks.length > 0 ? { thinkingBlocks: committedBlocks } : {}),
                ...(ev.status === 'awaiting_confirmation' && ev.content
                  ? { awaitingContent: ev.content }
                  : {}),
              }
              useHistoryStore.getState().appendMessage(sessionId, message)

              if (rafRef.current) cancelAnimationFrame(rafRef.current)
              if (thoughtRafRef.current) cancelAnimationFrame(thoughtRafRef.current)
              tokenBufferRef.current = ''
              partialContentRef.current = ''
              thinkingBlocksRef.current = []
              thoughtBufferRef.current = ''

              setState({
                status: 'done',
                thinkingStep: null,
                thinkingDetail: null,
                thinkingBlocks: [],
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
  }, [flushTokens, flushThoughtTokens])

  const stopStream = useCallback(() => {
    abortRef.current?.abort()
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (thoughtRafRef.current) {
      cancelAnimationFrame(thoughtRafRef.current)
      thoughtRafRef.current = null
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
