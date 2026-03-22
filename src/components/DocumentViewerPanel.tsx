import { useEffect, useRef, useState } from 'react'
import { X, Maximize2, Minimize2, Download, Loader2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn, shortenFileName } from '@/lib/utils'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useRole } from '@/hooks/useRole'
import { documentViewerAPI } from '@/api/documentViewerAPI'
import { isApiError } from '@/types'
import type { DocumentContent } from '@/types'
import { MarkdownRenderer } from './document-viewer/MarkdownRenderer'
import { HtmlRenderer } from './document-viewer/HtmlRenderer'
import { PlainTextRenderer } from './document-viewer/PlainTextRenderer'
import { PdfRenderer } from './document-viewer/PdfRenderer'
import { DownloadPrompt } from './document-viewer/DownloadPrompt'
import { DocumentTagsSection } from './document-viewer/DocumentTagsSection'
import { DocumentDeleteButton } from './document-viewer/DocumentDeleteButton'

type PanelStatus = 'idle' | 'loading' | 'ready' | 'error'

function triggerDownload(filename: string, content: Blob | string, mimeType: string) {
  const blob = content instanceof Blob
    ? content
    : new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function DocumentViewerContent() {
  const { activeDocId, activeFilename, isExpanded, closeDocument, toggleExpanded, scrollResetKey } =
    useDocumentViewerStore()
  const { isAdmin } = useRole()

  const [status, setStatus] = useState<PanelStatus>('idle')
  const [content, setContent] = useState<DocumentContent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Fetch when activeDocId changes
  useEffect(() => {
    if (!activeDocId || !activeFilename) return
    const ctrl = new AbortController()
    setStatus('loading')
    setError(null)
    setErrorStatus(null)

    documentViewerAPI
      .getContent(activeDocId, activeFilename, ctrl.signal)
      .then((result) => {
        setContent(result)
        setStatus('ready')
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return
        const msg = isApiError(err) ? err.detail : 'Failed to load document.'
        setError(msg)
        setErrorStatus(isApiError(err) ? err.status : null)
        setStatus('error')
      })

    return () => ctrl.abort()
  }, [activeDocId, activeFilename])

  // Scroll to top when scrollResetKey increments (same-doc re-click or new doc)
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [scrollResetKey])

  const handleDownload = () => {
    if (!content || !activeFilename) return
    if (content.format === 'pdf') {
      triggerDownload(activeFilename, content.blob, 'application/pdf')
    } else if (content.format !== 'unsupported') {
      const mimeMap: Record<string, string> = {
        md: 'text/markdown',
        html: 'text/html',
        txt: 'text/plain',
      }
      triggerDownload(activeFilename, content.text, mimeMap[content.format] ?? 'text/plain')
    }
  }

  const isMobile = useIsMobile()

  const header = (
    <div className="flex items-center justify-between border-b px-3 py-2 shrink-0">
      <span className="text-sm font-medium truncate flex-1 mr-2" title={activeFilename ?? ''}>
        {activeFilename ? shortenFileName(activeFilename) : ''}
      </span>
      <div className="flex items-center gap-1">
        {status === 'ready' && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={handleDownload}
            aria-label="Download document"
          >
            <Download className="h-4 w-4" />
          </Button>
        )}
        {status === 'ready' && activeDocId && activeFilename && (
          <DocumentDeleteButton docId={activeDocId} filename={activeFilename} />
        )}
        {!isMobile && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={toggleExpanded}
            aria-label={isExpanded ? 'Collapse panel' : 'Expand panel'}
          >
            {isExpanded
              ? <Minimize2 className="h-4 w-4" />
              : <Maximize2 className="h-4 w-4" />
            }
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={closeDocument}
          aria-label="Close document viewer"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )

  const body = (
    <div className="flex-1 overflow-hidden">
      {status === 'loading' && (
        <div className="flex items-center justify-center h-full gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center justify-center h-full gap-3 p-6 text-center">
          <AlertCircle className="h-8 w-8 text-destructive opacity-70" />
          {errorStatus === 404 ? (
            <>
              <p className="text-sm text-destructive">This document no longer exists.</p>
              {isAdmin && (
                <p className="text-sm text-muted-foreground">
                  It may have been deleted by another administrator.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-destructive">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (activeDocId && activeFilename) {
                    useDocumentViewerStore.getState().openDocument(activeDocId, activeFilename)
                  }
                }}
              >
                Retry
              </Button>
            </>
          )}
        </div>
      )}

      {status === 'ready' && content && (
        <div ref={scrollRef} className="h-full overflow-auto">
          {content.format === 'md' && <MarkdownRenderer text={content.text} />}
          {content.format === 'html' && <HtmlRenderer html={content.text} />}
          {content.format === 'txt' && <PlainTextRenderer text={content.text} />}
          {content.format === 'pdf' && (
            <PdfRenderer
              blob={content.blob}
              filename={content.filename}
              onDownload={handleDownload}
            />
          )}
          {content.format === 'unsupported' && (
            <DownloadPrompt
              filename={content.filename}
              mimeType={content.mimeType}
              size={content.size}
              onDownload={handleDownload}
            />
          )}
        </div>
      )}
    </div>
  )

  const tagsSection = activeDocId ? (
    <DocumentTagsSection docId={activeDocId} disabled={status === 'error'} />
  ) : null

  if (isMobile) {
    return (
      <Dialog open onOpenChange={(open) => { if (!open) closeDocument() }}>
        <DialogContent className="flex flex-col h-[90dvh] p-0 gap-0 [&>button:last-child]:hidden">
          <DialogHeader className="sr-only">
            <DialogTitle>{activeFilename}</DialogTitle>
          </DialogHeader>
          {header}
          {tagsSection}
          {body}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <aside className={cn('flex flex-col h-full border-l bg-background w-full')}>
      {header}
      {tagsSection}
      {body}
    </aside>
  )
}

export function DocumentViewerPanel() {
  const isOpen = useDocumentViewerStore((s) => s.isOpen)
  const activeDocId = useDocumentViewerStore((s) => s.activeDocId)

  if (!isOpen || !activeDocId) return null

  return <DocumentViewerContent />
}
