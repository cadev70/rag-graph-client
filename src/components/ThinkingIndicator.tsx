import { Brain, Search, CheckCircle, Edit3, Shield, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StreamStatus } from '@/types'

const STEP_ICONS: Record<string, React.ReactNode> = {
  reasoning:  <Brain className="h-3.5 w-3.5" />,
  generating: <Edit3 className="h-3.5 w-3.5" />,
  retrieving: <Search className="h-3.5 w-3.5" />,
  grading:    <CheckCircle className="h-3.5 w-3.5" />,
  rewriting:  <Edit3 className="h-3.5 w-3.5" />,
  verifying:  <Shield className="h-3.5 w-3.5" />,
}

interface ThinkingIndicatorProps {
  status: StreamStatus
  thinkingStep: string | null
  thinkingDetail: string | null
  retryCount: number
}

export function ThinkingIndicator({ status, thinkingStep, thinkingDetail, retryCount }: ThinkingIndicatorProps) {
  if (status === 'idle' || status === 'done' || status === 'error') return null

  if (status === 'retrying') {
    return (
      <div className="flex items-center gap-2 text-xs text-amber-600 px-1 py-1">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Connection lost — retrying ({retryCount}/3)…
      </div>
    )
  }

  if (!thinkingDetail) return null

  const icon = (thinkingStep && STEP_ICONS[thinkingStep]) ?? <Loader2 className="h-3.5 w-3.5 animate-spin" />

  return (
    <div
      className={cn(
        'flex items-center gap-2 text-xs text-muted-foreground px-1 py-1',
        'animate-pulse',
      )}
    >
      {icon}
      {thinkingDetail}
    </div>
  )
}
