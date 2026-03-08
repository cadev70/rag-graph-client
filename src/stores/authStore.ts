import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { UserClaims } from '@/types'

interface AuthState {
  token: string | null
  claims: UserClaims | null
  setToken(token: string): void
  clearToken(): void
  isExpired(): boolean
}

function decodeJwtPayload(token: string): UserClaims | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(atob(parts[1]!)) as UserClaims
    return payload
  } catch {
    return null
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      claims: null,

      setToken(token: string) {
        const claims = decodeJwtPayload(token)
        set({ token, claims })
      },

      clearToken() {
        set({ token: null, claims: null })
      },

      isExpired() {
        const { claims } = get()
        if (!claims) return true
        return claims.exp * 1000 < Date.now()
      },
    }),
    {
      name: 'rag_auth',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ token: state.token, claims: state.claims }),
    },
  ),
)
