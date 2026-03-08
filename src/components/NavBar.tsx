import { NavLink } from 'react-router-dom'
import { LogOut, MessageSquare, FileText, Menu, Sun, Moon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuthStore } from '@/stores/authStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useHistoryStore } from '@/stores/historyStore'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'

interface NavBarProps {
  onMenuClick?: () => void
}

export function NavBar({ onMenuClick }: NavBarProps) {
  const claims = useAuthStore(s => s.claims)
  const clearToken = useAuthStore(s => s.clearToken)
  const clearSessions = useSessionStore(s => s.clearAll)
  const clearHistory = useHistoryStore(s => s.clearAll)
  const { theme, toggle } = useTheme()

  function handleSignOut() {
    clearToken()
    clearSessions()
    clearHistory()
    window.location.href = '/login'
  }

  return (
    <header className="flex h-14 items-center gap-2 border-b px-4">
      {onMenuClick && (
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onMenuClick}
          aria-label="Open session menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
      )}

      <span className="font-semibold text-sm mr-2 hidden sm:block">
        RAG Agent
      </span>

      <nav className="flex gap-1">
        <NavLink
          to="/chat"
          className={({ isActive }) =>
            cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50',
            )
          }
        >
          <MessageSquare className="h-4 w-4" />
          Chat
        </NavLink>

        <NavLink
          to="/documents"
          className={({ isActive }) =>
            cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50',
            )
          }
        >
          <FileText className="h-4 w-4" />
          Documents
        </NavLink>
      </nav>

      <div className="ml-auto flex items-center gap-1">
        {claims && (
          <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
            <span className="max-w-[160px] truncate">{claims.sub}</span>
            <Badge variant={claims.role === 'admin' ? 'default' : 'secondary'}>
              {claims.role}
            </Badge>
          </div>
        )}
        <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
        <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  )
}
