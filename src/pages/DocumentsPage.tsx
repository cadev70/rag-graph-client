import { useEffect, useState } from 'react'
import { X, FilePlus, Upload } from 'lucide-react'
import { FileUpload } from '@/components/FileUpload'
import { DocumentList } from '@/components/DocumentList'
import { DocumentFilterBar } from '@/components/DocumentFilterBar'
import { DocumentViewerPanel } from '@/components/DocumentViewerPanel'
import { NewMarkdownPanel } from '@/components/document-viewer/NewMarkdownPanel'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
} from '@/components/ui/dialog'
import { useRole } from '@/hooks/useRole'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDocumentList } from '@/hooks/useDocumentList'
import { useAvailableTags } from '@/hooks/useAvailableTags'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import type { DocumentRecord } from '@/types'

export function DocumentsPage() {
  const { isAdmin } = useRole()
  const isMobile = useIsMobile()
  const { docs, total, page, pageSize, loading, error, filter, setFilter, clearFilters, goToPage, refresh } = useDocumentList()
  const { availableTags, loading: tagsLoading } = useAvailableTags(true)

  const [isCreating, setIsCreating] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  const { isOpen: isViewerOpen, activeDocId, openDocument, closeDocument, mutationKey } = useDocumentViewerStore()

  useEffect(() => {
    if (mutationKey > 0) refresh()
  }, [mutationKey])

  function handleSelectDoc(doc: DocumentRecord) {
    if (activeDocId === doc.doc_id) {
      closeDocument()
    } else {
      openDocument(doc.doc_id, doc.filename)
    }
  }

  function handleCreated() {
    refresh()
    setIsCreating(false)
  }

  function handleClose() {
    setIsCreating(false)
  }

  function handleUploaded() {
    refresh()
    setIsUploading(false)
  }

  const listPanel = (
    <div className="flex flex-col flex-1 min-w-0 overflow-auto p-4 sm:p-6 gap-4">
      {/* Page header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-lg font-semibold">Documents</h1>
        {isAdmin && (
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setIsCreating(true)} aria-label="New Markdown File">
              <FilePlus className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setIsUploading(true)} aria-label="Upload Document">
              <Upload className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Upload panel */}
      {isUploading && (
        <section className="rounded-lg border p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium">Upload Document</h2>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => setIsUploading(false)}
              aria-label="Close upload panel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <FileUpload onUploaded={handleUploaded} />
        </section>
      )}

      {/* Filter bar */}
      <DocumentFilterBar
        filter={filter}
        availableTags={availableTags}
        tagsLoading={tagsLoading}
        onChange={setFilter}
        onClear={clearFilters}
      />

      {/* Document list */}
      <DocumentList
        docs={docs}
        total={total}
        page={page}
        pageSize={pageSize}
        loading={loading}
        error={error}
        selectedDocId={activeDocId}
        onPageChange={goToPage}
        onRetry={refresh}
        onDeleted={refresh}
        onSelect={handleSelectDoc}
      />
    </div>
  )

  // Desktop: split layout when a right panel is open
  if (!isMobile && (isCreating || isViewerOpen)) {
    return (
      <div className="flex flex-row h-full overflow-hidden">
        {listPanel}
        <div className="border-l flex-3 shrink-0 overflow-auto">
          {isCreating
            ? <NewMarkdownPanel onCreated={handleCreated} onClose={handleClose} />
            : <DocumentViewerPanel />
          }
        </div>
      </div>
    )
  }

  // Mobile: Dialog when creating
  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {listPanel}

      {isMobile && (
        <Dialog
          open={isCreating}
          onOpenChange={open => {
            if (!open) handleClose()
          }}
        >
          <DialogContent className="h-[90dvh] flex flex-col p-0 max-w-full">
            {isCreating && (
              <NewMarkdownPanel onCreated={handleCreated} onClose={handleClose} />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
