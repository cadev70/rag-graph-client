import { FileDown, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface DownloadPromptProps {
  filename: string
  mimeType: string
  size: number
  onDownload: () => void
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

export function DownloadPrompt({ filename, mimeType, size, onDownload }: DownloadPromptProps) {
  const ext = filename.split('.').pop()?.toUpperCase() ?? ''

  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
      <FileText className="h-12 w-12 text-muted-foreground opacity-50" />
      <div className="space-y-1">
        <p className="text-sm font-medium truncate max-w-xs">{filename}</p>
        <p className="text-xs text-muted-foreground">
          {ext && <span className="mr-2">{ext}</span>}
          {formatSize(size)}
        </p>
        <p className="text-xs text-muted-foreground italic">
          Inline preview is not available for this file type.
        </p>
      </div>
      <Button onClick={onDownload} className="gap-2">
        <FileDown className="h-4 w-4" />
        Download
      </Button>
    </div>
  )
}
