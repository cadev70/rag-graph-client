import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { DocumentListResponse, DocumentListParams } from '@/types'

const mockList = vi.fn()
vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: { list: mockList },
}))

const makeResponse = (overrides: Partial<DocumentListResponse> = {}): DocumentListResponse => ({
  items: [],
  page: 1,
  page_size: 50,
  total: 0,
  ...overrides,
})

describe('useDocumentList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches on mount with default params (page=1, pageSize=50)', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    renderHook(() => useDocumentList())
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(1))
    const [params] = mockList.mock.calls[0] as [DocumentListParams]
    expect(params.page).toBe(1)
    expect(params.pageSize).toBe(50)
  })

  it('returns docs, total, page, and error from the API response', async () => {
    const doc = { doc_id: 'd1', filename: 'a.pdf', format: 'pdf', storage_path: '/a', ingested_at: '2026-01-01T00:00:00Z', chunk_count: 1, tags: [] }
    mockList.mockResolvedValue(makeResponse({ items: [doc], total: 1 }))
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.docs).toEqual([doc])
    expect(result.current.total).toBe(1)
    expect(result.current.error).toBeNull()
  })

  it('setFilter merges patch, resets page to 1, and re-fetches', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))

    // Navigate to page 2
    act(() => { result.current.goToPage(2) })
    await waitFor(() => expect(result.current.page).toBe(2))
    await waitFor(() => expect(result.current.loading).toBe(false))

    // Apply a format filter — should reset to page 1 and re-fetch
    act(() => { result.current.setFilter({ format: 'pdf' }) })
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.page).toBe(1)
    expect(result.current.filter.format).toBe('pdf')
    const lastCall = mockList.mock.calls[mockList.mock.calls.length - 1][0] as DocumentListParams
    expect(lastCall.format).toBe('pdf')
    expect(lastCall.page).toBe(1)
  })

  it('clearFilters restores DEFAULT_FILTER and resets page to 1', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => { result.current.setFilter({ format: 'pdf' }) })
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => { result.current.goToPage(3) })
    await waitFor(() => expect(result.current.page).toBe(3))
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => { result.current.clearFilters() })
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.page).toBe(1)
    expect(result.current.filter.format).toBe('')
    expect(result.current.filter.filename).toBe('')
    expect(result.current.filter.tags).toEqual([])
    expect(result.current.filter.tagMode).toBe('any')
  })

  it('goToPage fetches the specified page', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => { result.current.goToPage(3) })
    await waitFor(() => expect(result.current.loading).toBe(false))

    const lastCall = mockList.mock.calls[mockList.mock.calls.length - 1][0] as DocumentListParams
    expect(lastCall.page).toBe(3)
  })

  it('debounces filename changes by 300ms before fetching', async () => {
    vi.useFakeTimers()
    try {
      mockList.mockResolvedValue(makeResponse())
      const { useDocumentList } = await import('../useDocumentList')
      const { result } = renderHook(() => useDocumentList())

      // Initial fetch fires immediately (pendingFilename starts as '' → debounce fires immediately too)
      await act(async () => { vi.advanceTimersByTime(300) })
      await act(async () => { await Promise.resolve() })
      const callsAfterMount = mockList.mock.calls.length

      // Type a filename → starts debounce timer
      act(() => { result.current.setFilter({ filename: 'test' }) })

      // At 0ms: no extra fetch
      expect(mockList.mock.calls.length).toBe(callsAfterMount)

      // At 299ms: still no extra fetch
      act(() => { vi.advanceTimersByTime(299) })
      expect(mockList.mock.calls.length).toBe(callsAfterMount)

      // At 300ms: debounce fires, fetch happens
      await act(async () => { vi.advanceTimersByTime(1) })
      await act(async () => { await Promise.resolve() })
      expect(mockList.mock.calls.length).toBeGreaterThan(callsAfterMount)
    } finally {
      vi.useRealTimers()
    }
  })

  it('passes multiple tags and tag_mode in query params', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => { result.current.setFilter({ tags: ['a', 'b'], tagMode: 'all' }) })
    await waitFor(() => expect(result.current.loading).toBe(false))

    const lastCall = mockList.mock.calls[mockList.mock.calls.length - 1][0] as DocumentListParams
    expect(lastCall.tags).toEqual(['a', 'b'])
    expect(lastCall.tagMode).toBe('all')
  })

  it('omits tags and tag_mode when tags array is empty', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    renderHook(() => useDocumentList())
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(1))

    const [params] = mockList.mock.calls[0] as [DocumentListParams]
    expect(params.tags).toBeUndefined()
    expect(params.tagMode).toBeUndefined()
  })

  it('passes date range params correctly', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => {
      result.current.setFilter({
        ingestedAfter: '2026-01-01T00:00:00Z',
        ingestedBefore: '2026-12-31T23:59:59Z',
      })
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    const lastCall = mockList.mock.calls[mockList.mock.calls.length - 1][0] as DocumentListParams
    expect(lastCall.ingestedAfter).toBe('2026-01-01T00:00:00Z')
    expect(lastCall.ingestedBefore).toBe('2026-12-31T23:59:59Z')
  })

  it('sets error string when fetch fails', async () => {
    mockList.mockRejectedValue({ status: 500, code: null, detail: 'Server error' })
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Server error')
  })

  it('aborts fetch on unmount', async () => {
    vi.useFakeTimers()
    try {
      let capturedSignal: AbortSignal | undefined
      mockList.mockImplementation((_params: DocumentListParams, signal: AbortSignal) => {
        capturedSignal = signal
        return new Promise(() => {}) // never resolves
      })
      const { useDocumentList } = await import('../useDocumentList')
      const { unmount } = renderHook(() => useDocumentList())

      // Advance timers so the debounce fires and the fetch starts
      await act(async () => { vi.advanceTimersByTime(300) })
      await act(async () => { await Promise.resolve() })

      expect(capturedSignal?.aborted).toBe(false)
      unmount()
      expect(capturedSignal?.aborted).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('refresh re-fetches without changing filter or page', async () => {
    mockList.mockResolvedValue(makeResponse())
    const { useDocumentList } = await import('../useDocumentList')
    const { result } = renderHook(() => useDocumentList())
    await waitFor(() => expect(result.current.loading).toBe(false))
    const callsBeforeRefresh = mockList.mock.calls.length

    act(() => { result.current.refresh() })
    await waitFor(() => expect(mockList.mock.calls.length).toBeGreaterThan(callsBeforeRefresh))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.page).toBe(1)
    expect(result.current.filter.format).toBe('')
  })
})
