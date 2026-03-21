import { apiClient } from './apiClient'
import type { DocumentContent, DocumentFormat } from '@/types'

function detectFormat(filename: string): DocumentFormat {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'pdf') return 'pdf'
  if (ext === 'md' || ext === 'markdown') return 'md'
  if (ext === 'html' || ext === 'htm') return 'html'
  if (ext === 'txt') return 'txt'
  return 'unsupported'
}

export const documentViewerAPI = {
  async getContent(
    docId: string,
    filename: string,
    signal?: AbortSignal,
  ): Promise<DocumentContent> {
    const format = detectFormat(filename)
    const { blob, contentType, size } = await apiClient.getBlob(
      `/documents/${docId}/content`,
      signal,
    )
    const base = { docId, filename, size }

    if (format === 'pdf') {
      return { ...base, format: 'pdf', blob }
    }
    if (format === 'md' || format === 'html' || format === 'txt') {
      const text = await blob.text()
      return { ...base, format, text }
    }
    // unsupported — blob is intentionally not retained
    return { ...base, format: 'unsupported', mimeType: contentType }
  },
}
