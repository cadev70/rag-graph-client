import { useState, useCallback } from 'react'
import type { Message } from '@/types'

export interface UseMessageSelectionResult {
  selectionMode: boolean
  selectedIds: string[]
  toggleSelectionMode: () => void
  toggleMessage: (id: string) => void
  clearSelection: () => void
  getSelectionIndex: (id: string) => number | undefined
  composeText: (messages: Message[]) => string
}

export function useMessageSelection(): UseMessageSelectionResult {
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const clearSelection = useCallback(() => {
    setSelectedIds([])
  }, [])

  const toggleSelectionMode = useCallback(() => {
    setSelectionMode(prev => {
      if (prev) {
        // turning off — clear selections
        setSelectedIds([])
      }
      return !prev
    })
  }, [])

  const toggleMessage = useCallback((id: string) => {
    setSelectedIds(prev =>
      prev.includes(id)
        ? prev.filter(existing => existing !== id)
        : [...prev, id],
    )
  }, [])

  const getSelectionIndex = useCallback(
    (id: string): number | undefined => {
      const idx = selectedIds.indexOf(id)
      return idx === -1 ? undefined : idx + 1
    },
    [selectedIds],
  )

  const composeText = useCallback(
    (messages: Message[]): string => {
      if (selectedIds.length === 0) return ''
      const byId = new Map(messages.map(m => [m.id, m]))
      return selectedIds
        .map(id => byId.get(id)?.content)
        .filter((c): c is string => c !== undefined)
        .join('\n\n')
    },
    [selectedIds],
  )

  return {
    selectionMode,
    selectedIds,
    toggleSelectionMode,
    toggleMessage,
    clearSelection,
    getSelectionIndex,
    composeText,
  }
}
