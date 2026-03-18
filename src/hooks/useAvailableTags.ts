import { useCallback, useRef, useState } from 'react'
import { documentsAPI } from '@/api/documentsAPI'

interface UseAvailableTagsResult {
  availableTags: string[]
  loading: boolean
  fetchError: boolean
}

export function useAvailableTags(enabled: boolean): UseAvailableTagsResult {
  const [availableTags, setAvailableTags] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState(false)
  const fetchedRef = useRef(false)

  const fetch = useCallback(async () => {
    if (fetchedRef.current) return
    fetchedRef.current = true
    setLoading(true)
    setFetchError(false)
    try {
      const res = await documentsAPI.tags()
      setAvailableTags(res.tags)
    } catch {
      setFetchError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  // Trigger on first enable
  const enabledRef = useRef(false)
  if (enabled && !enabledRef.current) {
    enabledRef.current = true
    void fetch()
  }

  return { availableTags, loading, fetchError }
}
