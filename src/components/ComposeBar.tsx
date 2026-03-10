import { ChevronsDown, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ComposeBarProps {
  selectedCount: number
  onCompose: () => void
  onClear: () => void
}

export function ComposeBar({ selectedCount, onCompose, onClear }: ComposeBarProps) {
  if (selectedCount === 0) return null

  return (
    <div className="flex items-center justify-between px-4 py-2 bg-muted/50 border-t text-sm">
      <span className="text-muted-foreground">
        {selectedCount} {selectedCount === 1 ? 'message' : 'messages'} selected
      </span>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="default"
          onClick={onCompose}
          aria-label="Compose selected messages"
        >
          <ChevronsDown className="h-4 w-4 mr-1" />
          Compose
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={onClear}
          aria-label="Clear selection"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
