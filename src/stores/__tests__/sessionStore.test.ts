import { describe, it, expect, beforeEach } from 'vitest'
import { act } from '@testing-library/react'
import type { SessionMeta } from '@/types'

const makeMeta = (id: string, overrides?: Partial<SessionMeta>): SessionMeta => ({
  session_id: id,
  display_name: `Chat ${id}`,
  created_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  expired: false,
  ...overrides,
})

describe('SessionStore', () => {
  let useSessionStore: typeof import('../sessionStore').useSessionStore

  beforeEach(async () => {
    const mod = await import('../sessionStore')
    useSessionStore = mod.useSessionStore
    act(() => {
      useSessionStore.getState().clearAll()
    })
  })

  it('starts with empty session list and null active session', () => {
    const state = useSessionStore.getState()
    expect(state.sessions).toHaveLength(0)
    expect(state.activeSessionId).toBeNull()
  })

  it('hydrate populates sessions sorted by created_at descending', () => {
    const older = makeMeta('old', { created_at: '2025-01-01T00:00:00.000Z' })
    const newer = makeMeta('new', { created_at: '2025-06-01T00:00:00.000Z' })
    act(() => {
      useSessionStore.getState().hydrate([older, newer])
    })
    const ids = useSessionStore.getState().sessions.map(s => s.session_id)
    expect(ids[0]).toBe('new')
    expect(ids[1]).toBe('old')
  })

  it('addSession prepends a session to the list', () => {
    act(() => {
      useSessionStore.getState().addSession(makeMeta('s1'))
    })
    expect(useSessionStore.getState().sessions).toHaveLength(1)
    expect(useSessionStore.getState().sessions[0]?.session_id).toBe('s1')
  })

  it('removeSession removes the session by id', () => {
    act(() => {
      useSessionStore.getState().addSession(makeMeta('s1'))
      useSessionStore.getState().addSession(makeMeta('s2'))
      useSessionStore.getState().removeSession('s1')
    })
    const { sessions } = useSessionStore.getState()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]?.session_id).toBe('s2')
  })

  it('setActive updates activeSessionId', () => {
    act(() => {
      useSessionStore.getState().addSession(makeMeta('s1'))
      useSessionStore.getState().setActive('s1')
    })
    expect(useSessionStore.getState().activeSessionId).toBe('s1')
  })

  it('clearAll removes all sessions and resets active', () => {
    act(() => {
      useSessionStore.getState().addSession(makeMeta('s1'))
      useSessionStore.getState().setActive('s1')
      useSessionStore.getState().clearAll()
    })
    expect(useSessionStore.getState().sessions).toHaveLength(0)
    expect(useSessionStore.getState().activeSessionId).toBeNull()
  })
})
