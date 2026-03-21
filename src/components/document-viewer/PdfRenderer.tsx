import { useEffect, useState } from 'react'
import { DownloadPrompt } from './DownloadPrompt'

interface PdfRendererProps {
  blob: Blob
  filename: string
  onDownload: () => void
}

export function PdfRenderer({ blob, filename, onDownload }: PdfRendererProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const url = URL.createObjectURL(blob)
    setObjectUrl(url)
    setFailed(false)
    return () => URL.revokeObjectURL(url)
  }, [blob])

  if (failed || !objectUrl) {
    return (
      <DownloadPrompt
        filename={filename}
        mimeType="application/pdf"
        size={blob.size}
        onDownload={onDownload}
      />
    )
  }

  return (
    <iframe
      src={objectUrl}
      className="w-full h-full border-0"
      title={filename}
      onError={() => setFailed(true)}
    />
  )
}
