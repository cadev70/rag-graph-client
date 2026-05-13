import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

// Helper to set up window.matchMedia mock
function mockMatchMedia(matches: boolean) {
  const listeners: Array<(e: { matches: boolean }) => void> = []
  const mql = {
    matches,
    addEventListener: vi.fn((_event: string, cb: (e: { matches: boolean }) => void) => {
      listeners.push(cb)
    }),
    removeEventListener: vi.fn((_event: string, cb: (e: { matches: boolean }) => void) => {
      const idx = listeners.indexOf(cb)
      if (idx !== -1) listeners.splice(idx, 1)
    }),
    dispatchChange(newMatches: boolean) {
      listeners.forEach((cb) => cb({ matches: newMatches }))
    },
  }
  window.matchMedia = vi.fn(() => mql) as unknown as typeof window.matchMedia
  return mql
}

describe('useIsMobile', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns true when viewport is below 768px', async () => {
    mockMatchMedia(true)
    const { useIsMobile } = await import('../useIsMobile')
    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(true)
  })

  it('returns false when viewport is 768px or above', async () => {
    mockMatchMedia(false)
    const { useIsMobile } = await import('../useIsMobile')
    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)
  })

  it('updates reactively when viewport changes', async () => {
    const mql = mockMatchMedia(false)
    const { useIsMobile } = await import('../useIsMobile')
    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)
    act(() => {
      mql.dispatchChange(true)
    })
    expect(result.current).toBe(true)
  })

  it('cleans up the event listener on unmount', async () => {
    const mql = mockMatchMedia(false)
    const { useIsMobile } = await import('../useIsMobile')
    const { unmount } = renderHook(() => useIsMobile())
    unmount()
    expect(mql.removeEventListener).toHaveBeenCalled()
  })
})
