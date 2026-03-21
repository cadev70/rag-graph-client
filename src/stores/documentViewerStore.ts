import { create } from 'zustand'

interface DocumentViewerState {
  isOpen: boolean
  isExpanded: boolean
  activeDocId: string | null
  activeFilename: string | null
  scrollResetKey: number
  openDocument: (docId: string, filename: string) => void
  closeDocument: () => void
  toggleExpanded: () => void
}

export const useDocumentViewerStore = create<DocumentViewerState>()((set) => ({
  isOpen: false,
  isExpanded: false,
  activeDocId: null,
  activeFilename: null,
  scrollResetKey: 0,

  openDocument(docId: string, filename: string) {
    set((state) => ({
      isOpen: true,
      activeDocId: docId,
      activeFilename: filename,
      scrollResetKey: state.scrollResetKey + 1,
    }))
  },

  closeDocument() {
    set({
      isOpen: false,
      isExpanded: false,
      activeDocId: null,
      activeFilename: null,
      scrollResetKey: 0,
    })
  },

  toggleExpanded() {
    set((state) => ({ isExpanded: !state.isExpanded }))
  },
}))
