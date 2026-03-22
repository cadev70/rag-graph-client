import { useState } from 'react'
import { Save, XCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { documentsAPI } from '@/api/documentsAPI'
import { Button } from '@/components/ui/button'
import { useAvailableTags } from '@/hooks/useAvailableTags'
import { TagsCombobox } from '@/components/TagsCombobox'
import { MarkdownEditorPanel } from './MarkdownEditorPanel'
import { DiscardChangesDialog } from './DiscardChangesDialog'

interface NewMarkdownPanelProps {
  onCreated: () => void
  onClose: () => void
}

function normalizeFilename(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed === '.md') return null
  return trimmed.endsWith('.md') ? trimmed : `${trimmed}.md`
}

export function NewMarkdownPanel({ onCreated, onClose }: NewMarkdownPanelProps) {
  const [filename, setFilename] = useState('untitled.md')
  const [filenameError, setFilenameError] = useState<string | null>(null)
  const [content, setContent] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [showDiscardDialog, setShowDiscardDialog] = useState(false)

  const { availableTags, loading: tagsLoading, fetchError: tagsFetchError } =
    useAvailableTags(true)

  const isDirty = content !== ''

  async function handleSave() {
    const normalized = normalizeFilename(filename)
    if (!normalized) {
      setFilenameError('Filename cannot be empty.')
      return
    }
    setFilenameError(null)
    setIsSaving(true)
    try {
      const file = new File([content], normalized, { type: 'text/markdown' })
      const result = await documentsAPI.ingest(file)
      if (selectedTags.length > 0) {
        await documentsAPI.updateTags(result.doc_id, selectedTags)
      }
      toast.success('Document created.')
      onCreated()
      onClose()
    } catch (err: unknown) {
      const detail = (err as { detail?: string })?.detail ?? 'Failed to create document.'
      toast.error(detail)
    } finally {
      setIsSaving(false)
    }
  }

  function handleCancel() {
    if (isDirty) {
      setShowDiscardDialog(true)
    } else {
      onClose()
    }
  }

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Header — mirrors document viewer edit mode header */}
      <div className="flex items-center justify-between border-b px-3 py-2 shrink-0">
        <div className="flex-1 mr-2 min-w-0">
          <input
            type="text"
            value={filename}
            onChange={(e) => {
              setFilename(e.target.value)
              if (filenameError) setFilenameError(null)
            }}
            className="w-full text-sm font-medium bg-transparent border-none outline-none truncate"
            aria-label="Filename"
            aria-invalid={!!filenameError}
          />
          {filenameError && (
            <p className="text-xs text-destructive mt-0.5">{filenameError}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 gap-1"
            onClick={() => void handleSave()}
            disabled={isSaving || !isDirty}
            aria-label="Save document"
          >
            {isSaving
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : <Save className="h-4 w-4" />
            }
            Save
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 gap-1"
            onClick={handleCancel}
            disabled={isSaving}
            aria-label="Cancel"
          >
            <XCircle className="h-4 w-4" />
            Cancel
          </Button>
        </div>
      </div>

      {/* Tags section — always in edit mode (new document has no existing tags) */}
      <div className="border-b px-3 py-2 shrink-0">
        <TagsCombobox
          value={selectedTags}
          onChange={setSelectedTags}
          availableTags={availableTags}
          loading={tagsLoading}
          fetchError={tagsFetchError}
          disabled={isSaving}
        />
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-hidden">
        <MarkdownEditorPanel value={content} onChange={setContent} />
      </div>

      <DiscardChangesDialog
        open={showDiscardDialog}
        onConfirm={() => { setShowDiscardDialog(false); onClose() }}
        onDismiss={() => setShowDiscardDialog(false)}
      />
    </div>
  )
}
