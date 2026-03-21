import { describe, it, expect, beforeEach } from 'vitest'
import { act } from '@testing-library/react'

describe('documentViewerStore', () => {
  let useDocumentViewerStore: typeof import('../documentViewerStore').useDocumentViewerStore

  beforeEach(async () => {
    const mod = await import('../documentViewerStore')
    useDocumentViewerStore = mod.useDocumentViewerStore
    act(() => {
      useDocumentViewerStore.getState().closeDocument()
    })
  })

  it('starts with closed, not-expanded, null doc, and scrollResetKey 0', () => {
    const s = useDocumentViewerStore.getState()
    expect(s.isOpen).toBe(false)
    expect(s.isExpanded).toBe(false)
    expect(s.activeDocId).toBeNull()
    expect(s.activeFilename).toBeNull()
    expect(s.scrollResetKey).toBe(0)
  })

  it('openDocument sets isOpen, activeDocId, and activeFilename', () => {
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-1', 'report.pdf')
    })
    const s = useDocumentViewerStore.getState()
    expect(s.isOpen).toBe(true)
    expect(s.activeDocId).toBe('doc-1')
    expect(s.activeFilename).toBe('report.pdf')
  })

  it('openDocument always increments scrollResetKey, even for the same docId', () => {
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-1', 'report.pdf')
    })
    const key1 = useDocumentViewerStore.getState().scrollResetKey
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-1', 'report.pdf')
    })
    expect(useDocumentViewerStore.getState().scrollResetKey).toBe(key1 + 1)
  })

  it('openDocument does NOT reset isExpanded', () => {
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-1', 'a.pdf')
      useDocumentViewerStore.getState().toggleExpanded()
    })
    expect(useDocumentViewerStore.getState().isExpanded).toBe(true)
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-2', 'b.pdf')
    })
    expect(useDocumentViewerStore.getState().isExpanded).toBe(true)
  })

  it('closeDocument resets all state including isExpanded and scrollResetKey', () => {
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-1', 'report.pdf')
      useDocumentViewerStore.getState().toggleExpanded()
      useDocumentViewerStore.getState().closeDocument()
    })
    const s = useDocumentViewerStore.getState()
    expect(s.isOpen).toBe(false)
    expect(s.isExpanded).toBe(false)
    expect(s.activeDocId).toBeNull()
    expect(s.activeFilename).toBeNull()
    expect(s.scrollResetKey).toBe(0)
  })

  it('toggleExpanded flips isExpanded without affecting active document', () => {
    act(() => {
      useDocumentViewerStore.getState().openDocument('doc-1', 'report.pdf')
      useDocumentViewerStore.getState().toggleExpanded()
    })
    expect(useDocumentViewerStore.getState().isExpanded).toBe(true)
    expect(useDocumentViewerStore.getState().activeDocId).toBe('doc-1')
    act(() => {
      useDocumentViewerStore.getState().toggleExpanded()
    })
    expect(useDocumentViewerStore.getState().isExpanded).toBe(false)
  })
})
