import { useEffect, useState } from 'react'
import { Pencil, Loader2, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { documentsAPI } from '@/api/documentsAPI'
import { useRole } from '@/hooks/useRole'
import { useAvailableTags } from '@/hooks/useAvailableTags'
import { TagsCombobox } from '@/components/TagsCombobox'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { isApiError } from '@/types'
import type { TagUpdateResponse } from '@/types'

interface DocumentTagsSectionProps {
  docId: string
  disabled?: boolean
}

type SaveStatus = 'idle' | 'saving' | 'error'

// Session-scoped cache — survives viewer close/reopen within the same browser session.
// Only populated when the server explicitly returns tags (via GET or PATCH response),
// so it never masks real tag data with an empty placeholder.
const tagsSessionCache = new Map<string, string[]>()

// Exported for test isolation only — do not call in production code.
export function _clearTagsCache(): void {
  tagsSessionCache.clear()
}

export function DocumentTagsSection({ docId, disabled = false }: DocumentTagsSectionProps) {
  const { isAdmin } = useRole()

  const [currentTags, setCurrentTags] = useState<string[]>([])
  const [editingTags, setEditingTags] = useState<string[]>([])
  const [isEditing, setIsEditing] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)

  const { availableTags, loading: tagsLoading, fetchError: tagsFetchError } =
    useAvailableTags(isEditing)

  useEffect(() => {
    let cancelled = false

    setIsEditing(false)
    setSaveStatus('idle')
    setSaveError(null)

    // Show cached tags immediately — prevents flash of "No tags" on reopen after a save
    const cachedTags = tagsSessionCache.get(docId)
    if (cachedTags !== undefined) {
      setCurrentTags(cachedTags)
      setIsLoading(false)
    } else {
      setCurrentTags([])
      setIsLoading(true)
    }

    documentsAPI
      .get(docId)
      .then((record) => {
        if (cancelled) return
        if (record.tags !== undefined) {
          // Server explicitly returned tags — use them and update cache
          setCurrentTags(record.tags)
          tagsSessionCache.set(docId, record.tags)
        } else if (cachedTags !== undefined) {
          // Server omitted the tags field — keep the cached value, don't overwrite
          setCurrentTags(cachedTags)
        }
        // If neither server nor cache has tags, currentTags stays []
        setIsLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        // GET failed — fall back to cache; show section anyway so admin can still edit
        setCurrentTags(cachedTags ?? [])
        setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [docId])

  // Hide only while the initial load is in progress (no cache available yet)
  if (isLoading) return null

  function handleEdit() {
    setEditingTags([...currentTags])
    setIsEditing(true)
    setSaveError(null)
  }

  function handleCancel() {
    setIsEditing(false)
    setSaveError(null)
  }

  async function handleSave() {
    setSaveStatus('saving')
    setSaveError(null)
    try {
      const result: TagUpdateResponse = await documentsAPI.updateTags(docId, editingTags)
      tagsSessionCache.set(docId, result.tags)
      setCurrentTags(result.tags)
      setIsEditing(false)
      setSaveStatus('idle')
      useDocumentViewerStore.getState().notifyMutated()
      toast.success('Tags saved.')
    } catch (err: unknown) {
      const msg = isApiError(err)
        ? err.status === 403
          ? 'You do not have permission to update tags.'
          : err.detail || 'Failed to save tags.'
        : 'Failed to save tags.'
      setSaveError(msg)
      setSaveStatus('error')
    }
  }

  if (isEditing) {
    return (
      <div className="border-b px-3 py-2 flex flex-col gap-1">
        <div className="flex items-center gap-1">
          <div className="flex-1 min-w-0">
            <TagsCombobox
              value={editingTags}
              onChange={setEditingTags}
              availableTags={availableTags}
              loading={tagsLoading}
              fetchError={tagsFetchError}
              disabled={disabled || saveStatus === 'saving'}
            />
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={() => void handleSave()}
            disabled={disabled || saveStatus === 'saving'}
            aria-label="Save tags"
          >
            {saveStatus === 'saving'
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : <Check className="h-4 w-4" />
            }
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={handleCancel}
            disabled={saveStatus === 'saving'}
            aria-label="Cancel"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        {saveError && (
          <p className="text-xs text-destructive">{saveError}</p>
        )}
      </div>
    )
  }

  return (
    <div className="border-b px-3 py-1.5 flex flex-wrap items-center gap-1 min-h-8">
      {currentTags.length > 0 ? (
        currentTags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
          </Badge>
        ))
      ) : (
        <span className="text-xs text-muted-foreground">No tags</span>
      )}
      {isAdmin && (
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 ml-auto shrink-0"
          onClick={handleEdit}
          disabled={disabled}
          aria-label="Edit tags"
        >
          <Pencil className="h-3 w-3" />
        </Button>
      )}
    </div>
  )
}
