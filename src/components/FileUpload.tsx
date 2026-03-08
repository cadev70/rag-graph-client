import { useRef, useState } from 'react'
import { Upload, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { documentsAPI } from '@/api/documentsAPI'
import { cn } from '@/lib/utils'
import type { IngestResponse } from '@/types'

const ACCEPTED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/html',
])

const ACCEPTED_LABEL = 'PDF, DOCX, TXT, Markdown, HTML'

interface FileState {
  file: File
  status: 'uploading' | 'done' | 'error'
  result?: IngestResponse
  error?: string
}

interface FileUploadProps {
  onUploaded?: () => void
  disabled?: boolean
}

export function FileUpload({ onUploaded, disabled }: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [files, setFiles] = useState<FileState[]>([])

  function validateAndUpload(selected: FileList | null) {
    if (!selected) return
    const arr = Array.from(selected)
    arr.forEach(file => {
      if (!ACCEPTED_MIME.has(file.type)) {
        setFiles(prev => [
          ...prev,
          { file, status: 'error', error: `Unsupported format. Accepted: ${ACCEPTED_LABEL}` },
        ])
        return
      }
      upload(file)
    })
  }

  async function upload(file: File) {
    setFiles(prev => [...prev, { file, status: 'uploading' }])
    try {
      const result = await documentsAPI.ingest(file)
      setFiles(prev =>
        prev.map(f => f.file === file ? { ...f, status: 'done', result } : f),
      )
      onUploaded?.()
    } catch (err: unknown) {
      const msg =
        typeof err === 'object' && err !== null && 'detail' in err
          ? String((err as { detail: string }).detail)
          : 'Upload failed'
      setFiles(prev =>
        prev.map(f => f.file === file ? { ...f, status: 'error', error: msg } : f),
      )
    }
  }

  return (
    <div className="space-y-3">
      <div
        className={cn(
          'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
          dragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50',
          disabled && 'pointer-events-none opacity-50',
        )}
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); validateAndUpload(e.dataTransfer.files) }}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
        <p className="text-sm font-medium">Drop files here or click to browse</p>
        <p className="text-xs text-muted-foreground mt-1">Accepted: {ACCEPTED_LABEL}</p>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.txt,.md,.html,text/html,text/markdown,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={e => validateAndUpload(e.target.files)}
        disabled={disabled}
      />

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-2 text-sm p-2 rounded border">
              {f.status === 'uploading' && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />}
              {f.status === 'done' && <CheckCircle className="h-4 w-4 text-green-500 shrink-0" />}
              {f.status === 'error' && <XCircle className="h-4 w-4 text-destructive shrink-0" />}
              <span className="truncate flex-1">{f.file.name}</span>
              {f.status === 'done' && f.result && (
                <Badge variant="secondary" className="text-[10px] shrink-0">
                  {f.result.status === 'created' ? 'Ingested' : 'Already indexed'} · {f.result.chunk_count} chunks
                </Badge>
              )}
              {f.status === 'error' && (
                <span className="text-xs text-destructive shrink-0">{f.error}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {files.some(f => f.status === 'done' || f.status === 'error') && (
        <Button variant="ghost" size="sm" onClick={() => setFiles([])}>
          Clear
        </Button>
      )}
    </div>
  )
}
