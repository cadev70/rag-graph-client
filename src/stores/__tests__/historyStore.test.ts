import { describe, it, expect, beforeEach } from 'vitest'
import { act } from '@testing-library/react'
import type { Message } from '@/types'

const makeMsg = (role: 'user' | 'assistant', content: string): Message => ({
  id: crypto.randomUUID(),
  role,
  content,
  timestamp: new Date().toISOString(),
})

describe('HistoryStore', () => {
  let useHistoryStore: typeof import('../historyStore').useHistoryStore

  beforeEach(async () => {
    const mod = await import('../historyStore')
    useHistoryStore = mod.useHistoryStore
    act(() => {
      useHistoryStore.getState().clearAll()
    })
  })

  it('getHistory returns empty array for unknown session', () => {
    expect(useHistoryStore.getState().getHistory('unknown')).toEqual([])
  })

  it('setHistory replaces history for a session', () => {
    const msgs = [makeMsg('user', 'Hello'), makeMsg('assistant', 'Hi')]
    act(() => {
      useHistoryStore.getState().setHistory('sess-1', msgs)
    })
    expect(useHistoryStore.getState().getHistory('sess-1')).toHaveLength(2)
    expect(useHistoryStore.getState().getHistory('sess-1')[0]?.content).toBe('Hello')
  })

  it('setHistory does not affect other sessions', () => {
    act(() => {
      useHistoryStore.getState().setHistory('sess-1', [makeMsg('user', 'A')])
      useHistoryStore.getState().setHistory('sess-2', [makeMsg('user', 'B')])
    })
    expect(useHistoryStore.getState().getHistory('sess-1')).toHaveLength(1)
    expect(useHistoryStore.getState().getHistory('sess-2')).toHaveLength(1)
  })

  it('appendMessage adds a message to the correct session', () => {
    const msg = makeMsg('user', 'Hello')
    act(() => {
      useHistoryStore.getState().appendMessage('sess-1', msg)
    })
    expect(useHistoryStore.getState().getHistory('sess-1')).toHaveLength(1)
    expect(useHistoryStore.getState().getHistory('sess-1')[0]?.content).toBe('Hello')
  })

  it('appendMessage preserves message order', () => {
    act(() => {
      useHistoryStore.getState().appendMessage('sess-1', makeMsg('user', 'first'))
      useHistoryStore.getState().appendMessage('sess-1', makeMsg('assistant', 'second'))
    })
    const history = useHistoryStore.getState().getHistory('sess-1')
    expect(history[0]?.content).toBe('first')
    expect(history[1]?.content).toBe('second')
  })

  it('clearHistory removes only the target session', () => {
    act(() => {
      useHistoryStore.getState().appendMessage('sess-1', makeMsg('user', 'A'))
      useHistoryStore.getState().appendMessage('sess-2', makeMsg('user', 'B'))
      useHistoryStore.getState().clearHistory('sess-1')
    })
    expect(useHistoryStore.getState().getHistory('sess-1')).toHaveLength(0)
    expect(useHistoryStore.getState().getHistory('sess-2')).toHaveLength(1)
  })

  it('clearAll removes all sessions', () => {
    act(() => {
      useHistoryStore.getState().appendMessage('sess-1', makeMsg('user', 'A'))
      useHistoryStore.getState().appendMessage('sess-2', makeMsg('user', 'B'))
      useHistoryStore.getState().clearAll()
    })
    expect(useHistoryStore.getState().getHistory('sess-1')).toHaveLength(0)
    expect(useHistoryStore.getState().getHistory('sess-2')).toHaveLength(0)
  })
})
