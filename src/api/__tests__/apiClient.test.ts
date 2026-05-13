import { describe, it, expect, vi, beforeEach } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'

// We import the actual apiClient after mocking the store
vi.mock('@/stores/authStore', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({ token: 'test-jwt-token', clearToken: vi.fn() })),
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

  describe('patch', () => {
    it('sends a PATCH request with no body', async () => {
      let capturedMethod: string | undefined
      let capturedBody: string | null = null

      server.use(
        http.patch(`${BASE}/items/1`, async ({ request }) => {
          capturedMethod = request.method
          capturedBody = await request.text()
          return HttpResponse.json({ ok: true })
        }),
      )

      const { apiClient } = await import('../apiClient')
      await apiClient.patch('/items/1')

      expect(capturedMethod).toBe('PATCH')
      expect(capturedBody).toBe('')
    })

    it('surfaces 403 as a typed ApiError', async () => {
      server.use(
        http.patch(`${BASE}/items/forbidden`, () => {
          return HttpResponse.json({ detail: 'Forbidden' }, { status: 403 })
        }),
      )

      const { apiClient } = await import('../apiClient')
      await expect(apiClient.patch('/items/forbidden')).rejects.toMatchObject({
        status: 403,
        detail: 'Forbidden',
      })
    })

    it('surfaces 404 as a typed ApiError', async () => {
      server.use(
        http.patch(`${BASE}/items/missing`, () => {
          return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
        }),
      )

      const { apiClient } = await import('../apiClient')
      await expect(apiClient.patch('/items/missing')).rejects.toMatchObject({
        status: 404,
        detail: 'Not found',
      })
    })
  })

  describe('getBlob', () => {
    it('returns blob, contentType, and size from Content-Length header', async () => {
      const bytes = new Uint8Array([1, 2, 3, 4])
      server.use(
        http.get(`${BASE}/files/doc`, () => {
          return new HttpResponse(bytes, {
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Length': '4',
            },
          })
        }),
      )

      const { apiClient } = await import('../apiClient')
      const result = await apiClient.getBlob('/files/doc')
      expect(result.contentType).toBe('application/pdf')
      expect(result.size).toBe(4)
      expect(result.blob.size).toBe(4)
    })

    it('falls back to blob.size when Content-Length is absent', async () => {
      const bytes = new Uint8Array([10, 20])
      server.use(
        http.get(`${BASE}/files/no-len`, () => {
          return new HttpResponse(bytes, {
            headers: { 'Content-Type': 'text/plain' },
          })
        }),
      )

      const { apiClient } = await import('../apiClient')
      const result = await apiClient.getBlob('/files/no-len')
      expect(result.size).toBe(2)
    })

    it('attaches Authorization header', async () => {
      let capturedAuth: string | null = null
      server.use(
        http.get(`${BASE}/files/auth`, ({ request }) => {
          capturedAuth = request.headers.get('Authorization')
          return new HttpResponse(new Uint8Array([0]), {
            headers: { 'Content-Type': 'application/octet-stream' },
          })
        }),
      )

      const { apiClient } = await import('../apiClient')
      await apiClient.getBlob('/files/auth')
      expect(capturedAuth).toBe('Bearer test-jwt-token')
    })

    it('throws ApiError on non-2xx response', async () => {
      server.use(
        http.get(`${BASE}/files/missing`, () => {
          return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
        }),
      )

      const { apiClient } = await import('../apiClient')
      await expect(apiClient.getBlob('/files/missing')).rejects.toMatchObject({
        status: 404,
        detail: 'Not found',
      })
    })

    it('aborts when AbortSignal is triggered', async () => {
      server.use(
        http.get(`${BASE}/files/slow`, async () => {
          await new Promise((resolve) => setTimeout(resolve, 5000))
          return new HttpResponse(new Uint8Array([0]), {
            headers: { 'Content-Type': 'application/octet-stream' },
          })
        }),
      )

      const { apiClient } = await import('../apiClient')
      const controller = new AbortController()
      const promise = apiClient.getBlob('/files/slow', controller.signal)
      controller.abort()
      await expect(promise).rejects.toThrow()
    })
  })
})
