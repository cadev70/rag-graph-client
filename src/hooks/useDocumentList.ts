import { useState, useEffect, useCallback } from 'react'
import { documentsAPI } from '@/api/documentsAPI'
import { isApiError } from '@/types'
import type { DocumentRecord, DocumentFilter, DocumentListParams } from '@/types'
import { DEFAULT_FILTER } from '@/types'

export interface UseDocumentListResult {
  docs: DocumentRecord[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  error: string | null
  filter: DocumentFilter
  setFilter: (patch: Partial<DocumentFilter>) => void
  clearFilters: () => void
  goToPage: (page: number) => void
  refresh: () => void
}

const PAGE_SIZE = 50
const FILENAME_DEBOUNCE_MS = 300

export function useDocumentList(): UseDocumentListResult {
  const [filter, setFilterState] = useState<DocumentFilter>(DEFAULT_FILTER)
  const [page, setPage] = useState(1)
  const [docs, setDocs] = useState<DocumentRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // pendingFilename tracks the raw input; debouncedFilename triggers the fetch
  const [pendingFilename, setPendingFilename] = useState('')
  const [debouncedFilename, setDebouncedFilename] = useState('')

  const setFilter = useCallback((patch: Partial<DocumentFilter>) => {
    setFilterState(prev => ({ ...prev, ...patch }))
    if ('filename' in patch) {
      setPendingFilename(patch.filename ?? '')
    }
    setPage(1)
  }, [])

  const clearFilters = useCallback(() => {
    setFilterState(DEFAULT_FILTER)
    setPendingFilename('')
    setDebouncedFilename('')
    setPage(1)
  }, [])

  const goToPage = useCallback((n: number) => {
    setPage(n)
  }, [])

  const refresh = useCallback(() => {
    setRefreshTick(t => t + 1)
  }, [])

  // Debounce filename changes
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFilename(pendingFilename)
    }, FILENAME_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [pendingFilename])

  // Fetch effect
  useEffect(() => {
    const controller = new AbortController()

    const params: DocumentListParams = {
      page,
      pageSize: PAGE_SIZE,
      filename: debouncedFilename || undefined,
      format: filter.format || undefined,
      tags: filter.tags.length > 0 ? filter.tags : undefined,
      tagMode: filter.tags.length > 0 ? filter.tagMode : undefined,
      ingestedAfter: filter.ingestedAfter || undefined,
      ingestedBefore: filter.ingestedBefore || undefined,
    }

    setLoading(true)
    setError(null)

    documentsAPI.list(params, controller.signal).then(res => {
      if (controller.signal.aborted) return
      setDocs(res.items)
      setTotal(res.total)
    }).catch(err => {
      if (controller.signal.aborted) return
      setError(isApiError(err) ? err.detail : 'Failed to load documents')
    }).finally(() => {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    })

    return () => { controller.abort() }
  }, [page, debouncedFilename, filter.format, filter.tags, filter.tagMode, filter.ingestedAfter, filter.ingestedBefore, refreshTick])

  return {
    docs,
    total,
    page,
    pageSize: PAGE_SIZE,
    loading,
    error,
    filter,
    setFilter,
    clearFilters,
    goToPage,
    refresh,
  }
}
