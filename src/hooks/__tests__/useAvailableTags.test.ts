import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const mockTags = vi.fn()
vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: { tags: mockTags },
}))

describe('useAvailableTags', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not fetch when enabled is false', async () => {
    const { useAvailableTags } = await import('../useAvailableTags')
    renderHook(() => useAvailableTags(false))
    await new Promise(r => setTimeout(r, 20))
    expect(mockTags).not.toHaveBeenCalled()
  })

  it('fetches and returns tags when enabled is true', async () => {
    mockTags.mockResolvedValue({ tags: ['legal', 'hr'] })
    const { useAvailableTags } = await import('../useAvailableTags')
    const { result } = renderHook(() => useAvailableTags(true))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.availableTags).toEqual(['legal', 'hr'])
    expect(result.current.fetchError).toBe(false)
  })

  it('sets fetchError when the API call fails', async () => {
    mockTags.mockRejectedValue(new Error('network'))
    const { useAvailableTags } = await import('../useAvailableTags')
    const { result } = renderHook(() => useAvailableTags(true))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.fetchError).toBe(true)
    expect(result.current.availableTags).toEqual([])
  })

  it('fetches only once even if re-rendered with enabled=true', async () => {
    mockTags.mockResolvedValue({ tags: ['legal'] })
    const { useAvailableTags } = await import('../useAvailableTags')
    const { rerender } = renderHook(() => useAvailableTags(true))
    rerender()
    rerender()
    await waitFor(() => expect(mockTags).toHaveBeenCalledTimes(1))
  })
})
