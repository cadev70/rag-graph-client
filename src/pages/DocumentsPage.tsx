import { useState } from 'react'
import { FileUpload } from '@/components/FileUpload'
import { DocumentList } from '@/components/DocumentList'
import { NewMarkdownPanel } from '@/components/document-viewer/NewMarkdownPanel'
import { Button } from '@/components/ui/button'
import { useRole } from '@/hooks/useRole'

export function DocumentsPage() {
  const { isAdmin } = useRole()
  const [refreshKey, setRefreshKey] = useState(0)
  const [isCreating, setIsCreating] = useState(false)

  function handleUploaded() {
    setRefreshKey(k => k + 1)
  }

  function handleCreated() {
    setRefreshKey(k => k + 1)
  }

  if (isCreating) {
    return (
      <NewMarkdownPanel
        onCreated={handleCreated}
        onClose={() => setIsCreating(false)}
      />
    )
  }

  return (
    <div className="flex flex-col flex-1 overflow-auto p-4 sm:p-6 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Documents</h1>
      </div>

      {isAdmin && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium">Upload Documents</h2>
            <Button size="sm" variant="outline" onClick={() => setIsCreating(true)}>
              New Markdown
            </Button>
          </div>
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
