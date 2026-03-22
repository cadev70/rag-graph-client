import { useState } from 'react'
import { ChevronDown, ChevronUp, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn, shortenFileName } from '@/lib/utils'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import type { SourceRef } from '@/types'

interface SourceCitationsProps {
  grounded: boolean
  sources: SourceRef[]
}

export function SourceCitations({ grounded, sources }: SourceCitationsProps) {
  const [expanded, setExpanded] = useState(false)
  const openDocument = useDocumentViewerStore((s) => s.openDocument)
  const activeDocId = useDocumentViewerStore((s) => s.activeDocId)

  if (!grounded) {
    return (
      <p className="mt-2 text-xs text-muted-foreground italic">No sources</p>
    )
  }

  if (sources.length === 0) return null

  return (
    <div className="mt-2">
      <Button
        variant="ghost"
        size="sm"
        className="h-6 px-2 text-xs text-muted-foreground gap-1"
        onClick={() => setExpanded(v => !v)}
      >
        {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        {sources.length} source{sources.length !== 1 ? 's' : ''}
      </Button>

      {expanded && (
        <ul className="mt-1 space-y-1">
          {sources.map((src, i) => (
            <li key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <FileText className="h-3 w-3 shrink-0" />
              <button
                type="button"
                className={cn(
                  'truncate cursor-pointer hover:underline text-left',
                  src.doc_id === activeDocId && 'text-primary font-medium',
                )}
                onClick={(e) => {
                  e.stopPropagation()
                  openDocument(src.doc_id, src.filename)
                }}
                aria-label={src.filename}
              >
                {shortenFileName(src.filename)}
              </button>
              <span className="text-muted-foreground/60 shrink-0">
                chunk {src.chunk_index} · {Math.round(src.score * 100)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
