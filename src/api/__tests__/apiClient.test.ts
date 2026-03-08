import { describe, it, expect, vi, beforeEach } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'

// We import the actual apiClient after mocking the store
vi.mock('@/stores/authStore', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({ token: 'test-jwt-token' })),
  },
}))

const BASE = 'http://localhost:8000/v1'

describe('apiClient', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('attaches Authorization header when token is present', async () => {
    let capturedHeaders: Headers | undefined

    server.use(
      http.get(`${BASE}/test`, ({ request }) => {
        capturedHeaders = request.headers
        return HttpResponse.json({ ok: true })
      }),
    )

    const { apiClient } = await import('../apiClient')
    await apiClient.get('/test')

    expect(capturedHeaders?.get('Authorization')).toBe('Bearer test-jwt-token')
  })

  it('omits Authorization header when token is null', async () => {
    const { useAuthStore } = await import('@/stores/authStore')
    vi.mocked(useAuthStore.getState).mockReturnValueOnce({ token: null } as never)

    let capturedHeaders: Headers | undefined
    server.use(
      http.get(`${BASE}/no-auth`, ({ request }) => {
        capturedHeaders = request.headers
        return HttpResponse.json({ ok: true })
      }),
    )

    const { apiClient } = await import('../apiClient')
    await apiClient.get('/no-auth')

    expect(capturedHeaders?.get('Authorization')).toBeNull()
  })

  it('throws ApiError with status and detail on non-2xx response', async () => {
    server.use(
      http.get(`${BASE}/fail`, () => {
        return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
      }),
    )

    const { apiClient } = await import('../apiClient')
    await expect(apiClient.get('/fail')).rejects.toMatchObject({
      status: 404,
      detail: 'Not found',
    })
  })

  it('throws ApiError with status 401', async () => {
    server.use(
      http.get(`${BASE}/protected`, () => {
        return HttpResponse.json({ detail: 'Unauthorized' }, { status: 401 })
      }),
    )

    const { apiClient } = await import('../apiClient')
    await expect(apiClient.get('/protected')).rejects.toMatchObject({ status: 401 })
  })

  it('throws ApiError with status 403', async () => {
    server.use(
      http.get(`${BASE}/admin`, () => {
        return HttpResponse.json({ detail: 'Forbidden' }, { status: 403 })
      }),
    )

    const { apiClient } = await import('../apiClient')
    await expect(apiClient.get('/admin')).rejects.toMatchObject({ status: 403 })
  })

  it('throws ApiError with status 400 and error code', async () => {
    server.use(
      http.post(`${BASE}/submit`, () => {
        return HttpResponse.json(
          { detail: 'Invalid format', code: 'UNSUPPORTED_FORMAT' },
          { status: 400 },
        )
      }),
    )

    const { apiClient } = await import('../apiClient')
    await expect(apiClient.post('/submit', {})).rejects.toMatchObject({
      status: 400,
      code: 'UNSUPPORTED_FORMAT',
      detail: 'Invalid format',
    })
  })

  it('resolves with typed response on 200', async () => {
    server.use(
      http.get(`${BASE}/data`, () => {
        return HttpResponse.json({ value: 42 })
      }),
    )

    const { apiClient } = await import('../apiClient')
    const result = await apiClient.get<{ value: number }>('/data')
    expect(result.value).toBe(42)
  })
})
