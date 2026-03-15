import { Plus, Trash2 } from 'lucide-react'
import { formatDistanceToNow, differenceInMinutes } from 'date-fns'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSessionStore } from '@/stores/sessionStore'
import { useHistoryStore } from '@/stores/historyStore'
import { sessionAPI } from '@/api/sessionAPI'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import type { SessionMeta } from '@/types'

interface SessionPanelProps {
  onSessionSelect?: () => void
}

export function SessionPanel({ onSessionSelect }: SessionPanelProps) {
  const sessions = useSessionStore(s => s.sessions)
  const activeSessionId = useSessionStore(s => s.activeSessionId)
  const { addSession, removeSession, setActive } = useSessionStore()
  const clearHistory = useHistoryStore(s => s.clearHistory)

  const [creating, setCreating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  function ttlBadge(session: SessionMeta) {
    if (session.expired) return <Badge variant="destructive" className="text-[10px]">Expired</Badge>
    const minsLeft = differenceInMinutes(new Date(session.expires_at), new Date())
    if (minsLeft <= 5) {
      return <Badge variant="destructive" className="text-[10px]">~{minsLeft}m</Badge>
    }
    return null
  }

  async function handleNewSession() {
    setCreating(true)
    try {
      const res = await sessionAPI.create()
      const meta: SessionMeta = {
        session_id: res.session_id,
        display_name: res.title ?? `Chat ${new Date(res.created_at).toLocaleDateString()}`,
        created_at: res.created_at,
        expires_at: res.expires_at,
        expired: false,
      }
      addSession(meta)
      setActive(res.session_id)
      onSessionSelect?.()
    } catch {
      toast.error('Failed to create session')
    } finally {
      setCreating(false)
    }
  }

  async function handleDelete(sessionId: string) {
    setDeletingId(sessionId)
    try {
      await sessionAPI.delete(sessionId)
    } catch {
      // 404 is fine — session already gone on server
    } finally {
      removeSession(sessionId)
      clearHistory(sessionId)
      setDeletingId(null)
      setConfirmId(null)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between p-3 border-b">
        <span className="text-sm font-semibold">Sessions</span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0"
          onClick={handleNewSession}
          disabled={creating}
          aria-label="New session"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {sessions.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">
            <p>No sessions yet.</p>
            <Button variant="link" size="sm" onClick={handleNewSession} disabled={creating}>
              Create one
            </Button>
          </div>
        ) : (
          <ul className="p-2 space-y-1">
            {sessions.map(session => (
              <li key={session.session_id}>
                <div
                  className={cn(
                    'flex items-center gap-1 rounded-md px-2 py-1.5 cursor-pointer group hover:bg-secondary/60',
                    activeSessionId === session.session_id && 'bg-secondary',
                    session.expired && 'opacity-50',
                  )}
                  onClick={() => {
                    setActive(session.session_id)
                    onSessionSelect?.()
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate w-47">{session.display_name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {formatDistanceToNow(new Date(session.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  {ttlBadge(session)}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0"
                    disabled={deletingId === session.session_id}
                    onClick={(e: React.MouseEvent) => {
                      e.stopPropagation()
                      setConfirmId(session.session_id)
                    }}
                    aria-label="Delete session"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>

      <Dialog open={!!confirmId} onOpenChange={() => setConfirmId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete session?</DialogTitle>
            <DialogDescription>
              This will permanently delete the session and its conversation history.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!!deletingId}
              onClick={() => confirmId && handleDelete(confirmId)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
