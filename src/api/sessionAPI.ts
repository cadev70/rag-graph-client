import { apiClient } from './apiClient'
import type { SessionListResponse, SessionMessagesResponse, SessionResponse } from '@/types'

export const sessionAPI = {
  create(): Promise<SessionResponse> {
    return apiClient.post<SessionResponse>('/sessions', {})
  },

  list(userEmail?: string): Promise<SessionListResponse> {
    const params = userEmail ? `?user_email=${encodeURIComponent(userEmail)}` : ''
    return apiClient.get<SessionListResponse>(`/sessions${params}`)
  },

  get(sessionId: string): Promise<SessionResponse> {
    return apiClient.get<SessionResponse>(`/sessions/${sessionId}`)
  },

  getMessages(sessionId: string): Promise<SessionMessagesResponse> {
    return apiClient.get<SessionMessagesResponse>(`/sessions/${sessionId}/messages`)
  },

  delete(sessionId: string): Promise<void> {
    return apiClient.delete(`/sessions/${sessionId}`)
  },
}
