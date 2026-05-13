import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { SSEStreamCallbacks } from '@/api/agentAPI'

// Mock agentAPI.stream to give us control over SSE event emission
const mockStream = vi.fn()
vi.mock('@/api/agentAPI', () => ({
  agentAPI: { stream: mockStream },
}))

vi.mock('@/stores/authStore', () => ({
  useAuthStore: vi.fn(() => ({ token: 'tok' })),
}))

vi.mock('@/stores/historyStore', () => ({
  useHistoryStore: {
    getState: vi.fn(() => ({ appendMessage: vi.fn() })),
  },
}))

describe('useSSEStream', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('starts in idle state', async () => {
    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())
    expect(result.current.status).toBe('idle')
    expect(result.current.partialContent).toBe('')
    expect(result.current.error).toBeNull()
  })

  it('transitions idle → thinking → streaming → done', async () => {
    let capturedCallbacks: SSEStreamCallbacks | undefined

    mockStream.mockImplementation(
      async (_req: unknown, callbacks: SSEStreamCallbacks, _signal: AbortSignal) => {
        capturedCallbacks = callbacks
      },
    )

    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => {
      result.current.startStream('sess-1', 'hello')
    })

    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())

    act(() => {
      capturedCallbacks?.onThinking({ type: 'thinking', step: 'retrieving', detail: 'Searching docs' })
    })
    expect(result.current.status).toBe('thinking')
    expect(result.current.thinkingStep).toBe('retrieving')
    expect(result.current.thinkingDetail).toBe('Searching docs')

    act(() => {
      capturedCallbacks?.onToken({ type: 'token', token: 'Hello' })
    })
    await waitFor(() => expect(result.current.status).toBe('streaming'))

    act(() => {
      capturedCallbacks?.onDone({
        type: 'done',
        answer: 'Hello world',
        grounded: true,
        sources: [],
      })
    })
    await waitFor(() => expect(result.current.status).toBe('done'))
    expect(result.current.thinkingStep).toBeNull()
    expect(result.current.thinkingDetail).toBeNull()
  })

  it('updates thinkingStep on consecutive thinking events without de-duplication', async () => {
    let capturedCallbacks: SSEStreamCallbacks | undefined

    mockStream.mockImplementation(
      async (_req: unknown, callbacks: SSEStreamCallbacks, _signal: AbortSignal) => {
        capturedCallbacks = callbacks
      },
    )

    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => {
      result.current.startStream('sess-1', 'hello')
    })

    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())

    act(() => {
      capturedCallbacks?.onThinking({ type: 'thinking', step: 'reasoning', detail: 'Deciding next action' })
    })
    expect(result.current.thinkingStep).toBe('reasoning')
    expect(result.current.thinkingDetail).toBe('Deciding next action')

    // Second thinking event with a different step — should replace, not deduplicate
    act(() => {
      capturedCallbacks?.onThinking({ type: 'thinking', step: 'retrieving', detail: 'Searching docs' })
    })
    expect(result.current.thinkingStep).toBe('retrieving')
    expect(result.current.thinkingDetail).toBe('Searching docs')

    // Third thinking event with the same step as first — still updates
    act(() => {
      capturedCallbacks?.onThinking({ type: 'thinking', step: 'reasoning', detail: 'Deciding again' })
    })
    expect(result.current.thinkingStep).toBe('reasoning')
    expect(result.current.thinkingDetail).toBe('Deciding again')
  })

  it('stopStream aborts and preserves partialContent', async () => {
    let capturedCallbacks: SSEStreamCallbacks | undefined

    mockStream.mockImplementation(
      async (_req: unknown, callbacks: SSEStreamCallbacks, _signal: AbortSignal) => {
        capturedCallbacks = callbacks
        // simulate hanging stream
        await new Promise(() => { /* never resolves */ })
      },
    )

    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => {
      result.current.startStream('sess-1', 'hello')
    })

    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())

    act(() => {
      capturedCallbacks?.onToken({ type: 'token', token: 'partial' })
    })
    await waitFor(() => expect(result.current.status).toBe('streaming'))

    act(() => {
      result.current.stopStream()
    })

    expect(result.current.status).toBe('idle')
    expect(result.current.partialContent).toBe('partial')
  })

  it('doneCommitted guard discards second done event', async () => {
    let capturedCallbacks: SSEStreamCallbacks | undefined

    mockStream.mockImplementation(
      async (_req: unknown, callbacks: SSEStreamCallbacks) => {
        capturedCallbacks = callbacks
      },
    )

    const { useHistoryStore } = await import('@/stores/historyStore')
    const appendMessage = vi.fn()
    vi.mocked(useHistoryStore.getState).mockReturnValue({ appendMessage } as never)

    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => { result.current.startStream('sess-1', 'hello') })
    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())

    // First done — should commit
    act(() => {
      capturedCallbacks?.onDone({ type: 'done', answer: 'A', grounded: false, sources: [] })
    })
    await waitFor(() => expect(result.current.status).toBe('done'))

    // Second done (retry scenario) — should be discarded
    act(() => {
      capturedCallbacks?.onDone({ type: 'done', answer: 'A2', grounded: false, sources: [] })
    })

    expect(appendMessage).toHaveBeenCalledTimes(1)
  })

  it('retries up to 3 times on connection error, then sets status error', async () => {
    vi.useFakeTimers()
    mockStream.mockRejectedValue(new Error('network error'))

    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => { result.current.startStream('sess-1', 'hello') })

    // Advance through all retry delays (1s, 2s, 3s)
    await act(async () => { await vi.runAllTimersAsync() })

    vi.useRealTimers()

    expect(result.current.status).toBe('error')
    expect(mockStream).toHaveBeenCalledTimes(4) // initial + 3 retries
  })

  it('includes top_k and tags in ChatRequest when options are provided', async () => {
    mockStream.mockImplementation(async () => { /* hang */ await new Promise(() => {}) })
    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => {
      result.current.startStream('sess-1', 'hello', { topK: 5, tags: ['legal', 'hr'] })
    })

    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())
    const [req] = mockStream.mock.calls[0] as [Record<string, unknown>]
    expect(req.top_k).toBe(5)
    expect(req.tags).toEqual(['legal', 'hr'])
  })

  it('omits top_k and tags from ChatRequest when options are empty', async () => {
    mockStream.mockImplementation(async () => { await new Promise(() => {}) })
    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => {
      result.current.startStream('sess-1', 'hello', {})
    })

    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())
    const [req] = mockStream.mock.calls[0] as [Record<string, unknown>]
    expect(req).not.toHaveProperty('top_k')
    expect(req).not.toHaveProperty('tags')
  })

  it('omits top_k when options are undefined', async () => {
    mockStream.mockImplementation(async () => { await new Promise(() => {}) })
    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    act(() => {
      result.current.startStream('sess-1', 'hello')
    })

    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())
    const [req] = mockStream.mock.calls[0] as [Record<string, unknown>]
    expect(req).not.toHaveProperty('top_k')
    expect(req).not.toHaveProperty('tags')
  })

  it('resets doneCommitted on new startStream call', async () => {
    let capturedCallbacks: SSEStreamCallbacks | undefined

    mockStream.mockImplementation(
      async (_req: unknown, callbacks: SSEStreamCallbacks) => {
        capturedCallbacks = callbacks
      },
    )

    const { useHistoryStore } = await import('@/stores/historyStore')
    const appendMessage = vi.fn()
    vi.mocked(useHistoryStore.getState).mockReturnValue({ appendMessage } as never)

    const { useSSEStream } = await import('../useSSEStream')
    const { result } = renderHook(() => useSSEStream())

    // First turn
    act(() => { result.current.startStream('sess-1', 'q1') })
    await waitFor(() => expect(mockStream).toHaveBeenCalledOnce())
    act(() => { capturedCallbacks?.onDone({ type: 'done', answer: 'A', grounded: false, sources: [] }) })
    await waitFor(() => expect(result.current.status).toBe('done'))

    // Second turn — doneCommitted should be reset
    act(() => { result.current.startStream('sess-1', 'q2') })
    await waitFor(() => expect(mockStream).toHaveBeenCalledTimes(2))
    act(() => { capturedCallbacks?.onDone({ type: 'done', answer: 'B', grounded: false, sources: [] }) })
    await waitFor(() => expect(result.current.status).toBe('done'))

    expect(appendMessage).toHaveBeenCalledTimes(2)
  })
})
