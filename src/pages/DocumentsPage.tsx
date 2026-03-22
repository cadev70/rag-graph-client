import { useState } from 'react'
import { FileUpload } from '@/components/FileUpload'
import { DocumentList } from '@/components/DocumentList'
import { useRole } from '@/hooks/useRole'

export function DocumentsPage() {
  const { isAdmin } = useRole()
  const [refreshKey, setRefreshKey] = useState(0)

  function handleUploaded() {
    setRefreshKey(k => k + 1)
  }

  return (
    <div className="flex flex-col flex-1 overflow-auto p-4 sm:p-6 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Documents</h1>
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
