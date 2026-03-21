import { describe, it, expect, vi, beforeEach } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({ token: 'test-jwt-token' })),
  },
}))

const BASE = 'http://localhost:8000/v1'

describe('documentsAPI.updateTags', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('encodes multiple tags as repeated query parameters', async () => {
    let capturedUrl: string | undefined

    server.use(
      http.patch(`${BASE}/documents/:docId`, ({ request }) => {
        capturedUrl = request.url
        return HttpResponse.json({ doc_id: 'doc-1', filename: 'file.md', tags: ['a', 'b'] })
      }),
    )

    const { documentsAPI } = await import('../documentsAPI')
    await documentsAPI.updateTags('doc-1', ['a', 'b'])

    const url = new URL(capturedUrl!)
    expect(url.searchParams.getAll('tags')).toEqual(['a', 'b'])
  })

  it('encodes a single tag as a single query parameter', async () => {
    let capturedUrl: string | undefined

    server.use(
      http.patch(`${BASE}/documents/:docId`, ({ request }) => {
        capturedUrl = request.url
        return HttpResponse.json({ doc_id: 'doc-1', filename: 'file.md', tags: ['only'] })
      }),
    )

    const { documentsAPI } = await import('../documentsAPI')
    await documentsAPI.updateTags('doc-1', ['only'])

    const url = new URL(capturedUrl!)
    expect(url.searchParams.getAll('tags')).toEqual(['only'])
  })

  it('sends no tags query parameters when tag list is empty', async () => {
    let capturedUrl: string | undefined

    server.use(
      http.patch(`${BASE}/documents/:docId`, ({ request }) => {
        capturedUrl = request.url
        return HttpResponse.json({ doc_id: 'doc-1', filename: 'file.md', tags: [] })
      }),
    )

    const { documentsAPI } = await import('../documentsAPI')
    await documentsAPI.updateTags('doc-1', [])

    const url = new URL(capturedUrl!)
    expect(url.searchParams.getAll('tags')).toEqual([])
  })

  it('returns TagUpdateResponse on success', async () => {
    server.use(
      http.patch(`${BASE}/documents/:docId`, () => {
        return HttpResponse.json({ doc_id: 'doc-1', filename: 'file.md', tags: ['a', 'b'] })
      }),
    )

    const { documentsAPI } = await import('../documentsAPI')
    const result = await documentsAPI.updateTags('doc-1', ['a', 'b'])

    expect(result).toEqual({ doc_id: 'doc-1', filename: 'file.md', tags: ['a', 'b'] })
  })

  it('surfaces 403 as a typed ApiError', async () => {
    server.use(
      http.patch(`${BASE}/documents/:docId`, () => {
        return HttpResponse.json({ detail: 'Forbidden' }, { status: 403 })
      }),
    )

    const { documentsAPI } = await import('../documentsAPI')
    await expect(documentsAPI.updateTags('doc-1', ['x'])).rejects.toMatchObject({
      status: 403,
      detail: 'Forbidden',
    })
  })

  it('surfaces 404 as a typed ApiError', async () => {
    server.use(
      http.patch(`${BASE}/documents/:docId`, () => {
        return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
      }),
    )

    const { documentsAPI } = await import('../documentsAPI')
    await expect(documentsAPI.updateTags('doc-1', ['x'])).rejects.toMatchObject({
      status: 404,
      detail: 'Not found',
    })
  })
})
