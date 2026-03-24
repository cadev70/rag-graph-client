import React, { useRef, useState } from 'react'
import { format } from 'date-fns'
import { Trash2, ChevronLeft, ChevronRight, Loader2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { documentsAPI } from '@/api/documentsAPI'
import { useRole } from '@/hooks/useRole'
import { isApiError } from '@/types'
import type { DocumentRecord } from '@/types'

interface DocumentListProps {
  docs: DocumentRecord[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  error: string | null
  selectedDocId?: string | null
  onPageChange: (page: number) => void
  onRetry: () => void
  onDeleted: () => void
  onSelect?: (doc: DocumentRecord) => void
}

export function DocumentList({
  docs,
  total,
  page,
  pageSize,
  loading,
  error,
  selectedDocId,
  onPageChange,
  onRetry,
  onDeleted,
  onSelect,
}: DocumentListProps) {
  const { isAdmin } = useRole()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [inlineError, setInlineError] = useState<Record<string, string>>({})
  const containerRef = useRef<HTMLDivElement>(null)

  async function handleDelete(docId: string) {
    setDeletingId(docId)
    try {
      await documentsAPI.delete(docId)
      toast.success('Document deleted')
      onDeleted()
    } catch (err) {
      setInlineError(prev => ({
        ...prev,
        [docId]: isApiError(err) ? err.detail : 'Delete failed',
      }))
    } finally {
      setDeletingId(null)
      setConfirmId(null)
    }
  }

  function handleNext() {
    onPageChange(page + 1)
    if (containerRef.current) containerRef.current.scrollTop = 0
  }

  function handlePrev() {
    onPageChange(page - 1)
  }

  const isNextDisabled = page * pageSize >= total
  const isPrevDisabled = page === 1

  if (loading && docs.length === 0) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 role="status" className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 p-8">
        <div className="flex items-center gap-2 text-destructive text-sm">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    )
  }

  if (!loading && docs.length === 0) {
    return <p className="text-sm text-muted-foreground text-center py-8">No documents found.</p>
  }

  return (
    <div className="space-y-3" ref={containerRef}>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40">
              <th className="px-4 py-2 text-left font-medium">Filename</th>
              <th className="px-4 py-2 text-left font-medium hidden sm:table-cell">Format</th>
              <th className="px-4 py-2 text-left font-medium hidden md:table-cell">Ingested</th>
              <th className="px-4 py-2 text-right font-medium">Chunks</th>
              <th className="px-4 py-2 text-left font-medium hidden lg:table-cell">Tags</th>
              {isAdmin && <th className="px-4 py-2 text-right font-medium">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {docs.map(doc => (
              <React.Fragment key={doc.doc_id}>
                <tr
                  className={cn(
                    'border-b last:border-0 hover:bg-muted/20',
                    onSelect && 'cursor-pointer',
                    selectedDocId === doc.doc_id && 'bg-muted/40',
                  )}
                  onClick={() => onSelect?.(doc)}
                >
                  <td className="px-4 py-2 max-w-[200px] truncate">{doc.filename}</td>
                  <td className="px-4 py-2 hidden sm:table-cell">
                    <Badge variant="outline" className="text-[10px]">{doc.format}</Badge>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground hidden md:table-cell whitespace-nowrap">
                    {format(new Date(doc.ingested_at), 'dd MMM yyyy')}
                  </td>
                  <td className="px-4 py-2 text-right">{doc.chunk_count}</td>
                  <td className="px-4 py-2 hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {doc.tags?.map(tag => (
                        <Badge key={tag} variant="secondary" className="text-[10px] whitespace-nowrap">{tag}</Badge>
                      ))}
                    </div>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-2 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={deletingId === doc.doc_id}
                        onClick={e => { e.stopPropagation(); setConfirmId(doc.doc_id) }}
                        aria-label="Delete document"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </td>
                  )}
                </tr>
                {inlineError[doc.doc_id] && (
                  <tr className="border-b last:border-0">
                    <td colSpan={6} className="px-4 py-1 text-xs text-destructive">
                      {inlineError[doc.doc_id]}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <Button
          variant="ghost"
          size="sm"
          disabled={isPrevDisabled}
          onClick={handlePrev}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </Button>
        <span className="text-xs text-muted-foreground">
          Showing {docs.length} of {total} documents
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={isNextDisabled}
          onClick={handleNext}
          aria-label="Next page"
        >
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <Dialog open={!!confirmId} onOpenChange={() => setConfirmId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete document?</DialogTitle>
            <DialogDescription>
              This will permanently delete the document and all associated vectors.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmId(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!!deletingId}
              onClick={() => confirmId && handleDelete(confirmId)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
