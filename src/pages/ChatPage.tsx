import { useEffect } from 'react'
import { ChatPanel } from '@/components/ChatPanel'
import { DocumentViewerPanel } from '@/components/DocumentViewerPanel'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { cn } from '@/lib/utils'

export function ChatPage() {
  const isOpen = useDocumentViewerStore((s) => s.isOpen)
  const isExpanded = useDocumentViewerStore((s) => s.isExpanded)
  const closeDocument = useDocumentViewerStore((s) => s.closeDocument)

  useEffect(() => {
    closeDocument()
  }, [])

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className={cn('flex flex-col flex-1 overflow-hidden', isExpanded && 'hidden')}>
        <ChatPanel />
      </div>
      <div className={cn('hidden', isOpen && 'md:flex flex-1 overflow-hidden')}>
        <DocumentViewerPanel />
      </div>
    </div>
  )
}
