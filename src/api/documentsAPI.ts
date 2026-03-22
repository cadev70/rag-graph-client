import { apiClient } from './apiClient'
import type { IngestResponse, DocumentRecord, DocumentListResponse, TagListResponse, TagUpdateResponse } from '@/types'

export const documentsAPI = {
  ingest(file: File, force = false): Promise<IngestResponse> {
    const form = new FormData()
    form.append('file', file)
    if (force) form.append('force', 'true')
    return apiClient.postForm<IngestResponse>('/documents', form)
  },

  list(page = 1, pageSize = 20): Promise<DocumentListResponse> {
    return apiClient.get<DocumentListResponse>(
      `/documents?page=${page}&page_size=${pageSize}`,
    )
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
