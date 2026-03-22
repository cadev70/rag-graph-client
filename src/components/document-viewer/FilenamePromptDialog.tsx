import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface FilenamePromptDialogProps {
  open: boolean
  onConfirm: (filename: string) => void
  onDismiss: () => void
}

export function FilenamePromptDialog({ open, onConfirm, onDismiss }: FilenamePromptDialogProps) {
  const [filename, setFilename] = useState('untitled.md')
  const [validationError, setValidationError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Reset state and auto-focus each time the dialog opens
  useEffect(() => {
    if (open) {
      setFilename('untitled.md')
      setValidationError(null)
      // Select-all after Radix renders the dialog content
      setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      }, 0)
    }
  }, [open])

  function handleConfirm() {
    const trimmed = filename.trim()
    if (trimmed === '' || trimmed === '.md') {
      setValidationError('Filename cannot be empty.')
      return
    }
    const normalized = trimmed.endsWith('.md') ? trimmed : `${trimmed}.md`
    onConfirm(normalized)
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onDismiss() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save as</DialogTitle>
          <DialogDescription>
            Enter a filename for the new markdown document.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={filename}
            onChange={(e) => {
              setFilename(e.target.value)
              if (validationError) setValidationError(null)
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') handleConfirm() }}
            className="border rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            aria-invalid={!!validationError}
          />
          {validationError && (
            <p className="text-sm text-destructive">{validationError}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onDismiss}>
            Cancel
          </Button>
          <Button onClick={handleConfirm}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
