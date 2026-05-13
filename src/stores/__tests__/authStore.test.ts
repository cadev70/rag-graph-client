import { describe, it, expect, beforeEach } from 'vitest'
import { act } from '@testing-library/react'

// Build a fake JWT with the given payload
function makeJwt(payload: object): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = btoa(JSON.stringify(payload))
  return `${header}.${body}.fakesig`
}

describe('AuthStore', () => {
  let useAuthStore: typeof import('../authStore').useAuthStore

  beforeEach(async () => {
    // Clear sessionStorage before each test
    sessionStorage.clear()
    // Re-import to get a fresh store instance after clearing storage
    const mod = await import('../authStore')
    useAuthStore = mod.useAuthStore
    // Reset the store state
    act(() => {
      useAuthStore.getState().clearToken()
    })
  })

  it('has null token and claims initially', () => {
    const state = useAuthStore.getState()
    expect(state.token).toBeNull()
    expect(state.claims).toBeNull()
  })

  it('setToken stores the token', () => {
    const jwt = makeJwt({ sub: 'user@test.com', role: 'user', exp: 9999999999 })
    act(() => {
      useAuthStore.getState().setToken(jwt)
    })
    expect(useAuthStore.getState().token).toBe(jwt)
  })

  it('setToken decodes claims from JWT payload', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const jwt = makeJwt({ sub: 'admin@test.com', role: 'admin', exp })
    act(() => {
      useAuthStore.getState().setToken(jwt)
    })
    const { claims } = useAuthStore.getState()
    expect(claims?.sub).toBe('admin@test.com')
    expect(claims?.role).toBe('admin')
    expect(claims?.exp).toBe(exp)
  })

  it('clearToken resets token and claims to null', () => {
    const jwt = makeJwt({ sub: 'u@t.com', role: 'user', exp: 9999999999 })
    act(() => {
      useAuthStore.getState().setToken(jwt)
      useAuthStore.getState().clearToken()
    })
    expect(useAuthStore.getState().token).toBeNull()
    expect(useAuthStore.getState().claims).toBeNull()
  })

  it('isExpired returns false when exp is in the future', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const jwt = makeJwt({ sub: 'u@t.com', role: 'user', exp })
    act(() => {
      useAuthStore.getState().setToken(jwt)
    })
    expect(useAuthStore.getState().isExpired()).toBe(false)
  })

  it('isExpired returns true when exp is in the past', () => {
    const exp = Math.floor(Date.now() / 1000) - 1
    const jwt = makeJwt({ sub: 'u@t.com', role: 'user', exp })
    act(() => {
      useAuthStore.getState().setToken(jwt)
    })
    expect(useAuthStore.getState().isExpired()).toBe(true)
  })

  it('isExpired returns true when claims are null', () => {
    expect(useAuthStore.getState().isExpired()).toBe(true)
  })
})
