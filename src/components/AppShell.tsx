import { useState, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { NavBar } from './NavBar'
import { SessionPanel } from './SessionPanel'
import { useAuthStore } from '@/stores/authStore'
import { useSessionStore } from '@/stores/sessionStore'
import { sessionAPI } from '@/api/sessionAPI'

export function AppShell() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const isChat = location.pathname === '/chat'
  const claims = useAuthStore(s => s.claims)
  const { hydrate, setActive } = useSessionStore()
  const sessions = useSessionStore(s => s.sessions)

  useEffect(() => {
    if (!claims || sessions.length > 0) return
    sessionAPI.list(claims.sub)
      .then(res => {
        const metas = res.items.map(s => ({
          session_id: s.session_id,
          display_name: s.title ?? `Chat ${new Date(s.created_at).toLocaleDateString()}`,
          created_at: s.created_at,
          expires_at: s.expires_at,
          expired: new Date(s.expires_at) < new Date(),
        }))
        hydrate(metas)
        if (metas.length > 0) setActive(metas[0]!.session_id)
      })
      .catch(() => {})
  }, [])

  return (
    <div className="flex h-screen flex-col">
      <NavBar onMenuClick={isChat ? () => setDrawerOpen(true) : undefined} />

      <div className="flex flex-1 overflow-hidden">
        {/* Desktop sidebar — chat only */}
        {isChat && (
          <aside className="hidden md:flex w-64 flex-col border-r">
            <SessionPanel />
          </aside>
        )}

        {/* Mobile drawer — chat only */}
        {isChat && (
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetContent side="left" className="w-64 p-0 [&>button:last-child]:hidden">
              <SessionPanel onSessionSelect={() => setDrawerOpen(false)} />
            </SheetContent>
          </Sheet>
        )}

        <main className="flex flex-1 flex-col overflow-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
