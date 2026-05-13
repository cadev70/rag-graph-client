import { fetchEventSource } from '@microsoft/fetch-event-source'
import { useAuthStore } from '@/stores/authStore'
import { handle401, handleTokenRefresh } from '@/api/authInterceptor'
import type { ChatRequest, AgentResponse, ThinkingEvent, ThoughtTokenEvent, TokenEvent, DoneEvent, ErrorEvent } from '@/types'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/v1'

export interface SSEStreamCallbacks {
  onThinking:     (event: ThinkingEvent) => void
  onThoughtToken: (event: ThoughtTokenEvent) => void
  onToken:        (event: TokenEvent) => void
  onDone:         (event: DoneEvent) => void
  onError:        (event: ErrorEvent) => void
}

export const agentAPI = {
  async invoke(req: ChatRequest): Promise<AgentResponse> {
    const token = useAuthStore.getState().token
    const res = await fetch(`${BASE_URL}/agent/invoke`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(req),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { detail?: string; code?: string }
      if (res.status === 401) handle401()
      throw { status: res.status, code: body.code ?? null, detail: body.detail ?? res.statusText }
    }
    handleTokenRefresh(res)
    return res.json() as Promise<AgentResponse>
  },

  async stream(
    req: ChatRequest,
    callbacks: SSEStreamCallbacks,
    signal: AbortSignal,
  ): Promise<void> {
    const token = useAuthStore.getState().token

    const timeoutSignal = AbortSignal.timeout(5 * 60 * 1000) // 5 min — local LLMs can be slow
    const combinedSignal = AbortSignal.any([signal, timeoutSignal])

    await fetchEventSource(`${BASE_URL}/agent/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(req),
      signal: combinedSignal,
      openWhenHidden: true,

      async onopen(res) {
        handleTokenRefresh(res)
        if (!res.ok) {
          if (res.status === 401) handle401()
          throw { status: res.status, code: null, detail: res.statusText }
        }
      },

      onmessage(ev) {
        if (!ev.data) return
        try {
          const parsed = JSON.parse(ev.data) as Record<string, unknown>
          // Route by SSE event name first; fall back to a "type" field in the payload
          const eventType = ev.event || (parsed['type'] as string)
          switch (eventType) {
            case 'thinking':     callbacks.onThinking(parsed as unknown as ThinkingEvent);         break
            case 'thought_token': callbacks.onThoughtToken(parsed as unknown as ThoughtTokenEvent); break
            case 'token':        callbacks.onToken(parsed as unknown as TokenEvent);               break
            case 'done':         callbacks.onDone(parsed as unknown as DoneEvent);                 break
            case 'error':        callbacks.onError(parsed as unknown as ErrorEvent);               break
          }
        } catch {
          // Ignore unparseable messages
        }
      },

      // Always throw to disable library auto-retry; useSSEStream owns reconnection
      onerror(err) {
        throw err
      },
    })
  },
}
