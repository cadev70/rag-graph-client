import { apiClient } from './apiClient'
import type { IngestResponse, DocumentRecord, DocumentListResponse, DocumentListParams, TagListResponse, TagUpdateResponse } from '@/types'

export const documentsAPI = {
  ingest(file: File, force = false): Promise<IngestResponse> {
    const form = new FormData()
    form.append('file', file)
    if (force) form.append('force', 'true')
    return apiClient.postForm<IngestResponse>('/documents', form)
  },

  list(params: DocumentListParams = {}, signal?: AbortSignal): Promise<DocumentListResponse> {
    const { page = 1, pageSize = 50, tags, tagMode, filename, format, ingestedAfter, ingestedBefore } = params
    const qs = new URLSearchParams()
    qs.append('page', String(page))
    qs.append('page_size', String(pageSize))
    if (filename) qs.append('filename', filename)
    if (format) qs.append('format', format)
    if (ingestedAfter) qs.append('ingested_after', ingestedAfter)
    if (ingestedBefore) qs.append('ingested_before', ingestedBefore)
    if (tags && tags.length > 0) {
      tags.forEach(t => qs.append('tags', t))
      if (tagMode) qs.append('tag_mode', tagMode)
    }
    return apiClient.get<DocumentListResponse>(`/documents?${qs.toString()}`, signal)
  },

  get(docId: string): Promise<DocumentRecord> {
    return apiClient.get<DocumentRecord>(`/documents/${docId}`)
  },

  update(docId: string, file: File): Promise<IngestResponse> {
    const form = new FormData()
    form.append('file', file)
    return apiClient.putForm<IngestResponse>(`/documents/${docId}`, form)
  },

  delete(docId: string): Promise<void> {
    return apiClient.delete(`/documents/${docId}`)
  },

  tags(): Promise<TagListResponse> {
    return apiClient.get<TagListResponse>('/documents/tags')
  },

  updateTags(docId: string, tags: string[]): Promise<TagUpdateResponse> {
    const params = new URLSearchParams()
    tags.forEach((t) => params.append('tags', t))
    const query = params.toString()
    return apiClient.patch<TagUpdateResponse>(
      `/documents/${docId}${query ? `?${query}` : ''}`,
    )
  },
}
