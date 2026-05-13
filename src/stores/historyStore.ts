import { create } from 'zustand'
import type { Message } from '@/types'

interface HistoryState {
  histories: Record<string, Message[]>
  setHistory(sessionId: string, messages: Message[]): void
  appendMessage(sessionId: string, message: Message): void
  getHistory(sessionId: string): Message[]
  clearHistory(sessionId: string): void
  clearAll(): void
}

export const useHistoryStore = create<HistoryState>()((set, get) => ({
  histories: {},

  setHistory(sessionId: string, messages: Message[]) {
    set((state) => ({ histories: { ...state.histories, [sessionId]: messages } }))
  },

  appendMessage(sessionId: string, message: Message) {
    set((state) => {
      const existing = state.histories[sessionId] ?? []
      return { histories: { ...state.histories, [sessionId]: [...existing, message] } }
    })
  },

  getHistory(sessionId: string): Message[] {
    return get().histories[sessionId] ?? []
  },

  clearHistory(sessionId: string) {
    set((state) => {
      const { [sessionId]: _removed, ...rest } = state.histories
      return { histories: rest }
    })
  },

  clearAll() {
    set({ histories: {} })
  },
}))
