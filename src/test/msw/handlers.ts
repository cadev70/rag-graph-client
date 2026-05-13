import { http, HttpResponse } from 'msw'

const BASE = 'http://localhost:8000/v1'

export const handlers = [
  // Auth
  http.get(`${BASE}/auth/callback`, () => {
    return HttpResponse.json({
      access_token: 'test.jwt.token',
      token_type: 'bearer',
      expires_in: 900,
    })
  }),

  // Sessions
  http.post(`${BASE}/sessions`, () => {
    return HttpResponse.json({
      session_id: 'sess-001',
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      title: null,
    }, { status: 201 })
  }),

  http.get(`${BASE}/sessions`, () => {
    return HttpResponse.json({
      items: [
        {
          session_id: 'sess-001',
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          title: 'hi x 3',
        },
      ],
    })
  }),

  http.get(`${BASE}/sessions/:id`, ({ params }) => {
    return HttpResponse.json({
      session_id: params['id'],
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      title: null,
    })
  }),

  http.get(`${BASE}/sessions/:id/messages`, ({ params }) => {
    return HttpResponse.json({
      session_id: params['id'],
      messages: [],
    })
  }),

  http.delete(`${BASE}/sessions/:id`, () => {
    return new HttpResponse(null, { status: 204 })
  }),

  // Documents
  http.get(`${BASE}/documents`, () => {
    return HttpResponse.json({ items: [], page: 1, page_size: 50, total: 0 })
  }),

  http.get(`${BASE}/documents/:id`, ({ params }) => {
    return HttpResponse.json({
      doc_id: params['id'],
      filename: 'file.txt',
      format: 'txt',
      storage_path: `/files/${params['id']}`,
      ingested_at: '2026-01-01T00:00:00Z',
      chunk_count: 1,
      tags: [],
    })
  }),
]
