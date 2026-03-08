import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FileUpload } from '@/components/FileUpload'
import { DocumentList } from '@/components/DocumentList'
import { useRole } from '@/hooks/useRole'
import { documentsAPI } from '@/api/documentsAPI'
import { isApiError } from '@/types'

export function DocumentsPage() {
  const { isAdmin } = useRole()
  const [refreshKey, setRefreshKey] = useState(0)
  const [bulkLoading, setBulkLoading] = useState(false)

  function handleUploaded() {
    setRefreshKey(k => k + 1)
  }

  async function handleBulkReingest() {
    setBulkLoading(true)
    try {
      const res = await documentsAPI.bulkReingest()
      toast.success(
        `Bulk re-ingest complete: ${res.succeeded}/${res.total} succeeded${res.failed > 0 ? `, ${res.failed} failed` : ''}`,
      )
      setRefreshKey(k => k + 1)
    } catch (err) {
      toast.error(isApiError(err) ? err.detail : 'Bulk re-ingest failed')
    } finally {
      setBulkLoading(false)
    }
  }

  return (
    <div className="flex flex-col flex-1 overflow-auto p-4 sm:p-6 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Documents</h1>
        {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            disabled={bulkLoading}
            onClick={handleBulkReingest}
            className="gap-2"
          >
            {bulkLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Bulk Re-ingest
          </Button>
        )}
      </div>

      {isAdmin && (
        <section>
          <h2 className="text-sm font-medium mb-3">Upload Documents</h2>
          <FileUpload onUploaded={handleUploaded} />
        </section>
      )}

      <section>
        <h2 className="text-sm font-medium mb-3">Knowledge Base</h2>
        <DocumentList refreshKey={refreshKey} />
      </section>
    </div>
  )
}
