import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useMessageSelection } from '../useMessageSelection'
import type { Message } from '@/types'

const msg = (id: string, content = `content-${id}`): Message => ({
  id,
  role: 'user',
  content,
})

describe('useMessageSelection', () => {
  // ─── Initial state ───────────────────────────────────────────────────────

  it('starts with selection mode off and no selections', () => {
    const { result } = renderHook(() => useMessageSelection())
    expect(result.current.selectionMode).toBe(false)
    expect(result.current.selectedIds).toEqual([])
  })

  // ─── toggleSelectionMode ────────────────────────────────────────────────

  it('toggleSelectionMode turns selection mode on', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleSelectionMode() })
    expect(result.current.selectionMode).toBe(true)
  })

  it('toggleSelectionMode turns selection mode off again', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleSelectionMode() })
    act(() => { result.current.toggleSelectionMode() })
    expect(result.current.selectionMode).toBe(false)
  })

  it('toggleSelectionMode clears selections when turning off', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleSelectionMode() })
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('b') })
    expect(result.current.selectedIds).toEqual(['a', 'b'])
    act(() => { result.current.toggleSelectionMode() }) // turn off
    expect(result.current.selectedIds).toEqual([])
    expect(result.current.selectionMode).toBe(false)
  })

  // ─── toggleMessage ───────────────────────────────────────────────────────

  it('toggleMessage adds a new ID to the end of the list', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('b') })
    expect(result.current.selectedIds).toEqual(['a', 'b'])
  })

  it('toggleMessage removes an existing ID', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('a') })
    expect(result.current.selectedIds).toEqual([])
  })

  it('toggleMessage preserves relative order of remaining IDs after removal', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('b') })
    act(() => { result.current.toggleMessage('c') })
    act(() => { result.current.toggleMessage('b') }) // remove middle
    expect(result.current.selectedIds).toEqual(['a', 'c'])
  })

  // ─── clearSelection ──────────────────────────────────────────────────────

  it('clearSelection empties selectedIds without changing selectionMode', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleSelectionMode() })
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.clearSelection() })
    expect(result.current.selectedIds).toEqual([])
    expect(result.current.selectionMode).toBe(true)
  })

  // ─── getSelectionIndex ───────────────────────────────────────────────────

  it('getSelectionIndex returns 1-based position for a selected ID', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('b') })
    expect(result.current.getSelectionIndex('a')).toBe(1)
    expect(result.current.getSelectionIndex('b')).toBe(2)
  })

  it('getSelectionIndex returns undefined for an unselected ID', () => {
    const { result } = renderHook(() => useMessageSelection())
    expect(result.current.getSelectionIndex('unknown')).toBeUndefined()
  })

  it('getSelectionIndex updates positions after a removal', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('b') })
    act(() => { result.current.toggleMessage('c') })
    act(() => { result.current.toggleMessage('a') }) // remove first
    expect(result.current.getSelectionIndex('b')).toBe(1)
    expect(result.current.getSelectionIndex('c')).toBe(2)
  })

  // ─── composeText ─────────────────────────────────────────────────────────

  it('composeText returns empty string when nothing selected', () => {
    const { result } = renderHook(() => useMessageSelection())
    const composed = result.current.composeText([msg('a'), msg('b')])
    expect(composed).toBe('')
  })

  it('composeText joins selected message contents with \\n\\n separator', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('b') })
    const composed = result.current.composeText([msg('a', 'Hello'), msg('b', 'World')])
    expect(composed).toBe('Hello\n\nWorld')
  })

  it('composeText respects selection order, not message array order', () => {
    const { result } = renderHook(() => useMessageSelection())
    // Select b first, then a
    act(() => { result.current.toggleMessage('b') })
    act(() => { result.current.toggleMessage('a') })
    const composed = result.current.composeText([msg('a', 'First'), msg('b', 'Second')])
    // Should be Second\n\nFirst (b selected first)
    expect(composed).toBe('Second\n\nFirst')
  })

  it('composeText omits messages not in history', () => {
    const { result } = renderHook(() => useMessageSelection())
    act(() => { result.current.toggleMessage('a') })
    act(() => { result.current.toggleMessage('missing') })
    const composed = result.current.composeText([msg('a', 'Only')])
    expect(composed).toBe('Only')
  })
})
