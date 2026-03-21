import { describe, it, expect, vi, beforeEach } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/test/msw/server'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: vi.fn(() => ({ token: 'test-token' })) },
}))

const BASE = 'http://localhost:8000/v1'

describe('documentViewerAPI.getContent', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  const makeBlob = (text: string, type: string) =>
    new Blob([text], { type })

  it.each([
    ['report.pdf',      'pdf'],
    ['notes.md',        'md'],
    ['readme.markdown', 'md'],
    ['page.html',       'html'],
    ['index.htm',       'html'],
    ['data.txt',        'txt'],
  ])('detects format "%s" → %s from filename extension', async (filename, expectedFormat) => {
    const content = expectedFormat === 'pdf'
      ? new Uint8Array([0x25, 0x50, 0x44, 0x46]) // %PDF magic bytes
      : new TextEncoder().encode('content')
    server.use(
      http.get(`${BASE}/documents/doc-1/content`, () =>
        new HttpResponse(content, {
          headers: { 'Content-Type': expectedFormat === 'pdf' ? 'application/pdf' : 'text/plain' },
        }),
      ),
    )
    const { documentViewerAPI } = await import('../documentViewerAPI')
    const result = await documentViewerAPI.getContent('doc-1', filename)
    expect(result.format).toBe(expectedFormat)
    expect(result.docId).toBe('doc-1')
    expect(result.filename).toBe(filename)
  })

  it('returns blob for PDF format', async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    server.use(
      http.get(`${BASE}/documents/doc-pdf/content`, () =>
        new HttpResponse(bytes, { headers: { 'Content-Type': 'application/pdf' } }),
      ),
    )
    const { documentViewerAPI } = await import('../documentViewerAPI')
    const result = await documentViewerAPI.getContent('doc-pdf', 'file.pdf')
    expect(result.format).toBe('pdf')
    if (result.format === 'pdf') {
      expect(result.blob.size).toBeGreaterThan(0)
    }
  })

  it('returns text string for MD format', async () => {
    server.use(
      http.get(`${BASE}/documents/doc-md/content`, () =>
        new HttpResponse('# Hello', { headers: { 'Content-Type': 'text/markdown' } }),
      ),
    )
    const { documentViewerAPI } = await import('../documentViewerAPI')
    const result = await documentViewerAPI.getContent('doc-md', 'readme.md')
    expect(result.format).toBe('md')
    if (result.format === 'md') {
      expect(result.text).toBe('# Hello')
    }
  })

  it('returns mimeType for unsupported format', async () => {
    server.use(
      http.get(`${BASE}/documents/doc-docx/content`, () =>
        new HttpResponse(new Uint8Array([1, 2]), {
          headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
        }),
      ),
    )
    const { documentViewerAPI } = await import('../documentViewerAPI')
    const result = await documentViewerAPI.getContent('doc-docx', 'report.docx')
    expect(result.format).toBe('unsupported')
    if (result.format === 'unsupported') {
      expect(result.mimeType).toContain('wordprocessingml')
    }
  })

  it('propagates ApiError on 404', async () => {
    server.use(
      http.get(`${BASE}/documents/missing/content`, () =>
        HttpResponse.json({ detail: 'Not found' }, { status: 404 }),
      ),
    )
    const { documentViewerAPI } = await import('../documentViewerAPI')
    await expect(documentViewerAPI.getContent('missing', 'file.pdf')).rejects.toMatchObject({
      status: 404,
      detail: 'Not found',
    })
  })

  it('respects AbortSignal cancellation', async () => {
    server.use(
      http.get(`${BASE}/documents/slow/content`, async () => {
        await new Promise((r) => setTimeout(r, 5000))
        return new HttpResponse(new Uint8Array([0]), { headers: { 'Content-Type': 'text/plain' } })
      }),
    )
    const { documentViewerAPI } = await import('../documentViewerAPI')
    const ctrl = new AbortController()
    const promise = documentViewerAPI.getContent('slow', 'file.txt', ctrl.signal)
    ctrl.abort()
    await expect(promise).rejects.toThrow()
  })
})
