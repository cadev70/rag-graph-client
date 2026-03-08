import { create } from 'zustand'
import type { SessionMeta } from '@/types'

interface SessionState {
  sessions: SessionMeta[]
  activeSessionId: string | null
  hydrate(sessions: SessionMeta[]): void
  addSession(meta: SessionMeta): void
  removeSession(sessionId: string): void
  setActive(sessionId: string | null): void
  clearAll(): void
}

export const useSessionStore = create<SessionState>()((set) => ({
  sessions: [],
  activeSessionId: null,

  hydrate(sessions: SessionMeta[]) {
    set({ sessions: [...sessions].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    ) })
  },

  addSession(meta: SessionMeta) {
    set((state) => ({
      sessions: [meta, ...state.sessions],
    }))
  },

  removeSession(sessionId: string) {
    set((state) => ({
      sessions: state.sessions.filter(s => s.session_id !== sessionId),
      activeSessionId:
        state.activeSessionId === sessionId ? null : state.activeSessionId,
    }))
  },

  setActive(sessionId: string | null) {
    set({ activeSessionId: sessionId })
  },

  clearAll() {
    set({ sessions: [], activeSessionId: null })
  },
}))
