import { useAuthStore } from '@/stores/authStore'
import { handle401, handleTokenRefresh } from '@/api/authInterceptor'
import type { ApiError } from '@/types'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/v1'

async function parseError(res: Response): Promise<ApiError> {
  let body: { detail?: string; code?: string } = {}
  try {
    body = await res.json()
  } catch {
    // ignore parse errors
  }
  const err: ApiError = {
    status: res.status,
    code: body.code ?? null,
    detail: body.detail ?? res.statusText,
  }
  return err
}

function authHeaders(): Record<string, string> {
  const token = useAuthStore.getState().token
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      ...authHeaders(),
      ...(init.headers as Record<string, string>),
    },
  })
  if (!res.ok) {
    const err = await parseError(res)
    if (res.status === 401) handle401()
    throw err
  }
  handleTokenRefresh(res)
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const apiClient = {
  get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return request<T>(path, { method: 'GET', signal })
  },

  async getBlob(path: string, signal?: AbortSignal): Promise<{ blob: Blob; contentType: string; size: number }> {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'GET',
      headers: authHeaders(),
      signal,
    })
    if (!res.ok) {
      const err = await parseError(res)
      if (res.status === 401) handle401()
      throw err
    }
    handleTokenRefresh(res)
    const blob = await res.blob()
    const contentType = res.headers.get('Content-Type') ?? 'application/octet-stream'
    const contentLength = res.headers.get('Content-Length')
    const size = contentLength !== null ? parseInt(contentLength, 10) : blob.size
    return { blob, contentType, size }
  },

  post<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  },

  postForm<T>(path: string, form: FormData): Promise<T> {
    return request<T>(path, { method: 'POST', body: form })
  },

  delete(path: string): Promise<void> {
    return request<void>(path, { method: 'DELETE' })
  },

  put<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  },

  putForm<T>(path: string, form: FormData): Promise<T> {
    return request<T>(path, { method: 'PUT', body: form })
  },

  patch<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'PATCH' })
  },
}
