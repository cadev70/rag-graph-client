import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { documentsAPI } from '@/api/documentsAPI'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { useRole } from '@/hooks/useRole'
import { isApiError } from '@/types'

interface DocumentDeleteButtonProps {
  docId: string
  filename: string
}

type DeleteDialogStatus = 'closed' | 'confirming' | 'deleting'

export function DocumentDeleteButton({ docId, filename }: DocumentDeleteButtonProps) {
  const { isAdmin } = useRole()
  const [status, setStatus] = useState<DeleteDialogStatus>('closed')

  if (!isAdmin) return null

  async function handleDelete() {
    setStatus('deleting')
    try {
      await documentsAPI.delete(docId)
      useDocumentViewerStore.getState().notifyMutated()
      useDocumentViewerStore.getState().closeDocument()
      toast.success('Document deleted.')
    } catch (err: unknown) {
      if (isApiError(err) && err.status === 404) {
        useDocumentViewerStore.getState().notifyMutated()
        useDocumentViewerStore.getState().closeDocument()
        toast.success('Document deleted.')
        return
      }
      if (isApiError(err) && err.status === 403) {
        toast.error('You do not have permission to delete this document.')
      } else {
        toast.error('Failed to delete document. Please try again.')
      }
      setStatus('confirming')
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={() => setStatus('confirming')}
        aria-label="Delete document"
      >
        <Trash2 className="h-4 w-4" />
      </Button>

      <Dialog
        open={status !== 'closed'}
        onOpenChange={(open) => { if (!open) setStatus('closed') }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete document?</DialogTitle>
            <DialogDescription>
              This action is irreversible. The document and all associated data will be permanently
              deleted.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm break-all">{filename}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatus('closed')}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={status === 'deleting'}
              onClick={() => void handleDelete()}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
