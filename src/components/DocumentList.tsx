import { useEffect, useState, useCallback } from 'react'
import { format } from 'date-fns'
import { Trash2, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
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
  refreshKey?: number
}

export function DocumentList({ refreshKey }: DocumentListProps) {
  const { isAdmin } = useRole()
  const [docs, setDocs] = useState<DocumentRecord[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [inlineError, setInlineError] = useState<Record<string, string>>({})

  const loadPage = useCallback(async (p: number) => {
    setLoading(true)
    try {
      const res = await documentsAPI.list(p, 20)
      setDocs(res.items)
      setHasMore(res.items.length === 20)
    } catch (err) {
      toast.error(isApiError(err) ? err.detail : 'Failed to load documents')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadPage(page) }, [page, loadPage, refreshKey])

  async function handleDelete(docId: string) {
    setDeletingId(docId)
    try {
      await documentsAPI.delete(docId)
      setDocs(prev => prev.filter(d => d.doc_id !== docId))
      toast.success('Document deleted')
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

  if (loading && docs.length === 0) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!loading && docs.length === 0) {
    return <p className="text-sm text-muted-foreground text-center py-8">No documents ingested yet.</p>
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40">
              <th className="px-4 py-2 text-left font-medium">Filename</th>
              <th className="px-4 py-2 text-left font-medium hidden sm:table-cell">Format</th>
              <th className="px-4 py-2 text-left font-medium hidden md:table-cell">Ingested</th>
              <th className="px-4 py-2 text-right font-medium">Chunks</th>
              {isAdmin && <th className="px-4 py-2 text-right font-medium">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {docs.map(doc => (
              <>
                <tr key={doc.doc_id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-2 max-w-[200px] truncate">{doc.filename}</td>
                  <td className="px-4 py-2 hidden sm:table-cell">
                    <Badge variant="outline" className="text-[10px]">{doc.format}</Badge>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground hidden md:table-cell">
                    {format(new Date(doc.ingested_at), 'dd MMM yyyy')}
                  </td>
                  <td className="px-4 py-2 text-right">{doc.chunk_count}</td>
                  {isAdmin && (
                    <td className="px-4 py-2 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={deletingId === doc.doc_id}
                        onClick={() => setConfirmId(doc.doc_id)}
                        aria-label="Delete document"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </td>
                  )}
                </tr>
                {inlineError[doc.doc_id] && (
                  <tr key={`${doc.doc_id}-err`} className="border-b last:border-0">
                    <td colSpan={5} className="px-4 py-1 text-xs text-destructive">
                      {inlineError[doc.doc_id]}
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>
          <ChevronLeft className="h-4 w-4" /> Prev
        </Button>
        <span className="text-xs text-muted-foreground">Page {page}</span>
        <Button variant="ghost" size="sm" disabled={!hasMore} onClick={() => setPage(p => p + 1)}>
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
